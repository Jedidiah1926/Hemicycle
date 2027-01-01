import type { Env, Index } from './state'
import { allied, capital, fighting, forget, held, index, mayEnter, mayPass, place, remove, seize, strength, tell, warOf } from './state'
import type { Id, Theatre, Unit, WarEvent } from './types'

/** Days for an average formation to cross to a neighbour on plain ground. */
export const pace = 4
const sailing = 1.2, boarding = 2
const roads = (infra: number, damage: number) => (1.5 - infra / 125) * (1 + 0.8 * damage)
const far = (x: Index, i: number, j: number) => {
  const p = x.g.list[i], q = x.g.list[j]
  return Math.min(4, Math.max(0.35, Math.hypot(p.x - q.x, p.y - q.y) / (x.g.step || 1)))
}
const march = (t: Theatre, e: Env, x: Index, i: number, j: number) => {
  const p = x.g.list[j]
  return pace * far(x, i, j) * e.c.terrain(p.terrain).move * roads(p.infra, t.damage[p.key] ?? 0)
}
/** Time of the next step in days, for this formation. */
export function stepDays(t: Theatre, e: Env, x: Index, u: Unit, step = u.path[0]) {
  const i = x.g.at.get(u.at), sign = step[0], j = x.g.at.get(sign === '~' || sign === '^' ? step.slice(1) : step)
  if (i == null || j == null) return Infinity
  const k = e.c.unit(u.type), speed = k.speed * e.c.mods(u.owner).speed * (0.5 + 0.5 * u.supply)
  if (sign === '^') return Math.max(1, pace * far(x, i, j) / speed)
  if (sign === '~') return (k.branch === 'sea' ? pace * far(x, i, j) / speed : sailing * far(x, i, j) + (u.sea ? 0 : boarding))
  if (u.sea) return x.g.list[j].port > 0 && mayPass(t, x, u.owner, j) ? 1 : 4
  // Taking over hostile ground is slower than a march behind the lines.
  return march(t, e, x, i, j) / speed * (mayPass(t, x, u.owner, j) ? 1 : 1.4)
}
class Heap {
  a: number[] = []; k: number[] = []
  push(v: number, k: number) {
    const { a, k: q } = this
    let i = a.length
    a.push(v); q.push(k)
    while (i) { const p = (i - 1) >> 1; if (q[p] <= k) break; a[i] = a[p]; q[i] = q[p]; i = p }
    a[i] = v; q[i] = k
  }
  pop() {
    const { a, k: q } = this, top = a[0], v = a.pop()!, k = q.pop()!
    if (a.length) {
      let i = 0
      for (;;) { let c = 2 * i + 1; if (c >= a.length) break; if (c + 1 < a.length && q[c + 1] < q[c]) c++; if (q[c] >= k) break; a[i] = a[c]; q[i] = q[c]; i = c }
      a[i] = v; q[i] = k
    }
    return top
  }
}
/** Least-cost distances from several sources. Shared with the supply model. */
export function spread(n: number, from: [number, number][], next: (i: number, go: (j: number, cost: number) => void) => void, stop = -1) {
  const d = new Float64Array(n).fill(Infinity), prev = new Int32Array(n).fill(-1), h = new Heap(), done = new Uint8Array(n)
  for (const [i, c] of from) if (c < d[i]) { d[i] = c; h.push(i, c) }
  while (h.a.length) {
    const i = h.pop()
    if (done[i]) continue
    done[i] = 1
    if (i === stop) break
    next(i, (j, c) => { const v = d[i] + c; if (v < d[j]) { d[j] = v; prev[j] = i; h.push(j, v) } })
  }
  return { d, prev }
}
const routes = new WeakMap<Index, { rev: number; day: number; map: Map<string, string[] | null> }>()
/** Path for a formation. Null means that it cannot get there. */
export function route(t: Theatre, e: Env, x: Index, u: Unit, to: number): string[] | null {
  const P = x.g.list, n = P.length, from = x.g.at.get(u.at)
  if (from == null || !P[to]) return null
  const k = e.c.unit(u.type)
  if (from === to && !u.sea) return []
  if (k.branch === 'air') return mayPass(t, x, u.owner, to) && far2(x, from, to) <= (k.range ?? 4) * 2.5 ? ['^' + P[to].key] : null
  let c = routes.get(x)
  if (!c || c.rev !== x.rev || c.day !== t.day || c.map.size > 4000) routes.set(x, c = { rev: x.rev, day: t.day, map: new Map() })
  const id = [u.owner, k.branch, from, u.sea ? 1 : 0, to].join()
  const old = c.map.get(id)
  if (old !== undefined) return old && [...old]
  let out: string[] | null = null
  if (k.branch === 'sea') {
    if (P[to].coast) {
      const r = spread(n, [[from, 0]], (i, go) => { for (const j of P[i].sea) go(j, far(x, i, j)) }, to)
      if (r.d[to] < Infinity) { out = []; for (let i = to; i !== from; i = r.prev[i]) out.unshift('~' + P[i].key) }
    }
  } else if (mayEnter(t, x, u.owner, to)) {
    // Nodes 0…n−1 are on land. Nodes n…2n−1 lie off the coast of a province.
    const open = (j: number) => j === to || mayEnter(t, x, u.owner, j)
    const r = spread(2 * n, [[u.sea ? n + from : from, 0]], (v, go) => {
      if (v < n) {
        for (const j of P[v].land) if (open(j)) go(j, march(t, e, x, v, j) * (mayPass(t, x, u.owner, j) ? 1 : 3))
        if (P[v].port > 0 && mayPass(t, x, u.owner, v)) for (const j of P[v].sea) go(n + j, 1.5 * boarding + sailing * far(x, v, j))
      } else {
        const i = v - n
        for (const j of P[i].sea) go(n + j, sailing * far(x, i, j))
        if (open(i)) go(i, mayPass(t, x, u.owner, i) ? (P[i].port > 0 ? 1 : 4) : 16)
      }
    }, to)
    if (r.d[to] < Infinity) {
      out = []
      for (let v = to; r.prev[v] >= 0; v = r.prev[v]) out.unshift(v >= n ? '~' + P[v - n].key : P[v].key)
    }
  }
  c.map.set(id, out)
  return out && [...out]
}
const far2 = (x: Index, i: number, j: number) => Math.hypot(x.g.list[i].x - x.g.list[j].x, x.g.list[i].y - x.g.list[j].y) / (x.g.step || 1)
export const gap = far2

