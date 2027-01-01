import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { describe, expect, it } from 'vitest'
import * as D from './districting'
import { fairness, unfairness, gallagher, effectiveParties } from './fairness'
import { buildGraph, outline, type Shape } from './geometry'
import * as P from './process'
import * as V from './violations'
import * as C from './commission'
import { migrate, scale, type Growth } from './population'

const seeded = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const square = (key: string, x: number, y: number, s = 10): Shape => ({ key, tag: 'rect', attrs: { x, y, width: s, height: s } })
const grid = (w: number, h: number) => Array.from({ length: w * h }, (_, i) => square(`u${i}`, (i % w) * 10, Math.floor(i / w) * 10))
const units = (n: number, f: (i: number) => Partial<D.Unit> = () => ({})): D.Unit[] =>
  Array.from({ length: n }, (_, i) => ({ id: `u${i}`, pop: 100, voters: 80, votes: { a: 0.5, b: 0.5 }, ...f(i) }))
const rules: D.Rules = { min: 1, max: 1, tolerance: 10, regions: false, contiguous: true, islands: true }
function preset(file: string, id: string) {
  const window: Record<string, never> = {}
  runInNewContext(readFileSync(new URL(`../../../../${file}`, import.meta.url), 'utf8'), { window, ...window })
  return (window as Record<string, Record<string, { election: { district: { svgMap: { shapes: Shape[] }; population: { house: Record<string, number> }; svgTendency: Record<string, { house: D.Votes }> } } }>>).HEMI_PRESET_DATA[id].election.district
}

describe('map geometry', () => {
  it('measures every drawing command and transform without touching the shape', () => {
    const s: Shape = { key: 'p', tag: 'path', attrs: { d: 'm0 0h10v10H0z', transform: 'translate(5 5) scale(2)' } }
    const before = JSON.stringify(s), g = buildGraph([s]).geo[0]
    expect(g.area).toBeCloseTo(400)
    expect(g.perimeter).toBeCloseTo(80)
    expect([g.x, g.y]).toEqual([15, 15])
    expect(JSON.stringify(s)).toBe(before)
    const disc = buildGraph([{ key: 'c', tag: 'path', attrs: { d: 'M-5 0A5 5 0 0 1 5 0A5 5 0 01-5 0Z' } }]).geo[0]
    expect(disc.area).toBeGreaterThan(75)
    expect(disc.area).toBeLessThan(79)
    expect(outline({ key: 'x', tag: 'path', attrs: { d: 'not a path' } })).toEqual([])
  })
  it('finds shared borders, ignores corners and bridges islands', () => {
    const g = buildGraph([...grid(2, 2), square('island', 60, 0)])
    expect([...g.border[0].keys()].sort()).toEqual([1, 2])
    expect(g.border[0].get(1)).toBeGreaterThan(7)
    expect(g.border[4].size).toBe(0)
    expect([...g.bridge[4].keys()]).toEqual([1])
  })
  it('reads the bundled 254-district map', () => {
    const d = preset('presets-archive/korea2024.js', 'builtin:korea2024'), g = buildGraph(d.svgMap.shapes)
    const mean = g.border.reduce((n, b) => n + b.size, 0) / g.border.length
    expect(mean).toBeGreaterThan(4)
    expect(mean).toBeLessThan(7)
    expect(g.border.every((b) => [...b.values()].every(Number.isFinite))).toBe(true)
  })
})

