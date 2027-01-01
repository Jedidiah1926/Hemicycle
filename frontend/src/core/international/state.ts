import { clamp } from '../simulation-math'
import { samples } from '../state-samples'
import type { Country, Id, Impact, Profile, Relation, Trait, World, WorldEvent } from './types'

// Neutral values for unknown traits. The two sector shares are the training
// medians of the 116-economy panel; the rest are scenario midpoints.
export const neutral: Record<Trait, number> = {
  democracy: 50, stability: 55, approval: 50, legislature: 52, ideology: 0,
  percapita: 50, population: 50, manuf: samples.center[3], agri: samples.center[4],
  resources: 50, openness: 50, military: 50, participation: 50, infra: 50,
  currency: 100, x: 0.5, y: 0.5,
}
export const limits: Record<keyof Profile, [number, number]> = {
  democracy: [0, 100], stability: [0, 100], approval: [0, 100],
  legislature: [0, 100], ideology: [-100, 100], gdp: [0.01, 1e6],
  percapita: [0, 100], population: [0, 1e6], manuf: [0, 80], agri: [0, 80],
  resources: [0, 100], openness: [0, 100], military: [0, 100],
  participation: [0, 100], infra: [0, 100], currency: [2, 400], x: [0, 1], y: [0, 1],
}
const traits = Object.keys(neutral) as Trait[]
export const trait = (c: Country, key: Trait) => c.profile[key] ?? neutral[key]

export function profile(input: Partial<Profile> = {}): Profile {
  const out = { gdp: 25 } as Profile
  const size = Number(input?.gdp)
  if (input?.gdp != null && Number.isFinite(size)) out.gdp = clamp(size, ...limits.gdp)
  for (const key of traits) {
    const v = input?.[key]
    out[key] = typeof v === 'number' && Number.isFinite(v) ? clamp(v, ...limits[key]) : null
  }
  return out
}

// Country names and IDs do not enter this vector. The first axis is logged so
// that a doubling has the same meaning at every size.
const scales: [string, number, (c: Country) => number][] = [
  ['gdp', 1.2, (c) => Math.log(c.profile.gdp)],
  ['democracy', 28, (c) => trait(c, 'democracy')],
  ['stability', 22, (c) => trait(c, 'stability')],
  ['ideology', 50, (c) => trait(c, 'ideology')],
  ['percapita', 25, (c) => trait(c, 'percapita')],
  ['manuf', samples.scale[3], (c) => trait(c, 'manuf')],
  ['agri', samples.scale[4], (c) => trait(c, 'agri')],
  ['resources', 28, (c) => trait(c, 'resources')],
  ['openness', 25, (c) => trait(c, 'openness')],
  ['military', 25, (c) => trait(c, 'military')],
]
export const stateVector = (c: Country) =>
  scales.map(([key, scale, read]) => ({ key, value: read(c) / scale }))
export function similarity(a: Country, b: Country) {
  const x = stateVector(a), y = stateVector(b)
  const gap = x.reduce((n, v, i) => n + (v.value - y[i].value) ** 2, 0) / x.length
  return 100 * Math.exp(-gap / 2)
}
/** Political closeness uses institutions and ideology only. */
export function closeness(a: Country, b: Country) {
  const d = (trait(a, 'democracy') - trait(b, 'democracy')) / 45
  const i = (trait(a, 'ideology') - trait(b, 'ideology')) / 80
  return 100 * Math.exp(-(d * d + i * i) / 2)
}
export const might = (c: Country) =>
  Math.pow(c.profile.gdp, 0.7) * (0.2 + trait(c, 'military') / 62.5)

/** 0.04 (adjacent) to 1.4. Unknown positions use the middle of the scale. */
export function distance(a: Country, b: Country) {
  const near = a.neighbors.includes(b.id) || b.neighbors.includes(a.id)
  const p = a.profile, q = b.profile
  const d = p.x == null || p.y == null || q.x == null || q.y == null
    ? 0.4 : Math.hypot(p.x - q.x, p.y - q.y)
  return near ? clamp(d, 0.04, 0.2) : clamp(d, 0.06, 1.4)
}
export const adjacent = (a: Country, b: Country) =>
  a.neighbors.includes(b.id) || b.neighbors.includes(a.id)

export function country(id: Id, input: Partial<Country> = {}): Country {
  const row = (v: unknown, max: number) => Object.fromEntries(
    Object.entries(v && typeof v === 'object' ? v : {})
      .filter(([, n]) => Number.isFinite(n))
      .map(([k, n]) => [k, clamp(Number(n), 0, max)]))
  const p = profile(input.profile)
  const steps = ['executive', 'legislature', 'super', 'referendum', 'head']
  return {
    id: String(id),
    bloc: typeof input.bloc === 'string' ? input.bloc : '',
    profile: p,
    neighbors: Array.isArray(input.neighbors) ? [...new Set(input.neighbors.map(String))].filter((n) => n !== String(id)) : [],
    ratify: Array.isArray(input.ratify) && input.ratify.length
      ? input.ratify.filter((s) => steps.includes(s)) : null,
    capacity: row(input.capacity, 20),
    reserve: row(input.reserve, 24),
    tariff: Number.isFinite(input.tariff) ? clamp(input.tariff!, 0, 200) : 5,
    auto: input.auto !== false,
    rest: {
      approval: clamp(Number(input.rest?.approval ?? p.approval ?? neutral.approval) || 0),
      stability: clamp(Number(input.rest?.stability ?? p.stability ?? neutral.stability) || 0),
    },
    estimated: Array.isArray(input.estimated) ? input.estimated.filter((k) => k in neutral) : [],
  }
}

// All chance in this module comes from the saved seed and draw count.
export function draw(w: Pick<World, 'seed' | 'draws'>) {
  let t = (w.seed + Math.imul(++w.draws, 0x6d2b79f5)) | 0
  t = Math.imul(t ^ (t >>> 15), 1 | t)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
export const nextId = (w: Pick<World, 'serial'>, prefix: string) => prefix + (++w.serial).toString(36)
export const logistic = (z: number) => 1 / (1 + Math.exp(-z))

export function emit(w: World, event: Omit<WorldEvent, 'month'>, out?: WorldEvent[]) {
  const e = { month: w.month, ...event }
  w.log.unshift(e)
  if (w.log.length > 460) {
    // Events about the player's country are kept longer than other news.
    let own = 0, other = 0
    w.log = w.log.filter((x) => x.actor === w.home || x.target === w.home ? ++own <= 280 : ++other <= 120)
  }
  out?.push(e)
  if (e.impact) applyImpact(w, event.bearer ?? event.actor, e.impact)
  return e
}
/** Other states carry the domestic consequences in their own profile. The
 *  player's consequences are applied by the game adapter. */
export function applyImpact(w: World, id: Id, impact: Partial<Impact>) {
  const p = w.countries[id]?.profile
  if (!p || id === w.home) return
  p.approval = clamp((p.approval ?? neutral.approval) + (impact.approval ?? 0))
  p.stability = clamp((p.stability ?? neutral.stability) +
    0.3 * ((impact.army ?? 0) + (impact.civic ?? 0) + (impact.business ?? 0)))
}
export const key = (a: Id, b: Id) => a + '>' + b
export const relationKeys = (w: World, id: Id) =>
  Object.keys(w.relations).filter((k) => { const [a, b] = k.split('>'); return a === id || b === id })
export type { Relation }
