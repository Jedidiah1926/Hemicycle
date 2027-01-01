import { describe, expect, it } from 'vitest'
import { createCatalog, createDlc, testOwnership, type CatalogData } from '../../content/dlc'
import * as E from '../eras'
import type { Pack, StartEntry, State } from '../eras/types'
import * as I from '../international'
import { touch } from '../international/diplomacy'
import * as T from './index'

const base = E.mergePacks(E.sourcesOf([])), C = base.content
const clone = <V>(v: V): V => JSON.parse(JSON.stringify(v))
const make = (id: string, more: Partial<StartEntry> = {}, seed = 5, content = C, others: string[] = []) => E.createState(content, { ...content.starts.get(id)!, ...more }, { seed, home: 'a', others: others.map((x) => ({ id: x })) })
const run = (s: State, years: number, content = C, auto = true) => { for (let i = 0; i < years * 12; i++) E.advance(content, s, { auto: () => auto }); return s }
const reading = (s: State) => E.read(s.countries.a)

describe('the network', () => {
  it('covers all sixteen fields without loops, and each technology can be reached', () => {
    expect(base.issues).toEqual([])
    expect(C.techs.size).toBeGreaterThan(200)
    for (const f of E.techFields) expect([...C.techs.values()].filter((t) => t.field === f).length, f).toBeGreaterThan(3)
    for (const s of ['ancient', 'contemporary']) { const r = reading(make(s)); for (const t of C.techs.values()) expect(T.route(C, r, t.id, true), t.id).not.toBeNull() }
  })
  it('has junctions: several ways in, and several ways on', () => {
    const list = [...C.techs.values()]
    expect(list.filter((t) => T.needs(t.requires).filter((n) => !n.optional).length > 1).length).toBeGreaterThan(40)
    expect(list.filter((t) => T.needs(t.requires).some((n) => n.optional)).length).toBeGreaterThan(5)
    expect([...T.followers(C).values()].filter((x) => x.length > 1).length).toBeGreaterThan(40)
  })
})

describe('routes and dates', () => {
  it('lists every step before what needs it, and takes the cheaper of two ways', () => {
    const r = reading(make('modern')), way = T.route(C, r, 'internet', true)!
    expect(way.steps.at(-1)).toBe('internet')
    const known = new Set(r.techs)
    for (const id of way.steps) { for (const n of T.needs(C.techs.get(id)!.requires)) if (!n.optional) expect(known.has(n.id), `${id} needs ${n.id}`).toBe(true); known.add(id) }
    const two: Pack = { techs: [{ id: 'dear', name: 'd', cost: 90 }, { id: 'cheap', name: 'c', cost: 5 }, { id: 'goal', name: 'g', requires: { any: [{ tech: 'dear' }, { tech: 'cheap' }] } }] }
    const c2 = E.mergePacks(E.sourcesOf([{ id: 'm', pack: two }])).content
    expect(T.route(c2, r, 'goal', false)!.steps).toEqual(['cheap', 'goal'])
  })
  it('names what research cannot supply, and refuses invented technology in an ordinary world', () => {
    const own: Pack = { techs: [{ id: 'gated', name: 'g', requires: { metric: 'admin', gte: 99 } }] }
    const c2 = E.mergePacks(E.sourcesOf([{ id: 'm', pack: own }])).content, r = reading(make('ancient'))
    expect(T.route(c2, r, 'gated', false)!.obstacles).toEqual([{ metric: 'admin', gte: 99 }])
    expect(T.route(C, r, 'precision-steam', false)).toBeNull()
  })
  it('foretells finishing dates within reason, and changes nothing by asking', () => {
    const ratio: number[] = []
    for (const seed of [1, 2, 3, 4]) {
      const s = make('modern', {}, seed), c = s.countries.a, r = reading(s), want = T.route(C, r, 'electricity', s.alternate)!.steps
      T.setQueue(C, c, want, r)
      const before = clone(s), due = T.forecast(C, c, c.research.queue, s.alternate, () => 0).get('electricity')!
      expect(s).toEqual(before)
      let m = 0
      while (!c.techs.includes('electricity') && m < 1200) { E.advance(C, s, { auto: () => false }); m++ }
      ratio.push(m / due)
    }
    const mean = ratio.reduce((a, b) => a + b, 0) / ratio.length
    expect(mean).toBeGreaterThan(0.6); expect(mean).toBeLessThan(1.5)
  })
})

