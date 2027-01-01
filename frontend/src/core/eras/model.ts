// How a country develops. The state vector x holds the metrics (0 to 100):
//   dx_i/dt = (K_i - x_i) / tau_i,   K_i = 100 * logistic(c_i + sum A_ij z_j + B_i u + e_i),   z = (x - 50) / 50
// A couples the metrics, B carries policies, e comes from technologies,
// institutions and paths, and c_i is set so that the starting state is at rest.
// Every row of |A| sums to less than 2, which keeps the feedback a contraction:
// values stay inside 0 to 100 and settle. All sizes are design values.
import type { Condition, Content, Country, Effects, Id, Metric, Metrics, Policy, Rivalry, Term } from './types'
import { metricIds, policyIds } from './types'
import { clamp, sum } from '../simulation-math'
import { reach, share, total, use } from '../technology/use'

export const logistic = (x: number) => 1 / (1 + Math.exp(-x))
export const logit = (p: number) => Math.log(p / (1 - p))
const safe = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d)

export const coupling: Record<Metric, Partial<Record<Metric, number>>> = {
  admin: { literacy: 0.35, comms: 0.3, commerce: 0.15, legitimacy: 0.2, unrest: -0.3 },
  central: { admin: 0.4, transport: 0.3, comms: 0.3, unrest: -0.2 },
  transport: { commerce: 0.3, industry: 0.4, admin: 0.2 },
  comms: { literacy: 0.2, transport: 0.3, commerce: 0.2 },
  literacy: { schooling: 0.5, urban: 0.25, media: 0.15, inequality: -0.2 },
  schooling: { literacy: 0.3, admin: 0.2, commerce: 0.2, urban: 0.2 },
  urban: { industry: 0.45, commerce: 0.35, transport: 0.25 },
  mobility: { schooling: 0.35, commerce: 0.2, urban: 0.2, inequality: -0.4 },
  industry: { commerce: 0.35, transport: 0.3, schooling: 0.2, unrest: -0.2 },
  commerce: { transport: 0.35, central: 0.1, literacy: 0.15, urban: 0.2, unrest: -0.25 },
  capital: { industry: 0.3, commerce: 0.3, automation: 0.3, labor: -0.2 },
  media: { literacy: 0.35, comms: 0.35, urban: 0.25 },
  automation: { industry: 0.3, schooling: 0.2, capital: 0.2 },
  surveillance: { admin: 0.3, comms: 0.25, central: 0.2, mobility: -0.1 },
  information: { capital: 0.3, surveillance: 0.25, media: 0.2, mobility: -0.15 },
  labor: { industry: 0.4, urban: 0.3, literacy: 0.2, inequality: 0.1, surveillance: -0.2 },
  inequality: { capital: 0.35, automation: 0.2, labor: -0.3, schooling: -0.15, mobility: -0.2 },
  legitimacy: { unrest: -0.5, inequality: -0.25, admin: 0.25, information: -0.1 },
  unrest: { legitimacy: -0.5, inequality: 0.3, surveillance: -0.15, media: 0.1 },
}
export const policyEffects: Record<Policy, Effects> = {
  research: { schooling: 0.2 },
  education: { schooling: 1.2, literacy: 0.6 },
  transport: { transport: 1.2, comms: 0.3 },
  administration: { admin: 1, central: 0.4 },
  industry: { industry: 0.9, automation: 0.3 },
  welfare: { inequality: -0.7, unrest: -0.4, legitimacy: 0.3 },
  control: { surveillance: 1, central: 0.3, unrest: -0.5, legitimacy: -0.25, mobility: -0.2 },
}
/** What the state expects to get out of a change: revenue, control and order, less the price. */
export const interest: Effects = { admin: 0.5, central: 0.3, commerce: 0.2, literacy: 0.15, legitimacy: 0.5, unrest: -0.5 }
/** Yearly cost of full effort, percent of output. */
export const policyCost: Record<Policy, number> = { research: 1, education: 1.5, transport: 1.5, administration: 0.8, industry: 1.5, welfare: 2.5, control: 1 }

