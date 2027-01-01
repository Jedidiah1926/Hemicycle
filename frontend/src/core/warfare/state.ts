import { clamp } from '../simulation-math'
import { draw, nextId, trait } from '../international/state'
import { warView, type WarView } from '../international/war'
import type { Country, World } from '../international/types'
import type { Content } from './catalog'
import type { Force, Graph, Id, Theatre, Unit, War, WarEvent } from './types'

export { clamp, draw, nextId, trait }
/** Everything a step reads besides its own state. */
export interface Env {
  w: World
  g: Graph
  owners: Record<string, Id>
  c: Content
  /** Whether the engine commands this country's forces. */
  auto(id: Id): boolean
  /** No state starts a war by its own decision. */
  quiet?: boolean
  /** The staff runs the home war effort, and the player decides politics. */
  delegate?: boolean
  /** Single home formations may be taken out of the staff's hands. */
  direct?: boolean
  /** Highest mobilisation the home staff may order without new consent. */
  cap?: number
  /** Conditions of the player's country that only the game knows. */
  home: { budget: number; loyalty: number; graft: number; censor: number; freedom: number; officers: { id: string; name: string; loyalty: number }[] }
}

export function createTheatre(seed: number, home: Id, people = 1e6): Theatre {
  return {
    version: 1, seed: seed | 0, draws: 0, serial: 0, day: 0, home, people,
    control: {}, damage: {}, unrest: {}, claims: {}, depots: [], grants: [], units: [], commanders: [], forces: {},
    wars: [], fronts: [], battles: [], calls: [], payments: [], barred: [], log: [],
  }
}

