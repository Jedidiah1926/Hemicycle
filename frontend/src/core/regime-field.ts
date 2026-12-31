// Regime vector field. One engine for every special regime; a regime supplies
// only coefficients (core/regimes/<id>.ts). The state is dimensionless, 0 being
// neutral, and each output is cap * tanh(sum of weight * product of factors),
// so a factor can change both the size and the sign of another one's effect.
import { clamp } from './simulation-math'
import type { powerGroups } from './power-groups'

type GroupId = ReturnType<typeof powerGroups>['groups'][number]['id']

// [neutral value, distance that counts as 1]
const scales = {
  growth: [2, 5],
  inflation: [2, 8],
  unemployment: [5, 8],
  mood: [50, 50],
  debt: [60, 60],
  // 0 = fully planned, 1 = fully market
  market: [0.5, 0.5],
  agri: [0.1, 0.2],
  manuf: [0.25, 0.2],
  // Discretionary spending relative to each item's default, % of GDP
  welfare: [0, 5],
  investment: [0, 3],
  defence: [0, 3],
  approval: [50, 50],
  freedom: [50, 50],
  courts: [50, 50],
  army: [50, 50],
  cohesion: [50, 50],
  local: [50, 50],
  tension: [0, 50],
  // 1 - sum of squared seat shares: 0 for a single party
  plural: [0, 1],
  // Union members, % of the population
  union: [0, 20],
  censorship: [0, 1],
  martial: [0, 1],
  war: [0, 1],
  // Number of sanction packages in force against the country
  sanctions: [0, 2],
  // Years since the regime was established
  tenure: [0, 10],
  // Indices of the power report, computed without the regime's own shifts
  information: [50, 50],
  administration: [50, 50],
  legitimacy: [50, 50],
  // Mean corruption level of the public agencies
  corruption: [15, 45],
  // Investors' confidence in the economy
  confidence: [60, 40],
} as const
/**
 * `group.<id>` is that group's stance, `weight.<id>` its influence, `state.<name>`
 * a slow variable of the regime itself, `origin.<source>` the value of a source
 * when the regime began, `own.<name>` a reading only the regime's own screen has
 * (see `inputs`) and `in.<name>` a value from `derive`.
 */
export type Source =
  | keyof typeof scales
  | `group.${GroupId}`
  | `weight.${GroupId}`
  | `state.${string}`
  | `origin.${string}`
  | `own.${string}`
  | `in.${string}`
export const sources = Object.keys(scales) as (keyof typeof scales)[]

// Standing displacement in points: persistent input converges to cap / decay.
const standing = {
  approval: 1.2,
  freedom: 2,
  army: 2,
  cohesion: 2,
  courts: 1.5,
  local: 1.5,
} as const
// Levels, read whenever the receiving system is computed.
const levels = {
  growth: 2.5, // % per year
  inflation: 6, // percentage points of the target
  unemployment: 4, // percentage points of the natural rate
  confidence: 15,
  mood: 12,
  tension: 25, // floor that unrest does not decay below
} as const
// Multipliers of existing effects, from 1/2 to 2.
const gains = ['fiscal', 'monetary', 'press', 'protest', 'vote'] as const
const GROUP = 25

export type Standing = keyof typeof standing
export type Level = keyof typeof levels
export type Gain = (typeof gains)[number]
export type Target = Standing | Level | `gain.${Gain}` | `group.${GroupId}` | `state.${string}`
export const standingTargets = Object.keys(standing) as Standing[]

