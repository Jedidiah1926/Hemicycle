import { describe, expect, it } from 'vitest'
import { advance, createWorld, labelledRows, mergeCountries, removeCountry, restore, saved, syncRows } from './world'
import { found } from './organizations'
import { impose } from './sanctions'
import { link, linkOf } from './dependency'
import { propose } from './treaties'
import { externalSources } from '../international-relations'
import { warView } from './war'
import { all, five, none } from './fixtures'
import type { World } from './types'

const references = (w: World) => {
  const ids = new Set(Object.keys(w.countries))
  return [
    ...Object.keys(w.relations).flatMap((k) => k.split('>')), ...w.treaties.flatMap((t) => [t.proposer, ...t.parties]),
    ...w.dependencies.flatMap((d) => [d.lord, d.subject]), ...w.sanctions.flatMap((s) => [s.target, ...s.senders]),
    ...w.organizations.flatMap((o) => [o.chair, ...Object.keys(o.members), ...o.permanent, ...o.rotating]),
    ...Object.values(w.countries).flatMap((c) => c.neighbors), ...w.log.flatMap((e) => [e.actor, e.target]),
    ...Object.values(w.market.flows).flatMap((g) => Object.values(g).flat().map(([id]) => id)),
  ].filter((id) => id && !ids.has(id))
}
const busy = () => {
  const w = five()
  found(w, 'a', 'universal', { invite: ['b', 'c', 'e'] })
  link(w, 'c', 'd', 'colony')
  propose(w, 'a', ['a', 'b', 'c'], 'trade')
  impose(w, ['a', 'e'], 'c', [{ type: 'finance', level: 60 }])
  for (let i = 0; i < 18; i++) advance(w, all)
  return w
}
const rows = [
  { id: 1, name: 'Home', self: true, score: 50, bloc: 'x', relation: '', memberships: 'Old club' },
  { id: 2, name: 'Two', score: 80, bloc: 'x', relation: 'ally' },
  { id: 3, name: 'Three', score: 60, bloc: 'y', relation: 'war' },
  { id: 4, name: 'Four', score: 30, bloc: '', relation: '' },
]
describe('world state', () => {
  it('continues identically after saving and loading', () => {
    const w = restore(JSON.parse(JSON.stringify(saved(busy()))))!, copy = restore(saved(w))!
    expect(saved(copy)).toEqual(saved(w))
    for (let i = 0; i < 12; i++) { advance(w, all); advance(copy, all) }
    expect(saved(copy).log).toEqual(saved(w).log)
  })
  it('returns nothing for a save without this data and survives damaged data', () => {
    for (const v of [undefined, null, 1, 'x', [], {}, { version: 1 }]) expect(restore(v)).toBeNull()
    const raw = JSON.parse(JSON.stringify(saved(busy())))
    raw.relations['a>ghost'] = { trust: 'x' }
    raw.treaties.push({ id: 't', parties: ['ghost', 'a'] }, null)
    raw.dependencies.push({ id: 'd', lord: 'd', subject: 'c' })
    raw.organizations[0].members.ghost = { status: 'full' }
    raw.market.cells.a.food[1] = null
    raw.countries.a.profile.gdp = 'many'
    const w = restore(raw)!
    expect(references(w)).toEqual([])
    expect(linkOf(w, 'c')).toBeUndefined()
    advance(w, all)
    expect(Object.values(w.market.cells.a).every((c) => Number.isFinite(c.stock))).toBe(true)
  })
  it('keeps references whole when a country is removed or absorbed', () => {
    const w = busy()
    removeCountry(w, 'c')
    expect(references(w)).toEqual([])
    advance(w, all)
    const v = busy(), gdp = v.countries.a.profile.gdp + v.countries.c.profile.gdp
    expect(mergeCountries(v, 'c', 'a')).toBe(true)
    expect(references(v)).toEqual([])
    expect(linkOf(v, 'd')?.lord ?? 'a').toBe('a')
    expect(v.countries.a.profile.gdp).toBeCloseTo(gdp, 6)
    for (let i = 0; i < 6; i++) advance(v, all)
  })
  it('imports existing ranking relations once and follows later edits', () => {
    const w = createWorld({ seed: 3, home: '1', countries: [] })
    expect(syncRows(w, rows)).toBe(true)
    expect(syncRows(w, rows)).toBe(false)
    expect(w.relations['1>3'].manual).toBe('war')
    expect(w.countries['2'].estimated).toContain('democracy')
    const next = rows.map((r) => (r.id === 4 ? { ...r, relation: 'overlord' } : r))
    syncRows(w, next)
    expect(linkOf(w, '1')?.lord).toBe('4')
    const sources = externalSources(labelledRows(w, next) as never)
    expect(sources).toMatchObject({ suzerain: ['Four'], ally: ['Two'], enemy: ['Three'], org: ['Old club'] })
    found(w, '1', 'economic', { name: 'Union', invite: ['2'] })
    expect(externalSources(labelledRows(w, next) as never).org).toEqual(['Old club', 'Union'])
    syncRows(w, next.slice(0, 3))
    expect(references(w)).toEqual([])
    expect(rows[0].memberships).toBe('Old club')
  })
  it('keeps the player in charge of undelegated decisions', () => {
    const w = five()
    for (let i = 0; i < 60; i++) {
      advance(w, { auto: (id) => id !== 'a' })
    }
    expect(w.log.filter((e) => e.kind === 'action' && e.actor === 'a')).toEqual([])
    expect(w.treaties.filter((t) => t.stage === 'force' && t.parties.includes('a'))).toEqual([])
  })
  it('stays finite and bounded for fifty years', () => {
    const w = busy()
    for (let i = 0; i < 600; i++) advance(w, all)
    expect(references(w)).toEqual([])
    expect(w.log.length).toBeLessThanOrEqual(460)
    for (const c of Object.values(w.countries)) {
      expect(c.profile.gdp).toBeGreaterThan(1)
      for (const cell of Object.values(w.market.cells[c.id])) for (const v of Object.values(cell)) expect(Number.isFinite(v) && v >= 0).toBe(true)
    }
  })
  it('runs with two hundred countries', () => {
    const w = createWorld({ seed: 5, home: 'c0', estimate: true, countries: Array.from({ length: 200 }, (_, i) => ({ id: 'c' + i, bloc: ['x', 'y', ''][i % 3], neighbors: i ? ['c' + (i - 1)] : [], profile: { gdp: 5 + (i * 37) % 100 } as never })) })
    const start = performance.now()
    for (let i = 0; i < 3; i++) advance(w, all)
    expect((performance.now() - start) / 3).toBeLessThan(2000)
    expect(Object.keys(w.relations).length).toBeLessThan(200 * 199)
    expect(references(w)).toEqual([])
  }, 30000)
  it('answers war questions without changing the world', () => {
    const w = busy(), before = JSON.stringify(w), v = warView(w)
    for (const id of Object.keys(w.countries)) {
      v.allies(id); v.hostile(id); v.arms(id); v.reserves(id); v.fuel(id); v.armsCapacity(id); v.bases(id); v.sanctions(id); v.suppliers(id, 'oil')
      expect(v.transit(id, id)).toBe(true)
      expect(v.neutral(id)).not.toContain(id)
    }
    expect(v.obligations('a', 'c')).toEqual([])
    expect(JSON.stringify(w)).toBe(before)
  })
  it('advances without automatic decisions', () => {
    const w = five()
    advance(w, none)
    expect(w.month).toBe(1)
  })
})