/** Lookup tables rebuilt from the state. They are never saved. */
export interface Index {
  g: Graph
  owners: Record<string, Id>
  own: Id[]
  ctl: Id[]
  /** Land links whose two sides are at war. Updated only around a change. */
  line: Set<number>
  units: Map<number, Unit[]>
  foes: Map<Id, Map<Id, War>>
  friends: Map<Id, Set<Id>>
  /** Bumped when control or the set of wars changes. */
  rev: number
  stale: boolean
  changed: Set<string>
  supply: Map<Id, Float64Array>
  capital: Map<Id, number>
  held: Map<Id, number[]>
  view: WarView
  month: number
  pass: Map<string, boolean>
}
const cache = new WeakMap<Theatre, Index>()
const edge = (x: Index, i: number, j: number) => (i < j ? i * x.g.list.length + j : j * x.g.list.length + i)
export function index(t: Theatre, e: Env): Index {
  const old = cache.get(t)
  if (old && old.g === e.g && old.owners === e.owners) {
    if (old.month !== e.w.month) { old.month = e.w.month; old.view = warView(e.w); old.pass.clear() }
    return old
  }
  const { g } = e, known = (id: Id | undefined) => (id && e.w.countries[id] ? id : '')
  const own = g.list.map((p) => known(e.owners[p.key]))
  const x: Index = {
    g, owners: e.owners, own, ctl: g.list.map((p, i) => known(t.control[p.key]) || own[i]), line: new Set(), units: new Map(),
    foes: new Map(), friends: new Map(), rev: 1, stale: true, changed: new Set(), supply: new Map(), capital: new Map(), held: new Map(),
    view: warView(e.w), month: e.w.month, pass: new Map(),
  }
  cache.set(t, x)
  for (const u of t.units) if (g.at.has(u.at)) seat(x, u, g.at.get(u.at)!)
  sides(t, x)
  return x
}
export const forget = (t: Theatre) => cache.delete(t)
const serial = (u: Unit) => parseInt(u.id.slice(1), 36) || 0
/** Lists keep the order of creation, so a reloaded game fights the same war. */
function seat(x: Index, u: Unit, i: number) {
  const l = x.units.get(i)
  if (!l) { x.units.set(i, [u]); return }
  let k = l.length
  while (k && serial(l[k - 1]) > serial(u)) k--
  l.splice(k, 0, u)
}
export function place(x: Index, u: Unit, i: number) {
  const from = x.g.at.get(u.at), list = from == null ? undefined : x.units.get(from)
  if (list) { const k = list.indexOf(u); if (k >= 0) list.splice(k, 1); if (!list.length) x.units.delete(from!) }
  u.at = x.g.list[i].key
  seat(x, u, i)
}
export function remove(t: Theatre, x: Index, u: Unit) {
  const i = x.g.at.get(u.at), list = i == null ? undefined : x.units.get(i)
  if (list) { const k = list.indexOf(u); if (k >= 0) list.splice(k, 1); if (!list.length) x.units.delete(i!) }
  const k = t.units.indexOf(u)
  if (k >= 0) t.units.splice(k, 1)
}
/** Rebuild the relations between belligerents, then the whole line. */
export function sides(t: Theatre, x: Index) {
  x.foes.clear(); x.friends.clear()
  for (const w of t.wars) if (w.status !== 'ended') {
    for (const [p, q] of [[w.a, w.b], [w.b, w.a]]) for (const id of p) {
      const f = x.foes.get(id) ?? new Map<Id, War>(), m = x.friends.get(id) ?? new Set<Id>()
      for (const k of q) if (!f.has(k) || w.status === 'active') f.set(k, w)
      for (const k of p) if (k !== id) m.add(k)
      x.foes.set(id, f); x.friends.set(id, m)
    }
  }
  x.line.clear()
  x.g.list.forEach((_, i) => scan(x, i))
  x.rev++; x.stale = true; x.held.clear()
  x.supply.clear()
}
function scan(x: Index, i: number) {
  for (const j of x.g.list[i].land) {
    const k = edge(x, i, j)
    if (x.ctl[i] && x.ctl[j] && x.foes.get(x.ctl[i])?.has(x.ctl[j])) x.line.add(k)
    else x.line.delete(k)
  }
}
/** Transfer control of one province. Only its own links are examined. */
export function seize(t: Theatre, x: Index, i: number, to: Id) {
  const key = x.g.list[i].key
  if (x.ctl[i] === to) return
  x.ctl[i] = to
  if (to === x.own[i] || !to) delete t.control[key]
  else t.control[key] = to
  if (to === x.own[i]) delete t.unrest[key]
  else t.unrest[key] ??= 25
  scan(x, i)
  x.changed.add(key); x.held.clear(); x.rev++; x.stale = true
}
export const warOf = (x: Index, a: Id, b: Id) => x.foes.get(a)?.get(b)
export const fighting = (x: Index, a: Id, b: Id) => warOf(x, a, b)?.status === 'active'
export const allied = (x: Index, a: Id, b: Id) => a === b || !!x.friends.get(a)?.has(b)
export function held(x: Index, id: Id) {
  if (!x.held.size) x.ctl.forEach((c, i) => { const l = x.held.get(c); if (l) l.push(i); else x.held.set(c, [i]) })
  return x.held.get(id) ?? []
}
/** Peaceful entry: own side, an unclaimed region, a treaty or a grant. */
export function mayPass(t: Theatre, x: Index, id: Id, i: number) {
  const c = x.ctl[i]
  if (!c || allied(x, id, c)) return true
  const k = id + '>' + c
  let v = x.pass.get(k)
  if (v == null) x.pass.set(k, v = t.grants.includes(k) || x.view.transit(id, c))
  return v
}
export const mayEnter = (t: Theatre, x: Index, id: Id, i: number) => mayPass(t, x, id, i) ||
  (fighting(x, id, x.ctl[i]) && !(id === t.home && x.own[i] !== id && t.barred.includes(warOf(x, id, x.ctl[i])!.id)))

export function tell(t: Theatre, out: WarEvent[] | undefined, kind: string, a: Id, b: Id, more: Partial<WarEvent> = {}) {
  const e: WarEvent = { day: t.day, kind, a, b, ...more }
  t.log.unshift(e)
  if (t.log.length > 420) t.log.length = 360
  out?.push(e)
  return e
}

/** Seat of government: the marked capital, otherwise the heart of the largest
 *  connected part of the country. */
export function capital(x: Index, id: Id): number {
  const c = x.capital.get(id)
  if (c != null) return c
  const mine = x.own.flatMap((o, i) => (o === id ? [i] : [])), P = x.g.list
  let best = mine.find((i) => P[i].city === 3) ?? -1
  if (best < 0 && mine.length) {
    const left = new Set(mine)
    let main: number[] = [], top = -1
    while (left.size) {
      const part = [left.values().next().value!]; left.delete(part[0])
      for (let k = 0; k < part.length; k++) for (const j of P[part[k]].land) if (left.delete(j)) part.push(j)
      const size = part.reduce((n, i) => n + P[i].people, 0)
      if (size > top) { top = size; main = part }
    }
    const cx = main.reduce((n, i) => n + P[i].x, 0) / main.length, cy = main.reduce((n, i) => n + P[i].y, 0) / main.length
    best = main.reduce((b, i) => {
      const v = Math.hypot(P[i].x - cx, P[i].y - cy) / x.g.step - P[i].city * 1.5
      return v < b[1] ? [i, v] : b
    }, [main[0], Infinity])[0]
  }
  x.capital.set(id, best)
  return best
}

