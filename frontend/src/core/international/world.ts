import { clamp } from '../simulation-math'
import { samples } from '../state-samples'
import { appraise, advanceTreaties, enforceTreaties, inForce, pending, propose, treatyKinds } from './treaties'
import { advanceDependencies, kinds, link, linkError, linkOf, lordOf, right } from './dependency'
import { advanceOrganizations, joinError, membershipsOf, motion } from './organizations'
import { advanceSanctions, impose, politicalEffect } from './sanctions'
import { cleanInputs, complement, conditions, dependence, openMarket, advanceTrade, setSize } from './trade'
import { defaultGoods, defaultInputs } from './goods'
import {
  closeness, emit, limits, neutral, country as makeCountry, draw, key, might, relationKeys, trait,
} from './state'
import { actions, note, obstacle, perform, relation, salient, settle, shift, status, target, touch, type ActionId } from './diplomacy'
import {
  clauseIds, measureIds, rightIds,
  type Country, type Dependency, type Good, type Id, type Market, type Matrix, type Measure, type Organization,
  type Profile, type Relation, type Resolution, type Sanction, type Trait, type Treaty, type World, type WorldEvent,
} from './types'

type Raw = Record<string, unknown>
const obj = (v: unknown): Raw => (v && typeof v === 'object' && !Array.isArray(v) ? v as Raw : {})
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])
const str = (v: unknown, max = 200) => (typeof v === 'string' ? v.slice(0, max) : '')
const num = (v: unknown, d: number, a = -1e9, b = 1e9) =>
  typeof v === 'number' && Number.isFinite(v) ? clamp(v, a, b) : d
const noMarket = (): Market => ({ cells: {}, reports: {}, flows: {}, base: {}, level: {} })

export interface Setup {
  seed: number
  home: Id
  countries: (Partial<Country> & { id: Id })[]
  goods?: Good[]
  inputs?: Matrix
  /** Draw missing traits from the seed instead of leaving the neutral value. */
  estimate?: boolean
}
export function createWorld(input: Setup): World {
  const w: World = {
    version: 1, seed: Math.floor(num(input.seed, 1)) | 0, draws: 0, serial: 0, month: 0, home: input.home,
    countries: {}, relations: {}, treaties: [], dependencies: [], organizations: [], sanctions: [],
    goods: structuredClone(input.goods ?? defaultGoods), inputs: structuredClone(input.inputs ?? defaultInputs),
    market: noMarket(), log: [], synced: {},
  }
  for (const c of input.countries) if (c.id) w.countries[c.id] = makeCountry(c.id, c)
  if (input.estimate) fillProfiles(w, Object.keys(w.countries))
  openMarket(w)
  return w
}

/** Seeded values for a scenario that gives only size and bloc. Members of a
 *  bloc share a drawn center, so blocs differ without naming any country. */
export function fillProfiles(w: World, ids: Id[]) {
  const centers: Record<string, { democracy: number; ideology: number }> = {}
  for (const c of Object.values(w.countries)) if (c.bloc && !ids.includes(c.id))
    centers[c.bloc] ??= { democracy: trait(c, 'democracy'), ideology: trait(c, 'ideology') }
  const spread = () => (draw(w) + draw(w) + draw(w) - 1.5) / 0.5
  for (const id of ids) {
    const c = w.countries[id], p = c.profile, z = spread()
    const center = c.bloc ? centers[c.bloc] ??= { democracy: 50 + spread() * 24, ideology: spread() * 38 } : { democracy: 50, ideology: 0 }
    const set = (k: Trait, v: number) => {
      if (p[k] != null) return
      p[k] = Math.round(clamp(v, ...limits[k]) * 10) / 10
      c.estimated.push(k)
    }
    set('democracy', center.democracy + spread() * (c.bloc ? 9 : 24))
    set('ideology', center.ideology + spread() * (c.bloc ? 12 : 34))
    // Income and agriculture slopes and spreads: 171 countries, tools/check-world.py.
    set('percapita', 46 + 6 * Math.log(p.gdp / 40) + z * 24)
    const rich = trait(c, 'percapita')
    set('population', p.gdp / Math.exp((rich - 50) / 24))
    set('manuf', samples.center[3] + spread() * samples.scale[3])
    set('agri', (samples.center[4] + spread() * samples.scale[4] * 0.6) * Math.exp((50 - rich) / 23))
    set('resources', 45 + spread() * 24)
    set('stability', 45 + (rich - 50) * 0.3 + spread() * 11)
    set('military', 48 + spread() * 14)
    set('infra', 50 + (rich - 50) * 0.6 + spread() * 7)
    set('openness', 50 + spread() * 13)
    c.rest = { approval: trait(c, 'approval'), stability: trait(c, 'stability') }
  }
}

