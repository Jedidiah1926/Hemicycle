import { clamp } from '../simulation-math'
import type { Good, World } from '../international/types'
import type { Env, Index } from './state'
import { allied, capital, citizens, customary, fighting, held, mayPass, seaShare, standing, tell, trait } from './state'
import { spread } from './move'
import type { Force, Id, Theatre, WarEvent } from './types'

// Scenario values. The stock they draw on is the stock of the national markets.
export const levels = [1, 1.6, 2.6, 4]
export const arming = { civil: 1, partial: 1.7, total: 2.6 }, civilian = { civil: 1, partial: 0.87, total: 0.68 }
const decay = 3.2

/** Places that forward supplies: the capital, regional centres, ports, depots. */
export function hubs(t: Theatre, e: Env, x: Index, id: Id): [number, number][] {
  const P = x.g.list, mine = held(x, id).filter((i) => x.own[i] === id), cap = capital(x, id)
  const root = cap >= 0 && x.ctl[cap] === id ? cap : mine.reduce((b, i) => (b < 0 || P[i].city * 50 + P[i].infra > P[b].city * 50 + P[b].infra ? i : b), -1)
  if (root < 0) return []
  const list = [root], want = Math.min(14, 1 + Math.floor(mine.length / 8))
  const d = new Map(mine.map((i) => [i, Math.hypot(P[i].x - P[root].x, P[i].y - P[root].y)]))
  while (list.length < want) {
    let best = -1, top = 0
    for (const i of mine) { const v = d.get(i)! * (1 + P[i].city * 0.25 + P[i].infra / 200); if (v > top) { top = v; best = i } }
    if (best < 0) break
    list.push(best)
    for (const i of mine) d.set(i, Math.min(d.get(i)!, Math.hypot(P[i].x - P[best].x, P[i].y - P[best].y)))
  }
  // Overseas parts live on shipping. A cut-off pocket lives on what it holds.
  const on = new Set([root]), stack = [root]
  while (stack.length) for (const j of P[stack.pop()!].land) if (!on.has(j) && x.ctl[j] && mayPass(t, x, id, j)) { on.add(j); stack.push(j) }
  const ports = mine.some((i) => on.has(i) && P[i].port > 0), sea = seaShare(t, e, x, id)
  const out: [number, number][] = list.map((i) => [i, i === root ? 1 : on.has(i) ? 0.95 : 0.3])
  for (const k of id === t.home ? t.depots : []) { const i = x.g.at.get(k); if (i != null && allied(x, id, x.ctl[i])) out.push([i, on.has(i) ? 0.95 : 0.3]) }
  if (ports) for (const i of held(x, id)) if (P[i].port > 0 && !on.has(i)) out.push([i, 0.35 + 0.5 * sea * Math.min(1, P[i].port / 2)])
  return out
}
/** Share of demand that roads and railways can bring to every province. */
export function reach(t: Theatre, e: Env, x: Index, id: Id): Float64Array {
  const old = x.supply.get(id)
  if (old) return old
  const P = x.g.list
  const r = spread(P.length, hubs(t, e, x, id).map(([i, s]) => [i, -Math.log(s)]), (i, go) => {
    for (const j of P[i].land) if (mayPass(t, x, id, j)) {
      const p = P[j], far = Math.min(3, Math.hypot(p.x - P[i].x, p.y - P[i].y) / (x.g.step || 1))
      const rough = Math.sqrt(e.c.terrain(p.terrain).move) * (1.5 - p.infra / 110) * (1 + (t.damage[p.key] ?? 0) + (t.unrest[p.key] ?? 0) / 90)
      go(j, far * rough / decay / 1.6)
    }
  })
  const out = r.d.map((v) => Math.exp(-v))
  x.supply.set(id, out)
  return out
}
/** How many formations of average appetite a province can keep supplied. */
export function room(t: Theatre, e: Env, x: Index, i: number) {
  const p = x.g.list[i]
  return (2.5 + p.infra / 14 + p.port * 0.8) * e.c.terrain(p.terrain).supply * (1 - 0.7 * (t.damage[p.key] ?? 0))
}
export const appetite = (e: Env, u: { type: string; men: number; full: number; owner: Id }) =>
  e.c.unit(u.type).supply * (0.35 + 0.65 * u.men / Math.max(1, u.full)) / e.c.mods(u.owner).supply

