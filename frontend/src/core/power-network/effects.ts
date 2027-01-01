// What the network hands to the rest of the game. Each cause has one channel:
//   cooperation and checks between groups -> organization and stance (replaces the fixed pairs of power-groups.ts)
//   memory, pledges and withdrawn support -> loyalty. Satisfaction is already in loyalty's neighbour term, so it is not added here
//   graft -> agency corruption (integrity.ts) and public debt, never administration directly
//   purges -> information and talent. Talent and the delayed cost in political-costs.ts are the same damage, so governance() takes the larger
import { clamp } from '../simulation-math'
import { bond, GREY, ILLICIT, key, net, pairKey, TALENT, type Network, type NodeId, type PactKind } from './model'
import type { Id } from '../power-groups'

export type NetworkEffect = {
  /** 0 on the first day, towards 1 within a year, so an older save does not jump. */
  weight: number
  backing: Partial<Record<Id, number>>
  ties: Partial<Record<Id, [Id, number][]>>
  loyalty: Partial<Record<Id, number>>
  damage: Partial<Record<Id, number>>
  allies: Partial<Record<Id, Id[]>>
  rivals: Partial<Record<Id, Id[]>>
  /** Points off the accuracy of what the government is told. */
  information: number
  /** Points off administration because the able have left. */
  talent: number
}
type Peer = { id: Id; influence: number; organization: number; active: boolean }
const at = (s: Network, a: string, b: string) => s.edges[key(a, b)]
/** Signed closeness of two groups, -1 to 1. */
export const closeness = (s: Network, a: string, b: string) =>
  clamp((net(at(s, a, b)) + net(at(s, b, a))) / 200 + 0.4 * bond(s, a, b), -1, 1)
export const ramp = (clock: number) => 1 - Math.exp(-clock / 90)
export const defected = 14

export function networkEffect(s: Network, peers: Peer[], power = 1): NetworkEffect | undefined {
  if (!s.clock) return
  const weight = ramp(s.clock), active = peers.filter((p) => p.active)
  const out: NetworkEffect = { weight, backing: {}, ties: {}, loyalty: {}, damage: {}, allies: {}, rivals: {}, information: 0, talent: 0 }
  for (const p of active) {
    const rows = active.filter((q) => q !== p).map((q) => ({ q, c: closeness(s, p.id, q.id) })).filter((r) => Math.abs(r.c) > 0.2)
    const sum = rows.reduce((n, r) => n + Math.abs(r.c), 0)
    out.ties[p.id] = rows.map((r) => [r.q.id, r.c / Math.max(1, sum)])
    out.backing[p.id] = clamp(rows.reduce((n, r) => n + (r.c * r.q.influence * r.q.organization) / 500, 0) * 0.6, -25, 25)
    out.allies[p.id] = rows.filter((r) => r.c >= 0.3).sort((a, b) => b.c - a.c).map((r) => r.q.id)
    out.rivals[p.id] = rows.filter((r) => r.c <= -0.3).sort((a, b) => a.c - b.c).map((r) => r.q.id)
    const e = at(s, p.id, 'leader')
    if (e) {
      const graft = Math.min(e[3], at(s, 'leader', p.id)?.[3] ?? 0)
      const shift = 8 * Math.tanh((e[5] - 1.5 * e[6]) / 50) + 6 * bond(s, p.id, 'leader') + (5 * Math.max(0, graft - GREY)) / (100 - GREY) -
        (s.withdrawn[p.id] != null ? defected : 0)
      out.loyalty[p.id] = weight * clamp(shift * power, -22, 14)
    }
    if (s.damage[p.id]) out.damage[p.id] = s.damage[p.id]
  }
  out.information = weight * (10 * (1 - Math.exp(-s.terror / 40)) + 0.06 * s.hidden)
  out.talent = weight * clamp(0.3 * (TALENT - s.talent), 0, 14)
  return out
}

