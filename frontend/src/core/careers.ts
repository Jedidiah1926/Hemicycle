import { clamp, r1 } from './simulation-math'
type Id = string | number
type Link = { from: { id: Id | null }[]; to: { id: Id | null }[] }
export function conflicts<T extends { key: string; kind: string }>(
  posts: T[],
  key: string,
  chamber: string,
  id: Id,
  chamberOf: (post: T) => string | null,
  holder: (post: T) => Id | null,
) {
  return posts.filter(
    (o) =>
      o.key !== key &&
      ['district', 'list', 'independent'].includes(o.kind) &&
      chamberOf(o) === chamber &&
      holder(o) === id,
  )
}
export function lineage<T extends Link>(events: T[], id: Id, all = false) {
  if (all) return events.slice().reverse()
  const linked = new Set([String(id)])
  let grew = true
  while (grew) {
    grew = false
    for (const g of events) {
      const ids = [...g.from, ...g.to]
        .map((r) => r.id)
        .filter((i) => i != null)
        .map(String)
      if (ids.some((i) => linked.has(i)))
        for (const i of ids)
          if (!linked.has(i)) {
            linked.add(i)
            grew = true
          }
    }
  }
  return events
    .filter((g) => [...g.from, ...g.to].some((r) => linked.has(String(r.id))))
    .reverse()
}
type Ratings = { fame: number; trust: number; favor: number }
export function damage(e: Ratings, sev: number, k: number) {
  e.trust = clamp(e.trust - sev * 3 * k)
  e.favor = clamp(e.favor - sev * 2 * k)
  e.fame = clamp(e.fame + sev)
  return -r1(sev * 0.15 * k * (0.5 + e.fame / 100))
}
export function advanceCase(status: string, sev: number, random: () => number) {
  if (status === 'rumour' && random() < 0.3)
    return random() < 0.55 ? 'probe' : 'cleared'
  if (status === 'probe' && random() < 0.25)
    return random() < 0.4 + sev * 0.08 ? 'trial' : 'cleared'
  return status
}
export function rate(
  e: Ratings,
  key: string[],
  k: number,
  base: number,
  random: () => number,
) {
  e.fame = Math.round(
    clamp(
      (key.includes('c:president')
        ? 92
        : key.includes('c:pm')
          ? 86
          : ([70, 62, 68, 58, 45, 28, 22, 24, 40, 15][k] ?? 15)) +
        (random() - 0.5) * 14,
    ),
  )
  e.favor = Math.round(clamp(30 + base * 0.35 + (random() - 0.5) * 26))
  e.trust = Math.round(clamp(28 + base * 0.35 + (random() - 0.5) * 26))
}

interface Term {
  id: Id
  k: string
  title: string
  from: number | null
  to: number | null
  kind: string
  pid: string
}
export function updateTerms(
  profile: { career: Term[]; fame: number },
  previous: Record<string, string>,
  posts: { key: string; label: string; kind: string; partyId?: Id | null }[],
  partyId: Id | null,
  now: number | null,
  first: boolean,
  nextId: () => Id,
  onCabinet: (title: string) => void,
) {
  const current = Object.fromEntries(posts.map((s) => [s.key, s.label]))
  for (const k of Object.keys(previous)) {
    if (k in current) continue
    const term = profile.career.find((x) => x.k === k && !x.to)
    if (term) term.to = now || 1
  }
  for (const k of Object.keys(current)) {
    if (k in previous) continue
    const post = posts.find((s) => s.key === k)!
    profile.career.unshift({
      id: nextId(),
      k,
      title: current[k],
      from: first ? null : now,
      to: null,
      kind: post.kind,
      pid: String(post.partyId ?? partyId ?? ''),
    })
    profile.career = profile.career.slice(0, 80)
    if (!first && post.kind === 'cabinet') {
      profile.fame = clamp(profile.fame + 6)
      onCabinet(current[k])
    }
  }
  return current
}
