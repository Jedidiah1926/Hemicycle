import { describe, expect, it } from 'vitest'
import { governance } from '../governance'
import {
  advance, coalition, closeness, explain, fresh, groupOf, intervene, key, kinds, networkEffect, nodes, note, odds, outside,
  references, reported, REST, restoreNetwork, stored, tieless, type Input, type Network,
} from './testing'
import { countries, inputOf, inputsOf, play, seeded, view } from './scenario'

const edge = (s: Network, a: string, b: string, d: (typeof stored)[number]) => s.edges[key(a, b)][stored.indexOf(d)]
const started = (name: string, days = 1) => {
  const s = fresh()
  advance(s, inputOf(countries[name]), days, seeded(3))
  return s
}

describe('the matrix', () => {
  it('is directed and covers every active pair', () => {
    const s = started('democracy'), x = inputOf(countries.democracy), n = x.actors.length
    expect(Object.keys(s.edges)).toHaveLength(n * (n - 1))
    const differ = x.actors.filter((a) => a.id !== 'leader' && s.edges[key(a.id, 'leader')].join() !== s.edges[key('leader', a.id)].join())
    expect(differ.length).toBeGreaterThan(n / 2)
  })
  it('explains each target with the same terms that move it', () => {
    const s = started('personal', 60), e = explain(s, inputOf(countries.personal), 'army', 'leader')!
    for (const d of ['trust', 'hostility'] as const) {
      expect(e[d].goal).toBeGreaterThanOrEqual(0)
      expect(e[d].goal).toBeLessThanOrEqual(100)
      expect(e[d].parts.length).toBeGreaterThan(2)
    }
  })
  it('depends on the inner faction, not only on the group', () => {
    const run = (hard: number) => {
      const x = inputOf(countries.democracy), s = fresh()
      x.actors = x.actors.map((a) => (a.id === 'labor' ? { ...a, hard } : a))
      advance(s, x, 120, () => 0.999)
      return edge(s, 'labor', 'business', 'trust')
    }
    expect(run(90)).toBeLessThan(run(10))
  })
  it('gives the same result day by day and in one leap', () => {
    const x = inputOf(countries.party), a = fresh(), b = fresh(), ra = seeded(5), rb = seeded(5)
    for (let i = 0; i < 90; i++) advance(a, x, 1, ra)
    advance(b, x, 90, rb)
    expect(a.clock).toBe(b.clock)
    expect(a.pacts.map((p) => p.members)).toEqual(b.pacts.map((p) => p.members))
    for (const k of Object.keys(a.edges)) a.edges[k].forEach((v, i) => expect(Math.abs(v - b.edges[k][i])).toBeLessThan(0.5))
  })
  it('repeats with the same seed', () => {
    const run = (seed: number) => JSON.stringify(play(countries.junta, 2, seed).s)
    expect(run(8)).toBe(run(8))
    expect(run(8)).not.toBe(run(9))
  })
  it('survives damaged input', () => {
    const x = inputOf(countries.democracy), s = fresh()
    const broken = { ...x, climate: { freedom: NaN, tension: Infinity, pillars: [], signals: {} }, actors: x.actors.map((a) => ({ ...a, influence: NaN, satisfaction: undefined })) } as unknown as Input
    advance(s, broken, 90, seeded(1))
    expect(Object.values(s.edges).flat().every((v) => Number.isFinite(v) && v >= 0 && v <= 100)).toBe(true)
    expect(advance(s, x, NaN, seeded(1)).events).toEqual([])
    expect(advance(s, { actors: [], climate: {} }, 30, seeded(1)).events).toEqual([])
  })
})

describe('saves', () => {
  it('round-trips and repairs', () => {
    const { s } = play(countries.personal, 3, 4)
    expect(restoreNetwork(JSON.parse(JSON.stringify(s)))).toEqual(JSON.parse(JSON.stringify(s)))
    expect(restoreNetwork(undefined)).toEqual(fresh())
    const odd = restoreNetwork({ clock: -4, edges: { 'army>army': [1], 'army>police': ['x', 400], 'a>b': [] }, pacts: [null, { kind: 'formal', members: ['army', 'zzz'] }], terror: NaN, talent: null })
    expect(odd.edges).toEqual({ 'army>police': [50, 100, 0, 0, 0, 0, 0] })
    expect([odd.clock, odd.pacts.length, odd.terror, odd.talent]).toEqual([0, 0, 0, 75])
  })
})

