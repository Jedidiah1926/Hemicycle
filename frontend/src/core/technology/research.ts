// Research: who does it, how much gets done, on what, and what goes wrong.
// Capacity comes from the state of the country. Money, people and organisation
// shift it. Nothing here looks at a particular technology or country.
import { clamp, sum } from '../simulation-math'
import { holds, logistic, score, softmax, z, type Reading } from '../eras/model'
import { labIds, type Content, type Country, type Id, type Lab, type Research, type TechEntry } from '../eras/types'

const DT = 1 / 12
/** Work done in a year at capacity 1, in the units of `cost`. */
const WORK = 8
/** No single project can use more than this share of all research. People and laboratories are not interchangeable. */
const LARGEST = 0.5

export const freshResearch = (): Research => ({
  queue: [], basic: 50, open: 50, fund: { univ: 0, inst: 0, firm: 0 }, talentPolicy: 'none', labs: null, science: 50, talent: 50,
  lessons: {}, licences: {}, support: [], restrain: [], hubs: [], standard: {}, aging: 0, jobs: null,
})

// ----- who does it -----
/** Strength the three kinds of laboratories grow towards, 0 to 2. */
export function labTargets(r: Reading): Record<Lab, number> {
  const m = r.c.metrics, f = r.c.research.fund
  return {
    univ: logistic(-0.6 + 1.6 * z(m.schooling) + 0.6 * z(m.literacy)) * (1 + f.univ / 100),
    inst: logistic(-0.8 + 1.2 * z(m.admin) + 0.8 * z(m.central) + 2 * r.policy.research) * (1 + f.inst / 100),
    firm: logistic(-0.6 + 1.2 * z(m.capital) + 1.2 * z(m.commerce)) * (1 + f.firm / 100),
  }
}
export const labsOf = (r: Reading) => r.c.research.labs ?? labTargets(r)
/** How the work is divided. Craftsmen and amateurs do a fixed amount, which is most of it before there are laboratories. */
export function labShares(r: Reading): Record<Lab | 'craft', number> {
  const l = labsOf(r), all = 0.25 + l.univ + l.inst + l.firm
  return { univ: l.univ / all, inst: l.inst / all, firm: l.firm / all, craft: 0.25 / all }
}
/** Research capacity. 1 is roughly a modern industrial country; advanced schooling counts for more than basic literacy (Squicciarini & Voigtländer, 2015). */
export const research = (r: Reading) => {
  const m = r.c.metrics, l = labsOf(r)
  return 0.12 + 2 * logistic(-1.2 + 1.4 * z(m.schooling) + 0.25 * z(m.literacy) + 0.4 * z(m.comms) + 0.5 * z(m.commerce) + 0.3 * z(m.urban) - 0.3 * Math.max(0, z(m.information)))
    * (1 + 1.2 * r.policy.research) * (1 + 0.35 * z(r.c.research.talent)) * (0.8 + 0.15 * (l.univ + l.inst + l.firm))
}
/** Projects that the state can run side by side. */
export const slots = (r: Reading) => Math.round(clamp(1 + 2.2 * research(r), 1, 6))
/** Share of all research that follows the state's list instead of its own interests. */
export const directed = (r: Reading) => clamp(0.25 + 0.5 * labShares(r).inst + 0.4 * r.policy.research, 0.25, 0.8)

// ----- what it is done on -----
/** Technologies that could be worked on now. */
export const open = (content: Content, r: Reading, alternate: boolean): TechEntry[] =>
  [...content.techs.values()].filter((t) => !r.techs.has(t.id) && (alternate || t.kind !== 'fictional') && holds(r, t.requires))
export type Project = { t: TechEntry; fit: number; share: number; /** Place in the state's running projects, or -1. */ rank: number }
/**
 * Share of the work each open technology gets. Part follows the queue; the rest
 * follows interest. Familiar power sources draw further work, which is how one
 * path locks in (Arthur, 1989). So does work that is well on its way.
 */
export function agenda(content: Content, r: Reading, alternate: boolean): Project[] {
  const list = open(content, r, alternate)
  const ready = new Set(list.map((t) => t.id)), active = r.c.research.queue.filter((id) => ready.has(id)).slice(0, slots(r))
  const rows = list.map((t) => ({ t, rank: active.indexOf(t.id), fit: clamp(score(r, t.speed), -1.6, 1.6) + (t.power ? 1.5 * (r.c.power[t.power] ?? 0) : 0) + (r.c.focus === t.id ? 1.4 : 0) }))
  const own = softmax(rows.map((x) => [x.t.id, x.fit + 1.5 * (r.c.progress[x.t.id] ?? 0)]))
  const led = active.length ? directed(r) : 0, weights = active.map((_, i) => 1 / (i + 1) ** 0.7), all = sum(weights) || 1
  const shares = rows.map((x) => (1 - led) * own[x.t.id] + (x.rank < 0 ? 0 : (led * weights[x.rank]) / all))
  // What one project cannot absorb goes to the others.
  const over = sum(shares.map((v) => Math.max(0, v - LARGEST))), room = sum(shares.map((v) => (v < LARGEST ? v : 0))) || 1
  return rows.map((x, i) => ({ ...x, share: Math.min(LARGEST, shares[i] < LARGEST ? shares[i] * (1 + over / room) : LARGEST) }))
}
/** Contact spreads methods already in use elsewhere (Comin & Hobijn, 2010, for the fact of long adoption lags). `known` is the share of other countries that have it, weighted by access. */
const contact = (known: number, r: Reading) => 1 + 5 * known * (0.5 + r.c.research.open / 100) * logistic(1.2 * z(r.c.metrics.comms) + 1.2 * z(r.c.metrics.commerce))
/** What a country can make of methods handed to it. */
export const absorption = (r: Reading) => logistic(1.5 * z(r.c.metrics.schooling) + z(r.c.metrics.industry))
/** Basic work draws on universities, applied work on what basic research has left behind. */
function nature(r: Reading, t: TechEntry) {
  const d = r.c.research, s = labShares(r)
  return t.nature === 'basic' ? (0.5 + d.basic / 100) * (0.85 + 0.6 * s.univ) : (1.5 - d.basic / 100) * (0.75 + d.science / 200) * (0.9 + 0.3 * s.firm)
}
/** Work done on a technology in one average month, as a share of the whole. */
export function pace(r: Reading, x: { t: TechEntry; fit: number; share: number }, known = 0) {
  const d = r.c.research, id = x.t.id
  return (DT * WORK * research(r) * x.share * Math.exp(0.5 * x.fit) * contact(known, r) * nature(r, x.t) * (1 + 0.08 * (d.lessons[id] ?? 0)) * (id in d.licences ? 1.5 + 2 * absorption(r) : 1)) / Math.max(0.1, x.t.cost ?? 10)
}