/** 'x' is the signed value, 'x+' only its excess, 'x-' only its shortfall (as a positive number). */
export type Factor = Source | `${Source}+` | `${Source}-`
export type Term = {
  to: Target
  /** Multiplied together. Empty for a constant of the regime. */
  on: Factor[]
  w: number
  /** 'evidence': the direction is reported by `ref`. 'design': an assumption. The size of w is always a design value. */
  basis: 'evidence' | 'design'
  ref?: string
}
/** APA 7: `entry` up to the title, then the italic journal and volume, then issue and pages. */
/** An APA 7 entry. `journal` is the italic part: journal and volume, or the title of a book, report or data set. */
export type Reference = {
  id: string
  entry: string
  journal: string
  pages: string
  /** Works without a DOI give a url instead. A printed book may have neither. */
  doi?: string
  url?: string
  /** Read for context or scale only, so no coefficient cites it. */
  background?: boolean
}
/** Which ordinary procedures still apply. Read through window.HemiRegime.rules(). */
export type Institutions = {
  /** Budgets and tax changes go through the legislature. */
  budgetVote: boolean
  /** Civil law and unrest follow ordinary rules rather than rule by decree. */
  civilLaw: boolean
  /** Changes to local powers need a bill. */
  localAutonomy: boolean
  /** Government cases are heard without the regime leaning on judges. */
  fairCourts: boolean
  /** Base of the democracy index before press freedom, 0-100. */
  democracy: number
}
export type Situation = {
  junta: boolean
  /** Absent `mode` means a one-party state: saves from before the council regime. */
  partyState?: { mode?: string } | null
  monarchy?: { kind?: string } | null
  powerModel?: string
  /** The legislature is suspended under martial law. */
  suspended?: boolean
}
export type RegimeProfile = {
  id: string
  /** A function when they depend on the situation, such as a suspended assembly. */
  institutions: Institutions | ((s: Situation) => Institutions)
  /** Choosing this power model counts as living under the regime, not only as a change of its power base. */
  byModel?: boolean
  /**
   * Slow internal variables from -1 to 1: dz/dt = (tanh(F) - z) / tau, with F
   * built from the terms whose target is `state.<name>`. Name them in lang as
   * sim.field.state.<name>.
   */
  states?: Record<string, { tau: number; start?: number }>
  /**
   * Names the regime's screen reports as `own.<name>`, already scaled so that 0
   * is neutral and 1 is a full step: window.HemiRegimeInputs.<id> = () => ({ name: 0.5 }).
   */
  inputs?: string[]
  /** Ids of the ordinary monthly links (LINKS in links.jsx) this regime computes itself, so no path counts twice. */
  replaces?: string[]
  /** Extra factors that a product cannot express, such as a moving threshold. Must be pure. */
  derive?: (x: FieldState) => Record<string, number>
  terms: Term[]
  references: Reference[]
}

export type FieldState = Partial<Record<Source, number>>
export type FieldInput = Partial<Record<Source, number | undefined>>

export function normalize(raw: FieldInput): FieldState {
  const x: FieldState = {}
  for (const [key, value] of Object.entries(raw) as [Source, number | undefined][]) {
    if (typeof value !== 'number' || !Number.isFinite(value)) continue
    // Group stance runs from -50 to 50.
    const [center, width] = key in scales ? scales[key as keyof typeof scales]
      : key.startsWith('group.') ? [0, 50] : key.startsWith('weight.') ? [50, 50] : [0, 1]
    x[key] = clamp((value - center) / width, -1.5, 1.5)
  }
  return x
}
function derived(profile: RegimeProfile | undefined, x: FieldState): FieldState {
  if (!profile?.derive) return x
  const out = { ...x }
  for (const [k, v] of Object.entries(profile.derive(x))) out[`in.${k}`] = Number.isFinite(v) ? clamp(v, -1.5, 1.5) : 0
  return out
}
function factor(x: FieldState, f: Factor) {
  const sign = f.at(-1)
  if (sign === '+' || sign === '-') {
    const v = x[f.slice(0, -1) as Source] ?? 0
    return Math.max(0, sign === '+' ? v : -v)
  }
  return x[f as Source] ?? 0
}
export const contribution = (t: Term, x: FieldState) =>
  t.on.reduce((n, f) => n * factor(x, f), t.w)
