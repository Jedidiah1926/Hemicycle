// Reads a saved era state. Ids are kept even when their mod is not installed,
// so switching the mod back on restores everything; only broken values are reset.
import { clamp } from '../simulation-math'
import { base as basePack } from './base'
import { metricIds, policyIds, type Content, type Country, type Event, type Id, type Incident, type Metrics, type Policy, type Section, type State } from './types'
import { validId, type Source } from './validate'

type Row = Record<string, unknown>
const isRow = (v: unknown): v is Row => !!v && typeof v === 'object' && !Array.isArray(v)
const num = (v: unknown, d: number, min = -Infinity, max = Infinity) => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, min, max) : d)
const idList = (v: unknown, max = 2000): Id[] => (Array.isArray(v) ? [...new Set(v.filter(validId))].slice(0, max) : [])
const table = <T>(v: unknown, make: (x: unknown) => T | null): Record<Id, T> =>
  Object.fromEntries(Object.entries(isRow(v) ? v : {}).filter(([k]) => validId(k)).map(([k, x]) => [k, make(x)] as const).filter((e): e is [Id, T] => e[1] !== null))
const id = (v: unknown) => (validId(v) ? v : '')

function country(v: unknown): Country | null {
  if (!isRow(v)) return null
  const m = isRow(v.metrics) ? v.metrics : {}, o = isRow(v.offset) ? v.offset : {}, p = isRow(v.policies) ? v.policies : {}, f = v.reform
  return {
    era: id(v.era), economy: id(v.economy), government: id(v.government), institutions: idList(v.institutions), techs: idList(v.techs),
    progress: table(v.progress, (x) => num(x, 0, 0, 1)),
    metrics: Object.fromEntries(metricIds.map((k) => [k, num(m[k], 50, 1, 99)])) as Metrics,
    offset: Object.fromEntries(metricIds.map((k) => [k, num(o[k], 0, -40, 40)])) as Metrics,
    power: table(v.power, (x) => num(x, 0, 0, 1)),
    paths: table(v.paths, (x) => (isRow(x) ? { z: num(x.z, 0, 0, 1), stage: (x.stage === 1 || x.stage === 2 ? x.stage : 0) as 0 | 1 | 2 } : null)),
    groups: table(v.groups, (x) => (isRow(x) ? { influence: num(x.influence, 0, 0, 1), stance: num(x.stance, 0, -1, 1), favor: num(x.favor, 0, -1.5, 1.5) } : null)),
    policies: Object.fromEntries(policyIds.map((k) => [k, num(p[k], 0, 0, 100)])) as Record<Policy, number>,
    focus: id(v.focus),
    reform: isRow(f) && validId(f.id) ? { id: f.id, slot: String(f.slot) as never, done: num(f.done, 0, 0, 9999), by: f.by === 'auto' ? 'auto' : 'player' } : null,
    displaced: num(v.displaced, 0, 0, 1), labor: num(v.labor, 0, -10, 10),
  }
}
/** A usable state, or null when there is nothing to restore. */
export function restore(v: unknown, home?: Id): State | null {
  if (!isRow(v) || !isRow(v.countries)) return null
  const countries = Object.fromEntries(Object.entries(v.countries).map(([k, c]) => [k, country(c)] as const).filter((e): e is [Id, Country] => !!e[1] && !(e[0] in Object.prototype)))
  const at = typeof v.home === 'string' && countries[v.home] ? v.home : home && countries[home] ? home : Object.keys(countries)[0]
  if (!at) return null
  const list = (x: unknown) => (Array.isArray(x) ? x.filter(isRow) : [])
  return {
    v: 1, seed: num(v.seed, 1, 0, 4294967295) >>> 0, month: Math.floor(num(v.month, 0, 0, 1e6)), home: at, alternate: v.alternate === true, lock: v.lock === true, start: id(v.start), countries,
    passed: num(v.passed, 0, -20, 20), baseCost: num(v.baseCost, 0, -200, 200), audit: Math.floor(num(v.audit, 0, 0, 120)),
    incidents: list(v.incidents).filter((i) => validId(i.path) && validId(i.rivalry) && validId(i.a) && validId(i.b)).slice(0, 10).map((i) => ({ ...(i as unknown as Incident), id: String(i.id), month: num(i.month, 0), heat: num(i.heat, 0.5, 0, 1) })),
    log: list(v.log).filter((e) => typeof e.kind === 'string').slice(-300).map((e) => ({ month: num(e.month, 0), country: String(e.country), kind: String(e.kind), ref: id(e.ref), ...(typeof e.value === 'number' && Number.isFinite(e.value) ? { value: e.value } : {}) }) as Event),
    history: list(v.history).filter((h) => Array.isArray(h.x) && h.x.length === metricIds.length).slice(-480).map((h) => ({ m: num(h.m, 0), x: (h.x as unknown[]).map((n) => num(n, 50, 0, 100)), p: table(h.p, (n) => num(n, 0, 0, 1)) })),
  }
}
/** What the save uses but the present mods do not supply. */
export function missing(content: Content, s: State) {
  const out = new Map<string, { section: Section; id: Id }>()
  const need = (section: Section, x: Id) => { if (x && !content[section].has(x)) out.set(`${section}:${x}`, { section, id: x }) }
  for (const c of Object.values(s.countries)) {
    need('eras', c.era); need('economies', c.economy); need('governments', c.government)
    c.institutions.forEach((x) => need('institutions', x))
    c.techs.forEach((x) => need('techs', x))
  }
  return [...out.values()]
}
/** The built-in content followed by packs in load order. A pack with `base: false` starts again from nothing. */
export const sourcesOf = (packs: Source[]): Source[] => {
  const fresh = packs.map((p) => isRow(p.pack) && p.pack.base === false).lastIndexOf(true)
  return fresh < 0 ? [{ id: 'base', pack: basePack }, ...packs] : packs.slice(fresh)
}
