import { clamp } from '../simulation-math'
import { conditions, dependence, setSize } from '../international/trade'
import { emit } from '../international/state'
import { closeness, logistic, might } from '../international/state'
import { relation, shift, status } from '../international/diplomacy'
import { setManual } from '../international/world'
import { lordOf } from '../international/dependency'
import type { Env, Index } from './state'
import { allied, citizens, customary, draw, enlist, index, nextId, sides, tell, trait } from './state'
import { blockade, upkeep } from './supply'
import { landPower } from './front'
import type { Cause, Force, Goal, Id, Theatre, War, WarEvent } from './types'

const basis: Record<Cause, number> = { attack: 88, treaty: 72, ally: 66, rights: 52, claim: 44, incident: 34, none: 12 }
/** How just the war looks to the country's own public, with its reasons. */
export function legitimacy(t: Theatre, e: Env, a: Id, b: Id, cause: Cause, goal: Goal) {
  const c = e.w.countries[a], d = e.w.countries[b], r = relation(e.w, a, b)
  const parts = [
    { key: 'cause', value: basis[cause] },
    { key: 'threat', value: (r.threat - 40) * 0.25 },
    { key: 'kinship', value: -(closeness(c, d) - 50) * 0.18 * (trait(c, 'democracy') / 60) },
    { key: 'goal', value: goal === 'defense' ? 8 : goal === 'territory' ? -7 * trait(c, 'democracy') / 60 : goal === 'regime' ? -5 : 0 },
    { key: 'pact', value: e.w.treaties.some((v) => v.stage === 'force' && v.clauses.includes('nonaggression') && v.parties.includes(a) && v.parties.includes(b)) ? -22 : 0 },
  ]
  return { value: clamp(parts.reduce((n, p) => n + p.value, 0), 2, 98), parts }
}
/** Causes the present world supports. 'none' is always possible. */
export function causes(t: Theatre, e: Env, a: Id, b: Id): Cause[] {
  const x = index(t, e), r = e.w.relations[a + '>' + b], out: Cause[] = []
  if (x.g.list.some((p, i) => x.own[i] === b && t.claims[p.key]?.includes(a))) out.push('claim')
  if (r?.events.some((v) => v.kind.startsWith('incident') && e.w.month - v.month <= 12) || (r?.tension ?? 0) > 70) out.push('incident')
  if (t.wars.some((w) => w.status === 'active' && ((w.a.includes(b) && w.b.some((k) => status(e.w, a, k) === 'ally')) || (w.b.includes(b) && w.a.some((k) => status(e.w, a, k) === 'ally'))))) out.push('ally')
  const d = e.w.countries[b]
  if (trait(d, 'democracy') < 30 && trait(d, 'stability') < 40) out.push('rights')
  return [...out, 'none']
}
export type DeclareError = '' | 'country' | 'map' | 'war' | 'truce' | 'rights' | 'self'
export function declareError(t: Theatre, e: Env, a: Id, b: Id): DeclareError {
  const x = index(t, e)
  if (a === b || !e.w.countries[a] || !e.w.countries[b]) return 'country'
  if (x.foes.get(a)?.has(b)) return t.wars.some((w) => w.status === 'truce' && [...w.a, ...w.b].includes(a) && [...w.a, ...w.b].includes(b)) ? 'truce' : 'war'
  if (!x.own.includes(a) || !x.own.includes(b)) return 'map'
  if (x.friends.get(a)?.has(b)) return 'self'
  const lord = lordOf(e.w, a)
  return lord && lord !== b && (e.w.dependencies.find((d) => d.subject === a)?.rights.military ?? 100) < 50 ? 'rights' : ''
}
export function declare(t: Theatre, e: Env, a: Id, b: Id, cause: Cause, goal: Goal, out: WarEvent[] = [], vote = 0): War {
  const { w } = e, x = index(t, e), just = legitimacy(t, e, a, b, cause, goal).value
  const war: War = {
    id: nextId(t, 'w'), start: t.day, month: w.month, a: [a], b: [b], cause, goal, legitimacy: just, status: 'active', until: 0,
    score: 0, history: [[t.day, 0]], offer: null, deal: null, result: '', end: 0, vote,
  }
  t.wars.unshift(war)
  if (w.relations[a + '>' + b]?.manual !== 'war') setManual(w, a, b, 'war')
  enter(t, e, a, just, cause === 'none' ? 4 : 9)
  // The attacked society closes ranks whatever it thinks of its government.
  enter(t, e, b, 90, 16)
  sides(t, x)
  // Third states judge the attacker by the cause it gives.
  for (const k of Object.keys(w.countries)) if (k !== a && k !== b && w.relations[k + '>' + a]) {
    const s = (55 - just) / 55
    if (s > 0) shift(w, k, a, { trust: -12 * s, credit: -10 * s, threat: 14 * s, affinity: -8 * s * closeness(w.countries[k], w.countries[b]) / 50 })
  }
  tell(t, out, 'declared', a, b, { ref: war.id, detail: cause })
  // ----- allies -----
  const view = x.view
  const ask = (k: Id, side: 'a' | 'b', toward: Id, foe: Id, duty: boolean) => {
    if (war.a.includes(k) || war.b.includes(k) || !x.own.includes(k) || x.foes.get(k)?.has(toward)) return
    if (k === t.home && !e.auto(k)) { t.calls.push({ war: war.id, by: toward, side, until: t.day + 30 }); tell(t, out, 'call', toward, k, { ref: war.id }); return }
    const r = relation(w, k, toward), c = w.countries[k]
    const p = logistic((duty ? 1.1 : -0.8) + (r.trust - 50) / 20 + (trait(c, 'democracy') - 50) / 60 - dependence(w, k, foe) / 35 - (side === 'a' ? (60 - just) / 30 : 0))
    if (draw(t) < p) join(t, e, war, k, side, out)
    else { tell(t, out, 'refused', k, toward, { ref: war.id }); shift(w, toward, k, { trust: -18, affinity: -12, credit: -16 }) }
  }
  for (const d of view.obligations(b, a)) ask(d.id, 'b', b, a, true)
  for (const k of Object.keys(w.countries)) if (k !== a && k !== b && view.joins(k, a)) ask(k, 'a', a, b, true)
  return war
}
function enter(t: Theatre, e: Env, id: Id, just: number, rally: number) {
  const f = enlist(t, e, id)
  if (!f) return
  // Rallies are larger where the government was not already fully trusted.
  f.legitimacy = f.rally || f.exhaustion > 5 ? (f.legitimacy + just) / 2 : just
  f.rally = Math.max(f.rally, rally * (0.5 + just / 100))
  f.support = clamp(0.35 * f.support + 0.45 * just + 0.2 * trait(e.w.countries[id], 'approval') + f.rally * 0.5)
}
export function join(t: Theatre, e: Env, war: War, id: Id, side: 'a' | 'b', out: WarEvent[] = []) {
  if (war.status === 'ended' || war.a.includes(id) || war.b.includes(id)) return false
  const x = index(t, e), foes = side === 'a' ? war.b : war.a
  war[side].push(id)
  for (const k of foes) setManual(e.w, id, k, 'war')
  enter(t, e, id, side === 'b' ? 74 : Math.max(30, war.legitimacy), 7)
  sides(t, x)
  tell(t, out, 'joined', id, war[side][0], { ref: war.id })
  return true
}
/** The home country answers an ally's call. Refusal costs credit. */
export function answer(t: Theatre, e: Env, war: Id, yes: boolean, out: WarEvent[] = []) {
  const c = t.calls.find((v) => v.war === war), w = t.wars.find((v) => v.id === war)
  t.calls = t.calls.filter((v) => v !== c)
  if (!c || !w) return false
  if (yes) return join(t, e, w, t.home, c.side, out)
  shift(e.w, c.by, t.home, { trust: -18, affinity: -12, credit: -16 })
  for (const k of Object.keys(e.w.relations)) if (k.endsWith('>' + t.home)) shift(e.w, k.split('>')[0], t.home, { credit: -4 })
  tell(t, out, 'refused', t.home, c.by, { ref: war })
  return true
}

