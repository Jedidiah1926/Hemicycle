import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { createCatalog, createDlc, testOwnership, type CatalogData } from '../../content/dlc'
import * as E from './index'
import type { Country, Pack, Section, StartEntry, State } from './types'

const base = E.mergePacks(E.sourcesOf([]))
const C = base.content
const start = (id: string) => C.starts.get(id)!
const make = (id: string, more: Partial<StartEntry> = {}, seed = 5, content = C) => E.createState(content, { ...content.starts.get(id)!, ...more }, { seed, home: 'a' })
const run = (s: State, years: number, content = C, auto = true) => { for (let i = 0; i < years * 12; i++) E.advance(content, s, { auto: () => auto }); return s }
const numbers = (v: unknown, out: number[] = []): number[] => { if (typeof v === 'number') out.push(v); else if (v && typeof v === 'object') Object.values(v).forEach((x) => numbers(x, out)); return out }
const codes = (pack: unknown) => E.checkPack(pack, E.sourcesOf([])).issues.filter((i) => i.level === 'error').map((i) => `${i.path} ${i.code}`)
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v))
const dir = new URL('../../../../tests/fixtures/eras/', import.meta.url)
const fixtures = readdirSync(dir).map((f) => JSON.parse(readFileSync(new URL(f, dir), 'utf8')) as { id: string; era: Pack })

describe('built-in content', () => {
  it('is sound, with nothing locked', () => { expect(base.issues).toEqual([]); expect(base.locked).toEqual([]) })
  it('claims research only with a reference that has an address, and never for invented things', () => {
    const used = E.evidenceTerms(C)
    expect(used.length).toBeGreaterThan(0)
    for (const u of used) {
      expect(C.references.get(u.term.ref!)?.doi).toMatch(/^10\./)
      const e = C[u.section].get(u.id) as { kind?: string; fictional?: boolean }
      expect(e.kind === 'fictional' || e.fictional === true).toBe(false)
    }
  })
  it('opens oil, electricity and banking by technology, not by era', () => {
    const has = (id: string) => E.goodsOf(C, E.read(make(id).countries.a)).map((g) => g.id)
    expect(has('medieval')).not.toEqual(expect.arrayContaining(['oil']))
    expect(has('medieval')).not.toContain('power')
    expect(has('contemporary')).toEqual(expect.arrayContaining(['oil', 'power', 'chips']))
  })
  it('keeps the feedback between metrics a contraction', () => {
    for (const row of Object.values(E.coupling)) expect(Object.values(row).reduce((n, v) => n + Math.abs(v), 0)).toBeLessThan(2)
  })
})

describe('validation', () => {
  const tech = (id: string, requires?: unknown, more = {}) => ({ id, name: id, ...(requires ? { requires } : {}), ...more })
  it('reports broken references, fields and numbers, and keeps the rest', () => {
    const pack = { techs: [tech('fine'), tech('lost', { tech: 'nowhere' }), tech('dear', undefined, { cost: -3 })], bodies: [{ id: 'hall', name: 'Hall' }], odd: 1 }
    expect(codes(pack)).toEqual(['techs.1.requires missing', 'techs.2.cost number', 'bodies.0.selection required'].sort((a, b) => codes(pack).indexOf(a) - codes(pack).indexOf(b)))
    expect(E.checkPack(pack, E.sourcesOf([])).content.techs.has('fine')).toBe(true)
  })
  it('finds loops and what hangs on them, but accepts a way around', () => {
    const loop = { techs: [tech('a1', { tech: 'b1' }), tech('b1', { tech: 'a1' }), tech('c1', { tech: 'a1' })] }
    expect(codes(loop)).toEqual(expect.arrayContaining(['techs.0 cycle', 'techs.1 cycle', 'techs.2 unreachable']))
    expect(codes({ techs: [tech('a1', { any: [{ tech: 'b1' }, { tech: 'writing' }] }), tech('b1', { tech: 'a1' })] })).toEqual([])
  })
  it('removes entries that lean on a broken one', () => {
    const r = E.mergePacks([{ id: 'm', pack: { techs: [tech('x', { tech: 'y' }), tech('y', { tech: 'none' })] } }])
    expect(r.content.techs.size).toBe(0)
  })
  it('refuses evidence for fictional numbers', () => {
    const speed = [{ on: ['metric.industry'], w: 1, basis: 'evidence', ref: 'comin2010' }]
    expect(codes({ techs: [tech('z', undefined, { kind: 'fictional', speed })] })).toEqual(['techs.0.speed.0 fictionalEvidence'])
    expect(codes({ techs: [tech('z', undefined, { speed })] })).toEqual([])
  })
  it('asks before replacing an entry of the same id', () => {
    expect(codes({ techs: [tech('writing')] })).toEqual(['techs.0 duplicate'])
    expect(codes({ techs: [tech('writing', undefined, { replace: true })] })).toEqual([])
  })
  it('survives nonsense', () => {
    for (const v of [null, 3, 'x', [], { techs: 5 }, { techs: [null, 7, { id: '__proto__' }, { id: 'constructor' }] }, { format: 'hemicycle-era@9' }, { eras: [{ id: 'q', fit: [{ on: 'x', w: NaN }] }] }, { starts: [{ id: 's', date: { year: 1.5 }, countries: { a: 3 } }] }])
      expect(() => E.checkPack(v, E.sourcesOf([]))).not.toThrow()
  })
  it('can do without the built-in content', () => {
    const own: Pack = { base: false, eras: [{ id: 'dawn', name: 'Dawn' }], governments: [{ id: 'elders', name: 'Elders' }], starts: [{ id: 's', name: 'S', era: 'dawn', government: 'elders' }] }
    const r = E.mergePacks(E.sourcesOf([{ id: 'own', pack: own }]))
    expect(r.issues).toEqual([])
    expect([...r.content.eras.keys()]).toEqual(['dawn'])
    const s = run(make('s', {}, 1, r.content), 30, r.content)
    expect(numbers(s).every(Number.isFinite)).toBe(true)
  })
})

