import { clamp } from '../simulation-math'
import { dues } from './organizations'
import { conditions } from './trade'
import { financePressure } from './sanctions'
import type { World } from './types'

/** What has already been handed to the national economy, in points. */
export interface Passed { output: number; prices: number }
// Small changes are ordinary trade turnover, not a shock.
const beyond = (v: number, band: number) => Math.sign(v) * Math.max(0, Math.abs(v) - band)

/** Effects for the next economic turn. Output reaches the economy only here, as
 *  the change since the last turn, so industry losses are not counted twice.
 *  Jobs follow from output through the economy's own labor response. */
export function economyInput(w: World, passed: Passed, dt: number) {
  const c = conditions(w, w.home)
  const output = clamp(beyond(c.output, 2.5), -25, 25), prices = clamp(beyond(c.prices, 2), -20, 60)
  return {
    output, prices,
    level: output - passed.output,
    inflation: clamp((prices - passed.prices) / dt * 0.25, -5, 15),
    confidence: -financePressure(w, w.home),
  }
}
/** Yearly budget cost, percent of output. Negative values are income. */
export function budgetCost(w: World, spent = 0, dt = 1) {
  const home = w.countries[w.home]
  let cost = dues(w, w.home) + spent / dt
  for (const d of w.dependencies) {
    if (d.subject === w.home) cost += d.tribute
    if (d.lord === w.home && w.countries[d.subject]) cost -= d.tribute * w.countries[d.subject].profile.gdp / home.profile.gdp
  }
  const imports = Object.values(w.market.reports[w.home] ?? {}).reduce((n, r) => n + r.imports, 0)
  // Five percent is the reference tariff already inside the regular tax base.
  return cost - (home.tariff - 5) * imports * 12 / home.profile.gdp
}
