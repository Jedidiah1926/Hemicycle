import { expect, test } from 'vitest'
import { advanceField, evaluate, explain, normalize, sources, standingTargets, type Memory, type RegimeProfile } from './regime-field'
import { identify, institutionsOf, profiles, references } from './regimes'
import { dependencies } from './power-model'
import { governance } from './governance'

const sample: RegimeProfile = {
  id: 'sample',
  institutions: { budgetVote: true, civilLaw: true, localAutonomy: true, fairCourts: true, democracy: 50 },
  states: { zeal: { tau: 6 } },
  derive: (x) => ({ threshold: (x.growth ?? 0) - 0.5 }),
  references: [],
  terms: [
    { to: 'approval', on: ['growth'], w: 0.8, basis: 'design' },
    { to: 'inflation', on: ['welfare', 'market'], w: 1, basis: 'design' },
    { to: 'gain.press', on: ['freedom-'], w: -2, basis: 'design' },
    { to: 'state.zeal', on: ['in.threshold'], w: 1, basis: 'design' },
    { to: 'army', on: ['state.zeal'], w: 1, basis: 'design' },
    { to: 'group.labor', on: [], w: 0.5, basis: 'design' },
    { to: 'freedom', on: ['approval'], w: 0.6, basis: 'design' },
  ],
}
test('the same input can change direction with the state', () => {
  const at = (market: number) => evaluate(sample, normalize({ welfare: 5, market })).level.inflation
  expect(at(0.9)).toBeGreaterThan(1)
  expect(at(0.1)).toBeLessThan(-1)
})
test('missing readings are neutral and outputs stay bounded', () => {
  expect(normalize({ growth: NaN, mood: undefined })).toEqual({})
  const e = evaluate(sample, normalize({ growth: 1e9, freedom: 0 }), 1.7)
  expect(e.rate.approval).toBeLessThan(1.2 * 1.7)
  expect(e.gain.press).toBeGreaterThanOrEqual(0.5)
  expect(evaluate(undefined, {})).toMatchObject({ level: { growth: 0 }, gain: { fiscal: 1 }, group: {} })
})
test('daily play and a skipped month follow the same path', () => {
  const x = normalize({ growth: 6, approval: 60, freedom: 50 })
  const month = advanceField(sample, x, { stock: {}, states: {} }, 30 / 30.4)
  let m: Memory = { stock: {}, states: {} }
  for (let i = 0; i < 30; i++) {
    // The game has already applied the displacement to the readings.
    const v = m.stock
    m = advanceField(sample, { ...x, approval: x.approval! + (v.approval ?? 0) / 50, freedom: x.freedom! + (v.freedom ?? 0) / 50 }, m, 1 / 30.4)
  }
  for (const k of ['approval', 'freedom', 'army'] as const) expect(m.stock[k]).toBeCloseTo(month.stock[k]!, 6)
  expect(m.states.zeal).toBeCloseTo(month.states.zeal, 6)
  expect(month.states.zeal).toBeGreaterThan(0)
})
test('displacement converges and fades once the regime is gone', () => {
  let u: Memory = { stock: {}, states: {} }
  for (let i = 0; i < 20; i++) u = advanceField(sample, normalize({ growth: 7 }), u, 12)
  expect(u.stock.approval).toBeLessThan(4.2)
  for (let i = 0; i < 10; i++) u = advanceField(undefined, {}, u, 12)
  expect(u).toEqual({ stock: {}, states: {} })
})
test('group shifts reach the power report', () => {
  const base = { regime: 'council', martial: false, approval: 50 } as const
  const labor = (shift?: number) => governance({ ...base, regimeShift: { labor: shift } })
  expect(labor(20).control).toBeGreaterThan(labor().control)
  expect(labor().model).toBe('council')
})
test('every profile uses known names, bounded weights and cited evidence', () => {
  const groups = governance({ regime: 'civil', martial: false, approval: 50 }).groups.map((g) => 'group.' + g.id)
  const known = new Set<string>([...sources, ...groups, ...groups.map((g) => g.replace('group', 'weight'))])
  for (const [id, p] of Object.entries(profiles)) {
    expect(p.id).toBe(id)
    expect(dependencies).toHaveProperty(id)
    const cited = new Set(p.references.map((r) => r.id))
    const own = new Set(Object.keys(p.states ?? {}).map((k) => 'state.' + k))
    for (const k of p.inputs ?? []) own.add('own.' + k)
    for (const k of Object.keys(p.derive?.({}) ?? {})) own.add('in.' + k)
    for (const t of p.terms) {
      if (t.to.startsWith('state.')) expect(own).toContain(t.to)
      for (const f of t.on) if (!f.startsWith('origin.')) expect(known.has(f.replace(/[+-]$/, '')) || own.has(f.replace(/[+-]$/, ''))).toBe(true)
      expect(Math.abs(t.w)).toBeLessThanOrEqual(3)
      if (t.basis === 'evidence') expect(cited).toContain(t.ref)
    }
    for (const r of p.references) expect(p.terms.some((t) => t.ref === r.id)).toBe(!r.background)
  }
  expect(new Set(references.map((r) => r.doi ?? r.url ?? r.entry)).size).toBe(references.length)
})
test('no regime runs away from any starting point', () => {
  const corners = [-1.5, 0, 1.5]
  for (const p of Object.values(profiles)) for (const a of corners) for (const b of corners) {
    const x = Object.fromEntries(sources.map((k, i) => [k, i % 2 ? a : b]))
    let u: Memory = { stock: {}, states: {} }
    for (let i = 0; i < 5; i++) u = advanceField(p, x, u, 12, 1.7)
    for (const k of standingTargets) expect(Math.abs(u.stock[k] ?? 0)).toBeLessThan(12)
    expect(explain(p, x).every((r) => r.parts.every((t) => Number.isFinite(t.value)))).toBe(true)
  }
})
test('one function tells the regimes apart and keeps ordinary procedures otherwise', () => {
  expect(identify({ junta: false })).toBe('civil')
  expect(identify({ junta: true, partyState: {} })).toBe('junta')
  expect(identify({ junta: false, partyState: { mode: 'council' } })).toBe('council')
  expect(identify({ junta: false, partyState: { mode: 'theocracy' } })).toBe('theocracy')
  for (const mode of [undefined, 'vanguard', 'unknown'])
    expect(identify({ junta: false, partyState: { mode } })).toBe('party')
  expect(identify({ junta: false, monarchy: { kind: 'absolute' } })).toBe('absolute')
  for (const id of ['personal', 'theocracy'])
    expect(identify({ junta: false, powerModel: id })).toBe(profiles[id].byModel ? id : 'civil')
  expect(institutionsOf({ junta: false })).toMatchObject({ budgetVote: true, democracy: 72 })
  expect(institutionsOf({ junta: false, partyState: { mode: 'council' } }).budgetVote).toBe(true)
  expect(institutionsOf({ junta: true }).budgetVote).toBe(false)
})