// ----- scenario rows -----
export interface Row { id: string | number; score?: number; bloc?: string; relation?: string; self?: boolean }
/** An index: the score is proportional to the square root of output. */
export const sizeOf = (score: number) => clamp((score / 10) ** 2, 0.05, 1e6)
const manualOf = (v: string): Relation['manual'] | null =>
  v === 'ally' || v === 'hostile' || v === 'war' || v === 'neutral' || v === '' ? v : null

export function setManual(w: World, a: Id, b: Id, manual: Relation['manual']) {
  if (a === b || !w.countries[a] || !w.countries[b]) return false
  for (const [x, y] of [[a, b], [b, a]]) {
    const r = touch(w, x, y)
    r.manual = manual
    if (manual === 'war') { r.severed = true; r.embassy = false; shift(w, x, y, { tension: 60, affinity: -50, trust: -30 }) }
    if (manual === 'hostile') shift(w, x, y, { tension: 28, affinity: -35, trust: -15 })
    if (manual === 'ally') { r.severed = false; r.recognized = true; shift(w, x, y, { tension: -20, affinity: 35, trust: 22 }) }
  }
  if (manual === 'war') for (const t of inForce(w, a, b)) if (t.parties.length === 2 && !t.clauses.includes('peace')) {
    t.stage = 'terminated'
    t.history.push({ month: w.month, kind: 'terminated', by: a, detail: 'war' })
  }
  return true
}
/** Bring the world in line with the ranking list. Only edits since the last
 *  call are applied, so changes made during play are not overwritten. */
export function syncRows(w: World, rows: Row[]) {
  const list = rows.filter((r) => r && r.id != null)
  const ids = new Set(list.map((r) => String(r.id)))
  let changed = false
  const home = String(list.find((r) => r.self)?.id ?? '')
  if (home && home !== w.home) {
    if (!w.countries[home] && w.countries[w.home] && !ids.has(w.home)) renameId(w, w.home, home)
    w.home = home; changed = true
  }
  const fresh: Id[] = []
  for (const r of list) {
    const id = String(r.id), score = num(Number(r.score), 0, 0, 1e5), bloc = str(r.bloc)
    const old = w.synced[id], c = w.countries[id]
    if (!c) {
      w.countries[id] = makeCountry(id, { bloc, profile: { gdp: sizeOf(score) } as Profile })
      fresh.push(id)
    } else if (old && old.score !== score && id !== w.home) {
      setSize(w, id, clamp(c.profile.gdp * sizeOf(score) / sizeOf(old.score), ...limits.gdp))
      changed = true
    }
    if (w.countries[id].bloc !== bloc) { w.countries[id].bloc = bloc; changed = true }
  }
  for (const id of Object.keys(w.countries)) if (!ids.has(id) && id !== w.home) { removeCountry(w, id); changed = true }
  if (fresh.length) { fillProfiles(w, fresh); changed = true }
  for (const r of list) {
    const id = String(r.id), now = str(r.relation), old = w.synced[id]?.relation ?? ''
    w.synced[id] = { score: num(Number(r.score), 0, 0, 1e5), relation: now, bloc: str(r.bloc) }
    if (id === w.home || now === old) continue
    changed = true
    for (const d of w.dependencies.filter((d) => d.source === 'ranking' && [d.lord, d.subject].includes(id) && [d.lord, d.subject].includes(w.home)))
      w.dependencies = w.dependencies.filter((x) => x !== d)
    if (now === 'overlord') link(w, id, w.home, 'dependent', { source: 'ranking', since: w.month })
    else if (now === 'subject') link(w, w.home, id, 'dependent', { source: 'ranking', since: w.month })
    else { const m = manualOf(now); if (m != null) setManual(w, w.home, id, m) }
  }
  for (const id of Object.keys(w.synced)) if (!ids.has(id)) delete w.synced[id]
  return changed
}
/** Rows for the systems that read bilateral labels. The input is not changed. */
export function labelledRows<T extends Row>(w: World, rows: T[]): (T & { memberships?: string })[] {
  return rows.map((r) => {
    const id = String(r.id)
    if (!w.countries[id]) return r
    if (id === w.home) {
      const text = str((r as Raw).memberships, 4000), names = membershipsOf(w, id).map((o) => o.name || o.kind)
      return names.length ? { ...r, memberships: [text, ...names].filter(Boolean).join('\n') } : r
    }
    const s = status(w, w.home, id)
    const investor = (r as Raw).investor === true || dependence(w, w.home, id) >= 30
    return s === (r.relation ?? '') && investor === ((r as Raw).investor === true) ? r : { ...r, relation: s, investor }
  })
}

