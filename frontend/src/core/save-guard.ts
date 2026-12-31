// 세이브의 형식 번호 · 단계별 변환 · 무결성 검사 · 손상 값 수리.
// 원본은 절대 고치지 않는다 — 고칠 것이 있을 때만 사본을 만들어 돌려준다.
// 시뮬레이션 규칙은 여기 두지 않는다 (예전 형식의 내용 변환은 js/game/save-state.js의 setAppState가 한다).

export const SAVE_SCHEMA = 1
const APP_ID = 'HEMICYCLE'
const SEATS = ['seatsHouse', 'seatsSenate', 'seatsThird']
const CHAMBERS = ['house', 'senate', 'third']

type Row = Record<string, unknown>
export type Issue = { code: string; path: string }

const isRow = (v: unknown): v is Row => !!v && typeof v === 'object' && !Array.isArray(v)
const rows = (v: unknown): Row[] => (Array.isArray(v) ? v.filter(isRow) : [])
const okSeats = (v: unknown) =>
  (typeof v === 'number' && Number.isFinite(v) && v >= 0) || (typeof v === 'string' && /^\d+$/.test(v))

/** meta.schema가 없는 세이브(지금까지의 모든 세이브)는 0 */
export function schemaOf(state: unknown): number {
  const n = isRow(state) && isRow(state.meta) ? state.meta.schema : undefined
  return typeof n === 'number' && Number.isInteger(n) && n > 0 ? n : 0
}

// n번째 단계: 형식 n → n+1. 받은 객체(얕은 사본)를 고친다. 여러 번 거쳐도 결과가 같아야 한다.
const STEPS: ((s: Row) => void)[] = [
  // 0 → 1: 봉투 정리 — 예전 앱 식별자(DATANET)와 예전 의회 칸 이름(data)
  (s) => {
    s.meta = { ...(isRow(s.meta) ? s.meta : {}), app: APP_ID }
    if (!s.parliament && isRow(s.data)) s.parliament = s.data
  },
]

/** 불러올 수 없는 세이브의 까닭. 비어 있으면 불러올 수 있다 */
export function fatalIssues(state: unknown): Issue[] {
  if (!isRow(state)) return [{ code: 'notObject', path: '' }]
  const p = state.parliament || state.data
  if (!isRow(p)) return [{ code: 'noParliament', path: 'parliament' }]
  return ['parties', 'ideologies', 'coalitions']
    .filter((k) => !Array.isArray(p[k]))
    .map((k) => ({ code: 'noList', path: 'parliament.' + k }))
}

/** 저장하기 직전의 지금 상태 검사 — 이게 있으면 예전 저장을 덮지 않는다 */
export function liveIssues(p: { parties?: unknown; ideologies?: unknown; coalitions?: unknown }): Issue[] {
  const out: Issue[] = []
  for (const k of ['parties', 'ideologies', 'coalitions'] as const) {
    const v = p[k]
    if (!Array.isArray(v)) out.push({ code: 'noList', path: k })
    else if (!v.every(isRow)) out.push({ code: 'badEntry', path: k })
  }
  return out
}

/** 중복 ID · 끊어진 참조 · 잘못된 의석 수 · NaN/Infinity — 알리기만 하고 지우지 않는다 */
export function inspectSave(state: unknown): Issue[] {
  const out: Issue[] = fatalIssues(state)
  if (out.length) return out
  const s = state as Row
  const p = (s.parliament || s.data) as Row
  const leg = isRow(s.legislation) ? s.legislation : {}
  const cfg = isRow(s.config) ? s.config : {}
  const ids = (list: unknown, kind: string) => {
    const seen = new Set<string>()
    for (const r of rows(list)) {
      if (r.id == null) continue
      const id = String(r.id)
      if (seen.has(id)) out.push({ code: 'duplicateId', path: `${kind}:${id}` })
      seen.add(id)
    }
    return seen
  }
  const parties = ids(p.parties, 'party')
  const ideologies = ids(p.ideologies, 'ideology')
  for (const i of rows(p.ideologies)) for (const sub of rows(i.subs)) ideologies.add(String(sub.id)) // 하위 이념
  ids(p.coalitions, 'coalition')
  const independents = ids(p.independents, 'member')
  const bills = ids(leg.bills, 'bill')
  for (const a of rows(p.parties)) {
    if (a.ideologyId != null && a.ideologyId !== '' && String(a.ideologyId) !== '9999' && !ideologies.has(String(a.ideologyId)))
      out.push({ code: 'danglingRef', path: `party:${a.id}.ideologyId` })
    for (const k of SEATS)
      if (a[k] !== undefined && !okSeats(a[k])) out.push({ code: 'badNumber', path: `party:${a.id}.${k}` })
  }
  // 연정 구성원은 정당 · "정당__파벌" · 무소속 의원
  const known = (m: unknown) => parties.has(String(m).split('__')[0]) || independents.has(String(m))
  for (const c of rows(p.coalitions))
    for (const k of ['members', 'externalSupporters'])
      if (Array.isArray(c[k]))
        for (const m of c[k] as unknown[])
          if (!known(m)) out.push({ code: 'danglingRef', path: `coalition:${c.id}.${k}:${String(m)}` })
  const lists = isRow(p.listMembers) ? p.listMembers : {}
  for (const c of CHAMBERS)
    for (const key of Object.keys(isRow(lists[c]) ? (lists[c] as Row) : {}))
      if (!parties.has(key)) out.push({ code: 'danglingRef', path: `listMembers.${c}.${key}` })
  for (const b of rows(leg.bills))
    if (b.parentBillId != null && !bills.has(String(b.parentBillId)))
      out.push({ code: 'danglingRef', path: `bill:${b.id}.parentBillId` })
  for (const post of [cfg.president, cfg.pm, ...rows(cfg.deputyPms), ...rows(cfg.cabinetMembers)])
    if (isRow(post) && post.partyId != null && post.partyId !== '' && !known(post.partyId) && String(post.partyId) !== '9999')
      out.push({ code: 'danglingRef', path: `cabinet.partyId:${String(post.partyId)}` })
  walkNumbers(s, '', (path) => out.push({ code: 'notFinite', path }))
  return out
}

