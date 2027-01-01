// Directed network of relations between power groups. R[i][j] is what i holds
// towards j, so it need not equal R[j][i]. Seven dimensions are remembered from
// day to day; the other six follow from the structure of the state (structure.ts).
import { profiles, type Id } from '../power-groups'
import { clamp } from '../simulation-math'

/** A power group, or 'leader': whoever heads the government. */
export type NodeId = Id | 'leader'
/** Fixed order. Screens place nodes by it, and decisions are spread over the month by it. */
export const nodes: NodeId[] = ['leader', ...profiles.map((p) => p[0])]
const known = new Set<string>(nodes)
export const isNode = (id: unknown): id is NodeId => typeof id === 'string' && known.has(id)

/** What i holds towards j, 0-100. `kept` and `broken` are the memories of cooperation and betrayal. */
export const stored = ['trust', 'fear', 'hostility', 'collusion', 'sharing', 'kept', 'broken'] as const
/** Read from the structure of the state every time, never saved. */
export const derived = ['interest', 'ideology', 'economic', 'personnel', 'rivalry', 'leverage'] as const
export type Stored = (typeof stored)[number]
export type Derived = (typeof derived)[number]
export type Dimension = Stored | Derived
export const dimensions: readonly Dimension[] = [...stored, ...derived]

export type Actor = {
  id: NodeId
  influence: number
  organization: number
  satisfaction: number
  /** Share of the hard faction, 5-95. */
  hard: number
}
/** State of the country. Anything missing counts as the middle of its range. */
export type Climate = {
  freedom?: number
  censorship?: boolean
  independence?: number
  martial?: boolean
  tension?: number
  coercion?: number
  information?: number
  /** How well the audit office works, 0-100. */
  audit?: number
  /** 0 fully planned, 1 fully market. */
  market?: number
  /** 0 collegial, 1 one-man rule. */
  personal?: number
  /** Local offices are filled locally. */
  autonomy?: boolean
  /** Left -1 to right 1. */
  ruling?: number
  opposition?: number
  /** Dependence of the regime on each constituency, in percent. */
  pillars?: { id: string; weight: number; backing: number }[]
  /** How well each interest in power-groups.ts is served, 0-100. */
  signals?: Record<string, number>
}
export type PactKind = 'formal' | 'informal' | 'issue' | 'front' | 'balance'
export type Pact = {
  id: number
  kind: PactKind
  members: NodeId[]
  age: number
  /** Days until it lapses, 0 for no term. */
  left: number
  /** The common enemy of a front. */
  target?: NodeId
}
/** An edge as saved: the seven stored dimensions in the order of `stored`. */
export type Edge = number[]
export type Network = {
  version: 1
  clock: number
  leader: string
  edges: Record<string, Edge>
  pacts: Pact[]
  serial: number
  /** Days of declared neutrality left. */
  neutral: Partial<Record<NodeId, number>>
  /** Days since the group withdrew its support from the leader. */
  withdrawn: Partial<Record<NodeId, number>>
  /** Organization lost to reprisals, in points. */
  damage: Partial<Record<NodeId, number>>
  /** Days before i may retaliate against j again. */
  grudges: Record<string, number>
  /** Collusive pairs that have crossed the illicit line, 'a|b'. 1 once it has been exposed. */
  graft: Record<string, 0 | 1>
  terror: number
  talent: number
  hidden: number
  /** Days before the leader can intervene again. */
  rest: number
  /** Monthly net relation of each edge, newest last. */
  past: Record<string, number[]>
}
export type NetworkEvent = {
  kind: string
  a: NodeId
  b?: NodeId
  /** Days into the period just played. */
  offset: number
  /** What drove it, strongest first: names of `explain` parts. */
  why?: string[]
  members?: NodeId[]
  target?: NodeId
}
export type Input = { actors: Actor[]; climate: Climate; leader?: string }