export interface Part { key: string; value: number }
/** Level of war support that the present state sustains.
 *  Signs follow Mueller (1970) for log cumulative casualties and Gartner and
 *  Segura (1998) for the marginal term. Magnitudes are scenario values. */
export function supportTarget(t: Theatre, e: Env, x: Index, f: Force) {
  const c = e.w.countries[f.id], free = f.id === t.home ? e.home.freedom : trait(c, 'democracy')
  const people = citizens(c, t.people) / 1e5, seen = Math.max(0, f.dead - f.hidden) / people
  const fresh = Math.max(0, f.month * (1 - 0.6 * censorship(t, e, f))) / people
  const wars = t.wars.filter((w) => w.status !== 'ended' && (w.a.includes(f.id) || w.b.includes(f.id)))
  const score = wars.reduce((n, w) => n + (w.a.includes(f.id) ? w.score : -w.score), 0) / Math.max(1, wars.length)
  const hardship = conditions(e.w, f.id).hardship, own = x.own.reduce((n, o, i) => n + Number(o === f.id && x.ctl[i] !== f.id), 0)
  const dove = 0.65 + 0.7 * free / 100
  // Losses weigh more when the cause is weak and when victory is out of sight.
  const weak = clamp(1.35 - f.legitimacy / 140 - score / 250, 0.55, 1.7)
  const parts: Part[] = [
    { key: 'base', value: 50 },
    { key: 'legitimacy', value: (f.legitimacy - 50) * 0.42 },
    { key: 'rally', value: f.rally },
    { key: 'progress', value: clamp(score * 0.18, -14, 14) },
    { key: 'homeland', value: own ? 8 : 0 },
    { key: 'cumulative', value: -10 * dove * weak * Math.log10(1 + seen / 1.5) },
    { key: 'marginal', value: -7 * dove * weak * Math.log10(1 + fresh) },
    { key: 'hardship', value: -clamp(hardship * 0.45, 0, 22) },
    { key: 'mobilisation', value: -3.2 * f.level * dove },
    { key: 'ration', value: -2.2 * f.ration },
    { key: 'exhaustion', value: -0.18 * f.exhaustion },
  ]
  return { value: clamp(parts.reduce((n, p) => n + p.value, 0)), parts, score, hardship }
}
const censorship = (t: Theatre, e: Env, f: Force) => clamp(f.id === t.home ? e.home.censor / 100 : (70 - trait(e.w.countries[f.id], 'democracy')) / 90, 0, 0.9)

