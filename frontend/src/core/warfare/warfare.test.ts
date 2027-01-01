import { describe, expect, it } from 'vitest'
import { advance as month, createWorld, restore as restoreWorld, saved as savedWorld } from '../international/world'
import { conditions } from '../international/trade'
import { enforceTreaties } from '../international/treaties'
import { relation } from '../international/diplomacy'
import { five } from '../international/fixtures'
import {
  advance, bargain, buildGraph, causes, close, content, declare, declareError, defaultCatalog, enlist, forget, held, index, landPower, leave, noTerms, odds, order, reach, remap, restore, saved,
  sealed, seize, settle, sketchMap, told, truce, weigh, type Theatre,
} from './index'
import { grid, scene } from './fixtures'

const run = (s: ReturnType<typeof scene>, months: number, auto: (id: string) => boolean = () => true, each?: () => void) => {
  for (let m = 0; m < months; m++) { month(s.w, { auto }); advance(s.t, s.e, 30); each?.() }
}
const sound = (v: unknown, path = ''): string => {
  if (typeof v === 'number') return Number.isFinite(v) ? '' : path
  if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { const r = sound(x, path + '/' + k); if (r) return r }
  return ''
}
/** Values that must hold after every step of any war. */
const check = (t: Theatre) => {
  expect(sound(t)).toBe('')
  for (const u of t.units) {
    expect(u.men).toBeGreaterThanOrEqual(0); expect(u.men).toBeLessThanOrEqual(u.full * 1.0001)
    for (const k of ['training', 'morale', 'org'] as const) { expect(u[k]).toBeGreaterThanOrEqual(0); expect(u[k]).toBeLessThanOrEqual(100) }
  }
  for (const f of Object.values(t.forces)) for (const k of ['pool', 'reserve', 'dead', 'wounded', 'hidden'] as const) expect(f[k]).toBeGreaterThanOrEqual(-1e-6)
}

describe('provinces', () => {
  it('finds borders, coasts and sea lanes from shapes', () => {
    const g = grid(['aa.b', 'aa.b']).graph
    const at = (k: string) => g.list[g.at.get(k)!]
    expect(at('p0_0').land.map((i) => g.list[i].key).sort()).toEqual(['p0_1', 'p1_0'])
    expect(at('p1_0').sea.map((i) => g.list[i].key)).toContain('p3_0')
    expect(at('p3_0').port).toBe(1)
    expect(g.assumed).toBe(6)
  })
  it('accepts province data and manual links', () => {
    const g = grid(['ab'], { p0_0: { terrain: 'mountain', infra: 90, city: 3, cut: ['p1_0'] } }).graph
    expect(g.list[0]).toMatchObject({ terrain: 'mountain', infra: 90, city: 3 })
    expect(g.list[0].land).toEqual([])
    // A cut border still leaves a crossing, so nobody is unreachable.
    expect(g.list[0].sea).toEqual([1])
  })
  it('draws a usable world for a game without a map', () => {
    const list = Array.from({ length: 12 }, (_, i) => ({ id: 'n' + i, name: 'N' + i, weight: 40 - i * 3, self: i === 0 }))
    const m = sketchMap(list, 3, 'x'), map = m.district.svgMap as { viewBox: string; shapes: Parameters<typeof buildGraph>[0] }
    const g = buildGraph(map.shapes, map.viewBox.split(' ').map(Number)), owners = m.worldMap.owners as Record<string, string>
    expect(new Set(Object.values(owners)).size).toBe(12)
    expect(g.list.every((p) => p.land.length + p.sea.length > 0)).toBe(true)
    expect(JSON.stringify(sketchMap(list, 3, 'x'))).toBe(JSON.stringify(m))
  })
})

