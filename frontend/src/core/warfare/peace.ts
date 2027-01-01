import { clamp } from '../simulation-math'
import { agree, propose, sign } from '../international/treaties'
import { setSize } from '../international/trade'
import { logistic } from '../international/state'
import { note, shift } from '../international/diplomacy'
import { setManual } from '../international/world'
import { link, linkOf } from '../international/dependency'
import type { Env, Index } from './state'
import { capital, draw, held, index, sides, tell, trait } from './state'
import { landPower } from './front'
import { conditions } from '../international/trade'
import { repatriate } from './move'
import { total } from './politics'
import type { Id, Terms, Theatre, War, WarEvent } from './types'

export const noTerms = (): Terms => ({ cede: {}, payer: '', percent: 0, months: 0, regime: '', disarm: '', subject: '' })
export const sideOf = (w: War, id: Id): 'a' | 'b' | '' => (w.a.includes(id) ? 'a' : w.b.includes(id) ? 'b' : '')
/** Military position of side a, −100 to 100, with its sources. */
export function position(t: Theatre, e: Env, x: Index, w: War) {
  const A = new Set(w.a), B = new Set(w.b)
  let ta = 0, tb = 0, la = 0, lb = 0
  x.own.forEach((o, i) => {
    const p = x.g.list[i].people * (1 + 0.5 * x.g.list[i].city)
    if (A.has(o)) { ta += p; if (B.has(x.ctl[i])) la += p }
    if (B.has(o)) { tb += p; if (A.has(x.ctl[i])) lb += p }
  })
  const caps = (s: Set<Id>, by: Set<Id>) => [...s].filter((k) => { const c = capital(x, k); return c >= 0 && by.has(x.ctl[c]) }).length / s.size
  const dead = (s: Id[]) => s.reduce((n, k) => n + (t.forces[k] ? t.forces[k].dead / Math.max(1, t.forces[k].people * trait(e.w.countries[k], 'population')) : 0), 0) / s.length
  const da = dead(w.a), db = dead(w.b)
  const parts = [
    { key: 'land', value: 75 * (Math.sqrt(lb / (tb || 1)) - Math.sqrt(la / (ta || 1))) },
    { key: 'capital', value: 18 * (caps(B, A) - caps(A, B)) },
    { key: 'losses', value: 14 * Math.tanh(Math.log((db + 1e-5) / (da + 1e-5)) / 1.5) },
  ]
  return { value: clamp(parts.reduce((n, p) => n + p.value, 0), -100, 100), parts }
}
/** Estimated chance that a side wins if the war goes on. */
export function prospect(t: Theatre, e: Env, w: War, side: 'a' | 'b') {
  const sum = (l: Id[]) => l.reduce((n, k) => n + landPower(t, e, k) + (t.forces[k] ? (t.forces[k].pool + t.forces[k].reserve * 0.3) / 2500 : 0), 1)
  const r = Math.log(sum(w.a) / sum(w.b)) * 1.1 + w.score / 38
  return logistic(side === 'a' ? r : -r)
}
/** What a set of terms is worth to one side: gains positive, losses negative. */
export function worth(t: Theatre, e: Env, x: Index, w: War, terms: Terms, side: 'a' | 'b') {
  const us = new Set(w[side]), them = new Set(w[side === 'a' ? 'b' : 'a'])
  let gain = 0, loss = 0
  for (const [k, to] of Object.entries(terms.cede)) {
    const i = x.g.at.get(k)
    if (i == null) continue
    const p = x.g.list[i], v = (own: Id) => 100 * p.people / total(x, own) * (1 + 0.3 * p.city)
    if (us.has(x.own[i]) && !us.has(to)) loss += v(x.own[i]) * 1.5
    if (us.has(to) && them.has(x.own[i])) gain += Math.min(60, 100 * p.people / total(x, to) * (1 + 0.3 * p.city)) * (t.claims[k]?.includes(to) ? 1.4 : 0.9)
  }
  const one = (key: string, id: Id, cost: number) => ({ key, value: !id ? 0 : us.has(id) ? -cost : them.has(id) ? cost * 0.55 : 0 })
  return [
    { key: 'land', value: gain - loss },
    one('money', terms.payer, terms.percent * terms.months / 12 * 1.6),
    one('regime', terms.regime, 34), one('disarm', terms.disarm, 12), one('subject', terms.subject, 55),
  ]
}
/** Compare the offer with fighting on. War is costly, so terms exist that both
 *  sides prefer (Fearon, 1995). Private optimism can still block them. */
