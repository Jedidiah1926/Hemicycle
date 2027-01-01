import type { Env } from './state'
import { command as staff, enlist, held, index, remove, sides, tell } from './state'
import { command, govern, muster, refront } from './front'
import { march1, rehome } from './move'
import { fight, recover, skirmish } from './combat'
import { supplyWeek } from './supply'
import { ambitions, occupation, politicsMonth, reconcile, refugees } from './politics'
import { engage, position, resume, settle, noTerms, talks, type Change } from './peace'
import type { Theatre, WarEvent } from './types'

export interface StepResult {
  events: WarEvent[]
  owners: Record<string, string>
  /** Factor for the home economy after gaining or losing land. */
  size: number
}
/** Advance by whole days. Thirty single days equal one call with thirty, as
 *  every rhythm follows the saved day number. */
export function advance(t: Theatre, e: Env, days = 1): StepResult {
  const out: WarEvent[] = [], change: Change = { owners: {}, size: 1 }
  rehome(t, e)
  for (let d = 0; d < days; d++) {
    t.day++
    const x = index(t, e), live = t.wars.some((w) => w.status !== 'ended')
    x.pass.clear()
    if (t.units.some((u) => u.path.length)) march1(t, e, x, out)
    if (live) fight(t, e, x, out)
    recover(t, e, x)
    if (x.stale) refront(t, x)
    for (const w of t.wars) if (w.status === 'truce' && !w.deal && t.day >= w.until) resume(t, e, w, out)
    if (t.day % 7 === 0) {
      if (live) skirmish(t, e, x, out)
      supplyWeek(t, e, x, out)
      if (Object.keys(t.control).length || Object.keys(t.damage).length) occupation(t, e, x, out)
      if (x.stale) refront(t, x)
      for (const id of Object.keys(t.forces)) if (e.w.countries[id]) command(t, e, x, id)
      collapse(t, x, out)
      for (const w of t.wars) if (w.status !== 'ended') {
        w.score = position(t, e, x, w).value
        const last = w.history[w.history.length - 1]
        if (t.day - last[0] >= 28) { w.history.push([t.day, Math.round(w.score)]); if (w.history.length > 120) w.history.splice(1, 1) }
      }
    }
    if (t.day % 30 === 0) month(t, e, out, change)
  }
  if (Object.keys(change.owners).length) e.owners = { ...e.owners, ...change.owners }
  return { events: out, owners: change.owners, size: change.size }
}
/** An army whose country is wholly occupied dissolves. */
function collapse(t: Theatre, x: ReturnType<typeof index>, out: WarEvent[]) {
  for (const f of Object.values(t.forces)) {
    const foes = x.foes.get(f.id)
    if (!foes?.size || held(x, f.id).length || !x.own.includes(f.id)) continue
    const left = t.units.filter((u) => u.owner === f.id && u.men < u.full * 0.3)
    if (f.pool > 1) tell(t, out, 'overrun', f.id, [...foes.keys()][0], { n: Math.round(f.pool) })
    f.captured += f.pool * 0.3; f.reserve += f.pool * 0.7; f.pool = 0
    for (const u of left) { f.captured += u.men; remove(t, x, u) }
  }
}
function month(t: Theatre, e: Env, out: WarEvent[], change: Change) {
  const x = index(t, e)
  tidy(t, e)
  reconcile(t, e, x, out)
  for (const id of Object.keys(t.forces)) {
    const f = t.forces[id]
    if (e.auto(id) || (e.delegate && id === t.home)) govern(t, e, x, id)
    muster(t, e, x, id)
    politicsMonth(t, e, x, f, out)
    staff(t, e, id)
  }
  refugees(t, e, x, out)
  talks(t, e, x, out, change)
  if (!e.quiet) ambitions(t, e, x, out)
  engage(t, e)
  const late = t.calls.filter((c) => t.day >= c.until)
  if (late.length) t.calls = t.calls.filter((c) => t.day < c.until)
  for (const p of t.payments) {
    const a = t.forces[p.from], b = t.forces[p.to]
    if (p.from === t.home && a) a.due += p.percent / 12
    if (p.to === t.home && b) b.due -= p.percent / 12 * Math.min(10, (e.w.countries[p.from]?.profile.gdp ?? 0) / Math.max(0.01, e.w.countries[t.home].profile.gdp))
  }
  t.payments = t.payments.filter((p) => e.w.month < p.until && e.w.countries[p.from] && e.w.countries[p.to])
}
/** Drop references to states and provinces that no longer exist. */
export function tidy(t: Theatre, e: Env) {
  const x = index(t, e), ok = (id: string) => !!e.w.countries[id]
  let moved = false
  for (const w of t.wars) if (w.status !== 'ended') {
    const a = w.a.filter(ok), b = w.b.filter(ok)
    if (a.length !== w.a.length || b.length !== w.b.length) {
      moved = true
      if (!a.length || !b.length) { w.status = 'ended'; w.end = t.day; w.result = a.length ? 'a' : 'b' } else { w.a = a; w.b = b }
    }
  }
  if (t.units.some((u) => !ok(u.owner))) { t.units = t.units.filter((u) => ok(u.owner)); moved = true }
  for (const id of Object.keys(t.forces)) if (!ok(id)) { delete t.forces[id]; moved = true }
  t.commanders = t.commanders.filter((c) => ok(c.owner))
  for (const k of Object.keys(t.control)) if (!ok(t.control[k]) || !x.g.at.has(k)) { delete t.control[k]; moved = true }
  // Armies of states long at peace are not followed any more.
  for (const f of Object.values(t.forces)) if (f.id !== t.home && !x.foes.get(f.id)?.size && f.exhaustion < 1 && f.dead > 0 && !t.wars.some((w) => w.end > t.day - 1080 && [...w.a, ...w.b].includes(f.id))) {
    t.units = t.units.filter((u) => u.owner !== f.id); t.commanders = t.commanders.filter((c) => c.owner !== f.id); delete t.forces[f.id]; moved = true
  }
  const ended = t.wars.filter((w) => w.status === 'ended')
  if (ended.length > 40) t.wars = t.wars.filter((w) => w.status !== 'ended' || ended.indexOf(w) < 40)
  if (moved) { x.units.clear(); for (const u of t.units) { const i = x.g.at.get(u.at); if (i != null) { const l = x.units.get(i); if (l) l.push(u); else x.units.set(i, [u]) } } sides(t, x) }
}
/** Stop all wars at once, for a game that switches the system off. */
export function close(t: Theatre, e: Env): StepResult {
  const out: WarEvent[] = [], change: Change = { owners: {}, size: 1 }
  for (const w of t.wars) if (w.status !== 'ended') settle(t, e, w, noTerms(), out, change)
  delete e.w.strain
  delete e.w.engaged
  t.fronts = []
  return { events: out, owners: {}, size: 1 }
}
export { enlist, tell }
