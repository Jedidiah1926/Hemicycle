import { clamp } from '../simulation-math'
import { dependence } from './trade'
import {
  adjacent, applyImpact, closeness, country as makeCountry, distance, draw, emit,
  key, logistic, might, trait,
} from './state'
import type { Id, Impact, Relation, World, WorldEvent } from './types'
import { inForce } from './treaties'
import { lordOf, right } from './dependency'

/** What the present state of two countries implies, before any history. */
export function target(w: World, a: Id, b: Id) {
  const x = w.countries[a], y = w.countries[b]
  const close = closeness(x, y)
  const bloc = Number(!!x.bloc && x.bloc === y.bloc)
  const rival = Number(!!x.bloc && !!y.bloc && x.bloc !== y.bloc)
  const pacts = inForce(w, a, b)
  const has = (c: string) => pacts.some((t) => t.clauses.some((k) => k === c))
  const share = might(y) / (might(x) + might(y))
  const near = adjacent(x, y) ? 1 : clamp(1 - distance(x, y) / 0.8, 0, 1) * 0.6
  const manual = w.relations[key(a, b)]?.manual || ''
  const hostile = Number(manual === 'hostile') + 2 * Number(manual === 'war')
  const secure = Number(has('defense') || has('offense')) + 0.5 * Number(has('nonaggression'))
  const trade = dependence(w, a, b)
  return {
    trust: clamp(28 + 0.3 * close + 10 * bloc + 14 * secure + 0.12 * trade +
      16 * Number(manual === 'ally') - 24 * hostile),
    affinity: clamp(-25 + 0.5 * close + 14 * bloc - 12 * rival + 0.2 * trade +
      25 * Number(manual === 'ally') - 45 * hostile, -100, 100),
    threat: clamp(100 * logistic(-3.1 + 3 * share + 1.1 * near + (50 - close) / 28 -
      1.3 * secure - 0.8 * bloc + 1.6 * hostile)),
    tension: clamp(8 + 0.42 * (100 - close) * (0.3 + 0.7 * near) + 10 * rival - 10 * secure - 0.1 * trade + 32 * hostile),
    influence: clamp(55 * share + 0.4 * dependence(w, a, b) - 14),
    credit: clamp(50 + 0.2 * (trait(y, 'democracy') - 50) + 0.2 * (trait(y, 'stability') - 50)),
  }
}
const measures = ['trust', 'affinity', 'threat', 'tension', 'influence', 'credit'] as const
type Shift = Partial<Record<(typeof measures)[number], number>>
const round = (v: number) => Math.round(v * 100) / 100

/** Read a directed relation. Unvisited pairs are derived and not stored. */
export function relation(w: World, a: Id, b: Id): Relation {
  const stored = w.relations[key(a, b)]
  if (stored) return stored
  const t = target(w, a, b)
  const out = { recognized: true, embassy: t.affinity > -20, severed: false, manual: '' as const, events: [], ...t }
  for (const m of measures) out[m] = round(out[m])
  return out
}
export function touch(w: World, a: Id, b: Id) {
  return w.relations[key(a, b)] ??= relation(w, a, b)
}
export function shift(w: World, a: Id, b: Id, change: Shift) {
  if (a === b || !w.countries[a] || !w.countries[b]) return
  const r = touch(w, a, b)
  for (const m of measures) if (change[m])
    r[m] = round(clamp(r[m] + change[m]!, m === 'affinity' ? -100 : 0, 100))
}
export function note(w: World, a: Id, b: Id, kind: string, by = a) {
  for (const [x, y] of [[a, b], [b, a]]) {
    const r = touch(w, x, y)
    r.events.unshift({ month: w.month, kind, by })
    if (r.events.length > 24) r.events.length = 24
  }
}
export function tied(w: World, a: Id, b: Id) {
  const x = relation(w, a, b), y = relation(w, b, a)
  return x.recognized && y.recognized && !x.severed && !y.severed
}
/** Move stored relations toward the level their current state supports. */
export function settle(w: World) {
  for (const k of Object.keys(w.relations)) {
    const [a, b] = k.split('>'), r = w.relations[k], t = target(w, a, b)
    for (const m of measures) {
      const rate = m === 'credit' ? 0.015 : m === 'tension' || m === 'threat' ? 0.03 : 0.035
      r[m] = round(r[m] + (t[m] - r[m]) * rate)
    }
  }
}

