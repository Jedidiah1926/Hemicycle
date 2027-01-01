import { clamp } from './simulation-math'
type Protest = {
  stance: 'watch' | 'talk' | 'restrict' | 'disperse'
  kind: string
  force: number
  mood: number
  size: number
  peak: number
  hist: [number | null, number][]
}
export function risk(
  total: number,
  pop: number,
  approval: number,
  tension: number,
  regime: boolean,
) {
  const participation = pop > 0 ? clamp(total / pop, 0, 1) : 0
  // Diminishing marginal pressure as mobilization saturates. At low turnout
  // the original slope is preserved at neutral tension.
  const sensitivity = 50 * (.5 + clamp(tension)/100)
  const pressure = 100 * (Math.expm1(-sensitivity * participation) / Math.expm1(-sensitivity))
  return clamp(
    pressure +
      (50 - approval) * 0.5 +
      tension * 0.5 +
      (regime ? 10 : 0),
  )
}
export function step(
  p: Protest,
  key: number | null,
  a: number,
  size: () => number,
  random: () => number,
) {
  const rough = { watch: 0, talk: -0.02, restrict: 0.01, disperse: 0.05 }[
    p.stance
  ]
  p.force = clamp(
    p.force *
      (1 + (a - 1) * 0.035 + rough * 0.6 - 0.012 + (random() - 0.5) * 0.08),
    0,
    3,
  )
  p.mood = clamp(
    p.mood +
      { watch: -0.25, talk: -0.9, restrict: 0.35, disperse: 0.8 }[p.stance] +
      (random() - 0.5) * 2,
    0,
    100,
  )
  const n = size()
  p.size = n
  p.peak = Math.max(p.peak, n)
  p.hist.push([key, n])
  if (p.hist.length > 240)
    p.hist = p.hist.filter((_, i) => i % 2 === 0 || i > p.hist.length - 60)
  const chance =
    { watch: 0.02, talk: 0.008, restrict: 0.09, disperse: 0.4 }[p.stance] *
    (0.5 + a / 2) *
    (p.kind === 'march' || p.kind === 'sitin' ? 1.4 : 1)
  if (n > 50 && random() < chance)
    return p.stance === 'disperse' ? 1 : p.stance === 'restrict' ? 0.4 : 0.15
  return 0
}

type Id = string | number
type Party = { id: Id; name: string; status?: string }
type Officer = {
  id: Id
  role: string
  name?: string
  loyalty: number
  partyId?: Id | null
}
type Context = {
  martial?: boolean
  i18n: (key: string, vars?: Record<string, string | number>) => string
  partyById: (id?: Id | null) => Party | undefined
  isGovParty: (party: Party) => boolean
  support: (id: Id) => number
}
type Factor = { label: string; v: number }
const disloyal = (m: Officer) =>
  (100 - clamp(Number(m.loyalty) || 0, 0, 100)) / 100
export function disloyalty(military: Officer[], exceptId?: Id) {
  const list = military.filter((m) => m.id !== exceptId)
  if (!list.length) return 0.4 // 군 지휘부를 정하지 않았으면 중간쯤
  return list.reduce((a, m) => a + disloyal(m), 0) / list.length
}
const isTopRole = (m: Officer) => /장관|의장|총장|사령관/.test(m.role || '')