export function politicsMonth(t: Theatre, e: Env, x: Index, f: Force, out: WarEvent[]) {
  const c = e.w.countries[f.id], war = !!x.foes.get(f.id)?.size, home = f.id === t.home
  const active = [...(x.foes.get(f.id) ?? [])].some(([, w]) => w.status === 'active')
  // ----- what the public is told -----
  const mute = censorship(t, e, f), veil = f.month * 0.6 * mute
  f.hidden += veil
  const leak = f.hidden * clamp(0.05 + 0.15 * (home ? e.home.freedom : trait(c, 'democracy')) / 100 + f.hidden / Math.max(1, f.dead) * 0.06, 0, 0.5)
  f.hidden = Math.max(0, f.hidden - leak)
  const s = supportTarget(t, e, x, f)
  if (leak > Math.max(100, f.dead * 0.04) && mute > 0.1) {
    f.legitimacy = clamp(f.legitimacy - 2.5)
    if (home) tell(t, out, 'leak', f.id, '', { n: Math.round(leak) })
  }
  if (war) {
    f.support += (s.value - f.support) * 0.3
    const cas = f.month / (citizens(c, t.people) / 1e5)
    f.exhaustion = clamp(f.exhaustion + (active ? 0.7 : -1.5) + 1.6 * Math.log10(1 + cas) + s.hardship * 0.05 + 0.35 * f.level + f.ration * 0.3 - Math.max(0, s.score) * 0.012 - f.exhaustion * 0.015)
    f.influence = clamp(f.influence + (0.5 + 0.3 * f.level) * (1 - f.influence / 110))
  } else {
    f.support += (50 - f.support) * 0.1
    f.exhaustion = Math.max(0, f.exhaustion * 0.94 - 0.5)
    f.influence += (clamp(20 + (50 - trait(c, 'democracy')) * 0.35 + (trait(c, 'military') - 50) * 0.3) - f.influence) * 0.02
    f.legitimacy += (50 - f.legitimacy) * 0.05
  }
  f.rally *= 0.78
  // ----- money -----
  f.cost = upkeep(t, e, f, active)
  const usual = customary(c)
  f.budget = home ? e.home.budget : usual * (1 + 0.55 * f.level * (active ? 1 : 0.3))
  const over = war || f.level ? Math.max(0, f.cost - Math.max(f.budget, usual)) / 12 : 0
  if (home) f.due += over
  else {
    f.debt = Math.max(0, f.debt + over + f.due - (war ? 0 : 0.05))
    f.due = 0
  }
  // An army paid below its usual budget loses training and equipment first.
  const paid = clamp(f.budget / Math.max(0.1, war ? Math.min(f.cost, f.budget + 12 * over) : usual), 0.2, 1.3)
  const goal = clamp(20 + 0.5 * trait(c, 'military') * paid + 12 * paid, 10, 80)
  for (const u of t.units) if (u.owner === f.id) {
    u.training += (goal - u.training) * (u.training > goal ? 0.015 : 0.06)
    if (paid < 0.85) u.gear = Math.max(0.15, u.gear - (0.85 - paid) * 0.03)
  }
  // ----- the officer corps -----
  const mood = clamp(55 + (paid - 1) * 30 + s.score * 0.12 - Math.max(0, 40 - f.support) * 0.4 - f.exhaustion * 0.18 + (trait(c, 'stability') - 50) * 0.25)
  f.loyalty += ((home ? 0.5 * mood + 0.5 * e.home.loyalty : mood) - f.loyalty) * 0.15
  for (const g of t.commanders) if (g.owner === f.id && !(home && g.source)) g.loyalty = clamp(g.loyalty + (f.loyalty - g.loyalty) * 0.1 + (draw(t) - 0.5) * 3)
  for (const g of t.commanders) if (g.owner === f.id && active) g.skill = Math.min(95, g.skill + 0.25)
  // ----- other states carry the consequences themselves -----
  if (!home) {
    const p = c.profile
    if (war) {
      p.approval = clamp(trait(c, 'approval') + (f.support - 50) * 0.02 - f.exhaustion * 0.008)
      p.stability = clamp(trait(c, 'stability') - f.exhaustion * 0.012 - Math.min(0.6, f.debt * 0.02) + (f.support > 55 ? 0.2 : 0))
      const hurt = f.month / Math.max(1, citizens(c, t.people)) + 0.0006 * f.level
      setSize(e.w, f.id, Math.max(0.01, c.profile.gdp * (1 - Math.min(0.02, hurt))))
    }
    crisis(t, e, x, f, s.score, out)
  }
  if (home && war) {
    if (f.support < 32 && t.day % 90 < 30) tell(t, out, 'antiwar', f.id, '', { n: Math.round(f.support) })
    if (f.level > 1 && f.support < 45) tell(t, out, 'draft', f.id, '', { n: f.level })
    if (f.exhaustion > 70) tell(t, out, 'weary', f.id, '', { n: Math.round(f.exhaustion) })
  }
  f.last = f.month; f.month = 0
  if (f.disarmed > 0) f.disarmed--
  f.audited = Math.max(0, f.audited - 30)
}
/** Monthly risk that defeat breaks a government from within. Bueno de Mesquita,
 *  Siverson and Woller (1992) motivate the sign, not the size. */