describe('movement and fronts', () => {
  it('scenario 1: two countries, three provinces', () => {
    const s = scene(['aab'])
    enlist(s.t, s.e, 'a')
    declare(s.t, s.e, 'a', 'b', 'incident', 'punish')
    const x = index(s.t, s.e), u = s.t.units.find((v) => v.owner === 'a' && v.type === 'infantry')!
    u.auto = false
    if (u.at !== 'p0_0') { expect(order(s.t, s.e, u.id, 'p0_0')).toBe(''); advance(s.t, s.e, 12); expect(u.at).toBe('p0_0') }
    expect(order(s.t, s.e, u.id, 'p1_0')).toBe('')
    advance(s.t, s.e, 1)
    expect(u.at).toBe('p0_0')
    advance(s.t, s.e, 9)
    expect(u.at).toBe('p1_0')
    expect(s.t.fronts).toHaveLength(1)
    expect(s.t.fronts[0].cells).toEqual([['p1_0'], ['p2_0']])
    expect(u.supply).toBeGreaterThan(0.6)
    expect(reach(s.t, s.e, x, 'a')[1]).toBeGreaterThan(0.5)
  })
  it('refuses entry into a country at peace', () => {
    const s = scene(['aab'])
    enlist(s.t, s.e, 'a')
    const u = s.t.units.find((v) => v.owner === 'a' && v.type === 'infantry')!
    expect(order(s.t, s.e, u.id, 'p2_0')).toBe('access')
    s.t.grants.push('a>b')
    advance(s.t, s.e, 1)
    expect(order(s.t, s.e, u.id, 'p2_0')).toBe('')
  })
  it('scenario 2: coalitions fight on several fronts at once', () => {
    const s = scene(['ccaadd', 'ccaadd', 'bbaaee', 'bbaaee'], { a: { gdp: 120, population: 110 } }, { auto: 'all' })
    for (const k of ['b', 'c', 'd']) declare(s.t, s.e, k, 'a', 'claim', 'territory')
    advance(s.t, s.e, 7)
    expect(new Set(s.t.fronts.map((f) => f.a + f.b)).size).toBeGreaterThanOrEqual(3)
    const assigned = new Set(s.t.units.filter((u) => u.owner === 'a' && u.front).map((u) => u.front))
    expect(assigned.size).toBeGreaterThanOrEqual(3)
    run(s, 12, () => true, () => check(s.t))
  })
  it('updates only the line around a province that changes hands', () => {
    const s = scene(['aabb', 'aabb'])
    declare(s.t, s.e, 'b', 'a', 'none', 'punish')
    const x = index(s.t, s.e)
    seize(s.t, x, s.graph.at.get('p1_0')!, 'b')
    const line = new Set(x.line)
    forget(s.t)
    expect(new Set(index(s.t, s.e).line)).toEqual(line)
  })
  it('scenario 3: an exclave is supplied by sea or not at all', () => {
    const s = scene(['aab.a', 'aab.a'], {}, { auto: 'all' })
    enlist(s.t, s.e, 'a')
    const far = s.graph.at.get('p4_0')!, r = reach(s.t, s.e, index(s.t, s.e), 'a')
    expect(r[far]).toBeGreaterThan(0.3)
    expect(r[far]).toBeLessThan(r[s.graph.at.get('p0_0')!])
    declare(s.t, s.e, 'b', 'a', 'claim', 'territory')
    // Without ships on its side the exclave lives on less.
    for (const u of s.t.units) if (u.owner === 'a' && s.e.c.unit(u.type).branch === 'sea') u.men = 0
    index(s.t, s.e).supply.clear()
    expect(reach(s.t, s.e, index(s.t, s.e), 'a')[far]).toBeLessThan(r[far])
    run(s, 8, () => true, () => check(s.t))
  })
})

describe('battles', () => {
  it('follows strength, ground, supply and arms', () => {
    const s = scene(['ab'], {}, { province: { p1_0: { terrain: 'plains', infra: 50 } } })
    declare(s.t, s.e, 'a', 'b', 'incident', 'punish')
    const x = index(s.t, s.e), A = s.t.units.filter((u) => u.owner === 'a' && s.e.c.unit(u.type).branch === 'land'), D = s.t.units.filter((u) => u.owner === 'b' && s.e.c.unit(u.type).branch === 'land')
    const at = s.graph.at.get('p1_0')!, base = odds(s.t, s.e, x, at, A, D).ratio
    for (const [k, v] of [['supply', 0.2], ['gear', 0.3], ['org', 30], ['morale', 20], ['training', 10]] as const) {
      const weak = A.map((u) => ({ ...u, [k]: v }))
      expect(odds(s.t, s.e, x, at, weak, D).ratio, k).toBeLessThan(base)
    }
    x.g.list[at].terrain = 'mountain'
    expect(odds(s.t, s.e, x, at, A, D).ratio).toBeLessThan(base)
  })
  it('is not settled by one draw', () => {
    const won: boolean[] = []
    for (let seed = 1; seed <= 12; seed++) {
      const s = scene(['aabb', 'aabb'], { b: { gdp: 200, population: 160, military: 70 } }, { auto: 'all', seed })
      declare(s.t, s.e, 'b', 'a', 'claim', 'territory')
      advance(s.t, s.e, 180)
      won.push((s.t.wars[0].score) > 0)
    }
    expect(won.every(Boolean)).toBe(true)
  })
  it('keeps the same result for thirty single days and one month', () => {
    const go = (step: number) => {
      const s = scene(['aabbcc', 'aabbcc'], {}, { auto: 'all' })
      declare(s.t, s.e, 'b', 'a', 'claim', 'territory')
      for (let m = 0; m < 6; m++) { month(s.w, { auto: () => true }); for (let d = 0; d < 30; d += step) advance(s.t, s.e, step) }
      return JSON.stringify(saved(s.t))
    }
    expect(go(1)).toBe(go(30))
  })
})

