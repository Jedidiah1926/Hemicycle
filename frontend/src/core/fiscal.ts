import { clamp, sum } from './simulation-math'
type Values = Record<string, number>
interface District {
  pop: number
  age?: number[]
  gdp: number
  unemp: number
  mood: number
  ind: number[]
  income: number
}
interface FiscalState {
  dist: Record<string, District>
  taxes: Values
  spend: Values
  temps?: { type: string }[]
  nat: { gap: number; debt: number; yield: number }
  tribute?: number
  ageFrom?: number | null
  clock?: number
  settings: { cycle?: number }
}
type Tax = { id: string; base: number; L: number; rate0: number }
type Item = { id: string; s0: number }
export const labor = (d: District) => d.pop * (d.age?.[1] ?? 0.66)
export function nationalFromDist(
  S2: Pick<FiscalState, 'dist'>,
  keys: string[],
) {
  let L = 0,
    P = 0,
    gdp = 0,
    un = 0,
    mood = 0,
    old = 0,
    manuf = 0,
    agri = 0,
    income = 0
  for (const k of keys) {
    const d = S2.dist[k]
    if (!d) continue
    const lab = labor(d)
    L += lab
    P += d.pop
    gdp += d.gdp
    un += d.unemp * lab
    mood += d.mood * d.pop
    old += (d.age?.[2] ?? 0.17) * d.pop
    manuf += d.ind[1] * d.gdp
    agri += d.ind[0] * d.gdp
    income += d.income * d.pop
  }
  L = L || 1
  P = P || 1
  return {
    gdp,
    unemp: un / L,
    mood: mood / P,
    old: old / P,
    manuf: manuf / (gdp || 1),
    agri: agri / (gdp || 1),
    income: income / P,
  }
}
// 세율 효과(래퍼 곡선): 세수 = 기반 × 세율 × (1 − (세율/L)²)
export const taxRevenue = (t: Tax, rate: number) =>
  Math.max(0, t.base * rate * (1 - Math.pow(rate / t.L, 2)))
export function effTaxes(S2: Pick<FiscalState, 'taxes' | 'temps'>) {
  const out = { ...S2.taxes }
  ;(S2.temps || []).forEach((tp) => {
    if (tp.type === 'taxcut') {
      out.income = (out.income || 0) - 3
      out.vat = (out.vat || 0) - 2
    }
    if (tp.type === 'taxhike') {
      out.income = (out.income || 0) + 3
      out.vat = (out.vat || 0) + 2
    }
  })
  Object.keys(out).forEach((k) => {
    out[k] = Math.max(0, out[k])
  })
  return out
}
export function effSpend(S2: Pick<FiscalState, 'spend'>, items: Item[]) {
  const out: Values = {}
  items.forEach((d) => {
    out[d.id] = Math.max(0, S2.spend[d.id] ?? d.s0)
  })
  return out
}
export function budgetOf(
  S2: FiscalState,
  nat: { unemp: number },
  keys: string[],
  defs: Tax[],
  items: Item[],
  vp: number | null,
  zoneCost?: number,
  worldCost = 0,
  warCost = 0,
  eraCost = 0,
) {
  const taxes = effTaxes(S2),
    spend = effSpend(S2, items)
  const rev: Values = {},
    tide = 1 + 0.012 * clamp(S2.nat.gap || 0, -10, 10) // 경기가 나쁘면 세금이 덜 걷힌다
  defs.forEach((t) => {
    rev[t.id] = taxRevenue(t, taxes[t.id] ?? t.rate0) * tide
  })
  rev._other = 1.0
  if (worldCost < 0) rev._world = -worldCost
  if (warCost < 0) rev._war = -warCost // 전쟁 배상금 수입
  if (vp != null) {
    const hp = sum(keys.map((k) => S2.dist[k]?.pop || 0)) || 1
    rev._tribute = Math.min(5, ((S2.tribute || 0) / 100) * (vp / hp) * 30)
  }
  const N = nationalFromDist(S2, keys)
  const aging =
    S2.ageFrom == null || !Number(S2.settings.cycle ?? 1)
      ? 0
      : clamp((S2.clock || 0) - S2.ageFrom, 0, 40) * 0.02 // 고령화 — 연금은 해마다 조금씩 무거워진다
  const mand: Values = {
    interest: (S2.nat.debt * S2.nat.yield) / 100,
    pension: N.old * 25 * (1 + aging),
    unemp: nat.unemp * 0.15,
  }
  if (zoneCost) mand.zones = zoneCost // 경제권 정책 · 투자 · 물류
  if (worldCost > 0) mand.world = worldCost // 분담금 · 원조 · 조공
  if (warCost > 0) mand.war = warCost // 전비 · 복구 · 배상
  if (eraCost) mand.era = eraCost // 시대 제도와 국가 사업 (줄이면 음수)
  return {
    rev,
    spend,
    mand,
    totalRev: sum(Object.values(rev)),
    totalSpend: sum(Object.values(spend)) + sum(Object.values(mand)),
  }
}

// Slider increments are 0.05. Both targets remain inside the mixed economy bands.
export function revolutionTarget(kind: string) {
  if (kind === 'communist') return 0.35
  if (kind === 'democratic') return 0.65
  return null
}
