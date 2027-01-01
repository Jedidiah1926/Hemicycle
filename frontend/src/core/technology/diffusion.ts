// From a finished technology to one in general use: a first product, then an
// S-shaped spread (Griliches, 1957) that conditions can slow or stop short.
import { clamp, sum } from '../simulation-math'
import { logistic, pushes, score, z, type Reading } from '../eras/model'
import type { Content, Country, Id, Metric, State, TechEntry } from '../eras/types'
import { labShares } from './research'
import { share, total } from './use'

const DT = 1 / 12
/** Above this share a technology counts as in general use and is no longer tracked. */
const GENERAL = 0.97
const START = 0.02

export type Limit = 'cost' | 'skill' | 'infra' | 'carrier' | 'rules'
/** The largest share of users that present conditions allow, and what holds it there. */
export function ceiling(r: Reading, t: TechEntry): { value: number; limit: Limit; parts: Record<Limit, number> } {
  const m = r.c.metrics, hard = ((t.cost ?? 10) - 10) / 10, d = r.c.research
  const parts: Record<Limit, number> = {
    cost: logistic(2 + 1.4 * z(m.commerce) + 0.8 * z(m.industry) - 0.6 * hard),
    skill: logistic(2 + 1.2 * z(m.schooling) + 0.8 * z(m.literacy) - 0.6 * hard),
    infra: logistic(2 + 1.2 * z(m.transport) + 0.8 * z(m.comms) - 0.3 * hard),
    carrier: Math.min(1, ...(t.carriers ?? []).map((id) => 0.05 + share(r, id))),
    rules: logistic(2.4 + 2 * score(r, t.adopt)),
  }
  const limit = (Object.keys(parts) as Limit[]).sort((a, b) => parts[a] - parts[b])[0]
  let value = Math.min(1, parts[limit] * 1.15)
  if (d.support.includes(t.id)) value = 1 - (1 - value) * 0.6
  if (d.restrain.includes(t.id)) value *= 0.5
  return { value, limit, parts }
}
/** Share of other users that chose the same version, 1 while there is nobody to differ from. */
export function match(r: Reading, t: TechEntry, standards: Standards) {
  const mine = r.c.research.standard[t.id], all = standards.get(t.id)
  if (!mine || !all) return 1
  const own = share(r, t.id), rest = sum(Object.values(all)) - own
  return rest < 0.02 ? 1 : clamp(((all[mine] ?? 0) - own) / rest, 0, 1)
}
/** Growth rate of the spread, per year. */
export function speed(r: Reading, t: TechEntry, standards: Standards) {
  const m = r.c.metrics, d = r.c.research
  const old = (t.replaces ?? []).map((id) => share(r, id))
  return (0.05 + 0.45 * logistic(1.2 * z(m.comms) + 0.6 * z(m.commerce) + 0.6 * z(m.literacy) + 0.5 * z(m.transport)))
    * (t.diffusion ?? 1)
    // Those who have paid for the older method wait.
    * (1 - 0.3 * (old.length ? sum(old) / old.length : 0))
    * (0.6 + 0.4 * match(r, t, standards))
    * (d.support.includes(t.id) ? 1.6 : 1) * (d.restrain.includes(t.id) ? 0.35 : 1)
}
/** Years from a finished technology to its first product. */
export const pilotYears = (r: Reading, t: TechEntry) => {
  const m = r.c.metrics, s = labShares(r)
  const drive = t.sector === 'state' ? logistic(1.2 * z(m.admin) + 0.8 * z(m.central)) : logistic(0.8 * z(m.commerce) + 0.5 * z(m.capital) + 1.5 * (s.firm - 0.3))
  return (0.6 + 0.1 * (t.cost ?? 10)) / (0.4 + 1.2 * drive) / (r.c.research.support.includes(t.id) ? 1.5 : 1)
}

export function spreadMonth(content: Content, c: Country, r: Reading, standards: Standards, home: boolean, random: () => number, say: (kind: string, ref: Id, value?: number) => void) {
  const pilot: Country['pilot'] = {}, adoption: Country['adoption'] = {}, d = c.research
  for (const id of Object.keys(c.pilot)) {
    const t = content.techs.get(id)
    if (!t) { pilot[id] = c.pilot[id]; continue }
    const p = c.pilot[id] + (DT / pilotYears(r, t)) * (0.5 + random())
    if (p < 1) { pilot[id] = p; continue }
    // The first product may find no buyers. The next attempt starts half-way.
    if (random() < 0.5 * (t.risk ?? 0.3)) { pilot[id] = 0.5; say('tech-flop', id); continue }
    adoption[id] = START
    say('tech-market', id)
  }
  // Giving up something in general use starts from all of it.
  for (const id of d.restrain) if (r.techs.has(id) && !(id in c.adoption) && !(id in c.pilot)) adoption[id] = GENERAL
  for (const id of Object.keys(c.adoption)) {
    const t = content.techs.get(id), a = c.adoption[id]
    if (!t) { adoption[id] = a; continue }
    const top = ceiling(r, t).value
    const q = speed(r, t, standards)
    const next = a <= top ? a + DT * q * (a + 0.1) * (1 - a / top) : a + (top - a) * (DT / 8)
    // Other countries are followed only until conditions let them go no further.
    if (!d.restrain.includes(id) && (next >= GENERAL || (!home && next >= 0.93 * top))) { say('tech-general', id); continue }
    if (home) for (const mark of [0.16, 0.5]) if (a < mark && next >= mark) say(mark < 0.3 ? 'tech-spread' : 'tech-half', id)
    adoption[id] = clamp(next, 0.005, 1)
  }
  return { pilot, adoption }
}