describe('war economy', () => {
  it('leaves a world without war untouched', () => {
    const a = five(), b = five()
    b.strain = {}
    for (let i = 0; i < 12; i++) { month(a, { auto: () => false }); month(b, { auto: () => false }) }
    expect(savedWorld(a)).toEqual(savedWorld(b))
    expect('strain' in savedWorld(b)).toBe(false)
  })
  it('draws food, fuel and arms from the national market', () => {
    const s = scene(['aabb', 'aabb'], {}, { auto: 'all' }), stock = s.w.market.cells.a.arms.stock, oil = s.w.market.cells.a.oil.stock
    declare(s.t, s.e, 'b', 'a', 'claim', 'territory')
    advance(s.t, s.e, 28)
    expect(s.w.market.cells.a.arms.stock).toBeLessThan(stock)
    expect(s.w.market.cells.a.oil.stock).toBeLessThan(oil)
  })
  it('total mobilisation makes arms and costs civilian output', () => {
    const go = (economy: 'civil' | 'total') => {
      const s = scene(['ab'], {}, { auto: [] })
      enlist(s.t, s.e, 'a'); s.t.forces.a.economy = economy; s.t.forces.a.target = economy === 'total' ? 3 : 0
      for (const u of s.t.units) u.gear = 0.2
      let arms = 0
      run(s, 10, () => false, () => { arms += s.w.market.reports.a.arms.made })
      return { arms, goods: s.w.market.reports.a.consumer.made, out: conditions(s.w, 'a').output, cost: s.t.forces.a.cost }
    }
    const peace = go('civil'), war = go('total')
    expect(war.arms).toBeGreaterThan(peace.arms * 1.2)
    expect(war.goods).toBeLessThan(peace.goods)
    expect(war.out).toBeLessThan(peace.out)
    expect(war.cost).toBeGreaterThan(peace.cost * 1.8)
  })
  it('scenario 4: a long war wears out money, people and consent', () => {
    const s = scene(['aaabbb', 'aaabbb'], {}, { auto: 'all' })
    declare(s.t, s.e, 'b', 'a', 'none', 'territory')
    const due: number[] = []
    // Peace talks are held back to follow the burden itself.
    run(s, 36, (id) => id === '', () => { check(s.t); s.t.wars[0].start = s.t.day; due.push(s.t.forces.a.due) })
    const b = s.t.forces.b
    expect(s.t.wars[0].status).toBe('active')
    expect(b.exhaustion).toBeGreaterThan(40)
    expect(b.support).toBeLessThan(30)
    expect(b.debt).toBeGreaterThan(1)
    expect(due[35]).toBeGreaterThan(due[11])
  }, 20000)
})

