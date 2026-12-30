import { test, expect } from 'vitest'
import { ageCosts, politicalCosts, type Intervention } from './political-costs'
import { governance } from './governance'

const events: Intervention[] = (
  ['purge', 'crackdown', 'fraud', 'patronage'] as const
).map((kind) => ({ kind, key: 20240101, age: 0 }))
const model = (costs: Intervention[]) =>
  governance({ regime: 'civil', approval: 55, martial: true, costs })

test('short-term gains give way to long-term losses, then expire', () => {
  const base = model([]),
    early = model(events),
    later = model(ageCosts(events, 180))
  expect(early.loyalty).toBeGreaterThan(base.loyalty)
  expect(early.crowdFactor).toBeLessThan(base.crowdFactor)
  expect(later.coupModifier).toBeGreaterThan(base.coupModifier)
  expect(later.administration).toBeLessThan(base.administration)
  expect(later.legitimacy).toBeLessThan(base.legitimacy)
  expect(later.control).toBeLessThan(base.control)
  expect(later.authority).toBe(base.authority)
  expect(later.costs.loyalty).toBe(0)
  expect(model(ageCosts(events, 1080))).toEqual(base)
})
test('exposure removes the loyalty gain and hits legitimacy immediately', () => {
  const fraud = events[2],
    x = politicalCosts([{ ...fraud, kind: 'exposed' }])
  expect(x.legitimacy).toBeGreaterThan(politicalCosts([fraud]).legitimacy)
  expect(x.loyalty).toBe(0)
})
test('delayed harm builds, plateaus and recovers regardless of step size', () => {
  const cost = (n: number) => politicalCosts(ageCosts(events, n)).succession
  expect(cost(30)).toBe(0)
  expect(cost(90)).toBeLessThan(cost(180))
  expect(cost(360)).toBe(cost(180))
  expect(cost(720)).toBeLessThan(cost(360))
  expect(ageCosts(ageCosts(events, 75), 105)).toEqual(ageCosts(events, 180))
})
test('mid-turn events age only after their occurrence', () => {
  const entries = [{ ...events[0], key: 20 }]
  expect(ageCosts(entries, 30, 30, (a, b) => b - a)[0].age).toBe(10)
})
test('repeated shocks are bounded and damaged entries ignored', () => {
  const many = ageCosts(Array(200).fill(events[0]), 180)
  expect(many.length).toBe(128)
  expect(politicalCosts(many).succession).toBe(30)
  expect(ageCosts([{ ...events[0], age: NaN }], 1)).toEqual([])
})
