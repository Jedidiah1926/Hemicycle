// 대표성 지표. 지표마다 쓸 수 있는 선거제도가 다르므로 값과 함께 "지금 써도 되는지"를 돌려준다.
import { project, type Row, type Votes } from './districting'

export type System = 'single' | 'multi' | 'mixed' | 'list'
/** ok: 그대로 읽는다 · careful: 읽되 한계를 함께 본다 · no: 이 선거에서는 뜻이 없다 */
export type Fit = 'ok' | 'careful' | 'no'
export type MetricId = 'malapportionment' | 'ratio' | 'deviation' | 'wasted' | 'gallagher' | 'parties' | 'efficiency' | 'median' | 'bias' | 'compactness' | 'outlier'
export type Metric = { id: MetricId; value: number | null; fit: Fit; why: string }

const sum = (v: number[]) => v.reduce((a, b) => a + b, 0)
const share = (v: Votes): Votes => {
  const all = sum(Object.values(v).map((x) => Math.max(0, x))) || 1
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, Math.max(0, x) / all]))
}
/** 유효 정당 수 N = 1 / Σp² (Laakso & Taagepera, 1979, https://doi.org/10.1177/001041407901200101) */
export const effectiveParties = (v: Votes) => 1 / (sum(Object.values(share(v)).map((p) => p * p)) || 1)
/** 최소제곱 지수 (Gallagher, 1991, https://doi.org/10.1016/0261-3794(91)90004-C) */
export function gallagher(votes: Votes, seats: Votes) {
  const v = share(votes), s = share(seats)
  return 100 * Math.sqrt(sum([...new Set([...Object.keys(v), ...Object.keys(s)])].map((k) => ((v[k] ?? 0) - (s[k] ?? 0)) ** 2)) / 2)
}
export function totals(rows: Pick<Row, 'votes'>[]) {
  const out: Votes = {}
  for (const r of rows) for (const k in r.votes) out[k] = (out[k] ?? 0) + r.votes[k]
  return out
}
export function systemOf(rows: Pick<Row, 'seats'>[], listSeats: number): System {
  const live = rows.filter((r) => r.seats > 0)
  if (!live.length) return 'list'
  if (listSeats > 0) return 'mixed'
  return sum(live.filter((r) => r.seats === 1).map((r) => r.seats)) >= 0.95 * sum(live.map((r) => r.seats)) ? 'single' : 'multi'
}
export type FairnessInput = {
  rows: Row[]
  /** 비례대표 의석(전체 의석에서 지역구 의석을 뺀 것) */
  listSeats?: number
  /** 선거 전체(비례 포함)의 득표와 의석. 없으면 지역구만으로 본다 */
  votes?: Votes
  seats?: Votes
  /** 같은 규칙의 중립안들이 낸 정당별 의석 몫 */
  neutral?: Record<string, number>[]
  /** 견줄 정당 묶음 — 보통 획정을 맡은 쪽 */
  bloc?: string[]
}
export function outlier(value: number, sample: number[]) {
  const n = sample.length
  if (n < 5) return null
  const mean = sum(sample) / n, sd = Math.sqrt(sum(sample.map((x) => (x - mean) ** 2)) / (n - 1))
  // 표본이 작아 흩어짐이 0에 가까우면 한 석 안팎의 차이를 크게 부풀리므로 바닥을 둔다
  return { gap: value - mean, z: (value - mean) / Math.max(sd, 0.01), low: Math.min(...sample), high: Math.max(...sample), mean }
}
export function fairness(x: FairnessInput) {
  const rows = x.rows.filter((r) => r.seats > 0), system = systemOf(rows, x.listSeats ?? 0)
  const local = totals(rows), votes = x.votes ?? local, { seats: won, wins } = project(rows), seats = x.seats ?? won
  const ranked = Object.entries(share(local)).sort((a, b) => b[1] - a[1]), top = ranked.slice(0, 2)
  const field = effectiveParties(local), two = sum(top.map((t) => t[1]))
  const single = rows.length > 0 && rows.every((r) => r.seats === 1)
  // 설계 기준: 상위 두 당이 85% 이상이고 유효 정당 수가 2.6 이하여야 양당제로 읽는다
  const gate: [Fit, string] = system === 'list' ? ['no', 'noDistricts'] : !single ? ['no', 'notSingle']
    : two < 0.85 || field > 2.6 ? ['no', 'notTwoParty'] : rows.length < 7 ? ['careful', 'fewDistricts'] : ['ok', 'twoParty']
  const metrics: Metric[] = [], put = (id: MetricId, value: number | null, fit: Fit, why: string) =>
    metrics.push({ id, value: fit === 'no' || value == null || !Number.isFinite(value) ? null : value, fit: value == null ? 'no' : fit, why })

  const people = sum(rows.map((r) => r.pop)), all = sum(rows.map((r) => r.seats))
  const places: [Fit, string] = system === 'list' ? ['no', 'noDistricts'] : rows.length < 2 ? ['no', 'oneDistrict'] : ['ok', system === 'mixed' ? 'districtPart' : 'anyDistrict']
  // MAL = ½ Σ|의석 몫 − 인구 몫| (Samuels & Snyder, 2001, https://doi.org/10.1017/S0007123401000254)
  put('malapportionment', people && all ? 50 * sum(rows.map((r) => Math.abs(r.seats / all - r.pop / people))) : null, ...places)
  const per = rows.map((r) => r.pop / r.seats).filter((v) => v > 0)
  put('ratio', per.length ? Math.max(...per) / Math.min(...per) : null, ...places)
  put('deviation', rows.length ? 100 * Math.max(...rows.map((r) => Math.abs(r.deviation))) : null, ...places)

  let lost = 0, cast = 0
  for (const r of rows) for (const k in r.votes) { cast += r.votes[k]; if (!wins[r.id]?.[k]) lost += r.votes[k] }
  put('wasted', cast ? (100 * lost) / cast : null, system === 'list' ? 'no' : system === 'mixed' ? 'careful' : 'ok', system === 'list' ? 'noDistricts' : system === 'mixed' ? 'listCompensates' : 'anyDistrict')
  const known = sum(Object.values(votes)) > 0 && sum(Object.values(seats)) > 0
  put('gallagher', known ? gallagher(votes, seats) : null, system === 'single' ? 'careful' : 'ok', system === 'single' ? 'majoritarian' : 'anySystem')
  put('parties', known ? effectiveParties(votes) : null, 'ok', 'anySystem')

  const [a, b] = [top[0]?.[0], top[1]?.[0]]
  const duel = a != null && b != null ? rows.map((r) => ({ a: r.votes[a] ?? 0, b: r.votes[b] ?? 0 })).filter((d) => d.a + d.b > 0) : []
  if (gate[0] === 'no' || duel.length < 2) {
    for (const id of ['efficiency', 'median', 'bias'] as const) put(id, null, 'no', gate[0] === 'no' ? gate[1] : 'fewDistricts')
  } else {
    const shares = duel.map((d) => d.a / (d.a + d.b)), mean = sum(shares) / shares.length
    const safe = Math.abs(mean - 0.5) > 0.08
    const fit: [Fit, string] = gate[0] === 'ok' && safe ? ['careful', 'notCompetitive'] : gate
    // 효율성 격차 = (B의 버린 표 − A의 버린 표) / 전체 표. 양수면 A에 유리 (Stephanopoulos & McGhee, 2015)
    let wa = 0, wb = 0, n = 0
    for (const d of duel) {
      const half = (d.a + d.b) / 2
      n += d.a + d.b
      wa += d.a > d.b ? d.a - half : d.a
      wb += d.b >= d.a ? d.b - half : d.b
    }
    put('efficiency', (100 * (wb - wa)) / n, ...fit)
    // 중앙값 − 평균 (McDonald & Best, 2015, https://doi.org/10.1089/elj.2015.0358)
    const order = shares.slice().sort((p, q) => p - q), m = order.length >> 1
    put('median', 100 * ((order.length % 2 ? order[m] : (order[m - 1] + order[m]) / 2) - mean), ...fit)
    // 고르게 흔들어 50:50으로 만들었을 때 A의 의석 몫 − ½ (Katz, King, & Rosenblatt, 2020, https://doi.org/10.1017/S000305541900056X)
    const won = sum(shares.map((s) => { const v = s - mean + 0.5; return Math.abs(v - 0.5) < 1e-9 ? 0.5 : v > 0.5 ? 1 : 0 }))
    put('bias', 100 * (won / shares.length - 0.5), ...fit)
  }
  const shaped = rows.filter((r) => r.area > 0)
  put('compactness', shaped.length ? sum(shaped.map((r) => r.compactness)) / shaped.length : null, system === 'list' ? 'no' : 'careful', system === 'list' ? 'noDistricts' : 'coast')
  const bloc = new Set(x.bloc ?? []), part = (v: Record<string, number>) => sum(Object.entries(v).filter(([k]) => bloc.has(k)).map(([, n]) => n))
  const odd = bloc.size && x.neutral && all ? outlier(part(share(won)), x.neutral.map(part)) : null
  put('outlier', odd ? 100 * odd.gap : null, system === 'list' ? 'no' : 'ok', system === 'list' ? 'noDistricts' : odd ? 'neutralPlans' : 'noSample')
  return { system, metrics, seats: won, wins, favoured: a ?? null, outlier: odd, effective: field, two }
}
export type Fairness = ReturnType<typeof fairness>
/** 획정안이 얼마나 부당하게 보이는가(0~100) — 게임 설계값. 구성 요소를 함께 돌려주어 까닭을 보여 준다 */
export function unfairness(f: Fairness, flaws: { gaps: number; over: number; districts: number }, change = 1) {
  const value = (id: MetricId) => f.metrics.find((m) => m.id === id)?.value ?? 0
  const soft = (v: number, scale: number, cap: number) => cap * Math.tanh(Math.max(0, v) / scale)
  const parts = {
    population: soft(value('malapportionment') - 2, 8, 30) + soft(flaws.over / Math.max(1, flaws.districts), 0.5, 10),
    // 중립안들의 흩어짐을 벗어난 만큼만. 지리 때문에 생기는 쏠림은 중립안에도 나타난다 (Chen & Rodden, 2013, https://doi.org/10.1561/100.00012033)
    partisan: f.outlier ? soft(f.outlier.z - 1, 2.5, 1) * soft(100 * f.outlier.gap, 8, 50) * (0.3 + 0.7 * Math.min(1, change * 4)) : 0,
    shape: soft(flaws.gaps, 2, 10),
  }
  return { score: Math.min(100, parts.population + parts.partisan + parts.shape), parts }
}