describe('one cause, one channel', () => {
  it('leaves every regime as it was without a network', () => {
    for (const c of Object.values(countries)) expect(view(c, fresh())).toEqual(governance(inputsOf(c)))
  })
  it('does not jump on the first day', () => {
    for (const [name, c] of Object.entries(countries)) expect(Math.abs(view(c, started(name)).control - view(c).control)).toBeLessThan(2)
  })
  it('replaces the fixed pairs instead of adding to them', () => {
    // With no relation at all between groups, a mature network leaves no trace of the old pairs.
    const s = started('democracy', 1)
    s.clock = 1e6
    tieless(s)
    const x = inputsOf(countries.democracy), g = governance({ ...x, network: networkEffect(s, governance(x).groups) })
    expect(g.groups.every((a) => a.allies.length === 0 && a.rivals.length === 0)).toBe(true)
  })
  it('counts the talent lost to a purge once', () => {
    const s = started('personal'), x = inputsOf(countries.personal)
    s.clock = 1e6; s.talent = 45
    const network = networkEffect(s, governance(x).groups)!, calm = { ...network, talent: 0 }
    const costs = { costs: [{ kind: 'purge' as const, age: 720, key: null }] }
    const drop = (extra: object) => governance({ ...x, ...extra, network: calm }).administration - governance({ ...x, ...extra, network }).administration
    expect(drop({})).toBeGreaterThan(5)
    expect(drop(costs)).toBeLessThan(drop({}) - 1)
  })
  it('keeps graft out of administration and the treasury', () => {
    const s = started('party', 30), x = inputOf(countries.party)
    for (const [a, b] of [['bureau', 'business'], ['business', 'bureau'], ['leader', 'business'], ['business', 'leader']]) s.edges[key(a, b)][3] = 90
    const before = view(countries.party, s)
    const { bill } = advance(s, x, 30, () => 0.999)
    expect(bill.waste).toBeGreaterThan(0)
    expect(Object.keys(bill.agencies).length).toBeGreaterThan(0)
    expect(bill.agencies.treasury).toBeUndefined()
    expect(Math.abs(view(countries.party, s).administration - before.administration)).toBeLessThan(2)
  })
})

describe('politics without orders', () => {
  const all = Object.entries(countries).flatMap(([name, c]) => [1, 2].map((seed) => ({ name, ...play(c, 12, seed) })))
  const seen = new Set(all.flatMap((r) => r.events.map((e) => e.kind)))
  it('forms, leaves, betrays, retaliates and makes up', () => {
    for (const k of ['formal', 'informal', 'issue', 'exit', 'betray', 'retaliate', 'reconcile', 'withdraw', 'lapse', 'graft', 'whistle', 'scandal']) expect(seen, k).toContain(k)
    for (const k of seen) expect(kinds).toContain(k)
  })
  it('forms formal alliances where politics is open and quiet ones where it is not', () => {
    const count = (name: string, kind: string) => all.filter((r) => r.name === name).flatMap((r) => r.events).filter((e) => e.kind === kind).length
    expect(count('democracy', 'formal')).toBeGreaterThan(count('personal', 'formal'))
    expect(count('personal', 'informal')).toBeGreaterThan(count('democracy', 'informal'))
  })
  it('keeps courts and armies out of open alliances in a lawful state', () => {
    const formal = all.filter((r) => r.name === 'democracy').flatMap((r) => r.events).filter((e) => e.kind === 'formal')
    expect(formal.some((e) => ['court', 'army', 'police', 'intel'].some((k) => k === e.a || k === e.b))).toBe(false)
  })
  it('stays within bounds and keeps moving', () => {
    for (const r of all) {
      const v = Object.values(r.s.edges).flat()
      expect(v.every((n) => Number.isFinite(n) && n >= 0 && n <= 100)).toBe(true)
      for (const d of [0, 2]) {
        const list = Object.values(r.s.edges).map((e) => e[d])
        expect(list.filter((n) => n <= 0.5 || n >= 99.5).length / list.length, r.name).toBeLessThan(0.05)
        expect(new Set(list.map(Math.round)).size, r.name).toBeGreaterThan(15)
      }
      expect(r.events.filter((e) => e.month > 96).length, r.name).toBeGreaterThan(0)
      expect(r.s.pacts.length).toBeLessThan(nodes.length)
      expect(r.g.control).toBeGreaterThanOrEqual(0)
      expect(r.g.control).toBeLessThanOrEqual(100)
    }
  })
})