/** Readings from the rest of the game, 0 to 100, for the player's country. */
export type External = Partial<Record<Metric, number>>
export const z = (x: number) => (x - 50) / 50

/** What an order is worth on the ground. Capacity depends on the state's own condition, and spreading it thin wastes it. */
export function delivered(c: Country): Record<Policy, number> {
  const capacity = 0.2 + 0.8 * logistic(1.6 * z(c.metrics.admin) + 0.8 * z(c.metrics.central) + 0.7 * z(c.metrics.legitimacy))
  const total = sum(policyIds.map((k) => clamp(safe(c.policies[k])) / 100))
  const spread = 1 / (1 + Math.max(0, total - 1 - 2 * capacity) ** 1.5)
  return Object.fromEntries(policyIds.map((k) => [k, (clamp(safe(c.policies[k])) / 100) * capacity * spread])) as Record<Policy, number>
}

export type Reading = { c: Country; techs: Set<Id>; institutions: Set<Id>; policy: Record<Policy, number>; /** What the technologies in use add to each metric. Filled when first asked for. */ tech?: { content: Content; push: Partial<Record<Metric, number>> } }
export const read = (c: Country): Reading => ({ c, techs: new Set(c.techs), institutions: new Set(c.institutions), policy: delivered(c) })
function factor(r: Reading, source: string) {
  const sign = source.at(-1)
  const key = sign === '+' || sign === '-' ? source.slice(0, -1) : source
  const dot = key.indexOf('.'), id = key.slice(dot + 1)
  let v = 0
  switch (key.slice(0, dot)) {
    case 'metric': v = z(safe(r.c.metrics[id as Metric], 50)); break
    case 'power': v = safe(r.c.power[id]); break
        case 'tech': v = share(r, id); break
    case 'institution': v = r.institutions.has(id) ? 1 : 0; break
    case 'government': v = r.c.government === id ? 1 : 0; break
    case 'path': v = safe(r.c.paths[id]?.z); break
    case 'group': v = safe(r.c.groups[id]?.stance); break
    case 'policy': v = safe(r.policy[id as Policy]); break
  }
  return sign === '+' ? Math.max(0, v) : sign === '-' ? Math.max(0, -v) : v
}
export const contribution = (r: Reading, t: Term) => t.on.reduce((n, s) => n * factor(r, s), t.w)
export const score = (r: Reading, terms: Term[] = []) => sum(terms.map((t) => contribution(r, t)))

/** Shares from 0 to 1 that add up to one. */
export function softmax(scores: [Id, number][]): Record<Id, number> {
  if (!scores.length) return {}
  const top = Math.max(...scores.map(([, v]) => v))
  const weights = scores.map(([id, v]) => [id, Math.exp(clamp(v - top, -30, 0))] as const)
  const all = sum(weights.map(([, v]) => v))
  return Object.fromEntries(weights.map(([id, v]) => [id, v / all]))
}
export const attitude = (r: Reading, e: { likes?: Id[]; dislikes?: Id[] }) =>
  (e.likes ?? []).filter((i) => r.institutions.has(i)).length - (e.dislikes ?? []).filter((i) => r.institutions.has(i)).length