describe('politics and peace', () => {
  it('asks for a cause and finds the legal obstacle', () => {
    const s = scene(['ab'])
    expect(causes(s.t, s.e, 'a', 'b')).toContain('none')
    s.t.claims.p1_0 = ['a']
    expect(causes(s.t, s.e, 'a', 'b')[0]).toBe('claim')
    expect(declareError(s.t, s.e, 'a', 'a')).toBe('country')
    declare(s.t, s.e, 'a', 'b', 'claim', 'territory')
    expect(declareError(s.t, s.e, 'a', 'b')).toBe('war')
    expect(s.w.relations['a>b'].manual).toBe('war')
  })
  it('scenario 5: truce, ratified peace and return of control', () => {
    const s = scene(['aabb', 'aabb'], {}, { auto: ['b'] })
    const war = declare(s.t, s.e, 'b', 'a', 'claim', 'territory'), x = index(s.t, s.e)
    seize(s.t, x, s.graph.at.get('p1_0')!, 'b'); seize(s.t, x, s.graph.at.get('p1_1')!, 'b')
    truce(s.t, s.e, war, 60, [])
    advance(s.t, s.e, 30)
    expect(s.t.battles).toEqual([])
    expect(s.t.control.p1_0).toBe('b')
    const terms = { ...noTerms(), cede: { p1_1: 'b' } }
    expect(sealed(s.t, s.e, war, terms, 'b', [])).toBe(true)
    const deal = s.w.treaties.find((v) => v.id === war.deal!.treaty)!
    for (const id of ['a', 'b']) deal.ratified[id] = { steps: ['executive'], done: ['executive'], result: 'pass' }
    enforceTreaties(s.w)
    const r = advance(s.t, s.e, 30)
    expect(war.status).toBe('ended')
    expect(r.owners).toEqual({ p1_1: 'b' })
    expect(s.t.control).toEqual({})
    expect(s.w.relations['a>b'].manual).not.toBe('war')
    expect(s.t.units.filter((u) => !u.sea && s.e.owners[u.at] !== u.owner)).toEqual([])
    expect(s.t.claims.p1_1).toContain('a')
  })
  it('resumes the war when ratification fails', () => {
    const s = scene(['ab'], {}, { auto: ['b'] }), war = declare(s.t, s.e, 'a', 'b', 'incident', 'punish')
    sealed(s.t, s.e, war, noTerms(), 'a', [])
    s.w.treaties.find((v) => v.id === war.deal!.treaty)!.stage = 'rejected'
    advance(s.t, s.e, 30)
    expect(war.status).toBe('active')
  })
  it('accepts harsh terms only when the war is going badly', () => {
    const s = scene(['aabb', 'aabb']), war = declare(s.t, s.e, 'a', 'b', 'claim', 'territory')
    const terms = { ...noTerms(), payer: 'b', percent: 2, months: 36 }
    expect(weigh(s.t, s.e, war, terms, 'b').accept).toBe(false)
    war.score = 70; war.start = -400; s.t.forces.b.exhaustion = 80; s.t.forces.b.support = 15
    expect(weigh(s.t, s.e, war, terms, 'b').accept).toBe(true)
  })
  it('wars end without the player', () => {
    let ended = 0
    for (let seed = 1; seed <= 6; seed++) {
      const s = scene(['aabbcc', 'aabbcc'], { b: { gdp: 60 } }, { auto: 'all', seed, home: 'c' })
      declare(s.t, s.e, 'b', 'a', 'claim', 'territory')
      run(s, 48, () => true, () => check(s.t))
      if (s.t.wars.some((w) => w.status === 'ended')) ended++
    }
    expect(ended).toBe(6)
  }, 30000)
  it('stays bounded and ends its wars over twenty years in several worlds', () => {
    for (const seed of [11, 23, 37, 51]) {
      const s = scene(['aabbcc', 'aabbcc', 'ddeeff', 'ddeeff'], { a: { population: 60, gdp: 1.4 }, b: { population: 20, gdp: 0.3, democracy: 20 }, c: { population: 80, gdp: 0.9, democracy: 25, stability: 35 }, e: { population: 15, gdp: 0.5 } }, { auto: 'all', seed })
      declare(s.t, s.e, 'c', 'b', 'claim', 'territory')
      let owners = s.owners
      for (let m = 0; m < 240; m++) {
        month(s.w, { auto: () => true })
        for (const v of s.w.treaties) if (v.stage === 'ratifying') v.stage = 'force'
        Object.assign(owners, advance(s.t, s.e, 30).owners)
      }
      check(s.t)
      // A war may last for years but must not freeze.
      for (const w of s.t.wars) if (w.status !== 'ended') expect(s.t.day - w.start).toBeLessThan(360 * 8)
      expect(s.t.units.length).toBeLessThan(400)
      for (const c of Object.values(s.w.countries)) { expect(c.profile.gdp).toBeGreaterThan(0); expect(c.profile.gdp).toBeLessThan(200) }
    }
  })
  it('reports to the government are brighter than the truth', () => {
    const s = scene(['ab'])
    enlist(s.t, s.e, 'a'); s.t.forces.a.graft = 0.5
    const u = s.t.units[0]; u.men = u.full * 0.5
    expect(told(s.t, s.e, u).men).toBeGreaterThan(u.men * 1.1)
    s.t.forces.a.audited = 90
    expect(told(s.t, s.e, u).men).toBeLessThan(u.men * 1.08)
  })
})