// ----- forces -----
export const citizens = (c: Country, people: number) => Math.max(1000, trait(c, 'population') * people)
/** Annual military budget a state can carry, percent of output. */
export const customary = (c: Country) => 0.8 + trait(c, 'military') / 28
export function standing(c: Country, people: number) {
  return citizens(c, people) * (0.001 + 0.0001 * trait(c, 'military'))
}
/** Raise the peacetime army of a state from its own profile. */
export function enlist(t: Theatre, e: Env, id: Id): Force | null {
  if (t.forces[id]) return t.forces[id]
  const c = e.w.countries[id], x = index(t, e)
  if (!c) return null
  const men = standing(c, t.people), rich = trait(c, 'percapita'), mil = trait(c, 'military')
  const mine = x.own.flatMap((o, i) => (o === id && x.ctl[i] === id ? [i] : []))
  const allowed = e.c.allowed(id), pick = (b: string) => allowed.filter((u) => u.branch === b)
  const coast = mine.filter((i) => x.g.list[i].port > 0)
  const f: Force = t.forces[id] = {
    id, people: t.people, pool: men * 0.15, reserve: men * (1 + mil / 40), kit: 0, level: 0, target: 0, economy: 'civil', ration: 0,
    posture: 'balance', rule: trait(c, 'democracy') > 50 ? 'lenient' : 'military', rebuild: 0.5, convoy: 60, support: 50, exhaustion: 0,
    legitimacy: 50, rally: 0, loyalty: clamp(45 + (trait(c, 'stability') - 50) * 0.5 + (mil - 50) * 0.15), influence: clamp(20 + (50 - trait(c, 'democracy')) * 0.35 + (mil - 50) * 0.3),
    graft: clamp(0.35 - trait(c, 'democracy') / 400 - rich / 500, 0.03, 0.5), dead: 0, wounded: 0, captured: 0, month: 0, last: 0, hidden: 0,
    cost: customary(c), budget: customary(c), debt: 0, due: 0, refugees: 0, hosted: 0, food: 1, fuel: 1, arms: 1, orders: {}, audited: 0, disarmed: 0,
  }
  if (!mine.length) return f
  const sea = coast.length ? pick('sea') : [], air = pick('air')
  const land = pick('land').sort((a, b) => a.gear - b.gear)
  const count = clamp(Math.round(2 + Math.sqrt(men / 9000)), 2, Math.min(16, Math.max(3, mine.length * 2)))
  // Richer armies replace plain formations with equipped ones.
  const heavy = clamp(0.1 + (rich - 30) / 130, 0.05, 0.6)
  const plan = Array.from({ length: count }, (_, k) => {
    const r = (k + 0.5) / count
    return r < 1 - heavy || land.length < 2 ? land[0] : land[1 + Math.floor((r - 1 + heavy) / heavy * (land.length - 1) * 0.999)]
  })
  const ships = sea.length ? clamp(Math.round(Math.pow(c.profile.gdp, 0.4) / 2), 1, 5) : 0
  const wings = air.length ? clamp(Math.round(Math.pow(c.profile.gdp, 0.4) * (0.4 + rich / 120) / 2), 1, 5) : 0
  const base = men / (plan.reduce((n, u) => n + u.men, 0) + 0.25 * (ships + wings) + 0.1)
  f.kit = c.profile.gdp * 0.012 * (0.5 + mil / 100) / Math.max(1, base * (plan.reduce((n, u) => n + u.men * u.gear, 0) + 0.25 * 4 * (ships + wings)))
  const exposed = (i: number) => x.g.list[i].land.reduce((n, j) => {
    const o = x.ctl[j]
    return o && o !== id ? n + 1 + (e.w.relations[id + '>' + o]?.threat ?? 30) / 40 : n
  }, 0)
  const posts = [...mine].sort((a, b) => exposed(b) - exposed(a) || a - b).slice(0, Math.max(1, Math.ceil(count * 0.7)))
  const cap = capital(x, id)
  plan.forEach((u, k) => raise(t, x, e, id, u.id, k % 4 === 3 ? cap : posts[k % posts.length], { men: base * u.men, ready: true }))
  for (let k = 0; k < ships; k++) raise(t, x, e, id, sea[k % sea.length].id, coast[k % coast.length], { men: base * sea[k % sea.length].men, ready: true })
  for (let k = 0; k < wings; k++) raise(t, x, e, id, air[k % air.length].id, cap, { men: base * air[k % air.length].men, ready: true })
  command(t, e, id)
  return f
}
/** New formations start empty and fill through the normal replacement flow. */
export function raise(t: Theatre, x: Index, e: Env, owner: Id, type: string, i: number, o: { men: number; ready?: boolean; name?: string; auto?: boolean }): Unit {
  const c = e.w.countries[owner], f = t.forces[owner], k = t.units.filter((u) => u.owner === owner && u.type === type).length + 1
  const u: Unit = {
    id: nextId(t, 'u'), owner, type, name: o.name ?? '', at: x.g.list[i].key, sea: false, men: o.ready ? o.men * 0.92 : 0, full: o.men,
    gear: o.ready ? 0.9 : 0, training: o.ready ? clamp(35 + trait(c, 'military') * 0.4) : 12, morale: clamp(50 + (f.loyalty - 50) * 0.3),
    org: o.ready ? 80 : 0, supply: 1, dug: 0, path: [], progress: 0, auto: o.auto ?? true, front: '', commander: '', orders: 'hold',
  }
  if (!u.name) u.name = '#' + k
  t.units.push(u)
  seat(x, u, i)
  return u
}
/** Commanders come from the game's officers. Other states draw their own. */
export function command(t: Theatre, e: Env, id: Id) {
  const own = t.commanders.filter((c) => c.owner === id)
  if (id === t.home) for (const o of e.home.officers.slice(0, 12)) {
    const old = own.find((c) => c.source === o.id)
    if (old) { old.name = o.name; old.loyalty = o.loyalty; continue }
    t.commanders.push({ id: nextId(t, 'g'), owner: id, name: o.name, skill: Math.round(35 + draw(t) * 45), loyalty: o.loyalty, ambition: Math.round(20 + draw(t) * 65), source: o.id })
  }
  let n = t.commanders.filter((c) => c.owner === id).length
  const want = Math.min(6, Math.ceil(t.units.filter((u) => u.owner === id && e.c.unit(u.type).branch === 'land').length / 3))
  while (n < want) {
    n++
    t.commanders.push({ id: nextId(t, 'g'), owner: id, name: '', skill: Math.round(30 + draw(t) * 45), loyalty: Math.round(clamp(t.forces[id].loyalty + (draw(t) - 0.5) * 30)), ambition: Math.round(20 + draw(t) * 65), source: '' })
  }
  const staff = t.commanders.filter((c) => c.owner === id)
  const free = t.units.filter((u) => u.owner === id && !staff.some((c) => c.id === u.commander))
  free.forEach((u, k) => { u.commander = staff.length && e.c.unit(u.type).branch === 'land' ? staff[k % staff.length].id : '' })
}
export const leader = (t: Theatre, u: Unit) => t.commanders.find((c) => c.id === u.commander)

