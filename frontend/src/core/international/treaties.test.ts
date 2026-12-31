import { describe, expect, it } from 'vitest'
import { requiredSeats } from '../legislation'
import {
  advanceTreaties, agree, breach, breachRisk, forgive, inForce, nextStep, passes, propose, ratify, ruleFor, sign, terminate, treatyKindIds, treatyKinds,
} from './treaties'
import { relation } from './diplomacy'
import { five } from './fixtures'
import type { World } from './types'

const signed = (w: World, kind = 'fta', parties = ['a', 'b'], input = {}) => {
  const r = propose(w, 'a', parties, kind, input)
  if (!r.ok) throw new Error(r.reason)
  for (const id of parties) agree(r.treaty, id)
  advanceTreaties(w, () => false)
  for (const id of parties) sign(w, r.treaty, id)
  return r.treaty
}
const enact = (w: World, kind = 'fta', input = {}) => {
  const t = signed(w, kind, ['a', 'b'], input)
  for (const id of ['a', 'b']) for (let s = nextStep(t, id); s; s = nextStep(t, id)) ratify(w, t, id, s, true)
  return t
}
describe('treaties', () => {
  it('offers sixteen types and a free combination of clauses', () => {
    expect(treatyKindIds).toHaveLength(16)
    const w = five()
    const r = propose(w, 'a', ['a', 'b'], 'custom', { clauses: ['tech', 'transit'] })
    expect(r.ok && r.treaty.clauses).toEqual(['transit', 'tech'])
    expect(propose(w, 'a', ['a', 'b'], 'custom')).toEqual({ ok: false, reason: 'clauses' })
    expect(propose(w, 'a', ['a', 'b'], 'resource')).toEqual({ ok: false, reason: 'supply' })
  })
  it('does not enter into force at signature', () => {
    const w = five(), t = signed(w)
    expect(t.stage).toBe('ratifying')
    expect(inForce(w, 'a', 'b')).toHaveLength(0)
    ratify(w, t, 'b', 'legislature', true)
    expect(t.stage).toBe('ratifying')
    ratify(w, t, 'a', 'legislature', true)
    expect(t.stage).toBe('force')
    expect(inForce(w, 'a', 'b')).toEqual([t])
  })
  it('never takes effect when a parliament rejects it', () => {
    const w = five(), t = signed(w)
    ratify(w, t, 'b', 'legislature', true)
    ratify(w, t, 'a', 'legislature', false)
    expect(t.stage).toBe('rejected')
    for (let i = 0; i < 24; i++) { w.month++; advanceTreaties(w, () => true) }
    expect(inForce(w, 'a', 'b')).toHaveLength(0)
  })
  it('reads the ratification rule from institutions and uses the assembly quorum', () => {
    const w = five()
    expect(ruleFor(w, 'a', treatyKinds.trade.clauses)).toEqual(['legislature'])
    expect(ruleFor(w, 'a', treatyKinds.monetary.clauses)).toEqual(['super', 'head'])
    expect(ruleFor(w, 'c', treatyKinds.trade.clauses)).toEqual(['head'])
    w.countries.a.ratify = ['legislature', 'referendum']
    expect(ruleFor(w, 'a', treatyKinds.trade.clauses)).toEqual(['legislature', 'referendum'])
    expect(passes(50, 'legislature')).toBe(false)
    expect(passes(requiredSeats(100, 0.5), 'legislature')).toBe(true)
    expect(passes(66, 'super')).toBe(false)
  })
  it('expires, renews and terminates', () => {
    const w = five(), t = enact(w, 'trade', { term: 12, renewable: false })
    w.month += 12
    advanceTreaties(w, () => false)
    expect(t.stage).toBe('expired')
    const u = enact(w, 'trade', { term: 12 })
    w.month += 12
    advanceTreaties(w, () => false)
    expect(u.stage).toBe('force')
    expect(u.until).toBe(w.month + 12)
    const before = relation(w, 'b', 'a').credit
    terminate(w, u, 'a')
    expect(u.stage).toBe('terminated')
    expect(relation(w, 'b', 'a').credit).toBeLessThan(before)
  })
  it('records a breach and lets the injured side decide', () => {
    const w = five(), t = enact(w, 'nonaggression')
    const risk = breachRisk(w, t, 'b')
    w.countries.b.profile.democracy = 10
    expect(breachRisk(w, t, 'b')).toBeGreaterThan(risk)
    breach(w, t, 'b')
    expect(t.stage).toBe('breached')
    expect(inForce(w, 'a', 'b')).toHaveLength(0)
    forgive(w, t)
    expect(t.stage).toBe('force')
  })
  it('needs fresh consent after new wording', () => {
    const w = five(), r = propose(w, 'a', ['a', 'b'], 'economic')
    if (!r.ok) throw new Error()
    advanceTreaties(w, (id) => id !== 'a')
    if (r.treaty.stage === 'negotiating') expect(r.treaty.signed.a).toBeUndefined()
    else expect(r.treaty.stage).toBe('agreed')
  })
})
