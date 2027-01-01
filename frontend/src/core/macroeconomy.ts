import { economicState, laborResponse } from './spillovers'
import { moneyInflation, potentialGrowth, values } from './empirical'
import { policyStep, type PolicyMemory } from './policy-lags'
import { clamp, sum } from './simulation-math'
import { nationalFromDist, effTaxes } from './fiscal'
/** Pushes from outside the domestic economy. `unemployment` shifts the natural rate.
 *  `potential` replaces the modern estimate of yearly potential growth, for eras that bring their own. */
export type OutsideEffect = { level: number; inflation: number; confidence: number; unemployment?: number; potential?: number }
export const mergeFx = (...list: (OutsideEffect | null | undefined)[]): OutsideEffect | null => {
  const on = list.filter((x): x is OutsideEffect => !!x)
  if (on.length < 2) return on[0] ?? null
  return on.reduce((a, b) => ({ level: a.level + b.level, inflation: a.inflation + b.inflation, confidence: a.confidence + b.confidence, unemployment: (a.unemployment ?? 0) + (b.unemployment ?? 0), potential: b.potential ?? a.potential }))
}
type Values = Record<string, number>
type Random = () => number
type Base = Parameters<typeof nationalFromDist>[0]['dist'][string]
interface Economy {
  unit: string
  nat: Values
  dist: Record<string, Base & { uBase?: number; uNorm?: number }>
  settings: { cycle?: number; indep?: boolean }
  rules: Record<string, unknown>
  temps: { type: string; left: number }[]
  taxes: Values
  assets: Values
  _cyc?: string[]
  ageFrom?: number
  clock: number
  sys: number
  policyMemory?: PolicyMemory
  prevG?: number
  prevRev?: number
  prevCur?: number
  wave: number
  cost: number
  gbuf: { y: number; L: number }[]
  ceiling?: number
  autoRepay?: boolean
  pkgUsed: number
}
interface Inputs {
  DT: Values
  distList: () => string[]
  schedEffects: (state: Economy) => Values
  ruleValue: (rule: unknown, k: number) => unknown
  ruleK: (state: Economy) => number
  r2: (v: number) => number
  effSpend: (state: Economy) => Values
  budgetOf: (
    state: Economy,
    nat: Values,
    keys: string[],
  ) => { rev: Values; mand: Values; spend: Values; totalRev: number }
  zoneFx: () => {
    all: number
    by: Values
    nat: number
    infl: number
    mood: Values
    moodAll: number
  } | null
  /** Trade and sanction effects not yet passed on. Absent without a world. */
  worldFx?: (state: Economy, dt: number) => OutsideEffect | null
  /** Regime vector field at this state. Absent for ordinary regimes. */
  regimeFx?: (state: Economy) => {
    level: { growth: number; inflation: number; unemployment: number; confidence: number; mood: number }
    gain: { fiscal: number; monetary: number }
  } | null
  assetEffect: (state: Economy, key: string) => number
  taxDefs: () => {
    id: string
    rate0: number
    side?: {
      growth?: number
      infl?: number
      moodHigh?: number
      moodLow?: number
    }
  }[]
  gauss: (random: Random) => number
  itemDefs: () => {
    id: string
    s0: number
    jobs?: number
    asset?: string
    eff?: number
    welfare?: boolean
    mood?: number
  }[]
  RATE_SENS: number[]
  FX_SENS: number[]
  assetDefs: () => { id: string; decay: number; effects: Values }[]
  growthTrend: (nat: Values) => number
  inflSafeExtra: (value: number) => number
}
export function step(
  S2: Economy,
  r: Random | null,
  opts: { keys?: string[] } | undefined,
  inputs: Inputs,
) {
  const o = opts || {}
  const {
    DT,
    distList,
    schedEffects,
    ruleValue,
    ruleK,
    r2,
    effSpend,
    budgetOf,
    zoneFx,
    worldFx,
    regimeFx,
    assetEffect,
    taxDefs,
    gauss,
    itemDefs,
    RATE_SENS,
    FX_SENS,
    assetDefs,
    growthTrend,
    inflSafeExtra,
  } = inputs
  const dt = DT[S2.unit] || 0.25,
    N = S2.nat
  const keys = o.keys || distList()
  if (S2.ageFrom == null) S2.ageFrom = S2.clock || 0
  // 이벤트 — 시작할 때 한 번 (신뢰도 · 통화가치 · 부채 탕감)
  const ev = schedEffects(S2)
  if (ev.conf) N.conf = clamp(N.conf + ev.conf, 0, 100)
  if (ev.cur) N.cur = clamp(N.cur * (1 + ev.cur / 100), 2, 400)
  if (ev.debtCut)
    N.debt = Math.max(0, N.debt * (1 - Math.min(100, ev.debtCut) / 100))
  const world = worldFx?.(S2, dt) ?? null
  const regime = regimeFx?.(S2) ?? null
  const evG = ev.g * dt + ev.lvl + (world ? world.level : 0)
  // 0. 진행 중인 패키지 정책
  let print = N.print,
    rateAdj = 0,
    premAdj = 0,
    qeDemand = 0
  ;(S2.temps || []).forEach((tp) => {
    if (tp.type === 'qe') {
      print += 3
      rateAdj -= 0.5
      premAdj -= 1
      qeDemand += 0.3
    }
    if (tp.type === 'qt') {
      print -= 2
      rateAdj += 0.5
    }
  })
  const sys = S2.sys ?? 0.65
  // 중앙은행 독립 — 테일러 준칙
  if (
    S2.settings.indep &&
    !(
      S2.rules['nat.rate'] &&
      ruleValue(S2.rules['nat.rate'], ruleK(S2) + 1) != null
    )
  )
    N.rate = r2(clamp(2 + N.infl + 0.5 * (N.infl - 2) + 0.5 * N.gap, 0, 40))
  const rate = N.rate + rateAdj
  const NN = nationalFromDist(S2, keys)
  const spend = effSpend(S2),
    G = sum(Object.values(spend))
  const b0 = budgetOf(S2, N, keys)
  const zf = zoneFx(),
    zoneG = (k: string) => (zf ? (zf.all + (zf.by[k] || 0)) * dt : 0),
    zNat = zf ? zf.nat * dt : 0
  // 1. 잠재성장
  const pot =
    (world?.potential ?? potentialGrowth(100 * NN.old)) + (regime?.level.growth ?? 0) + assetEffect(S2, 'growth') + 0.8 * (sys - 0.5) - (N.conf < 25 ? 1 : 0)
  // 2. 수요 충격 (그 턴 GDP 수준 변화 %)
  const realRate = rate - N.inflE
  // Remove the output-gap component and exclude tribute and non-tax revenue.
  const taxBase = sum(taxDefs().map(t => b0.rev[t.id] ?? 0)) /
    (1 + .012 * clamp(N.gap || 0, -10, 10))
  const { state, fiscal, monetary } = policyStep(
    S2.policyMemory, dt, G - (S2.prevG ?? G), taxBase, N.conf,
    (clamp(-.5 * (realRate - 2), -6, 6) + qeDemand) * (regime?.gain.monetary ?? 1),
    regime?.gain.fiscal,
  )
  S2.policyMemory = state
  // 하이퍼인플레이션은 경제를 무너뜨린다 (거래 · 저축 · 투자 마비)
  const hyperDrag = -Math.min(15, 0.04 * Math.max(0, N.infl - 30)) * dt
  const m = print * 4 // 연간 통화 증가율
  const money = clamp(0.08 * (m - (pot + 2)), -3, 6) * dt
  const fx = -0.06 * (N.cur - (S2.prevCur ?? N.cur)) * NN.manuf * 2
  const taxes = effTaxes(S2)
  const taxSide =
    sum(
      taxDefs().map(
        (t) =>
          ((taxes[t.id] ?? t.rate0) - t.rate0) * ((t.side || {}).growth || 0),
      ),
    ) * dt
  const noise = r ? gauss(r) * (0.5 + 0.8 * sys) * Math.sqrt(dt) : 0
  // 경기 순환 — 몇 분기씩 이어지는 호황 · 불황과 원자재값. 시장 경제일수록 크고, 가끔 세계 경기 침체가 온다. 흔들림 없는 예측(r 없음)에서는 잦아들기만 한다
  const lvl = clamp(Number(S2.settings.cycle ?? 1) || 0, 0, 2)
  S2.wave = (Number(S2.wave) || 0) * Math.exp(-0.9 * dt)
  S2.cost = (Number(S2.cost) || 0) * Math.exp(-1.1 * dt)
  if (r && lvl) {
    S2.wave += gauss(r) * values.cycle * (0.5 + 0.7 * sys) * lvl * Math.sqrt(dt)
    S2.cost += gauss(r) * 0.9 * lvl * Math.sqrt(dt)
    if (r() < 0.05 * lvl * dt) {
      S2.wave -= 3 + 3 * r()
      if (r() < 0.4) S2.cost += 1 + 2 * r()
    }
  }
  S2.wave = clamp(S2.wave, -9, 6)
  S2.cost = clamp(S2.cost, -3, 6)
  const wave = S2.wave * dt
  // 지역구마다
  const jobsBy: Values = {}
  itemDefs().forEach((d) => {
    jobsBy[d.id] = ((spend[d.id] ?? d.s0) - d.s0) * (d.jobs || 0)
  })
  const jobs = sum(Object.values(jobsBy))
  const agriJobs = jobsBy.agri || 0
  const un = 3 + 4 * sys + assetEffect(S2, 'unemp') + (regime?.level.unemployment ?? 0) + (world?.unemployment ?? 0)
  const previousState = economicState(N)
  const response = laborResponse(N, NN)
  // Chain real agricultural output on the same districts across each step.
  const agriculture = () => sum(keys.map(k => S2.dist[k].gdp * S2.dist[k].ind[0]))
  const previousAgriculture = agriculture()
  const before = sum(keys.map((k) => S2.dist[k].gdp))
  const dlnBy: Values = {},
    uPart = { cyc: 0, pull: 0, w: 0 }
  keys.forEach((k) => {
    const d = S2.dist[k]
    const rs =
      (d.ind[0] * RATE_SENS[0] +
        d.ind[1] * RATE_SENS[1] +
        d.ind[2] * RATE_SENS[2]) /
      0.65
    const fs =
      (d.ind[0] * FX_SENS[0] + d.ind[1] * FX_SENS[1] + d.ind[2] * FX_SENS[2]) /
      0.7
    const fis = 1 + 0.1 * (3 - d.income)
    const local = r ? gauss(r) * 0.15 * Math.sqrt(dt) : 0
    const dln =
      pot * dt +
      fiscal * fis +
      monetary * rs +
      money +
      fx * fs +
      taxSide +
      noise +
      wave +
      local +
      hyperDrag +
      evG +
      zoneG(k)
    dlnBy[k] = dln
    d.gdp *= Math.exp(dln / 100)
    // 실업 — 오쿤의 법칙 + 자연실업률로 수렴 (농업보조는 농업 지역 일자리에 더 크게)
    const unK =
      un +
      jobs -
      agriJobs +
      agriJobs * d.ind[0] * 8 +
      (d.uBase || 0) * 0.8 +
      ev.u
    const uc = response * (dln - pot * dt - 0.8 * zoneG(k)),
      // Policy and institutions move the norm, and unemployment with it, at the old design speed.
      // What a boom or slump left behind fades at the much slower speed seen in the data.
      norm = Number.isFinite(d.uNorm) ? d.uNorm! : unK,
      shift = (unK - norm) * (1 - Math.exp(-0.8 * dt)),
      up = shift + (norm + shift - d.unemp) * (1 - Math.exp(-values.jobsReturn * dt)),
      uw = d.pop || 1
    d.uNorm = norm + shift
    uPart.cyc += uc * uw
    uPart.pull += up * uw
    uPart.w += uw
    d.unemp = clamp(d.unemp + uc + up, 0.5, 60)
  })
  if (previousAgriculture > 0) {
    N.foodIndex = (N.foodIndex ?? 100) * (agriculture() / previousAgriculture)
  } else delete N.foodIndex
  const after = sum(keys.map((k) => S2.dist[k].gdp))
  const dlnNat = Math.log(after / before) * 100
  // 성장률은 전년 대비 (통계처럼) — 한 기간 변화를 연율로 늘리면 1개월 · 1분기 흔들림이 12배 · 4배로 커져 미친 듯이 오르내린다.
  // 누적 로그 지수(같은 지역구끼리 잰 변화만 — 통일로 늘어난 지역구는 성장이 아님)를 1년 전과 비교
  N.growthQ = dlnNat / dt
  const c0 = S2.clock || 0,
    buf =
      S2.gbuf && S2.gbuf.length
        ? S2.gbuf
        : (S2.gbuf = [
            { y: c0 - 1, L: -(N.growth || 0) },
            { y: c0, L: 0 },
          ])
  S2.clock = c0 + dt
  const Lnow = buf[buf.length - 1].L + dlnNat
  buf.push({ y: S2.clock, L: Lnow })
  const yAgo = S2.clock - 1
  while (buf.length > 2 && buf[1].y <= yAgo + 1e-9) buf.shift()
  const [p0, p1] = buf,
    Lthen =
      p0.y >= yAgo - 1e-9 || p1.y === p0.y
        ? p0.L
        : p0.L + ((p1.L - p0.L) * (yAgo - p0.y)) / (p1.y - p0.y)
  N.growth =
    p0.y > yAgo + 1e-9 ? (Lnow - p0.L) / (S2.clock - p0.y) : Lnow - Lthen
  N.gap = clamp(
    N.gap * Math.exp(-1.2 * dt) + (dlnNat - pot * dt - 0.8 * zNat),
    -15,
    15,
  )
  // 성장 흐름 — 최근 약 3년 성장률의 지수 평균 (인플레이션 안전 범위 · 변동성의 기준)
  N.gTrend = Number.isFinite(N.gTrend)
    ? N.gTrend + (N.growth - N.gTrend) * (1 - Math.exp(-dt / 3))
    : N.growth
  const N2 = nationalFromDist(S2, keys)
  N.unemp = N2.unemp
  N.gdp = after
  // 3. 인플레이션 — 기대(신뢰도가 높으면 목표 2%에 고정) + 과열 + 과잉 통화 + 수입물가
  const w = clamp(N.conf / 100 + (S2.settings.indep ? 0.15 : 0), 0, 1)
  // 신뢰가 무너지면 지난 인플레이션를 따라가되, 통화 증가가 멈추면 기대도 꺾인다 (하이퍼인플레이션가 끝날 수 있게)
  const inflE = w * 2 + (1 - w) * (0.6 * N.infl + 0.4 * Math.max(-2, m - pot))
  const dCur = N.cur - (S2.prevCur ?? N.cur)
  // 수요 견인(총수요) — 산출 갭(경기 과열)이 클수록 더 가파르게: 과열 쪽은 볼록 (총수요가 공급 능력을 넘으면 물가가 급히 오름)
  const pGap = 0.35 * N.gap + 0.06 * Math.max(0, N.gap) ** 2,
    pMoney = moneyInflation(m - pot),
    pImport = clamp(((-0.3 * dCur) / dt) * 0.25, -10, 30)
  const pTax =
    sum(
      taxDefs().map(
        (t) =>
          ((taxes[t.id] ?? t.rate0) - t.rate0) * ((t.side || {}).infl || 0),
      ),
    ) + assetEffect(S2, 'infl')
  let target =
    inflE + pGap + pMoney + pImport + pTax + S2.cost + ev.i + (zf ? zf.infl : 0) + (world ? world.inflation : 0) + (regime?.level.inflation ?? 0) // 경제권 성장은 대부분 공급 쪽이라 과열로 세지 않는다
  if (m > 40) target *= 1 + (m - 40) / 40
  const k = 1 - Math.exp(-2.5 * dt)
  const inflPrev = N.infl
  N.infl = clamp(N.infl + (target - N.infl) * k, -15, 5000)
  // 인플레이션 변동 — 고성장 · 과열일수록 물가가 크게 출렁인다 (저성장 안정기에는 거의 없음). 흔들림 없는 예측(r 없음)에는 안 들어감
  if (r)
    N.infl = clamp(
      N.infl +
        gauss(r) *
          (0.3 +
            0.35 * Math.max(0, growthTrend(N) - 3) +
            0.15 * Math.max(0, N.gap)) *
          Math.sqrt(dt),
      -15,
      5000,
    )
  N.inflE = inflE
  // 4. 통화가치
  S2.prevCur = N.cur
  const dcur =
    (0.5 * (rate - N.infl - 1) -
      0.35 * (N.infl - 2.5) +
      0.05 * (N.conf - 60) -
      0.25 * Math.max(0, m - 8)) *
    dt
  N.cur = clamp(N.cur * (1 + dcur / 100), 2, 400)
  // 5. 재정
  const b = budgetOf(S2, N, keys)
  let disc = sum(Object.values(b.spend)),
    mand = sum(Object.values(b.mand)),
    rev = b.totalRev
  let balance = rev - disc - mand,
    shutdown = false
  if (S2.ceiling != null && N.debt >= S2.ceiling && balance < 0) {
    disc = Math.max(0, disc + balance)
    balance = rev - disc - mand
    if (balance < 0) balance = 0
    shutdown = true
  }
  const nominal = (N.growth + N.infl) / 100
  if (balance > 0) {
    if (S2.autoRepay) N.debt = Math.max(0, N.debt - balance * dt)
    else N.reserves += balance * dt
  } else N.debt += -balance * dt
  N.debt = Math.max(0, N.debt / (1 + nominal * dt))
  N.reserves = Math.max(0, N.reserves / (1 + nominal * dt))
  N.balance = balance
  N.rev = rev
  N.spend = disc + mand
  S2.prevG = G
  S2.prevRev = rev
  // 6. 자산 — 축적 · 감가상각 · 수확체감 (+ 자산끼리 효과)
  const ad = assetDefs(),
    cyc = new Set(S2._cyc || [])
  ad.forEach((a) => {
    const items = itemDefs().filter((d) => d.asset === a.id)
    let gain = 0
    items.forEach((d) => {
      const c =
        (50 * a.decay) /
        Math.pow(Math.max(d.s0, 0.1), d.eff || 0.6) /
        Math.max(1, items.length)
      gain += c * Math.pow(Math.max(0, spend[d.id] ?? d.s0), d.eff || 0.6)
    })
    const cross = sum(
      ad
        .filter(
          (x) =>
            x.id !== a.id &&
            (x.effects || {})[a.id] &&
            !(cyc.has(x.id) && cyc.has(a.id)),
        )
        .map((x) => ((S2.assets[x.id] ?? 50) - 50) * x.effects[a.id]),
    )
    const A = S2.assets[a.id] ?? 50
    S2.assets[a.id] = clamp(
      A * (1 - a.decay * dt) +
        (items.length ? gain : a.decay * 50) * dt +
        cross * dt,
      0,
      200,
    )
  })
  // 7. 신뢰도 · 국채금리
  const safeX = inflSafeExtra(growthTrend(N)) // 인플레이션 안전 범위의 성장 흐름 가산
  const Cstar =
    77 -
    0.25 * Math.max(0, N.debt - 60) -
    1.2 * Math.max(0, N.infl - 4 - safeX) -
    1.5 * Math.max(0, -balance - 3) +
    0.12 * (N.mood - 50) -
    0.6 * Math.max(0, m - 10) +
    (S2.settings.indep ? 5 : 0) +
    assetEffect(S2, 'conf') -
    (shutdown ? 10 : 0) +
    ev.cs + (world ? world.confidence : 0) + (regime?.level.confidence ?? 0)
  N.conf = clamp(N.conf + (Cstar - N.conf) * (1 - Math.exp(-1.4 * dt)), 0, 100)
  N.yield = Math.max(
    0,
    rate +
      Math.max(0, (65 - N.conf) / 6) +
      // Bounded: a premium that grows with debt without limit sends debt to infinity within a century.
      clamp((N.debt - 90) / 20, 0, 15) +
      premAdj,
  )
  // 8. 지역구 민심 · 소득등급
  const welfareGap = sum(
    itemDefs()
      .filter((d) => d.welfare)
      .map((d) => (spend[d.id] ?? d.s0) - d.s0),
  )
  const moodItems = sum(
    itemDefs()
      .filter((d) => !d.welfare)
      .map((d) => ((spend[d.id] ?? d.s0) - d.s0) * (d.mood || 0)),
  )
  const moodWelfare = sum(
    itemDefs()
      .filter((d) => d.welfare)
      .map((d) => ((spend[d.id] ?? d.s0) - d.s0) * (d.mood || 0)),
  )
  const assetMood = assetEffect(S2, 'mood')
  const taxList = taxDefs() // 지역구마다 새로 만들지 않게 (지역구가 수백 개)
  keys.forEach((kk) => {
    const d = S2.dist[kk]
    const gA = dlnBy[kk] / dt
    const incW = 1 + 0.25 * (3 - d.income)
    let tax = 0
    taxList.forEach((t) => {
      const dlt = (taxes[t.id] ?? t.rate0) - t.rate0,
        s = t.side || {}
      if (s.moodHigh)
        tax += dlt * s.moodHigh * Math.max(0, (d.income - 2.5) / 2)
      if (s.moodLow) tax += dlt * s.moodLow * Math.max(0, (3.5 - d.income) / 2)
    })
    const Mstar =
      55 -
      1.5 * (d.unemp - 5) -
      0.8 * Math.max(0, N.infl - 3 - safeX) -
      0.1 * Math.max(0, N.infl - 15 - 2 * safeX) +
      0.8 * clamp(gA, -10, 10) +
      moodItems +
      moodWelfare * incW +
      assetMood +
      (regime?.level.mood ?? 0) +
      tax +
      (zf ? zf.moodAll + (zf.mood[kk] || 0) : 0) -
      (shutdown ? 5 : 0)
    d.mood = clamp(
      d.mood + (clamp(Mstar, 0, 100) - d.mood) * (1 - Math.exp(-1.6 * dt)),
      0,
      100,
    )
    d.income = clamp(
      d.income +
        (0.03 * (gA - 1.5) -
          0.02 * Math.max(0, d.unemp - 7) +
          (welfareGap > 0 ? 0.01 * welfareGap : 0)) *
          dt,
      1,
      5,
    )
  })
  // Keep lagged reference levels in the save. Only completed turns contribute.
  const update = 1-Math.exp(-dt/3)
  N.trendGrowth = previousState[0]+update*(N.growth-previousState[0])
  N.trendPrices = previousState[1]+update*(N.infl-previousState[1])
  N.trendJobs = previousState[2]+update*(N.unemp-previousState[2])
  N.mood = nationalFromDist(S2, keys).mood
  // 민심이 어디로 가고 있는지 — 전국 값으로 어림한 요인 (왜 창)
  const moodPart = {
    unemp: -1.5 * (N.unemp - 5),
    infl:
      -0.8 * Math.max(0, N.infl - 3 - safeX) -
      0.1 * Math.max(0, N.infl - 15 - 2 * safeX),
    growth: 0.8 * clamp(dlnNat / dt, -10, 10),
    spend: moodItems + moodWelfare + assetMood,
    tax: sum(
      taxList.map((t) => {
        const s = t.side || {}
        return (
          ((taxes[t.id] ?? t.rate0) - t.rate0) *
          ((s.moodHigh || 0) * 0.35 + (s.moodLow || 0) * 0.3)
        )
      }),
    ),
    other: (zf ? zf.moodAll : 0) + (regime?.level.mood ?? 0) - (shutdown ? 5 : 0),
  }
  // 9. 패키지 정책 남은 턴
  S2.temps = (S2.temps || [])
    .map((tp) => ({ ...tp, left: tp.left - 1 }))
    .filter((tp) => tp.left > 0)
  S2.pkgUsed = 0
  return {
    dec: {
      g: {
        pot: pot + hyperDrag / dt + zNat / dt,
        fiscal: fiscal / dt,
        monetary: monetary / dt,
        money: money / dt,
        fx: fx / dt,
        tax: taxSide / dt,
        noise: noise / dt,
        cycle: S2.wave,
        event: evG / dt,
      },
      p: {
        exp: inflE,
        gap: pGap,
        money: pMoney,
        imp: pImport,
        cost: S2.cost,
        other: pTax + ev.i + (zf ? zf.infl : 0) + (regime?.level.inflation ?? 0),
        adj: N.infl - target,
        prev: inflPrev,
      },
      u: { cyc: uPart.cyc / (uPart.w || 1), pull: uPart.pull / (uPart.w || 1) },
      m: moodPart,
    },
    bud: { rev: b.rev, spend: b.spend, mand: b.mand, disc, shutdown },
    realRate,
    m,
    dlnBy,
  }
}
