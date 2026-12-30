import { clamp } from './simulation-math'

// Initial loyalty, coercion, then delayed administrative, legitimacy and succession costs.
const profiles = {
  purge: [5, 0, 7, 2, 6],
  crackdown: [0, 6, 1, 7, 3],
  fraud: [3, 0, 2, 8, 4],
  exposed: [0, 0, 3, 12, 6],
  patronage: [4, 0, 6, 2, 5],
} as const
type Kind = keyof typeof profiles
export type Intervention = {
  kind: Kind
  age: number
  key: number | null
  holder?: string
}
export function ageCosts(
  entries: Intervention[],
  elapsed: number,
  now?: number,
  between?: (a: number, b: number) => number,
) {
  if (!Array.isArray(entries)) return []
  const days = Number.isFinite(elapsed) ? Math.max(0, Math.floor(elapsed)) : 0
  return entries
    .filter(
      (e) =>
        e &&
        typeof e.kind === 'string' &&
        Object.hasOwn(profiles, e.kind) &&
        (e.key == null || Number.isSafeInteger(e.key)) &&
        Number.isFinite(e.age) &&
        e.age >= 0,
    )
    .map((e) => ({
      ...e,
      age:
        e.age +
        (now && e.key && between
          ? clamp(between(e.key, now) - e.age, 0, days)
          : days),
    }))
    .filter((e) => e.age < 1080)
    .slice(0, 128)
}
export function politicalCosts(entries: Intervention[] = []) {
  let loyalty = 0,
    coercion = 0,
    administration = 0,
    legitimacy = 0,
    succession = 0
  for (const { kind, age } of entries) {
    const [l, c, a, g, s] = profiles[kind]
    const early = Math.max(0, 1 - age / 90)
    const late = Math.max(0, Math.min((age - 30) / 150, 1, (1080 - age) / 720))
    loyalty += l * early
    coercion += c * early
    administration += a * late
    legitimacy += g * (kind === 'exposed' ? Math.max(early, late) : late)
    succession += s * late
  }
  return {
    loyalty: clamp(loyalty, 0, 15),
    coercion: clamp(coercion, 0, 15),
    administration: clamp(administration, 0, 35),
    legitimacy: clamp(legitimacy, 0, 40),
    succession: clamp(succession, 0, 30),
  }
}
