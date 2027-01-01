import { expect, test } from 'vitest'
import { absolute } from './absolute'
import { institutionsOf } from '.'
import { advanceField, evaluate, normalize, type FieldInput, type FieldState, type Memory } from '../regime-field'

const calm: FieldInput = {
  growth: 2, inflation: 2, unemployment: 5, freedom: 50, courts: 50, army: 60, plural: 0.5, martial: 0, debt: 60,
  'group.religion': 5, 'own.heir': 1, 'own.dispute': 0,
}
const crisis: FieldInput = { growth: -4, inflation: 12, unemployment: 12 }
function run(change: FieldInput, start: number, years = 10) {
  const x = normalize({ ...calm, ...change })
  let m: Memory = { stock: {}, states: { throne: start, court: start } }
  for (let i = 0; i < years; i++) m = advanceField(absolute, x, m, 12)
  const end: FieldState = { ...x, 'state.throne': m.states.throne, 'state.court': m.states.court }
  return { throne: m.states.throne, now: evaluate(absolute, end) }
}
const drift = (change: FieldInput, throne: number, court = throne) => {
  const x = normalize({ ...calm, 'own.heir': 0, ...change })
  return advanceField(absolute, x, { stock: {}, states: { throne, court } }, 1).states
}
test('a secure crown rides out a crisis that breaks a weak one', () => {
  expect(run(crisis, 0.3).throne).toBeGreaterThan(0.5)
  expect(run(crisis, -0.3).throne).toBeLessThan(-0.5)
})
test('a contested or empty line of succession undoes even a secure crown', () => {
  const safe = run({}, 0.3)
  for (const change of [{ 'own.dispute': 1 }, { 'own.heir': -1 }] as FieldInput[]) {
    const end = run(change, 0.3)
    expect(end.throne).toBeLessThan(-0.5)
    expect(end.now.level.confidence).toBeLessThan(safe.now.level.confidence)
    expect(end.now.group.royal).toBeLessThan(0)
    expect(end.now.level.tension).toBeGreaterThan(5)
  }
})
test('press, assembly and martial law help or hurt depending on the situation', () => {
  const press = (c: FieldInput) => drift({ ...c, freedom: 90 }, 0).throne - drift({ ...c, freedom: 50 }, 0).throne
  expect(press({})).toBeGreaterThan(0)
  expect(press(crisis)).toBeLessThan(0)
  const assembly = (z: number) => drift({ plural: 0.8 }, z).throne - drift({ plural: 0 }, z).throne
  expect(assembly(0.5)).toBeGreaterThan(0)
  expect(assembly(-0.5)).toBeLessThan(0)
  const martial = (z: number) => drift({ martial: 1 }, 0, z).court - drift({}, 0, z).court
  expect(martial(0.5)).toBeGreaterThan(0)
  expect(martial(-0.5)).toBeLessThan(0)
})
test('monarchy as such neither adds to growth nor subtracts from it', () => {
  for (const start of [0.3, -0.3]) expect(run(crisis, start).now.level.growth).toBe(0)
})
test('decree replaces the budget vote only while the assembly is suspended', () => {
  const s = { junta: false, monarchy: { kind: 'absolute' } }
  expect(institutionsOf({ ...s, suspended: true }).budgetVote).toBe(false)
  expect(institutionsOf({ ...s, suspended: false }).budgetVote).toBe(true)
})