describe('choices of the player', () => {
  const world = (rows = ['aaabbb', 'aaabbb'], o = {}) => scene(rows, { a: { population: 40, gdp: 1 }, b: { population: 30, gdp: 0.6 } }, o)
  it('a winner settles with an enemy that has nothing left', () => {
    const s = world(undefined, { auto: 'all' }), w = declare(s.t, s.e, 'a', 'b', 'none', 'punish')
    const x = index(s.t, s.e)
    s.t.units = s.t.units.filter((u) => u.owner !== 'b'); forget(s.t)
    x.own.forEach((o, i) => { if (o === 'b') seize(s.t, index(s.t, s.e), i, 'a') })
    w.score = 100
    for (let k = 0; k < 90; k++) s.t.day++
    expect(bargain(s.t, s.e, w, 'a')).not.toBeNull()
    // The occupied country cannot call up new men for ever.
    const before = s.t.forces.b.reserve + s.t.forces.b.pool + s.t.forces.b.captured
    advance(s.t, s.e, 25)
    expect(s.t.forces.b.pool).toBeLessThanOrEqual(1)
    expect(s.t.forces.b.reserve + s.t.forces.b.pool + s.t.forces.b.captured).toBeCloseTo(before, 0)
  })
  it('keeps defending but does not attack in a war that parliament rejected', () => {
    const s = world(), w = declare(s.t, s.e, 'a', 'b', 'none', 'punish')
    s.t.barred.push(w.id)
    const u = s.t.units.find((v) => v.owner === 'a' && s.e.c.unit(v.type).branch === 'land')!
    expect(order(s.t, s.e, u.id, 'p3_0')).not.toBe('')
    advance(s.t, s.e, 60)
    expect(s.t.units.filter((v) => v.owner === 'a').some((v) => s.owners[v.at] === 'b')).toBe(false)
    expect(saved(s.t).barred).toEqual([w.id])
  })
  it('scenario 8: staff, national and direct control share one state', () => {
    const s = world(); declare(s.t, s.e, 'a', 'b', 'none', 'punish')
    const u = s.t.units.find((v) => v.owner === 'a' && s.e.c.unit(v.type).branch === 'land')!
    u.auto = false
    for (const [delegate, direct] of [[true, false], [false, false], [false, true], [true, false]] as const) {
      const before = JSON.stringify(saved(s.t))
      Object.assign(s.e, { delegate, direct, cap: 1 })
      expect(JSON.stringify(saved(s.t))).toBe(before)
      advance(s.t, s.e, 30)
      check(s.t)
      // Without approval the staff cannot go beyond partial mobilisation.
      expect(s.t.forces.a.level).toBeLessThanOrEqual(1)
    }
    expect(u.auto).toBe(false)
  })
  it('an ally may leave at the cost of trust', () => {
    const s = scene(['aabbcc', 'aabbcc'], {}, {})
    const w = declare(s.t, s.e, 'c', 'b', 'none', 'punish')
    w.a.push('a'); enlist(s.t, s.e, 'a'); forget(s.t)
    expect(leave(s.t, s.e, w, 'c')).toBe(false)
    const trust = relation(s.w, 'c', 'a').trust
    expect(leave(s.t, s.e, w, 'a')).toBe(true)
    expect(w.a).toEqual(['c'])
    expect(relation(s.w, 'c', 'a').trust).toBeLessThan(trust)
    advance(s.t, s.e, 60); check(s.t)
  })
})

