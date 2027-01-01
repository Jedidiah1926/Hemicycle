import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { advanceField, evaluate, normalize, type FieldInput, type Memory } from '../regime-field'
import { theocracy } from './theocracy'

const calm = { growth: 2, inflation: 2, unemployment: 5, approval: 50, freedom: 35, corruption: 15 }
function run(raw: FieldInput, faith: number, years = 20) {
  let m: Memory = { stock: {}, states: { clergy: 0.4, faith } }
  for (let i = 0; i < years; i++) m = advanceField(theocracy, normalize(raw), m, 12)
  return m.states
}
const at = (raw: FieldInput, faith: number, clergy = 0.6) =>
  evaluate(theocracy, normalize({ ...calm, ...raw, 'state.faith': faith, 'state.clergy': clergy }))

test('the same country settles as a firm or a hollow theocracy depending on where it starts', () => {
  const high = run(calm, 0.4), low = run(calm, -0.7)
  expect(high.faith).toBeGreaterThan(0.5)
  expect(low.faith).toBeLessThan(-0.5)
  for (const v of [high, low]) expect(Math.abs(v.faith)).toBeLessThan(1)
})
test('misrule and open criticism can tip a theocracy that would otherwise hold', () => {
  expect(run(calm, 0.1).faith).toBeGreaterThan(0.5)
  expect(run({ ...calm, approval: 20, corruption: 70, freedom: 70 }, 0.1).faith).toBeLessThan(-0.5)
})
test('hardship strengthens the clergy without a direct effect on faith', () => {
  const crisis = { inflation: 14, unemployment: 12, growth: -4 }
  expect(run({ ...calm, ...crisis }, 0.4, 1).clergy).toBeGreaterThan(run(calm, 0.4, 1).clergy)
  const direct = theocracy.terms.filter((t) => t.to === 'state.faith' && t.on.includes('in.hardship'))
  expect(direct).toEqual([])
})
test('faith decides whether hardship is cushioned or turned against the regime', () => {
  const crisis = { inflation: 14, unemployment: 12, growth: -4 }
  expect(at(crisis, 0.7).level.mood).toBeGreaterThan(0)
  expect(at(crisis, -0.7).level.mood).toBeLessThan(0)
  expect(at(crisis, -0.7).level.tension).toBeGreaterThan(at(crisis, 0.7).level.tension)
  expect(at({}, 0.7).rate.approval).toBeGreaterThan(0)
  expect(at({}, -0.7).rate.approval).toBeLessThan(0)
})
test('clerics hold a crowd back or lead it depending on their stance', () => {
  const crisis = { inflation: 14, unemployment: 12, growth: -4 }
  const protest = (stance: number) => at({ ...crisis, 'group.religion': stance }, 0).gain.protest
  expect(protest(40)).toBeLessThan(1)
  expect(protest(-40)).toBeGreaterThan(1)
})
test('every work linked in the evidence note is in the credits', () => {
  const note = readFileSync(new URL('../../../../docs/evidence/regimes/theocracy.md', import.meta.url), 'utf8')
  const linked = [...note.matchAll(/https:\/\/doi\.org\/([^)]+)/g)].map((m) => m[1]).sort()
  expect(theocracy.references.map((r) => r.doi).sort()).toEqual(linked)
})