describe('research', () => {
  it('follows the queue, in its order, and runs several projects at once', () => {
    const s = make('contemporary'), c = s.countries.a, ids = T.open(C, reading(s), false).map((t) => t.id).slice(-4)
    const before = T.agenda(C, reading(s), false)
    T.setQueue(C, c, ids, reading(s))
    const after = T.agenda(C, reading(s), false), of = (l: T.Project[], id: string) => l.find((x) => x.t.id === id)!.share
    for (const id of ids.slice(0, T.slots(reading(s)))) expect(of(after, id)).toBeGreaterThan(of(before, id))
    expect(of(after, ids[0])).toBeGreaterThan(of(after, ids[1]))
    expect(after.reduce((a, x) => a + x.share, 0)).toBeLessThanOrEqual(1 + 1e-9)
  })
  it('gains from universities, trained people, openness and a licence, and costs money', () => {
    const s = make('modern'), c = s.countries.a, x = T.agenda(C, reading(s), false)[0], pace = () => T.pace(reading(s), x, 0.5), p0 = pace()
    c.research.open = 100; expect(pace()).toBeGreaterThan(p0); c.research.open = 50
    c.research.talent = 90; expect(pace()).toBeGreaterThan(p0); c.research.talent = 50
    c.research.licences = { [x.t.id]: 'b' }; expect(pace()).toBeGreaterThan(p0)
    const before = E.budgetCost(C, s)
    c.research.fund.univ = 80
    expect(E.budgetCost(C, s)).toBeGreaterThan(before)
    expect(T.labTargets(reading(s)).univ).toBeGreaterThan(T.labTargets(reading(make('modern'))).univ)
  })
  it('suffers setbacks that teach something, and never gets stuck on them', () => {
    const s = run(make('modern', {}, 9), 60), kinds = new Set(s.log.map((e) => e.kind))
    const all = new Set<string>()
    const t = make('contemporary', {}, 3)
    for (let i = 0; i < 360; i++) for (const e of E.advance(C, t, { auto: () => true })) all.add(e.kind)
    expect(all.has('tech-setback')).toBe(true); expect(all.has('tech-market')).toBe(true); expect(all.has('tech-half')).toBe(true)
    expect(kinds.has('tech')).toBe(true)
  })
  it('moves trained people towards the country that draws them', () => {
    const s = make('contemporary', {}, 5, C, ['b'])
    Object.assign(s.countries.b.metrics, { schooling: 15, unrest: 90, legitimacy: 10 })
    const avg = (T.attraction(E.read(s.countries.a)) + T.attraction(E.read(s.countries.b))) / 2
    expect(T.migration(E.read(s.countries.a), avg)).toBeGreaterThan(0)
    const out = T.migration(E.read(s.countries.b), avg)
    expect(out).toBeLessThan(0)
    s.countries.b.research.talentPolicy = 'keep'
    expect(T.migration(E.read(s.countries.b), avg)).toBeGreaterThan(out)
  })
})