/** What one technology adds to a metric: its effect and whatever depends on the country, in proportion to use. */
function techPush(content: Content, r: Reading, id: Id, metric: Metric) {
  const t = content.techs.get(id)
  let v = t?.effects?.[metric] ?? 0
  for (const x of t?.impacts ?? []) if (x.metric === metric) v += score(r, x.terms)
  return v && v * use(content, r, id)
}
function techPushes(content: Content, r: Reading) {
  if (r.tech?.content === content) return r.tech.push
  const push: Partial<Record<Metric, number>> = {}
  for (const id of r.techs) {
    const t = content.techs.get(id)
    if (!t || (!t.effects && !t.impacts)) continue
    const u = use(content, r, id)
    if (!u) continue
    for (const k in t.effects) push[k as Metric] = (push[k as Metric] ?? 0) + u * t.effects[k as Metric]!
    for (const x of t.impacts ?? []) push[x.metric] = (push[x.metric] ?? 0) + u * score(r, x.terms)
  }
  r.tech = { content, push }
  return push
}
export type Part = { from: string; id?: Id; value: number }
/** Everything that pushes one metric, without the resting offset. */
export function pushes(content: Content, r: Reading, metric: Metric, external: External = {}, parts = true): Part[] {
  const { c } = r, out: Part[] = []
  const add = (from: string, value: number | undefined, id?: Id) => { if (value) out.push({ from, value, ...(id ? { id } : {}) }) }
  for (const [k, w] of Object.entries(coupling[metric]) as [Metric, number][]) add('metric', w * z(c.metrics[k]), k)
  for (const id of parts ? c.techs : []) { const v = techPush(content, r, id, metric); if (v) add('tech', v, id) }
  if (!parts) add('tech', techPushes(content, r)[metric])
  for (const id of c.institutions) add('institution', content.institutions.get(id)?.effects?.[metric], id)
  add('government', content.governments.get(c.government)?.effects?.[metric], c.government)
  for (const [id, p] of Object.entries(c.paths)) add('path', (content.paths.get(id)?.effects?.[metric] ?? 0) * p.z, id)
  for (const k of policyIds) add('policy', (policyEffects[k][metric] ?? 0) * r.policy[k], k)
  if (metric === 'unrest') {
    add('displaced', 2.5 * c.displaced)
    // New machines hurt most where people already have little to fall back on.
    add('machines', 0.3 * Math.max(0, z(c.metrics.automation)) * Math.max(0, z(c.metrics.inequality)))
    add('rivalry', 0.8 * heat(content, r))
    // People who can read about dirty air and water complain about it.
    add('pollution', 0.12 * Math.max(0, total(content, r, 'society', 'pollution')) * Math.max(0, z(c.metrics.literacy)))
  }
  if (c.research.talentPolicy === 'keep') add('talent', metric === 'mobility' ? -0.2 : metric === 'legitimacy' ? -0.05 : 0)
  if (metric === 'legitimacy' || metric === 'unrest') add('classes', (metric === 'unrest' ? -0.35 : 0.35) * mood(content, r))
  if (external[metric] != null) add('outside', 1.2 * z(external[metric]!))
  return out
}
/** Mean attitude of the population to the institutions in force, weighted by class. */
export function mood(content: Content, r: Reading) {
  const shares = classShares(content, r)
  return Math.tanh(sum(Object.entries(shares).map(([id, w]) => w * attitude(r, content.classes.get(id)!))))
}
export const classShares = (content: Content, r: Reading) =>
  softmax([...content.classes.values()].filter((k) => holds(r, k.requires)).map((k) => [k.id, score(r, k.share)]))
/** How sharp the struggles of the active paths are, 0 to 1. */
export const rivalries = (content: Content, r: Reading) => {
  const contest = (path: Id, v: Rivalry, strength: number) => {
    const a = r.c.groups[v.a]?.influence ?? 0, b = r.c.groups[v.b]?.influence ?? 0
    // A contest needs two sides of comparable weight.
    const even = a + b > 0 ? (4 * a * b) / (a + b) ** 2 : 0
    return { path, rivalry: v, heat: strength * even * logistic(score(r, v.driver)) }
  }
  return [
    ...Object.entries(r.c.paths).flatMap(([path, p]) => (content.paths.get(path)?.rivalries ?? []).map((v) => contest(path, v, p.z))),
    // A new technology divides people most while some use it and others do not.
    ...Object.entries(r.c.adoption).flatMap(([id, a]) => (content.techs.get(id)?.rivalries ?? []).map((v) => contest(id, v, 0.7 * 4 * a * (1 - a)))),
  ]
}
const heat = (content: Content, r: Reading) => Math.min(1, sum(rivalries(content, r).map((x) => x.heat)))

export const drive = (content: Content, r: Reading, metric: Metric, external?: External) => sum(pushes(content, r, metric, external, false).map((p) => p.value))
export const capacity = (content: Content, r: Reading, metric: Metric, external?: External) => 100 * logistic(clamp(r.c.offset[metric] + drive(content, r, metric, external), -20, 20))
/** Chooses the resting offsets so that the present state stays put until something changes. */
export function settle(content: Content, c: Country, external?: External) {
  const r = read(c)
  c.offset = Object.fromEntries(metricIds.map((k) => [k, logit(clamp(c.metrics[k], 1, 99) / 100) - drive(content, r, k, external)])) as Metrics
}

