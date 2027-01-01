import { clamp } from '../simulation-math'
import { createTheatre } from './state'
import { noTerms } from './peace'
import type { Battle, Commander, Force, Front, Id, Terms, Theatre, Unit, War, WarEvent } from './types'

type Raw = Record<string, unknown>
const obj = (v: unknown): Raw => (v && typeof v === 'object' && !Array.isArray(v) ? v as Raw : {})
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])
const str = (v: unknown, max = 120) => (typeof v === 'string' ? v.slice(0, max) : '')
const num = (v: unknown, d: number, a = 0, b = 1e12) => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, a, b) : d)
const pick = <T extends string>(v: unknown, list: readonly T[], d: T): T => (list.includes(v as T) ? v as T : d)
const ids = (v: unknown) => [...new Set(arr(v).filter((k): k is string => typeof k === 'string' && !!k))]
const table = <T>(v: unknown, read: (x: unknown) => T | null) => Object.fromEntries(Object.entries(obj(v)).flatMap(([k, x]) => { const y = read(x); return y == null ? [] : [[k, y] as [string, T]] }))
const share = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, 0, 1) : null)

export const cleanTerms = (v: unknown): Terms => {
  const s = obj(v)
  return { ...noTerms(), cede: table(s.cede, (x) => str(x) || null), payer: str(s.payer), percent: num(s.percent, 0, 0, 10), months: num(s.months, 0, 0, 600), regime: str(s.regime), disarm: str(s.disarm), subject: str(s.subject) }
}
function unit(v: unknown): Unit | null {
  const s = obj(v), id = str(s.id), full = num(s.full, 0)
  if (!/^u[0-9a-z]+$/.test(id) || !str(s.owner) || !str(s.at) || !(full > 0)) return null
  return {
    id, owner: str(s.owner), type: str(s.type), name: str(s.name, 60), at: str(s.at), sea: s.sea === true, men: num(s.men, 0, 0, full), full,
    gear: num(s.gear, 0.5, 0, 1.2), training: num(s.training, 30, 0, 100), morale: num(s.morale, 50, 0, 100), org: num(s.org, 50, 0, 100), supply: num(s.supply, 1, 0, 1),
    dug: num(s.dug, 0, 0, 1), path: arr(s.path).filter((k): k is string => typeof k === 'string').slice(0, 400), progress: num(s.progress, 0, 0, 1e4), auto: s.auto !== false,
    front: str(s.front), commander: str(s.commander), orders: pick(s.orders, ['hold', 'move', 'attack', 'retreat', 'patrol'] as const, 'hold'),
  }
}
function force(id: Id, v: unknown): Force {
  const s = obj(v), n = (k: string, d: number, a = 0, b = 1e12) => num(s[k], d, a, b)
  return {
    id, people: n('people', 1e6, 1), pool: n('pool', 0), reserve: n('reserve', 0), kit: n('kit', 0), level: Math.round(n('level', 0, 0, 3)), target: Math.round(n('target', 0, 0, 3)),
    economy: pick(s.economy, ['civil', 'partial', 'total'] as const, 'civil'), ration: Math.round(n('ration', 0, 0, 3)), posture: pick(s.posture, ['defend', 'balance', 'attack'] as const, 'balance'),
    rule: pick(s.rule, ['lenient', 'military', 'exploit'] as const, 'military'), rebuild: n('rebuild', 0.5, 0, 1), convoy: n('convoy', 60, 0, 100), support: n('support', 50, 0, 100), exhaustion: n('exhaustion', 0, 0, 100),
    legitimacy: n('legitimacy', 50, 0, 100), rally: n('rally', 0, 0, 60), loyalty: n('loyalty', 50, 0, 100), influence: n('influence', 20, 0, 100), graft: n('graft', 0.1, 0, 1),
    dead: n('dead', 0), wounded: n('wounded', 0), captured: n('captured', 0), month: n('month', 0), last: n('last', 0), hidden: n('hidden', 0), cost: n('cost', 2, 0, 100), budget: n('budget', 2, 0, 100),
    debt: n('debt', 0, 0, 1000), due: n('due', 0, -100, 1000), refugees: n('refugees', 0), hosted: n('hosted', 0), food: n('food', 1, 0, 1), fuel: n('fuel', 1, 0, 1), arms: n('arms', 1, 0, 1), orders: table(s.orders, (x) => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? x : null)), audited: n('audited', 0, 0, 1e4), disarmed: n('disarmed', 0, 0, 1e4),
  }
}
/** Read an untrusted save. Damaged rows drop out and gaps take defaults. */
export function restore(value: unknown, seed = 1, home: Id = ''): Theatre {
  const s = obj(value), t = createTheatre(num(s.seed, seed, -2147483648, 2147483647), str(s.home) || home, num(s.people, 1e6, 1))
  if (s.version !== 1) return t
  const whole = (k: string) => Math.floor(num(s[k], 0))
  t.draws = whole('draws'); t.serial = whole('serial'); t.day = whole('day')
  t.control = table(s.control, (x) => str(x) || null)
  t.damage = table(s.damage, share)
  t.unrest = table(s.unrest, (x) => (typeof x === 'number' && Number.isFinite(x) ? clamp(x, 0, 100) : null))
  t.claims = table(s.claims, (x) => { const l = ids(x); return l.length ? l : null })
  t.depots = ids(s.depots); t.grants = ids(s.grants)
  const seen = new Set<string>()
  t.units = arr(s.units).map(unit).filter((u): u is Unit => !!u && !seen.has(u.id) && !!seen.add(u.id))
  t.commanders = arr(s.commanders).map(obj).filter((c) => str(c.id) && str(c.owner)).map((c): Commander => ({
    id: str(c.id), owner: str(c.owner), name: str(c.name, 60), skill: num(c.skill, 50, 0, 100), loyalty: num(c.loyalty, 50, 0, 100), ambition: num(c.ambition, 40, 0, 100), source: str(c.source) }))
  for (const [id, f] of Object.entries(obj(s.forces))) if (id) t.forces[id] = force(id, f)
  t.wars = arr(s.wars).map(obj).filter((w) => str(w.id) && ids(w.a).length && ids(w.b).length).map((w): War => {
    const offer = obj(w.offer), deal = obj(w.deal), a = ids(w.a)
    return {
      id: str(w.id), start: num(w.start, 0), month: num(w.month, 0), a, b: ids(w.b).filter((k) => !a.includes(k)), cause: pick(w.cause, ['claim', 'attack', 'treaty', 'incident', 'rights', 'ally', 'none'] as const, 'none'),
      goal: pick(w.goal, ['territory', 'punish', 'regime', 'defense'] as const, 'punish'), legitimacy: num(w.legitimacy, 40, 0, 100), status: pick(w.status, ['active', 'truce', 'ended'] as const, 'active'),
      until: num(w.until, 0), score: num(w.score, 0, -100, 100), history: arr(w.history).filter((h): h is [number, number] => Array.isArray(h) && h.length === 2 && h.every(Number.isFinite)).slice(-120),
      offer: w.offer ? { by: pick(offer.by, ['a', 'b'] as const, 'b'), terms: cleanTerms(offer.terms), day: num(offer.day, 0) } : null,
      deal: w.deal ? { treaty: str(deal.treaty), terms: cleanTerms(deal.terms), day: num(deal.day, 0) } : null,
      result: pick(w.result, ['', 'a', 'b', 'white'] as const, ''), end: num(w.end, 0), vote: num(w.vote, 0),
    }
  }).filter((w) => w.b.length)
  for (const w of t.wars) if (!w.history.length) w.history.push([w.start, 0])
  t.fronts = arr(s.fronts).map(obj).filter((f) => str(f.id) && arr(f.cells).length === 2).map((f): Front => ({
    id: str(f.id), a: str(f.a), b: str(f.b), cells: [ids(arr(f.cells)[0]), ids(arr(f.cells)[1])],
    plan: table(f.plan, (x) => ({ mode: pick(obj(x).mode, ['', 'attack', 'hold', 'withdraw'] as const, ''), weight: num(obj(x).weight, 1, 0, 5) })),
  }))
  t.battles = arr(s.battles).map(obj).filter((b) => str(b.id) && t.wars.some((w) => w.id === b.war)).map((b): Battle => ({
    id: str(b.id), war: str(b.war), at: str(b.at), from: ids(b.from), side: pick(b.side, ['a', 'b'] as const, 'a'), start: num(b.start, 0), progress: num(b.progress, 0, -100, 100),
    drift: num(b.drift, 0, -5, 5), losses: [num(arr(b.losses)[0], 0), num(arr(b.losses)[1], 0)], ratio: num(b.ratio, 0, -20, 20) }))
  t.calls = arr(s.calls).map(obj).filter((c) => str(c.war)).map((c) => ({ war: str(c.war), by: str(c.by), side: pick(c.side, ['a', 'b'] as const, 'b'), until: num(c.until, 0) }))
  t.payments = arr(s.payments).map(obj).filter((p) => str(p.from) && str(p.to)).map((p) => ({ from: str(p.from), to: str(p.to), percent: num(p.percent, 0, 0, 20), until: num(p.until, 0) }))
  t.barred = ids(s.barred)
  t.log = arr(s.log).map(obj).filter((e) => str(e.kind)).slice(0, 420).map((e): WarEvent => ({
    day: num(e.day, 0), kind: str(e.kind, 40), a: str(e.a), b: str(e.b), ...(e.at ? { at: str(e.at) } : {}), ...(Number.isFinite(e.n) ? { n: e.n as number } : {}), ...(e.ref ? { ref: str(e.ref) } : {}), ...(e.detail ? { detail: str(e.detail) } : {}) }))
  return t
}
export const saved = (t: Theatre): Record<string, unknown> => JSON.parse(JSON.stringify(t))
