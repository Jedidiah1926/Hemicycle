// Monthly progress of every country. Randomness comes from the saved seed, so a
// reloaded game continues the same way.
import { clamp, sum } from '../simulation-math'
import { attitude, capacity, classShares, contribution, holds, logistic, policyCost, production, read, rivalries, score, settle, softmax, unmet, z, type External, type Reading } from './model'
import { metricIds, metrics as spans, policyIds, type Content, type Country, type CountryStart, type Effects, type Entry, type Event, type Id, type Incident, type InstitutionEntry, type Metric, type Metrics, type Policy, type Reform, type Selection, type StartEntry, type State, type TechEntry, type Term } from './types'

const DT = 1 / 12
const KEEP = { log: 300, history: 240, incidents: 3 }
export const LIMITS = { countries: 250 }

/** Advances the saved seed and returns a number from 0 to 1. */
export function random(s: { seed: number }) {
  s.seed = (s.seed + 0x6d2b79f5) >>> 0
  let t = s.seed
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

// ----- starting -----
const neutral = (): Metrics => Object.fromEntries(metricIds.map((k) => [k, 50])) as Metrics
const noPolicies = () => Object.fromEntries(policyIds.map((k) => [k, 0])) as Record<Policy, number>
/** Every technology a period is known for, with all that it builds on. */
export function techsOf(content: Content, listed: Id[] = []) {
  const known = new Set<Id>()
  const need = (c: unknown): void => {
    if (!c || typeof c !== 'object') return
    const k = c as { all?: unknown[]; any?: unknown[]; tech?: Id }
    if (k.tech) learn(k.tech)
    k.all?.forEach(need)
    if (k.any && !k.any.some((x) => known.has((x as { tech?: Id }).tech ?? ''))) need(k.any.find((x) => (x as { tech?: Id }).tech) ?? null)
  }
  const learn = (id: Id) => {
    if (known.has(id) || !content.techs.has(id)) return
    known.add(id)
    need(content.techs.get(id)!.requires)
  }
  listed.forEach(learn)
  return [...known]
}
export function createCountry(content: Content, start: CountryStart, external?: External): Country {
  const gov = content.governments.get(start.government ?? '') ?? [...content.governments.values()][0]
  const c: Country = {
    era: content.eras.has(start.era ?? '') ? start.era! : ([...content.eras.keys()][0] ?? ''),
    economy: '', government: gov?.id ?? '', institutions: [], techs: techsOf(content, start.techs), progress: {},
    metrics: { ...neutral(), ...start.metrics }, offset: neutral(), power: {}, paths: {}, groups: {}, policies: noPolicies(), focus: '', reform: null, displaced: 0, labor: 0,
  }
  for (const k of metricIds) c.metrics[k] = clamp(c.metrics[k], 1, 99)
  for (const id of [...(gov?.institutions ?? []), ...(start.institutions ?? [])]) place(content, c, id)
  const usable = [...content.powers.values()].filter((p) => holds(read(c), p.requires) && !(p.fictional && !start.power?.[p.id]))
  const given = usable.filter((p) => (start.power?.[p.id] ?? 0) > 0)
  const total = sum(given.map((p) => start.power![p.id]))
  c.power = total > 0 ? Object.fromEntries(given.map((p) => [p.id, start.power![p.id] / total])) : softmax(usable.map((p) => [p.id, 2 * score(read(c), p.fit)]))
  c.groups = Object.fromEntries(Object.entries(groupShares(content, read(c))).map(([id, influence]) => [id, { influence, stance: 0, favor: 0 }]))
  for (const id of Object.keys(c.groups)) c.groups[id].stance = stanceOf(content, read(c), id)
  c.economy = bestEconomy(content, read(c)) ?? ''
  c.labor = production(content, read(c)).labor
  // Paths already under way at the start are part of the resting state.
  for (const p of content.paths.values()) if (p.kind === 'historical' && holds(read(c), p.requires)) { const s = logistic(score(read(c), p.score)); c.paths[p.id] = { z: s, stage: s >= 0.65 ? 2 : s >= 0.35 ? 1 : 0 } }
  settle(content, c, external)
  return c
}
export type World = { id: Id; name?: string; start?: CountryStart }
export function createState(content: Content, start: StartEntry, options: { seed: number; home: Id; others?: World[]; external?: External }): State {
  const s: State = {
    v: 1, seed: options.seed >>> 0, month: 0, home: options.home, alternate: !!start.alternate, lock: false, start: start.id,
    countries: { [options.home]: createCountry(content, start, options.external) }, passed: 0, baseCost: 0, audit: 0, incidents: [], log: [], history: [],
  }
  if (s.alternate) addPaths(content, s, s.countries[s.home], options.external)
  for (const other of options.others ?? []) addCountry(content, s, other, start)
  const r = read(s.countries[s.home])
  s.passed = production(content, r).output
  s.baseCost = upkeep(content, s.countries[s.home])
  record(s)
  return s
}
function addPaths(content: Content, s: State, c: Country, external?: External) {
  for (const p of content.paths.values()) if (p.kind === 'fictional' && holds(read(c), p.requires)) {
    const v = logistic(score(read(c), p.score))
    c.paths[p.id] = { z: v, stage: v >= 0.65 ? 2 : v >= 0.35 ? 1 : 0 }
  }
  settle(content, c, external)
}
/** Countries without their own entry start from the same period with their own level of development. */
export function addCountry(content: Content, s: State, other: World, start: StartEntry | undefined = content.starts.get(s.start)) {
  if (s.countries[other.id] || Object.keys(s.countries).length >= LIMITS.countries) return false
  const own = start?.countries?.[other.id] ?? (other.name ? start?.countries?.[other.name] : undefined) ?? start?.countries?.['*']
  const base = own ?? { era: start?.era, government: start?.government, institutions: start?.institutions, techs: start?.techs, metrics: start?.metrics, power: start?.power }
  const m: Partial<Metrics> = {}
  for (const k of metricIds) m[k] = clamp((other.start?.metrics?.[k] ?? base.metrics?.[k] ?? 50) + (own ? 0 : 10 * (random(s) - 0.5)), 1, 99)
  const c = createCountry(content, { ...base, metrics: m })
  if (!own && m.schooling! < 45) {
    // A less developed neighbour has not taken up everything yet. Drop the latest steps nothing else rests on.
    const drop = Math.floor((c.techs.length * (45 - m.schooling!)) / 150)
    for (let i = 0; i < drop; i++) {
      const leaf = [...c.techs].reverse().find((id) => !c.techs.some((t) => t !== id && mentions(content.techs.get(t)?.requires, id)) && !c.institutions.some((t) => mentions(content.institutions.get(t)?.requires, id)))
      if (!leaf) break
      c.techs = c.techs.filter((t) => t !== leaf)
    }
    settle(content, c)
  }
  s.countries[other.id] = c
  return true
}
const mentions = (c: unknown, id: Id): boolean => !!c && typeof c === 'object' && ((c as { tech?: Id }).tech === id || Object.values(c).some((v) => (Array.isArray(v) ? v.some((x) => mentions(x, id)) : mentions(v, id))))

/** Puts an institution in force. Each slot holds one, `other` holds any number. */
export function place(content: Content, c: Country, id: Id) {
  const e = content.institutions.get(id)
  if (!e) return false
  if (e.slot !== 'other') c.institutions = c.institutions.filter((x) => content.institutions.get(x)?.slot !== e.slot)
  if (!c.institutions.includes(id)) c.institutions.push(id)
  return true
}
const upkeep = (content: Content, c: Country) => sum(c.institutions.map((i) => content.institutions.get(i)?.cost ?? 0))

// ----- parts of a month -----
const groupShares = (content: Content, r: Reading) => softmax([...content.groups.values()].filter((g) => holds(r, g.requires)).map((g) => [g.id, score(r, g.influence)]))
const stanceOf = (content: Content, r: Reading, id: Id) => {
  const g = content.groups.get(id)!
  return Math.tanh(score(r, g.stance) + 0.5 * attitude(r, g) + (r.c.groups[id]?.favor ?? 0))
}
function bestEconomy(content: Content, r: Reading) {
  const list = [...content.economies.values()].filter((e) => holds(r, e.requires)).map((e) => ({ id: e.id, v: score(r, e.fit) + (e.id === r.c.economy ? 0.25 : 0) }))
  return list.sort((a, b) => b.v - a.v)[0]?.id
}
/** Research capacity. 1 is roughly a modern industrial country; advanced schooling counts for more than basic literacy (Squicciarini & Voigtländer, 2015). */
export const research = (r: Reading) => {
  const m = r.c.metrics
  return 0.12 + 2 * logistic(-1.2 + 1.4 * z(m.schooling) + 0.25 * z(m.literacy) + 0.4 * z(m.comms) + 0.5 * z(m.commerce) + 0.3 * z(m.urban) - 0.3 * Math.max(0, z(m.information))) * (1 + 1.2 * r.policy.research)
}
/** Technologies that could be worked on now. */
export const open = (content: Content, r: Reading, alternate: boolean): TechEntry[] =>
  [...content.techs.values()].filter((t) => !r.techs.has(t.id) && (alternate || t.kind !== 'fictional') && holds(r, t.requires))
/** Share of the work each open technology gets. Familiar power sources draw further work, which is how one path locks in (Arthur, 1989). */
export function agenda(content: Content, r: Reading, alternate: boolean) {
  const list = open(content, r, alternate).map((t) => ({ t, fit: clamp(score(r, t.speed), -1.6, 1.6) + (t.power ? 1.5 * (r.c.power[t.power] ?? 0) : 0) + (r.c.focus === t.id ? 1.4 : 0) }))
  const share = softmax(list.map((x) => [x.t.id, x.fit]))
  return list.map((x) => ({ ...x, share: share[x.t.id] }))
}
/** Contact spreads methods already in use elsewhere (Comin & Hobijn, 2010, for the fact of long adoption lags). */
const spread = (known: number, r: Reading) => 1 + 5 * known * logistic(1.2 * z(r.c.metrics.comms) + 1.2 * z(r.c.metrics.commerce))
/** Work done on a technology in one average month, as a share of the whole. */
export const pace = (r: Reading, x: { t: TechEntry; fit: number; share: number }, known = 0) => (DT * 4 * research(r) * x.share * Math.exp(0.5 * x.fit) * spread(known, r)) / Math.max(0.1, x.t.cost ?? 10)

/** Shares of the power sources. Use makes a source more useful, so the order of discovery can decide the outcome. */
function powers(content: Content, r: Reading, alternate: boolean) {
  const usable = [...content.powers.values()].filter((p) => holds(r, p.requires) && (alternate || !p.fictional))
  const target = softmax(usable.map((p) => [p.id, 2.5 * (score(r, p.fit) + 0.8 * (r.c.power[p.id] ?? 0))]))
  const rate = 1 - Math.exp(-DT / 15), next: Record<Id, number> = {}
  for (const id of new Set([...Object.keys(r.c.power), ...Object.keys(target)])) {
    const v = (r.c.power[id] ?? 0) + ((target[id] ?? 0) - (r.c.power[id] ?? 0)) * rate
    if (v > 1e-4) next[id] = v
  }
  const all = sum(Object.values(next)) || 1
  return Object.fromEntries(Object.entries(next).map(([id, v]) => [id, v / all]))
}

// ----- reform -----
export type Option = { id: Id; slot: Reform['slot']; months: number; support: number; missing: ReturnType<typeof unmet> }
/** How much of the population has a say. */
const voice: Record<Selection, number> = { universal: 1, lot: 0.8, algorithm: 0.7, property: 0.45, acclamation: 0.35, estates: 0.3, shares: 0.2, appointment: 0.1, hereditary: 0 }
const participation = (content: Content, c: Country) => {
  const g = content.governments.get(c.government), b = content.bodies.get(g?.body ?? '')
  return (voice[g?.head ?? 'appointment'] + voice[b?.selection ?? 'appointment']) / 2
}
/** How those with influence and the population regard a change, -1 to 1. */
export function support(content: Content, c: Country, id: Id, government = false) {
  const now = read(c), then = { ...c, institutions: [...c.institutions] }
  if (government) { then.government = id; for (const i of content.governments.get(id)?.institutions ?? []) place(content, then, i) } else place(content, then, id)
  const after = read(then)
  let n = 0
  for (const [g, v] of Object.entries(c.groups)) { const e = content.groups.get(g); if (e) n += 0.6 * v.influence * (attitude(after, e) - attitude(now, e)) + 0.15 * v.influence * v.stance }
  for (const [k, w] of Object.entries(classShares(content, now))) { const e = content.classes.get(k)!; n += 0.4 * w * (attitude(after, e) - attitude(now, e)) }
  // Literate, urban and mobile societies ask for a say. A design assumption: studies find the correlation, not one cause.
  const m = c.metrics, demand = (z(m.literacy) + z(m.urban) + z(m.mobility)) / 3
  n += 1.2 * demand * (participation(content, then) - participation(content, c))
  return Math.tanh(1.5 * n + 0.2 * z(c.metrics.legitimacy))
}
export function option(content: Content, c: Country, id: Id, government: boolean, r = read(c)): Option | null {
  const e: (Entry & { slot?: InstitutionEntry['slot']; months?: number }) | undefined = government ? content.governments.get(id) : content.institutions.get(id)
  if (!e) return null
  const months = Math.round((e.months ?? (government ? 36 : 24)) * (1.6 - 0.8 * logistic(2 * z(c.metrics.admin))))
  return { id, slot: e.slot ?? 'government', months, support: support(content, c, id, government), missing: unmet(r, e.requires) }
}
export function options(content: Content, c: Country): Option[] {
  const r = read(c)
  return [
    ...[...content.governments.keys()].filter((id) => id !== c.government).map((id) => option(content, c, id, true, r)!),
    ...[...content.institutions.keys()].filter((id) => !c.institutions.includes(id)).map((id) => option(content, c, id, false, r)!),
  ]
}
export function beginReform(content: Content, c: Country, id: Id, government: boolean, by: Reform['by']) {
  const e = government ? content.governments.get(id) : content.institutions.get(id)
  if (!e || c.reform || !holds(read(c), e.requires)) return false
  c.reform = { id, slot: government ? 'government' : content.institutions.get(id)!.slot, done: 0, by }
  return true
}
function finish(content: Content, c: Country, id: Id, government: boolean) {
  if (!government) return place(content, c, id)
  c.government = id
  for (const i of content.governments.get(id)?.institutions ?? []) if (holds(read(c), content.institutions.get(i)?.requires)) place(content, c, i)
  return true
}
function chooseReform(content: Content, c: Country) {
  // A change of regime needs more than approval: the present one must be failing.
  const settled = logistic(3 * z(c.metrics.legitimacy) - 3 * z(c.metrics.unrest))
  const bar = (o: Option) => (o.slot === 'government' ? 0.3 + 0.6 * settled : 0.3)
  const ranked = options(content, c).filter((o) => !o.missing.length && o.slot !== 'other').map((o) => ({ o, v: o.support + gain(content, c, o) - bar(o) })).sort((a, b) => b.v - a.v)
  return ranked[0]?.v > 0 ? ranked[0].o : null
}
/** What the state expects to get out of a change: revenue, control and order, less the price. */
const interest: Effects = { admin: 0.5, central: 0.3, commerce: 0.2, literacy: 0.15, legitimacy: 0.5, unrest: -0.5 }
function gain(content: Content, c: Country, o: Option) {
  const r = read(c)
  const worth = (id: Id) => {
    const e = o.slot === 'government' ? content.governments.get(id) : content.institutions.get(id)
    return e ? sum(Object.entries(interest).map(([k, w]) => w * (e.effects?.[k as Metric] ?? 0))) - 0.05 * ('cost' in e ? e.cost ?? 0 : 0) + 0.5 * score(r, e.fit) : 0
  }
  const before = o.slot === 'government' ? c.government : c.institutions.find((i) => content.institutions.get(i)?.slot === o.slot)
  return clamp(worth(o.id) - (before ? worth(before) : 0), -0.5, 0.5)
}

// ----- incidents -----
export type Side = 'a' | 'b' | 'both'
/** Every answer helps one side and costs something elsewhere. Returns what changed, in points. */
export function resolve(s: State, c: Country, incident: Incident, side: Side) {
  const g = (id: Id) => c.groups[id]
  const change = (id: Id, v: number) => { if (g(id)) g(id).favor = clamp(g(id).favor + v, -1.5, 1.5) }
  const h = incident.heat
  if (side === 'both') { change(incident.a, 0.15); change(incident.b, 0.15) } else {
    change(side === 'a' ? incident.a : incident.b, 0.5)
    change(side === 'a' ? incident.b : incident.a, -0.6)
  }
  const unrest = side === 'both' ? -3 * h : 6 * h * (g(side === 'a' ? incident.b : incident.a)?.influence ?? 0.2) * 3
  const legitimacy = side === 'both' ? -2 * h : 2 * h
  c.metrics.unrest = clamp(c.metrics.unrest + unrest, 1, 99)
  c.metrics.legitimacy = clamp(c.metrics.legitimacy + legitimacy, 1, 99)
  s.incidents = s.incidents.filter((x) => x.id !== incident.id)
  return { unrest, legitimacy, /** One-off cost, percent of yearly output. */ cost: side === 'both' ? 0.3 * h : 0 }
}

const stronger = (c: Country, i: Incident): Side => {
  const lead = (c.groups[i.a]?.influence ?? 0) - (c.groups[i.b]?.influence ?? 0)
  return Math.abs(lead) < 0.03 ? 'both' : lead > 0 ? 'a' : 'b'
}

// ----- the month -----
export type Advance = { auto: (id: Id) => boolean; external?: External; known?: Map<Id, number> }
const known = (s: State) => {
  const n = new Map<Id, number>(), all = Object.values(s.countries)
  for (const c of all) for (const t of c.techs) n.set(t, (n.get(t) ?? 0) + 1)
  for (const [k, v] of n) n.set(k, v / Math.max(1, all.length))
  return n
}
export const adoption = known
export function advance(content: Content, s: State, options: Advance): Event[] {
  const out: Event[] = [], shares = known(s)
  s.month++
  if (s.audit > 0) s.audit--
  for (const [id, c] of Object.entries(s.countries)) step(content, s, id, c, { ...options, known: shares }, out)
  s.log = [...s.log, ...out.filter((e) => e.country === s.home || e.kind === 'era')].slice(-KEEP.log)
  if (s.month % 3 === 0) record(s)
  return out
}
function record(s: State) {
  const c = s.countries[s.home]
  s.history.push({ m: s.month, x: metricIds.map((k) => Math.round(c.metrics[k] * 10) / 10), p: Object.fromEntries(Object.entries(c.paths).map(([k, v]) => [k, Math.round(v.z * 100) / 100])) })
  if (s.history.length > KEEP.history) s.history = s.history.filter((_, i) => i % 2 === 1 || i > KEEP.history / 2)
}
function step(content: Content, s: State, id: Id, c: Country, o: Advance, out: Event[]) {
  const home = id === s.home, auto = o.auto(id), r = read(c)
  const say = (kind: string, ref: Id, value?: number) => out.push({ month: s.month, country: id, kind, ref, ...(value === undefined ? {} : { value }) })
  const external = home ? o.external : undefined

  // Everything below reads the same snapshot r and is written back at the end.
  const metrics = {} as Metrics
  for (const k of metricIds) metrics[k] = clamp(c.metrics[k] + (capacity(content, r, k, external) - c.metrics[k]) * (1 - Math.exp(-DT / spans[k])), 1, 99)
  const power = powers(content, r, s.alternate)
  const found: Id[] = []
  const progress: Record<Id, number> = { ...c.progress }
  for (const x of agenda(content, r, s.alternate)) {
    const luck = 0.5 + random(s) + (random(s) < 0.01 ? 4 : 0)
    const p = (progress[x.t.id] ?? 0) + pace(r, x, o.known!.get(x.t.id) ?? 0) * luck
    if (p >= 1) { found.push(x.t.id); delete progress[x.t.id] } else progress[x.t.id] = p
  }
  const influence = groupShares(content, r)
  const groups: Country['groups'] = {}
  for (const [g, target] of Object.entries(influence)) {
    const old = c.groups[g] ?? { influence: 0, stance: 0, favor: 0 }
    groups[g] = { influence: old.influence + (target - old.influence) * (1 - Math.exp(-DT / 3)), stance: old.stance + (stanceOf(content, r, g) - old.stance) * (1 - Math.exp(-DT)), favor: old.favor * Math.exp(-DT / 2) }
  }
  const whole = sum(Object.values(groups).map((g) => g.influence)) || 1
  for (const g of Object.values(groups)) g.influence /= whole

  const paths: Country['paths'] = {}
  for (const p of content.paths.values()) {
    const old = c.paths[p.id] ?? { z: 0, stage: 0 as const }
    const can = (s.alternate || p.kind !== 'fictional') && holds(r, p.requires)
    const target = can ? logistic(score(r, p.score)) : 0
    const v = old.z + (target - old.z) * (1 - Math.exp(-DT / 4))
    // Separate thresholds for rising and falling keep a path from flickering.
    const stage = v >= (old.stage === 2 ? 0.5 : 0.65) ? 2 : v >= (old.stage >= 1 ? 0.22 : 0.35) ? 1 : 0
    if (stage !== old.stage) say(stage > old.stage ? 'path-up' : 'path-down', p.id, stage)
    if (v > 0.002 || stage) paths[p.id] = { z: v, stage }
  }

  // Orders to act come from tensions as they stand now.
  for (const x of rivalries(content, r)) {
    if (random(s) >= 0.05 * x.heat) continue
    const incident: Incident = { id: `${s.month}:${x.path}:${x.rivalry.id}`, month: s.month, path: x.path, rivalry: x.rivalry.id, a: x.rivalry.a, b: x.rivalry.b, heat: x.heat }
    if (home && !auto) {
      if (s.incidents.length < KEEP.incidents && !s.incidents.some((i) => i.rivalry === x.rivalry.id && i.path === x.path)) { s.incidents.push(incident); say('incident', x.rivalry.id, x.heat) }
    } else {
      incident.id += ':' + id
      const before = { ...c.metrics }
      resolve(s, c, incident, stronger(c, incident))
      for (const k of ['unrest', 'legitimacy'] as const) metrics[k] = clamp(metrics[k] + c.metrics[k] - before[k], 1, 99)
      for (const g of [x.rivalry.a, x.rivalry.b]) if (groups[g]) groups[g].favor = c.groups[g]?.favor ?? 0
      if (home) say('incident-auto', x.rivalry.id, x.heat)
    }
  }

  Object.assign(c, { metrics, power, progress, groups, paths })
  // Left alone for a year, a dispute is settled by whoever is stronger.
  if (home) for (const i of s.incidents.filter((x) => s.month - x.month >= 12)) { resolve(s, c, i, stronger(c, i)); say('incident-auto', i.rivalry, i.heat) }
  for (const t of found) {
    c.techs.push(t)
    if (c.focus === t) c.focus = ''
    say('tech', t)
  }

  if (c.reform) reform(content, s, c, say)
  else if (auto && random(s) < 0.02) {
    const pick = chooseReform(content, c)
    if (pick) { beginReform(content, c, pick.id, pick.slot === 'government', 'auto'); say('reform-start', pick.id) }
  }

  // Workers made redundant by new methods look for other work for years.
  const now = read(c), labor = production(content, now).labor
  c.displaced = clamp(c.displaced * Math.exp(-DT / 5) + Math.max(0, c.labor - labor) * 0.5, 0, 1)
  c.labor = labor

  const economy = bestEconomy(content, now)
  if (economy && economy !== c.economy) { c.economy = economy; say('economy', economy) }
  if (!s.lock) {
    const ranked = [...content.eras.values()].filter((e) => holds(now, e.requires)).map((e) => ({ id: e.id, v: score(now, e.fit) + (e.id === c.era ? 0.35 : 0) })).sort((a, b) => b.v - a.v)
    if (ranked[0] && ranked[0].id !== c.era) { c.era = ranked[0].id; say('era', c.era) }
  }
}
function reform(content: Content, s: State, c: Country, say: (kind: string, ref: Id, value?: number) => void) {
  const f = c.reform!, government = f.slot === 'government'
  const e = government ? content.governments.get(f.id) : content.institutions.get(f.id)
  // The entry may have gone with its mod, or its basis may have been lost.
  if (!e || !holds(read(c), e.requires)) { c.reform = null; return say('reform-lost', f.id) }
  const need = option(content, c, f.id, government)!
  f.done++
  const risk = 0.06 * logistic(-5 * need.support - 1.5 * z(c.metrics.admin))
  if (random(s) < risk) {
    c.reform = null
    c.metrics.legitimacy = clamp(c.metrics.legitimacy - 4, 1, 99)
    return say('reform-failed', f.id)
  }
  if (f.done < need.months) return
  c.reform = null
  finish(content, c, f.id, government)
  c.metrics.unrest = clamp(c.metrics.unrest + 12 * Math.max(0, -need.support), 1, 99)
  say('reform-done', f.id)
}

// ----- links to the rest of the game -----
/** Yearly cost of extra effort and of institutions added since the start, percent of output. */
export const budgetCost = (content: Content, s: State) => {
  const c = s.countries[s.home]
  return sum(policyIds.map((k) => (c.policies[k] / 100) * policyCost[k])) + upkeep(content, c) - s.baseCost
}
/** Yearly potential growth the game's economy assumes without an era. */
export const STANDARD_GROWTH = 1.6
/** What the next economic turn of `dt` years receives. The level moves towards what present methods allow, at most 3 percent a year. */
export function economyInput(content: Content, s: State, dt: number) {
  const c = s.countries[s.home], r = read(c)
  const gap = 25 * (production(content, r).output - s.passed)
  const passing = clamp(gap, -3 * dt, 3 * dt)
  const level = passing + ((content.economies.get(c.economy)?.growth ?? STANDARD_GROWTH) - STANDARD_GROWTH) * dt
  return { passing, level, inflation: 0, confidence: clamp(-12 * Math.max(0, z(c.metrics.unrest)), -12, 0), unemployment: clamp(20 * c.displaced, 0, 8) }
}
export function afterEconomy(content: Content, s: State, dt: number) { s.passed += economyInput(content, s, dt).passing / 25 }
/** Why an entry scores as it does, strongest first. */
export const reasons = (r: Reading, terms: Term[] = []) =>
  terms.map((t) => ({ on: t.on, value: contribution(r, t), basis: t.basis ?? 'design' as const })).filter((x) => Math.abs(x.value) > 0.02).sort((a, b) => Math.abs(b.value) - Math.abs(a.value))
