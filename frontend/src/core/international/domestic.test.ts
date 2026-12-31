import { describe, expect, it } from 'vitest'
import { budgetCost, economyInput } from './domestic'
import { advance } from './world'
import { conditions, setSize } from './trade'
import { impose } from './sanctions'
import { link } from './dependency'
import { found } from './organizations'
import { five, none } from './fixtures'

const start = { output: 0, prices: 0 }
const blocked = () => {
  const w = five()
  impose(w, ['b', 'c', 'd', 'e'], 'a', [{ type: 'import', level: 100 }, { type: 'export', level: 100 }, { type: 'finance', level: 100 }])
  for (let i = 0; i < 4; i++) advance(w, none)
  return w
}
describe('link to the national economy', () => {
  it('passes nothing on in a quiet world', () => {
    const w = five()
    for (let i = 0; i < 24; i++) advance(w, none)
    const e = economyInput(w, start, 0.25)
    expect(Math.abs(e.level)).toBeLessThan(1); expect(Math.abs(e.inflation)).toBeLessThan(1)
  })
  it('hands a shock over once, and gives it back on recovery', () => {
    const w = blocked(), first = economyInput(w, start, 0.25)
    expect(first.level).toBeLessThan(-0.5); expect(first.confidence).toBeLessThan(0)
    const passed = { output: first.output, prices: first.prices }, again = economyInput(w, passed, 0.25)
    expect(again.level).toBe(0); expect(again.inflation).toBe(0)
    w.sanctions = []
    let total = first.level, last = passed
    for (let i = 0; i < 36; i++) { advance(w, none); const e = economyInput(w, last, 0.25); total += e.level; last = { output: e.output, prices: e.prices } }
    expect(total).toBeCloseTo(last.output, 9); expect(total).toBeGreaterThan(first.level)
  })
  it('does not read domestic growth or decline as a trade shock', () => {
    const w = five()
    for (let i = 0; i < 12; i++) { setSize(w, 'a', w.countries.a.profile.gdp * 0.99); advance(w, none) }
    expect(Math.abs(conditions(w, 'a').output)).toBeLessThan(3)
  })
  it('charges dues, tribute and one-off costs, and credits tribute received', () => {
    const w = five(), base = budgetCost(w)
    expect(budgetCost(w, 0.5, 0.25) - base).toBeCloseTo(2, 9)
    const made = link(w, 'a', 'd', 'tributary')
    if (!made.ok) throw new Error(made.reason)
    const d = made.link
    d.tribute = 2
    expect(budgetCost(w) - base).toBeCloseTo(-2 * w.countries.d.profile.gdp / w.countries.a.profile.gdp, 9)
    const before = budgetCost(w)
    found(w, 'a', 'economic', { invite: ['b', 'c', 'e'] })
    expect(budgetCost(w)).toBeGreaterThan(before)
  })
})
