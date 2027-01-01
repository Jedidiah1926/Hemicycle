// 선거법 위반 — 의혹 · 수사 · 기소 · 재판 · 확정을 따로 둔다. 불이익은 확정판결에서만 생긴다.
import { clamp } from '../simulation-math'
import { logistic } from './process'

export const kinds = ['bribery', 'finance', 'falsehood', 'spending', 'officials', 'tamper'] as const
export type Kind = (typeof kinds)[number]
/** 행위의 무게 범위(1~10) — 설계값 */
const weight: Record<Kind, [number, number]> = {
  bribery: [4, 9], finance: [3, 8], falsehood: [2, 6], spending: [1, 5], officials: [4, 9], tamper: [8, 10],
}
export type Law = {
  /** 이 일수 이상의 벌금이 확정되면 당선을 잃는다(평균 소득 며칠치인지로 잰 벌금) */
  fine: number
  /** 재판을 몇 번 받을 수 있나 */
  courts: number
  /** 벌금형 뒤 피선거권이 막히는 햇수 */
  ban: number
  /** 징역형 뒤 피선거권이 막히는 햇수 */
  jailBan: number
  /** 공직 취임이 막히는 햇수 */
  office: number
  /** 공소시효(일) */
  limit: number
  /** 조직적 위반이면 정당에도 책임을 묻는다 */
  party: boolean
  pardon: boolean
  /** 선거와 무관한 중한 유죄에도 피선거권을 막는다 */
  general: boolean
  /** 재보궐선거까지의 날수. 0이면 자동으로 치르지 않는다 */
  byElection: number
  /** 증거 보관과 참관 수준(0~100) */
  custody: number
  /** 선거관리위원 임명: 지금 그대로 · 정부 · 의회 · 여러 기관이 나누어 */
  appoint: '' | 'government' | 'legislature' | 'mixed'
  whistle: boolean
}
export const baseLaw = (): Law => ({
  fine: 30, courts: 3, ban: 5, jailBan: 10, office: 5, limit: 180, party: true, pardon: true, general: true,
  byElection: 60, custody: 60, appoint: '', whistle: true,
})
const within = (v: unknown, d: number, a: number, b: number) => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, a, b) : d)
export function restoreLaw(raw?: Partial<Law>): Law {
  const d = baseLaw(), x = raw ?? {}, flag = (v: unknown, f: boolean) => (typeof v === 'boolean' ? v : f)
  return {
    fine: within(x.fine, d.fine, 1, 365), courts: Math.round(within(x.courts, d.courts, 1, 3)), ban: within(x.ban, d.ban, 0, 50),
    jailBan: within(x.jailBan, d.jailBan, 0, 50), office: within(x.office, d.office, 0, 50), limit: within(x.limit, d.limit, 30, 3650),
    party: flag(x.party, d.party), pardon: flag(x.pardon, d.pardon), general: flag(x.general, d.general),
    byElection: within(x.byElection, d.byElection, 0, 730), custody: within(x.custody, d.custody, 0, 100),
    appoint: ['government', 'legislature', 'mixed'].includes(String(x.appoint)) ? (x.appoint as Law['appoint']) : '',
    whistle: flag(x.whistle, d.whistle),
  }
}
export const stages = ['hidden', 'suspicion', 'investigation', 'charge', 'trial', 'appeal', 'final', 'closed'] as const
export type CaseStage = (typeof stages)[number]
export type Outcome = '' | 'convicted' | 'acquitted' | 'dropped' | 'expired' | 'unfounded'
export type Verdict = { court: number; guilty: boolean; fine: number; jail: number }
export type CaseFile = {
  id: string
  kind: Kind
  stage: CaseStage
  /** 이 단계에 남은 날 */
  days: number
  age: number
  severity: number
  /** 실제로 있었던 일인가. 화면에는 확정 전에 보이지 않는다 */
  truth: boolean
  /** 모인 증거(0~100) */
  proof: number
  court: number
  outcome: Outcome
  verdicts: Verdict[]
  government: boolean
}
export type Justice = {
  /** 수사 능력과 독립성, 재판의 독립성 */
  police: number
  prosecution: number
  courts: number
  freedom: number
  /** 권력과 수사기관의 유착. 모르면 0 */
  capture: number
}
const spans: Record<CaseStage, number> = { hidden: 0, suspicion: 30, investigation: 60, charge: 14, trial: 90, appeal: 90, final: 0, closed: 0 }
const settled = (c: CaseFile) => c.stage === 'final' || c.stage === 'closed'
export function newCase(id: string, kind: Kind, x: { government: boolean; truth: boolean; proof: number; severity?: number; stage?: CaseStage }, random: () => number): CaseFile {
  const [a, b] = weight[kind], stage = x.stage ?? 'suspicion'
  return {
    id, kind, stage, days: spans[stage], age: 0, truth: x.truth, proof: clamp(x.proof), court: 0, outcome: '', verdicts: [],
    government: x.government, severity: Math.round(within(x.severity, a + (b - a) * random(), 1, 10)),
  }
}
export function restoreCase<T extends CaseFile>(raw: Partial<T> | null | undefined): T | null {
  if (!raw || typeof raw !== 'object' || !kinds.includes(raw.kind as Kind) || !stages.includes(raw.stage as CaseStage) || !raw.id) return null
  return {
    ...raw, id: String(raw.id), days: Math.ceil(within(raw.days, 0, 0, 3650)), age: Math.round(within(raw.age, 0, 0, 1e5)),
    severity: Math.round(within(raw.severity, 4, 1, 10)), truth: raw.truth === true, proof: within(raw.proof, 0, 0, 100),
    court: Math.round(within(raw.court, 0, 0, 3)), outcome: raw.outcome ?? '', government: raw.government === true,
    verdicts: (Array.isArray(raw.verdicts) ? raw.verdicts : []).filter((v) => v && typeof v === 'object')
      .map((v) => ({ court: within(v.court, 1, 1, 3), guilty: v.guilty === true, fine: within(v.fine, 0, 0, 1e4), jail: within(v.jail, 0, 0, 600) })),
  } as T
}
/**
 * 같은 증거라도 기관이 독립적이지 않으면 여당은 늦게, 야당은 쉽게 걸린다(설계값).
 * 유착은 "정부 사람" 쪽의 문턱만 올린다.
 */