// ----- competing versions -----
/** Users of each version over all countries. */
export type Standards = Map<Id, Record<Id, number>>
export function standardsOf(s: State): Standards {
  const out: Standards = new Map()
  for (const c of Object.values(s.countries)) for (const [id, v] of Object.entries(c.research.standard)) {
    if (!c.techs.includes(id)) continue
    const row = out.get(id) ?? {}
    row[v] = (row[v] ?? 0) + (id in c.adoption ? c.adoption[id] : id in c.pilot ? 0 : 1)
    out.set(id, row)
  }
  return out
}
/** Countries settle on a version when they begin to use a technology. What others use counts most, so an early lead lasts (Arthur, 1989). */
export function chooseStandards(content: Content, c: Country, r: Reading, standards: Standards, auto: boolean, random: () => number, say: (kind: string, ref: Id) => void) {
  for (const id of r.techs) {
    const options = content.techs.get(id)?.standards
    if (!options?.length || id in c.pilot) continue
    const mine = c.research.standard[id], all = standards.get(id) ?? {}, users = sum(Object.values(all)) || 1
    if (!mine || !options.some((o) => o.id === mine)) {
      c.research.standard[id] = options.map((o) => ({ id: o.id, v: 2 * ((all[o.id] ?? 0) / users) + 0.8 * random() })).sort((a, b) => b.v - a.v)[0].id
    } else if (auto && random() < 0.004) {
      const best = options.map((o) => ({ id: o.id, v: (all[o.id] ?? 0) / users })).sort((a, b) => b.v - a.v)[0]
      if (best.id !== mine && best.v - (all[mine] ?? 0) / users > 0.3 + 0.4 * share(r, id)) { switchStandard(c, id, best.id); say('tech-standard', id) }
    }
  }
}
/** Changing over throws away part of what was built. */
export function switchStandard(c: Country, id: Id, to: Id) {
  if (c.research.standard[id] === to) return false
  if (c.research.standard[id] && c.techs.includes(id) && !(id in c.pilot)) c.adoption[id] = (c.adoption[id] ?? 1) * 0.7
  c.research.standard[id] = to
  return true
}

// ----- population -----
export type Society = { life: number; elders: number; births: number; pollution: number; voice: number; jobs: number }
/** Slow consequences for the population. Years of life and the share of old people are game values, not forecasts. */
export function society(content: Content, r: Reading): Society {
  const m = r.c.metrics, sum1 = (k: 'life' | 'births' | 'jobs' | 'voice' | 'pollution') => total(content, r, 'society', k)
  const pollution = Math.tanh(Math.max(0, sum1('pollution')) / 2), births = sum1('births')
  const life = clamp(27 + 62 * (1 - Math.exp(-0.42 * Math.max(0, sum1('life')))) + 4 * z(m.commerce) + 3 * z(m.schooling) - 3 * Math.max(0, z(m.inequality)) - 4 * pollution, 20, 110)
  return { life, births, pollution, elders: clamp(4 + 0.42 * (life - 40) - 8 * births + 3 * z(m.urban), 2, 50), voice: Math.tanh(sum1('voice') / 1.5), jobs: sum1('jobs') }
}
/** The change in every metric that full use of a technology would bring under present conditions, in points. */
export function expected(content: Content, r: Reading, id: Id): { metric: Metric; change: number }[] {
  const t = content.techs.get(id)
  if (!t) return []
  const keys = new Set<Metric>([...(Object.keys(t.effects ?? {}) as Metric[]), ...(t.impacts ?? []).map((x) => x.metric)])
  const { [id]: _a, ...adoption } = r.c.adoption, { [id]: _p, ...pilot } = r.c.pilot
  const all: Reading = { ...r, tech: undefined, techs: new Set([...r.techs, id]), c: { ...r.c, techs: r.techs.has(id) ? r.c.techs : [...r.c.techs, id], adoption, pilot } }
  const level = (x: Reading, k: Metric) => 100 * logistic(clamp(r.c.offset[k] + sum(pushes(content, x, k, {}, false).map((p) => p.value)), -20, 20))
  return [...keys].map((metric) => ({ metric, change: level(all, metric) - level(r, metric) })).filter((x) => Math.abs(x.change) >= 0.05).sort((a, b) => Math.abs(b.change) - Math.abs(a.change))
}