describe('districting', () => {
  const shapes = grid(8, 8), graph = buildGraph(shapes)
  it('draws connected equal districts for every magnitude', () => {
    for (const [min, max] of [[1, 1], [2, 3], [3, 5]]) {
      const u = units(64, (i) => ({ pop: 80 + (i * 37) % 40 })), r = { ...rules, min, max }
      const plan = D.draw({ units: u, graph, rules: r, seats: 16, random: seeded(7) })!
      const list = D.rows(plan, u, graph)
      expect(list.reduce((n, x) => n + x.seats, 0)).toBe(16)
      expect(new Set(Object.keys(plan.of))).toEqual(new Set(u.map((x) => x.id)))
      expect(list.every((x) => x.parts === 1 && x.seats >= 1 && x.seats <= max)).toBe(true)
      expect(Math.max(...list.map((x) => Math.abs(x.deviation)))).toBeLessThan(0.2)
    }
  })
  it('repeats with the same random numbers and changes with others', () => {
    const go = (s: number) => D.draw({ units: units(64), graph, rules, seats: 16, random: seeded(s) })
    expect(go(3)).toEqual(go(3))
    expect(go(3)).not.toEqual(go(4))
  })
  it('keeps regions whole and honours the island exception', () => {
    const u = units(64, (i) => ({ region: i % 8 < 4 ? 'west' : 'east' }))
    const plan = D.draw({ units: u, graph, rules: { ...rules, regions: true }, seats: 8, random: seeded(1) })!
    expect(D.rows(plan, u).every((r) => r.regions.length === 1)).toBe(true)
    const isle = [...units(4), { id: 'island', pop: 100, voters: 80, votes: {} }], g = buildGraph([...grid(2, 2), square('island', 60, 0)])
    const joined: D.Plan = { of: { u0: 'u0', u2: 'u0', u1: 'u1', u3: 'u1', island: 'u1' }, seats: { u0: 1, u1: 1 } }
    const check = (islands: boolean) => D.audit(D.rows(joined, isle, g), { ...rules, tolerance: 50, islands }).map((i) => i.kind)
    expect(check(true)).toEqual(['island'])
    expect(check(false)).toEqual(['gap'])
  })
  it('edits by hand without losing a unit or a seat', () => {
    const u = units(4), g = buildGraph(grid(2, 2))
    let p = D.identity({ u0: 1, u1: 1, u2: 1, u3: 1 })
    p = D.merge(p, u, 'u0', 'u1')
    expect(p.seats.u0).toBe(2)
    expect(p.of.u1).toBe('u0')
    p = D.move(p, u, 'u0', 'u2')
    expect(p.of.u1).toBe('u1')
    expect(p.seats.u1).toBe(2)
    expect(Object.values(p.seats).reduce((a, b) => a + b)).toBe(4)
    const q = D.split(D.merge(D.merge(D.identity({ u0: 1, u1: 1, u2: 1, u3: 1 }), u, 'u0', 'u1'), u, 'u2', 'u3'), u, g, 'u0', seeded(1))
    expect(Object.keys(q.seats)).toHaveLength(3)
    expect(Object.values(q.seats).reduce((a, b) => a + b)).toBe(4)
    expect(D.move(p, u, 'nowhere', 'u2').of).toEqual(p.of)
  })
  it('moves seats to where people are, keeping borders', () => {
    const u = units(4, (i) => ({ pop: i ? 100 : 300 })), r = { ...rules, max: 5 }
    const p = D.reapportion(D.identity({ u0: 1, u1: 2, u2: 2, u3: 1 }), u, r, 6)
    expect(p.seats).toEqual({ u0: 3, u1: 1, u2: 1, u3: 1 })
    expect(D.apportion([1, 1], 1)).toBeNull()
  })
  it('a rebalance touches little and lowers the deviation', () => {
    const u = units(64), first = D.draw({ units: u, graph, rules, seats: 16, random: seeded(5) })!
    const grown = u.map((x, i) => ({ ...x, pop: i % 8 < 2 ? 190 : 100 }))
    const worst = (p: D.Plan) => Math.max(...D.rows(p, grown).map((r) => Math.abs(r.deviation)))
    const next = D.rebalance({ units: grown, graph, rules, seats: 16, plan: first, random: seeded(5) })
    expect(worst(next)).toBeLessThan(worst(first))
    expect(Object.values(next.seats).reduce((a, b) => a + b)).toBe(16)
    expect(D.changed(first, next, grown)).toBeLessThan(0.75)
    expect(D.changed(first, first, grown)).toBe(0)
  })
  it('only the map changes: a packed map wins seats the neutral maps do not give', () => {
    // 두 정당의 전국 득표는 똑같이 두고 경계만 바꾼다
    const r = seeded(11), u = units(64, () => { const a = 0.35 + 0.3 * r(); return { votes: { a, b: 1 - a } } })
    const total = D.project([{ id: 'x', seats: 1, votes: D.rows({ of: Object.fromEntries(u.map((x) => [x.id, 'u0'])), seats: { u0: 1 } }, u)[0].votes }])
    expect(Object.keys(total.seats)).toHaveLength(1)
    const gaps: number[] = []
    for (let s = 1; s <= 8; s++) {
      const neutral = D.draw({ units: u, graph, rules, seats: 16, random: seeded(s) })!
      const biased = D.refine({ units: u, graph, rules, plan: neutral, steps: 3000, bloc: ['a'], random: seeded(s) })
      const seats = (p: D.Plan) => D.project(D.rows(p, u)).seats.a ?? 0
      gaps.push(seats(biased) - seats(neutral))
      expect(D.rows(biased, u, graph).every((x) => x.parts === 1)).toBe(true)
      expect(D.audit(D.rows(biased, u, graph), { ...rules, tolerance: 15 })).toEqual([])
    }
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(0)
    expect(gaps.reduce((a, b) => a + b) / gaps.length).toBeGreaterThan(1.5)
  })
  it('only the system changes: larger districts waste fewer votes and come closer to the vote', () => {
    const r = seeded(21), base = [0.34, 0.27, 0.15, 0.11, 0.08, 0.05]
    const u = units(64, () => { const v = base.map((x) => x * (0.5 + r())), t = v.reduce((a, b) => a + b); return { votes: Object.fromEntries(v.map((x, i) => ['abcdef'[i], x / t])) } })
    const run = (min: number, max: number) => {
      let wasted = 0, gap = 0
      for (let s = 1; s <= 10; s++) {
        const f = fairness({ rows: D.rows(D.draw({ units: u, graph, rules: { ...rules, min, max }, seats: 32, random: seeded(s) })!, u, graph) })
        wasted += f.metrics.find((m) => m.id === 'wasted')!.value! / 10
        gap += f.metrics.find((m) => m.id === 'gallagher')!.value! / 10
      }
      return { wasted, gap }
    }
    const small = run(1, 1), medium = run(2, 4), large = run(6, 10)
    expect(small.wasted).toBeGreaterThan(medium.wasted)
    expect(medium.wasted).toBeGreaterThan(large.wasted)
    expect(small.gap).toBeGreaterThan(medium.gap)
    expect(medium.gap).toBeGreaterThan(large.gap)
  })
  it('handles the bundled map, whole-country districts and empty populations', () => {
    const d = preset('presets-archive/korea2024.js', 'builtin:korea2024'), g = buildGraph(d.svgMap.shapes)
    const u = d.svgMap.shapes.map((s) => ({ id: s.key, pop: d.population.house[s.key] ?? 1e5, voters: d.population.house[s.key] ?? 1e5, votes: d.svgTendency[s.key]?.house ?? {} }))
    for (const [min, max, seats] of [[1, 1, 254], [2, 5, 254], [40, 60, 254], [254, 254, 254]]) {
      const p = D.draw({ units: u, graph: g, rules: { ...rules, min, max }, seats, random: seeded(2) })!, list = D.rows(p, u, g)
      expect(list.reduce((n, r) => n + r.seats, 0)).toBe(seats)
      expect(list.every((r) => [r.deviation, r.compactness, r.pop].every(Number.isFinite))).toBe(true)
    }
    expect(D.draw({ units: units(4, () => ({ pop: 0 })), graph: buildGraph(grid(2, 2)), rules, seats: 2, random: seeded(1) })).toBeNull()
  })
})