type Kind = 'consent' | 'free' | 'demand'
interface Action {
  kind: Kind
  /** One-off cost, percent of the actor's yearly output. */
  cost: number
  bias: number
  /** Weights of trust, affinity, dependence, threat and domestic strength. */
  w: [number, number, number, number, number]
  done: Shift
  actor?: Shift
  refused?: Shift
  impact?: Partial<Impact>
}
// Coefficients are scenario assumptions. Only the variables and signs are
// motivated by the literature listed in docs/evidence/INTERNATIONAL_EVIDENCE.md.
export const actions = {
  establish: { kind: 'consent', cost: 0, bias: 0.4, w: [1.2, 1.4, 0.6, -0.3, 0], done: { trust: 6, affinity: 6, tension: -4 } },
  sever: { kind: 'free', cost: 0, bias: 0, w: [0, 0, 0, 0, 0], done: { trust: -22, affinity: -25, tension: 16, influence: -12 }, impact: { business: -3, opposition: 1 } },
  recognize: { kind: 'free', cost: 0, bias: 0, w: [0, 0, 0, 0, 0], done: { trust: 12, affinity: 16, tension: -5, influence: 3 } },
  unrecognize: { kind: 'free', cost: 0, bias: 0, w: [0, 0, 0, 0, 0], done: { trust: -30, affinity: -35, tension: 20, influence: -10 }, impact: { business: -2, opposition: 1 } },
  embassy: { kind: 'consent', cost: 0.01, bias: 1, w: [1, 1.2, 0.5, -0.2, 0], done: { trust: 5, affinity: 4, influence: 2 } },
  closeEmbassy: { kind: 'free', cost: 0, bias: 0, w: [0, 0, 0, 0, 0], done: { trust: -8, affinity: -9, tension: 5, influence: -4 } },
  summit: { kind: 'consent', cost: 0.01, bias: 0.2, w: [1.3, 1.2, 0.8, 0.2, 0.2], done: { trust: 7, affinity: 6, tension: -7 }, actor: { trust: 4, affinity: 4 }, refused: { affinity: -2 }, impact: { approval: 0.4 } },
  protest: { kind: 'free', cost: 0, bias: 0, w: [0, 0, 0, 0, 0], done: { affinity: -5, tension: 4, trust: -2 }, impact: { approval: 0.2 } },
  support: { kind: 'free', cost: 0, bias: 0, w: [0, 0, 0, 0, 0], done: { trust: 4, affinity: 8, influence: 1 } },
  aid: { kind: 'consent', cost: 0.12, bias: 1.8, w: [0.5, 0.7, 0.4, -0.8, -0.3], done: { trust: 6, affinity: 9, influence: 6 }, impact: { approval: -0.2, business: 1 } },
  relief: { kind: 'consent', cost: 0.04, bias: 2.4, w: [0.4, 0.5, 0.2, -0.5, -0.4], done: { trust: 5, affinity: 8, tension: -2 }, impact: { civic: 2 } },
  arms: { kind: 'consent', cost: 0.15, bias: 0.6, w: [1.4, 1, 0.6, -1, -0.2], done: { trust: 8, affinity: 7, influence: 8 }, impact: { army: 2, civic: -2 } },
  mediate: { kind: 'consent', cost: 0.02, bias: -0.3, w: [1.6, 0.6, 0.5, -0.4, -0.2], done: { trust: 4, influence: 4 }, impact: { civic: 1 } },
  ultimatum: { kind: 'demand', cost: 0.02, bias: -2.4, w: [-0.4, -0.2, 1.4, 1.9, -1.1], done: { trust: -18, affinity: -22, tension: 6, threat: 12, influence: 7 }, refused: { trust: -20, affinity: -24, tension: 26, threat: 14 }, impact: { army: 1, civic: -3 } },
  improve: { kind: 'consent', cost: 0.01, bias: 0.1, w: [0.8, 0.7, 1, 0.5, 0], done: { trust: 9, affinity: 9, tension: -12 }, actor: { trust: 5, affinity: 5, tension: -8 }, refused: { affinity: -2 } },
} satisfies Record<string, Action>
export type ActionId = keyof typeof actions
export const actionIds = Object.keys(actions) as ActionId[]

export function obstacle(w: World, id: ActionId, actor: Id, goal: Id, third?: Id): string {
  if (!w.countries[actor] || !w.countries[goal] || actor === goal) return 'country'
  const r = relation(w, actor, goal), open = tied(w, actor, goal)
  if (right(w, actor, 'diplomacy') < 35 && lordOf(w, actor) !== goal && id !== 'protest') return 'rights'
  if (id === 'recognize') return r.recognized ? 'already' : ''
  if (id === 'unrecognize') return r.recognized ? '' : 'already'
  if (!r.recognized && !['protest', 'ultimatum'].includes(id)) return 'recognition'
  if (id === 'establish') return open ? 'already' : relation(w, goal, actor).recognized ? '' : 'recognition'
  if (id === 'sever') return r.severed ? 'already' : ''
  if (id === 'embassy') return r.embassy ? 'already' : open ? '' : 'closed'
  if (id === 'closeEmbassy') return r.embassy ? '' : 'already'
  if (id === 'mediate') {
    if (!third || !w.countries[third] || [actor, goal].includes(third)) return 'third'
    return relation(w, goal, third).tension < 15 ? 'calm' : open ? '' : 'closed'
  }
  return open || ['protest', 'support', 'relief', 'ultimatum'].includes(id) ? '' : 'closed'
}