function drive(profile: RegimeProfile | undefined, x: FieldState, to: Target) {
  let n = 0
  for (const t of profile?.terms ?? []) if (t.to === to) n += contribution(t, x)
  return Math.tanh(n)
}

// Institutions take hold over about half a year, so a change of regime or an
// older save does not jump.
export const settled = (years: number) => 1 - Math.exp(-Math.max(0, years) / 0.5)

export function evaluate(profile: RegimeProfile | undefined, state: FieldState, strength = 1) {
  const x = derived(profile, state)
  const level = Object.fromEntries(
    Object.entries(levels).map(([k, cap]) => [k, cap * strength * drive(profile, x, k as Level)]),
  ) as Record<Level, number>
  level.tension = Math.max(0, level.tension)
  const gain = Object.fromEntries(
    gains.map((k) => [k, 2 ** clamp(strength * drive(profile, x, `gain.${k}`), -1, 1)]),
  ) as Record<Gain, number>
  const group: Partial<Record<GroupId, number>> = {}
  for (const t of profile?.terms ?? []) {
    if (!t.to.startsWith('group.')) continue
    const id = t.to.slice(6) as GroupId
    group[id] ??= GROUP * strength * drive(profile, x, t.to)
  }
  const rate = Object.fromEntries(
    standingTargets.map((k) => [k, standing[k] * strength * drive(profile, x, k)]),
  ) as Record<Standing, number>
  return { rate, level, gain, group }
}

// du/dt = F(x + u) - decay * u, integrated a day at a time so that skipping a
// month gives the same path as playing it. The decay matches the other
// standing links (0.75 a month). Without a profile the displacement fades out.
const DECAY = -Math.log(0.75)
const DAY = 1 / 30.4
export type Stock = Partial<Record<Standing, number>>
export type Memory = { stock: Stock; states: Record<string, number> }
export function advanceField(
  profile: RegimeProfile | undefined,
  start: FieldState,
  memory: Memory,
  months: number,
  strength = 1,
): Memory {
  const u = { ...memory.stock }
  const own = Object.entries(profile?.states ?? {})
  const states = Object.fromEntries(own.map(([k, s]) => [k, clamp(memory.states[k] ?? s.start ?? 0, -1, 1)]))
  const x = { ...start }
  const days = Math.round(clamp(months, 0, 12) / DAY)
  const keep = Math.exp(-DECAY * DAY)
  for (let day = 0; day < days; day++) {
    for (const [k] of own) x[`state.${k}`] = states[k]
    // All targets move from the same snapshot.
    const now = derived(profile, x)
    const rates = standingTargets.map((k) => standing[k] * strength * drive(profile, now, k))
    for (const [k, { tau }] of own)
      states[k] += (drive(profile, now, `state.${k}`) - states[k]) * (1 - Math.exp(-DAY / Math.max(tau, DAY)))
    standingTargets.forEach((k, i) => {
      const before = u[k] ?? 0
      const after = before * keep + (rates[i] * (1 - keep)) / DECAY
      u[k] = after
      if (x[k] != null) x[k] = clamp(x[k]! + (after - before) / scales[k][1], -1.5, 1.5)
    })
  }
  for (const k of standingTargets) if (Math.abs(u[k] ?? 0) < 1e-5) delete u[k]
  return { stock: u, states }
}

/** What currently moves each target, strongest first, for the player's report. */
export function explain(profile: RegimeProfile | undefined, state: FieldState) {
  const x = derived(profile, state)
  const rows = new Map<Target, { on: Factor[]; value: number; basis: Term['basis'] }[]>()
  for (const t of profile?.terms ?? []) {
    const value = contribution(t, x)
    if (Math.abs(value) < 0.02) continue
    if (!rows.has(t.to)) rows.set(t.to, [])
    rows.get(t.to)!.push({ on: t.on, value, basis: t.basis })
  }
  return [...rows].map(([to, parts]) => ({
    to,
    parts: parts.sort((a, b) => Math.abs(b.value) - Math.abs(a.value)),
  }))
}
