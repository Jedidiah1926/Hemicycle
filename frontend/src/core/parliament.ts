import { chambers, status, type Chamber, type Bill, type Count } from './legislation'
import { restoreBills } from './legacy'

type Row = Record<string, unknown>
type Kind = 'country' | 'party' | 'member' | 'bill'
type Id<K extends Kind> = `${K}:${string}`
type Named<K extends Kind> = { id: Id<K>, name: string }
type Party = Named<'party'> & {
  seats: Record<Chamber, number>, color: string, status: string, independent: boolean
}
type Member = Named<'member'> & {
  chamber: Chamber, party: Id<'party'> | null, district: string | null,
  source: 'list' | 'district' | 'independent', personId: string
}
type VoteState = Record<Chamber, Record<number, 'yea' | 'nay' | 'abs' | 'none'>>
type History = Partial<Count> & {
  chamber: Chamber | 'committee' | 'cabinetCouncil', result: 'pass' | 'fail' | 'skip',
  date: string, at: string, threshold?: number, numer?: number, denom?: number
}
type SavedBill = Named<'bill'> & Bill & {
  history: History[], outcome: ReturnType<typeof status>, parent: Id<'bill'> | null,
  version: number, content: string, tags: string[], committeeVote?: Partial<Count>
}
export interface Parliament {
  nation: string
  countries: (Named<'country'> & {flag:string, self:boolean})[]
  parties: Party[]
  members: Member[]
  bills: SavedBill[]
  activeBill: Id<'bill'> | null
  activeCouncilBill: Id<'bill'> | null
  votes: VoteState
  issues: string[]
  version: string
  snapshot: () => Row
  chambers: { key: Chamber, capacity: number, assigned: number }[]
}

function row(x: unknown): Row {
  if (!x || typeof x !== 'object' || Array.isArray(x)) throw Error('잘못된 데이터 형식')
  return x as Row
}
function rows(x: unknown = []): Row[] {
  if (!Array.isArray(x)) throw Error('목록 형식 오류')
  return x.map(row)
}
function label(x: unknown) { return typeof x === 'string' ? x : '' }
function count(x: unknown = 0) {
  const n = typeof x === 'string' && /^\d+$/.test(x) ? Number(x) : x
  if (typeof n !== 'number' || !Number.isSafeInteger(n) || n < 0) throw Error('잘못된 의석 수')
  return n
}

function ratio(r: Row) {
  const numer = r.numer == null ? undefined : count(r.numer)
  const denom = r.denom == null ? undefined : count(r.denom)
  if (denom === 0) throw Error('표결 기준 분모 오류')
  const threshold = r.threshold == null ? undefined : Number(r.threshold)
  if (threshold !== undefined && (!Number.isFinite(threshold) || threshold < 0 || threshold > 1))
    throw Error('표결 기준 오류')
  return {numer, denom, threshold}
}

function counts(v: Row) {
  const out: Partial<Count> = {}
  for (const k of ['total','required','yea','nay','abs'] as const)
    if (v[k] != null) out[k] = count(v[k])
  return out
}

function history(v: Row): History {
  const chamber = ([...chambers,'committee','cabinetCouncil'] as const).find(c => c === v.chamber)
  const result = v.result
  if (!chamber || (result !== 'pass' && result !== 'fail' && result !== 'skip'))
    throw Error('표결 기록 오류')
  return {chamber, result, date:label(v.date), at:label(v.at),
    ...counts(v), ...ratio(v)}
}

function rules(b: Row): Bill {
  const out: Bill = {...ratio(b), chamberThresholds:{}, tabledTo:label(b.tabledTo),
    vetoStatus:label(b.vetoStatus), committeeStatus:label(b.committeeStatus),
    voteDate:label(b.voteDate), isNoConfidence:!!b.isNoConfidence}
  const thresholds = row(b.chamberThresholds ?? {})
  for (const c of chambers) {
    if (thresholds[c]) out.chamberThresholds![c] = ratio(row(thresholds[c]))
    const state = b[c+'Status'] ?? 'pending'
    if (state !== 'pending' && state !== 'pass' && state !== 'fail' && state !== 'skip')
      throw Error('법안 상태 오류')
    out[`${c}Status`] = state
    const vote = b[c+'Vote']
    out[`${c}Vote`] = vote == null ? null : counts(row(vote))
  }
  return out
}

