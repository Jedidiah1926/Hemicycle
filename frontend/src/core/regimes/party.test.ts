import { expect, test } from 'vitest'
import { advanceField, evaluate, normalize, type FieldInput, type Memory } from '../regime-field'
import { acclamation, frontShares } from '../regime'
import { party } from './party'

const calm: FieldInput = { growth: 3, inflation: 2, approval: 55, freedom: 30, army: 60, cohesion: 65, tension: 5, plural: 0.25, market: 0.35, confidence: 60, tenure: 2, 'state.legacy': 1 }
const at = (o: FieldInput) => evaluate(party, normalize({ ...calm, ...o }))

test('martial law calms or inflames depending on the army', () => {
  const crisis = { approval: 20, tension: 50 }
  const shift = (army: number) => at({ ...crisis, army, martial: 1 }).level.tension - at({ ...crisis, army }).level.tension
  expect(shift(90)).toBeLessThan(-1)
  expect(shift(15)).toBeGreaterThan(1)
})
test('censorship feeds resentment in calm times and holds down a mobilized street', () => {
  const shift = (tension: number) => at({ approval: 20, tension, censorship: 1 }).level.tension - at({ approval: 20, tension }).level.tension
  expect(shift(0)).toBeGreaterThan(0.5)
  expect(shift(50)).toBeLessThan(-0.5)
})
test('economic results matter more once the revolution fades', () => {
  const swing = (legacy: number) => at({ growth: 6, 'state.legacy': legacy }).rate.approval - at({ growth: -2, 'state.legacy': legacy }).rate.approval
  expect(swing(0)).toBeGreaterThan(swing(1) * 1.5)
})
test('a planned economy grows early and lags later', () => {
  const plan = (legacy: number) => at({ market: 0, 'state.legacy': legacy }).level.growth - at({ market: 0.5, 'state.legacy': legacy }).level.growth
  expect(plan(1)).toBeGreaterThan(plan(0) + 0.5)
  expect(plan(0)).toBeLessThan(0)
})
test('allied deputies keep reports closer to reality', () => {
  const run = (plural: number) => {
    let m: Memory = { stock: {}, states: {} }
    for (let i = 0; i < 3; i++) m = advanceField(party, normalize({ ...calm, plural, 'state.legacy': undefined }), m, 12)
    return m.states
  }
  expect(run(0).distortion).toBeGreaterThan(run(0.25).distortion + 0.1)
  expect(run(0).legacy).toBeCloseTo(Math.exp(-36 / 175), 2)
})
test('the united front replaces competition in local votes', () => {
  expect(frontShares({ 1: 20, 2: 50, 3: 30 }, { partyId: 1, allies: [3] })).toEqual({ 1: 85, 3: 15 })
  expect(frontShares({ 1: 0.2, 2: 0.8 }, { partyId: 1, allies: [] })).toEqual({ 1: 1 })
})
test('announced and real participation part ways in a crisis', () => {
  const vote = (approval: number, cohesion: number, information = 50) => acclamation({ approval, cohesion, information }, () => 0.5)
  expect(vote(60, 75).cost).toBe(0)
  expect(vote(10, 20).cost).toBeGreaterThan(0)
  expect(vote(10, 20).turnout).toBeGreaterThanOrEqual(99)
  expect(vote(10, 20, 0).estimate).toBeGreaterThan(vote(10, 20, 100).estimate)
})