// ----- references -----
export function removeCountry(w: World, id: Id) {
  delete w.countries[id]
  delete w.synced[id]
  for (const k of relationKeys(w, id)) delete w.relations[k]
  for (const c of Object.values(w.countries)) c.neighbors = c.neighbors.filter((n) => n !== id)
  w.dependencies = w.dependencies.filter((d) => d.lord !== id && d.subject !== id)
  w.treaties = w.treaties.filter((t) => {
    if (!t.parties.includes(id)) return true
    t.parties = t.parties.filter((p) => p !== id)
    delete t.signed[id]; delete t.ratified[id]; delete t.origin[id]
    if (t.proposer === id) t.proposer = t.parties[0] ?? ''
    if (t.breach?.by === id) { t.breach = null; if (t.stage === 'breached') t.stage = 'force' }
    if (t.supply && (t.supply.from === id || t.supply.to === id)) {
      t.supply = null
      t.clauses = t.clauses.filter((c) => c !== 'supply')
    }
    return t.parties.length > 1 && t.clauses.length > 0
  })
  // The withdrawal may have been the last missing ratification.
  enforceTreaties(w)
  for (const o of w.organizations) {
    delete o.members[id]
    o.permanent = o.permanent.filter((x) => x !== id)
    o.rotating = o.rotating.filter((x) => x !== id)
    if (o.chair === id) o.chair = Object.keys(o.members).find((x) => o.members[x].status === 'full') ?? ''
    o.resolutions = o.resolutions.filter((r) => r.proposer !== id && r.target !== id)
    for (const r of o.resolutions) delete r.votes[id]
  }
  w.organizations = w.organizations.filter((o) => Object.keys(o.members).length)
  for (const s of w.sanctions) s.senders = s.senders.filter((x) => x !== id)
  w.sanctions = w.sanctions.filter((s) => s.target !== id && s.senders.length)
  w.log = w.log.filter((e) => e.actor !== id && e.target !== id)
  const { cells, reports, flows, base, level } = w.market
  for (const row of [cells, reports, flows, base, level]) delete row[id]
  // A new object also clears the cached partner totals.
  w.market.flows = Object.fromEntries(Object.entries(flows).map(([k, goods]) => [k,
    Object.fromEntries(Object.entries(goods).map(([g, list]) => [g, list.filter(([x]) => x !== id)]))]))
}
function renameId(w: World, from: Id, to: Id) {
  const swap = (v: unknown): unknown => Array.isArray(v) ? v.map(swap)
    : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) =>
      [k === from ? to : k.includes('>') ? k.split('>').map((p) => (p === from ? to : p)).join('>') : k, swap(x)]))
      : v === from ? to : v
  const { goods, inputs, ...rest } = w
  Object.assign(w, swap(rest), { goods, inputs })
}
/** Full unification. The absorbed state's obligations pass to the successor. */
export function mergeCountries(w: World, from: Id, into: Id) {
  const a = w.countries[from], b = w.countries[into]
  if (!a || !b || from === into) return false
  const size = a.profile.gdp + b.profile.gdp
  for (const k of Object.keys(neutral) as Trait[]) if (k !== 'x' && k !== 'y') {
    if (a.profile[k] == null && b.profile[k] == null) continue
    b.profile[k] = k === 'population' ? clamp(trait(a, k) + trait(b, k), ...limits[k])
      : (trait(a, k) * a.profile.gdp + trait(b, k) * b.profile.gdp) / size
  }
  b.profile.gdp = clamp(size, ...limits.gdp)
  b.neighbors = [...new Set([...a.neighbors, ...b.neighbors])].filter((x) => x !== from && x !== into)
  for (const c of Object.values(w.countries)) if (c.neighbors.includes(from) && c.id !== into)
    c.neighbors = [...new Set(c.neighbors.map((n) => (n === from ? into : n)))]
  const swap = (x: Id) => (x === from ? into : x)
  w.dependencies = w.dependencies.filter((d) => d.subject !== from)
  for (const d of w.dependencies) d.lord = swap(d.lord)
  w.dependencies = w.dependencies.filter((d) => d.lord !== d.subject)
  for (const t of w.treaties) if (t.parties.includes(from) && !t.parties.includes(into)) {
    t.parties = t.parties.map(swap); t.proposer = swap(t.proposer)
    for (const row of [t.signed, t.ratified, t.origin] as Record<Id, unknown>[]) if (from in row) { row[into] = row[from]; delete row[from] }
    if (t.supply) { t.supply.from = swap(t.supply.from); t.supply.to = swap(t.supply.to) }
    if (t.breach) t.breach.by = swap(t.breach.by)
  }
  for (const o of w.organizations) if (o.members[from]) {
    o.members[into] ??= o.members[from]
    o.permanent = [...new Set(o.permanent.map(swap))]
    o.rotating = [...new Set(o.rotating.map(swap))]
    o.chair = swap(o.chair)
  }
  for (const s of w.sanctions) {
    s.senders = [...new Set(s.senders.map(swap))].filter((x) => x !== s.target)
    if (s.target === from) { s.target = into; s.senders = s.senders.filter((x) => x !== into) }
  }
  w.sanctions = w.sanctions.filter((s) => s.senders.length)
  const { cells, base } = w.market
  if (cells[from] && cells[into]) for (const g of w.goods) {
    const x = cells[from][g.id], y = cells[into][g.id]
    if (!x || !y) continue
    y.price = (x.price * x.cap + y.price * y.cap) / (x.cap + y.cap || 1)
    y.cap += x.cap; y.stock += x.stock; y.orders += x.orders
  }
  if (base[from] && base[into]) {
    const share = base[from].gdp / (base[from].gdp + base[into].gdp)
    base[into].prices += (base[from].prices - base[into].prices) * share
    for (const k of ['output', 'gdp', 'exports', 'imports'] as const) base[into][k] += base[from][k]
  }
  removeCountry(w, from)
  // Lords merged into their own chain could close a loop.
  for (const d of [...w.dependencies]) {
    w.dependencies = w.dependencies.filter((x) => x !== d)
    if (!linkError(w, d.lord, d.subject)) w.dependencies.push(d)
  }
  return true
}

