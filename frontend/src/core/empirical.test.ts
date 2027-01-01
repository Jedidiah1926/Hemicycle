import { expect, it } from 'vitest'
import { citations, findings, moneyInflation, potentialGrowth, references, values } from './empirical'
import { economicVote } from './spillovers'
import { mergeFx } from './macroeconomy'

it('keeps money and prices continuous, rising and steeper when money growth is high', () => {
  for (const knot of [10, 30]) expect(moneyInflation(knot + 1e-9)).toBeCloseTo(moneyInflation(knot - 1e-9), 6)
  const at = [-20, 0, 5, 10, 20, 30, 60, 500].map(moneyInflation)
  expect(at.every((x, i) => !i || x > at[i - 1])).toBe(true)
  expect(moneyInflation(0)).toBe(0)
  expect(moneyInflation(60) - moneyInflation(50)).toBeGreaterThan(moneyInflation(10) - moneyInflation(0))
})

it('bounds potential growth and survives a missing age structure', () => {
  const at = [-5, 1, 7, 17, 30, 90].map(potentialGrowth)
  expect(at.every((x, i) => Number.isFinite(x) && (!i || x <= at[i - 1]))).toBe(true)
  expect(potentialGrowth(90)).toBe(potentialGrowth(30))
  expect(potentialGrowth(NaN)).toBe(potentialGrowth(17))
})

it('judges unemployment and prices against what the country is used to', () => {
  const used = [2, 4, 11] as [number, number, number]
  expect(economicVote(2, 4, 11, used)).toBe(0)
  expect(economicVote(2, 2, 11)).toBeLessThan(0)
  expect(economicVote(3, 2, 6) - economicVote(2, 2, 6)).toBeCloseTo(values.economicVote.growth, 10)
  expect(economicVote(2, 4, 12, used)).toBeCloseTo(-values.economicVote.unemployment, 10)
})

it('lets an era bring its own growth base through merged outside effects', () => {
  const era = { level: 0, inflation: 0, confidence: 0, potential: 1.6 }, trade = { level: 1, inflation: 0, confidence: 0 }
  expect(mergeFx(era, trade)?.potential).toBe(1.6)
  expect(mergeFx(trade, era)?.potential).toBe(1.6)
  expect(mergeFx(trade, trade)?.potential).toBeUndefined()
})

it('cites only listed works, and lists only cited works', () => {
  const ids = references.map((r) => r.id)
  expect(new Set(ids).size).toBe(ids.length)
  expect([...new Set(findings.flatMap((f) => f.refs))].sort()).toEqual([...ids].sort())
  expect(Object.keys(citations).sort()).toEqual([...ids].sort())
  expect(references.every((r) => r.doi || r.url)).toBe(true)
})