function lean(c: CaseFile, independence: number, capture: number) {
  const gap = 1 - clamp(independence) / 100
  return c.government ? 30 * gap + 12 * clamp(capture) / 100 : -24 * gap
}
const verdictChance = (c: CaseFile, j: Justice, previous?: boolean) =>
  logistic((c.proof - 60 - lean(c, j.courts, 0)) / 6 + (previous == null ? 0 : previous ? 1.2 : -1.2))
function sentence(c: CaseFile, random: () => number): Omit<Verdict, 'court'> {
  const s = c.severity * (0.85 + 0.3 * random())
  return s >= 7.5 ? { guilty: true, fine: 0, jail: Math.round(3 * (s - 4)) } : { guilty: true, fine: Math.round(6 * s ** 1.15), jail: 0 }
}
/** 확정되었을 때의 불이익. 법률 설정만으로 정해진다 */
export function sanction(c: CaseFile, law: Law) {
  const last = c.verdicts[c.verdicts.length - 1]
  if (c.stage !== 'final' || c.outcome !== 'convicted' || !last?.guilty) return { annul: false, years: 0, office: 0, fine: 0, jail: 0, party: 0 }
  const heavy = last.jail > 0 || last.fine >= law.fine
  return {
    annul: heavy, years: !heavy ? 0 : last.jail ? last.jail / 12 + law.jailBan : law.ban, office: heavy ? law.office : 0,
    fine: last.fine, jail: last.jail,
    // 당 재정의 몇 %를 내놓는가
    party: law.party && (c.kind === 'tamper' || c.kind === 'finance' || c.kind === 'officials') ? Math.round(3 * c.severity) : 0,
  }
}
export function progress(c: CaseFile, days: number, law: Law, j: Justice, random: () => number): CaseStage[] {
  const out: CaseStage[] = [], go = (stage: CaseStage, outcome: Outcome = '') => {
    c.stage = stage
    c.days = spans[stage]
    c.outcome = outcome
    out.push(stage)
  }
  let left = Math.max(0, Math.floor(days))
  const skill = clamp(j.police) / 100, clean = 1 - 0.6 * clamp(j.capture) / 100 * (c.government ? 1 : 0), safe = 0.4 + 0.6 * law.custody / 100
  while (left > 0 && !settled(c) && c.stage !== 'hidden') {
    const use = Math.min(left, Math.max(1, c.days))
    left -= use
    c.days -= use
    c.age += use
    if (['suspicion', 'investigation'].includes(c.stage) && c.age > law.limit) { go('closed', 'expired'); break }
    if (c.days > 0) break
    if (c.stage === 'suspicion') {
      // 의혹만으로는 아무 일도 일어나지 않는다. 단서가 있어야 수사로 넘어간다
      if (random() < logistic((c.proof - 24 - 0.5 * lean(c, j.prosecution, j.capture)) / 6)) go('investigation')
      else go('closed', 'unfounded')
    } else if (c.stage === 'investigation') {
      const forged = !c.truth && !c.government ? 45 * (1 - clamp(j.prosecution) / 100) ** 2 : 0
      c.proof = clamp(c.truth ? c.proof + (100 - c.proof) * 0.8 * skill * clean * safe : c.proof * (1 - 0.75 * skill) + forged)
      if (random() < logistic((c.proof - 52 - lean(c, j.prosecution, j.capture)) / 5)) go('charge')
      else go('closed', 'dropped')
    } else if (c.stage === 'charge') {
      c.court = 1
      go('trial')
    } else {
      const previous = c.verdicts[c.verdicts.length - 1]?.guilty
      if (c.court > 1) c.proof = clamp(c.proof + ((c.truth ? 100 : 0) - c.proof) * 0.2 * clamp(j.courts) / 100)
      const guilty = random() < verdictChance(c, j, previous)
      c.verdicts.push({ court: c.court, ...(guilty ? sentence(c, random) : { guilty: false, fine: 0, jail: 0 }) })
      // 진 쪽이 상소하지 않으면 그대로 확정된다
      if (c.court < law.courts && random() < 0.85) { c.court++; go('appeal') } else go('final', guilty ? 'convicted' : 'acquitted')
    }
  }
  return out
}
/** 선거 하나에서 드러나는 위반 의혹. 의석이 많고 부패가 심할수록 늘고, 접전일수록 몰린다 */
export function intake(seats: { id: string; government: boolean; margin: number }[], x: { corruption: number; freedom: number; whistle: boolean }, random: () => number) {
  const open = 0.35 + 0.65 * clamp(x.freedom) / 100
  const rate = seats.length * (0.006 + 0.03 * (clamp(x.corruption) / 100) ** 1.5) * open * (x.whistle ? 1.15 : 1)
  let n = 0, p = Math.exp(-Math.min(rate, 30))
  const roll = random()
  for (let acc = p; roll > acc && n < 12; acc += p) { n++; p *= rate / n }
  const pool = seats.slice(), picked: { id: string; government: boolean; kind: Kind; truth: boolean; proof: number }[] = []
  const common = kinds.filter((k) => k !== 'tamper')
  while (n-- > 0 && pool.length) {
    const w = pool.map((s) => 1 / (4 + Math.max(0, Number.isFinite(s.margin) ? s.margin : 50))), all = w.reduce((a, b) => a + b, 0)
    let at = random() * all, i = 0
    while (i < pool.length - 1 && (at -= w[i]) > 0) i++
    const [s] = pool.splice(i, 1), kind = common[Math.floor(random() * common.length)]
    const truth = random() < 0.62
    picked.push({ id: s.id, government: s.government, kind, truth, proof: truth ? 22 + 30 * random() : 8 + 26 * random() })
  }
  return picked
}
/** 숨은 위반이 이번 달에 드러날 확률 */
export const exposure = (x: { freedom: number; courts: number; whistle: boolean; collusion: number }) =>
  clamp(0.005 + 0.05 * (clamp(x.freedom) / 100) * (clamp(x.courts) / 100) * (x.whistle ? 1.5 : 0.7) * (1 - 0.6 * clamp(x.collusion) / 100), 0, 0.2)

