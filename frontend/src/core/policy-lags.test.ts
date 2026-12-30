import { expect, it } from 'vitest'
import { policyStep, type PolicyMemory } from './policy-lags'
import { politicalContext } from './spillovers'

function simulate(parts: number, years = 1) {
  let state: PolicyMemory = {
    spending: [0, 0],
    taxation: [0, 0],
    taxBase: 10,
    rate: 0,
  }
  let fiscal = 0,
    monetary = 0
  for (let i = 0; i < years * parts; i++) {
    const tick = policyStep(state, 1 / parts, i === 0 ? 2 : 0, 11, 50, -1)
    fiscal += tick.fiscal
    monetary += tick.monetary
    state = JSON.parse(JSON.stringify(tick.state))
  }
  return { fiscal, monetary, state }
}

it('keeps the same integrated effects over a year for monthly, quarterly and annual clocks', () => {
  const annual = simulate(1)
  for (const p of [4, 12, 13]) {
    const result = simulate(p)
    expect(result.fiscal).toBeCloseTo(annual.fiscal, 10)
    expect(result.monetary).toBeCloseTo(annual.monetary, 10)
  }
  expect(annual.fiscal).toBeLessThan(1.6)
  expect(annual.monetary).toBeGreaterThan(-1)
  expect(annual.monetary).toBeLessThan(0)
  expect(simulate(12, 20).fiscal).toBeCloseTo(0.8, 8)
})

it('keeps opposite shocks separate and lets temporary measures unwind', () => {
  const first = policyStep(undefined, 0.25, 1, 15, 50, 0)
  expect(first.state.taxation).toEqual([0, 0])
  const second = policyStep(first.state, 0.25, -1, 15, 50, 0)
  const end = policyStep(second.state, 20, 0, 15, 50, 0)
  expect(first.fiscal + second.fiscal + end.fiscal).toBeCloseTo(0, 8)
  expect(first.fiscal).toBeGreaterThan(0)
  expect(second.fiscal).not.toBe(0)
})

it('uses past IVS waves, actual governing shares and live government type', () => {
  const setting = (y: number, system: string, seats: number[]) =>
    politicalContext('대한민국', y, system, seats, 300)
  expect(setting(1997, 'semi', [200]).survey).toBe(0)
  expect(setting(2000, 'semi', [200]).survey).toBe(1998)
  expect(setting(2026, 'presidential', [100, 40]).responsibility).toBe(1)
  expect(setting(2026, 'parliamentary', [100, 40]).responsibility).toBeLessThan(
    setting(2026, 'semi', [100, 40]).responsibility,
  )
  expect(setting(2026, 'parliamentary', [200]).responsibility).toBe(1)
  expect(setting(2026, 'presidential', [200]).leader).toBeGreaterThan(1)
  expect(
    politicalContext('DEU', 2026, 'presidential', [200], 300).leader,
  ).toBeLessThan(1)
  expect(politicalContext('fiction', 2026, 'presidential', [], 0).leader).toBe(
    1,
  )
})