describe('fairness metrics', () => {
  const row = (id: string, votes: D.Votes, seats = 1, pop = 100): D.Row => ({
    id, votes, seats, pop, voters: pop, units: [id], deviation: 0, area: 1, perimeter: 4, compactness: 0.8, parts: 1, island: false, regions: [],
  })
  const of = (f: ReturnType<typeof fairness>, id: string) => f.metrics.find((m) => m.id === id)!
  it('matches worked examples', () => {
    expect(effectiveParties({ a: 1, b: 1 })).toBeCloseTo(2)
    expect(gallagher({ a: 60, b: 40 }, { a: 80, b: 20 })).toBeCloseTo(20)
    // 세 곳을 65:35로 이기고 일곱 곳을 45:55로 진 정당 A
    const rows = [...Array(3)].map((_, i) => row('w' + i, { a: 75, b: 25 })).concat([...Array(7)].map((_, i) => row('l' + i, { a: 43, b: 57 })))
    const f = fairness({ rows })
    // A의 버린 표 3×25+7×43=376, B의 버린 표 3×25+7×7=124 → B 기준 (376−124)/1000
    expect(f.favoured).toBe('a')
    expect(of(f, 'efficiency').value).toBeCloseTo(-25.2)
    expect(of(f, 'median').value).toBeCloseTo(-9.6)
    expect(of(f, 'bias').value).toBeCloseTo(-20)
    expect(of(f, 'efficiency').fit).toBe('ok')
  })
  it('does not use two-party measures outside a two-party single-member election', () => {
    const many = fairness({ rows: [...Array(9)].map((_, i) => row('d' + i, { a: 40, b: 35, c: 25 })) })
    for (const id of ['efficiency', 'median', 'bias']) expect(of(many, id)).toMatchObject({ value: null, fit: 'no', why: 'notTwoParty' })
    expect(of(many, 'gallagher').value).toBeGreaterThan(40)
    const big = fairness({ rows: [...Array(9)].map((_, i) => row('d' + i, { a: 55, b: 45 }, 3)) })
    expect(of(big, 'efficiency').why).toBe('notSingle')
    const list = fairness({ rows: [], listSeats: 100, votes: { a: 60, b: 40 }, seats: { a: 60, b: 40 } })
    expect(list.system).toBe('list')
    expect(of(list, 'wasted').fit).toBe('no')
    expect(of(list, 'gallagher').value).toBeCloseTo(0)
  })
  it('measures unequal weight of votes', () => {
    const f = fairness({ rows: [row('a', { a: 1 }, 1, 300), row('b', { a: 1 }, 1, 100)] })
    expect(of(f, 'malapportionment').value).toBeCloseTo(25)
    expect(of(f, 'ratio').value).toBeCloseTo(3)
  })
  it('calls a plan biased only beyond what neutral plans give', () => {
    const rows = [...Array(10)].map((_, i) => row('d' + i, { a: i < 7 ? 60 : 40, b: i < 7 ? 40 : 60 }))
    const usual = fairness({ rows, bloc: ['a'], neutral: Array(10).fill(0).map((_, i) => ({ a: 0.6 + (i % 3) / 10 })) })
    const odd = fairness({ rows, bloc: ['a'], neutral: Array(10).fill(0).map((_, i) => ({ a: 0.4 + (i % 2) / 50 })) })
    const flaws = { gaps: 0, over: 0, districts: 10 }
    expect(unfairness(usual, flaws).score).toBeLessThan(2)
    expect(unfairness(odd, flaws).score).toBeGreaterThan(30)
  })
})

