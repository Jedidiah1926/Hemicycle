// 획정 절차와 그 정치적 여파. 나라의 이름이 아니라 제도와 상태로 결정한다.
// 계수는 게임 설계값이며, 방향은 references.ts에 적은 연구를 따른다.
import { clamp } from '../simulation-math'

export const authorities = ['commission', 'legislature', 'government'] as const
export type Authority = (typeof authorities)[number]
export type Conditions = {
  /** 선거관리기관의 실질 독립성 */
  commission: number
  courts: number
  freedom: number
  /** 집권 세력의 하원 의석 비율(0~1) */
  majority: number
  /** 경쟁 선거가 막힌 체제(일당 · 군정 · 계엄 등) */
  closed: boolean
}
export const logistic = (x: number) => 1 / (1 + Math.exp(-clamp(x, -40, 40)))
export const defaultAuthority = (c: Conditions): Authority =>
  c.closed || c.commission < 35 ? 'government' : c.commission >= 65 && c.courts >= 45 ? 'commission' : 'legislature'
/** 획정을 맡은 쪽이 제 이익을 얼마나 앞세우는가(0~1). 독립위원회도 장악되면 오른다 */
export function partisanship(a: Authority, c: Conditions) {
  const capture = 1 - clamp(c.commission) / 100, free = clamp(c.freedom) / 100, law = clamp(c.courts) / 100
  const base = a === 'commission' ? capture ** 2 : a === 'legislature' ? 0.35 + 0.4 * capture : 0.5 + 0.5 * capture
  // 법원과 언론이 함께 강할 때 가장 크게 줄어든다(상호작용항)
  return clamp(base * (1 - 0.45 * law * free - 0.15 * law), 0, 1)
}

export type Stage = 'hearing' | 'vote' | 'window' | 'suit' | 'adopted' | 'struck' | 'rejected' | 'withdrawn'
export type Proceeding = {
  stage: Stage
  days: number
  authority: Authority
  /** 부당하게 보이는 정도(0~100) */
  unfair: number
  /** 법을 어긴 정도(0~100) */
  merit: number
  objections: number
  ruling?: number
}
export const spans = { hearing: 30, window: 30, suit: 60 }
export function open(authority: Authority, unfair: number, merit: number): Proceeding {
  return { stage: 'hearing', days: spans.hearing, authority, unfair: clamp(unfair), merit: clamp(merit), objections: 0 }
}
/** 위헌 · 위법으로 볼 근거(0~100) */
export function legalMerit(x: { over: number; worst: number; gaps: number; regions: number; districts: number; partisan: number; tolerance: number; skipped: boolean }) {
  const beyond = Math.max(0, x.worst - x.tolerance) / Math.max(5, x.tolerance)
  return clamp(45 * Math.tanh(beyond / 1.5) + 15 * Math.tanh((2 * x.over) / Math.max(1, x.districts)) +
    20 * Math.tanh(x.gaps / 2) + 8 * Math.tanh(x.regions / 3) + 0.5 * x.partisan + (x.skipped ? 10 : 0))
}
/** 판사가 배정되지 않은 나라에서 쓰는 위헌 확률. 독립성이 낮을수록 근거와 상관없이 정부 편에 선다 */
export const strikeChance = (merit: number, courts: number) => {
  const k = clamp(courts) / 100
  return clamp(k * logistic((merit - 50) / 9) + (1 - k) * 0.03, 0, 1)
}
export type Move = 'heard' | 'adopted' | 'vote' | 'sued' | 'final' | 'ruling'
/** 날을 보내고 일어난 일을 돌려준다. 표결과 판결의 결과는 부르는 쪽이 정한다 */
export function advance(p: Proceeding, days: number, c: Conditions, opts: { ratify: boolean }, random: () => number): Move[] {
  const out: Move[] = []
  let left = Math.max(0, Math.floor(days))
  while (left > 0 && (p.stage === 'hearing' || p.stage === 'window' || p.stage === 'suit')) {
    const use = Math.min(left, p.days)
    left -= use
    p.days -= use
    if (p.days > 0) break
    if (p.stage === 'hearing') {
      p.objections = Math.round(clamp(p.unfair * (0.3 + 0.7 * clamp(c.freedom) / 100) + 10 * (random() - 0.5)))
      out.push('heard')
      if (p.authority === 'legislature' || (p.authority === 'commission' && opts.ratify)) {
        p.stage = 'vote'
        out.push('vote')
        break
      }
      adopt(p)
      out.push('adopted')
    } else if (p.stage === 'window') {
      const sue = logistic((Math.max(p.objections, p.merit) - 35) / 8) * (c.closed ? 0.3 : 1)
      if (random() < sue) { file(p); out.push('sued') } else { p.stage = 'adopted'; out.push('final') }
    } else {
      out.push('ruling')
      break
    }
  }
  return out
}
export function adopt(p: Proceeding) { p.stage = 'window'; p.days = spans.window }
export function file(p: Proceeding) { p.stage = 'suit'; p.days = spans.suit }

/** 여론의 상태 벡터 [불만, 개혁 요구] (0~100) */
export type Climate = { grievance: number; reform: number }
export const restoreClimate = (x?: Partial<Climate>): Climate => {
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? clamp(v) : 0)
  return { grievance: n(x?.grievance), reform: n(x?.reform) }
}
/**
 * 달마다 x' = x + F(x, u). 불만은 왜곡이 계속되면 쌓이고 포화하며, 개혁 요구는 불만이 문턱을 넘고
 * 말할 자유가 있을 때만 자란다. 자유가 없으면 불만이 드러나지 않은 채 더 천천히 식는다.
 * @param u 지금 쓰이는 선거구의 왜곡(0~100)
 */
export function climateMonth(x: Climate, u: number, c: Conditions, months: number): Climate {
  let { grievance: g, reform: r } = restoreClimate(x)
  const free = clamp(c.freedom) / 100
  for (let m = 0; m < Math.min(1200, months); m++) {
    const input = 6 * Math.tanh(Math.max(0, u - 15) / 30)
    const g1 = g + input * (1 - g / 100) - (0.05 + 0.04 * free) * g
    const r1 = r + 5 * free * logistic((g - 40) / 6) * (1 - r / 100) - 0.05 * r
    g = clamp(g1)
    r = clamp(r1)
  }
  return { grievance: g, reform: r }
}
/** 확정한 순간의 충격. 언론 자유가 낮으면 국내에 덜 알려지지만 선관위 신뢰는 그대로 깎인다 */
export function shock(unfair: number, c: Conditions) {
  const u = Math.max(0, clamp(unfair) - 12) / 88, seen = 0.25 + 0.75 * clamp(c.freedom) / 100
  return { approval: -6 * u * seen, trust: -14 * u, independence: -5 * u, tension: 14 * u * seen, courts: 0, abroad: -4 * u, reported: seen * logistic((unfair - 30) / 8) }
}
/** 다시 획정할 까닭 — 정기 인구조사이거나 편차가 허용 폭을 크게 넘었을 때 */
export function due(x: { years: number; interval: number; worst: number; before: number; tolerance: number }) {
  if (x.interval > 0 && x.years >= x.interval && x.worst > x.tolerance) return 'census'
  if (x.years >= 1 && x.worst > Math.max(2 * x.tolerance, x.before * 1.25) && x.worst - x.before > 5) return 'drift'
  return null
}
