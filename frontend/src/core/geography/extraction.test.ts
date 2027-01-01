import { it, expect } from 'vitest'
import { deposit, extract, terrainImpact, importDeposits, priceIndex } from './extraction'
const c = { tech: () => 0, year: 2024, policy: 'balanced', capacity: 0.6, graft: 0.4, history: 0 }
const csv = 'province,good,actual,known,reported\n'
it('keeps reports independent and rejects duplicate or impossible reserves', () => {
  const read = (s: string) => importDeposits(csv + s, (k) => k === 'a')
  expect(read('a,oil,10,5,12')[0].report).toBe(12)
  for (const bad of ['a,oil,1,2,3', 'a,gas,-1,0,0', 'b,coal,4,2,2', 'a,iron,1,0,0\na,iron,1,0,0'])
    expect(() => read(bad)).toThrow()
})
it('models transport, floods, historical friction and substitution', () => {
  const r = { terrain: 'mountain', rivers: ['A'] }
  const v = terrainImpact(r, c)
  expect(terrainImpact(r, { ...c, policy: 'transport' }).logistics).toBeLessThan(v.logistics)
  expect(terrainImpact(r, { ...c, policy: 'resilience' }).risk).toBeLessThan(v.risk)
  expect(terrainImpact(r, { ...c, history: 2 }).tension).toBeGreaterThan(v.tension)
  expect(priceIndex('coal', { ...c, tech: () => 1 })).toBeLessThan(priceIndex('coal', c))
})
it('conserves reserves through surveying, construction, outage and exhaustion', () => {
  const d = deposit('p', 'iron', 4),
    v = terrainImpact({}, c)
  d.stage = 'survey'
  for (let i = 0; i < 20; i++) extract(d, c, v, false)
  expect(d.known).toBe(4)
  d.stage = 'build'
  while (d.stage === 'build' && d.progress < 1) extract(d, c, v, false)
  extract(d, c, v, true)
  expect(d.actual).toBe(4)
  let total = 0
  for (let i = 0; i < 24; i++) {
    extract(d, c, v, false)
    total += d.raw
    expect(d.processed).toBeLessThanOrEqual(d.refined)
    expect(d.refined).toBeLessThanOrEqual(d.raw)
  }
  expect(total).toBeCloseTo(4)
  expect(d.actual).toBe(0)
})
