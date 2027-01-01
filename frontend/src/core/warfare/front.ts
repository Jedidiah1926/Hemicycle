import { clamp } from '../simulation-math'
import type { Env, Index } from './state'
import { allied, branchPower, capital, draw, fighting, held, index, mayPass, place, raise, seaShare, standing, strength, trait } from './state'
import { active, levels } from './supply'
import { defenders, gap, order, route, stop } from './move'
import { odds } from './combat'
import type { Front, Id, Theatre, Unit, War } from './types'

/** Group hostile borders into connected fronts. Plans follow the front that
 *  keeps the most provinces. */
export function refront(t: Theatre, x: Index) {
  const n = x.g.list.length, pairs = new Map<string, [number, number][]>()
  for (const k of x.line) {
    let i = Math.floor(k / n), j = k % n
    if (x.ctl[i] > x.ctl[j]) [i, j] = [j, i]
    const id = x.ctl[i] + '>' + x.ctl[j], l = pairs.get(id)
    if (l) l.push([i, j]); else pairs.set(id, [[i, j]])
  }
  const old = t.fronts, next: Front[] = []
  for (const [id, edges] of [...pairs].sort((p, q) => (p[0] < q[0] ? -1 : 1))) {
    const [a, b] = id.split('>'), left = new Set(edges.flat()), mine = new Set(edges.map((v) => v[0]))
    for (const s of [...left].sort((p, q) => p - q)) {
      if (!left.delete(s)) continue
      const part = [s]
      for (let k = 0; k < part.length; k++) for (const j of x.g.list[part[k]].land) if (left.delete(j)) part.push(j)
      const keys = (f: (i: number) => boolean) => part.filter(f).map((i) => x.g.list[i].key)
      const f: Front = { id: '', a, b, cells: [keys((i) => mine.has(i)), keys((i) => !mine.has(i))], plan: {} }
      if (f.cells[0].length && f.cells[1].length) next.push(f)
    }
  }
  const used = new Set<string>()
  for (const f of next) {
    const all = new Set([...f.cells[0], ...f.cells[1]])
    let best: Front | undefined, top = 0
    for (const o of old) if (o.a === f.a && o.b === f.b && !used.has(o.id)) {
      const v = [...o.cells[0], ...o.cells[1]].filter((k) => all.has(k)).length + 0.1
      if (v > top) { top = v; best = o }
    }
    if (best) { f.id = best.id; f.plan = best.plan } else {
      let k = 1
      while (used.has(`${f.a}>${f.b}#${k}`) || old.some((o) => o.id === `${f.a}>${f.b}#${k}`)) k++
      f.id = `${f.a}>${f.b}#${k}`
    }
    used.add(f.id)
  }
  t.fronts = next
  x.stale = false
}
/** Fighting power of one side near a front. */
export function frontPower(t: Theatre, e: Env, x: Index, f: Front, id: Id) {
  const cells = new Set(f.cells[f.a === id ? 0 : 1])
  let n = 0, units = 0
  for (const u of t.units) if (cells.has(u.at) && !u.sea && allied(x, id, u.owner) && e.c.unit(u.type).branch === 'land') { n += strength(t, e, u, 'attack') + strength(t, e, u, 'defense'); units++ }
  return { power: n, units }
}
export const landPower = (t: Theatre, e: Env, id: Id) => t.units.reduce((n, u) =>
  (u.owner === id && e.c.unit(u.type).branch === 'land' ? n + strength(t, e, u, 'attack') + strength(t, e, u, 'defense') : n), 0)

