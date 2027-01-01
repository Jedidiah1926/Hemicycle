import { expect, test } from 'vitest'
import { advanceField, evaluate, normalize, type FieldInput, type Memory } from '../regime-field'
import { identify, institutionsOf } from '.'
import { personal } from './personal'

const calm: FieldInput = {
  growth: 2, approval: 50, freedom: 60, courts: 55, army: 60, cohesion: 60, local: 50, tension: 10,
  information: 55, administration: 55, 'group.intel': 5, 'group.insiders': 10,
}
const mature = { 'state.grip': 0.7, 'state.loyalism': 0.2 }
const at = (o: FieldInput) => evaluate(personal, normalize({ ...calm, ...mature, ...o }))
const strong = { 'group.intel': 25, army: 80 }, weak = { 'group.intel': -25, army: 25 }

test('choosing the model is living under the regime', () => {
  expect(identify({ junta: false, powerModel: 'personal' })).toBe('personal')
  expect(institutionsOf({ junta: false, powerModel: 'personal' })).toMatchObject({ budgetVote: false, fairCourts: false })
  expect(identify({ junta: false, powerModel: 'auto' })).toBe('civil')
})
test('repression deters unrest only with a loyal security apparatus', () => {
  expect(at(strong).gain.protest).toBeLessThan(0.9)
  expect(at(weak).gain.protest).toBeGreaterThan(1.1)
  const crisis = { tension: 60, approval: 30 }
  expect(at({ ...weak, ...crisis }).level.tension).toBeGreaterThan(at({ ...strong, ...crisis }).level.tension + 5)
})
test('hidden failure helps approval until the slump is felt', () => {
  expect(at({ freedom: 15 }).rate.approval).toBeGreaterThan(0)
  expect(at({ freedom: 15, growth: -4 }).rate.approval).toBeLessThan(0)
})
test('a safe but uninformed leader loosens the press, a threatened one does not', () => {
  const blind = { information: 5 }
  expect(at(blind).rate.freedom).toBeGreaterThan(at({}).rate.freedom)
  expect(at({ ...blind, army: 10, 'group.insiders': -30, tension: 70 }).rate.freedom).toBeLessThan(at(blind).rate.freedom)
})
test('the growth penalty stays near the reported one point', () => {
  const g = at({ information: 50 }).level.growth
  expect(g).toBeLessThan(-0.7)
  expect(g).toBeGreaterThan(-1.3)
})
test('ten calm years settle, and danger breeds loyalism', () => {
  const run = (o: FieldInput) => {
    let m: Memory = { stock: {}, states: {} }
    for (let i = 0; i < 10; i++) m = advanceField(personal, normalize({ ...calm, ...o }), m, 12)
    return m
  }
  const quiet = run({}), tense = run({ army: 25, tension: 70 })
  expect(quiet.states.grip).toBeGreaterThan(0.3)
  expect(quiet.states.grip).toBeLessThan(0.85)
  expect(tense.states.grip).toBeLessThan(quiet.states.grip)
  expect(tense.states.loyalism).toBeGreaterThan(quiet.states.loyalism)
})
