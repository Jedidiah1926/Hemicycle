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
const durations = { investigation: 21, indictment: 7, trial: 30, conviction: 7 }
type Stage = keyof typeof durations
type CaseFile = { stage: Stage; days: number; proof: number }
export const partners: Record<Agency, Agency> = {
  cabinet:'treasury', treasury:'cabinet', assembly:'local', local:'assembly',
  election:'statistics', statistics:'election', audit:'court', court:'audit',
  police:'intel', intel:'police', army:'press', press:'army',
}
export type Office = {
  ties: number
  tip: number
  budget: number
  coverage?: number
  staff: number
  expertise: number
  cases: CaseFile[]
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
    | Stage | 'declined' | 'acquitted' | 'dismissal' | 'suspension'
    | 'collusion' | 'whistle' | 'confirmed'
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
          ties: Math.floor(score(a?.ties)),
          tip: Math.floor(score(a?.tip)),
          budget: score(a?.budget, 100),
          staff: score(a?.staff, 100),
          expertise: score(a?.expertise, 100),
          cases: Array.isArray(a?.cases) ? a.cases
            .filter(c => c && Object.hasOwn(durations, c.stage))
            .map(c => ({stage:c.stage, proof:score(c.proof),
              days:Math.max(1, Math.min(durations[c.stage], Math.ceil(score(c.days))))}))
            : a?.finding === 'breach' ? [{stage:'investigation', days:21, proof:score(a.evidence)}] : [],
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
// Proof is retained independently of administrative remediation.
function advanceCases(a: Office, police: number, justice: number, emit: (kind: Event['kind']) => void) {
  if (!a.cases.length) return
  a.cases = a.cases.filter(c => {
    if (--c.days > 0) return true
    switch (c.stage) {
      case 'investigation':
        c.proof = c.proof * 0.75 + police * 0.25
        if (c.proof < 60) { emit('declined'); return false }
        c.stage = 'indictment'
        break
      case 'indictment':
        c.stage = 'trial'
        break
      case 'trial':
        if (c.proof * 0.75 + justice * 0.25 < 70) { emit('acquitted'); return false }
        c.stage = 'conviction'
        break
      case 'conviction': {
        const severe = c.proof >= 85
        a.level = clamp(a.level - (severe ? 20 : 10))
        if (severe) a.staff = clamp(a.staff - 5)
        else a.disruption = Math.max(a.disruption, 14)
        emit(severe ? 'dismissal' : 'suspension')
        return false
      }
    }
    c.days = durations[c.stage]
    emit(c.stage)
    return true
  })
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
    const police = efficiency(s.police)
    const justice = (courts + efficiency(s.court)) / 2
    const investigation = ctx.independent && freedom >= 50 && s.press.level < 60
    // Each pair shares one clock. A protected disclosure breaks the cover-up.
    if (step) for (const id of agencies) {
      const other = partners[id]
      if (id > other) continue
      const a = s[id], b = s[other]
      const prev = a.ties
      a.ties = b.ties = Math.min(60, clamp(prev + (Math.min(a.level,b.level)>=55 ? 1 : -2)))
      if (a.ties < 30) { a.tip = b.tip = 0; continue }
      if (prev < 30) events.push({id,kind:'collusion',offset:offset+1})
      a.level = clamp(a.level+0.05)
      b.level = clamp(b.level+0.05)
      a.tip = b.tip = clamp(a.tip + (investigation ? 3 : courts >= 60 ? 1 : 0))
      if (a.tip >= 100) {
        for (const target of [id,other]) {
          const office = s[target]
          office.ties = office.tip = 0
          auditOffice(s,target)
          if (office.pending) office.evidence = clamp(Math.max(office.level,office.evidence)+15)
          events.push({id:target,kind:'whistle',offset:offset+1})
        }
      }
    }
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
        a.burden = clamp(a.burden + (step * (a.level + shortage(a)*0.5 - 50)) / 30)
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
      advanceCases(a, police, justice, kind => events.push({id, kind, offset:offset+1}))
      if (a.pending) {
        a.pending = Math.max(0, a.pending - step)
        if (!a.pending) {
          const independentReview =
            id === 'audit' ? courts : Math.max(quality, courts * 0.8)
          a.finding =
            independentReview - (a.ties >= 30 ? 25 : 0) < 35
              ? 'blocked'
              : a.evidence >= 50
                ? 'breach'
                : 'clean'
          a.checked = a.finding === 'blocked' ? 0 : 90
          events.push({ id, kind: a.finding, offset: offset + step })
          if (a.finding === 'breach') {
            a.cases.push({stage:'investigation', days:durations.investigation, proof:a.evidence})
            events.push({id,kind:'investigation',offset:offset+step})
          }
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

function shortage(a: Office) {
  return (100-(a.coverage??a.budget))*0.3 + (100-a.staff)*0.4 + (100-a.expertise)*0.3
}
export function efficiency(a: Office) {
  return clamp(100 - shortage(a) - Math.max(0, a.level - 15) - (a.disruption ? 15 : 0))
}
export function electionIncident(a: Office, random: () => number, independence=75) {
  if (a.level < 40 && shortage(a) < 25) return
  const risk = (100 - efficiency(a)) / 100
  if (random() >= risk) return
  const kind = a.level >= 70 && random() < risk * (0.5 + (75-independence)/200) ? 'roll' : 'shortage'
  // An administrative failure can affect capacity without changing party preferences.
  const loss = Math.max(1, Math.round(risk * (kind === 'roll' ? 4 : 8)))
  return { kind, loss }
}