export function weigh(t: Theatre, e: Env, w: War, terms: Terms, side: 'a' | 'b') {
  const x = index(t, e), lead = w[side][0], f = t.forces[lead], p = prospect(t, e, w, side)
  const parts = worth(t, e, x, w, terms, side)
  const score = side === 'a' ? w.score : -w.score
  const aims = side === 'a' ? (w.goal === 'territory' ? 1.15 : w.goal === 'regime' ? 1.25 : 0.8) : 0.9
  let hope = (p - 0.5) * 62 * aims * (1 - 0.75 * clamp(score, 0, 100) / 100) + Math.max(-20, Math.min(20, score * 0.25))
  // A winner cannot hope for more than its own best terms. Without this limit
  // it would fight on for ever against an enemy that has nothing left.
  if (score > 50) hope = Math.min(hope, 0.7 * Math.max(0, worth(t, e, x, w, draft(t, e, w, side), side).reduce((n, v) => n + v.value, 0)))
  parts.push({ key: 'prospect', value: -hope })
  parts.push({ key: 'exhaustion', value: f ? f.exhaustion * 0.3 : 10 })
  // Popular support prolongs a contest, not a war that is already won.
  parts.push({ key: 'support', value: f ? Math.max(score > 50 ? 0 : -11, (50 - f.support) * 0.22) : 0 })
  parts.push({ key: 'hardship', value: clamp(conditions(e.w, lead).hardship * 0.3, 0, 14) })
  // A side that holds no ground of its own can no longer refuse.
  if (!w[side].some((k) => held(x, k).some((i) => x.own[i] === k))) parts.push({ key: 'collapse', value: 400 })
  parts.push({ key: 'sunk', value: -clamp(9 - (t.day - w.start) / 25, 0, 9) })
  return { value: parts.reduce((n, v) => n + v.value, 0), parts, accept: parts.reduce((n, v) => n + v.value, 0) > 0 }
}
/** Tell diplomacy how each belligerent values a peace without terms. */
export function engage(t: Theatre, e: Env) {
  const map: Record<string, number> = {}
  for (const w of t.wars) if (w.status !== 'ended' && w.a.concat(w.b).every((k) => e.w.countries[k])) for (const s of ['a', 'b'] as const) {
    const v = clamp(weigh(t, e, w, w.deal?.terms ?? noTerms(), s).value / 12, -3, 3)
    for (const p of w[s]) for (const q of w[s === 'a' ? 'b' : 'a']) map[p + '>' + q] = v
  }
  if (Object.keys(map).length) e.w.engaged = map
  else delete e.w.engaged
}
/** Terms a side would put forward, scaled to what it has achieved. */
export function draft(t: Theatre, e: Env, w: War, side: 'a' | 'b'): Terms {
  const x = index(t, e), us = new Set(w[side]), them = w[side === 'a' ? 'b' : 'a'], lead = w[side][0]
  const score = side === 'a' ? w.score : -w.score, terms = noTerms()
  if (score < 12) return terms
  const won = x.own.flatMap((o, i) => (them.includes(o) && us.has(x.ctl[i]) ? [i] : []))
    .sort((i, j) => Number(!!t.claims[x.g.list[j].key]?.includes(lead)) - Number(!!t.claims[x.g.list[i].key]?.includes(lead)) || x.g.list[j].city - x.g.list[i].city || i - j)
  // Annexation beyond the front line is rarely digestible. A share is enough.
  const keep = w.goal === 'territory' || won.some((i) => t.claims[x.g.list[i].key]?.includes(lead)) ? Math.ceil(won.length * clamp(score / 90, 0.2, 1)) : 0
  let taken = 0
  for (const i of won.slice(0, keep)) {
    taken += x.g.list[i].people / total(x, x.own[i])
    if (taken > 0.35 && Object.keys(terms.cede).length) break
    terms.cede[x.g.list[i].key] = lead
  }
  if (score > 85 && w.goal !== 'punish' && !linkOf(e.w, them[0]) && them[0] !== t.home) terms.subject = them[0]
  if (score > 25) { terms.payer = them[0]; terms.percent = Math.round(clamp(score / 35, 0.5, 3) * 10) / 10; terms.months = 36 }
  if (score > 60 && w.goal === 'regime') terms.regime = them[0]
  if (score > 50) terms.disarm = them[0]
  return terms
}
/** Trim demands until the other side would accept, as far as reason allows. */
export function bargain(t: Theatre, e: Env, w: War, side: 'a' | 'b'): Terms | null {
  const other = side === 'a' ? 'b' : 'a', terms = draft(t, e, w, side)
  for (let k = 0; k < 14; k++) {
    if (!weigh(t, e, w, terms, side).accept) return null
    if (weigh(t, e, w, terms, other).accept) return terms
    if (terms.subject) terms.subject = ''
    else if (terms.regime) terms.regime = ''
    else if (terms.percent > 0.5) terms.percent = Math.round(terms.percent * 5) / 10
    else if (terms.disarm) terms.disarm = ''
    else if (terms.percent) { terms.percent = 0; terms.months = 0; terms.payer = '' }
    else {
      const keys = Object.keys(terms.cede)
      if (!keys.length) return null
      for (const c of keys.slice(Math.floor(keys.length / 2))) delete terms.cede[c]
    }
  }
  return null
}

