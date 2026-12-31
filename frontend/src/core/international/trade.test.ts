import { describe, expect, it } from 'vitest'
import { conditions, dependence, openMarket, partners, requirements, simulate, supplyRisk } from './trade'
import { estimate, impose, politicalEffect } from './sanctions'
import { advance, createWorld, setGoods } from './world'
import { defaultGoods, defaultInputs } from './goods'
import { five, none, state } from './fixtures'
import type { Measure, World } from './types'

const full: Measure[] = [{ type: 'import', level: 100 }, { type: 'export', level: 100 }]
const run = (w: World, months: number) => { for (let i = 0; i < months; i++) advance(w, none) }
describe('trade accounts', () => {
  it('balances every stock, and world exports equal imports', () => {
    const w = five()
    run(w, 1)
    const stocks = structuredClone(w.market.cells)
    impose(w, ['a', 'b'], 'c', full)
    run(w, 1)
    for (const g of w.goods) {
      let out = 0, into = 0
      for (const id of Object.keys(w.countries)) {
        const r = w.market.reports[id][g.id]
        expect(r.start).toBeCloseTo(stocks[id][g.id].stock, 8)
        expect(r.start + r.made + r.imports - r.used - r.exports - r.loss).toBeCloseTo(r.end, 8)
        expect(r.exports).toBeLessThanOrEqual(r.start + 1e-9)
        expect(Math.min(r.end, r.used, r.exports, r.unmet)).toBeGreaterThanOrEqual(-1e-12)
        out += r.exports; into += r.imports
      }
      expect(out).toBeCloseTo(into, 8)
    }
  })
  it('stays at its reference path without a shock', () => {
    const w = five()
    run(w, 12)
    for (const id of Object.keys(w.countries)) {
      expect(Math.abs(conditions(w, id).output)).toBeLessThan(2)
      expect(Math.abs(conditions(w, id).prices)).toBeLessThan(2)
    }
  })
  it('trades more with near partners of equal size', () => {
    const w = createWorld({ seed: 1, home: 'h', countries: [state('h', { x: 0.1 }), state('n', { x: 0.2 }), state('f', { x: 1 })] })
    const [first, second] = partners(w, 'h')
    expect(first.id).toBe('n')
    expect(first.total).toBeGreaterThan(2 * second.total)
  })
  it('replaces a sanctioned partner in part', () => {
    const w = five(), before = dependence(w, 'c', 'a')
    const plain = simulate(w, [], 12), cut = simulate(w, [{ id: 'x', target: 'c', senders: ['a'], measures: full, since: 0, until: null, reason: '', org: '' }], 12)
    expect(before).toBeGreaterThan(0)
    expect(cut.c.partners.a).toBeLessThan(plain.c.partners.a * 0.6)
    expect(cut.c.partners.b + cut.c.partners.d + cut.c.partners.e).toBeGreaterThan(plain.c.partners.b + plain.c.partners.d + plain.c.partners.e)
  })
})
describe('sanctions', () => {
  it('cost the target and the senders', () => {
    const w = five(), rows = estimate(w, ['a', 'b'], 'c', full)
    for (const r of rows) { expect(r.trade).toBeLessThan(0); expect(r.exports).toBeLessThan(0) }
    expect(rows[0].id).toBe('c')
    expect(rows[0].trade).toBeLessThan(rows[1].trade)
  })
  it('scale with exposure instead of a fixed output cut', () => {
    const w = five()
    const near = estimate(w, ['a', 'b', 'd'], 'c', full)[0], far = estimate(w, ['e'], 'c', full)[0]
    expect(near.trade).toBeLessThan(far.trade)
  })
  it('separate rallying from hardship', () => {
    const w = five()
    impose(w, ['e'], 'c', [{ type: 'arms', level: 100 }])
    expect(politicalEffect(w, 'c', 0).net).toBeGreaterThan(0)
    w.month += 48
    expect(politicalEffect(w, 'c', 12).net).toBeLessThan(0)
  })
  it('raise both sides\' costs in play and do not touch output directly', () => {
    const w = five(), gdp = w.countries.c.profile.gdp
    impose(w, ['a', 'b', 'd', 'e'], 'c', full)
    expect(w.countries.c.profile.gdp).toBe(gdp)
    run(w, 6)
    expect(conditions(w, 'c').exports).toBeLessThan(-5)
    expect(conditions(w, 'a').exports).toBeLessThan(0)
  })
})
describe('supply chains', () => {
  const chain = () => {
    const goods = ['ore', 'chip', 'device', 'other'].map((id) => ({ ...defaultGoods[12], id, final: { ore: 0, chip: 0, device: 20, other: 80 }[id]!, specific: 1, source: id === 'ore' ? 'resources' as const : 'manuf' as const }))
    const w = five()
    w.countries.e.capacity = { ore: 400 }
    setGoods(w, goods, { chip: { ore: 0.5 }, device: { chip: 0.4 } })
    return w
  }
  it('sums input requirements in a bounded number of rounds', () => {
    const goods = defaultGoods.filter((g) => ['steel', 'coal', 'iron'].includes(g.id))
    const q = requirements(goods, { steel: { coal: 0.5 }, coal: { steel: 0.2 } }, { steel: 1 })
    expect(q.steel).toBeCloseTo(1 / (1 - 0.1), 8)
    expect(q.coal).toBeCloseTo(0.5 / 0.9, 8)
  })
  it('passes a bottleneck down one stage at a time', () => {
    const w = chain(), plain = structuredClone(w)
    for (const x of [w, plain]) run(x, 3)
    w.market.cells.e.ore.cap *= 0.02
    const loss = (g: string) => 1 - Object.keys(w.countries).reduce((n, id) => n + w.market.reports[id][g].made, 0) /
      Object.keys(w.countries).reduce((n, id) => n + plain.market.reports[id][g].made, 0)
    const seen: number[][] = []
    for (let i = 0; i < 18; i++) { run(w, 1); run(plain, 1); seen.push(['ore', 'chip', 'device', 'other'].map(loss)) }
    const first = (k: number) => seen.findIndex((r) => r[k] > 0.05)
    expect(first(0)).toBe(0)
    expect(first(1)).toBeGreaterThan(first(0))
    expect(first(2)).toBeGreaterThan(first(1))
    expect(Math.max(...seen.map((r) => r[3]))).toBeLessThan(0.05)
  })
  it('delays the shortage with a strategic reserve', () => {
    const lost = (months: number) => {
      const w = chain()
      for (const c of Object.values(w.countries)) c.reserve = months ? { ore: months } : {}
      openMarket(w)
      if (months) for (const id of Object.keys(w.countries)) w.market.cells[id].ore.stock += months * w.market.reports[id].ore.need
      w.market.cells.e.ore.cap *= 0.02
      w.market.cells.e.ore.stock = 0
      let n = 0
      for (let i = 0; i < 8; i++) { run(w, 1); n += w.market.reports.a.ore.unmet / Math.max(1e-9, w.market.reports.a.ore.need) }
      return n
    }
    expect(lost(6)).toBeLessThan(lost(0))
  })
  it('names the main supplier and the industries that depend on a good', () => {
    const w = chain(), r = supplyRisk(w, 'a', 'ore')!
    expect(r.top).toBe('e')
    expect(r.users).toEqual(['chip'])
    expect(r.risk).toBeGreaterThan(supplyRisk(w, 'e', 'ore')!.risk)
  })
  it('does not trade reserves or indices above production capacity', () => {
    const w = five()
    run(w, 24)
    for (const id of Object.keys(w.countries)) for (const g of w.goods)
      expect(w.market.reports[id][g.id].made).toBeLessThanOrEqual(w.market.cells[id][g.id].cap * 1.02 + 1e-9)
    expect(Object.keys(defaultInputs).every((k) => Object.values(defaultInputs[k]).reduce((n, v) => n + v, 0) < 0.9)).toBe(true)
  })
})
