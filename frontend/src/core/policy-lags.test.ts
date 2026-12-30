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

it('conditions political responsibility on institutions, concentration and minority status', () => {
  const setting = (government: string, seats: number[]) =>
    politicalContext({regime:'civil',government}, seats, 300)
  expect(setting('presidential', [100,40]).responsibility).toBe(1)
  expect(setting('parliamentary',[100,40]).responsibility).toBeLessThan(setting('semi',[100,40]).responsibility)
  expect(setting('parliamentary',[200]).responsibility).toBe(1)
  expect(setting('presidential',[200]).leader).toBeGreaterThan(setting('parliamentary',[200]).leader)
  expect(politicalContext({regime:'junta'},[],0).model).toBe('junta')
})
