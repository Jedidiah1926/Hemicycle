import { expect, test } from 'vitest'
import { billProgress, officeUnapplied, unappliedChambers, undated } from './procedures'
import type { Bill, Chamber } from './legislation'

const two: Chamber[] = ['house', 'senate']
const rules = { active: two, veto: 'president', hasCommittee: false, suspended: false }
const bill = (patch: Partial<Bill> = {}): Bill => ({ houseStatus: 'pending', senateStatus: 'pending', thirdStatus: 'pending', ...patch })
const trail = (b: Bill, r = rules) => billProgress(b, r)?.steps.map(s => s.key + ':' + s.state).join(' ')

test('법안은 위원회 · 원 · 서명 순서로 지금 멈춘 단계를 알려 준다', () => {
  const reviewed = { ...rules, hasCommittee: true }
  expect(billProgress(bill({ committeeStatus: 'pending' }), reviewed)?.at).toBe('committee')
  expect(trail(bill({ committeeStatus: 'pending' }), reviewed)).toBe('committee:now house:todo senate:todo sign:todo')
  expect(billProgress(bill({ committeeStatus: 'pass' }), reviewed)).toMatchObject({ at: 'floor', chamber: 'house' })
  expect(billProgress(bill({ houseStatus: 'pass' }), rules)).toMatchObject({ at: 'floor', chamber: 'senate' })
  expect(trail(bill({ houseStatus: 'pass' }))).toBe('house:done senate:now sign:todo')
  expect(billProgress(bill({ houseStatus: 'pass', senateStatus: 'pass' }), rules)?.at).toBe('sign')
})

test('결론이 난 법안은 멈춘 절차가 아니다', () => {
  expect(billProgress(bill({ houseStatus: 'fail', senateStatus: 'skip' }), rules)).toBeNull()
  expect(billProgress(bill({ committeeStatus: 'fail' }), { ...rules, hasCommittee: true })).toBeNull()
  expect(billProgress(bill({ houseStatus: 'pass', senateStatus: 'pass' }), { ...rules, veto: 'none' })).toBeNull()
  expect(billProgress(bill({ houseStatus: 'pass', senateStatus: 'pass', vetoStatus: 'signed' }), rules)).toBeNull()
})

test('상정한 곳이 지금 표결할 수 없는 곳이면 따로 알린다', () => {
  expect(billProgress(bill({ tabledTo: 'council' }), rules)?.at).toBe('councilIdle')
  expect(billProgress(bill({ tabledTo: 'council' }), { ...rules, suspended: true })?.at).toBe('council')
  expect(billProgress(bill(), { ...rules, suspended: true })?.at).toBe('suspended')
})

test('삭제된 위원회에 배정된 법안은 본회의 차례로 본다', () => {
  expect(billProgress(bill({ committeeStatus: 'pending' }), rules)?.at).toBe('floor')
})

test('반영하지 않은 총선 결과만 찾는다 (예전 세이브의 결과 형식 포함)', () => {
  expect(unappliedChambers({ elecLastResults: { house: {}, senate: {} }, elecLastResult: {} })).toEqual(['house', 'senate'])
  expect(unappliedChambers({ elecLastResults: {}, elecLastResult: { applied: true, chamber: 'house' } })).toEqual([])
  expect(unappliedChambers({ elecLastResult: { isSenate: true } })).toEqual(['senate'])
  expect(unappliedChambers({})).toEqual([])
})

test('대선 결과는 마지막 취임 기록과 견준다', () => {
  const r = { winnerPartyId: 2, title: '제2대', year: 1985, gameDate: '1985', mode: 'plurality' }
  const rec = { ...r, office: 'president' }
  expect(officeUnapplied(r, [], 'president', { partyId: 1, name: 'A' }, 'B')).toBe(true)
  expect(officeUnapplied(r, [rec], 'president', { partyId: 2, name: 'C' }, 'B')).toBe(false)
  expect(officeUnapplied(r, [{ ...rec, office: 'pm' }], 'president', null, 'B')).toBe(true)
  expect(officeUnapplied({ ...r, year: 1990 }, [rec], 'president', { partyId: 2, name: 'C' }, 'B')).toBe(true)
  expect(officeUnapplied(r, [], 'president', { partyId: '2', name: 'B' }, 'B')).toBe(false)
  expect(officeUnapplied(null, [], 'president', null, '')).toBe(false)
})

test('연도가 비어 있으면 날짜가 없는 것이다', () => {
  expect([undated(''), undated(null), undated('abc'), undated('1983'), undated(0), undated('-44')]).toEqual([true, true, true, false, false, false])
})