export type OrderError = '' | 'unit' | 'route' | 'access' | 'same' | 'range'
/** Order a move. With `queue` the route continues from the last waypoint. */
export function order(t: Theatre, e: Env, id: Id, to: string, queue = false): OrderError {
  const x = index(t, e), u = t.units.find((v) => v.id === id), j = x.g.at.get(to)
  if (!u || j == null) return 'unit'
  const k = e.c.unit(u.type)
  if (queue && u.path.length) {
    const last = u.path[u.path.length - 1], ghost = { ...u, at: last.replace(/^[~^]/, ''), sea: last[0] === '~' && k.branch === 'land' }
    const more = route(t, e, x, ghost, j)
    if (!more?.length) return more ? 'same' : 'route'
    u.path.push(...more)
    return ''
  }
  const path = route(t, e, x, u, j)
  if (!path) return k.branch === 'air' ? 'range' : k.branch === 'land' && !mayEnter(t, x, u.owner, j) ? 'access' : 'route'
  if (!path.length) { stop(u); return 'same' }
  // Turning onto the same first step keeps the distance already covered.
  if (u.path[0] !== path[0]) u.progress = 0
  u.path = path
  u.orders = 'move'
  return ''
}
export function stop(u: Unit) {
  u.path = []; u.progress = 0
  u.orders = u.sea ? 'patrol' : 'hold'
}
export const arrival = (t: Theatre, e: Env, x: Index, u: Unit) => {
  let days = -u.progress
  const ghost = { ...u }
  for (const s of u.path) {
    days += stepDays(t, e, x, ghost, s)
    ghost.at = s.replace(/^[~^]/, ''); ghost.sea = s[0] === '~'
  }
  return Math.max(1, Math.ceil(days))
}
export const defenders = (e: Env, x: Index, j: number, of: Id) =>
  (x.units.get(j) ?? []).filter((u) => !u.sea && e.c.unit(u.type).branch === 'land' && fighting(x, of, u.owner))
/** Whoever liberates an ally's province returns it. */
export function heir(x: Index, by: Id, j: number): Id { const o = x.own[j]; return o && allied(x, by, o) ? o : by }

export function march1(t: Theatre, e: Env, x: Index, out: WarEvent[]) {
  for (const u of [...t.units]) {
    if (!u.path.length || u.orders === 'attack') continue
    u.dug = 0
    if (++u.progress < stepDays(t, e, x, u) - 1e-9) continue
    const step = u.path[0], sign = step[0], j = x.g.at.get(sign === '~' || sign === '^' ? step.slice(1) : step), b = e.c.unit(u.type).branch
    if (j == null) { stop(u); continue }
    const done = () => { u.path.shift(); u.progress = 0; if (!u.path.length) u.orders = u.sea ? 'patrol' : 'hold' }
    if (sign === '^') { if (mayPass(t, x, u.owner, j)) { place(x, u, j); done() } else stop(u); continue }
    if (sign === '~') {
      const last = u.path.length === 1
      place(x, u, j)
      // A ship that reaches a friendly port enters it unless told to patrol.
      u.sea = b === 'land' || !(last && x.g.list[j].port > 0 && mayPass(t, x, u.owner, j))
      done()
      continue
    }
    if (!mayEnter(t, x, u.owner, j)) { stop(u); continue }
    if (!mayPass(t, x, u.owner, j)) {
      if (defenders(e, x, j, u.owner).length) { u.orders = 'attack'; continue }
      const from = x.ctl[j], war = warOf(x, u.owner, from)
      // Ground crews cannot hold a field on their own.
      for (const v of [...(x.units.get(j) ?? [])]) if (v !== u && !v.sea && fighting(x, u.owner, v.owner)) escape(t, e, x, v)
      const landed = u.sea
      u.sea = false
      place(x, u, j)
      seize(t, x, j, heir(x, u.owner, j))
      tell(t, out, landed ? 'landing' : x.own[j] && allied(x, u.owner, x.own[j]) ? 'freed' : 'taken', u.owner, from, { at: step, ref: war?.id, n: x.g.list[j].people })
      done()
      continue
    }
    u.sea = false
    place(x, u, j)
    done()
  }
}
/** Ships and wings leave a lost base for the nearest friendly one. */
function escape(t: Theatre, e: Env, x: Index, u: Unit) {
  const b = e.c.unit(u.type).branch, i = x.g.at.get(u.at)!
  let best = -1, d = Infinity
  for (const j of held(x, u.owner)) if (j !== i && (b !== 'sea' || x.g.list[j].port > 0) && far2(x, i, j) < d) { d = far2(x, i, j); best = j }
  u.gear *= 0.75; u.org *= 0.5
  if (best >= 0) place(x, u, best)
  else if (b === 'sea') u.sea = true
  else u.men = 0
  stop(u)
}
/** Fit the state to a map that was replaced or cut: nothing may stand on a
 *  province that no longer exists. */