describe('from invention to use', () => {
  it('does nothing until it is on the market, then spreads slowly and not past what conditions allow', () => {
    const s = make('modern'), c = s.countries.a
    const transport = (share: number) => { if (share < 1) c.adoption.railways = share; else delete c.adoption.railways; return E.capacity(C, reading(s), 'transport') }
    expect(transport(0.5)).toBeGreaterThan(transport(0.05)); expect(transport(1)).toBeGreaterThan(transport(0.5))
    c.techs.push('telephone'); c.pilot.telephone = 0
    expect(T.share(reading(s), 'telephone')).toBe(0)
    let first = 0, last = 0
    for (let i = 1; i <= 600; i++) { E.advance(C, s, { auto: () => false }); const a = T.share(reading(s), 'telephone'); if (a > 0 && !first) first = i; expect(a).toBeLessThanOrEqual(1); last = a }
    expect(first).toBeGreaterThan(6); expect(last).toBeGreaterThan(0.02)
    expect(T.ceiling(reading(make('ancient')), C.techs.get('telephone')!).value).toBeLessThan(T.ceiling(reading(make('contemporary')), C.techs.get('telephone')!).value)
  })
  it('lets policy quicken or hold back the spread', () => {
    const t = C.techs.get('solar-grid')!, r = reading(make('contemporary')), none = new Map(), v = T.speed(r, t, none), top = T.ceiling(r, t).value
    r.c.research.support = [t.id]; expect(T.speed(r, t, none)).toBeGreaterThan(v)
    r.c.research.support = []; r.c.research.restrain = [t.id]; expect(T.speed(r, t, none)).toBeLessThan(v); expect(T.ceiling(r, t).value).toBeLessThan(top)
  })
  it('wears out older technology as its replacement spreads', () => {
    const s = make('contemporary'), c = s.countries.a
    if (!c.techs.includes('telephone')) c.techs.push('telephone')
    c.adoption.telephone = 0.01; const young = T.use(C, reading(s), 'telegraph')
    delete c.adoption.telephone; expect(T.use(C, reading(s), 'telegraph')).toBeLessThan(young)
  })
  it('settles on standards, where changing over costs part of the spread', () => {
    const s = make('contemporary', {}, 5, C, ['b', 'c']), c = s.countries.a
    run(s, 1)
    const id = 'internet', was = c.research.standard[id], other = C.techs.get(id)!.standards!.find((o) => o.id !== was)!.id, before = T.share(reading(s), id)
    expect(was).toBeTruthy()
    expect(T.switchStandard(c, id, other)).toBe(true); expect(T.share(reading(s), id)).toBeLessThan(before)
    expect(T.switchStandard(c, id, other)).toBe(false)
  })
  it('reaches rich and built-up regions first, while the average stays the national figure', () => {
    const t = C.techs.get('internet')!, list: T.Region[] = [{ id: 'x', pop: 5, income: 1.8, urban: 1.5, roads: 1.2 }, { id: 'y', pop: 3, income: 0.7, urban: 0.6 }, { id: 'z', pop: 2, income: 0.4, urban: 0.3, roads: 0.5 }]
    for (const a of [0.03, 0.3, 0.9]) {
      const v = T.regional(list, t, a)
      expect((5 * v.x + 3 * v.y + 2 * v.z) / 10).toBeCloseTo(a, 6)
      expect(v.x).toBeGreaterThan(v.y); expect(v.y).toBeGreaterThan(v.z)
      const hub = T.regional(list, t, a, ['z']); expect(hub.z).toBeGreaterThan(v.z); expect((5 * hub.x + 3 * hub.y + 2 * hub.z) / 10).toBeCloseTo(a, 6)
    }
    expect(T.regional(list, t, 0)).toEqual({ x: 0, y: 0, z: 0 }); expect(T.regional([], t, 0.5)).toEqual({})
    const s = make('contemporary', { alternate: true }); s.countries.a.adoption = { internet: 0.4, 'machine-learning': 0.3, robotics: 0.3 }
    const z = (id: string) => E.score(T.inRegion(C, reading(s), list, id), [{ on: ['tech.internet'], w: 1 }])
    expect(z('x')).toBeGreaterThan(z('z') + 0.2)
  })
})

describe('politics and society', () => {
  it('has effects that depend on the country, not only good ones', () => {
    const signs = new Set([...C.techs.values()].flatMap((t) => T.expected(C, reading(make('contemporary')), t.id).filter((x) => ['unrest', 'inequality', 'legitimacy'].includes(x.metric)).map((x) => Math.sign(['legitimacy'].includes(x.metric) ? -x.change : x.change))))
    expect(signs.has(1)).toBe(true); expect(signs.has(-1)).toBe(true)
    // The same network costs more trust where information was held tight.
    const trust = (information: number) => { const s = make('contemporary'); s.countries.a.metrics.information = information; s.countries.a.adoption.internet = 0.01; return T.expected(C, reading(s), 'internet').find((x) => x.metric === 'legitimacy')?.change ?? 0 }
    expect(trust(10)).not.toBeCloseTo(trust(90), 1)
  })
  it('opens and shuts the way to foreign methods with relations', () => {
    const w = I.createWorld({ seed: 3, home: 'a', countries: ['a', 'b'].map((id) => ({ id, name: id })) } as never), rel = touch(w, 'a', 'b'), plain = T.channelBetween(w, 'a', 'b')
    rel.trust = 95; expect(T.channelBetween(w, 'a', 'b')).toBeGreaterThan(plain)
    w.sanctions.push({ id: 's', target: 'a', senders: ['b'], measures: [{ type: 'tech', level: 100 }], since: 0, until: null, reason: '', org: '' }); expect(T.channelBetween(w, 'a', 'b')).toBe(0)
    w.sanctions.length = 0; rel.severed = true; expect(T.channelBetween(w, 'a', 'b')).toBe(0); expect(T.channelBetween(w, 'a', 'zz')).toBe(1)
  })
  it('puts people out of work with automation, longer lives with medicine', () => {
    const r = reading(make('contemporary')), old = reading(make('medieval'))
    expect(T.society(C, r).life).toBeGreaterThan(T.society(C, old).life + 20)
    const s = make('contemporary'), j = T.society(C, reading(s)).jobs; s.countries.a.techs.push('general-automation')
    expect(T.society(C, reading(s)).jobs).toBeLessThan(j)
  })
  it('opens disputes while a technology spreads, and lets them rest afterwards', () => {
    const s = make('contemporary'), heat = (a: number) => { s.countries.a.adoption.internet = a; return E.rivalries(C, reading(s)).find((x) => x.rivalry.id === 'net-shutdown')?.heat ?? 0 }
    expect(heat(0.5)).toBeGreaterThan(heat(0.02)); expect(heat(0.5)).toBeGreaterThan(heat(0.96))
  })
})

