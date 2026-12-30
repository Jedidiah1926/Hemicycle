import { clamp } from './simulation-math'

export const agencies = [
  'cabinet',
  'assembly',
  'election',
  'audit',
  'court',
  'police',
  'intel',
  'army',
  'local',
  'treasury',
  'statistics',
  'press',
] as const
type Agency = (typeof agencies)[number]
export type Office = {
  level: number
  roll: boolean
  burden: number
  disruption: number
  pending: number
  evidence: number
  finding: 'none' | 'clean' | 'blocked' | 'breach' | 'fixed'
  checked: number
  crisis: boolean
  published: boolean
}
export type Integrity = Record<Agency, Office>
type Context = {
  freedom: number
  independence: number
  censored: boolean
  independent: boolean
}
type Event = {
  id: Agency
  kind:
    | 'confirmed'
    | 'failure'
    | 'opened'
    | 'report'
    | 'clean'
    | 'blocked'
    | 'breach'
    | 'fixed'
  offset: number
}
const score = (v: unknown, fallback = 0) =>
  typeof v === 'number' && Number.isFinite(v) ? clamp(v) : fallback
export function restoreIntegrity(data?: Partial<Integrity>): Integrity {
  return Object.fromEntries(
    agencies.map((id) => {
      const a = data?.[id]
      return [
        id,
        {
          level: score(a?.level, 15),
          roll: a?.roll === true,
          burden: score(a?.burden),
          disruption: Math.ceil(score(a?.disruption)),
          pending: Math.min(14, Math.ceil(score(a?.pending))),
          evidence: score(a?.evidence),
          finding:
            a && ['clean', 'blocked', 'breach', 'fixed'].includes(a.finding)
              ? a.finding
              : 'none',
          checked: Math.ceil(score(a?.checked)),
          crisis: a?.crisis === true,
          published: a?.published === true,
        },
      ]
    }),
  ) as Integrity
}
export function auditOffice(s: Integrity, id: Agency) {
  const a = s[id]
  if (a.pending || a.finding === 'breach') return
  a.pending = 14
  a.evidence = a.roll ? 100 : a.level
}
export function remedyOffice(s: Integrity, id: Agency) {
  const a = s[id]
  if (a.pending || a.finding !== 'breach') return false
  a.level = clamp(a.level - 35)
  a.roll = false
  a.burden = 0
  a.disruption = 0
  a.crisis = false
  a.published = false
  a.finding = 'fixed'
  a.checked = 90
  return true
}
// Apply changes to the save-owned state only on a turn or an explicit action.
export function reviewIntegrity(
  s: Integrity,
  ctx: Context,
  days: number,
): Event[] {
  const events: Event[] = []
  const freedom = ctx.censored ? 0 : score(ctx.freedom, 50)
  const courts = score(ctx.independence, 50)
  const total = Number.isFinite(days) ? clamp(Math.floor(days), 0, 36500) : 0
  let offset = 0
  do {
    const step = offset < total ? 1 : 0
    const quality = clamp(0.55 * (100 - s.audit.level) + 0.45 * courts)
    const investigation = ctx.independent && freedom >= 50 && s.press.level < 60
    for (const id of agencies) {
      const a = s[id]
      const emit = (kind: Event['kind']) => events.push({ id, kind, offset })
      if (a.level >= 70 && !a.crisis) {
        a.crisis = true
        a.published = false
        if (!a.pending && a.finding !== 'breach') auditOffice(s, id)
        a.evidence = Math.max(a.evidence, a.level)
        emit('opened')
      }
      if (a.crisis && !a.published && investigation && id !== 'press') {
        a.published = true
        emit('report')
      }
      if (!step) continue
      a.disruption = Math.max(0, a.disruption - step)
      if (id !== 'election') {
        a.burden = clamp(a.burden + (step * (a.level - 50)) / 30)
        if (a.burden >= 100) {
          a.burden = 0
          a.disruption = 60
          if (id === 'audit') {
            for (const other of agencies) {
              if (s[other].pending)
                s[other].pending = Math.min(14, s[other].pending + 5)
            }
          }
          emit('failure')
        }
      }
      a.checked = Math.max(0, a.checked - step)
      if (a.pending) {
        a.pending = Math.max(0, a.pending - step)
        if (!a.pending) {
          const independentReview =
            id === 'audit' ? courts : Math.max(quality, courts * 0.8)
          a.finding =
            independentReview < 35
              ? 'blocked'
              : a.evidence >= 50
                ? 'breach'
                : 'clean'
          a.checked = a.finding === 'blocked' ? 0 : 90
          events.push({ id, kind: a.finding, offset: offset + step })
          if (a.roll && a.finding === 'breach')
            events.push({ id, kind: 'confirmed', offset: offset + step })
        }
      }
      const oversight =
        (id === 'audit' ? courts : quality) * 0.65 + freedom * 0.35
      const drift = (50 - oversight) / 60 + (ctx.censored ? 0.25 : 0)
      a.level = clamp(a.level + (step * drift) / 30)
    }
    if (!step) break
    offset += step
  } while (offset <= total)
  return events
}
export function institutionalEffects(s?: Integrity) {
  const risk = (id: Agency) => (s ? (100 - efficiency(s[id])) / 100 : 0)
  const hidden = (id: Agency) =>
    s?.[id].checked || s?.[id].published ? 0 : risk(id)
  return {
    administration:
      6 * risk('cabinet') + 5 * risk('treasury') + 4 * risk('local'),
    legitimacy:
      4 * risk('assembly') +
      3 * risk('election') +
      4 * risk('court') +
      (s?.election.crisis ? 6 : 0),
    coercion: 5 * risk('police') + 5 * risk('army'),
    information:
      6 * risk('intel') +
      6 * risk('statistics') +
      4 * risk('press') +
      4 * risk('audit'),
    bias: hidden('cabinet') * 10,
    military: hidden('army') * 18,
    growth: hidden('statistics') * 3,
    verified: (id: Agency) => !!(s?.[id].checked || s?.[id].published),
  }
}

export function efficiency(a: Office) {
  return clamp(100 - Math.max(0, a.level - 15) - (a.disruption ? 15 : 0))
}
export function electionIncident(a: Office, random: () => number) {
  if (a.level < 40) return
  const risk = (100 - efficiency(a)) / 100
  if (random() >= risk) return
  const kind = a.level >= 70 && random() < risk * 0.5 ? 'roll' : 'shortage'
  // An administrative failure can affect capacity without changing party preferences.
  const loss = Math.max(1, Math.round(risk * (kind === 'roll' ? 4 : 8)))
  return { kind, loss }
}