const boldness = { defend: 1.05, balance: 0.42, attack: 0.05 }
/** Weekly orders for the formations that the country's staff commands. */
export function command(t: Theatre, e: Env, x: Index, id: Id) {
  const f = t.forces[id], P = x.g.list
  const own = t.units.filter((u) => u.owner === id && (u.auto || (id === t.home && e.direct === false))), land = own.filter((u) => e.c.unit(u.type).branch === 'land')
  if (!own.length) return
  const war = [...(x.foes.get(id) ?? [])].some(([, w]) => w.status === 'active')
  const cap = capital(x, id), at = (u: Unit) => x.g.at.get(u.at) ?? -1
  sail(t, e, x, id, own, war)
  if (!war) {
    // Peacetime deployment: back to the border posts, without marching all day.
    for (const u of land) if (!u.path.length && u.orders === 'attack') stop(u)
    return
  }
  // ----- break off hopeless attacks -----
  for (const b of t.battles) {
    const mine = land.filter((u) => u.orders === 'attack' && u.path[0] === b.at)
    if (b.ratio < -0.55 && mine.length) mine.forEach(stop)
  }
  const fronts = t.fronts.filter((v) => allied(x, id, v.a) || allied(x, id, v.b))
  const side = (v: Front) => (allied(x, id, v.a) ? 0 : 1)
  // ----- share formations between fronts -----
  const weight = fronts.map((v) => {
    const k = side(v), lead = k ? v.b : v.a, foe = k ? v.a : v.b
    if (v.plan[id]?.mode === 'withdraw') return 0
    const danger = frontPower(t, e, x, v, foe).power / Math.max(1, landPower(t, e, foe))
    return (v.plan[id]?.weight ?? 1) * (1 + 3 * danger + v.cells[k].length / 6) * (lead === id ? 1 : 0.45)
  })
  const all = weight.reduce((n, v) => n + v, 0)
  const free = land.filter((u) => u.orders !== 'attack' && !(u.orders === 'retreat'))
  const load = new Map<number, number>()
  for (const u of t.units) if (!u.sea && e.c.unit(u.type).branch === 'land' && allied(x, id, u.owner)) {
    const end = u.path.length && u.path[u.path.length - 1][0] !== '~' ? x.g.at.get(u.path[u.path.length - 1]) ?? at(u) : at(u)
    load.set(end, (load.get(end) ?? 0) + 1)
  }
  // One formation guards the capital while the enemy is on the same landmass.
  const guard = fronts.length && free.length > 4 ? [...free].sort((p, q) => p.org - q.org)[0] : undefined
  const quota = new Map(fronts.map((v, i) => [v.id, all ? Math.round((free.length - Number(!!guard)) * weight[i] / all) : 0]))
  const count = new Map<string, number>()
  for (const u of free) if (u.front && quota.has(u.front)) count.set(u.front, (count.get(u.front) ?? 0) + 1); else u.front = ''
  for (const u of free) {
    if (u === guard) { u.front = ''; if (at(u) !== cap && !u.path.length && cap >= 0 && x.ctl[cap] === id) order(t, e, u.id, P[cap].key); continue }
    if (u.front && (count.get(u.front) ?? 0) > quota.get(u.front)! + 1) { count.set(u.front, count.get(u.front)! - 1); u.front = '' }
    if (!u.front) {
      let best: Front | undefined, top = -Infinity
      for (const v of fronts) {
        const c = x.g.at.get(v.cells[side(v)][0])!
        const lack = (quota.get(v.id)! - (count.get(v.id) ?? 0))
        const s = lack * 2 - gap(x, at(u), c) * 0.3
        if (lack > -1 && s > top) { top = s; best = v }
      }
      if (best) { u.front = best.id; count.set(best.id, (count.get(best.id) ?? 0) + 1) }
    }
  }
  // ----- hold the line and attack where the odds are good -----
  const busy = new Set<Unit>()
  fronts.forEach((v) => {
    const k = side(v), cells = v.cells[k].map((c) => x.g.at.get(c)!), other = new Set(v.cells[1 - k].map((c) => x.g.at.get(c)!))
    const plan = v.plan[id]?.mode ?? '', team = free.filter((u) => u.front === v.id)
    if (plan === 'withdraw') {
      for (const u of team) if (cells.includes(at(u))) {
        const back = P[at(u)].land.find((j) => x.ctl[j] === id && !cells.includes(j))
        if (back != null && !u.path.length) order(t, e, u.id, P[back].key)
      }
      return
    }
    const bold = plan === 'attack' ? 0.05 : plan === 'hold' ? 9 : boldness[f.posture] + Math.max(0, f.exhaustion - 50) / 120 + (trait(e.w.countries[id], 'democracy') - 50) / 400
    const ready = team.filter((u) => !u.path.length && u.org > 45 && u.supply > 0.4 && u.men > u.full * 0.4 && cells.includes(at(u)))
    let focus = -1
    if (bold < 5) {
      const goals = [...other].map((j) => {
        const from = ready.filter((u) => !busy.has(u) && P[j].land.includes(at(u)))
        const D = defenders(e, x, j, id)
        const r = !from.length ? -9 : D.length ? odds(t, e, x, j, from, D).ratio : 3
        // Claimed land and cities draw the staff more than empty ground.
        const prize = (x.own[j] && allied(x, id, x.own[j]) ? 0.5 : 0) + P[j].city * 0.15 + (t.claims[P[j].key]?.includes(id) ? 0.4 : 0)
        return { j, from, D, r, v: r + prize }
      })
      // Attacks that are not yet possible are prepared at the weakest point.
      if (f.posture === 'attack' || plan === 'attack') focus = goals.reduce((m, g) => {
        const s = g.v > -8 ? g.v : -3 - g.D.length
        return s > m[1] ? [g.j, s] : m
      }, [-1, -Infinity])[0]
      const open = goals.filter((g) => g.r > bold).sort((p, q) => q.v - p.v || p.j - q.j)
      let left = Math.max(1, Math.ceil(open.length * (f.posture === 'attack' || plan === 'attack' ? 0.7 : 0.4)))
      for (const g of open) {
        if (!left) break
        const from = g.from.filter((u) => !busy.has(u)).sort((p, q) => strength(t, e, q, 'attack') - strength(t, e, p, 'attack'))
        const send: Unit[] = []
        for (const u of from) {
          // An exposed province keeps its last formation.
          const stay = (load.get(at(u)) ?? 1) - send.filter((s) => at(s) === at(u)).length
          if (stay <= 1 && g.D.length && !(g.r > bold + 0.5)) continue
          send.push(u)
          if (!g.D.length || (odds(t, e, x, g.j, send, g.D).ratio > bold + 0.45 && send.length > 1)) break
        }
        if (!send.length || (g.D.length && odds(t, e, x, g.j, send, g.D).ratio < bold)) continue
        for (const u of send) if (!order(t, e, u.id, P[g.j].key)) busy.add(u)
        left--
      }
    }
    for (const u of team) {
      if (busy.has(u) || u.path.length) continue
      const i = at(u), here = cells.includes(i)
      if (here && ((load.get(i) ?? 1) <= 1 + Math.floor(team.length / Math.max(1, cells.length)) ? focus < 0 || (load.get(i) ?? 1) < 2 : false)) continue
      let best = -1, top = Infinity
      for (const c of cells) {
        if (!mayPass(t, x, id, c)) continue
        const danger = P[c].land.reduce((n, j) => n + (other.has(j) ? 0.15 + defenders(e, x, j, id).length * 0.35 : 0), 0) + P[c].city * 0.2 + (focus >= 0 && P[c].land.includes(focus) ? 3.4 : 0)
        const s = (load.get(c) ?? 0) * 1.6 - danger + gap(x, i, c) * 0.25
        if (s < top) { top = s; best = c }
      }
      if (best < 0 || best === i || (here && top > (load.get(i) ?? 1) * 1.6 - 2.2)) continue
      if (!order(t, e, u.id, P[best].key)) { load.set(i, (load.get(i) ?? 1) - 1); load.set(best, (load.get(best) ?? 0) + 1) }
    }
  })
  if (!fronts.length || (f.posture === 'attack' && free.length > 6)) invade(t, e, x, id, free.filter((u) => !busy.has(u) && !u.path.length))
}
/** Ships leave port in war. Wings move to a base that covers the front. */
function sail(t: Theatre, e: Env, x: Index, id: Id, own: Unit[], war: boolean) {
  const P = x.g.list
  for (const u of own) {
    const k = e.c.unit(u.type), i = x.g.at.get(u.at)!
    if (k.branch === 'land' || u.path.length) continue
    if (k.branch === 'sea') {
      const fit = u.gear > 0.45 && u.org > 35
      if (war && fit && !u.sea && P[i].sea.length) { u.sea = true; u.orders = 'patrol' }
      else if (u.sea && (!war || !fit)) {
        let best = -1, d = Infinity
        for (const j of held(x, id)) if (P[j].port > 0 && gap(x, i, j) < d) { d = gap(x, i, j); best = j }
        if (best === i) { u.sea = false; stop(u) } else if (best >= 0) order(t, e, u.id, P[best].key)
      }
      continue
    }
    if (!war || !t.fronts.length) continue
    const range = k.range ?? 4, near = (j: number) => t.fronts.reduce((n, v) => (allied(x, id, v.a) || allied(x, id, v.b) ? Math.min(n, gap(x, j, x.g.at.get(v.cells[0][0])!)) : n), Infinity)
    const now = near(i)
    if (now <= range * 0.8 || now === Infinity) continue
    let best = -1, top = now
    for (const j of held(x, id)) { const d = near(j); if (d < top && d > 1.2 && P[j].infra >= 30 && route(t, e, x, u, j)?.length) { top = d; best = j } }
    if (best >= 0) order(t, e, u.id, P[best].key)
  }
}
/** Without a shared border the war is carried overseas, if the sea allows it. */
function invade(t: Theatre, e: Env, x: Index, id: Id, free: Unit[]) {
  const f = t.forces[id], P = x.g.list
  if (f.posture === 'defend' || seaShare(t, e, x, id) < 0.58 || free.length < 3 || t.units.some((u) => u.owner === id && u.sea && e.c.unit(u.type).branch === 'land')) return
  const wars = t.wars.filter((w) => w.status === 'active' && (w.a.includes(id) || w.b.includes(id)))
  if (!wars.some((w) => w.a.includes(id) ? w.goal !== 'punish' || f.posture === 'attack' : w.score > 10 || f.posture === 'attack')) return
  const ready = free.filter((u) => u.org > 60 && u.supply > 0.5 && u.men > u.full * 0.7)
  const team = ready.slice(0, Math.max(2, Math.ceil(ready.length * 0.45)))
  if (team.length < 2) return
  const from = x.g.at.get(team[0].at)!
  let best = -1, top = -Infinity
  P.forEach((p, j) => {
    if (!p.coast || !x.ctl[j] || !fighting(x, id, x.ctl[j])) return
    const v = p.port * 0.5 + p.city * 0.3 - defenders(e, x, j, id).length * 2 - gap(x, from, j) * 0.12 + (x.own[j] === id ? 1 : 0)
    if (v > top) { top = v; best = j }
  })
  if (best >= 0) for (const u of team) order(t, e, u.id, P[best].key)
}
/** Monthly choices on mobilisation, industry and new formations. */
export function govern(t: Theatre, e: Env, x: Index, id: Id) {
  const f = t.forces[id], c = e.w.countries[id], foes = [...(x.foes.get(id) ?? [])]
  const war = foes.some(([, w]) => w.status === 'active')
  if (!war) {
    if (!foes.length) { f.target = 0; f.economy = 'civil'; f.ration = 0; f.posture = 'balance' }
    return
  }
  const us = landPower(t, e, id) + [...(x.friends.get(id) ?? [])].reduce((n, k) => n + landPower(t, e, k), 0)
  const them = foes.reduce((n, [k]) => n + landPower(t, e, k), 0)
  const ratio = Math.log((us + 1) / (them + 1)), home = held(x, id).filter((i) => x.own[i] === id).length / Math.max(1, x.own.filter((o) => o === id).length)
  const need = (ratio < 0.5 ? 1 : 0) + (ratio < -0.2 ? 1 : 0) + (home < 0.85 ? 1 : 0) + (foes[0]?.[1] && t.day - foes[0][1].start > 200 ? 1 : 0)
  // Weary societies resist further call-ups, whatever the staff asks for.
  const cap = f.support < 25 || f.exhaustion > 75 ? 1 : f.support < 40 ? 2 : 3
  f.target = Math.max(f.level - 1, Math.min(cap, id === t.home ? e.cap ?? 3 : 3, Math.max(1, need)))
  f.economy = f.target >= 3 && f.exhaustion < 70 ? 'total' : f.target >= 1 ? 'partial' : 'civil'
  f.ration = f.food < 0.6 ? 3 : f.food < 0.8 ? 2 : f.economy === 'total' ? 1 : 0
  f.convoy = clamp(60 + 25 * (1 - home) - f.exhaustion * 0.15, 30, 95)
  f.posture = home < 0.8 || ratio < -0.35 || f.exhaustion > 65 ? 'defend'
    : f.support > 20 && (ratio > 0.45 || (ratio > -0.25 && f.exhaustion < 40 && foes.some(([, w]) => w.a[0] === id && w.goal !== 'defense'))) ? 'attack' : 'balance'
  expand(t, e, x, id)
  void c
}
/** Form a new unit when trained men wait without a place. */
export function expand(t: Theatre, e: Env, x: Index, id: Id) {
  const f = t.forces[id], own = t.units.filter((u) => u.owner === id)
  const lack = own.reduce((n, u) => n + Math.max(0, u.full - u.men), 0), cap = capital(x, id)
  if (own.length >= 40 || cap < 0) return
  const types = e.c.allowed(id).filter((u) => u.branch === 'land').sort((a, b) => a.gear - b.gear)
  const at = x.ctl[cap] === id ? cap : [...held(x, id)].sort((a, b) => x.g.list[b].city - x.g.list[a].city || a - b)[0]
  for (let k = 0; k < 3 && at != null; k++) {
    const kind = f.arms > 0.75 && draw(t) < 0.35 ? types[Math.floor(draw(t) * types.length)] : types[0]
    const men = kind.men * size(t, e, id)
    if (f.pool - lack <= men * (0.8 + k) || f.arms < 0.35) break
    raise(t, x, e, id, kind.id, at, { men })
  }
}
/** Men per formation of reference size in this army. */
export function size(t: Theatre, e: Env, id: Id) {
  const l = t.units.filter((u) => u.owner === id && e.c.unit(u.type).branch === 'land')
  return l.length ? l.reduce((n, u) => n + u.full, 0) / l.reduce((n, u) => n + e.c.unit(u.type).men, 0) : Math.max(50, standing(e.w.countries[id], t.people) / 5)
}
/** Monthly manpower flow between civilian life, reserve and pool. */
export function muster(t: Theatre, e: Env, x: Index, id: Id) {
  const f = t.forces[id], c = e.w.countries[id], war = [...(x.foes.get(id) ?? [])].length > 0
  if (f.level < f.target) f.level++
  else if (f.level > f.target) f.level--
  const goal = standing(c, t.people) * levels[f.level], gapTo = goal - active(t, f)
  // Call-up speed follows administration and consent, not the decree alone.
  const pace = (0.18 + 0.2 * trait(c, 'infra') / 100) * (0.55 + 0.45 * clamp(f.support) / 50 * 0.9) * (1 - 0.5 * f.graft)
  // Nobody can be called up in a country that is wholly occupied.
  if (gapTo > 0 && (!war || held(x, id).length)) { const n = Math.min(f.reserve, gapTo * clamp(pace, 0.05, 0.6)); f.reserve -= n; f.pool += n }
  else if (gapTo < 0) {
    const spare = Math.min(f.pool, -gapTo)
    f.pool -= spare; f.reserve += spare
    if (f.level === 0 && !war) for (const u of t.units) if (u.owner === id && u.full > 0) {
      const cut = Math.min(u.men * 0.12, Math.max(0, active(t, f) - goal) * u.men / Math.max(1, active(t, f)))
      u.men -= cut; f.reserve += cut
    }
  }
  const back = f.wounded * 0.12
  f.wounded -= back; f.pool += back * 0.7; f.reserve += back * 0.1
  // A new age class reaches military age every year.
  const ceiling = standing(c, t.people) * 1.6 * (1 + trait(c, 'military') / 60)
  f.reserve += Math.max(0, ceiling - f.reserve) * 0.006
  if (f.level === 0) f.pool = Math.max(0, f.pool)
}
export { branchPower, index, place, type War }