// ----- goods -----
export function cleanGood(input: Partial<Good> & { id: Id }): Good {
  const base = defaultGoods.find((g) => g.id === input.id)
  const v = { ...base, ...input }
  return {
    id: str(input.id, 40), name: str(v.name, 60), final: num(v.final, 1, 0, 1000), elasticity: num(v.elasticity, 0.5, 0, 4),
    bulk: num(v.bulk, 1, 0, 4), tradable: num(v.tradable, 0.9, 0, 1), storable: v.storable !== false,
    loss: v.storable === false ? 1 : num(v.loss, 0.002, 0, 1), strategic: !!v.strategic, essential: !!v.essential,
    specific: num(v.specific, 0.5, 0, 1),
    source: ['agri', 'resources', 'manuf', 'tech', 'services'].includes(v.source as string) ? v.source! : 'manuf',
  }
}
/** Editing the list restarts the market, because old totals no longer match. */
export function setGoods(w: World, goods: Good[], inputs: Matrix) {
  const list = goods.filter((g, i) => g.id && goods.findIndex((x) => x.id === g.id) === i).map(cleanGood)
  if (!list.length || !list.some((g) => g.final > 0)) return false
  const ids = new Set(list.map((g) => g.id))
  w.goods = list
  w.inputs = cleanInputs(list, inputs)
  for (const t of w.treaties) if (t.supply && !ids.has(t.supply.good)) { t.supply = null; t.clauses = t.clauses.filter((c) => c !== 'supply') }
  w.treaties = w.treaties.filter((t) => t.clauses.length)
  for (const d of w.dependencies) if (d.supply && !ids.has(d.supply.good)) d.supply = null
  for (const s of w.sanctions) s.measures = s.measures.filter((m) => !m.good || ids.has(m.good))
  w.sanctions = w.sanctions.filter((s) => s.measures.length)
  for (const c of Object.values(w.countries)) for (const row of [c.capacity, c.reserve])
    for (const k of Object.keys(row)) if (!ids.has(k)) delete row[k]
  openMarket(w)
  return true
}

// ----- monthly step -----
export interface Options {
  /** Whether the engine decides for this country. */
  auto: (id: Id) => boolean
  growth?: number
  /** Trade can be skipped by tests that only follow diplomacy. */
  trade?: boolean
}
/** Everyday choices the engine may make for a player who delegated them. */
const routine: ActionId[] = ['improve', 'summit', 'embassy', 'relief', 'protest', 'support', 'establish']

