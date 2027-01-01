import { clamp } from '../simulation-math'
import type { Env, Index } from './state'
import { allied, draw, fighting, mayPass, nextId, place, remove, seize, strength, tell, warOf } from './state'
import { defenders, gap, heir, stop } from './move'
import type { Battle, Id, Theatre, Unit, WarEvent } from './types'

// Scenario values: daily losses at equal strength, and how fast order breaks.
const loss = 0.007, wear = 2.1
/** Support from wings within reach of the battle. */
export function air(t: Theatre, e: Env, x: Index, at: number, id: Id) {
  let n = 0
  for (const u of t.units) {
    const k = e.c.unit(u.type)
    if (k.branch !== 'air' || !allied(x, id, u.owner)) continue
    const i = x.g.at.get(u.at)
    if (i != null && gap(x, i, at) <= (k.range ?? 4)) n += strength(t, e, u, 'attack') + 0.5 * strength(t, e, u, 'defense')
  }
  return n
}
/** Formations beyond the width of the ground add little. */
function line(list: [Unit, number][], width: number) {
  let used = 0, sum = 0
  for (const [u, v] of [...list].sort((a, b) => b[1] - a[1])) {
    const fit = clamp((width - used) / Math.max(1, u.men), 0, 1)
    sum += v * (fit + 0.3 * (1 - fit)); used += u.men
  }
  return sum
}
export interface Odds { attack: number; defense: number; ratio: number; parts: { key: string; value: number }[] }
/** Relative power at one place. Also used for the forecast shown to players. */
export function odds(t: Theatre, e: Env, x: Index, at: number, attack: Unit[], defense: Unit[], drift = 0): Odds {
  const p = x.g.list[at], ground = e.c.terrain(p.terrain), all = [...attack, ...defense]
  const mean = all.reduce((n, u) => n + u.full, 0) / Math.max(1, all.length)
  const from = new Set(attack.map((u) => (u.sea ? '~' : '') + u.at)).size
  const width = mean * 3 * ground.width * (1 + 0.5 * Math.max(0, from - 1))
  const fit = (u: Unit) => e.c.unit(u.type).terrain?.[p.terrain] ?? 1
  const landing = attack.length && attack.every((u) => u.sea) ? 0.55 : 1
  const dug = defense.length ? defense.reduce((n, u) => n + u.dug, 0) / defense.length : 0
  const fort = ground.defense * (1 + 0.45 * dug) * (1 + 0.08 * p.city)
  let A = line(attack.map((u) => [u, strength(t, e, u, 'attack') * fit(u) * (u.sea ? 0.55 : 1)]), width)
  let D = line(defense.map((u) => [u, strength(t, e, u, 'defense') * fit(u)]), width) * fort
  const base = A + D || 1
  const sky = attack.length && defense.length ? Math.tanh(1.5 * (air(t, e, x, at, attack[0].owner) - air(t, e, x, at, defense[0].owner)) / base) : 0
  A *= 1 + 0.3 * Math.max(0, sky); D *= 1 + 0.3 * Math.max(0, -sky)
  const raw = (l: Unit[], f: (u: Unit) => number) => l.reduce((n, u) => n + f(u) * u.men, 0) / Math.max(1, l.reduce((n, u) => n + u.men, 0))
  const rate = (f: (u: Unit) => number) => Math.log(Math.max(0.05, raw(attack, f)) / Math.max(0.05, raw(defense, f)))
  return {
    attack: A, defense: D, ratio: Math.log(Math.max(1e-6, A) / Math.max(1e-6, D)) + drift,
    parts: !attack.length || !defense.length ? [] : [
      { key: 'men', value: Math.log(Math.max(1, attack.reduce((n, u) => n + u.men, 0)) / Math.max(1, defense.reduce((n, u) => n + u.men, 0))) },
      { key: 'gear', value: rate((u) => 0.3 + 0.7 * u.gear) + rate((u) => e.c.unit(u.type).gear ** 0.3) },
      { key: 'training', value: rate((u) => 0.6 + 0.8 * u.training / 100) },
      { key: 'morale', value: rate((u) => 0.5 + 0.7 * u.morale / 100) },
      { key: 'org', value: rate((u) => 0.25 + 0.75 * u.org / 100) },
      { key: 'supply', value: rate((u) => 0.4 + 0.6 * u.supply) },
      { key: 'ground', value: -Math.log(fort) + Math.log(landing) },
      { key: 'air', value: Math.log((1 + 0.3 * Math.max(0, sky)) / (1 + 0.3 * Math.max(0, -sky))) },
      { key: 'chance', value: drift },
    ],
  }
}
export const attackers = (t: Theatre, x: Index, b: Battle) => {
  const w = t.wars.find((v) => v.id === b.war), side = w?.[b.side] ?? []
  return t.units.filter((u) => u.orders === 'attack' && u.path[0] === b.at && side.includes(u.owner))
}
export function hurt(t: Theatre, u: Unit, men: number) {
  const n = Math.min(u.men, men), f = t.forces[u.owner]
  u.men -= n
  if (!f) return n
  f.dead += n * 0.25; f.month += n * 0.25; f.wounded += n * 0.65; f.captured += n * 0.1
  return n
}
function surrender(t: Theatre, x: Index, u: Unit, to: Id, out: WarEvent[]) {
  const f = t.forces[u.owner]
  if (f) f.captured += u.men
  tell(t, out, 'surrender', u.owner, to, { at: u.at, n: Math.round(u.men), ref: u.id })
  remove(t, x, u)
}
/** Fall back to the safest friendly neighbour, or give up when surrounded. */
export function retreat(t: Theatre, e: Env, x: Index, u: Unit, foe: Id, out: WarEvent[]) {
  const i = x.g.at.get(u.at)!, P = x.g.list
  let best = -1, top = -Infinity
  for (const j of P[i].land) if (mayPass(t, x, u.owner, j) && x.ctl[j] && !defenders(e, x, j, u.owner).length) {
    const danger = P[j].land.filter((k) => fighting(x, u.owner, x.ctl[k])).length
    const v = -danger + Number(x.ctl[j] === u.owner) + P[j].infra / 100
    if (v > top) { top = v; best = j }
  }
  if (best < 0) return surrender(t, x, u, foe, out)
  u.gear *= 0.92; u.org = Math.min(u.org, 12); u.morale = Math.max(5, u.morale - 4)
  place(x, u, best)
  stop(u)
  u.orders = 'retreat'
}
export function fight(t: Theatre, e: Env, x: Index, out: WarEvent[]) {
  // ----- open battles for formations that met resistance -----
  for (const u of t.units) if (u.orders === 'attack') {
    const j = x.g.at.get(u.path[0] ?? ''), d = j == null ? [] : defenders(e, x, j, u.owner)
    if (!d.length) { u.orders = u.path.length ? 'move' : 'hold'; continue }
    if (!t.battles.some((b) => b.at === u.path[0])) {
      const war = warOf(x, u.owner, d[0].owner)!
      t.battles.push({ id: nextId(t, 'b'), war: war.id, at: u.path[0], from: [], side: war.a.includes(u.owner) ? 'a' : 'b', start: t.day, progress: 0, drift: 0, losses: [0, 0], ratio: 0 })
      if (u.owner === t.home || d.some((v) => v.owner === t.home)) tell(t, out, 'battle', u.owner, d[0].owner, { at: u.path[0], ref: war.id })
    }
  }
  for (const b of [...t.battles]) {
    const j = x.g.at.get(b.at), A = attackers(t, x, b), end = () => { t.battles = t.battles.filter((v) => v !== b) }
    if (j == null || !A.length) { end(); continue }
    const D = defenders(e, x, j, A[0].owner)
    if (!D.length) { end(); for (const u of A) u.orders = 'move'; continue }
    b.from = [...new Set(A.map((u) => u.at))]
    b.drift = 0.85 * b.drift + 0.12 * (draw(t) + draw(t) - 1)
    const o = odds(t, e, x, j, A, D, b.drift), r = clamp(o.ratio, -2.5, 2.5)
    b.ratio = o.ratio
    b.progress = clamp(b.progress + clamp(r * 5, -7, 7), -100, 100)
    const wa = Math.exp(-0.6 * r), wd = Math.exp(0.6 * r)
    const small = Math.min(1, 2 * Math.min(A.reduce((n, u) => n + u.men, 0), D.reduce((n, u) => n + u.men, 0)) / Math.max(1, D.reduce((n, u) => n + u.men, 0)))
    const hit = (u: Unit, k: number, s: number) => {
      const n = hurt(t, u, u.men * clamp(loss * s, 0.0005, 0.04))
      b.losses[k] += n
      u.gear = Math.max(0.05, u.gear - 0.006 * s)
      u.org = clamp(u.org - wear * Math.sqrt(s) * (1.2 - 0.4 * u.training / 100) * (1.35 - 0.5 * u.supply))
      u.morale = clamp(u.morale - 0.12 * s, 3, 100)
      u.training = Math.min(85, u.training + 0.06)
    }
    for (const u of A) hit(u, 0, wa)
    for (const u of D) hit(u, 1, wd * small)
    t.damage[b.at] = Math.min(0.95, (t.damage[b.at] ?? 0) + 0.006)
    const foe = D[0].owner, me = A[0].owner
    const broken = b.progress >= 100 || D.every((u) => u.org < 10)
    for (const u of D) if (broken || u.org < 6 || u.men < u.full * 0.08) retreat(t, e, x, u, me, out)
    if (!defenders(e, x, j, me).length) {
      const win = [...A].sort((p, q) => q.men - p.men)[0]
      seize(t, x, j, heir(x, win.owner, j))
      for (const u of A) { place(x, u, j); u.sea = false; u.path.shift(); u.progress = 0; u.orders = u.path.length ? 'move' : 'hold'; u.morale = Math.min(95, u.morale + 2) }
      for (const v of [...(x.units.get(j) ?? [])]) if (!v.sea && fighting(x, me, v.owner)) retreatBase(t, e, x, v, me, out)
      tell(t, out, 'won', win.owner, foe, { at: b.at, n: Math.round(b.losses[0]), ref: b.war, detail: String(Math.round(b.losses[1])) })
      end()
      continue
    }
    for (const u of A) if (u.org < 14 || u.men < u.full * 0.15 || b.progress <= -75) stop(u)
    if (!A.some((u) => u.orders === 'attack')) {
      tell(t, out, 'repelled', me, foe, { at: b.at, n: Math.round(b.losses[0]), ref: b.war, detail: String(Math.round(b.losses[1])) })
      end()
    }
  }
}
function retreatBase(t: Theatre, e: Env, x: Index, u: Unit, to: Id, out: WarEvent[]) {
  const i = x.g.at.get(u.at)!, b = e.c.unit(u.type).branch
  let best = -1, d = Infinity
  x.ctl.forEach((c, j) => { if (c && allied(x, u.owner, c) && (b !== 'sea' || x.g.list[j].port > 0) && gap(x, i, j) < d) { d = gap(x, i, j); best = j } })
  if (best < 0) return surrender(t, x, u, to, out)
  u.gear *= 0.75; u.org *= 0.5
  place(x, u, best); stop(u)
}
/** Weekly clashes at sea and in the air, where no province decides. */
export function skirmish(t: Theatre, e: Env, x: Index, out: WarEvent[]) {
  for (const branch of ['sea', 'air'] as const) for (const w of t.wars) {
    if (w.status !== 'active') continue
    const open = (u: Unit) => (branch === 'sea' ? (u.orders === 'patrol' || u.path.length ? 1 : 0.15) : 0.5)
    const side = (ids: Id[]) => t.units.filter((u) => ids.includes(u.owner) && e.c.unit(u.type).branch === branch)
    const A = side(w.a), B = side(w.b)
    const sum = (l: Unit[]) => l.reduce((n, u) => n + open(u) * (strength(t, e, u, 'attack') + strength(t, e, u, 'defense')), 0)
    const a = sum(A), b = sum(B)
    if (a <= 0 || b <= 0) continue
    const heat = 0.03 * (0.6 + 0.8 * draw(t)) * Math.min(1, 3 * Math.min(a, b) / Math.max(a, b))
    for (const [list, foe, own] of [[A, b, a], [B, a, b]] as const) for (const u of list) {
      const s = heat * open(u) * clamp(Math.pow(foe / own, 0.7), 0.2, 3)
      hurt(t, u, u.men * s * 0.4)
      u.gear = Math.max(0.02, u.gear - s); u.org = clamp(u.org - 60 * s)
      if (u.gear < 0.12 && u.orders === 'patrol' && branch === 'sea') {
        tell(t, u.owner === t.home || w.a[0] === t.home || w.b[0] === t.home ? out : undefined, 'sunk', u.owner, (list === A ? w.b : w.a)[0], { at: u.at, ref: w.id })
        // A beaten fleet limps back to port and rebuilds.
        let best = -1, d = Infinity
        const i = x.g.at.get(u.at)!
        x.ctl.forEach((c, j) => { if (c && allied(x, u.owner, c) && x.g.list[j].port > 0 && gap(x, i, j) < d) { d = gap(x, i, j); best = j } })
        if (best >= 0) { place(x, u, best); u.sea = false; stop(u) }
      }
    }
  }
  // Troops on transports are exposed in proportion to enemy control of the sea.
  for (const u of t.units) if (u.sea && e.c.unit(u.type).branch === 'land') {
    const s = seaRisk(t, e, x, u.owner)
    if (s > 0) { hurt(t, u, u.men * 0.12 * s); u.org = clamp(u.org - 15 * s) }
  }
  for (const u of [...t.units]) if (u.full > 0 && u.men < 1 && e.c.unit(u.type).branch !== 'land' && u.gear < 0.03) remove(t, x, u)
}
function seaRisk(t: Theatre, e: Env, x: Index, id: Id) {
  let us = 0, them = 0
  for (const u of t.units) if (e.c.unit(u.type).branch === 'sea') {
    const v = strength(t, e, u, 'attack') * (u.orders === 'patrol' ? 1 : 0.35)
    if (allied(x, id, u.owner)) us += v
    else if (fighting(x, id, u.owner)) them += v
  }
  return them > 0 ? them / (us + them) : 0
}
/** Daily recovery away from the fighting. */
export function recover(t: Theatre, e: Env, x: Index) {
  const hot = new Set(t.battles.map((b) => b.at))
  for (const u of t.units) {
    const f = t.forces[u.owner]
    if (!f) continue
    const m = e.c.mods(u.owner), busy = u.orders === 'attack' || hot.has(u.at)
    const top = clamp(30 + 0.4 * u.morale + 0.35 * u.training + 10 * m.organization, 20, 100)
    if (!busy) {
      if (u.org < top) u.org = Math.min(top, u.org + (u.path.length ? 1 : 2.6) * u.supply * m.organization)
      if (u.orders === 'retreat' && u.org > 30) u.orders = 'hold'
      if (!u.path.length) u.dug = Math.min(1, u.dug + 0.04)
    } else u.dug = Math.max(0.2, u.dug - 0.01)
    const mood = clamp(50 + (f.support - 50) * 0.3 + (f.loyalty - 50) * 0.2 + (u.supply - 0.7) * 45 - f.exhaustion * 0.2, 5, 95)
    u.morale += (mood - u.morale) * 0.012
  }
}
