import { clamp } from './simulation-math'

// Monthly ceilings at normal strength, in points of each destination metric.
// The two indirect approval channels together contribute at most 1.35 pp/quarter.
const ceilings: Record<string, number> = {
  pain: 3,
  jobs: 0.9,
  purse: 0.45,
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

// WDI 1999–2018 medians in GDP growth, CPI and unemployment order.
// tools/calibrate.py evaluates the strength before the shared monthly cap.
const nations = new Map<string,string>()
const benchmarks = new Map<string, number[]>()
for (const [names, values] of [
  [['대한민국', '대한민국 제6공화국', 'South Korea', 'Republic of Korea', 'KOR'], [3.5606, 2.3969, 3.3555]],
  [['미합중국', '미국', 'United States', 'United States of America', 'USA'], [2.4907, 2.2291, 5.4045]],
  [['그레이트브리튼 북아일랜드 연합왕국', '영국', 'United Kingdom', 'GBR'], [2.2335, 2.0254, 5.512]],
  [['독일연방공화국', '독일', 'Germany', 'Federal Republic of Germany', 'DEU'], [1.7072, 1.5071, 7.6405]],
  [['일본국', '일본', 'Japan', '日本国', 'JPN'], [1.4632, -0.0857, 4.402]],
] as [string[], number[]][]) {
  for (const name of names) {
    benchmarks.set(name.toLowerCase(), values)
    nations.set(name.toLowerCase(), names[names.length-1])
  }
}

export function economicVote(
  growth: number,
  inflation: number,
  unemployment: number,
  nation = '',
) {
  // Below-trend growth costs more than an equal expansion rewards.
  const local = benchmarks.get(nation.trim().toLowerCase())
  const [trend, prices, jobs] = local ?? [2, 2, 6]
  const gap = growth - trend
  return (local ? 2 : 1) * (
    gap * (gap < 0 ? 0.1 : 0.06) -
    Math.max(0, inflation - prices - 2) * 0.045 -
    Math.max(0, unemployment - jobs) * 0.075
  )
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

// Integrated Values Surveys via OWID. Wave end year, government and parliament (%).
const confidence: Record<string, [number,number,number][]> = {"DEU": [[2022, 37.68, 39.07], [2014, 44.32, 43.55], [2010, 25.0, 28.16], [1998, 20.04, 22.16]], "JPN": [[2022, 39.84, 31.12], [2014, 24.31, 19.77], [2010, 29.11, 21.44], [2004, 25.4, 19.75], [1998, 29.98, 24.19]], "KOR": [[2022, 51.33, 20.72], [2014, 49.55, 25.46], [2010, 45.55, 26.13], [2004, 28.92, 10.25], [1998, 43.8, 30.98]], "GBR": [[2022, 26.26, 26.63], [2010, 24.16, 27.31]], "USA": [[2022, 33.33, 14.87], [2014, 32.6, 20.19], [2010, 37.61, 19.88], [2004, 37.26, 37.13], [1998, 29.73, 28.73]]}

export function politicalContext(nation:string, year:number, system:string, rulingSeats:number[], total:number) {
  const code = nations.get(nation.trim().toLowerCase())
  const wave = code && confidence[code]?.find(([end]) => end<=year)
  const [survey,government,parliament] = wave || [0,0,0]
  // Split responsibility in coalition and minority cabinets. Only attenuate the lead party's channel.
  const cabinet = system==='parliamentary' ? 1 : system==='semi' ? .5 : 0
  const seats = rulingSeats.reduce((n,x)=>n+x,0)
  const concentration = seats>0 ? Math.max(...rulingSeats)/seats : 1
  const minority = seats>0 && total>0 && seats<=total/2
  const responsibility = 1-cabinet*(.3*(1-concentration)+(minority?.1:0))
  const contrast = survey ? clamp((government-parliament)/200,-.15,.15) : 0
  return {survey,government,parliament,responsibility,
    leader:1+contrast*(1-.5*cabinet),
    legislative:(1-contrast)*(1+.2*cabinet)}
}

// Annual reduced-form sensitivities, not structural causal effects.
const okun: Record<string, number> = { DEU: -.211, GBR: -.288, JPN: -.122, KOR: -.226, USA: -.582 }
export function unemploymentResponse(nation = '') {
  return okun[nations.get(nation.trim().toLowerCase()) ?? ''] ?? -.4
}