describe('the long run', () => {
  it('leads from antiquity to the future without standing still or running away', () => {
    const s = make('ancient', { alternate: true })
    let last = s.countries.a.techs.length, still = 0
    for (let y = 0; y < 700 && s.countries.a.era !== 'future'; y += 20) {
      run(s, 20)
      const n = s.countries.a.techs.length
      still = n > last ? 0 : still + 20; last = n
      expect(still, `no progress by year ${y}`).toBeLessThan(80)
      expect(E.production(C, reading(s)).output).toBeLessThan(1)
      for (const k of E.metricIds) { expect(s.countries.a.metrics[k]).toBeGreaterThan(0); expect(s.countries.a.metrics[k]).toBeLessThan(100) }
    }
    expect(s.countries.a.era).toBe('future')
    expect(Math.abs(E.economyInput(C, s, 1).level)).toBeLessThanOrEqual(5)
  }, 60000)
  it('lets two alternate paths lead at once, each part of the profile on its own', () => {
    const s = make('contemporary', { alternate: true }), c = s.countries.a
    for (const t of ['heavy-diesel', 'synthetic-fuel', 'mass-loudspeakers', 'diesel-electric-works', 'private-networks', 'assembly-line']) if (!c.techs.includes(t)) c.techs.push(t)
    Object.assign(c.metrics, { capital: 90, information: 85, automation: 70, surveillance: 75, industry: 85, central: 75, media: 85 }); c.power = { combustion: 0.7, compute: 0.3 }
    const z = Object.fromEntries(T.regionPaths(C, reading(s), true).map((p) => [p.id, p.z]))
    expect(z.dieselpunk).toBeGreaterThan(0.5); expect(z.cyberpunk).toBeGreaterThan(0.5)
    const p = T.profile(C, reading(s))
    expect(p.era).toBe('contemporary'); expect(p.power[0].id).toBe('combustion'); expect(T.townForms).toContain(p.town)
    c.power = { steam: 1 }; expect(T.profile(C, reading(s)).era).toBe('contemporary')
  })
  it('is the same twice with the same seed', () => { expect(run(make('modern', {}, 7), 25)).toEqual(run(make('modern', {}, 7), 25)) })
  it('copes with many more technologies', () => {
    const many: Pack = { techs: Array.from({ length: 480 }, (_, i) => ({ id: `m${i}`, name: `M${i}`, field: E.techFields[i % 16], cost: 10, ...(i > 15 ? { requires: { all: [{ tech: `m${i - 16}` }, { tech: `m${i - 9}` }] } } : {}) })) }
    const m = E.mergePacks(E.sourcesOf([{ id: 'many', pack: many }]))
    expect(m.issues).toEqual([]); expect(m.content.techs.size).toBeGreaterThan(690)
    const s = make('contemporary', {}, 5, m.content, Array.from({ length: 20 }, (_, i) => 'n' + i)), t0 = performance.now()
    run(s, 2, m.content)
    expect(performance.now() - t0).toBeLessThan(6000)
    const t1 = performance.now(); T.layout(m.content); T.forecast(m.content, s.countries.a, ['m400'], false, () => 0)
    expect(performance.now() - t1).toBeLessThan(3000)
  }, 30000)
})