type Pillar = { id: string; weight: number; backing: number }
/**
 * Which constituencies the government cannot do without. `pivot` is the
 * Shapley-Shubik index of a weighted vote with a majority quota, `vital` marks
 * supporters whose exit alone would end the majority.
 */
export function coalition(pillars: Pillar[], withdrawn: Network['withdrawn'] = {}) {
  const all = pillars.reduce((n, p) => n + p.weight, 0) || 1, n = pillars.length
  const quota = all / 2, factorial = (k: number): number => (k < 2 ? 1 : k * factorial(k - 1))
  const stands = (p: Pillar) => p.backing >= 50 && withdrawn[p.id as NodeId] == null
  const behind = pillars.filter(stands).reduce((a, p) => a + p.weight, 0)
  const rows = pillars.map((p, i) => {
    let pivot = 0
    for (let set = 0; set < 1 << n; set++) {
      if (set & (1 << i)) continue
      const members = pillars.filter((_, j) => set & (1 << j)), w = members.reduce((a, q) => a + q.weight, 0)
      if (w <= quota && w + p.weight > quota) pivot += (factorial(members.length) * factorial(n - members.length - 1)) / factorial(n)
    }
    const support = stands(p)
    return { ...p, support, pivot, vital: support && behind > quota && behind - p.weight <= quota }
  })
  // The fewest constituencies that would carry a majority, easiest to win first.
  const needed: string[] = []
  let have = 0
  for (const p of [...rows].sort((a, b) => b.pivot - a.pivot || b.backing - a.backing)) {
    if (have > quota) break
    needed.push(p.id)
    have += p.weight
  }
  return { rows, behind: (100 * behind) / all, margin: (100 * (behind - quota)) / all, needed }
}

export type Reported = { trust: number; hostility: number; collusion: number; pact: PactKind | '' ; hidden: boolean }
/** The relation as the government knows it. Fear makes people profess what is expected, and secret deals stay out of the files. */
export function reported(s: Network, a: NodeId, b: NodeId, information: number): Reported {
  const e = at(s, a, b) ?? [50, 0, 0, 0, 0, 0, 0], r = at(s, b, a), clear = clamp(information) / 100
  const fear = (at(s, a, 'leader')?.[1] ?? 0) / 100
  const exact = a === 'leader'
  const mask = b === 'leader' ? fear * (1 - clear) : 0
  const blur = exact ? 1 : b === 'leader' ? 1 : 0.35 + 0.65 * clear
  const pact = s.pacts.filter((p) => p.members.includes(a) && p.members.includes(b)).sort((x, y) => bondRank(y.kind) - bondRank(x.kind))[0]?.kind ?? ''
  const watch = (at(s, 'intel', 'leader')?.[4] ?? 0) / 100
  const secret = pact === 'informal' && !(exact || b === 'leader') && Math.max(clear, watch) < 0.6
  const level = Math.min(e[3], r?.[3] ?? e[3]), known = exact || b === 'leader' || s.graft[pairKey(a, b)] === 1
  return {
    trust: exact ? e[0] : 50 + (e[0] - 50) * blur + mask * 0.9 * (100 - e[0]),
    hostility: exact ? e[2] : e[2] * (1 - 0.85 * mask) * blur,
    collusion: known ? level : level * (0.2 + 0.7 * clear * clear),
    pact: secret ? '' : pact, hidden: secret || (!known && level >= ILLICIT && level * (0.2 + 0.7 * clear * clear) < ILLICIT),
  }
}
const bondRank = (k: PactKind) => ['issue', 'front', 'balance', 'informal', 'formal'].indexOf(k)
/** ally, friendly, neutral, tense or hostile, from a net relation of -100 to 100. */
export const standing = (v: number, pact: string) =>
  pact === 'formal' || pact === 'informal' ? 'ally' : v >= 30 ? 'friendly' : v <= -35 ? 'hostile' : v <= -10 ? 'tense' : 'neutral'