const open: P.Conditions = { commission: 80, courts: 75, freedom: 80, majority: 0.52, closed: false }
const shut: P.Conditions = { commission: 20, courts: 15, freedom: 15, majority: 0.95, closed: true }
describe('the procedure and its consequences', () => {
  it('follows institutions, not countries', () => {
    expect(P.defaultAuthority(open)).toBe('commission')
    expect(P.defaultAuthority({ ...open, commission: 55 })).toBe('legislature')
    expect(P.defaultAuthority(shut)).toBe('government')
    expect(P.partisanship('commission', open)).toBeLessThan(P.partisanship('legislature', open))
    expect(P.partisanship('government', shut)).toBeGreaterThan(0.8)
    expect(P.partisanship('commission', shut)).toBeGreaterThan(P.partisanship('government', open))
  })
  it('hears, votes, waits for suits and ends', () => {
    const p = P.open('legislature', 60, 70)
    expect(P.advance(p, 400, open, { ratify: true }, seeded(1))).toEqual(['heard', 'vote'])
    P.adopt(p)
    const moves = P.advance(p, 400, open, { ratify: true }, () => 0.01)
    expect(moves).toEqual(['sued', 'ruling'])
    const q = P.open('commission', 5, 0)
    expect(P.advance(q, 400, open, { ratify: false }, () => 0.9)).toEqual(['heard', 'adopted', 'final'])
  })
  it('a captured court rarely strikes even a bad plan', () => {
    expect(P.strikeChance(90, 90)).toBeGreaterThan(0.85)
    expect(P.strikeChance(90, 10)).toBeLessThan(0.2)
    expect(P.strikeChance(10, 90)).toBeLessThan(0.05)
  })
  it('the climate neither explodes nor sticks over a century', () => {
    for (const c of [open, shut]) {
      let x = { grievance: 0, reform: 0 }
      for (let y = 0; y < 100; y++) x = P.climateMonth(x, 100, c, 12)
      expect(x.grievance).toBeGreaterThan(30)
      expect(x.grievance).toBeLessThan(95)
      const calm = P.climateMonth(x, 0, c, 240)
      expect(calm.grievance).toBeLessThan(5)
      expect(calm.reform).toBeLessThan(10)
    }
    expect(P.climateMonth({ grievance: 0, reform: 0 }, 100, open, 60).reform).toBeGreaterThan(P.climateMonth({ grievance: 0, reform: 0 }, 100, shut, 60).reform)
    const a = P.climateMonth({ grievance: 20, reform: 5 }, 60, open, 24)
    let b = { grievance: 20, reform: 5 }
    for (let i = 0; i < 24; i++) b = P.climateMonth(b, 60, open, 1)
    expect(a).toEqual(b)
  })
  it('keeps population factors finite and bounded', () => {
    const u = Array.from({ length: 20 }, (_, i) => ({ id: 'u' + i, pop: 1000 * (i + 1), pull: i === 3 ? NaN : i / 5 })), r = seeded(9)
    let g: Growth = {}
    for (let m = 0; m < 2400; m++) g = migrate(g, u, 1, 1, r)
    for (const x of u) { expect(scale(g, x.id)).toBeGreaterThan(0.34); expect(scale(g, x.id)).toBeLessThan(2.9) }
    expect(scale(g, 'u19')).toBeGreaterThan(scale(g, 'u0'))
    expect(scale({ bad: [NaN, 1] as never }, 'bad')).toBe(1)
  })
})