function drift(w: World) {
  for (const c of Object.values(w.countries)) if (c.id !== w.home) {
    const p = c.profile, s = conditions(w, c.id)
    const pressure = politicalEffect(w, c.id, s.hardship)
    p.approval = clamp(trait(c, 'approval') + (c.rest.approval - trait(c, 'approval')) * 0.04 +
      clamp(s.output * 0.03 - s.prices * 0.02, -1.5, 0.6) + clamp(pressure.net * 0.5, -1.5, 1))
    p.stability = clamp(trait(c, 'stability') + (c.rest.stability - trait(c, 'stability')) * 0.03 +
      (trait(c, 'approval') - c.rest.approval) * 0.01)
  }
}
/** Unplanned friction. Its rate follows the tension the two states support. */
function incidents(w: World, out: WorldEvent[]) {
  for (const id of Object.keys(w.countries)) {
    if (draw(w) > 0.06) continue
    const near = salient(w, id, 6)
    const b = near[Math.floor(draw(w) * near.length)]
    if (!b || lordOf(w, id) === b || lordOf(w, b) === id) continue
    const t = target(w, id, b), r = relation(w, id, b)
    const risk = 0.1 + t.threat / 130 + (100 - closeness(w.countries[id], w.countries[b])) / 160 +
      complementarity(w, id, b) - (inForce(w, id, b).length ? 0.25 : 0) - r.trust / 250
    if (draw(w) > risk) continue
    const near2 = w.countries[id].neighbors.includes(b)
    const kindsOf = near2 ? ['border', 'spy', 'trade', 'remarks'] : ['spy', 'trade', 'remarks']
    const detail = kindsOf[Math.floor(draw(w) * kindsOf.length)], size = 14 + draw(w) * 26
    for (const [x, y] of [[id, b], [b, id]])
      shift(w, x, y, { tension: size, affinity: -size * 0.8, trust: -size * 0.35 })
    note(w, id, b, 'incident:' + detail)
    emit(w, { kind: 'incident', how: detail, actor: id, target: b }, out)
  }
}
/** Rival exporters of the same goods quarrel more often. */
const complementarity = (w: World, a: Id, b: Id) => 0.15 * (1 - complement(w, a, b))
interface Choice { value: number; run: () => void }
function decide(w: World, id: Id, limited: boolean, out: WorldEvent[]) {
  const me = w.countries[id], list: Choice[] = [{ value: 1.6, run: () => undefined }]
  for (const b of salient(w, id, 6)) {
    const r = relation(w, id, b), you = w.countries[b], need = dependence(w, id, b)
    const strength = might(me) / (might(me) + might(you))
    const act = (k: ActionId, value: number, third?: Id) => {
      if (value > 0 && (!limited || routine.includes(k)) && !obstacle(w, k, id, b, third))
        list.push({ value, run: () => perform(w, k, id, b, third, out) })
    }
    act('improve', (r.tension - 18) / 25 + need / 35 - Math.max(0, -r.affinity - 40) / 30)
    act('summit', 0.2 + r.trust / 90 + r.affinity / 90 + need / 60)
    act('embassy', 0.9 + r.affinity / 50)
    act('establish', 0.5 + r.affinity / 60 + need / 40)
    act('protest', (r.tension - 25) / 30 - r.affinity / 80)
    act('support', r.affinity / 45 - 0.3)
    act('relief', (45 - trait(you, 'stability')) / 14 + r.affinity / 80)
    act('aid', (trait(me, 'percapita') - trait(you, 'percapita')) / 28 + r.affinity / 70 - 0.7)
    act('arms', r.affinity / 50 + trait(me, 'military') / 80 - 1)
    act('sever', (-r.affinity - 62) / 14 + (r.tension - 68) / 18)
    act('ultimatum', (r.tension - 62) / 18 + (strength - 0.62) * 4 - trait(me, 'democracy') / 120)
    act('recognize', r.affinity / 25 + 0.2)
    const third = me.neighbors.find((x) => x !== b && w.countries[x] && (w.relations[key(b, x)]?.tension ?? 0) > 38)
    if (third) act('mediate', r.trust / 60 + relation(w, id, third).trust / 60 - 0.8, third)
    if (limited) continue
    if (right(w, id, 'treaty') >= 40 && !w.treaties.some((t) => pending(t) && t.parties.includes(id) && t.parties.includes(b))) {
      const have = new Set(inForce(w, id, b).flatMap((t) => t.clauses))
      const names = r.manual === 'war' ? ['peace'] : Object.keys(treatyKinds).filter((k) => k !== 'custom' && k !== 'peace')
      const kind = names[Math.floor(draw(w) * names.length)]
      const clauses = treatyKinds[kind].clauses
      if (!clauses.every((c) => have.has(c)) && kind !== 'resource') {
        const t = { clauses, parties: [id, b], supply: null, term: treatyKinds[kind].term }
        const mine = appraise(w, t, id).value, theirs = appraise(w, t, b).value
        if (mine > 0.4 && theirs > 0) list.push({ value: 0.6 + Math.min(1.5, mine * 0.5), run: () => propose(w, id, [id, b], kind, {}, out) })
      }
    }
    if (!w.sanctions.some((s) => s.target === b && s.senders.includes(id)) && lordOf(w, id) !== b) {
      const v = (r.tension - 52) / 16 - (r.affinity + 30) / 28 - need / 14 - 0.6
      if (v > 0) list.push({ value: v, run: () => {
        const org = membershipsOf(w, id).find((o) => o.members[id].status === 'full' && Object.keys(o.members).length > 2)
        const measures: Measure[] = [{ type: r.tension > 78 ? 'import' : 'finance', level: 60 }, { type: 'arms', level: 100 }]
        if (!org || !motion(w, org, id, { kind: 'sanction', target: b, measures })) impose(w, [id], b, measures, {}, out)
      } })
    }
  }
  if (!limited && w.organizations.length) {
    const o = w.organizations[Math.floor(draw(w) * w.organizations.length)]
    if (!joinError(w, o, id)) {
      const members = Object.keys(o.members)
      const warm = members.reduce((n, x) => n + relation(w, id, x).affinity, 0) / Math.max(1, members.length)
      list.push({ value: 0.3 + warm / 40, run: () => void motion(w, o, id, { kind: 'admit', target: id }) })
    }
  }
  const options = list.filter((x) => x.value > 0)
  let at = draw(w) * options.reduce((n, x) => n + Math.exp(x.value), 0)
  for (const x of options) if ((at -= Math.exp(x.value)) <= 0) { x.run(); return }
}

