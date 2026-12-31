type Id = string | number
type Party = { id: Id; isRuling: boolean; status?: string }
type Coalition = { isRuling: boolean; _wasRuling?: boolean }
type Office = {
  name: string
  photo: string
  partyId: Id | null
  linkedSeat: unknown
}
export function setGovernment(
  parties: Party[],
  coalitions: Coalition[],
  leader: Party | null,
) {
  parties.forEach((p) => (p.isRuling = p === leader))
  coalitions.forEach((c) => (c.isRuling = false))
}
export function clearOffices(...offices: Office[]) {
  for (const office of offices)
    Object.assign(office, {
      name: '',
      photo: '',
      partyId: null,
      linkedSeat: null,
    })
}
export function revolution(
  p: Party,
  partners: Party[],
  parties: Party[],
  coalitions: Coalition[],
  ui: { regime: string; allies: Record<string, boolean> },
  active: (id: string) => boolean,
  isInd: (p: Party) => boolean,
) {
  const council = ui.regime === 'council' && partners.length > 0
  const bloc = council
    ? [String(p.id), ...partners.map((x) => String(x.id))]
    : []
  const allies = council
    ? []
    : [
        ...new Set([
          ...Object.keys(ui.allies).filter(
            (id) => ui.allies[id] && String(id) !== String(p.id) && active(id),
          ),
          ...partners.map((x) => String(x.id)),
        ]),
      ]
  const banned: Id[] = []
  parties.forEach((x) => {
    if (
      x === p ||
      allies.includes(String(x.id)) ||
      bloc.includes(String(x.id)) ||
      isInd(x) ||
      x.status === 'banned' ||
      x.status === 'dissolved'
    )
      return
    x.status = 'banned'
    banned.push(x.id)
  })

  setGovernment(parties, coalitions, p)
  return { council, bloc, allies, banned }
}
export function largestRemainder(weights: number[], total: number) {
  const sum = weights.reduce((a, b) => a + b, 0)
  if (!sum || total <= 0) return weights.map(() => 0)
  const raw = weights.map((w) => (w / sum) * total)
  const out = raw.map(Math.floor)
  let left = total - out.reduce((a, b) => a + b, 0)
  raw
    .map((r, i) => [r - out[i], i])
    .sort((a, b) => b[0] - a[0])
    .forEach(([, i]) => {
      if (left > 0) {
        out[i]++
        left--
      }
    })
  return out
}
type Seats = {
  id: Id
  factions?: Partial<Record<SeatKey, number>>[]
} & Partial<Record<SeatKey, number>>
type SeatKey = 'seats' | 'seatsSenate' | 'seatsThird' | 'seatsHouse'
type SeatContext = {
  parties: Seats[]
  partyById: (id: Id) => Seats | undefined
  support: (id: Id) => number
  chamberList: () => string[]
  seatKeyFor: (ch: string) => SeatKey
}
export function councilSeats(
  bloc: Id[],
  { parties, partyById, support, chamberList, seatKeyFor }: SeatContext,
) {
  const list = bloc.map(partyById).filter((x) => x !== undefined)
  if (!list.length) return
  chamberList().forEach((ch) => {
    const key = seatKeyFor(ch)
    const total = parties.reduce((a, x) => a + (x[key] || 0), 0)
    if (!total) return
    parties.forEach((x) => {
      x[key] = 0
    })
    const n = largestRemainder(
      list.map((x) => Math.max(1, support(x.id))),
      total,
    )
    list.forEach((x, i) => {
      x[key] = n[i]
      ;(x.factions || []).forEach((f) => {
        f[key] = 0
      })
    })
  })
}
// 당-국가 체제의 의석: 혁명 정당 85% · 우당이 지지율 비율로 나머지 (원마다 총 의석은 그대로)
export function partyStateSeats(
  p: Seats,
  allies: Id[],
  { parties, partyById, support, chamberList, seatKeyFor }: SeatContext,
) {
  chamberList().forEach((ch) => {
    const key = seatKeyFor(ch)
    const total = parties.reduce((a, x) => a + (x[key] || 0), 0)
    if (!total) return
    const allyList = allies.map(partyById).filter((x) => x !== undefined)
    const allyTotal = allyList.length ? Math.round(total * 0.15) : 0
    parties.forEach((x) => {
      x[key] = 0
    })
    p[key] = total - allyTotal
    const w = allyList.map((a) => Math.max(1, support(a.id)))
    const sw = w.reduce((a, b) => a + b, 0) || 1
    let given = 0
    allyList.forEach((a, i) => {
      const n =
        i === allyList.length - 1
          ? allyTotal - given
          : Math.round((allyTotal * w[i]) / sw)
      a[key] = n
      given += n
    })
    ;(p.factions || []).forEach((f) => {
      f[key] = 0
    })
  })
}

/** Votes when only the united front may stand: 85% for the party, the rest split by the allies' support. */
export function frontShares(
  base: Record<string, number>,
  { partyId, allies = [] }: { partyId: Id; allies?: Id[] },
) {
  const total = Object.values(base).reduce((a, b) => a + b, 0) || 1
  const weights = allies.map((id) => Math.max(total / 100, base[id] || 0))
  const all = weights.reduce((a, b) => a + b, 0)
  const out: Record<string, number> = { [partyId]: all ? total * 0.85 : total }
  allies.forEach((id, i) => {
    out[id] = (total * 0.15 * weights[i]) / all
  })
  return out
}
/**
 * A single-candidate vote. The announced figures hardly move; the real turnout
 * follows support and party discipline. What the leadership is told lies
 * between the two, closer to the truth the better its information. All
 * coefficients are design values.
 */
export function acclamation(
  x: { approval: number; cohesion: number; information: number },
  random: () => number,
) {
  const turnout = 99 + random() * 0.9
  const yes = 97 + random() * 2.9
  const actual = Math.min(turnout, 45 + 0.35 * x.approval + 0.2 * x.cohesion + (random() - 0.5) * 4)
  const estimate = actual + (turnout - actual) * 0.7 * (1 - x.information / 100)
  const cost = Math.round(Math.max(0, turnout - actual - 25) * 0.3) / 10
  return { turnout, yes, actual, estimate, cost }
}

export function installJunta(
  junta: { chairId?: Id; chairName?: string; chairRole?: string },
  m: { id: Id; name: string; role: string; photo?: string; loyalty: number },
  president: Office,
  pm: Office,
  emergencyPowers: Record<string, { holder: string }>,
) {
  junta.chairId = m.id
  junta.chairName = m.name || m.role
  junta.chairRole = m.role
  // 의장이 대통령 · 총리를 겸하고, 비상 권한을 모두 쥔다
  Object.assign(president, {
    name: m.name || m.role,
    photo: m.photo || '',
    partyId: null,
    linkedSeat: null,
  })
  Object.assign(pm, {
    name: m.name || m.role,
    photo: m.photo || '',
    partyId: null,
    linkedSeat: null,
  })
  Object.keys(emergencyPowers).forEach((k) => {
    emergencyPowers[k].holder = 'president'
  })
  m.loyalty = 100
}