describe('DLC content', () => {
  // Invented list. It says nothing about what will be sold.
  const DATA: CatalogData = {
    dlcs: ['x1', 'x2', 'x3'].map((id) => ({ id, kind: 'expansion' as const, name: { en: id } })),
    packs: [{ id: 'deluxe', name: { en: 'Deluxe' }, expansions: ['x1', 'x2', 'x3'] }],
    content: [{ id: 'steam-early', kind: 'era', tier: 'early-access', dlc: 'x3', name: { en: 'Early' }, since: '1.3', freeFrom: '1.6' }, { id: 'steam-story', kind: 'era', tier: 'exclusive', dlc: 'x3', name: { en: 'Story' } }],
  }
  const pack: Pack = { techs: [{ id: 'early-steam', name: 'e', content: 'steam-early' }, { id: 'only-steam', name: 'o', content: 'steam-story' }, { id: 'free-steam', name: 'f' }], starts: [{ id: 'needs', name: 'n', techs: ['only-steam'] }] }
  const ids = async (owned: string[], release: string, off = false) => {
    const memory = new Map<string, string>()
    const dlc = createDlc({ catalog: createCatalog(DATA), provider: testOwnership(owned), release, store: { get: (k) => memory.get(k) ?? null, set: (k, v) => void memory.set(k, v) } })
    await dlc.refresh()
    if (off) dlc.setEnabled('x3', false)
    const r = E.mergePacks([{ id: 'm', pack }], dlc.available)
    return { techs: [...r.content.techs.keys()], locked: r.locked.length, issues: r.issues }
  }
  it('opens the free part to everyone and the rest by ownership, time and choice', async () => {
    expect((await ids([], '1.3')).techs).toEqual(['free-steam'])
    expect((await ids(['x3'], '1.3')).techs).toEqual(['early-steam', 'only-steam', 'free-steam'])
    expect((await ids(['deluxe'], '1.3')).techs).toHaveLength(3)
    expect((await ids([], '1.6')).techs).toEqual(['early-steam', 'free-steam'])
    expect((await ids(['x3'], '1.3', true)).techs).toEqual(['free-steam'])
  })
  it('does not call locked content a mistake', async () => { const r = await ids([], '1.3'); expect(r.issues).toEqual([]); expect(r.locked).toBe(3) })
})