/** Reaction function shared by every country, with its contributions. */
export function response(w: World, id: ActionId, actor: Id, goal: Id) {
  const a: Action = actions[id], r = relation(w, goal, actor), c = w.countries[goal]
  const values = [
    ['trust', (r.trust - 45) / 25],
    ['affinity', r.affinity / 45],
    ['dependence', dependence(w, goal, actor) / 40],
    ['threat', (r.threat - 45) / 30],
    ['domestic', (trait(c, 'approval') + trait(c, 'stability') - 100) / 45],
  ] as const
  const parts = [
    { key: 'base', value: a.bias },
    ...values.map(([k, v], i) => ({ key: k as string, value: v * a.w[i] })),
    { key: 'tension', value: a.kind === 'demand' ? 0 : -Math.max(0, r.tension - 35) / 30 },
  ]
  return { p: a.kind === 'free' ? 1 : logistic(parts.reduce((n, x) => n + x.value, 0)), parts }
}

export interface Outcome { ok: boolean; reason?: string; accepted?: boolean; p?: number; cost: number; event?: WorldEvent }
export function perform(w: World, id: ActionId, actor: Id, goal: Id, third?: Id, out?: WorldEvent[]): Outcome {
  const reason = obstacle(w, id, actor, goal, third)
  if (reason) return { ok: false, reason, cost: 0 }
  const a: Action = actions[id]
  let { p } = response(w, id, actor, goal)
  if (id === 'mediate') p *= response(w, id, actor, third!).p
  const accepted = a.kind === 'free' || draw(w) < p
  const r = touch(w, actor, goal), back = touch(w, goal, actor)
  if (accepted) {
    shift(w, goal, actor, a.done)
    if (a.actor) shift(w, actor, goal, a.actor)
    if (id === 'establish') r.severed = back.severed = false
    if (id === 'recognize') r.recognized = true
    if (id === 'unrecognize') { r.recognized = r.embassy = false }
    if (id === 'sever') { r.severed = true; r.embassy = back.embassy = false }
    if (id === 'embassy') r.embassy = true
    if (id === 'closeEmbassy') r.embassy = false
    if (id === 'arms') {
      const x = w.countries[goal].profile
      x.military = clamp((x.military ?? 50) + 1)
    }
    if (id === 'aid' || id === 'relief') applyImpact(w, goal, { approval: 0.6 })
    if (id === 'mediate') {
      for (const [x, y] of [[goal, third!], [third!, goal]])
        shift(w, x, y, { tension: -14, affinity: 5, trust: 3 })
      shift(w, third!, actor, a.done)
    }
    if (['sever', 'unrecognize'].includes(id)) shift(w, actor, goal, { trust: -8, affinity: -10, tension: 8 })
    if (id === 'ultimatum') applyImpact(w, goal, { approval: -4, army: -3 })
  } else {
    if (a.refused) shift(w, goal, actor, a.refused)
    if (id === 'ultimatum') {
      shift(w, actor, goal, { tension: 22, affinity: -14 })
      applyImpact(w, goal, { approval: 2 })
    }
  }
  const failed = !accepted
  const impact = failed
    ? { approval: id === 'ultimatum' ? -1.5 : id === 'summit' ? -0.5 : 0, opposition: id === 'ultimatum' ? 1.2 : 0.3 }
    : a.impact
  note(w, actor, goal, id + (failed ? ':refused' : ''))
  const event = emit(w, { kind: 'action', how: failed ? 'refused' : 'accepted', actor, target: goal, detail: id, impact }, out)
  return { ok: true, accepted, p, cost: a.cost, event }
}

/** Countries an actor actually deals with. This bounds the work per month. */
export function salient(w: World, id: Id, limit = 8): Id[] {
  const c = w.countries[id], score: Record<Id, number> = {}
  const add = (k: Id, v: number) => { if (k !== id && w.countries[k]) score[k] = (score[k] ?? 0) + v }
  for (const n of c.neighbors) add(n, 3)
  for (const rows of Object.values(w.market.flows[id] ?? {}))
    for (const [k, q] of rows) add(k, Math.min(2, 60 * q / c.profile.gdp))
  for (const t of w.treaties) if (t.parties.includes(id)) for (const p of t.parties) add(p, 1.5)
  for (const d of w.dependencies) if (d.lord === id || d.subject === id) add(d.lord === id ? d.subject : d.lord, 4)
  for (const s of w.sanctions) if (s.target === id) s.senders.forEach((k) => add(k, 2))
  add(w.home, 0.4)
  return Object.entries(score).sort((a, b) => b[1] - a[1]).slice(0, limit).map(([k]) => k)
}
/** Whole-pair label used by older screens and by the war interface. */
export function status(w: World, a: Id, b: Id): Relation['manual'] | 'overlord' | 'subject' {
  if (lordOf(w, a) === b) return 'overlord'
  if (lordOf(w, b) === a) return 'subject'
  const manual = w.relations[key(a, b)]?.manual
  if (manual === 'war' || manual === 'hostile') return manual
  if (inForce(w, a, b).some((t) => t.clauses.includes('defense') || t.clauses.includes('offense'))) return 'ally'
  if (manual) return manual
  const r = w.relations[key(a, b)]
  return r && (r.tension >= 70 || (r.severed && r.affinity < -40)) ? 'hostile' : ''
}
export { makeCountry }