// 성공 확률 — 요인마다 몇 %p인지 함께 돌려준다 (화면에 그대로 보여 줌)
export function coupChance(
  type: string,
  opts: { leaderId?: Id; partyId?: Id },
  ctx: Context & {
    governanceModifier?: number
    military: Officer[]
    president: { partyId?: Id | null }
    seatShare: (filter: (party: Party) => boolean) => number
  },
) {
  const {
    military,
    president,
    seatShare,
    martial,
    i18n,
    partyById,
    isGovParty,
    support,
  } = ctx
  const militaryDisloyalty = (id?: Id) => disloyalty(military, id)
  const f: Factor[] = []
  const add = (label: string, v: number) => {
    f.push({ label, v: Math.round(v) })
  }

  if (type === 'military' || type === 'counter') {
    const leader = military.find((m) => m.id === opts.leaderId)
    add(i18n('sim.coup.10'), type === 'counter' ? 20 : 15)
    if (leader) {
      add(
        i18n('sim.coup.11', {
          role: leader.name || leader.role,
          loyalty: leader.loyalty,
        }),
        25 * disloyal(leader),
      )
      if (isTopRole(leader)) add(i18n('sim.coup.12', { role: leader.role }), 10)
    }
    add(i18n('sim.coup.13'), 40 * militaryDisloyalty(leader && leader.id))
    if (type === 'military') {
      add(i18n('sim.coup.14'), -25 * seatShare(isGovParty))
      if (martial) add(i18n('sim.coup.15'), -10)
    }
  } else if (type === 'party') {
    const p = partyById(opts.partyId)
    add(i18n('sim.coup.10'), 5)
    if (p) {
      add(
        i18n('sim.coup.16', { name: p.name, support: support(p.id) }),
        0.5 * support(p.id),
      )
      add(i18n('sim.coup.17', { name: p.name }), 20 * seatShare((x) => x === p))
      const aligned = military.filter((m) => String(m.partyId) === String(p.id))
      if (aligned.length)
        add(
          i18n('sim.coup.18', { aligned: aligned.length }),
          Math.min(25, 8 * aligned.length),
        )
      if (isGovParty(p)) add(i18n('sim.coup.19'), 10)
    }
    add(i18n('sim.coup.20'), 20 * militaryDisloyalty())
    add(
      i18n('sim.coup.14'),
      -20 * seatShare((x) => isGovParty(x) && (!p || x !== p)),
    )
  } else if (type === 'self') {
    const pp = partyById(president.partyId)
    add(i18n('sim.coup.10'), 20)
    add(i18n('sim.coup.14'), 35 * seatShare(isGovParty))
    if (pp)
      add(
        i18n('sim.coup.21', { name: pp.name, pp: support(pp.id) }),
        0.3 * support(pp.id),
      )
    add(i18n('sim.coup.22'), 30 * (1 - militaryDisloyalty()))
    if (martial) add(i18n('sim.coup.23'), 10)
  }
  if (ctx.governanceModifier && ['self', 'party', 'counter', 'military'].includes(type)) {
    const direction = type === 'self' ? -1 : 1
    add(i18n('sim.power.control'), direction * ctx.governanceModifier)
  }
  const total = clamp(Math.round(f.reduce((a, x) => a + x.v, 0)), 5, 95)
  return { factors: f, chance: total }
}
export function revChance(
  kind: string,
  partyId: Id | null,
  partners: Party[],
  ctx: Context & {
    parties: Party[]
    partyState: boolean
    junta: boolean
    military?: Officer[]
    isCouncil: () => boolean
    pname: (party: Party) => string
    namesOf: (parties: Party[]) => string
    popShareLed: (ids: Id[] | null) => number | null
    /** Religious groups, for a clerical revolution. */
    clergy?: { organization: number; stance: number } | null
  },
) {
  const {
    parties,
    partyState,
    junta,
    military,
    isCouncil,
    pname,
    namesOf,
    popShareLed,
    martial,
    i18n,
    partyById,
    isGovParty,
    support,
    clergy,
  } = ctx

  const f: Factor[] = []
  const add = (label: string, v: number) => f.push({ label, v: Math.round(v) })

  add(i18n('sim.revolution.3'), 10)
  // Organized clergy who oppose the government carry the revolution; content ones hold it back.
  if (kind === 'clerical')
    add(i18n('sim.theocracy.clergy'), clergy ? -(clergy.stance * clergy.organization) / 125 : 0)
  if (junta) add(i18n('sim.revolution.4'), 20)
  else if (partyState && kind === 'democratic')
    add(isCouncil() ? i18n('sim.revolution.5') : i18n('sim.revolution.6'), 15)
  else {
    const gov = Math.min(
      100,
      parties.filter(isGovParty).reduce((a, p) => a + support(p.id), 0),
    )
    add(i18n('sim.revolution.7', { gov: Math.round(gov) }), (100 - gov) * 0.3)
  }
  if (martial && !junta) add(i18n('sim.core.46'), 10)
  const bannedN = parties.filter((p) => p.status === 'banned').length
  if (bannedN)
    add(i18n('sim.revolution.8', { bannedN }), Math.min(20, bannedN * 4))
  const p = partyById(partyId)
  if (p)
    add(
      i18n('sim.revolution.9', { pname: pname(p), support: support(p.id) }),
      support(p.id) * 0.4,
    )
  else if (kind === 'communist') add(i18n('sim.revolution.10'), -30)
  // 혁명 연합 — 함께 일으키는 정당의 지지율은 주도 정당보다 조금 덜 친다
  if (partners.length) {
    const s = partners.reduce((a, x) => a + support(x.id), 0)
    add(
      i18n('sim.revolution.11', {
        partners: namesOf(partners),
        s: Math.round(s * 10) / 10,
      }),
      s * 0.3,
    )
  }
  const bloc = p ? [p, ...partners] : partners
  const share = popShareLed(bloc.length ? bloc.map((x) => x.id) : null)
  const who =
    bloc.length > 1
      ? i18n('sim.revolution.12')
      : p
        ? pname(p) + i18n('sim.revolution.13')
        : bloc.length
          ? pname(bloc[0]) + i18n('sim.revolution.13')
          : i18n('sim.revolution.14')
  if (share != null)
    add(
      i18n('sim.revolution.15', { who, share: Math.round(share * 100) }),
      share * 20,
    )
  if (military && military.length) {
    const loyal =
      military.reduce((a, m) => a + (Number(m.loyalty) || 0), 0) /
      military.length
    add(
      i18n('sim.revolution.16', { loyal: Math.round(loyal) }),
      -(loyal - 50) * 0.4,
    )
  }
  return {
    factors: f,
    chance: clamp(Math.round(f.reduce((a, x) => a + x.v, 0)), 5, 90),
  }
}