export function rehome(t: Theatre, e: Env) {
  const lost = (k: string) => !e.g.at.has(k.replace(/^[~^]/, ''))
  if (!t.units.some((u) => lost(u.at) || u.path.some(lost)) && !t.battles.some((b) => lost(b.at)) && ![t.control, t.damage, t.unrest, t.claims].some((r) => Object.keys(r).some(lost)) && !t.depots.some(lost)) return false
  for (const r of [t.control, t.damage, t.unrest, t.claims]) for (const k of Object.keys(r)) if (lost(k)) delete (r as Record<string, unknown>)[k]
  t.depots = t.depots.filter((k) => !lost(k)); t.battles = t.battles.filter((b) => !lost(b.at))
  forget(t)
  const x = index(t, e)
  for (const u of [...t.units]) {
    if (u.path.some(lost)) stop(u)
    if (!lost(u.at)) continue
    stop(u); u.sea = false
    const sea = e.c.unit(u.type).branch === 'sea', base = held(x, u.owner).filter((i) => !sea || x.g.list[i].port > 0), cap = capital(x, u.owner)
    const to = base.includes(cap) ? cap : base[0]
    if (to != null) place(x, u, to)
    // A fleet in a landlocked country or an army without land goes home for good.
    else { const f = t.forces[u.owner]; if (f) f.reserve += u.men; remove(t, x, u) }
  }
  return true
}
/** Follow provinces that were merged (old key to new key) or split (new key to its parent). */
export function remap(t: Theatre, merged: Record<string, string>, split: Record<string, string> = {}) {
  const to = (k: string) => merged[k] ?? k, step = (s: string) => (/^[~^]/.test(s) ? s[0] + to(s.slice(1)) : to(s))
  for (const r of [t.control, t.damage, t.unrest, t.claims] as Record<string, unknown>[]) {
    for (const [k, from] of Object.entries(split)) if (r[from] !== undefined) r[k] = structuredClone(r[from])
    for (const k of Object.keys(r)) if (merged[k]) {
      // Damage and unrest of the worse part remain. Nothing is healed by redrawing a border.
      const v = r[k], old = r[merged[k]]
      r[merged[k]] = typeof v === 'number' && typeof old === 'number' ? Math.max(v, old) : Array.isArray(v) && Array.isArray(old) ? [...new Set([...old, ...v])] : old ?? v
      delete r[k]
    }
  }
  t.depots = [...new Set(t.depots.map(to))]
  for (const u of t.units) { u.at = to(u.at); u.path = u.path.map(step).filter((s, i, l) => s.replace(/^[~^]/, '') !== (l[i - 1] ?? u.at).replace(/^[~^]/, '')) }
  for (const b of t.battles) { b.at = to(b.at); b.from = [...new Set(b.from.map(to))].filter((k) => k !== b.at) }
  for (const f of t.fronts) f.cells = f.cells.map((c) => [...new Set(c.map(to))]) as typeof f.cells
  forget(t)
}
/** Bring formations that stand where they may no longer stay back home. */
export function repatriate(t: Theatre, e: Env, x: Index) {
  for (const u of t.units) {
    const i = x.g.at.get(u.at)
    if (i == null) continue
    const base = held(x, u.owner), b = e.c.unit(u.type).branch
    if (!u.sea && mayEnter(t, x, u.owner, i)) { if (u.path.length) stop(u); continue }
    if (u.sea && b === 'sea') { if (u.path.length) stop(u); continue }
    let best = -1, d = Infinity
    for (const j of base) if (far2(x, i, j) < d && (b !== 'sea' || x.g.list[j].port > 0)) { d = far2(x, i, j); best = j }
    if (best < 0) continue
    u.sea = false
    place(x, u, best); stop(u)
  }
}
export { strength }
