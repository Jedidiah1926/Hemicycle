import { expect, test } from 'vitest'
import { advanceField, evaluate, normalize, type FieldState, type Memory } from '../regime-field'
import { junta } from './junta'
import { institutionsOf } from '.'

const democracy = { 'origin.freedom': 0.6, 'origin.plural': 0.7 }
const autocracy = { 'origin.freedom': -0.8, 'origin.plural': 0 }
const run = (x: FieldState, months = 24, states: Record<string, number> = {}) => {
  let m: Memory = { stock: {}, states }
  for (let i = 0; i < months; i++) m = advanceField(junta, x, m, 1)
  return m
}
test('only an overthrown democracy pays the growth and press penalty', () => {
  const free = evaluate(junta, democracy), closed = evaluate(junta, autocracy)
  // About -1.3 points a year for a full democracy (Meyersson's estimate).
  expect(evaluate(junta, { 'origin.freedom': 1, 'origin.plural': 1 }).level.growth).toBeCloseTo(-1.3, 1)
  expect(free.level.growth).toBeLessThan(-0.8)
  expect(closed.level.growth).toBeCloseTo(0)
  expect(free.rate.freedom).toBeLessThan(-1)
  expect(closed.rate.freedom).toBeCloseTo(0)
})
test('martial law calms the streets or inflames them depending on enforcement', () => {
  const at = (administration: number, martial: number) =>
    evaluate(junta, normalize({ administration, martial, tension: 40, union: 5 }))
  expect(at(85, 1).level.tension).toBeLessThan(at(85, 0).level.tension)
  expect(at(15, 1).level.tension).toBeGreaterThan(at(15, 0).level.tension)
  expect(at(85, 1).gain.protest).toBeLessThan(1)
  expect(at(15, 1).gain.protest).toBeGreaterThan(1)
})
test('a slump pushes a collegial junta toward handover and not a strongman', () => {
  const slump = normalize({ growth: -6, tension: 40, legitimacy: 25, army: 55 })
  const shared = run({ ...slump, tenure: 0 }, 12, { rule: -0.9 })
  const alone = run({ ...slump, tenure: 1.5 }, 12, { rule: 0.9 })
  expect(shared.states.split).toBeGreaterThan(alone.states.split + 0.2)
  expect(shared.states.handover).toBeGreaterThan(alone.states.handover + 0.3)
})
test('an unmet budget claim costs loyalty and meeting it restores the army', () => {
  const at = (defence?: number) => evaluate(junta, normalize({ defence, army: 45 }))
  expect(at(0).group.army).toBeLessThan(-5)
  expect(at(1).group.army).toBeGreaterThan(at(0).group.army!)
  expect(at(1).rate.army).toBeGreaterThan(at(0).rate.army)
  // Without an economy there is no budget to complain about.
  expect(at(undefined).group.army).toBeCloseTo(0)
})
test('letting the assembly sit is a little less undemocratic', () => {
  expect(institutionsOf({ junta: true, suspended: true }).democracy).toBe(18)
  expect(institutionsOf({ junta: true, suspended: false })).toMatchObject({ democracy: 26, budgetVote: false })
})
