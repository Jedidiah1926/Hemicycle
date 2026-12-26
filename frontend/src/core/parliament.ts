type Row = Record<string, unknown>
type Kind = 'country' | 'party' | 'member' | 'bill'
type Id<K extends Kind> = `${K}:${string}`
type Named<K extends Kind> = { id: Id<K>, name: string }
const chambers = ['house','senate','third'] as const
type Chamber = typeof chambers[number]
type Party = Named<'party'> & { seats: Record<Chamber, number> }
type Member = Named<'member'> & { chamber: Chamber, party: Id<'party'> | null }
export interface Parliament {
  nation: string
  countries: Named<'country'>[]
  parties: Party[]
  members: Member[]
  bills: Named<'bill'>[]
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

// Legacy list-member maps stringify party keys. Reject ambiguous IDs before linking.
export function readParliament(input: unknown): Parliament {
  const save = row(input)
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
    id: identify('party', a.id), name: label(a.name),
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
    members.push({id:identify('member',m.id), name:label(m.name), chamber, party:null})
  }
  const lists = row(p.listMembers ?? {})
  for (const chamber of chambers) {
    for (const [key, list] of Object.entries(row(lists[chamber] ?? {}))) {
      const party = parties.find(a => a.id === `party:${key}`)
      for (const m of rows(list)) {
        if (!party) throw Error(`명부의 정당을 찾을 수 없습니다 ${key}`)
        if (!m.vacant) members.push({id:identify('member',m.id), name:label(m.name), chamber, party:party.id})
      }
    }
  }
  const n = cfg.systemType === 'unicameral' ? 1 : cfg.systemType === 'tricameral' ? 3 : 2
  return {
    nation: label(cfg.nationName), parties, members,
    countries: rows(row(save.worldMap ?? {}).countries).map(c => ({id:identify('country', c.id), name:label(c.name)})),
    bills: rows(row(save.legislation ?? {}).bills ?? p.bills).map(b => ({id:identify('bill',b.id), name:label(b.title)})),
    chambers: chambers.slice(0,n).map(key => ({
      key, capacity: count(cfg[key+'Total'] ?? (key === 'house' ? 300 : 100)),
      assigned: parties.reduce((sum, a) => sum + a.seats[key], 0)
    }))
  }
}