const fairJustice: V.Justice = { police: 80, prosecution: 80, courts: 80, freedom: 80, capture: 0 }
const captured: V.Justice = { police: 60, prosecution: 10, courts: 10, freedom: 20, capture: 80 }
const law = V.baseLaw()
const run = (n: number, x: { government: boolean; truth: boolean; proof: number }, j: V.Justice, l = law) => {
  const r = seeded(77), out: Record<string, number> = {}
  for (let i = 0; i < n; i++) {
    const c = V.newCase('c' + i, 'bribery', x, r)
    for (let d = 0; d < 1500 && c.stage !== 'final' && c.stage !== 'closed'; d++) V.progress(c, 1, l, j, r)
    out[c.outcome] = (out[c.outcome] ?? 0) + 1 / n
  }
  return out
}
describe('election offences', () => {
  it('an allegation alone costs nothing', () => {
    const c = V.newCase('c', 'bribery', { government: false, truth: true, proof: 90 }, () => 0.5)
    for (const stage of V.stages) {
      if (stage === 'final') continue
      const q = { ...c, stage, verdicts: [{ court: 1, guilty: true, fine: 300, jail: 20 }], outcome: 'convicted' as const }
      expect(V.sanction(q, law)).toMatchObject({ annul: false, years: 0, party: 0 })
    }
  })
  it('separates guilt from suspicion when institutions are independent', () => {
    const guilty = run(300, { government: false, truth: true, proof: 50 }, fairJustice), clean = run(300, { government: false, truth: false, proof: 25 }, fairJustice)
    expect(guilty.convicted).toBeGreaterThan(0.6)
    expect(clean.convicted ?? 0).toBeLessThan(0.03)
  })
  it('captured institutions protect the government and hunt the opposition', () => {
    const own = run(300, { government: true, truth: true, proof: 50 }, captured), other = run(300, { government: false, truth: false, proof: 25 }, captured)
    expect(own.convicted ?? 0).toBeLessThan(0.1)
    expect(other.convicted).toBeGreaterThan(0.25)
  })
  it('the law decides who loses a seat and for how long', () => {
    const c = { ...V.newCase('c', 'finance', { government: false, truth: true, proof: 90, severity: 4 }, () => 0.5), stage: 'final' as const, outcome: 'convicted' as const, verdicts: [{ court: 3, guilty: true, fine: 40, jail: 0 }] }
    expect(V.sanction(c, law)).toMatchObject({ annul: true, years: 5, fine: 40, party: 12 })
    expect(V.sanction(c, { ...law, fine: 60 })).toMatchObject({ annul: false, years: 0, fine: 40 })
    expect(V.sanction(c, { ...law, party: false }).party).toBe(0)
  })
  it('bars, expires, pardons and restores', () => {
    const b: V.Ban = { id: 'b', name: 'X', person: '', party: '1', from: 20240101, until: 20290101, office: 20290101, reason: 'bribery', status: 'active' }
    expect(V.barred([b], { name: 'X' }, 20250101)).toBe(b)
    expect(V.barred([b], { name: '' }, 20250101)).toBeNull()
    b.status = 'pardoned'
    expect(V.barred([b], { name: 'X' }, 20250101)).toBe(b)
    expect(V.unfitForOffice([b], { name: 'X' }, 20250101)).toBeNull()
    expect(V.expire([b], 20290101)).toEqual([b])
    expect(V.barred([b], { name: 'X' }, 20290101)).toBeNull()
  })
  it('finds more allegations where corruption is worse and never floods', () => {
    const seats = Array.from({ length: 300 }, (_, i) => ({ id: 's' + i, government: i % 2 === 0, margin: i % 40 })), r = seeded(5)
    const mean = (corruption: number) => Array.from({ length: 200 }, () => V.intake(seats, { corruption, freedom: 70, whistle: true }, r).length).reduce((a, b) => a + b) / 200
    const low = mean(10), high = mean(70)
    expect(low).toBeGreaterThan(0.5)
    expect(high).toBeGreaterThan(low * 2)
    expect(high).toBeLessThanOrEqual(12)
    expect(V.intake([], { corruption: 90, freedom: 90, whistle: true }, r)).toEqual([])
  })
  it('repairs damaged saves', () => {
    expect(V.restoreCase({ kind: 'nope' } as never)).toBeNull()
    expect(V.restoreCase({ id: 1, kind: 'bribery', stage: 'trial', proof: NaN, days: Infinity } as never)).toMatchObject({ id: '1', proof: 0, days: 0, verdicts: [] })
    expect(V.restoreLaw({ fine: NaN, courts: 9, appoint: 'x' } as never)).toEqual(V.baseLaw())
  })
})