describe('the country', () => {
  it('stays at rest until something changes', () => {
    for (const id of C.starts.keys()) {
      const c = make(id).countries.a, r = E.read(c)
      for (const m of E.metricIds) expect(Math.abs(E.capacity(C, r, m) - c.metrics[m])).toBeLessThan(1e-6)
    }
  })
  it.each([...C.starts.keys()])('runs 300 years from %s without running away or freezing', (id) => {
    const s = make(id, { alternate: true }, 9), first = clone(s.countries.a.metrics)
    run(s, 300)
    const c = s.countries.a
    expect(numbers(s).every(Number.isFinite)).toBe(true)
    for (const m of E.metricIds) { expect(c.metrics[m]).toBeGreaterThanOrEqual(1); expect(c.metrics[m]).toBeLessThanOrEqual(99) }
    expect(E.metricIds.some((m) => Math.abs(c.metrics[m] - first[m]) > 1)).toBe(true)
    expect(Object.values(c.power).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 6)
    expect(s.history.length).toBeLessThanOrEqual(241); expect(s.log.length).toBeLessThanOrEqual(300)
    for (let y = 0; y < 5; y++) expect(Math.abs(E.economyInput(C, s, 1).level)).toBeLessThan(8)
  })
  it('gives the same future for the same seed, also after a save', () => {
    const a = run(make('modern', { alternate: true }), 15), b = run(make('modern', { alternate: true }), 7)
    const again = run(E.restore(clone(b))!, 8)
    expect(again).toEqual(clone(a))
  })
  it('does not look at names', () => {
    const w = (name: string) => run(E.createState(C, start('modern'), { seed: 2, home: 'a', others: [{ id: 'b', name }] }), 5).countries
    expect(w('France')).toEqual(w('Nowhere'))
  })
  it('lets countries of one time differ', () => {
    const s = E.createState(C, { ...start('medieval'), countries: { b: { era: 'early', government: 'royal-absolutism', techs: ['printing'] } } }, { seed: 1, home: 'a', others: [{ id: 'b' }, { id: 'c' }] })
    expect([s.countries.a.era, s.countries.b.era, s.countries.c.era]).toEqual(['medieval', 'early', 'medieval'])
  })
  it('limits what orders achieve by administration, and wastes effort spread thin', () => {
    const c = make('medieval').countries.a, strong = make('contemporary').countries.a
    for (const x of [c, strong]) x.policies.transport = 100
    expect(E.delivered(c).transport).toBeLessThan(E.delivered(strong).transport)
    const one = E.delivered(c).transport
    for (const k of E.policyIds) c.policies[k] = 100
    expect(E.delivered(c).transport).toBeLessThan(one)
  })
  it('reports figures worse where administration is weak, and better after a survey', () => {
    const gap = (c: Country, audited = false) => { let n = 0; for (let m = 0; m < 200; m++) n += Math.abs(E.reported(c, 'unrest', 4, m, audited) - c.metrics.unrest); return n }
    expect(gap(make('medieval').countries.a)).toBeGreaterThan(gap(make('contemporary').countries.a))
    expect(gap(make('medieval').countries.a, true)).toBeLessThan(gap(make('medieval').countries.a))
  })
})

describe('reform', () => {
  it('needs its conditions, takes time and holds one institution per area', () => {
    const c = make('medieval').countries.a
    expect(E.beginReform(C, c, 'universal-care', false, 'player')).toBe(false)
    const s = make('modern'), m = s.countries.a
    const pick = E.options(C, m).filter((o) => !o.missing.length && o.slot === 'tax')[0]
    expect(E.beginReform(C, m, pick.id, false, 'player')).toBe(true)
    expect(E.beginReform(C, m, pick.id, false, 'player')).toBe(false)
    expect(m.institutions).not.toContain(pick.id)
    for (const i of C.institutions.values()) if (i.slot !== 'other') expect(m.institutions.filter((x) => C.institutions.get(x)?.slot === i.slot).length).toBeLessThanOrEqual(1)
  })
  it('weighs who gains and who loses', () => {
    const m = make('modern').countries.a
    const before = E.support(C, m, 'universal-franchise')
    m.groups.unions.influence = 0.9; m.groups.aristocrats.influence = 0.01
    expect(E.support(C, m, 'universal-franchise')).toBeGreaterThan(before)
  })
})