// ---- 피선거권 · 공직 취임 ----
export type Ban = {
  id: string
  name: string
  person: string
  party: string
  from: number | null
  /** 이 날까지(포함하지 않음) 막힌다. null이면 기한 없음 */
  until: number | null
  office: number | null
  reason: string
  status: 'active' | 'expired' | 'pardoned' | 'restored'
}
type Who = { name?: string; person?: string | number | null }
const fits = (b: Ban, who: Who) => (b.person && who.person != null && who.person !== '' ? b.person === String(who.person) : !!b.name && b.name === who.name)
export const barred = (bans: Ban[], who: Who, now: number | null) =>
  bans.find((b) => fits(b, who) && (b.status === 'active' || b.status === 'pardoned') && (b.until == null || now == null || now < b.until)) ?? null
export const unfitForOffice = (bans: Ban[], who: Who, now: number | null) =>
  bans.find((b) => fits(b, who) && b.status === 'active' && (b.office == null || now == null || now < b.office)) ?? null
export function expire(bans: Ban[], now: number | null) {
  if (now == null) return []
  const done = bans.filter((b) => (b.status === 'active' || b.status === 'pardoned') && b.until != null && now >= b.until)
  done.forEach((b) => { b.status = 'expired' })
  return done
}
/** 사면은 공직 제한을 풀지만 피선거권은 복권해야 돌아온다. 정치적 비용은 무게와 자유에 비례한다 */
export function mercyCost(severity: number, own: boolean, freedom: number) {
  const heat = (severity / 10) * (own ? 1.6 : 0.7) * (0.4 + 0.6 * clamp(freedom) / 100)
  return { approval: -3.5 * heat, courts: -2 * (severity / 10), trust: -3 * heat }
}