describe('election administration', () => {
  const body: C.Body = { independence: 75, trust: 70, expertise: 90, staff: 90, funds: 90, corruption: 15, ties: 0 }
  it('using a voting method is doubt, never fraud or error', () => {
    const f = C.classify({ perception: { score: 40 }, review: { roll: null, count: { mismatch: false } } })
    expect(f).toEqual({ fraud: 'none', error: 'none', doubt: 40 })
    expect(C.classify({ perception: { incident: { kind: 'shortage', loss: 6 } } })).toMatchObject({ fraud: 'none', error: 'material' })
    expect(C.classify({ perception: { incident: { kind: 'roll', loss: 2 } }, review: { roll: 'pending' } }).fraud).toBe('pending')
    expect(C.classify({ review: { roll: 'confirmed' } }).fraud).toBe('confirmed')
    expect(C.classify({})).toEqual({ fraud: 'none', error: 'none', doubt: 0 })
  })
  it('trust falls with real problems, more so where the press can report them', () => {
    const none = { fraud: 'none', error: 'none', doubt: 0 } as const, bad = { fraud: 'confirmed', error: 'none', doubt: 0 } as const
    expect(C.publicTrust(body, none, 80).value).toBeGreaterThan(C.publicTrust(body, bad, 80).value)
    expect(C.publicTrust(body, bad, 90).value).toBeLessThan(C.publicTrust(body, bad, 20).value)
    expect(C.publicTrust({ ...body, independence: 90 }, { ...none, doubt: 40 }, 80).doubts).toBeGreaterThan(C.publicTrust({ ...body, independence: 20 }, { ...none, doubt: 40 }, 80).doubts)
  })
  it('appointment rules pull independence without overshooting', () => {
    expect(C.appointmentDrift(70, '', 50, 50, 600)).toBe(70)
    const low = C.appointmentDrift(70, 'government', 50, 50, 600), high = C.appointmentDrift(40, 'mixed', 70, 70, 600)
    expect(low).toBeLessThan(40)
    expect(high).toBeGreaterThan(80)
    expect(C.evidenceQuality(body, 100)).toBeGreaterThan(C.evidenceQuality(body, 20))
  })
})
