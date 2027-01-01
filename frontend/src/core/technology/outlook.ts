// What the player is shown about technology: ways to a goal, dates to expect,
// how countries compare, and where in a country a technology is in use.
import { clamp, sum } from '../simulation-math'
import { delivered, holds, logistic, logit, score, unmet, z, type Reading } from '../eras/model'
import { techFields, type Condition, type Content, type Country, type Id, type State, type TechEntry, type TechField } from '../eras/types'
import { agenda, hazard, pace, setback } from './research'
import { share, use } from './use'

// ----- prerequisites -----
export type Link = { id: Id; /** One of several ways. */ optional: boolean }
/** Technologies a condition names. Those it excludes are left out. */
export function needs(c?: Condition, optional = false): Link[] {
  if (!c || 'not' in c) return []
  if ('all' in c) return c.all.flatMap((x) => needs(x, optional))
  if ('any' in c) return c.any.flatMap((x) => needs(x, optional || c.any.length > 1))
  return 'tech' in c ? [{ id: c.tech, optional }] : []
}
const following = new WeakMap<Content['techs'], Map<Id, Id[]>>()
/** What each technology leads to directly. */
export function followers(content: Content) {
  let m = following.get(content.techs)
  if (!m) {
    m = new Map()
    for (const t of content.techs.values()) for (const n of new Set(needs(t.requires).map((x) => x.id))) m.set(n, [...(m.get(n) ?? []), t.id])
    following.set(content.techs, m)
  }
  return m
}
export type Route = { /** In an order that can be followed. Ends with the goal. */ steps: Id[]; cost: number; /** Conditions that research cannot meet. */ obstacles: Condition[] } | null
/** The cheapest way from what is known to a technology. Where there is a choice it takes the one with the least work left. Null when it cannot be reached by research. */
export function route(content: Content, r: Reading, goal: Id, alternate: boolean): Route {
  type Plan = { set: Map<Id, number>; obstacles: Condition[]; cost: number }
  const none: Plan = { set: new Map(), obstacles: [], cost: 0 }, memo = new Map<Id, Plan | null>()
  const join = (a: Plan, b: Plan): Plan => {
    const set = new Map(a.set)
    for (const [k, v] of b.set) set.set(k, v)
    return { set, obstacles: [...a.obstacles, ...b.obstacles.filter((x) => !a.obstacles.includes(x))], cost: sum([...set.values()]) }
  }
  const condition = (c: Condition | undefined, path: Set<Id>): Plan | null => {
    if (!c || holds(r, c)) return none
    if ('all' in c) { let p: Plan | null = none; for (const x of c.all) { const q = condition(x, path); if (!q) return null; p = join(p, q) } return p }
    if ('any' in c) return c.any.map((x) => condition(x, path)).filter((x): x is Plan => !!x).sort((a, b) => a.obstacles.length - b.obstacles.length || a.cost - b.cost)[0] ?? null
    return 'tech' in c ? tech(c.tech, path) : { ...none, obstacles: [c] }
  }
  const tech = (id: Id, path: Set<Id>): Plan | null => {
    if (r.techs.has(id)) return none
    if (memo.has(id)) return memo.get(id)!
    const t = content.techs.get(id)
    if (!t || path.has(id) || (!alternate && t.kind === 'fictional')) return null
    const before = condition(t.requires, new Set(path).add(id))
    const plan = before && join(before, { set: new Map([[id, (t.cost ?? 10) * (1 - (r.c.progress[id] ?? 0))]]), obstacles: [], cost: 0 })
    // A dead end met on a loop may be fine from elsewhere, so only full answers are kept.
    if (plan || !path.size) memo.set(id, plan)
    return plan
  }
  const plan = tech(goal, new Set())
  if (!plan) return null
  const steps: Id[] = [], left = new Set(plan.set.keys())
  const visit = (id: Id) => { if (!left.delete(id)) return; for (const n of needs(content.techs.get(id)!.requires)) if (left.has(n.id)) visit(n.id); steps.push(id) }
  for (const id of [...left]) visit(id)
  return { steps, cost: plan.cost, obstacles: plan.obstacles }
}