export function crisisRisk(e: Env, f: Force, score: number) {
  const c = e.w.countries[f.id]
  return logistic(-7.2 + (30 - f.support) / 12 + (f.exhaustion - 50) / 16 + (40 - trait(c, 'stability')) / 18 - score / 45 + (45 - f.loyalty) / 30)
}
function crisis(t: Theatre, e: Env, x: Index, f: Force, score: number, out: WarEvent[]) {
  const c = e.w.countries[f.id]
  if (!x.foes.get(f.id)?.size || draw(t) >= crisisRisk(e, f, score)) return
  const p = c.profile, coup = f.influence > 55 && f.loyalty < 45
  p.democracy = clamp(trait(c, 'democracy') + (coup ? -18 : trait(c, 'democracy') < 45 ? 14 : -4))
  p.approval = 48; p.stability = clamp(trait(c, 'stability') - 6)
  // A new leadership is not bound to the war aims of the old one.
  f.legitimacy = clamp(f.legitimacy - 20); f.exhaustion = Math.min(95, f.exhaustion + 10)
  tell(t, out, 'collapse', f.id, [...x.foes.get(f.id)!.keys()][0] ?? '', { detail: coup ? 'coup' : 'cabinet' })
}
/** Weekly rule over occupied land: resistance, garrisons and partisans. */
export function occupation(t: Theatre, e: Env, x: Index, out: WarEvent[]) {
  for (const key of Object.keys(t.control)) {
    const i = x.g.at.get(key)
    if (i == null) continue
    const by = x.ctl[i], own = x.own[i], f = t.forces[by], p = x.g.list[i]
    if (!f || !own) continue
    const a = e.w.countries[by], b = e.w.countries[own]
    const troops = (x.units.get(i) ?? []).filter((u) => allied(x, by, u.owner)).reduce((n, u) => n + u.men, 0)
    const kin = closeness(a, b), hold = Math.min(1, troops / Math.max(1, p.people / total(x, own) * citizens(b, t.people) * 0.01))
    const goal = clamp(58 - kin * 0.25 + (f.rule === 'exploit' ? 24 : f.rule === 'lenient' ? -14 : 0) - 26 * hold * (f.rule === 'lenient' ? 0.7 : 1) +
      (trait(b, 'participation') - 50) * 0.15 + (100 - f.legitimacy) * 0.1, 2, 96)
    const u0 = t.unrest[key] ?? 25, u1 = u0 + (goal - u0) * 0.07
    t.unrest[key] = u1
    if (u1 > 45 && draw(t) < (u1 - 40) / 220) {
      t.damage[key] = Math.min(0.95, (t.damage[key] ?? 0) + 0.05)
      const lost = Math.min(troops * 0.02, p.people / total(x, own) * citizens(b, t.people) * 0.00003)
      f.dead += lost * 0.4; f.month += lost * 0.4; f.wounded += lost * 0.6
      for (const u of x.units.get(i) ?? []) if (allied(x, by, u.owner) && troops > 0) u.men -= lost * u.men / troops
      if (by === t.home || own === t.home) tell(t, out, 'partisans', own, by, { at: key, n: Math.round(lost) })
    }
    if (f.rule === 'exploit') {
      // Requisitions feed the army and cost the occupier its good name.
      const cell = e.w.market.cells
      for (const g of ['food', 'arms']) if (cell[own]?.[g] && cell[by]?.[g]) { const q = cell[own][g].stock * 0.01 * p.people / total(x, own); cell[own][g].stock -= q; cell[by][g].stock += q }
      f.legitimacy = clamp(f.legitimacy - 0.05)
    }
  }
  const fought = new Set(t.battles.map((b) => b.at))
  for (const k of Object.keys(t.damage)) if (!fought.has(k)) {
    const i = x.g.at.get(k), f = i == null ? undefined : t.forces[x.ctl[i]]
    const quiet = i != null && !x.foes.get(x.ctl[i])?.size
    const rate = (f?.rebuild ?? 0.5) * (quiet ? 0.022 : 0.006)
    const v = t.damage[k] - rate * (0.3 + t.damage[k])
    if (f && f.id === t.home) f.due += Math.min(t.damage[k], rate) * (x.g.list[i!].people / total(x, x.own[i!] || f.id)) * 2.2
    if (v <= 0.01) delete t.damage[k]; else t.damage[k] = v
  }
}
const sums = new WeakMap<Index, { own: Id[]; map: Map<Id, number> }>()
/** People on all provinces that a country owns. */
export function total(x: Index, id: Id) {
  let s = sums.get(x)
  if (!s || s.own !== x.own) {
    s = { own: x.own, map: new Map() }
    x.own.forEach((o, i) => s!.map.set(o, (s!.map.get(o) ?? 0) + x.g.list[i].people))
    sums.set(x, s)
  }
  return s.map.get(id) ?? 1
}
/** People leave places that are fought over, occupied harshly or destroyed.
 *  They go where the border is open, near and calm. */
