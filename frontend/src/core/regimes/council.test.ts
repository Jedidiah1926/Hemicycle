import { expect, test } from 'vitest'
import { advanceField, evaluate, normalize, type FieldInput, type Memory } from '../regime-field'
import { council } from './council'

const base = { growth: 2, inflation: 3, unemployment: 6, mood: 50, market: 0.35, approval: 50, freedom: 60, courts: 50, army: 55, cohesion: 60, local: 50, tension: 5, plural: 0.6, union: 6, administration: 50, 'group.labor': 10, 'group.business': -10 }
const at = (more: FieldInput = {}, coordination = 0, participation = 0.3) =>
  evaluate(council, normalize({ ...base, 'state.coordination': coordination, 'state.participation': participation, ...more }))

test('a slump costs pay rather than jobs, a boom hires less', () => {
  expect(at({ growth: -4 }).level.unemployment).toBeLessThan(at().level.unemployment)
  expect(at({ growth: 8 }).level.unemployment).toBeGreaterThan(at().level.unemployment)
  expect(at({ growth: -4 }).level.mood).toBeLessThan(at().level.mood)
})
test('welfare cools prices only where councils bargain together', () => {
  const effect = (c: number) => at({ welfare: 4 }, c).level.inflation - at({}, c).level.inflation
  expect(effect(0.7)).toBeLessThan(-0.5)
  expect(effect(-0.7)).toBeGreaterThan(0.5)
})
test('investment raises prices more when they already rise', () => {
  const effect = (inflation: number) => at({ investment: 2, inflation }).level.inflation - at({ inflation }).level.inflation
  expect(effect(2)).toBeGreaterThan(0)
  expect(effect(12)).toBeGreaterThan(1.5 * effect(2))
})
test('middling coordination has the worst wage pressure', () => {
  const jobs = (c: number, market = 0.9) => at({ market }, c).level.unemployment
  expect(jobs(0)).toBeGreaterThan(jobs(0.9))
  expect(jobs(0)).toBeGreaterThan(jobs(-0.9))
  // Without competition a fragmented economy keeps the pressure.
  expect(jobs(0, 0) - jobs(-0.9, 0)).toBeLessThan(0.1)
})
test('voice at work turns grievances into protest, content members stay home', () => {
  const effect = (mood: number) => at({ mood }, 0, 0.8).gain.protest / at({ mood }, 0, 0).gain.protest
  expect(effect(20)).toBeGreaterThan(1.3)
  expect(effect(60)).toBeCloseTo(1, 5)
})
test('two bad conditions never multiply into a gain', () => {
  const closed = at({ censorship: 1, welfare: -4, approval: 20 }, -0.6, -0.8), calm = at({ welfare: -4, approval: 20 }, -0.6, -0.8)
  expect(closed.rate.approval).toBeLessThanOrEqual(calm.rate.approval)
  expect(at({ welfare: -4 }, 0, -0.8).level.mood).toBeLessThanOrEqual(at({}, 0, -0.8).level.mood)
  expect(at({ approval: 20 }, 0, -0.8).rate.army).toBeLessThanOrEqual(at({ approval: 50 }, 0, -0.8).rate.army)
})
test('closing the press empties the councils and growth follows', () => {
  const run = (more: FieldInput) => {
    let m: Memory = { stock: {}, states: {} }
    for (let i = 0; i < 5; i++) m = advanceField(council, normalize({ ...base, ...more }), m, 12)
    return m
  }
  const open = run({ freedom: 75 }), closed = run({ freedom: 20, censorship: 1, martial: 1 })
  expect(open.states.participation).toBeGreaterThan(0.3)
  expect(closed.states.participation).toBeLessThan(-0.5)
  const growth = (m: Memory) => at({}, m.states.coordination, m.states.participation).level.growth
  expect(growth(open)).toBeGreaterThan(growth(closed) + 1)
})