export const key = (a: string, b: string) => a + '>' + b
export const pairKey = (a: string, b: string) => [a, b].sort().join('|')
/** Net relation of an edge, -100 to 100. */
export const net = (e: Edge | undefined) => (e ? e[0] - e[2] : 0)
export const fine = (n: number) => Math.round(n * 1000) / 1000
export const MONTH = 30
export const ILLICIT = 55
export const GREY = 35
/** Talent at which public service runs as the other systems already assume. */
export const TALENT = 75
export const HISTORY = 12

export const fresh = (): Network => ({
  version: 1, clock: 0, leader: '', edges: {}, pacts: [], serial: 0, neutral: {}, withdrawn: {},
  damage: {}, grudges: {}, graft: {}, terror: 0, talent: TALENT, hidden: 0, rest: 0, past: {},
})
const score = (v: unknown, base = 0, max = 100) =>
  typeof v === 'number' && Number.isFinite(v) ? clamp(v, 0, max) : base
const record = (v: unknown) =>
  v && typeof v === 'object' && !Array.isArray(v) ? Object.entries(v as Record<string, unknown>) : []
const isPair = (k: string, mark: string) => {
  const ids = k.split(mark)
  return ids.length === 2 && ids[0] !== ids[1] && ids.every(isNode)
}
const kinds: PactKind[] = ['formal', 'informal', 'issue', 'front', 'balance']

/** Accepts anything a save may hold: a missing field, an older shape or damaged numbers. */
export function restoreNetwork(raw?: unknown): Network {
  const s = (raw && typeof raw === 'object' ? raw : {}) as Partial<Network>
  const out = fresh()
  for (const [k, e] of record(s.edges))
    if (isPair(k, '>') && Array.isArray(e)) out.edges[k] = stored.map((_, i) => score(e[i], i === 0 ? 50 : 0))
  const counters = (v: unknown, max: number) =>
    Object.fromEntries(record(v).filter(([k]) => isNode(k)).map(([k, n]) => [k, score(n, 0, max)]))
  out.clock = Math.floor(score(s.clock, 0, 1e7))
  out.leader = typeof s.leader === 'string' ? s.leader.slice(0, 120) : ''
  out.neutral = counters(s.neutral, 366)
  out.withdrawn = counters(s.withdrawn, 36500)
  out.damage = counters(s.damage, 40)
  for (const [k, n] of record(s.grudges)) if (isPair(k, '>')) out.grudges[k] = score(n, 0, 366)
  for (const [k, n] of record(s.graft)) if (isPair(k, '|')) out.graft[k] = n === 1 ? 1 : 0
  for (const [k, l] of record(s.past))
    if (isPair(k, '>') && Array.isArray(l))
      out.past[k] = l.filter((n) => Number.isFinite(n)).map((n) => clamp(n, -100, 100)).slice(-HISTORY)
  out.serial = Math.floor(score(s.serial, 0, 1e9))
  const used = new Set<number>()
  for (const p of Array.isArray(s.pacts) ? s.pacts : []) {
    const members = [...new Set(Array.isArray(p?.members) ? p.members.filter(isNode) : [])].slice(0, 4)
    if (members.length < 2 || !kinds.includes(p.kind)) continue
    const id = Number.isInteger(p.id) && p.id > 0 && p.id <= out.serial && !used.has(p.id) ? p.id : ++out.serial
    used.add(id)
    out.pacts.push({
      id, kind: p.kind, members, age: score(p.age, 0, 36500), left: score(p.left, 0, 3650),
      ...(isNode(p.target) && !members.includes(p.target) ? { target: p.target } : {}),
    })
  }
  out.terror = score(s.terror)
  out.hidden = score(s.hidden)
  out.talent = score(s.talent, TALENT)
  out.rest = Math.ceil(score(s.rest, 0, 366))
  return out
}
export const pactsOf = (s: Network, id: string) => s.pacts.filter((p) => p.members.includes(id as NodeId))
export const bonds: Record<PactKind, number> = { formal: 1, informal: 0.55, front: 0.5, balance: 0.5, issue: 0.3 }
/** Strength of the closest pact between two groups, 0-1. */
export const bond = (s: Network, a: string, b: string) =>
  s.pacts.reduce((n, p) => p.members.includes(a as NodeId) && p.members.includes(b as NodeId) ? Math.max(n, bonds[p.kind]) : n, 0)