describe('technology and alternate history', () => {
  const paths = (s: State) => s.countries.a.paths
  it('follows conditions, not one order: the same start can take the steam or the electric road', () => {
    const steam = make('modern', { alternate: true, power: { steam: 0.95, muscle: 0.05 } }), plain = make('modern', { alternate: false })
    run(steam, 60); run(plain, 200)
    expect(paths(steam).steampunk?.z ?? 0).toBeGreaterThan(0.5)
    expect(paths(plain).steampunk).toBeUndefined()
    expect([...C.techs.values()].filter((t) => t.kind === 'fictional' && plain.countries.a.techs.includes(t.id))).toEqual([])
    expect(plain.countries.a.techs).toContain('electricity')
  })
  it('strengthens what fits the power in use', () => {
    const share = (steam: number) => { const c = make('modern', { alternate: true, power: { steam, muscle: 1 - steam } }).countries.a; return E.agenda(C, E.read(c), true).find((x) => x.t.id === 'precision-steam')?.share ?? 0 }
    expect(share(0.95)).toBeGreaterThan(share(0.4))
  })
  it('does not make a path last by itself', () => {
    const s = make('modern', { alternate: true, power: { steam: 0.95, muscle: 0.05 } })
    run(s, 60)
    const c = s.countries.a, top = paths(s).steampunk.z
    c.power = { combustion: 0.5, electricity: 0.5 }; c.techs.push('electricity', 'combustion-engine', 'radio', 'computer')
    run(s, 25)
    expect(paths(s).steampunk?.z ?? 0).toBeLessThan(top / 2)
  })
  it('lets sides be taken in a dispute, at a price', () => {
    const s = make('modern', { alternate: true }), c = s.countries.a, i = { id: 'x', month: 0, path: 'steampunk', rivalry: 'mill-strike', a: 'industrialists', b: 'unions', heat: 0.8 }
    s.incidents.push(i)
    const was = clone(c.metrics)
    E.resolve(s, c, i, 'a')
    expect(s.incidents).toEqual([]); expect(c.metrics.unrest).toBeGreaterThan(was.unrest); expect(c.groups.unions.favor).toBeLessThan(0)
  })
})

describe('the test scenarios', () => {
  it('are eight and sound', () => {
    expect(fixtures).toHaveLength(8)
    for (const f of fixtures) expect(E.checkPack(f.era, E.sourcesOf([])).issues, f.id).toEqual([])
  })
  it('include the example of the guide, which settles into its own period', () => {
    const era = (JSON.parse(readFileSync(new URL('../../../docs/example-era-mod/script.json', dir), 'utf8').toString()) as { era: Pack }).era
    expect(E.checkPack(era, E.sourcesOf([])).issues).toEqual([])
    const r = E.mergePacks(E.sourcesOf([{ id: 'example.river', pack: era }])).content, s = E.createState(r, r.starts.get('river-kingdom')!, { seed: 5, home: 'a' })
    expect([s.countries.a.era, s.countries.a.government, s.countries.a.institutions.includes('water-tax')]).toEqual(['ancient', 'river-kingship', true])
    run(s, 40, r)
    expect(numbers(s).every(Number.isFinite)).toBe(true)
  })
  const want: Record<string, [string, string, string?]> = {
    'ancient-republic': ['ancient', 'senatorial-republic'], 'medieval-realm': ['medieval', 'feudal-monarchy'], 'constitutional-kingdom': ['modern', 'constitutional-monarchy'], 'democratic-republic': ['contemporary', 'presidential-democracy'],
    'corporate-state': ['future', 'company-state'], 'steampunk-works': ['modern', 'constitutional-monarchy', 'steampunk'], 'dieselpunk-state': ['modern', 'one-party-state', 'dieselpunk'], 'cyberpunk-city': ['contemporary', 'presidential-democracy', 'cyberpunk'],
  }
  it('start as described, and run for 50 years', () => {
    for (const f of fixtures) {
      const r = E.mergePacks(E.sourcesOf([{ id: f.id, pack: f.era }])), id = f.era.starts![0].id, [era, government, path] = want[id]
      const s = E.createState(r.content, r.content.starts.get(id)!, { seed: 3, home: 'a', others: [{ id: 'b', name: 'Empire' }, { id: 'c', name: 'Steppe' }] }), c = s.countries.a
      expect([c.era, c.government]).toEqual([era, government])
      for (const p of ['steampunk', 'dieselpunk', 'cyberpunk']) if (p === path) expect(c.paths[p].stage, id).toBe(2); else if (id !== 'corporate-state') expect(c.paths[p]?.stage ?? 0, id + p).toBe(0)
      if (id === 'medieval-realm') expect([s.countries.b.government, s.countries.c.era]).toEqual(['bureaucratic-empire', 'ancient'])
      run(s, 50, r.content)
      expect(numbers(s).every(Number.isFinite), id).toBe(true)
      expect(E.missing(r.content, s), id).toEqual([])
    }
  })
  it('bring their own goods and groups', () => {
    const f = fixtures.find((x) => x.id.endsWith('steampunk-works'))!, r = E.mergePacks(E.sourcesOf([{ id: 'm', pack: f.era }]))
    const c = E.createState(r.content, r.content.starts.get('steampunk-works')!, { seed: 1, home: 'a' }).countries.a
    expect(E.goodsOf(r.content, E.read(c)).map((g) => g.id)).toContain('pressure-cells')
    expect(E.production(r.content, E.read(c)).best.get('pressure-cells')?.id).toBe('cell-filling')
  })
})

