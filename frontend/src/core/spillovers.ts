import { samples } from './state-samples'
import { dependencies, resolveModel, type Structure } from './power-model'
import { clamp } from './simulation-math'
import { values } from './empirical'

// Monthly ceilings at normal strength, in points of each destination metric.
// The two indirect approval channels together contribute at most 1.35 pp/quarter.
const ceilings: Record<string, number> = {
  pain: 3,
  jobs: 0.9,
  purse: values.economicVote.cap,
  heads: 0.15,
  coat: 0.4,
  slump: 1.5,
  rift: 1.8,
  org: 0.3,
  charm: 0.18,
  head: 0.3,
  mirror: 1.2,
  judge: 0.6,
  unrest: 1.5,
  camp: 0.1,
  shaky: 0.7,
}

export function monthly(id: string, raw: number, power: number) {
  const cap = ceilings[id]
  return power * (cap ? cap * Math.tanh(raw / cap) : raw)
}


export type StateVector = [number, number, number]
const neutral: StateVector = [2,2,6]
export function economicState(n: Record<string, number>): StateVector {
  const current = [n.growth,n.infl,n.unemp]
  return ['trendGrowth','trendPrices','trendJobs'].map((key,i) =>
    Number.isFinite(n[key]) ? n[key] :
      Number.isFinite(current[i]) ? current[i] : neutral[i]) as StateVector
}

// Profile rows are fitted offline. Missing structure is imputed at the
// training median, not inferred from a preset name or country identifier.
export function unemploymentResponse(x: readonly number[]) {
  const z = samples.center.map((center,j) => Number.isFinite(x[j])
    ? clamp((x[j]-center)/samples.scale[j],-3,3) : 0)
  let mass=0, effect=0
  for (const row of samples.rows) {
    let distance=0
    for(let j=0;j<z.length;j++) distance+=(z[j]-row[j])**2
    const w=Math.exp(-distance/2)
    mass+=w
    effect+=w*row[z.length]
  }
  return effect/mass
}

export function laborResponse(n: Record<string,number>, mix: {manuf:number;agri:number;old:number}) {
  return unemploymentResponse([...economicState(n),100*mix.manuf,100*mix.agri,100*mix.old])
}

export function economicVote(
  growth: number, inflation: number, unemployment: number,
  reference: StateVector = neutral,
) {
  const [, prices, jobs] = reference
  const w = values.economicVote
  // Voters answer to growth itself, and to prices and unemployment above what they are used to.
  // Form and weights were chosen on elections before 2008 and scored on later ones.
  return w.growth * (growth - neutral[0]) -
    w.inflation * Math.max(0, inflation - prices - 2) -
    w.unemployment * Math.max(0, unemployment - jobs)
}

export function hazard(probability: number, months: number, power: number) {
  return 1 - Math.pow(1 - clamp(probability, 0, 1), months * power)
}

export function eventWeight(power: number, repeats: number, depth: number) {
  return (power * Math.pow(0.65, depth)) / (1 + repeats * 0.6)
}

// Normalize both sides of a transfer to the smaller available pool.
// Largest remainders preserve a zero sum even after rounding to hundredths.
export function transfers(
  raw: Record<string, number>,
  support: Record<string, number>,
) {
  const result: Record<string, number> = {}
  const groups = [1, -1].map((sign) => {
    const rows = Object.entries(raw)
      .filter(([, v]) => sign * v > 0)
      .map(([id, v]) => {
        const base = support[id] ?? 0
        const room = sign > 0 ? 100 - base : base
        const limit = Math.max(
          0,
          Math.min(3, room, sign < 0 ? base * 0.4 : 100),
        )
        return {
          id,
          amount: Math.min(Math.abs(v), Math.floor(limit * 100 + 1e-9) / 100),
        }
      })
    return { sign, rows, total: rows.reduce((a, x) => a + x.amount, 0) }
  })
  const cents = Math.round(Math.min(...groups.map((g) => g.total)) * 100)
  if (!cents) return result
  for (const { rows, total, sign } of groups) {
    const shares = rows.map(({ id, amount }) => {
      const exact = (cents * amount) / total
      return { id, n: Math.floor(exact), fraction: exact - Math.floor(exact) }
    })
    const left = cents - shares.reduce((a, x) => a + x.n, 0)
    shares
      .sort((a, b) => b.fraction - a.fraction)
      .forEach(({ id, n }, i) => {
        const value = n + Number(i < left)
        if (value) result[id] = (sign * value) / 100
      })
  }
  return result
}

// A persistent influence converges to four monthly impulses. Advancing time
// in smaller steps produces the same result for a constant input.
export function standingEffect(
  previous: number,
  impulse: number,
  months: number,
) {
  return previous + (4 * impulse - previous) * (1 - Math.pow(0.75, months))
}
export { governance } from './governance'
export {
  advanceGroup,
  negotiate,
  readPolitics,
  consequence,
} from './group-politics'
export { externalSources } from './international-relations'
export { ageCosts } from './political-costs'
export {
  agencies,
  partners,
  efficiency,
  electionIncident,
  restoreIntegrity,
  reviewIntegrity,
  auditOffice,
  remedyOffice,
} from './integrity'
export * from './transition'
export * from './mandate'
export { delegatedGroup } from './group-politics'

// Project current institutional dependencies and coalition structure onto
// political responsibility. Shares are scenario parameters, not fitted effects.
export function politicalContext(structure: Structure, rulingSeats: number[], total: number) {
  const model = resolveModel(structure)
  const pillars: Record<string,number> = dependencies[model]
  const seats = rulingSeats.reduce((n,x)=>n+x,0)
  const concentration = seats>0 ? Math.max(...rulingSeats)/seats : 1
  const shortfall = seats>0 && total>0 ? clamp(1-2*seats/total,0,1) : 0
  const cabinet = model==='parliamentary'||model==='constitutional' ? 1 : model==='semi' ? .5 : 0
  const fragmented = 1-concentration
  const legislature = (pillars.legislature ?? 0)/100
  const responsibility = 1-cabinet*(.3*fragmented+.1*shortfall)
  const contrast = ((pillars.citizens ?? 0)/100-legislature)*.25
  return {model,responsibility,leader:1+contrast*(1-.5*cabinet),
    legislative:(1-contrast)*(1+.2*cabinet)}
}