export function advance(w: World, options: Options): WorldEvent[] {
  const out: WorldEvent[] = []
  w.month++
  drift(w)
  settle(w)
  incidents(w, out)
  advanceTreaties(w, options.auto, out)
  advanceDependencies(w, out)
  advanceOrganizations(w, options.auto, out)
  advanceSanctions(w, options.auto, (id) => conditions(w, id).hardship, out)
  if (options.trade !== false) advanceTrade(w, options.growth)
  for (const id of Object.keys(w.countries)) if (options.auto(id) && draw(w) < 0.16) decide(w, id, id === w.home, out)
  return out
}

// ----- saves -----
/** Read an untrusted save. Unknown references are dropped, not repaired by guess. */
export function restore(value: unknown): World | null {
  const s = obj(value)
  if (s.version !== 1 || !Object.keys(obj(s.countries)).length) return null
  const w: World = {
    version: 1, seed: Math.floor(num(s.seed, 1)) | 0, draws: Math.floor(num(s.draws, 0, 0)), serial: Math.floor(num(s.serial, 0, 0)),
    month: Math.floor(num(s.month, 0, 0)), home: str(s.home),
    countries: {}, relations: {}, treaties: [], dependencies: [], organizations: [], sanctions: [],
    goods: [], inputs: {}, market: noMarket(), log: [], synced: {},
  }
  for (const [id, c] of Object.entries(obj(s.countries))) w.countries[id] = makeCountry(id, obj(c) as Partial<Country>)
  const known = (v: unknown): v is Id => typeof v === 'string' && !!w.countries[v]
  if (!known(w.home)) w.home = Object.keys(w.countries)[0]
  for (const c of Object.values(w.countries)) c.neighbors = c.neighbors.filter(known)
  const goods = arr(s.goods).map((g) => obj(g)).filter((g) => str(g.id)).map((g) => cleanGood(g as unknown as Good))
  w.goods = goods.some((g) => g.final > 0) ? goods : structuredClone(defaultGoods)
  const inputs = Object.fromEntries(Object.entries(obj(s.inputs)).map(([k, v]) => [k, obj(v) as Record<Id, number>]))
  w.inputs = cleanInputs(w.goods, s.inputs ? inputs : defaultInputs)
  const goodIds = new Set(w.goods.map((g) => g.id))
  const supply = (v: unknown) => {
    const x = obj(v)
    return goodIds.has(str(x.good)) ? { good: str(x.good), share: num(x.share, 10, 1, 60) } : null
  }

  for (const [k, v] of Object.entries(obj(s.relations))) {
    const [a, b] = k.split('>'), r = obj(v)
    if (!known(a) || !known(b) || a === b) continue
    const base = relation(w, a, b)
    w.relations[k] = {
      trust: num(r.trust, base.trust, 0, 100), affinity: num(r.affinity, base.affinity, -100, 100), threat: num(r.threat, base.threat, 0, 100),
      tension: num(r.tension, base.tension, 0, 100), influence: num(r.influence, base.influence, 0, 100), credit: num(r.credit, base.credit, 0, 100),
      recognized: r.recognized !== false, embassy: r.embassy !== false, severed: r.severed === true, manual: manualOf(str(r.manual)) ?? '',
      events: arr(r.events).map(obj).filter((e) => known(e.by)).slice(0, 24).map((e) => ({ month: num(e.month, 0), kind: str(e.kind, 60), by: str(e.by) })),
    }
  }
  for (const v of arr(s.dependencies)) {
    const d = obj(v), lord = str(d.lord), subject = str(d.subject), kind = str(d.kind)
    const rights = obj(d.rights), preset = kinds[kind] ?? kinds.custom
    if (linkError(w, lord, subject) || !str(d.id)) continue
    w.dependencies.push({
      id: str(d.id), lord, subject, kind: kinds[kind] ? kind : 'custom', label: str(d.label, 60),
      rights: Object.fromEntries(rightIds.map((k, i) => [k, num(rights[k], preset[0][i], 0, 100)])) as Dependency['rights'],
      garrison: d.garrison === true, tribute: num(d.tribute, 0, -10, 20), supply: supply(d.supply), war: d.war === true,
      loyal: num(d.loyal, 40, 0, 100), independence: num(d.independence, 25, 0, 100),
      demand: d.demand === 'autonomy' || d.demand === 'independence' ? d.demand : '', since: num(d.since, 0), source: d.source === 'ranking' ? 'ranking' : 'game',
    })
  }
  const stages = ['negotiating', 'agreed', 'ratifying', 'force', 'rejected', 'breached', 'terminated', 'expired']
  const steps = ['executive', 'legislature', 'super', 'referendum', 'head']
  for (const v of arr(s.treaties)) {
    const t = obj(v), parties = [...new Set(arr(t.parties).filter(known))]
    const own = supply(t.supply), route = obj(t.supply)
    const cargo = own && parties.includes(str(route.from)) && parties.includes(str(route.to)) && route.from !== route.to
      ? { from: str(route.from), to: str(route.to), ...own } : null
    const clauses = clauseIds.filter((c) => arr(t.clauses).includes(c) && (c !== 'supply' || cargo))
    if (parties.length < 2 || !clauses.length || !str(t.id) || !stages.includes(str(t.stage))) continue
    const mine = <T>(row: unknown, read: (x: unknown) => T | null) => Object.fromEntries(Object.entries(obj(row))
      .flatMap(([k, x]) => { const y = parties.includes(k) || k.startsWith('end:') ? read(x) : null; return y == null ? [] : [[k, y] as [string, T]] }))
    const breach = obj(t.breach)
    const treaty: Treaty = {
      id: str(t.id), kind: treatyKinds[str(t.kind)] ? str(t.kind) : 'custom', name: str(t.name, 80),
      proposer: parties.includes(str(t.proposer)) ? str(t.proposer) : parties[0], parties, clauses, supply: cargo,
      term: num(t.term, 0, 0, 1200), renewable: t.renewable !== false, stage: str(t.stage) as Treaty['stage'], rounds: num(t.rounds, 0, 0), opened: num(t.opened, 0),
      signed: mine(t.signed, (x) => (x === true ? true : null)),
      ratified: mine(t.ratified, (x) => {
        const r = obj(x), list = arr(r.steps).filter((k) => steps.includes(k as string)) as Treaty['ratified'][string]['steps']
        return { steps: list, done: list.slice(0, arr(r.done).length), result: r.result === 'pass' || r.result === 'fail' ? r.result : '' }
      }),
      since: typeof t.since === 'number' ? t.since : null, until: typeof t.until === 'number' ? t.until : null,
      origin: mine(t.origin, (x) => ({ democracy: num(obj(x).democracy, 50, 0, 100), might: num(obj(x).might, 1, 1e-6) })),
      breach: known(breach.by) ? { by: breach.by, month: num(breach.month, 0) } : null,
      history: arr(t.history).map(obj).filter((h) => known(h.by)).map((h) => ({ month: num(h.month, 0), kind: str(h.kind, 40), by: str(h.by), ...(h.detail ? { detail: str(h.detail, 80) } : {}) })),
    }
    if (treaty.stage === 'breached' && !treaty.breach) treaty.stage = 'terminated'
    if (treaty.stage === 'ratifying' && parties.some((p) => !treaty.ratified[p]?.steps.length)) treaty.stage = 'agreed'
    w.treaties.push(treaty)
  }
  const measures = (v: unknown): Measure[] => arr(v).map(obj).filter((m) => measureIds.includes(m.type as Measure['type']) && (m.type !== 'embargo' || goodIds.has(str(m.good))))
    .map((m) => ({ type: m.type as Measure['type'], level: num(m.level, 50, 1, 100), ...(goodIds.has(str(m.good)) ? { good: str(m.good) } : {}) }))
  for (const v of arr(s.organizations)) {
    const o = obj(v), members: Organization['members'] = {}
    for (const [k, x] of Object.entries(obj(o.members))) if (known(k)) {
      const m = obj(x)
      members[k] = { status: ['full', 'associate', 'observer', 'suspended'].includes(str(m.status)) ? str(m.status) as 'full' : 'full', since: num(m.since, 0), weight: num(m.weight, 1, 0, 1e6) }
    }
    if (!str(o.id) || !Object.keys(members).length) continue
    const join = obj(o.join), own = (x: unknown) => arr(x).filter((k): k is Id => known(k) && !!members[k])
    w.organizations.push({
      id: str(o.id), kind: str(o.kind, 40), name: str(o.name, 80), purpose: str(o.purpose, 500), charter: str(o.charter, 4000), members,
      chair: members[str(o.chair)] ? str(o.chair) : Object.keys(members)[0], permanent: own(o.permanent), rotating: own(o.rotating), veto: o.veto === true,
      weight: ['equal', 'population', 'economy', 'dues', 'custom'].includes(str(o.weight)) ? str(o.weight) as 'equal' : 'equal',
      pass: ['simple', 'super', 'unanimous', 'double'].includes(str(o.pass)) ? str(o.pass) as 'simple' : 'simple',
      threshold: num(o.threshold, 50, 0, 100), people: num(o.people, 65, 0, 100), dues: num(o.dues, 0, 0, 5), budget: num(o.budget, 0, 0),
      policies: clauseIds.filter((c) => arr(o.policies).includes(c)), council: o.council === true,
      join: { democracy: num(join.democracy, 0, 0, 100), trust: num(join.trust, 0, 0, 100) },
      resolutions: arr(o.resolutions).map(obj).filter((r) => str(r.id) && known(r.proposer) && (!r.target || known(r.target))).slice(0, 60).map((r) => ({
        id: str(r.id), kind: str(r.kind, 20) as Resolution['kind'], title: str(r.title, 120), proposer: str(r.proposer), target: str(r.target), value: str(r.value, 40),
        measures: measures(r.measures), month: num(r.month, 0),
        votes: Object.fromEntries(Object.entries(obj(r.votes)).filter(([k, x]) => known(k) && ['yea', 'nay', 'abs'].includes(x as string))) as Resolution['votes'],
        result: r.result && typeof r.result === 'object' ? {
          yea: 0, nay: 0, abs: 0, total: 0, required: 0, countYea: 0, peopleYea: 0, pass: false, ...(r.result as object),
          vetoed: arr(obj(r.result).vetoed).filter(known),
        } : null,
      })),
    })
  }
  for (const v of arr(s.sanctions)) {
    const x = obj(v), target = str(x.target), senders = [...new Set(arr(x.senders).filter(known))].filter((k) => k !== target), list = measures(x.measures)
    if (!str(x.id) || !known(target) || !senders.length || !list.length) continue
    w.sanctions.push({
      id: str(x.id), target, senders, measures: list, since: num(x.since, 0), until: typeof x.until === 'number' ? x.until : null, reason: str(x.reason, 200),
      org: w.organizations.some((o) => o.id === x.org) ? str(x.org) : '',
    } satisfies Sanction)
  }
  for (const [id, v] of Object.entries(obj(s.synced))) if (known(id)) {
    const x = obj(v)
    w.synced[id] = { score: num(x.score, 0, 0, 1e5), relation: str(x.relation), bloc: str(x.bloc) }
  }
  w.log = arr(s.log).map(obj).filter((e) => known(e.actor) && known(e.target)).slice(0, 460) as unknown as WorldEvent[]
  w.market = readMarket(w, s.market)
  if (!Object.keys(w.market.cells).length) openMarket(w)
  return w
}
const cellKeys = ['cap', 'stock', 'price', 'orders'] as const
const reportKeys = ['start', 'made', 'imports', 'used', 'exports', 'loss', 'end', 'need', 'unmet', 'planned', 'buy'] as const
function readMarket(w: World, value: unknown): Market {
  const m = obj(value), out = noMarket()
  const fine = (v: unknown, keys: string[]) => keys.every((k) => typeof obj(v)[k] === 'number' && Number.isFinite(obj(v)[k]) && (obj(v)[k] as number) >= 0)
  const open = <T,>(v: unknown, keys: readonly string[]) => {
    const list = Array.isArray(v) && v.length === keys.length ? v : []
    return list.length && list.every((x) => typeof x === 'number' && Number.isFinite(x) && x >= 0)
      ? Object.fromEntries(keys.map((k, i) => [k, list[i]])) as T : null
  }
  for (const id of Object.keys(w.countries)) {
    const row = obj(obj(m.cells)[id]), base = obj(m.base)[id], rep = obj(obj(m.reports)[id]), flow = obj(obj(m.flows)[id])
    // A partly damaged market is rebuilt as a whole so that stocks stay consistent.
    if (!w.goods.every((g) => open(row[g.id], cellKeys)) || !fine(base, ['output', 'prices', 'gdp', 'exports', 'imports'])) return noMarket()
    out.cells[id] = Object.fromEntries(w.goods.map((g) => [g.id, open<Market['cells'][string][string]>(row[g.id], cellKeys)!]))
    out.base[id] = { ...(base as Market['base'][string]) }
    out.reports[id] = Object.fromEntries(w.goods.flatMap((g) => {
      const r = open<Market['reports'][string][string]>(rep[g.id], reportKeys)
      return r ? [[g.id, r]] : []
    }))
    out.level[id] = num(obj(m.level)[id], 1, 0.2, 5)
    out.flows[id] = Object.fromEntries(w.goods.flatMap((g) => {
      const list = arr(flow[g.id]).filter((x): x is [Id, number] => Array.isArray(x) && !!w.countries[x[0]] && x[0] !== id && num(x[1], -1) > 0)
      return list.length ? [[g.id, list.map(([k, q]) => [k, q] as [Id, number])]] : []
    }))
  }
  return out
}
/** Short decimals keep saves small. The rounding error is below 0.01%. */
export function saved(w: World): Record<string, unknown> {
  const pack = (rows: Record<Id, Record<Id, object>>, keys: readonly string[]) => Object.fromEntries(Object.entries(rows).map(([id, row]) =>
    [id, Object.fromEntries(Object.entries(row).map(([g, v]) => [g, keys.map((k) => (v as Record<string, number>)[k])]))]))
  const { strain: _, engaged: __, ...kept } = w
  const market = { ...w.market, cells: pack(w.market.cells, cellKeys), reports: pack(w.market.reports, reportKeys) }
  return JSON.parse(JSON.stringify({ ...kept, market }, (_k, v) => (typeof v === 'number' && !Number.isInteger(v) ? Number(v.toPrecision(7)) : v)))
}
export { actions, complement, linkOf }