// ----- conditions -----
export function holds(r: Reading, c?: Condition): boolean {
  if (!c) return true
  if ('all' in c) return c.all.every((x) => holds(r, x))
  if ('any' in c) return c.any.some((x) => holds(r, x))
  if ('not' in c) return !holds(r, c.not)
  if ('tech' in c) return r.techs.has(c.tech)
  if ('institution' in c) return r.institutions.has(c.institution)
  if ('government' in c) return r.c.government === c.government
  if ('era' in c) return r.c.era === c.era
  if ('economy' in c) return r.c.economy === c.economy
  if ('path' in c) return (r.c.paths[c.path]?.stage ?? 0) > 0
  const v = 'metric' in c ? safe(r.c.metrics[c.metric]) : 'power' in c ? safe(r.c.power[c.power]) : 'group' in c ? safe(r.c.groups[c.group]?.influence) : NaN
  return (c.gte === undefined || v >= c.gte) && (c.lte === undefined || v <= c.lte) && Number.isFinite(v)
}
/** The parts of a condition that are not met yet, for the player. */
export function unmet(r: Reading, c?: Condition): Condition[] {
  if (!c || holds(r, c)) return []
  if ('all' in c) return c.all.flatMap((x) => unmet(r, x))
  return [c]
}

// ----- production -----
export function production(content: Content, r: Reading) {
  const best = new Map<Id, { id: Id; value: number; labor: number; inputs: Record<Id, number> }>()
  for (const m of content.methods.values()) {
    const good = content.goods.get(m.good)
    if (!good || !holds(r, good.requires) || !holds(r, m.requires)) continue
    // A method that needs engines is worth little until the power source has spread.
    const engines = m.power ? 0.25 + 0.75 * Math.min(1, 2 * safe(r.c.power[m.power])) : 1
    // So is one that few have taken up yet.
    const spread = 0.25 + 0.75 * Math.min(1, 1.5 * reach(r, m.requires))
    const value = (m.output ?? 1) * engines * spread
    if (value > (best.get(m.good)?.value ?? 0)) best.set(m.good, { id: m.id, value, labor: m.labor ?? 1, inputs: m.inputs ?? {} })
  }
  let weight = 0, output = 0, labor = 0
  for (const [id, b] of best) {
    const g = content.goods.get(id)!, w = (g.final ?? 1) * reach(r, g.requires)
    weight += w
    output += w * Math.log(Math.max(1e-3, b.value))
    labor += w * Math.log(Math.max(1e-3, b.labor))
  }
  return { best, output: weight ? output / weight : 0, labor: weight ? labor / weight : 0 }
}
/** Goods a country can make or use now. */
export const goodsOf = (content: Content, r: Reading) => [...content.goods.values()].filter((g) => holds(r, g.requires))

// ----- reports -----
const good: Partial<Record<Metric, -1>> = { unrest: -1, inequality: -1, capital: -1, information: -1 }
/** How close reports come to the truth, 0 to 1. */
export const accuracy = (c: Country, audited = false) => audited ? 0.97
  : clamp(0.15 + 0.8 * logistic(1.5 * z(c.metrics.admin) + 0.9 * z(c.metrics.comms) - 0.8 * z(c.metrics.information) - 0.8 * Math.max(0, z(c.metrics.surveillance))), 0, 1)
/** The figure the government is given. Officials round in their own favour, and errors change with each quarter. */
export function reported(c: Country, metric: Metric, seed: number, month: number, audited = false, value = c.metrics[metric]) {
  const gap = 1 - accuracy(c, audited)
  const noise = Math.sin(seed * 0.0001 + metricIds.indexOf(metric) * 12.9898 + Math.floor(month / 3) * 78.233) * 43758.5453
  return clamp(value + gap * (18 * (good[metric] ?? 1) + 14 * (2 * (noise - Math.floor(noise)) - 1)))
}
