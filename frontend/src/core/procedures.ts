// 플레이어의 조작을 기다리며 멈춰 있는 절차를 찾는다. 상태를 읽기만 하고 바꾸지 않는다.
import { reviewBlock, status, type Bill, type Chamber } from './legislation'

export type StepState = 'done' | 'now' | 'todo'
export type Step = { key: 'committee' | 'council' | 'sign' | Chamber, state: StepState }
// councilIdle: 국무회의로 올렸지만 의회가 열려 있어 의결할 수 없음 · suspended: 국회로 올렸지만 계엄으로 의회가 정지됨
export type Stage = 'committee' | 'floor' | 'council' | 'councilIdle' | 'suspended' | 'sign'
export type BillRules = {
  active: readonly Chamber[]
  veto: string
  hasCommittee: boolean
  suspended: boolean
}

export function billProgress(bill: Bill, rules: BillRules): { at: Stage, chamber?: Chamber, steps: Step[] } | null {
  const { active, veto, hasCommittee, suspended } = rules
  const overall = status(bill, active, veto)
  if (overall !== 'pending' && overall !== 'awaiting_veto') return null
  const signing = overall === 'awaiting_veto'
  const council = bill.tabledTo === 'council'
  const review = !council && hasCommittee
  const waiting = review && reviewBlock(bill, true) === 'waiting'
  const chamber = council || signing ? undefined : active.find(c => bill[`${c}Status`] !== 'pass')
  const steps: Step[] = []
  if (council) steps.push({ key: 'council', state: signing ? 'done' : 'now' })
  else {
    if (review) steps.push({ key: 'committee', state: waiting ? 'now' : 'done' })
    for (const c of active) steps.push({
      key: c,
      state: bill[`${c}Status`] === 'pass' ? 'done' : c === chamber && !waiting ? 'now' : 'todo',
    })
  }
  if (veto !== 'none' && !(bill.isNoConfidence && veto === 'pm')) steps.push({ key: 'sign', state: signing ? 'now' : 'todo' })
  if (signing) return { at: 'sign', steps }
  if (council) return { at: suspended ? 'council' : 'councilIdle', steps }
  if (suspended) return { at: 'suspended', chamber, steps }
  return waiting ? { at: 'committee', steps } : { at: 'floor', chamber, steps }
}

type SeatResult = { applied?: boolean, chamber?: string, isSenate?: boolean, recordId?: string }
type Results = { elecLastResults?: Record<string, SeatResult> | null, elecLastResult?: SeatResult | null }
// 개표는 끝났지만 의석에 반영하지 않은 원 (elecApplyToParliament가 반영할 대상과 같다)
export function unappliedChambers(s: Results): string[] {
  const waiting = Object.keys(s.elecLastResults ?? {})
  if (waiting.length) return waiting
  const last = s.elecLastResult
  return last && !last.applied ? [last.chamber || (last.isSenate ? 'senate' : 'house')] : []
}

type Id = string | number
type Win = { winnerPartyId?: Id | null, title?: string, year?: Id, gameDate?: string, mode?: string }
type Holder = { partyId?: Id | null, name?: string } | null | undefined
// 대선 · 총리 선거 결과에는 반영 표시가 없어, 마지막 취임 기록 · 지금 재임자와 견줘 본다
export function officeUnapplied(result: Win | null | undefined, records: readonly (Win & { office?: string })[], office: string, holder: Holder, candidate: string) {
  if (!result || result.winnerPartyId == null) return false
  const same = (a: unknown, b: unknown) => String(a ?? '') === String(b ?? '')
  const last = records.filter(r => (r.office ?? 'president') === office).at(-1)
  if (last && same(last.winnerPartyId, result.winnerPartyId) && same(last.title, result.title) &&
    same(last.year, result.year) && same(last.gameDate, result.gameDate) && same(last.mode, result.mode)) return false
  return !(same(holder?.partyId, result.winnerPartyId) && same(holder?.name, candidate))
}

// 연도가 없으면 날짜를 쓰는 기능(이슈 · 경제의 날짜 연동)이 돌지 않는다
export function undated(year: unknown) {
  return !Number.isFinite(parseInt(String(year ?? ''), 10))
}