// ----- dates -----
/** Months until each technology on the list is finished if nothing else changes. Absent when it will take longer than `limit`. */
export function forecast(content: Content, c: Country, queue: Id[], alternate: boolean, known: (id: Id) => number, limit = 1800): Map<Id, number> {
  const out = new Map<Id, number>(), wanted = new Set(queue)
  let now = 0
  let r: Reading = { c: { ...c, techs: [...c.techs], progress: { ...c.progress }, research: { ...c.research, queue: [...queue] } }, techs: new Set(c.techs), institutions: new Set(c.institutions), policy: delivered(c) }
  for (let n = 0; n < 400 && wanted.size && now < limit; n++) {
    r.c.focus = queue.find((id) => !r.techs.has(id) && holds(r, content.techs.get(id)?.requires)) ?? ''
    // Setbacks take back part of what was done by then.
    const rows = agenda(content, r, alternate).map((x) => ({ id: x.t.id, rate: pace(r, x, known(x.t.id)) * 1.04 * (1 - 0.6 * setback.loss * hazard(r, x.t, 1)) })).filter((x) => x.rate > 0)
    if (!rows.length) break
    const dt = Math.max(0.01, Math.min(...rows.map((x) => (1 - (r.c.progress[x.id] ?? 0)) / x.rate)))
    now += dt
    for (const x of rows) {
      const p = (r.c.progress[x.id] ?? 0) + x.rate * dt
      if (p < 1 - 1e-9) { r.c.progress[x.id] = p; continue }
      delete r.c.progress[x.id]
      r.techs.add(x.id)
      if (wanted.delete(x.id)) out.set(x.id, Math.max(1, Math.ceil(now)))
    }
    r = { ...r, tech: undefined }
  }
  for (const [id, m] of out) if (m > limit) out.delete(id)
  return out
}
// ----- levels and gaps -----
/** How much of each field is in use, 0 to 100, weighted by the work it took. Imagined technologies count once somebody knows them. */
export function levels(content: Content, r: Reading): { all: number; fields: Record<TechField, number> } {
  const have = {} as Record<TechField, number>, of = {} as Record<TechField, number>
  for (const t of content.techs.values()) {
    if (!t.field || (t.kind !== 'historical' && !r.techs.has(t.id))) continue
    const w = t.cost ?? 10
    of[t.field] = (of[t.field] ?? 0) + w
    have[t.field] = (have[t.field] ?? 0) + w * share(r, t.id)
  }
  return { all: (100 * sum(Object.values(have))) / (sum(Object.values(of)) || 1), fields: Object.fromEntries(techFields.map((f) => [f, of[f] ? (100 * (have[f] ?? 0)) / of[f] : 0])) as Record<TechField, number> }
}

// ----- period, level, power, towns and order are separate things -----
export const townForms = ['hamlets', 'markets', 'mills', 'metropolis', 'suburbs', 'towers'] as const
export type Town = (typeof townForms)[number]
export type Profile = { era: Id; level: number; power: { id: Id; share: number }[]; town: Town; government: Id; economy: Id; paths: { id: Id; z: number; stage: number }[] }
/** Each part is read on its own. A country of the steam age can have a modern administration, and two paths can lead at once. */
export function profile(content: Content, r: Reading): Profile {
  const m = r.c.metrics, c = r.c
  const towns: Record<Town, number> = {
    hamlets: -1.6 * z(m.urban), markets: 0.9 * z(m.commerce) - 0.5 * z(m.industry) - 0.2 * z(m.urban) + 0.1, mills: 0.9 * z(m.industry) + 0.4 * z(m.labor) - 0.8 * z(m.comms) + 0.2,
    metropolis: 0.9 * z(m.urban) + 0.5 * z(m.transport) + 0.2 * z(m.industry), suburbs: 0.8 * z(m.transport) + 0.5 * z(m.mobility) - 0.2 * z(m.urban), towers: 0.8 * z(m.capital) + 0.6 * z(m.inequality) + 0.6 * z(m.urban) + 0.4 * z(m.automation),
  }
  return {
    era: c.era, level: levels(content, r).all, power: Object.entries(c.power).map(([id, v]) => ({ id, share: v })).sort((a, b) => b.share - a.share),
    town: [...townForms].sort((a, b) => towns[b] - towns[a])[0], government: c.government, economy: c.economy,
    paths: Object.entries(c.paths).filter(([, p]) => p.stage > 0).map(([id, p]) => ({ id, z: p.z, stage: p.stage })).sort((a, b) => b.z - a.z),
  }
}