/** Fighting value of one formation before terrain and support. */
export function strength(t: Theatre, e: Env, u: Unit, role: 'attack' | 'defense'): number {
  const k = e.c.unit(u.type), m = e.c.mods(u.owner), c = leader(t, u)
  const skill = c ? 1 + (c.skill - 50) / 250 - Math.max(0, 40 - c.loyalty) / 200 : 0.94
  return u.men / 1000 * (0.3 + 0.7 * Math.min(1.1, u.gear)) * (role === 'attack' ? k.attack * m.attack : k.defense * m.defense) *
    (0.6 + 0.8 * u.training / 100) * (0.5 + 0.7 * u.morale / 100) * (0.25 + 0.75 * u.org / 100) * (0.4 + 0.6 * u.supply) * skill
}
/** Sea or air weight of a country, used where no single province decides. */
export function branchPower(t: Theatre, e: Env, id: Id, branch: 'sea' | 'air') {
  let n = 0
  for (const u of t.units) if (u.owner === id && e.c.unit(u.type).branch === branch)
    n += (strength(t, e, u, 'attack') + strength(t, e, u, 'defense')) * (branch === 'sea' && u.orders !== 'patrol' && !u.sea ? 0.35 : 1)
  return n
}
/** Share of the sea that a country's side controls against its enemies. */
export function seaShare(t: Theatre, e: Env, x: Index, id: Id) {
  const foes = [...(x.foes.get(id) ?? [])].filter(([, w]) => w.status === 'active').map(([k]) => k)
  if (!foes.length) return 1
  const sum = (l: Id[]) => l.reduce((n, k) => n + branchPower(t, e, k, 'sea'), 0)
  const us = sum([id, ...(x.friends.get(id) ?? [])]), them = sum(foes)
  return them <= 0 ? 1 : us / (us + them)
}
export const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h ^= h >>> 15; h = Math.imul(h, 0x85ebca6b); return ((h ^ (h >>> 13)) >>> 0) / 4294967296 }