export function refugees(t: Theatre, e: Env, x: Index, out: WarEvent[]) {
  const fought = new Set(t.battles.map((b) => b.at)), fled = new Map<Id, number>()
  for (const k of new Set([...fought, ...Object.keys(t.control), ...Object.keys(t.damage)])) {
    const i = x.g.at.get(k), own = i == null ? '' : x.own[i], f = t.forces[own]
    if (i == null || !f) continue
    const here = x.g.list[i].people / total(x, own) * citizens(e.w.countries[own], t.people)
    const push = (fought.has(k) ? 0.012 : 0) + (t.damage[k] ?? 0) * 0.015 + Math.max(0, (t.unrest[k] ?? 0) - 40) * 0.00015
    fled.set(own, (fled.get(own) ?? 0) + here * push * (1 - Math.min(0.9, f.refugees / Math.max(1, citizens(e.w.countries[own], t.people) * 0.25))))
  }
  for (const [id, n] of fled) {
    const f = t.forces[id]
    f.refugees += n
    const c = e.w.countries[id]
    const open = c.neighbors.filter((k) => e.w.countries[k] && !x.foes.get(id)?.has(k)).map((k) => ({
      k, v: Math.exp(relation(e.w, k, id).affinity / 60 + (trait(e.w.countries[k], 'stability') - 50) / 30),
    }))
    const all = open.reduce((s, o) => s + o.v, 0)
    for (const o of open) { const h = t.forces[o.k]; if (h) h.hosted += n * 0.6 * o.v / all }
    if (n > citizens(c, t.people) * 0.002) tell(t, id === t.home || c.neighbors.includes(t.home) ? out : undefined, 'refugees', id, c.neighbors.includes(t.home) && !x.foes.get(id)?.has(t.home) ? t.home : '', { n: Math.round(n) })
  }
  const h = t.forces[t.home]
  for (const f of Object.values(t.forces)) {
    // Shelter costs about one yearly income share per person hosted.
    if (f === h && f.hosted > 1) f.due += 100 * f.hosted / citizens(e.w.countries[f.id], t.people) * 0.5 / 12
    const calm = !x.foes.get(f.id)?.size
    if (calm) f.refugees *= 0.94
    f.hosted *= 0.975
  }
}
/** States start wars on their own when danger, chance and grievance meet. */
export function ambitions(t: Theatre, e: Env, x: Index, out: WarEvent[]) {
  if (t.wars.filter((w) => w.status === 'active').length >= 6) return
  for (const [k, r] of Object.entries(e.w.relations)) {
    if (r.tension < 68 || r.manual === 'war' || r.affinity > -35) continue
    const [a, b] = k.split('>')
    if (a === t.home || !e.auto(a) || x.foes.get(a)?.size || (t.forces[a]?.exhaustion ?? 0) > 15 || declareError(t, e, a, b)) continue
    const c = e.w.countries[a], d = e.w.countries[b]
    if (!c.neighbors.includes(b) && !d.neighbors.includes(a)) continue
    const back = x.view.obligations(b, a).reduce((n, v) => n + might(e.w.countries[v.id]) * 0.6, 0)
    const edge = Math.log(might(c) / (might(d) + back))
    // Two democracies very rarely fight each other in the historical record.
    const pair = Math.min(trait(c, 'democracy'), trait(d, 'democracy'))
    const p = 0.05 * logistic(-3.4 + (r.tension - 75) / 8 + 1.3 * edge + (r.threat - 50) / 22 - Math.max(0, pair - 45) / 9 - dependence(e.w, a, b) / 25 + (50 - trait(c, 'stability')) / 60)
    if (draw(t) >= p) continue
    const list = causes(t, e, a, b), cause = list[0]
    declare(t, e, a, b, cause, cause === 'claim' ? 'territory' : trait(c, 'democracy') < 40 ? 'territory' : 'punish', out)
    return
  }
}
/** Keep the war list and the diplomatic status in agreement. */
export function reconcile(t: Theatre, e: Env, x: Index, out: WarEvent[]) {
  const { w } = e
  for (const [k, r] of Object.entries(w.relations)) if (r.manual === 'war') {
    const [a, b] = k.split('>')
    if (a < b && !x.foes.get(a)?.has(b) && !declareError(t, e, a, b)) declare(t, e, a, b, 'incident', 'punish', out)
  }
}
export { blockade, emit, landPower }