describe('saves and limits', () => {
  it('scenario 6: a war continues the same after a reload', () => {
    const s = scene(['aabb', 'aabb'], {}, { auto: 'all' })
    declare(s.t, s.e, 'b', 'a', 'claim', 'territory')
    run(s, 3)
    advance(s.t, s.e, 11)
    const t2 = restore(JSON.parse(JSON.stringify(saved(s.t))))
    expect(t2).toEqual(saved(s.t))
    const w2 = structuredClone(s.w), e2 = { ...s.e, w: w2 }
    for (let i = 0; i < 90; i++) { advance(s.t, s.e, 1); advance(t2, e2, 1) }
    expect(saved(t2)).toEqual(saved(s.t))
  })
  it('follows the player to another map in the middle of a war', () => {
    const s = scene(['aabb', 'aabb'], {}, { auto: 'all' }), next = grid(['.ab.', '.ab.'], {})
    declare(s.t, s.e, 'a', 'b', 'incident', 'punish'); advance(s.t, s.e, 40)
    s.t.depots.push('p0_0'); s.t.claims.p3_0 = ['a']
    const other = grid(['cab'])
    for (const m of [next, other, grid(['bb'])]) {
      Object.assign(s.e, { g: m.graph, owners: m.owners })
      advance(s.t, s.e, 60); check(s.t)
      for (const u of s.t.units) expect(m.graph.at.has(u.at)).toBe(true)
    }
    expect(s.t.depots).toEqual([])
  })
  it('reads damaged and empty saves', () => {
    for (const v of [null, {}, [], { version: 1 }, { version: 1, units: [1, null, { id: 'x' }], wars: [{ id: 'w', a: ['a'] }], forces: { a: null }, control: 3 }, { version: 9, day: 4 }]) expect(sound(restore(v, 4, 'a'))).toBe('')
  })
  it('scenario 7: switching off ends wars and removes every burden', () => {
    const s = scene(['aabb', 'aabb'], {}, { auto: 'all' })
    declare(s.t, s.e, 'b', 'a', 'claim', 'territory')
    run(s, 2)
    expect(s.w.strain).toBeTruthy()
    close(s.t, s.e)
    expect(s.w.strain).toBeUndefined()
    expect(s.t.control).toEqual({})
    expect(s.w.relations['a>b'].manual).not.toBe('war')
    expect(restoreWorld(JSON.parse(JSON.stringify(savedWorld(s.w))))).toBeTruthy()
  })
  it('a provider changes units without touching the rules', () => {
    const provider = { id: 'bronze', catalog: () => ({ version: 1 as const, units: [{ ...defaultCatalog.units[0], id: 'spear', fuel: {} }, { ...defaultCatalog.units[2], id: 'chariot', fuel: {} }] }), access: (id: string) => (id === 'a' ? ['spear'] : null) }
    const s = scene(['ab'], {}, { provider })
    enlist(s.t, s.e, 'a'); enlist(s.t, s.e, 'b')
    expect(new Set(s.t.units.filter((u) => u.owner === 'a').map((u) => u.type))).toEqual(new Set(['spear']))
    expect(content(provider).unit('armor').id).toBe('armor')
    declare(s.t, s.e, 'b', 'a', 'claim', 'territory')
    advance(s.t, s.e, 90); check(s.t)
  })
  it('ignores the identity of countries', () => {
    const go = (ids: string) => {
      const [a, b] = ids, s = scene([a + a + b + b, a + a + b + b], {}, { auto: 'all' })
      declare(s.t, s.e, b, a, 'claim', 'territory'); run(s, 6)
      return s.t.units.map((u) => Math.round(u.men))
    }
    expect(go('ab')).toEqual(go('xy'))
  })
  it('scenario 9: a large map stays fast', () => {
    const N = 40, rows = Array.from({ length: 25 }, (_, r) => Array.from({ length: N }, (_, c) => String.fromCharCode(65 + Math.floor(c / 5) + 8 * Math.floor(r / 5))).join(''))
    const t0 = performance.now(), s = scene(rows, {}, { auto: 'all' }), built = performance.now() - t0
    for (const [p, q] of [['A', 'B'], ['C', 'D'], ['J', 'K'], ['Q', 'R'], ['L', 'M']]) declare(s.t, s.e, p, q, 'claim', 'territory')
    const t1 = performance.now()
    advance(s.t, s.e, 180)
    const day = (performance.now() - t1) / 180
    console.log(`1000 provinces, ${Object.keys(s.w.countries).length} countries: world and graph ${built.toFixed(0)} ms, ${day.toFixed(2)} ms per day`)
    check(s.t)
    expect(day).toBeLessThan(25)
  }, 30000)
})
void createWorld; void bargain; void held; void landPower; void settle

describe('remap', () => {
  it('moves everything that stands on a province when provinces are merged or split', () => {
    const s = scene(['aab']), t = s.t; enlist(t, s.e, 'a')
    const home = t.units.find((u) => !u.sea)!, from = home.at, to = s.e.g.list[s.e.g.list[s.e.g.at.get(from)!].land[0]].key
    t.control[from] = 'x'; t.damage[from] = 40; t.damage[to] = 10; t.depots = [from, to]
    t.battles = []; t.fronts = []
    remap(t, { [from]: to })
    expect(JSON.stringify([t.control, t.damage, t.unrest, t.claims, t.depots, t.units.map((u) => [u.at, u.path])])).not.toContain(JSON.stringify(from))
    expect([t.damage[to], t.depots, home.at]).toEqual([40, [to], to])
    remap(t, {}, { fresh: to })
    expect([t.damage.fresh, t.control.fresh]).toEqual([40, t.control[to]])
    expect(home.at).toBe(to)
  })
})