describe('purges', () => {
  const after = (name: string, days: number, kind?: string) => {
    const s = started(name, 30)
    if (kind) note(s, kind, 'army', (inputsOf(countries[name]).independence ?? 50) / 100)
    for (let d = 0; d < days; d += 30) advance(s, inputOf(countries[name], s), 30, () => 0.999)
    return { s, g: view(countries[name], s) }
  }
  it('frighten less where law protects people', () => {
    expect(after('democracy', 0, 'purge').s.terror).toBeLessThan(after('personal', 0, 'purge').s.terror * 0.8)
  })
  it('buy fear now and cost information and talent later', () => {
    const calm = after('theocracy', 360), now = after('theocracy', 0, 'purge'), later = after('theocracy', 360, 'purge')
    expect(edge(now.s, 'army', 'leader', 'broken')).toBeGreaterThan(25)
    expect(later.s.talent).toBeLessThan(calm.s.talent - 1)
    expect(later.g.information).toBeLessThan(calm.g.information)
    expect(later.g.administration).toBeLessThan(calm.g.administration)
  })
  it('differ from a group cleaning its own house', () => {
    expect(after('democracy', 0, 'shakeup').s.terror).toBeLessThan(5)
  })
})

describe('reports and interventions', () => {
  it('hides more where information is poor', () => {
    const s = started('personal', 30)
    s.edges['army>leader'] = [10, 80, 80, 60, 10, 0, 60]
    expect(reported(s, 'army', 'leader', 20).hostility!).toBeLessThan(reported(s, 'army', 'leader', 95).hostility!)
  })
  it('lets every intervention run, then rest', () => {
    for (const a of ['favour', 'pledge', 'mediate', 'divide', 'expose'] as const) {
      const s = started('personal', 30), x = inputOf(countries.personal, s), p = odds(s, x, a, 'army', 'business')
      expect(p).toBeGreaterThan(0)
      expect(p).toBeLessThanOrEqual(1)
      const r = intervene(s, x, a, 'army', 'business', () => 0.5)
      expect(r.ok, a).toBe(true)
      expect(r.events.length).toBeGreaterThan(0)
      expect(s.rest).toBe(REST)
      expect(intervene(s, x, a, 'army', 'business', () => 0.5).reason).toBe('rest')
    }
  })
  it('upsets rivals when one group is favoured', () => {
    const s = started('democracy', 30), x = inputOf(countries.democracy, s)
    s.edges['labor>business'][2] = 80
    const before = edge(s, 'labor', 'leader', 'broken')
    intervene(s, x, 'favour', 'business', undefined, () => 0.5)
    expect(edge(s, 'labor', 'leader', 'broken')).toBeGreaterThan(before)
  })
  it('exposes a chain of linked graft', () => {
    const s = started('democracy', 30)
    for (const [a, b] of [['business', 'bureau'], ['business', 'press'], ['ruling', 'business']]) for (const k of [key(a, b), key(b, a)]) s.edges[k][3] = 90
    const r = intervene(s, inputOf(countries.democracy, s), 'expose', 'business', 'bureau', () => 0.01)
    expect(r.events.map((e) => e.kind)).toEqual(expect.arrayContaining(['scandal', 'chain']))
    expect(edge(s, 'business', 'bureau', 'collusion')).toBeLessThan(30)
  })
  it('accepts events from the election systems and ignores nonsense', () => {
    const s = started('democracy', 1)
    expect(outside(s, { kind: 'conviction', actor: 'prosecution', target: 'opposition', weight: 1 })).toBe(true)
    expect(edge(s, 'opposition', groupOf.prosecution, 'broken')).toBeGreaterThan(5)
    expect(outside(s, { kind: 'x' })).toBe(false)
    expect(note(s, 'deal', 'nobody')).toBe(false)
  })
})

describe('coalition', () => {
  it('measures who is pivotal', () => {
    const r = coalition([{ id: 'army', weight: 51, backing: 60 }, { id: 'bureau', weight: 29, backing: 60 }, { id: 'citizens', weight: 20, backing: 60 }])
    expect(r.rows.map((p) => p.pivot)).toEqual([1, 0, 0])
    expect(r.needed).toEqual(['army'])
    const even = coalition(['army', 'bureau', 'citizens'].map((id) => ({ id, weight: 33, backing: 60 })))
    even.rows.forEach((p) => expect(p.pivot).toBeCloseTo(1 / 3))
    expect(coalition([{ id: 'army', weight: 51, backing: 60 }, { id: 'bureau', weight: 49, backing: 60 }], { army: 3 }).margin).toBeLessThan(0)
  })
  it('reads closeness from both sides', () => {
    const s = started('democracy', 30)
    expect(closeness(s, 'labor', 'business')).toBe(closeness(s, 'business', 'labor'))
  })
})

describe('references', () => {
  it('are unique and resolvable', () => {
    expect(new Set(references.map((r) => JSON.stringify(r))).size).toBe(references.length)
    expect(JSON.stringify(references)).toMatch(/10\.\d{4}/)
  })
})