// ----- regions -----
/** What the engine needs to know of a region. Everything but `pop` is relative: 1 is the national average. */
export type Region = { id: string; name?: string; pop: number; income?: number; urban?: number; roads?: number; /** Shares of local output. */ agri?: number; manuf?: number; services?: number }
const log = (v: number | undefined) => Math.log(clamp(Number.isFinite(v) ? v! : 1, 0.1, 10))
/** How ready a region is to take a technology up, 0 on average. */
export function readiness(region: Region, t: TechEntry, hubs: string[] = []) {
  const own = t.sector === 'agri' || t.sector === 'manuf' || t.sector === 'services' ? log(region[t.sector]) : 0
  return 1.3 * log(region.income) + 0.7 * log(region.urban) + 0.6 * log(region.roads) + 0.7 * own + (hubs.includes(region.id) ? 0.9 : 0)
}
/** Splits the national share over the regions. Their average, weighted by people, is always the national share. */
export function regional(regions: Region[], t: TechEntry, national: number, hubs: string[] = []): Record<string, number> {
  if (national <= 0 || national >= 1 || !regions.length) return Object.fromEntries(regions.map((x) => [x.id, clamp(national, 0, 1)]))
  const all = sum(regions.map((x) => Math.max(0, x.pop))) || 1, rows = regions.map((x) => ({ id: x.id, w: Math.max(0, x.pop) / all, e: readiness(x, t, hubs) })), base = logit(national)
  let low = -25, high = 25
  for (let i = 0; i < 48; i++) {
    const mid = (low + high) / 2
    if (sum(rows.map((x) => x.w * logistic(base + x.e + mid))) > national) high = mid
    else low = mid
  }
  return Object.fromEntries(rows.map((x) => [x.id, logistic(base + x.e + (low + high) / 2)]))
}
/** The country as it would read if all of it were like one region. */
export function inRegion(content: Content, r: Reading, regions: Region[], id: string): Reading {
  const adoption = Object.fromEntries(Object.entries(r.c.adoption).map(([k, v]) => [k, content.techs.has(k) ? regional(regions, content.techs.get(k)!, v, r.c.research.hubs)[id] ?? v : v]))
  return { ...r, tech: undefined, c: { ...r.c, adoption } }
}
/** Strength of each path in one region. Some regions can be far ahead of the rest. */
export const regionPaths = (content: Content, local: Reading, alternate: boolean) =>
  [...content.paths.values()].filter((p) => (alternate || p.kind !== 'fictional') && holds(local, p.requires)).map((p) => ({ id: p.id, z: logistic(score(local, p.score)) })).filter((p) => p.z >= 0.35).sort((a, b) => b.z - a.z)

// ----- a list for screens -----
export type Stage = 'shut' | 'open' | 'queued' | 'pilot' | 'market' | 'spreading' | 'general' | 'fading'
/** Where a technology stands in a country, from out of reach to falling out of use. */
export function stageOf(content: Content, r: Reading, t: TechEntry): Stage {
  if (!r.techs.has(t.id)) return r.c.research.queue.includes(t.id) ? 'queued' : holds(r, t.requires) ? 'open' : 'shut'
  const a = share(r, t.id)
  if (t.id in r.c.pilot) return 'pilot'
  if (a > 0 && use(content, r, t.id) < 0.65 * a) return 'fading'
  return a < 0.16 ? 'market' : t.id in r.c.adoption ? 'spreading' : 'general'
}
export const blocking = (r: Reading, t: TechEntry) => unmet(r, t.requires)
/** Technologies lagging or leading against the other countries: known by most of them but not here, or here and hardly anywhere. */
export function standing(s: State, id: Id) {
  const all = Object.entries(s.countries).filter(([k]) => k !== id), n = new Map<Id, number>()
  for (const [, c] of all) for (const t of c.techs) n.set(t, (n.get(t) ?? 0) + 1 / Math.max(1, all.length))
  return n
}