describe('saves', () => {
  it('keeps what a missing mod supplied and names it', () => {
    const s = clone(make('modern')); s.countries.a.techs.push('from-a-mod')
    const back = E.restore(s)!
    expect(back.countries.a.techs).toContain('from-a-mod')
    expect(E.missing(C, back)).toEqual([{ section: 'techs' as Section, id: 'from-a-mod' }])
    expect(numbers(run(back, 3)).every(Number.isFinite)).toBe(true)
  })
  it('repairs broken values and refuses what is not a state', () => {
    for (const v of [null, 1, {}, { countries: {} }, { countries: { a: 1 } }]) expect(E.restore(v)).toBeNull()
    const s = clone(make('modern')) as never as { seed: unknown; countries: { a: { metrics: Record<string, unknown>; power: unknown; paths: unknown } }; log: unknown }
    s.seed = 'x'; s.countries.a.metrics.admin = null; s.countries.a.metrics.unrest = 1e99; s.countries.a.power = 4; s.countries.a.paths = { q: 3 }; s.log = 7
    const back = E.restore(s)!
    expect(back.countries.a.metrics.admin).toBe(50); expect(back.countries.a.metrics.unrest).toBe(99)
    expect(numbers(run(back, 2)).every(Number.isFinite)).toBe(true)
  })
})

describe('words, years and seats', () => {
  const names = { text: (v: unknown) => (typeof v === 'string' ? v : ''), builtIn: () => '' }
  it('swaps nouns with fitting particles and leaves other words alone', () => {
    const f = E.rewriter('kr', { party: '귀족 가문', assembly: '원로원' })!
    expect(f('정당이 의회를 떠났습니다. 정당별 의회 의석', 'x')).toBe('귀족 가문이 원로원을 떠났습니다. 귀족 가문별 원로원 의석')
    expect(f('부정당한', 'x')).toBe('부정당한')
  })
  it('handles articles, plurals and capitals in English', () => {
    const f = E.rewriter('en', { party: 'order', assembly: 'estates' })!
    expect(f('A party leaves Parliament. Parties vote.', 'x')).toBe('An order leaves Estates. Orders vote.')
  })
  it('does nothing when the words are ordinary', () => { expect(E.rewriter('kr', { party: '정당' })).toBeNull() })
  it('counts years before the epoch and reigns', () => {
    const f = fixtures.find((x) => x.id.endsWith('ancient-republic'))!, r = E.mergePacks(E.sourcesOf([{ id: 'm', pack: f.era }])).content
    const c = make('ancient', {}, 1, r).countries.a
    expect(E.yearOf(r, c, -43)).toMatchObject({ before: true, year: 44, reign: { year: 710 } })
    expect(E.yearOf(C, make('ancient').countries.a, 0)).toMatchObject({ before: true, year: 1, reign: null })
    expect(E.wordsOf(C, c, names)).toBeTruthy()
  })
  it('fills every seat whatever the method', () => {
    const rows = [{ id: 'a', support: 50, seats: 10, government: true }, { id: 'b', support: 30, seats: 60, government: false }, { id: 'c', support: 20, seats: 30, government: false }]
    let n = 0
    const random = () => (n = (n * 16807 + 11) % 2147483647) / 2147483647
    const got = Object.fromEntries(Object.keys(E.selectionWeights).map((k) => [k, E.compose(k as never, rows, 101, random)]))
    for (const v of Object.values(got)) expect(Object.values(v).reduce((a, b) => a + b, 0)).toBe(101)
    expect(got.hereditary.b).toBeGreaterThan(got.hereditary.a); expect(got.universal.a).toBeGreaterThan(got.universal.b)
  })
})

describe('the link to the war system', () => {
  it('offers units by technology and hides invented ones without alternate history', () => {
    const s = make('medieval'), m = E.military(C, () => s, (id) => id.toUpperCase())
    expect(m.access('a')).toContain('knights'); expect(m.access('a')).not.toContain('armoured'); expect(m.access('nobody')).toBeNull()
    const steam = make('modern', { techs: [...start('modern').techs!, 'precision-steam'], alternate: false }), x = E.military(C, () => steam, () => undefined)
    expect(x.access('a')).not.toContain('steam-armour')
    steam.alternate = true
    expect(x.access('a')).toContain('steam-armour')
    for (const v of Object.values(x.modifiers('a'))) { expect(v).toBeGreaterThanOrEqual(0.5); expect(v).toBeLessThanOrEqual(1.6) }
    for (const u of x.catalog().units) for (const g of Object.keys(u.fuel)) expect(C.goods.has(g)).toBe(true)
  })
})
