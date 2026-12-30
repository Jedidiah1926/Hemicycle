import { clamp } from './simulation-math'
import { agencies, type Integrity } from './integrity'

// Ring-fenced shares of existing GDP spending lines. Unassigned shares stay in the parent program.
const lines = {
  cabinet: ['admin', 0.15],
  assembly: ['admin', 0.09],
  election: ['admin', 0.07],
  audit: ['admin', 0.06],
  court: ['admin', 0.15],
  local: ['admin', 0.25],
  treasury: ['admin', 0.1],
  statistics: ['admin', 0.07],
  press: ['admin', 0.06],
  police: ['police', 0.8],
  intel: ['police', 0.2],
  army: ['army', 1],
} as const
export function agencyFunding(s: Integrity, spend?: Record<string, number>) {
  const baseline = { admin: 3, police: 1.2, army: 1.4 }
  return agencies.map((id) => {
    const [line, share] = lines[id]
    const ratio = s[id].budget / 100
    const amount = spend ? Math.max(0, spend[line] ?? 0) * share * ratio : null
    s[id].coverage =
      amount === null
        ? undefined
        : clamp((100 * amount) / (baseline[line] * share))
    return { id, line, amount }
  })
}
export type Confidence = { independence: number; trust: number }
const valid = (x: unknown, base: number) =>
  typeof x === 'number' && Number.isFinite(x) ? clamp(x) : base
export function commission(x?: Partial<Confidence>): Confidence {
  return {
    independence: valid(x?.independence, 75),
    trust: valid(x?.trust, 70),
  }
}
export function accountability(c: Confidence, kind: string) {
  const impacts: Record<string, [number, number]> = {
    fraud: [-6, 0],
    exposed: [-10, -12],
    purge: [-2, 0],
    clean: [1, 3],
    breach: [0, -6],
    confirmed: [0, -8],
    fixed: [5, 6],
    blocked: [-2, -4],
    upheld: [0, 3],
    voided: [0, -10],
    refused: [0, -3],
    accepted: [0, 1],
  }
  const [autonomy, trust] = impacts[kind] ?? [0, 0]
  c.independence = clamp(c.independence + autonomy)
  c.trust = clamp(c.trust + trust)
}
export function confidenceDay(c: Confidence, efficiency: number, days: number) {
  const target = 0.6 * c.independence + 0.4 * efficiency
  c.trust = clamp(
    target + (c.trust - target) * Math.exp(-Math.max(0, days) / 180),
  )
}
export function resistance(
  c: Confidence,
  score: number,
  incident: boolean,
  margin: number,
) {
  // An unverified procedure contributes less under a trusted, independent
  // commission. An observed incident is a separate channel.
  const doubts = 1 - clamp(c.trust) * clamp(c.independence) / 10000
  return Math.round(
    clamp(
      (100 - c.trust) * 0.45 +
        (100 - c.independence) * 0.2 +
        clamp(score, 0, 40) * 0.55 * doubts +
        (incident ? 20 : 0) +
        Math.max(0, 12 - margin),
    ),
  )
}
export type Reaction = 'open' | 'refused' | 'protest' | 'accepted' | 'settled'
type Dispute = { state: Reaction; age: number; risk: number }
export function progressDispute(d: Dispute, days: number) {
  const effects: Reaction[] = []
  d.age = Math.min(90, d.age + Math.max(0, days))
  if (d.state === 'open' && d.age >= 7)
    effects.push((d.state = d.risk >= 65 ? 'refused' : 'accepted'))
  if (d.state === 'refused' && d.age >= 14) effects.push((d.state = 'protest'))
  if ((d.state === 'protest' || d.state === 'refused') && d.age >= 60)
    effects.push((d.state = 'settled'))
  return effects
}