export interface Change { owners: Record<string, Id>; size: number }
export function truce(t: Theatre, e: Env, w: War, days: number, out: WarEvent[]) {
  const x = index(t, e)
  w.status = 'truce'; w.until = t.day + days
  for (const b of t.battles.filter((v) => v.war === w.id)) t.battles = t.battles.filter((v) => v !== b)
  sides(t, x)
  for (const u of t.units) if (u.orders === 'attack') { u.path = []; u.progress = 0; u.orders = 'hold' }
  tell(t, out, 'truce', w.a[0], w.b[0], { ref: w.id, n: days })
}
export function resume(t: Theatre, e: Env, w: War, out: WarEvent[], by: Id = w.a[0]) {
  w.status = 'active'; w.until = 0; w.deal = null; w.offer = null
  sides(t, index(t, e))
  tell(t, out, 'resumed', by, w.a.includes(by) ? w.b[0] : w.a[0], { ref: w.id })
}
/** Open a peace treaty that needs ratification. A truce holds meanwhile. */
export function sealed(t: Theatre, e: Env, w: War, terms: Terms, by: 'a' | 'b', out: WarEvent[]) {
  const a = w[by][0], b = w[by === 'a' ? 'b' : 'a'][0]
  const r = propose(e.w, a, [a, b], 'peace', {})
  if (!r.ok) return false
  agree(r.treaty, b)
  r.treaty.stage = 'agreed'; r.treaty.signed = {}
  sign(e.w, r.treaty, a); sign(e.w, r.treaty, b)
  w.deal = { treaty: r.treaty.id, terms, day: t.day }; w.offer = null
  engage(t, e)
  truce(t, e, w, 360, out)
  tell(t, out, 'signed', a, b, { ref: w.id })
  return true
}
/** End a war. Control returns to the owners and the terms take effect. */
export function settle(t: Theatre, e: Env, w: War, terms: Terms, out: WarEvent[], change: Change) {
  const x = index(t, e), all = new Set([...w.a, ...w.b]), owners: Record<string, Id> = {}
  const moved = new Map<string, number>()
  for (const [k, to] of Object.entries(terms.cede)) {
    const i = x.g.at.get(k)
    if (i == null || !all.has(x.own[i]) || !e.w.countries[to] || x.own[i] === to) continue
    owners[k] = to
    const link = x.own[i] + '>' + to
    moved.set(link, (moved.get(link) ?? 0) + x.g.list[i].people / total(x, x.own[i]))
    const claims = t.claims[k] ??= []
    if (!claims.includes(x.own[i])) claims.push(x.own[i])
  }
  for (const k of Object.keys(t.control)) { const i = x.g.at.get(k); if (i != null && all.has(x.own[i]) && all.has(x.ctl[i])) { delete t.control[k]; delete t.unrest[k] } }
  for (const [k, share] of moved) {
    const [from, to] = k.split('>'), a = e.w.countries[from], b = e.w.countries[to], s = Math.min(0.9, share)
    const gdp = a.profile.gdp * s * 0.85, people = trait(a, 'population') * s
    a.profile.population = trait(a, 'population') - people
    b.profile.population = trait(b, 'population') + people
    // The national economy of the player is a separate model and gets a factor.
    if (from !== t.home) setSize(e.w, from, Math.max(0.01, a.profile.gdp * (1 - s))); else change.size *= 1 - s
    if (to !== t.home) setSize(e.w, to, b.profile.gdp + gdp); else change.size *= 1 + gdp / b.profile.gdp
  }
  if (Object.keys(owners).length) Object.assign(change.owners, owners)
  if (terms.percent > 0 && terms.payer) { const to = (w.a.includes(terms.payer) ? w.b : w.a)[0]; t.payments.push({ from: terms.payer, to, percent: terms.percent, until: e.w.month + terms.months }) }
  const lead = (id: Id) => (w.a.includes(id) ? w.b : w.a)[0]
  if (terms.regime && e.w.countries[terms.regime]) {
    const c = e.w.countries[terms.regime], v = e.w.countries[lead(terms.regime)]
    if (terms.regime !== t.home) { c.profile.democracy = clamp((trait(c, 'democracy') + trait(v, 'democracy') * 2) / 3); c.profile.approval = 40; c.profile.ideology = (trait(c, 'ideology') + trait(v, 'ideology')) / 2 }
  }
  if (terms.disarm && t.forces[terms.disarm]) t.forces[terms.disarm].disarmed = 60
  if (terms.subject && e.w.countries[terms.subject] && !linkOf(e.w, terms.subject)) link(e.w, lead(terms.subject), terms.subject, 'protectorate', { since: e.w.month })
  w.status = 'ended'; w.end = t.day; w.offer = null; w.deal = null
  const va = worth(t, e, x, w, terms, 'a').reduce((n, p) => n + p.value, 0)
  w.result = va > 2 ? 'a' : va < -2 ? 'b' : 'white'
  t.battles = t.battles.filter((b) => b.war !== w.id)
  t.calls = t.calls.filter((c) => c.war !== w.id)
  t.barred = t.barred.filter((k) => k !== w.id)
  for (const a of w.a) for (const b of w.b) {
    if (e.w.relations[a + '>' + b]?.manual === 'war') setManual(e.w, a, b, 'neutral')
    for (const [p, q] of [[a, b], [b, a]]) { shift(e.w, p, q, { tension: -25, threat: -8 }); const r = e.w.relations[p + '>' + q]; if (r) r.severed = false }
    note(e.w, a, b, 'peace')
  }
  for (const id of all) { const f = t.forces[id]; if (f) { f.rally = (w.a.includes(id) ? va : -va) > 2 ? 10 : 0; f.target = 0; if (e.auto(id)) { f.economy = 'civil'; f.ration = 0 } } }
  sides(t, x)
  // Ownership follows the map, so the index is rebuilt by the caller when it changed.
  if (Object.keys(owners).length) {
    for (const [k, id] of Object.entries(owners)) { const i = x.g.at.get(k)!; x.own[i] = id; x.ctl[i] = id; delete t.control[k] }
  }
  x.own = [...x.own]
  x.g.list.forEach((p, i) => { if (!t.control[p.key]) x.ctl[i] = x.own[i] })
  x.capital.clear()
  sides(t, x)
  repatriate(t, e, x)
  tell(t, out, 'peace', w.a[0], w.b[0], { ref: w.id, detail: w.result, n: Object.keys(owners).length })
}
/** One member leaves a coalition. Its partners remember that. */
export function leave(t: Theatre, e: Env, w: War, id: Id, out: WarEvent[] = []) {
  const s = sideOf(w, id)
  if (!s || w.status === 'ended' || w[s][0] === id) return false
  const x = index(t, e), foes = w[s === 'a' ? 'b' : 'a']
  w[s] = w[s].filter((k) => k !== id)
  for (const k of w[s]) shift(e.w, k, id, { trust: -22, affinity: -15, credit: -18 })
  for (const k of foes) { setManual(e.w, id, k, 'neutral'); shift(e.w, k, id, { tension: -20 }) }
  x.g.list.forEach((p, i) => {
    if ((x.own[i] === id && foes.includes(x.ctl[i])) || (x.ctl[i] === id && foes.includes(x.own[i]))) { delete t.control[p.key]; delete t.unrest[p.key]; x.ctl[i] = x.own[i] }
  })
  t.battles = t.battles.filter((b) => b.war !== w.id || x.ctl[x.g.at.get(b.at)!] !== id)
  sides(t, x)
  repatriate(t, e, x)
  tell(t, out, 'left', id, w[s][0], { ref: w.id })
  return true
}
/** Monthly talks between states that decide for themselves. */
export function talks(t: Theatre, e: Env, x: Index, out: WarEvent[], change: Change) {
  for (const w of [...t.wars]) {
    if (w.status === 'ended') continue
    const a = w.a[0], b = w.b[0]
    if (!e.w.countries[a] || !e.w.countries[b]) { settle(t, e, w, noTerms(), out, change); continue }
    if (w.deal) {
      const d = e.w.treaties.find((v) => v.id === w.deal!.treaty)
      if (d?.stage === 'force') settle(t, e, w, w.deal.terms, out, change)
      else if (!d || ['rejected', 'terminated', 'expired', 'breached'].includes(d.stage)) { tell(t, out, 'failed', a, b, { ref: w.id }); resume(t, e, w, out) }
      continue
    }
    // Diplomacy outside this module may already have ended the war.
    if (e.w.relations[a + '>' + b]?.manual !== 'war') { settle(t, e, w, noTerms(), out, change); continue }
    if (w.offer && t.day - w.offer.day > 60) w.offer = null
    const home = [...w.a, ...w.b].includes(t.home), lead = a === t.home ? 'a' : b === t.home ? 'b' : ''
    if (t.day - w.start < 60) continue
    if (lead && !e.auto(t.home)) {
      const s = lead === 'a' ? 'b' : 'a'
      if (w.offer || draw(t) > 0.4) continue
      const terms = bargain2(t, e, w, s)
      if (terms) { w.offer = { by: s, terms, day: t.day }; tell(t, out, 'offer', w[s][0], t.home, { ref: w.id }) }
      continue
    }
    const first = draw(t) < 0.5 ? 'a' : 'b'
    for (const s of [first, first === 'a' ? 'b' : 'a'] as const) {
      const terms = bargain(t, e, w, s)
      if (!terms) continue
      if (lead) sealed(t, e, w, terms, s, out)
      else settle(t, e, w, terms, out, change)
      break
    }
    if (w.status === 'active' && !home && draw(t) < 0.03 && Math.abs(w.score) < 15 && t.day - w.start > 180) truce(t, e, w, 120, out)
  }
}
/** An offer to the player does not assume to know the player's mind. */
function bargain2(t: Theatre, e: Env, w: War, side: 'a' | 'b') {
  const terms = draft(t, e, w, side)
  // A losing side offers money before land.
  const score = side === 'a' ? w.score : -w.score
  if (score < -25) { const x = index(t, e), us = w[side]; terms.payer = us[0]; terms.percent = Math.round(clamp(-score / 40, 0.5, 2.5) * 10) / 10; terms.months = 36
    for (const [i, o] of x.own.entries()) if (us.includes(o) && t.claims[x.g.list[i].key]?.includes(w[side === 'a' ? 'b' : 'a'][0]) && !us.includes(x.ctl[i])) terms.cede[x.g.list[i].key] = w[side === 'a' ? 'b' : 'a'][0] }
  return weigh(t, e, w, terms, side).accept ? terms : null
}