describe('saves', () => {
  it('takes up a save from before this system without moving the country', () => {
    const now = make('modern'), old = clone(now) as unknown as Record<string, unknown> & { countries: Record<string, Record<string, unknown>> }
    delete old.listed; delete old.elders
    for (const c of Object.values(old.countries)) { delete c.pilot; delete c.adoption; delete c.research; c.techs = ['alphabet', 'railways', 'telegraph', 'steelmaking', 'printing'] }
    const s = E.restore(old)!, before = clone(s.countries.a.metrics)
    E.update(C, s)
    for (const k of E.metricIds) expect(E.capacity(C, E.read(s.countries.a), k)).toBeCloseTo(E.capacity(C, E.read(E.restore(old)!.countries.a), k), 0)
    run(s, 1, C, false)
    for (const k of E.metricIds) expect(Math.abs(s.countries.a.metrics[k] - before[k]), k).toBeLessThan(8)
    expect(T.share(E.read(s.countries.a), 'railways')).toBe(1)
  })
  it('keeps queue, spread and policies through a round trip, and goes on the same', () => {
    const s = run(make('contemporary'), 4), c = s.countries.a
    T.setQueue(C, c, T.open(C, reading(s), false).slice(0, 3).map((t) => t.id), reading(s)); c.research.hubs = ['r1']; c.research.support = ['solar-grid']
    const back = E.restore(clone(s))!
    expect(back).toEqual(s); expect(run(back, 2)).toEqual(run(s, 2))
  })
  it('throws out nonsense', () => {
    const s = clone(make('modern')) as any
    Object.assign(s.countries.a, { pilot: 'x', adoption: { railways: 'no', telegraph: 9, '__proto__': 1 }, research: { queue: [1, null, 'electricity'], fund: { univ: 1e9 }, open: NaN, hubs: [3, 'a'], talentPolicy: 'zzz' } })
    const r = E.restore(s)!
    expect(r.countries.a.research.queue).toEqual(['electricity']); expect(r.countries.a.research.fund.univ).toBeLessThanOrEqual(100); expect(r.countries.a.research.hubs).toEqual(['a'])
    expect(() => run(r, 1)).not.toThrow()
    for (const v of Object.values(r.countries.a.adoption)) expect(v).toBeLessThanOrEqual(1)
  })
})

describe('the map interface', () => {
  const at = (start: string) => T.terrainTechnology(C, reading(make(start)), 'a')
  it('makes distance, mountains, climate and islands matter less as technology spreads', () => {
    const a = at('ancient'), b = at('contemporary')
    for (const k of ['roadCost', 'railCost', 'informationCost'] as const) { expect(b[k]).toBeLessThan(a[k]); expect(b[k]).toBeGreaterThan(0); expect(a[k]).toBeLessThanOrEqual(1) }
    for (const k of ['tunnelAccess', 'airAccess', 'waterRelief'] as const) { expect(b[k]).toBeGreaterThan(a[k]); expect(b[k]).toBeLessThan(1) }
    expect(b.coldRange).toBeGreaterThan(a.coldRange); expect(a.railCost).toBe(1)
  })
  it('answers ready-made questions', () => {
    const t = at('contemporary'), flat = { base: 1 }, pass = { base: 1, climb: 3 }
    expect(T.crossing(t, { ...flat, road: true })).toBeLessThan(T.crossing(t, flat))
    expect(T.crossing(t, { ...pass, tunnel: true })).toBeLessThan(T.crossing(t, pass))
    expect(T.remoteness(t, 1)).toBeLessThan(1); expect(T.waterShortage(t, 1)).toBeLessThan(1); expect(T.foodRange(t, 2)).toBeGreaterThan(2); expect(T.newsDelay(t, 10)).toBeLessThan(10)
    expect(T.fuelImports(t, 1)).toBe(0); expect(T.fuelImports(t, 0)).toBeGreaterThan(0)
    const s = make('contemporary'); const d = T.terrainTechnology(C, reading(s), 'a').energyDependence; s.countries.a.techs.push('fusion'); delete s.countries.a.pilot.fusion
    expect(T.terrainTechnology(C, reading(s), 'a').energyDependence).toBeLessThan(d)
  })
  it('works without a map: unknown places give null', () => {
    const s = make('contemporary'); s.countries.a.adoption['container-shipping'] = 0.3
    const p = T.terrainProvider(() => C, () => s, () => [{ id: 'r', pop: 1 }, { id: 'q', pop: 1, income: 0.3 }])
    expect(p.country('zz')).toBeNull(); expect(p.region('zz')).toBeNull(); expect(p.country('a')!.region).toBeNull(); expect(p.region('q')!.region).toBe('q')
    expect(T.terrainProvider(() => C, () => null, () => []).country('a')).toBeNull()
  })
})