// Legacy list-member maps stringify party keys. Reject ambiguous IDs before linking.
export function readParliament(input: unknown): Parliament {
  const save = structuredClone(row(input))
  const issues: string[] = []
  const p = row(save.parliament ?? save.data)
  if (!Array.isArray(p.parties)) throw Error('정당 목록이 없습니다')
  const seen = new Set<string>()
  function identify<K extends Kind>(kind: K, value: unknown): Id<K> {
    if (!(typeof value === 'string' && value.trim()) && !Number.isSafeInteger(value))
      throw Error(`${kind} ID 오류`)
    const id: Id<K> = `${kind}:${String(value)}`
    if (seen.has(id)) throw Error(`중복 ID ${id}`)
    seen.add(id)
    return id
  }
  const cfg = row(save.config ?? {})
  const parties = rows(p.parties).map(a => ({
    id: identify('party', a.id), name: label(a.name), color:label(a.color),
    status:label(a.status), independent:String(a.ideologyId) === '9999',
    seats: {
      house: a.inHouse === false ? 0 : count(a.seatsHouse),
      senate: a.inSenate === false ? 0 : count(a.seatsSenate),
      third: a.inThird === false ? 0 : count(a.seatsThird)
    }
  }))
  const members: Member[] = []
  for (const m of rows(p.independents)) {
    const chamber = chambers.find(c => c === m.chamber)
    if (!chamber) throw Error('무소속 의원의 소속 원 오류')
    members.push({id:identify('member',m.id), name:label(m.name), chamber, party:null,
      district:m.districtKey == null ? null : String(m.districtKey), source:'independent', personId:label(m.personId)})
  }
  const lists = row(p.listMembers ?? {})
  for (const chamber of chambers) {
    for (const [key, list] of Object.entries(row(lists[chamber] ?? {}))) {
      const party = parties.find(a => a.id === `party:${key}`)
      for (const m of rows(list)) {
        if (!party) throw Error(`명부의 정당을 찾을 수 없습니다 ${key}`)
        if (!m.vacant) members.push({id:identify('member',m.id), name:label(m.name), chamber, party:party.id,
          district:null, source:'list', personId:label(m.personId)})
      }
    }
  }
  const district = row(row(row(save.election ?? {}).district ?? {}).members ?? {})
  const linked = new Map<string,Member>()
  for (const m of members) {
    if (!m.district) continue
    const key = m.chamber + ':' + m.district
    if (linked.has(key)) throw Error('중복 무소속 지역구 ' + key)
    linked.set(key,m)
  }
  const byParty = new Map(parties.map(a => [a.id,a]))
  for (const chamber of chambers) {
    for (const [key,value] of Object.entries(row(district[chamber] ?? {}))) {
      const m = row(value)
      if (m.vacant || m.partyId == null) continue
      const party = byParty.get(`party:${String(m.partyId)}`)
      const slot = chamber + ':' + key
      const existing = linked.get(slot)
      if (existing && (!party || party.independent)) {
        existing.name ||= label(m.name)
        existing.personId ||= label(m.personId)
        continue
      }
      if (!party) issues.push('지역구 정당 미확인 ' + slot + ' / ' + String(m.partyId))
      members.push({id:identify('member','district:'+slot), chamber, district:key,
        source:'district', name:label(m.name), personId:label(m.personId),
        party:party && !party.independent ? party.id : null})
    }
  }
  const n = cfg.systemType === 'unicameral' ? 1 : cfg.systemType === 'tricameral' ? 3 : 2
  const active = chambers.slice(0,n)
  const leg = row(save.legislation ?? {})
  const old = row(save.data ?? {})
  const raw: Row[] = restoreBills(Array.isArray(leg.bills) ? rows(leg.bills) : undefined,
    Array.isArray(leg.bills) ? undefined : rows(old.bills ?? p.bills))
  const bills: SavedBill[] = raw.map(b => {
    const bill = rules(b)
    return {...bill, id:identify('bill',b.id), name:label(b.title), content:label(b.content),
      tags:Array.isArray(b.tags) ? b.tags.map(label) : [], version:count(b.version ?? 1),
      parent:b.parentBillId == null ? null : `bill:${String(b.parentBillId)}`,
      committeeVote:b.committeeVote ? counts(row(b.committeeVote)) : undefined,
      history:rows(b.voteHistory ?? []).map(history),
      outcome:status(bill,active,label(cfg.vetoHolder) || 'none')}
  })
  for (const b of bills) if (b.parent && !seen.has(b.parent)) issues.push('원안 미확인 ' + b.parent)
  function pending(id: unknown) {
    if (id == null) return null
    return bills.find(b => b.id === 'bill:'+String(id) && b.outcome === 'pending')?.id ?? null
  }
  const activeBill = pending(leg.activeBillId)
  const votes: VoteState = {house:{},senate:{},third:{}}
  const cast = row(leg.voteState ?? {})
  if (activeBill || leg.activeBillId == null) {
    for (const chamber of chambers) {
      for (const [seat,v] of Object.entries(row(cast[chamber] ?? {}))) {
        if (v !== 'yea' && v !== 'nay' && v !== 'abs' && v !== 'none') throw Error('투표 값 오류')
        votes[chamber][count(seat)] = v
      }
    }
  }
  return {
    nation: label(cfg.nationName), parties, members, bills, issues,
    version:String(row(save.meta ?? {}).version ?? 'legacy'),
    snapshot: () => structuredClone(save),
    activeBill, votes, activeCouncilBill:pending(leg.activeCouncilBillId),
    countries: rows(row(save.worldMap ?? {}).countries).map(c => ({id:identify('country', c.id), name:label(c.name), flag:label(c.flag), self:!!c.self})),
    chambers: chambers.slice(0,n).map(key => ({
      key, capacity: count(cfg[key+'Total'] ?? (key === 'house' ? 300 : 100)),
      assigned: parties.reduce((sum, a) => sum + a.seats[key], 0)
    }))
  }
}
