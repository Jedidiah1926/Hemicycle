import { describe, expect, it } from 'vitest'
import { fatalIssues, inspectSave, liveIssues, prepareSave, SAVE_SCHEMA, schemaOf } from './save-guard'
import { backupDue, BACKUP_GAP_MS, otherSchema, pruneList } from '../save-backups'
import { validateSave } from './timeline'

// 합성 자료 (실제 예전 코드가 만든 자료는 tests/fixtures/saves — tests/save-compat.browser.cjs)
const save = () => ({
  meta: { app: 'DATANET_PARLIAMENT_SIM', version: 3 } as Record<string, unknown>,
  parliament: {
    ideologies: [{ id: 1, subs: [{ id: 11 }] }],
    parties: [{ id: 1, ideologyId: 1, seatsHouse: 10, factions: [] as Record<string, unknown>[] }, { id: 2, ideologyId: 11, seatsHouse: 5, factions: [] }],
    coalitions: [{ id: 'c', members: [1, '2__f_a'], externalSupporters: [] }],
  },
})

describe('형식 번호와 단계 변환', () => {
  it('번호가 없는 세이브는 0 → 지금 번호, 원본은 그대로', () => {
    const s = save()
    const before = JSON.stringify(s)
    const r = prepareSave(s)
    expect([r.from, schemaOf(r.state), r.newer, r.repairs.length]).toEqual([0, SAVE_SCHEMA, false, 0])
    expect((r.state.meta as { app: string }).app).toBe('HEMICYCLE')
    expect(JSON.stringify(s)).toBe(before)
  })
  it('여러 번 변환해도 같다', () => {
    const once = prepareSave(save()).state
    const twice = prepareSave(once)
    expect(twice.state).toBe(once)
    expect(twice.repairs).toEqual([])
  })
  it('예전 data 칸', () => {
    const { parliament, meta } = save()
    expect(prepareSave({ meta, data: parliament }).state.parliament).toBe(parliament)
  })
  it('더 새 형식은 newer로 알리고 번호를 낮추지 않는다', () => {
    const s = save()
    s.meta.schema = SAVE_SCHEMA + 5
    s.meta.future = 'x'
    const r = prepareSave({ ...s, futureSystem: { a: 1 } })
    expect(r.newer).toBe(true)
    expect(schemaOf(r.state)).toBe(SAVE_SCHEMA + 5)
    expect(r.state.futureSystem).toEqual({ a: 1 })
  })
})

describe('손상 자료', () => {
  it.each([null, 3, 'x', [], {}, { parliament: {} }, { parliament: { parties: [] } }])('불러올 수 없음: %j', (v) => {
    expect(fatalIssues(v).length).toBeGreaterThan(0)
    expect(() => prepareSave(v)).toThrow()
  })
  it('빈 항목 · 잘못된 의석 · NaN/Infinity를 사본에서만 고친다', () => {
    const s = save() as ReturnType<typeof save> & { economy?: unknown }
    const p = s.parliament as unknown as Record<string, unknown[]>
    p.parties.push(null)
    p.coalitions.push(null)
    s.parliament.parties[0].seatsHouse = 'abc' as unknown as number
    s.parliament.parties[1].seatsHouse = -3
    s.parliament.parties[1].factions = [{ id: 'f', seatsHouse: Infinity }]
    s.economy = { gdp: NaN, list: [-Infinity] }
    const r = prepareSave(s)
    const parties = (r.state.parliament as { parties: { seatsHouse: number; factions: { seatsHouse: number }[] }[] }).parties
    expect(parties.map((a) => a.seatsHouse)).toEqual([0, 0])
    expect(parties[1].factions[0].seatsHouse).toBe(0)
    expect(r.state.economy).toEqual({ gdp: null, list: [null] })
    expect(r.repairs.map((x) => x.code)).toContain('removedEmpty')
    expect(s.parliament.parties).toHaveLength(3)
    expect(prepareSave(r.state).repairs).toEqual([])
    expect(() => validateSave(r.state)).not.toThrow()
  })
  it('중복 ID와 끊어진 참조는 알리기만 한다', () => {
    const s = save() as unknown as { parliament: Record<string, unknown[]>; legislation: unknown; config: unknown }
    s.parliament.parties.push({ id: '1', ideologyId: 77 })
    s.parliament.coalitions.push({ id: 'c', members: [99] })
    s.parliament.listMembers = { house: { 55: [] } } as unknown as unknown[]
    s.legislation = { bills: [{ id: 'b' }, { id: 'b', parentBillId: 'zz' }] }
    s.config = { pm: { partyId: 88 } }
    const found = inspectSave(s).map((x) => x.code + ' ' + x.path)
    expect(found).toEqual(expect.arrayContaining([
      'duplicateId party:1', 'duplicateId coalition:c', 'duplicateId bill:b',
      'danglingRef party:1.ideologyId', 'danglingRef coalition:c.members:99',
      'danglingRef listMembers.house.55', 'danglingRef bill:b.parentBillId', 'danglingRef cabinet.partyId:88',
    ]))
    expect(prepareSave(s).repairs).toEqual([])
    expect(inspectSave(save())).toEqual([])
  })
  it('저장 직전 검사', () => {
    expect(liveIssues(save().parliament)).toEqual([])
    expect(liveIssues({ parties: [null], ideologies: [], coalitions: undefined }).map((x) => x.code)).toEqual(['badEntry', 'noList'])
  })
})

describe('백업 시점 · 보관 개수', () => {
  it('처음 · 강제 · 시간이 지났을 때만', () => {
    expect(backupDue(undefined, 0)).toBe(true)
    expect(backupDue(100, 101)).toBe(false)
    expect(backupDue(100, 101, true)).toBe(true)
    expect(backupDue(100, 100 + BACKUP_GAP_MS)).toBe(true)
  })
  it('보통 백업만 지운다', () => {
    const list = [1, 2, 3, 4].map((at) => ({ id: 'a' + at, at, kind: 'auto' as const }))
    expect(pruneList([...list, { id: 'u', at: 0, kind: 'upgrade' }], 2)).toEqual(['a2', 'a1'])
    expect(pruneList(list, 0)).toHaveLength(4)
  })
  it('지금 형식이 아닌 세이브', () => {
    expect(otherSchema('{"meta":{"app":"HEMICYCLE","schema":1},"a":1}')).toBe(false)
    expect(otherSchema('{"meta":{"app":"HEMICYCLE","version":"1.3"}}')).toBe(true)
    expect(otherSchema('{"meta":{"schema":12}}')).toBe(true)
  })
})