describe('the graph', () => {
  it('never lays one card on another, and never runs a line through a card', () => {
    const l = T.layout(C), list = [...l.places.values()]
    expect(list.length).toBe(C.techs.size)
    for (const a of list) for (const b of list) if (a.id < b.id) expect(Math.abs(a.x - b.x) >= T.CARD.w || Math.abs(a.y - b.y) >= T.CARD.h, `${a.id} ${b.id}`).toBe(true)
    for (const t of C.techs.values()) for (const n of T.needs(t.requires)) {
      const a = l.places.get(n.id)!, b = l.places.get(t.id)!, w = T.wire(a, b)
      expect(a.col, `${n.id} before ${t.id}`).toBeLessThan(b.col)
      for (let i = 1; i < w.length; i++) {
        const [x0, y0] = w[i - 1], [x1, y1] = w[i]
        expect(x0 === x1 || y0 === y1).toBe(true)
        for (const c of list) {
          const hit = x0 === x1 ? x0 > c.x && x0 < c.x + T.CARD.w && Math.max(y0, y1) > c.y && Math.min(y0, y1) < c.y + T.CARD.h : y0 > c.y && y0 < c.y + T.CARD.h && Math.max(x0, x1) > c.x && Math.min(x0, x1) < c.x + T.CARD.w
          expect(hit, `${n.id} → ${t.id} through ${c.id}`).toBe(false)
        }
      }
    }
  })
  it('depends on the list alone', () => { expect(T.layout(C)).toEqual(T.layout(E.mergePacks(E.sourcesOf([])).content)) })
})

describe('official alternate history', () => {
  const data: CatalogData = { content: [{ id: T.ALTERNATE, kind: 'era', tier: 'exclusive', dlc: 'x1', name: { en: 'Alt' } }], dlcs: [{ id: 'x1', kind: 'expansion', name: { en: 'X' } }], packs: [] }
  const shop = (owned: string[]) => createDlc({ catalog: createCatalog(data), provider: testOwnership(owned), release: '1.7.9', store: { get: () => null, set: () => {} } } as never)
  it('is absent until the catalogue lists it, locked without the expansion, whole with it', async () => {
    expect(T.withAlternate(E.sourcesOf([]), () => false)).toHaveLength(1)
    const sources = T.withAlternate(E.sourcesOf([]), () => true)
    const shut = shop([]); await shut.refresh()
    const a = E.mergePacks(sources, shut.available)
    expect(a.issues).toEqual([]); expect(a.content.techs.size).toBe(C.techs.size); expect(a.locked.length).toBe(T.alternate.techs!.length + T.alternate.starts!.length)
    const open = shop(['x1']); await open.refresh()
    const b = E.mergePacks(sources, open.available)
    expect(b.issues).toEqual([]); expect(b.locked).toEqual([]); expect(b.content.techs.size).toBe(C.techs.size + T.alternate.techs!.length)
    for (const t of T.alternate.techs!) expect(C.techs.has(t.id)).toBe(false)
    const s = make('alt-diesel-net', {}, 5, b.content), z = Object.fromEntries(T.regionPaths(b.content, reading(s), true).map((p) => [p.id, p.z]))
    expect(z.dieselpunk).toBeGreaterThan(0.5); expect(z.cyberpunk).toBeGreaterThan(0.5)
    expect(() => run(s, 10, b.content)).not.toThrow()
  })
  it('leaves mods alone: players can write their own without it', () => {
    const own: Pack = { techs: [{ id: 'my-steam', name: 'Mine', kind: 'fictional', requires: { tech: 'precision-steam' }, terrain: { road: 0.2 } }] }
    expect(E.mergePacks(T.withAlternate(E.sourcesOf([{ id: 'me', pack: own }]), () => false)).content.techs.has('my-steam')).toBe(true)
  })
})