// ----- national stock -----
const find = (w: World, want: string, test: (g: Good) => boolean) => w.goods.find((g) => g.id === want)?.id ?? w.goods.find(test)?.id ?? ''
export const foodGood = (w: World) => find(w, 'food', (g) => g.source === 'agri' && g.storable)
export const armsGood = (w: World, want = 'arms') => find(w, want, (g) => g.id === 'arms') || find(w, want, (g) => g.source === 'manuf' && g.storable)
/** Withdraw a good from the country's market. Returns the share delivered. */
export function take(w: World, f: Force, good: Id, q: number): number {
  const c = w.market.cells[f.id]?.[good]
  if (!good || !c || !(q > 0)) return 1
  const got = Math.min(q, c.stock * (0.12 + 0.35 * f.convoy / 100))
  c.stock -= got
  // Army orders reach the same production plan as civilian orders.
  f.orders[good] = (f.orders[good] ?? 0) + q
  return got / q
}
export const active = (t: Theatre, f: Force) => t.units.reduce((n, u) => (u.owner === f.id ? n + u.men : n), f.pool)

export function supplyWeek(t: Theatre, e: Env, x: Index, out: WarEvent[]) {
  const { w } = e, food = foodGood(w)
  x.supply.clear()
  const load = new Map<string, number>()
  for (const u of t.units) if (!u.sea) load.set(u.at, (load.get(u.at) ?? 0) + appetite(e, u))
  for (const f of Object.values(t.forces)) {
    const c = w.countries[f.id]
    if (!c) continue
    const own = t.units.filter((u) => u.owner === f.id), men = active(t, f), gdp = c.profile.gdp
    const war = !!x.foes.get(f.id)?.size
    // Orders are a running monthly rate, so each week keeps three quarters.
    for (const g of Object.keys(f.orders)) if ((f.orders[g] *= 0.767) < 1e-9) delete f.orders[g]
    // ----- operating needs -----
    const ate = take(w, f, food, men / citizens(c, t.people) * gdp / 12 * 0.085 * 1.2 * 7 / 30)
    const fuel: Record<Id, number> = {}, shells: Record<Id, number> = {}
    for (const u of own) {
      const k = e.c.unit(u.type), busy = u.orders === 'attack' || t.battles.some((b) => b.at === u.at) ? 1 : u.path.length || u.orders === 'patrol' ? 0.7 : war ? 0.25 : 0.08
      for (const [g, v] of Object.entries(k.fuel)) fuel[g] = (fuel[g] ?? 0) + u.men * v * f.kit * 0.05 * busy * 7 / 30
      if (busy === 1) { const g = armsGood(w, k.arms); shells[g] = (shells[g] ?? 0) + u.men * Math.sqrt(k.gear) * f.kit * 0.05 * 7 / 30 }
    }
    const fill = (rows: Record<Id, number>) => {
      let need = 0, got = 0
      for (const [g, q] of Object.entries(rows)) { const s = take(w, f, g, q); need += q; got += q * s; f.due += 100 * q * s / gdp }
      return need > 0 ? got / need : 1
    }
    const burnt = fill(fuel), shot = fill(shells)
    f.food += (ate - f.food) * 0.5
    f.fuel += (burnt - f.fuel) * 0.5
    f.arms += (shot - f.arms) * 0.5
    const stock = 0.45 + 0.55 * Math.min(1, 0.5 * f.food + 0.2 * f.fuel + 0.3 * f.arms)
    // ----- delivery -----
    const maps = [[reach(t, e, x, f.id), 1] as const, ...[...(x.friends.get(f.id) ?? [])].map((k) => [reach(t, e, x, k), 0.85] as const)]
    const sea = seaShare(t, e, x, f.id)
    for (const u of own) {
      const i = x.g.at.get(u.at), k = e.c.unit(u.type)
      if (i == null) continue
      const path = u.sea ? 0.45 + 0.5 * sea : maps.reduce((m, [r, s]) => Math.max(m, r[i] * s), 0)
      const space = u.sea ? 1 : Math.min(1, room(t, e, x, i) / Math.max(0.1, load.get(u.at) ?? 1))
      const dry = Object.keys(k.fuel).length ? 0.7 + 0.3 * f.fuel : 1
      const goal = clamp(path * 1.15, 0, 1) * (0.3 + 0.7 * space) * stock * dry
      const before = u.supply
      u.supply += (goal - u.supply) * (goal < u.supply ? 0.45 : 0.6)
      if (u.supply < 0.3 && before >= 0.3 && f.id === t.home) tell(t, out, 'starving', f.id, '', { at: u.at, ref: u.id })
      // Hunger and sickness thin out a pocket even when nobody attacks it.
      if (u.supply < 0.25) { const lost = u.men * (0.25 - u.supply) * 0.12; u.men -= lost; f.dead += lost * 0.3; f.month += lost * 0.3; f.wounded += lost * 0.7 }
    }
    replace(t, e, x, f)
  }
  strain(t, e, x)
}
/** Men come from the pool and arms from the market stock. */
function replace(t: Theatre, e: Env, x: Index, f: Force) {
  const { w } = e, c = w.countries[f.id], own = t.units.filter((u) => u.owner === f.id)
  const wish = own.reduce((n, u) => n + Math.max(0, u.full - u.men), 0)
  const share = wish > 0 ? Math.min(1, f.pool / wish) : 0
  for (const u of own) {
    const i = x.g.at.get(u.at), k = e.c.unit(u.type)
    if (i == null || u.orders === 'attack' || (!u.sea && !allied(x, f.id, x.ctl[i]) && !mayPass(t, x, f.id, i))) continue
    const add = Math.min(u.full - u.men, u.full * 0.14 * u.supply, (u.full - u.men) * share, f.pool)
    if (add > 0) {
      u.training = (u.training * u.men + 15 * add) / (u.men + add)
      u.gear = u.gear * u.men / (u.men + add)
      u.men += add; f.pool -= add
    }
    const up = Math.min(1 - u.gear, 0.1 * u.supply)
    if (up > 0.001 && k.gear > 0) {
      const q = up * u.men * k.gear * f.kit, s = take(w, f, armsGood(w, k.arms), q)
      u.gear += up * s
      f.due += 100 * q * s / c.profile.gdp
    }
  }
}
/** Burdens of war on production and trade, read by the market each month. */
export function strain(t: Theatre, e: Env, x: Index) {
  const { w } = e, next: NonNullable<World['strain']> = {}
  const P = x.g.list, all = new Map<Id, [number, number, number]>()
  x.own.forEach((id, i) => {
    if (!id) return
    const v = all.get(id) ?? [0, 0, 0]
    v[0] += P[i].people
    if (x.ctl[i] !== id) v[1] += P[i].people
    v[2] += P[i].people * (t.damage[P[i].key] ?? 0)
    all.set(id, v)
  })
  for (const [id, c] of Object.entries(w.countries)) {
    const f = t.forces[id], [people, lost, hurt] = all.get(id) ?? [1, 0, 0]
    const extra = f ? Math.max(0, active(t, f) - standing(c, t.people) * 1.15) / (citizens(c, t.people) * 0.45) : 0
    const load = clamp((1 - 1.1 * extra) * (1 - 0.9 * lost / people) * (1 - 0.45 * hurt / people), 0.15, 1)
    const goods: Record<Id, number> = {}, ration: Record<Id, number> = {}
    if (f && f.economy !== 'civil') for (const g of w.goods) {
      if (g.id === armsGood(w)) goods[g.id] = arming[f.economy]
      else if ((g.source === 'manuf' || g.source === 'tech') && !g.strategic && !g.essential) goods[g.id] = civilian[f.economy]
    }
    if (f?.ration) for (const g of w.goods) if (g.essential || g.id === 'oil') ration[g.id] = 1 - 0.07 * f.ration
    const demand = f ? { ...f.orders } : {}
    const shipping = blockade(t, e, x, id)
    if (load < 0.998 || Object.keys(goods).length || Object.keys(ration).length || Object.keys(demand).length || shipping < 0.99) next[id] = { load, goods, demand, ration, shipping }
  }
  if (Object.keys(next).length) w.strain = next
  else delete w.strain
}
/** Share of overseas trade that survives enemy raiders. */
export function blockade(t: Theatre, e: Env, x: Index, id: Id) {
  const foes = [...(x.foes.get(id) ?? [])].filter(([, w]) => w.status === 'active').map(([k]) => k)
  if (!foes.length) return 1
  let raid = 0, guard = 0
  const side = new Set([id, ...(x.friends.get(id) ?? [])])
  for (const u of t.units) {
    const k = e.c.unit(u.type)
    if (k.branch !== 'sea') continue
    const v = u.men * u.gear * (u.orders === 'patrol' ? 1 : 0.2) * (0.3 + 0.7 * u.org / 100)
    if (side.has(u.owner)) guard += v * k.defense
    else if (fighting(x, id, u.owner)) raid += v * k.attack
  }
  return raid > 0 ? clamp(1 - 0.85 * (raid / (raid + guard + 1e-9)) ** 1.5, 0.1, 1) : 1
}
/** Annual cost of the forces, percent of output. */
export function upkeep(t: Theatre, e: Env, f: Force, war: boolean) {
  const c = e.w.countries[f.id]
  const size = active(t, f) / Math.max(1, standing(c, t.people))
  return customary(c) * Math.pow(Math.max(0.05, size), 0.9) * (war ? 1.35 : 1)
}
