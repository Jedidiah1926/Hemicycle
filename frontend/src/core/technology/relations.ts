// How freely methods pass between two countries, from their relations.
import { clamp } from '../simulation-math'
import type { World } from '../international/types'
import { relation } from '../international/diplomacy'

/** 0 is cut off, 1 is ordinary contact, 2 is close cooperation. War, broken relations and bans on technology cut it; treaties on technology, open borders and trust widen it. */
export function channelBetween(w: World, a: string, b: string): number {
  if (!w.countries[a] || !w.countries[b]) return 1
  const r = relation(w, a, b), treaties = w.treaties.filter((t) => t.stage === 'force' && t.parties.includes(a) && t.parties.includes(b))
  if (r.severed || r.manual === 'war') return 0
  const has = (c: string) => treaties.some((t) => (t.clauses as string[]).includes(c))
  // A ban works in both directions: one side will not sell, the other may not buy.
  const ban = Math.max(0, ...w.sanctions.filter((s) => (s.target === a && s.senders.includes(b)) || (s.target === b && s.senders.includes(a))).flatMap((s) => s.measures.map((m) => (m.type === 'tech' ? m.level / 100 : m.type === 'embargo' ? 0.6 * (m.level / 100) : 0))))
  return clamp((0.4 + 1.2 * (r.trust / 100) + (has('tech') ? 0.6 : 0) + (has('border') ? 0.1 : 0) + (r.embassy ? 0.1 : -0.1) - 0.3 * (r.tension / 100)) * (1 - ban), 0, 2)
}
