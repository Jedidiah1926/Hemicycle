// 선거관리 — 실제 부정 · 행정 오류 · 대중의 의심을 서로 다른 칸에 둔다.
// 사전투표 · 우편투표 · 개표기를 쓴다는 사실은 의심의 한 갈래일 뿐 부정의 증거로 세지 않는다.
import { clamp } from '../simulation-math'

type Incident = { kind: 'roll' | 'shortage'; loss: number }
export type ElectionRecord = {
  perception?: { score?: number; incident?: Incident | null } | null
  review?: { roll?: string | null; status?: string; listAbuse?: boolean; count?: { mismatch?: boolean } | null } | null
}
export type Finding = {
  /** 확인된 부정 · 조사 중인 부정 의혹 · 없음 */
  fraud: 'confirmed' | 'pending' | 'none'
  error: 'material' | 'minor' | 'none'
  /** 절차에 대한 불안(0~40). 사실 판단에는 넣지 않는다 */
  doubt: number
}
export function classify(r: ElectionRecord): Finding {
  const i = r.perception?.incident, q = r.review
  const fraud = q?.roll === 'confirmed' ? 'confirmed' : i?.kind === 'roll' || q?.roll === 'pending' ? 'pending' : 'none'
  const shortage = i?.kind === 'shortage', mismatch = !!q?.count?.mismatch
  return {
    fraud, error: (shortage && i.loss >= 5) || mismatch ? 'material' : shortage ? 'minor' : 'none',
    doubt: clamp(Number(r.perception?.score) || 0, 0, 40),
  }
}
export type Body = { independence: number; trust: number; expertise: number; staff: number; funds: number; corruption: number; ties: number }
/** 증거를 얼마나 믿을 수 있나 — 보관 · 전문성 · 독립성이 곱해지고 유착이 깎는다 */
export function evidenceQuality(b: Body, custody: number) {
  const m = (v: number) => clamp(v) / 100
  return 100 * clamp((0.35 + 0.65 * m(custody)) * (0.5 + 0.5 * m(b.expertise)) * (0.5 + 0.5 * m(b.independence)) * (1 - 0.5 * m(b.ties)), 0, 1)
}
export const capacity = (b: Body) => clamp(0.3 * b.funds + 0.4 * b.staff + 0.3 * b.expertise)
/**
 * 결과를 믿는 사람의 비율. 실질 독립성이 신뢰를 높이되, 언론이 자유로울수록 드러난 문제가 더 크게 깎는다
 * (방향: Kerr & Lührmann, 2017, https://doi.org/10.1016/j.electstud.2017.08.003 · 크기는 설계값)
 */
export function publicTrust(b: Body, f: Finding, freedom: number) {
  const free = clamp(freedom) / 100
  const base = 0.55 * b.trust + 0.25 * b.independence + 0.2 * capacity(b)
  const doubts = f.doubt * 0.35 * (1 - (clamp(b.trust) * clamp(b.independence)) / 10000)
  const error = f.error === 'material' ? 10 : f.error === 'minor' ? 3 : 0, fraud = f.fraud === 'confirmed' ? 28 : f.fraud === 'pending' ? 10 : 0
  return { value: clamp(base - doubts - (error + fraud) * (0.5 + 0.5 * free)), base: clamp(base), doubts: -doubts, error: -error * (0.5 + 0.5 * free), fraud: -fraud * (0.5 + 0.5 * free) }
}
/** 위원 임명 방식이 실질 독립성을 당기는 목표값 */
export const appointmentTarget = (how: string, courts: number, freedom: number) =>
  how === 'government' ? 25 + 0.25 * clamp(courts) : how === 'legislature' ? 45 + 0.2 * clamp(courts) : how === 'mixed' ? 60 + 0.2 * clamp(courts) + 0.15 * clamp(freedom) : null
export function appointmentDrift(independence: number, how: string, courts: number, freedom: number, months: number) {
  const to = appointmentTarget(how, courts, freedom)
  return to == null ? independence : clamp(to + (independence - to) * Math.exp(-Math.max(0, months) / 24))
}
