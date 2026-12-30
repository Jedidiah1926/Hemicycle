import { test, expect } from 'vitest'
import {
  agencyFunding,
  accountability,
  commission,
  confidenceDay,
  progressDispute,
  resistance,
} from './mandate'
import { efficiency, restoreIntegrity } from './integrity'

test('administration, army and policing are allocated once and draft spending is ignored', () => {
  const s = restoreIntegrity()
  const spend = { admin: 1.5, army: 0.7, police: 0.6 }
  const rows = agencyFunding(s, spend)
  for (const [line, value] of Object.entries(spend)) {
    expect(
      rows
        .filter((r) => r.line === line)
        .reduce((n, r) => n + (r.amount ?? 0), 0),
    ).toBeCloseTo(value)
  }
  expect(efficiency(s.election)).toBeCloseTo(85)
  s.election.budget = 50
  agencyFunding(s, spend)
  expect(s.election.coverage).toBeCloseTo(25)
  agencyFunding(s)
  expect(efficiency(s.election)).toBe(85)
})
test('independence and public confidence respond separately to interference, review and clean operations', () => {
  const c = commission()
  const before = resistance(c, 30, false, 2)
  accountability(c, 'fraud')
  expect(c.trust).toBe(70)
  accountability(c, 'confirmed')
  expect(resistance(c, 30, false, 2)).toBeGreaterThan(before)
  const t = c.trust
  confidenceDay(c, 100, 90)
  expect(c.trust).toBeGreaterThan(t)
  expect(commission({ trust: Infinity, independence: -50 })).toEqual({
    trust: 70,
    independence: 0,
  })
})
test('automatic rejection, mobilization and decay survive time skips without duplicate effects', () => {
  const d = {
    state: 'open' as const,
    age: 0,
    risk: resistance(commission({ trust: 5, independence: 5 }), 40, false, 1),
  }
  const b = { ...d }
  expect(progressDispute(d, 61)).toEqual(['refused', 'protest', 'settled'])
  expect(progressDispute(d, 5)).toEqual([])
  expect(
    Array.from({ length: 66 }, () => progressDispute(b, 1)).flat(),
  ).toEqual(['refused', 'protest', 'settled'])
  expect(d).toEqual(b)
  expect(progressDispute({ state: 'open', age: 0, risk: 30 }, 14)).toEqual([
    'accepted',
  ])
})
