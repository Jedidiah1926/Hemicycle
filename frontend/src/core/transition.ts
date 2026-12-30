import type { governance } from './governance'
import type { Model } from './power-model'
import { clamp } from './simulation-math'

type Government = ReturnType<typeof governance>
type Group = Government['groups'][number]
type Leader = {
  name: string
  ageDays: number
  term: number
  generation: number
  bias: number
}
const phases = ['stable', 'contest', 'plot', 'war', 'vacant'] as const
type Phase = (typeof phases)[number]
export type Transition = {
  leaders: Record<string, Leader>
  phase: Phase
  days: number
  stress: number
  balance: number
  nominee: string
  incumbent: string
  cooldown: number
  history: { key: number; kind: string; actor: string }[]
}
const integer = (n: unknown, max: number, base = 0) =>
  typeof n === 'number' && Number.isFinite(n)
    ? Math.floor(clamp(n, 0, max))
    : base
const text = (s: unknown) => (typeof s === 'string' ? s.slice(0, 100) : '')
export function restoreTransition(raw?: Partial<Transition>): Transition {
  const leaders: Record<string, Leader> = {}
  for (const [id, l] of Object.entries(raw?.leaders || {})) {
    if (!/^[a-z]+$/.test(id) || !l || id === 'constructor') continue
    leaders[id] = {
      name: text(l.name),
      ageDays: integer(l.ageDays, 36500, 50 * 365),
      generation: integer(l.generation, 9999, 1) || 1,
      term: integer(l.term, 36500),
      bias: clamp(Number(l.bias) || 0, -15, 15),
    }
  }
  return {
    leaders,
    phase: phases.find((p) => p === raw?.phase) ?? 'stable',
    days: integer(raw?.days, 365),
    stress: integer(raw?.stress, 100),
    balance: integer(raw?.balance, 100, 50),
    nominee: text(raw?.nominee),
    incumbent: text(raw?.incumbent),
    cooldown: integer(raw?.cooldown, 365),
    history: Array.isArray(raw?.history)
      ? raw.history
          .filter(
            (e) =>
              e &&
              Number.isFinite(e.key) &&
              typeof e.kind === 'string' &&
              typeof e.actor === 'string',
          )
          .slice(0, 40)
      : [],
  }
}
export function leaderFor(s: Transition, g: Group): Leader {
  const seed = Array.from(g.id).reduce((n, c) => n + c.charCodeAt(0), 0)
  return (
    s.leaders[g.id] ?? {
      name: '',
      ageDays: (45 + (seed % 23)) * 365,
      generation: 1,
      term: 0,
      bias: 0,
    }
  )
}
export function replaceLeader(s: Transition, g: Group) {
  const prev = leaderFor(s, g)
  s.leaders[g.id] = {
    name: '',
    generation: prev.generation + 1,
    term: 0,
    ageDays: (35 + ((prev.generation * 7 + g.id.length) % 16)) * 365,
    bias: g.politics.hard >= 50 ? -12 : g.satisfaction >= 50 ? 8 : -5,
  }
}
// Constituencies eligible to compete for executive succession, in order of precedence.
export const successionRules = {
  party: ['ruling', 'bureau', 'intel'],
  junta: ['army', 'police', 'intel'],
  personal: ['insiders', 'intel', 'ruling', 'army'],
  theocracy: ['religion', 'court', 'ruling'],
  absolute: ['royal', 'army', 'religion'],
} as const
export function maintenance(
  model: Model,
  pillars: { id: string; backing: number }[],
) {
  const rule = successionRules[model as keyof typeof successionRules]
  if (!rule) return { anchor: '', deficit: 0 }
  const backing = (id: string) =>
    pillars.find((p) => p.id === id)?.backing ?? 50
  const anchor = rule[0]
  const base = backing(anchor)
  const strength =
    model === 'personal'
      ? Math.min(base, backing('intel'))
      : model === 'junta'
        ? 0.75 * base + 0.25 * backing('police')
        : model === 'party'
          ? 0.6 * base + 0.4 * backing('bureau')
          : model === 'theocracy'
            ? 0.7 * base + 0.3 * backing('court')
            : 0.65 * base + 0.35 * backing('army')
  return { anchor, deficit: Math.max(0, 50 - strength) }
}
export function contenders(s: Transition, g: Government) {
  const rule = successionRules[g.model as keyof typeof successionRules]
  if (!rule) return []
  return g.groups
    .filter((a) => a.active && rule.some((id) => id === a.id))
    .map((a) => {
      const l = leaderFor(s, a)
      const nomination =
        s.nominee === a.id ? (g.model === 'personal' ? 24 : 12) : 0
      const strength =
        a.influence * 0.25 +
        a.organization * 0.3 +
        a.legitimacy * 0.2 +
        a.loyalty * 0.15 +
        Math.min(10, l.term / 365) +
        (a.id === rule[0] ? 12 : 0) +
        nomination
      return { id: a.id, score: Math.round(strength) }
    })
    .sort((a, b) => b.score - a.score)
}
type Emit = (kind: string, id: string, offset: number) => void
export function advanceTransition(
  s: Transition,
  g: Government,
  days: number,
  emit: Emit,
) {
  const active = g.groups.filter((a) => a.active)
  const army = active.find((a) => a.id === 'army')!
  const rebels = active.filter((a) => a.politics.result === 'revolt')
  const risk = g.maintenance.deficit + g.costs.succession
  for (let day = 1; day <= integer(days, 36500); day++) {
    for (const a of active) {
      const l = (s.leaders[a.id] ??= leaderFor(s, a))
      l.ageDays++
      l.term++
      if (l.ageDays >= 75 * 365 || l.term >= 12 * 365) {
        replaceLeader(s, a)
        if (s.nominee === a.id) s.nominee = ''
        emit('retire', a.id, day)
      }
    }
    if (s.phase === 'vacant') continue
    if (s.cooldown > 0) {
      s.cooldown--
      continue
    }
    if (s.phase === 'stable') {
      // Loss of public approval alone cannot start an armed conflict.
      const armedSplit =
        rebels.length >= 2 ||
        (army.loyalty < 22 && g.legitimacy < 38 && army.organization >= 50)
      const danger =
        armedSplit ||
        (g.maintenance.anchor !== '' && (g.control < 28 || risk >= 30))
      s.stress = clamp(s.stress + (danger ? 1 : -2))
      if (s.stress < 45) continue
      s.phase = armedSplit ? 'plot' : 'contest'
      s.balance = 50
      s.days = s.phase === 'plot' ? 10 : 30
      emit(s.phase, '', day)
      continue
    }
    s.days = Math.max(0, s.days - 1)
    if (s.phase === 'war') {
      s.balance = clamp(
        s.balance +
          Math.round(
            (g.coercion +
              g.legitimacy +
              g.administration -
              135 -
              rebels.length * 12) /
              30,
          ),
      )
      if (s.days % 15 === 0) emit('attrition', '', day)
      if (s.days && s.balance > 0 && s.balance < 100) continue
    } else if (s.days) continue
    let outcome = 'survived',
      winner = ''
    if (s.phase === 'contest') {
      const ranks = contenders(s, g)
      if (!ranks.length) outcome = 'cancelled'
      else if (
        ranks[1] &&
        ranks[0].score - ranks[1].score < 8 + g.costs.succession / 3 &&
        g.control < 50
      ) {
        s.phase = 'plot'
        s.days = 10
        emit('plot', '', day)
        continue
      } else {
        outcome = 'transfer'
        winner = ranks[0].id
      }
    } else if (s.phase === 'plot') {
      const force = army.organization * 0.45 + (100 - army.loyalty) * 0.55
      const defence =
        g.control * 0.5 + g.legitimacy * 0.3 + g.administration * 0.2
      if (force > defence + 25 && rebels.length < 2) {
        outcome = 'takeover'
        winner = 'army'
      } else if (force >= defence - 10 || rebels.length >= 2) {
        s.phase = 'war'
        s.days = 90
        s.balance = 50
        emit('war', '', day)
        continue
      } else outcome = 'foiled'
    } else if (s.balance < 50) outcome = 'collapse'
    s.phase = outcome === 'collapse' ? 'vacant' : 'stable'
    s.days = 0
    s.cooldown = 180
    s.stress = 0
    s.nominee = ''
    emit(outcome, winner, day)
  }
}