// ----- the month -----
/** Setbacks to expect over one whole project at risk 1, the share of progress each costs on average, and how many still teach something. They follow the work done, not the time it takes, so slow research is not bound to fail. */
export const setback = { count: 2.4, loss: 0.2, most: 5 }
export const hazard = (r: Reading, t: TechEntry, work: number) => setback.count * work * (t.risk ?? 0.3) * (1.5 - logistic(2 * z(r.c.metrics.schooling))) * 0.8 ** (r.c.research.lessons[t.id] ?? 0)

export function researchMonth(content: Content, c: Country, r: Reading, alternate: boolean, known: (id: Id) => number, random: () => number, say: (kind: string, ref: Id, value?: number) => void) {
  const progress: Record<Id, number> = { ...c.progress }, found: Id[] = [], d = c.research, lessons = { ...d.lessons }
  for (const x of agenda(content, r, alternate)) {
    const id = x.t.id
    const luck = 0.5 + random() + (random() < 0.01 ? 4 : 0)
    const work = pace(r, x, known(id)) * luck
    let p = (progress[id] ?? 0) + work
    if (p < 1 && p > 0.1 && random() < hazard(r, x.t, work)) {
      const lost = setback.loss * (0.5 + random())
      p *= 1 - lost
      lessons[id] = Math.min(setback.most, (lessons[id] ?? 0) + 1)
      say('tech-setback', id, lost)
    }
    if (p >= 1) { found.push(id); delete progress[id]; delete lessons[id] } else progress[id] = p
  }
  const goal = labTargets(r), now = labsOf(r), rate = 1 - Math.exp(-DT / 6)
  d.labs = Object.fromEntries(labIds.map((k) => [k, now[k] + (goal[k] - now[k]) * rate])) as Record<Lab, number>
  const science = 100 * logistic(1.2 * z(c.metrics.schooling) + (d.basic - 50) / 40 + 0.8 * (labShares(r).univ - 0.3))
  d.science += (science - d.science) * (1 - Math.exp(-DT / 12))
  d.lessons = lessons
  return { progress, found }
}

// ----- people -----
/** What draws trained people to a country. */
export const attraction = (r: Reading) => {
  const m = r.c.metrics
  return Math.tanh(0.8 * (research(r) - 0.8) + 0.5 * z(m.mobility) + 0.4 * z(m.legitimacy) - 0.5 * z(m.unrest) - 0.3 * Math.max(0, z(m.surveillance)) + (r.c.research.talentPolicy === 'invite' ? 0.35 : 0))
}
/** Points of trained people gained or lost in a year. Studies find that leaving need not drain a country for good (Docquier & Rapoport, 2012), so the stock also refills from schooling. */
export function migration(r: Reading, average: number) {
  const flow = 8 * (attraction(r) - average) * (0.2 + 0.8 * logistic(1.5 * z(r.c.metrics.comms))) * (0.5 + r.c.research.open / 100)
  return flow < 0 && r.c.research.talentPolicy === 'keep' ? 0.4 * flow : flow
}
export function talentMonth(c: Country, r: Reading, average: number) {
  const d = c.research, home = 20 + 0.6 * c.metrics.schooling
  d.talent = clamp(d.talent + DT * ((home - d.talent) / 12 + migration(r, average)), 2, 98)
}

/** Yearly public cost of everything ordered here, percent of output. */
export function researchCost(content: Content, c: Country) {
  const d = c.research
  return {
    labs: 0.4 * sum(labIds.map((k) => d.fund[k] / 100)),
    talent: d.talentPolicy === 'invite' ? 0.15 : 0,
    licences: 0.12 * Object.keys(d.licences).length,
    support: 0.12 * d.support.filter((id) => content.techs.has(id) && (id in c.adoption || id in c.pilot)).length,
    hubs: 0.05 * d.hubs.length,
  }
}

// ----- orders -----
/** Puts the queue in order. The first technology that can be worked on also draws general interest. */
export function setQueue(content: Content, c: Country, ids: Id[], r: Reading) {
  c.research.queue = [...new Set(ids)].filter((id) => content.techs.has(id) && !r.techs.has(id)).slice(0, 200)
  c.focus = c.research.queue.find((id) => holds(r, content.techs.get(id)!.requires)) ?? ''
}
