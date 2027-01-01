import { clamp } from './simulation-math'
import type { Reference } from './regime-field'

/** Estimated by tools/empirical/validate.py, which also reads this literal: keep it valid JSON.
 *  Scores on held-out countries and years are in docs/evidence/empirical/validation.csv. */
export const values = {
  "jobsReturn": 0.06,
  "moneyPrices": { "below10": 0.02, "from10to30": 0.437, "above30": 0.709 },
  "ageGrowth": { "intercept": 2.87, "slope": -0.0626, "range": [1, 30] },
  "economicVote": { "growth": 0.04, "inflation": 0.045, "unemployment": 0.3, "cap": 5 },
  "cycle": 2
}

/** Yearly potential growth (%) for a population with `old` percent aged 65 or more. An association across
 *  countries, not the effect of ageing: young populations are mostly poorer countries that are catching up. */
export const potentialGrowth = (old: number) => {
  const { intercept, slope, range } = values.ageGrowth
  return intercept + slope * clamp(Number.isFinite(old) ? old : 17, range[0], range[1])
}

/** Inflation pressure (%p) from money growing `excess` points a year faster than output.
 *  Nearly flat while the excess is small, close to proportional when it is large. */
export const moneyInflation = (excess: number) => {
  const { below10, from10to30, above30 } = values.moneyPrices
  return below10 * Math.min(excess, 10) + from10to30 * clamp(excess - 10, 0, 20) + above30 * Math.max(0, excess - 30)
}

/** Shown in the credits. Grades: A direct and externally validated, B evidence with limits, C indirect. */
export type Finding = { id: string; grade: 'A' | 'B' | 'C'; refs: string[] }
export const findings: Finding[] = [
  { id: 'jobsReturn', grade: 'B', refs: ['wdi'] },
  { id: 'okun', grade: 'B', refs: ['wdi', 'ball2017'] },
  { id: 'moneyPrices', grade: 'B', refs: ['wdi', 'degrauwe2005'] },
  { id: 'economicVote', grade: 'B', refs: ['vparty2022', 'vdem2026', 'wdi'] },
  { id: 'responsibility', grade: 'C', refs: ['powell1993', 'vparty2022'] },
  { id: 'ageGrowth', grade: 'C', refs: ['wdi', 'maestas2023', 'acemoglu2017'] },
  { id: 'cycle', grade: 'C', refs: ['wdi'] },
  { id: 'coupSuccess', grade: 'C', refs: ['powell2011', 'vdem2026'] },
]
/** In-text citations for the reference list below. */
export const citations: Record<string, string> = {
  acemoglu2017: 'Acemoglu & Restrepo (2017)', ball2017: 'Ball et al. (2017)', vdem2026: 'Coppedge et al. (2026)', degrauwe2005: 'De Grauwe & Polan (2005)',
  vparty2022: 'Lindberg et al. (2022)', maestas2023: 'Maestas et al. (2023)', powell1993: 'Powell & Whitten (1993)', powell2011: 'Powell & Thyne (2011)', wdi: 'World Bank (2026)',
}
export const references: Reference[] = [
  { id: 'acemoglu2017', entry: 'Acemoglu, D., & Restrepo, P. (2017). Secular stagnation? The effect of aging on economic growth in the age of automation.', journal: 'American Economic Review, 107', pages: '(5), 174–179.', doi: '10.1257/aer.p20171101' },
  { id: 'ball2017', entry: 'Ball, L., Leigh, D., & Loungani, P. (2017). Okun’s law: Fit at 50?', journal: 'Journal of Money, Credit and Banking, 49', pages: '(7), 1413–1441.', doi: '10.1111/jmcb.12420' },
  { id: 'vdem2026', entry: 'Coppedge, M., Gerring, J., Knutsen, C. H., Lindberg, S. I., Teorell, J., Altman, D., Angiolillo, F., Bernhard, M., Cornell, A., Fish, M. S., Fox, L., Gastaldi, L., Gjerløw, H., Glynn, A., Good God, A., Hicken, A., Kinzelbach, K., Krusell, J., Marquardt, K. L., . . . Ziblatt, D. (2026).', journal: 'V-Dem country-year dataset', pages: ' (Version 16) [Data set]. Varieties of Democracy Project.', doi: '10.23696/vdemds26' },
  { id: 'degrauwe2005', entry: 'De Grauwe, P., & Polan, M. (2005). Is inflation always and everywhere a monetary phenomenon?', journal: 'The Scandinavian Journal of Economics, 107', pages: '(2), 239–259.', doi: '10.1111/j.1467-9442.2005.00406.x' },
  { id: 'vparty2022', entry: 'Lindberg, S. I., Düpont, N., Higashijima, M., Kavasoglu, Y. B., Marquardt, K. L., Bernhard, M., Döring, H., Hicken, A., Laebens, M., Medzihorsky, J., Neundorf, A., Reuter, O. J., Ruth-Lovell, S., Weghorst, K. R., Wiesehomeier, N., Wright, J., Alizada, N., Bederke, P., Gastaldi, L., . . . Seim, B. (2022).', journal: 'Varieties of party identity and organization (V-Party) dataset', pages: ' (Version 2) [Data set]. Varieties of Democracy Project.', doi: '10.23696/vpartydsv2' },
  { id: 'maestas2023', entry: 'Maestas, N., Mullen, K. J., & Powell, D. (2023). The effect of population aging on economic growth, the labor force, and productivity.', journal: 'American Economic Journal: Macroeconomics, 15', pages: '(2), 306–332.', doi: '10.1257/mac.20190196' },
  { id: 'powell1993', entry: 'Powell, G. B., Jr., & Whitten, G. D. (1993). A cross-national analysis of economic voting: Taking account of the political context.', journal: 'American Journal of Political Science, 37', pages: '(2), 391–414.', doi: '10.2307/2111378' },
  { id: 'powell2011', entry: 'Powell, J. M., & Thyne, C. L. (2011). Global instances of coups from 1950 to 2010: A new dataset.', journal: 'Journal of Peace Research, 48', pages: '(2), 249–259.', doi: '10.1177/0022343310397436' },
  { id: 'wdi', entry: 'World Bank. (2026).', journal: 'World development indicators', pages: ' [Data set]. Retrieved December 30, 2026, from', url: 'https://databank.worldbank.org/source/world-development-indicators' },
]