function walkNumbers(v: unknown, path: string, found: (path: string) => void) {
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) found(path)
    return
  }
  if (!v || typeof v !== 'object') return
  for (const k in v) walkNumbers((v as Row)[k], path ? path + '.' + k : k, found)
}

// 불러오다가 멈추게 하는 값만 고친다: 목록의 빈 항목 · 숫자가 아닌 의석 · NaN/Infinity
function needsRepair(s: Row): boolean {
  const p = (s.parliament || s.data) as Row
  const lists = [p.parties, p.ideologies, p.coalitions, p.independents, isRow(s.legislation) ? s.legislation.bills : undefined]
  if (lists.some((l) => Array.isArray(l) && !l.every(isRow))) return true
  const seated = (r: Row) => SEATS.some((k) => r[k] !== undefined && !okSeats(r[k]))
  if (rows(p.parties).some((a) => seated(a) || rows(a.factions).some(seated))) return true
  let bad = false
  walkNumbers(s, '', () => (bad = true))
  return bad
}

function repair(state: Row, notes: Issue[]): Row {
  const s = structuredClone(state)
  const p = (s.parliament || s.data) as Row
  const clean = (owner: Row, key: string, path: string) => {
    const list = owner[key]
    if (!Array.isArray(list) || list.every(isRow)) return
    notes.push({ code: 'removedEmpty', path })
    owner[key] = list.filter(isRow)
  }
  for (const k of ['parties', 'ideologies', 'coalitions', 'independents']) clean(p, k, 'parliament.' + k)
  if (isRow(s.legislation)) clean(s.legislation, 'bills', 'legislation.bills')
  for (const a of rows(p.parties))
    for (const r of [a, ...rows(a.factions)])
      for (const k of SEATS)
        if (r[k] !== undefined && !okSeats(r[k])) {
          notes.push({ code: 'fixedSeats', path: `party:${a.id}.${k}` })
          r[k] = 0
        }
  const finite = (v: unknown, path: string) => {
    if (!v || typeof v !== 'object') return
    for (const k in v) {
      const x = (v as Row)[k]
      const at = path ? path + '.' + k : k
      if (typeof x === 'number' && !Number.isFinite(x)) {
        ;(v as Row)[k] = null
        notes.push({ code: 'notFinite', path: at })
      } else finite(x, at)
    }
  }
  finite(s, '')
  return s
}

export interface Prepared {
  state: Row
  from: number
  newer: boolean
  repairs: Issue[]
}

/** 불러오기 전 단계별 변환과 수리. 불러올 수 없으면 오류. 원본은 그대로다 */
export function prepareSave(input: unknown): Prepared {
  if (fatalIssues(input).length) throw Error('Invalid parliament data')
  const source = input as Row
  const from = schemaOf(source)
  const repairs: Issue[] = []
  let state = needsRepair(source) ? repair(source, repairs) : source
  if (from < SAVE_SCHEMA) {
    state = { ...state }
    for (let v = from; v < SAVE_SCHEMA; v++) STEPS[v](state)
    state.meta = { ...(state.meta as Row), schema: SAVE_SCHEMA }
  }
  // 더 새 형식은 아는 부분만 읽는다 (원본은 덮기 전에 백업한다)
  return { state, from, newer: from > SAVE_SCHEMA, repairs }
}
