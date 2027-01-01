import { clamp } from '../simulation-math'
import { adjacent, distance, trait } from './state'
import { barrier, sanctionIndex } from './sanctions'
import type { Cell, Good, Id, Market, Matrix, Report, Sanction, World } from './types'

// Medians of structural gravity estimates in Head & Mayer (2014), Tables 4–5.
// The EU-15 hold-out check is in tools/check-gravity.py.
export const gravity = {
  distance: -1.14, contiguity: 0.52, colonial: 0.84, agreement: 0.28,
  currency: 0.98, home: 1.55, price: -5.03,
}
const passes = 4
const total = (row: Record<string, number>) => Object.values(row).reduce((n, v) => n + v, 0)

/** Material shares above 0.9 would make the economy consume itself. */
export function cleanInputs(goods: Good[], inputs: Matrix): Matrix {
  const ids = new Set(goods.map((g) => g.id))
  const out: Matrix = {}
  for (const g of goods) {
    const row = Object.fromEntries(Object.entries(inputs[g.id] ?? {})
      .filter(([k, v]) => ids.has(k) && Number.isFinite(v) && v > 0).map(([k, v]) => [k, Math.min(0.9, v)]))
    const all = total(row)
    if (all > 0.9) for (const k of Object.keys(row)) row[k] *= 0.9 / all
    if (Object.keys(row).length) out[g.id] = row
  }
  return out
}
/** Gross output needed for a final demand, summed over a fixed number of rounds. */
export function requirements(goods: Good[], inputs: Matrix, demand: Record<Id, number>, rounds = 60) {
  const all: Record<Id, number> = {}
  let layer: Record<Id, number> = Object.fromEntries(goods.map((g) => [g.id, demand[g.id] ?? 0]))
  for (let i = 0; i < rounds; i++) {
    const next: Record<Id, number> = {}
    for (const g of goods) {
      const q = layer[g.id] ?? 0
      all[g.id] = (all[g.id] ?? 0) + q
      if (q) for (const [k, a] of Object.entries(inputs[g.id] ?? {})) next[k] = (next[k] ?? 0) + a * q
    }
    layer = next
    if (total(layer) < 1e-10) break
  }
  return all
}

interface Contract { from: number; to: number; good: number; share: number }
interface Board {
  ids: Id[]; goods: Good[]; n: number; m: number
  gdp: Float64Array; growth: Float64Array
  cap: Float64Array; stock: Float64Array; price: Float64Array; orders: Float64Array; buy: Float64Array
  reserve: Float64Array; tariff: Float64Array; currency: Float64Array; level: Float64Array; exchange: Float64Array
  final: Float64Array; made: Float64Array
  /** Wartime multipliers on usable capacity and on civilian demand. */
  load: Float64Array; ration: Float64Array
  /** Orders of the armed forces, which draw on stock outside this step. */
  demand: Float64Array
  io: [number, number][][]
  /** Seller-to-buyer geography, one plane per good. Reused between months. */
  land: Float32Array
  tie: Float64Array
  limits: Map<number, { log: number; tariff: number; ban: number }[]>
  contracts: Contract[]
  pair: Float64Array
  /** Deliveries of the current month, one buyer-by-seller plane per good. */
  flows: Float64Array
  reports: Report[]
}
const lands = new WeakMap<World, { sign: string; land: Float32Array }>()
function geography(w: World, ids: Id[], goods: Good[]) {
  const sign = ids.map((id) => { const c = w.countries[id]; return `${id},${c.profile.x},${c.profile.y},${c.neighbors.join('+')}` }).join(';') +
    '|' + goods.map((g) => g.bulk + ',' + g.tradable).join(';')
  const cached = lands.get(w)
  if (cached?.sign === sign) return cached.land
  const n = ids.length, land = new Float32Array(n * n * goods.length)
  for (let b = 0; b < n; b++) for (let s = 0; s < n; s++) {
    if (b === s) continue
    const x = w.countries[ids[b]], y = w.countries[ids[s]]
    const far = Math.log(distance(x, y) / 0.1), near = adjacent(x, y) ? gravity.contiguity : 0
    for (let g = 0; g < goods.length; g++)
      land[(g * n + b) * n + s] = Math.exp(gravity.distance * goods[g].bulk * far + near) * goods[g].tradable
  }
  lands.set(w, { sign, land })
  return land
}
/** Log trade term from agreements, institutions and diplomatic relations. */
function links(w: World, ids: Id[]) {
  const n = ids.length, at = new Map(ids.map((id, i) => [id, i])), tie = new Float64Array(n * n)
  const deal = new Float64Array(n * n), money = new Uint8Array(n * n)
  const pair = (parties: Id[], v: number, currency: boolean) => {
    for (const a of parties) for (const b of parties) {
      const i = at.get(a), j = at.get(b)
      if (i == null || j == null || i === j) continue
      deal[i * n + j] = Math.max(deal[i * n + j], v)
      if (currency) money[i * n + j] = 1
    }
  }
  const depth = (cs: readonly string[]) => cs.includes('free') || cs.includes('customs') || cs.includes('union')
    ? gravity.agreement : cs.includes('tariff') || cs.includes('invest') ? gravity.agreement / 2 : 0
  for (const t of w.treaties) if (t.stage === 'force') pair(t.parties, depth(t.clauses), t.clauses.includes('currency'))
  for (const o of w.organizations) if (o.policies.length)
    pair(Object.keys(o.members).filter((id) => o.members[id].status === 'full'), depth(o.policies), o.policies.includes('currency'))
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (i !== j)
    tie[i * n + j] = deal[i * n + j] + (money[i * n + j] ? gravity.currency : 0) +
      0.15 * (trait(w.countries[ids[i]], 'infra') + trait(w.countries[ids[j]], 'infra') - 100) / 100
  for (const d of w.dependencies) {
    const i = at.get(d.lord), j = at.get(d.subject)
    if (i != null && j != null) { tie[i * n + j] += gravity.colonial; tie[j * n + i] += gravity.colonial }
  }
  for (const [k, r] of Object.entries(w.relations)) {
    const [a, b] = k.split('>'), i = at.get(a), j = at.get(b)
    if (i == null || j == null) continue
    const v = 0.2 * (r.trust - 45) / 50 - (r.severed || !r.recognized ? 0.4 : 0) - (r.manual === 'war' ? 2.5 : 0)
    tie[i * n + j] += v / 2; tie[j * n + i] += v / 2
  }
  return tie
}
function board(w: World, extra: Sanction[] = []): Board {
  const ids = Object.keys(w.countries), goods = w.goods, n = ids.length, m = goods.length
  const at = new Map(ids.map((id, i) => [id, i])), gi = new Map(goods.map((g, i) => [g.id, i]))
  const shares = goods.reduce((v, g) => v + Math.max(0, g.final), 0) || 1
  const make = () => new Float64Array(n * m)
  const b: Board = {
    ids, goods, n, m, gdp: Float64Array.from(ids, (id) => w.countries[id].profile.gdp / 12), growth: new Float64Array(n),
    cap: make(), stock: make(), price: make(), orders: make(), buy: make(), reserve: make(), made: make(),
    tariff: Float64Array.from(ids, (id) => w.countries[id].tariff / 100),
    currency: Float64Array.from(ids, (id) => Math.sqrt(trait(w.countries[id], 'currency') / 100)),
    level: Float64Array.from(ids, (id) => w.market.level[id] ?? 1), exchange: new Float64Array(n),
    final: Float64Array.from(goods, (g) => Math.max(0, g.final) / shares),
    io: goods.map((g) => Object.entries(w.inputs[g.id] ?? {}).flatMap(([k, a]) => gi.has(k) ? [[gi.get(k)!, a] as [number, number]] : [])),
    load: make().fill(1), ration: make().fill(1), demand: make(),
    land: geography(w, ids, goods), tie: links(w, ids), limits: new Map(), contracts: [],
    pair: new Float64Array(n * n), flows: new Float64Array(n * n * m), reports: [],
  }
  ids.forEach((id, i) => goods.forEach((g, k) => {
    const c = w.market.cells[id]?.[g.id], x = i * m + k
    b.cap[x] = c?.cap ?? 0; b.stock[x] = c?.stock ?? 0; b.price[x] = c?.price ?? 1; b.orders[x] = c?.orders ?? 0
    b.buy[x] = w.market.reports[id]?.[g.id]?.buy ?? 1
    b.reserve[x] = w.countries[id].reserve[g.id] ?? 0
  }))
  for (const [id, s] of Object.entries(w.strain ?? {})) {
    const i = at.get(id)
    if (i == null) continue
    goods.forEach((g, k) => { b.load[i * m + k] = s.load * (s.goods[g.id] ?? 1); b.ration[i * m + k] = s.ration[g.id] ?? 1; b.demand[i * m + k] = s.demand[g.id] ?? 0 })
    // A blockade closes the sea. Neighbours still trade over land.
    const cut = Math.log(Math.max(0.01, s.shipping))
    if (cut < 0) for (let j = 0; j < n; j++) if (j !== i && !adjacent(w.countries[id], w.countries[ids[j]])) { b.tie[i * n + j] += cut; b.tie[j * n + i] += cut }
  }
  const index = sanctionIndex(extra.length ? { ...w, sanctions: [...w.sanctions, ...extra] } : w)
  for (const k of Object.keys(index)) {
    const [p, q] = k.split('>'), i = at.get(p), j = at.get(q)
    if (i == null || j == null) continue
    for (const [s, t] of [[i, j], [j, i]]) if (!b.limits.has(t * n + s))
      b.limits.set(t * n + s, goods.map((g) => barrier(w, ids[s], ids[t], g, index)))
  }
  const contract = (from: Id, to: Id, good: Id, share: number) => {
    const f = at.get(from), t = at.get(to), g = gi.get(good)
    if (f != null && t != null && g != null) b.contracts.push({ from: f, to: t, good: g, share: share / 100 })
  }
  for (const t of w.treaties) if (t.stage === 'force' && t.supply) contract(t.supply.from, t.supply.to, t.supply.good, t.supply.share)
  for (const d of w.dependencies) if (d.supply) contract(d.subject, d.lord, d.supply.good, d.supply.share)
  return b
}

/** One month. Goods made now can be sold from the next month, so an input loop
 *  advances one layer per month and always terminates. */
function month(b: Board, invest = 1) {
  const { n, m, goods, io } = b
  for (let i = 0; i < n; i++) b.exchange[i] = b.currency[i] * b.level[i]
  const size = n * m, planned = new Float64Array(size), need = new Float64Array(size)
  const hold = new Float64Array(size), want = new Float64Array(size), left = new Float64Array(size), offer = new Float64Array(size)
  const imports = new Float64Array(size), exports = new Float64Array(size), own = new Float64Array(size), paid = new Float64Array(size)
  const asked = new Float64Array(size)
  for (let x = 0; x < size; x++) {
    const storable = goods[x % m].storable
    const gap = storable ? (b.orders[x] * 2.2 - b.stock[x]) / 4 : 0
    planned[x] = clamp(b.orders[x] * 1.03 + gap + b.demand[x] * 1.5, 0, b.cap[x] * b.load[x])
  }
  for (let i = 0; i < n; i++) for (let g = 0; g < m; g++) {
    const x = i * m + g
    need[x] += b.ration[x] * b.final[g] * b.gdp[i] * Math.pow(clamp(b.buy[x], 0.2, 8), -goods[g].elasticity)
    for (const [k, a] of io[g]) need[i * m + k] += planned[x] * a
  }
  for (let x = 0; x < size; x++) {
    hold[x] = goods[x % m].storable ? b.reserve[x] * need[x] : 0
    want[x] = need[x] + 0.2 * Math.max(0, hold[x] - b.stock[x])
    offer[x] = left[x] = Math.max(0, b.stock[x] - hold[x])
  }
  b.flows.fill(0)
  b.pair.fill(0)
  const send = (s: number, t: number, g: number, q: number) => {
    const from = s * m + g, to = t * m + g
    left[from] -= q; want[to] -= q
    const limit = b.limits.get(t * n + s)?.[g]
    const p = b.price[from] * b.exchange[s]
    if (s === t) { own[to] += q; paid[to] += q * b.price[from] }
    else {
      imports[to] += q; exports[from] += q
      paid[to] += q * p / b.exchange[t] * (1 + b.tariff[t] + (limit?.tariff ?? 0) / 100)
      b.pair[t * n + s] += q
      b.flows[(g * n + t) * n + s] += q
    }
  }
  for (const c of b.contracts) {
    const limit = b.limits.get(c.to * n + c.from)?.[c.good]
    const q = Math.min(left[c.from * m + c.good], c.share * need[c.to * m + c.good]) * (1 - (limit?.ban ?? 0))
    if (q > 0) { send(c.from, c.to, c.good, q); asked[c.from * m + c.good] += q }
  }
  const pull = new Float64Array(n * n), base = new Float64Array(n), ask = new Float64Array(n)
  const reach = b.tie.map(Math.exp)
  const power = b.exchange.map((v) => Math.pow(v, -gravity.price / 2))
  // Suppliers below this share of the largest offer are left out of big worlds.
  const cut = n > 40 ? 0.004 : 0
  for (let g = 0; g < m; g++) {
    const plain = b.tariff.map((v) => Math.pow(1 + v, gravity.price))
    for (let s = 0; s < n; s++) base[s] = b.cap[s * m + g] * Math.pow(Math.max(0.05, b.price[s * m + g] * b.exchange[s]), gravity.price / 2)
    for (let t = 0; t < n; t++) { let best = 0; for (let s = 0; s < n; s++) {
      let v = 0
      if (left[s * m + g] > 0) {
        if (s === t) v = b.cap[s * m + g] * Math.pow(Math.max(0.05, b.price[s * m + g]), gravity.price / 2) * Math.exp(gravity.home)
        else {
          const limit = b.limits.get(t * n + s)?.[g]
          v = base[s] * b.land[(g * n + t) * n + s] * reach[t * n + s]
          // A shipment is priced in the seller's money, so a strong buyer currency pulls imports in.
          v *= power[t]
          if (!limit) v *= plain[t]
          else v *= Math.pow(1 + b.tariff[t] + limit.tariff / 100, gravity.price) * Math.exp(limit.log) * (1 - limit.ban)
        }
      }
      pull[t * n + s] = v
      if (v > best) best = v
    }
    if (cut) for (let s = 0; s < n; s++) if (pull[t * n + s] < best * cut) pull[t * n + s] = 0
    }
    for (let round = 0; round < passes; round++) {
      ask.fill(0)
      const sums = new Float64Array(n)
      for (let t = 0; t < n; t++) {
        if (want[t * m + g] <= 1e-12) continue
        let v = 0
        for (let s = 0; s < n; s++) if (left[s * m + g] > 1e-12) v += pull[t * n + s]
        sums[t] = v
        if (v > 0) for (let s = 0; s < n; s++) if (left[s * m + g] > 1e-12) ask[s] += want[t * m + g] * pull[t * n + s] / v
      }
      if (!round) for (let s = 0; s < n; s++) asked[s * m + g] += ask[s]
      const ration = Float64Array.from(ask, (q, s) => q > 0 ? Math.min(1, left[s * m + g] / q) : 0)
      const open = Uint8Array.from(ask, (_, s) => Number(left[s * m + g] > 1e-12))
      for (let t = 0; t < n; t++) {
        const wish = want[t * m + g]
        if (!sums[t] || wish <= 1e-12) continue
        for (let s = 0; s < n; s++) if (open[s] && pull[t * n + s]) {
          const q = Math.min(left[s * m + g], wish * pull[t * n + s] / sums[t] * ration[s])
          if (q > 1e-12) send(s, t, g, q)
        }
      }
    }
  }
  b.reports = []
  const fill = new Float64Array(size), used = new Float64Array(size), rest = new Float64Array(size)
  for (let x = 0; x < size; x++) {
    const got = own[x] + imports[x]
    // Reserves cover what the market could not supply.
    used[x] = Math.min(need[x], got + Math.max(0, b.stock[x] - own[x] - exports[x]))
    fill[x] = need[x] > 1e-12 ? used[x] / need[x] : 1
    rest[x] = Math.max(0, b.stock[x] + imports[x] - exports[x] - used[x])
    if (got > 1e-12) b.buy[x] = paid[x] / got
  }
  for (let i = 0; i < n; i++) for (let g = 0; g < m; g++) {
    const x = i * m + g
    let run = 1, cost = 1
    for (const [k, a] of io[g]) {
      run = Math.min(run, 1 - goods[k].specific * (1 - fill[i * m + k]))
      cost += a * (b.buy[i * m + k] - 1)
    }
    const made = planned[x] * run, loss = rest[x] * goods[g].loss
    const end = rest[x] - loss + made
    const short = offer[x] > 1e-12 ? clamp(asked[x] / offer[x] - 1, 0, 1.5) : asked[x] > 1e-12 ? 1.5 : 0
    const unmet = 1 - fill[x]
    b.price[x] = clamp(b.price[x] + (cost * (1 + 0.8 * short + unmet) - b.price[x]) * 0.3, 0.3, 8)
    if (!(own[x] + imports[x] > 1e-12)) b.buy[x] = clamp(b.buy[x] + (1 + 2 * unmet - b.buy[x]) * 0.3, 0.3, 8)
    b.orders[x] += (Math.max(asked[x], 0) - b.orders[x]) * 0.5
    // Investment follows use. Natural resources respond more slowly.
    const slow = goods[g].source === 'resources' ? 0.35 : 1
    if (b.cap[x] > 0) b.cap[x] *= 1 + clamp((b.orders[x] / b.cap[x] - 0.9) * 0.05, -0.006, 0.012) * slow * invest + b.growth[i]
    b.made[x] = made
    b.reports.push({ start: b.stock[x], made, imports: imports[x], used: used[x], exports: exports[x], loss, end, need: need[x], unmet: need[x] - used[x], planned: planned[x], buy: b.buy[x] })
    b.stock[x] = end
  }
  rebalance(b)
}
/** Persistent deficits lower the price level and surpluses raise it. */
function rebalance(b: Board, rate = 0.12) {
  let mean = 0, size = 0
  for (let i = 0; i < b.n; i++) {
    let net = 0
    for (let g = 0; g < b.m; g++) { const r = b.reports[i * b.m + g]; net += r.exports - r.imports }
    b.level[i] = clamp(b.level[i] * Math.exp(rate * clamp(net / b.gdp[i], -0.5, 0.5)), 0.2, 5)
    mean += Math.log(b.level[i]) * b.gdp[i]; size += b.gdp[i]
  }
  for (let i = 0; i < b.n; i++) b.level[i] *= Math.exp(-mean / size)
}
const added = (b: Board, g: number) => 1 - b.io[g].reduce((n, [, a]) => n + a, 0)
function summary(b: Board, i: number) {
  let output = 0, prices = 0, exports = 0, imports = 0
  for (let g = 0; g < b.m; g++) {
    const x = i * b.m + g
    output += added(b, g) * b.made[x]; prices += b.final[g] * b.buy[x]
    exports += b.reports[x].exports; imports += b.reports[x].imports
  }
  return { output, prices, exports, imports }
}
function store(w: World, b: Board) {
  const cells: Market['cells'] = {}, reports: Market['reports'] = {}, flows: Market['flows'] = {}
  const top = b.n > 60 ? 4 : b.n > 24 ? 8 : b.n
  const tidy = (v: number) => (v < 1e-9 ? 0 : v)
  b.ids.forEach((id, i) => {
    cells[id] = {}; reports[id] = {}; flows[id] = {}
    b.goods.forEach((g, k) => {
      const x = i * b.m + k
      cells[id][g.id] = { cap: b.cap[x], stock: tidy(b.stock[x]), price: b.price[x], orders: tidy(b.orders[x]) } as Cell
      reports[id][g.id] = b.reports[x]
      const row: [number, number][] = [], at = (k * b.n + i) * b.n
      for (let s = 0; s < b.n; s++) if (b.flows[at + s] > 1e-9) row.push([s, b.flows[at + s]])
      row.sort((p, q) => q[1] - p[1])
      if (row.length > top) row.length = top
      if (row.length) flows[id][g.id] = row.map(([s, q]) => [b.ids[s], q])
    })
  })
  w.market = { ...w.market, cells, reports, flows, level: Object.fromEntries(b.ids.map((id, i) => [id, b.level[i]])) }
}
/** Starting capacity from the state vector, then a settling period. */
export function openMarket(w: World, months = Object.keys(w.countries).length > 60 ? 30 : 60) {
  w.inputs = cleanInputs(w.goods, w.inputs)
  const list = Object.values(w.countries), shares = w.goods.reduce((v, g) => v + Math.max(0, g.final), 0) || 1
  const world = list.reduce((v, c) => v + c.profile.gdp / 12, 0)
  const gross = requirements(w.goods, w.inputs, Object.fromEntries(w.goods.map((g) => [g.id, g.final / shares * world])))
  const cells: Market['cells'] = Object.fromEntries(list.map((c) => [c.id, {}]))
  const ratio = (c: (typeof list)[number], k: 'manuf' | 'agri') => clamp((trait(c, k) + 1) / (k === 'manuf' ? 14 : 7.9), 0.15, 5)
  for (const g of w.goods) {
    const weight = list.map((c) => c.profile.gdp * (c.capacity[g.id] ?? 1) * (
      g.source === 'agri' ? Math.pow(ratio(c, 'agri'), 0.8)
        : g.source === 'resources' ? Math.exp((trait(c, 'resources') - 50) / 22) * Math.pow(c.profile.gdp, -0.25)
          : g.source === 'manuf' ? Math.pow(ratio(c, 'manuf'), 0.7)
            : g.source === 'tech' ? Math.pow(ratio(c, 'manuf'), 0.5) * Math.exp((trait(c, 'percapita') - 50) / 35) : 1))
    const all = weight.reduce((n, v) => n + v, 0) || 1
    list.forEach((c, i) => {
      const q = gross[g.id] * weight[i] / all
      cells[c.id][g.id] = { cap: q * 1.12, stock: q * (g.storable ? 2.2 : 1.05), price: 1, orders: q }
    })
  }
  w.market = { cells, reports: {}, flows: {}, base: {}, level: {} }
  const b = board(w)
  const base = b.ids.map(() => ({ output: 0, prices: 0, gdp: 0, exports: 0, imports: 0 }))
  const tail = Math.min(6, months)
  for (let t = 0; t < months; t++) {
    month(b, t < months - 12 ? 8 : 1)
    if (t >= months - tail) b.ids.forEach((_, i) => {
      const s = summary(b, i)
      for (const k of ['output', 'prices', 'exports', 'imports'] as const) base[i][k] += s[k] / tail
    })
  }
  store(w, b)
  b.ids.forEach((id, i) => { w.market.base[id] = { ...base[i], gdp: w.countries[id].profile.gdp } })
}
/** Change a country's size. Capacity follows, so growth is not read as a shortage. */
export function setSize(w: World, id: Id, gdp: number) {
  const c = w.countries[id], ratio = gdp / c.profile.gdp
  if (!(ratio > 0) || !Number.isFinite(ratio)) return
  for (const cell of Object.values(w.market.cells[id] ?? {})) cell.cap *= ratio
  c.profile.gdp = gdp
}
export function advanceTrade(w: World, growth = 0.02 / 12) {
  for (const id of Object.keys(w.countries)) if (!w.market.cells[id]) { addCells(w, id) }
  for (const c of Object.values(w.countries)) if (c.id !== w.home) c.profile.gdp *= 1 + growth
  const b = board(w)
  b.ids.forEach((id, i) => { if (id !== w.home) b.growth[i] = growth })
  month(b)
  store(w, b)
  b.ids.forEach((id, i) => {
    const s = summary(b, i), p = w.market.base[id], scale = w.countries[id].profile.gdp / p.gdp
    // Trade patterns become the new reference over several years.
    p.output += (s.output / scale - p.output) * 0.01
    p.prices += (s.prices - p.prices) * 0.01
    p.exports += (s.exports / scale - p.exports) * 0.01
    p.imports += (s.imports / scale - p.imports) * 0.01
  })
}
function addCells(w: World, id: Id) {
  // A country added later starts from the average intensity of the others.
  const c = w.countries[id], old = Object.keys(w.market.cells).filter((k) => w.countries[k])
  const size = old.reduce((n, k) => n + w.countries[k].profile.gdp, 0) || 1
  const scale = c.profile.gdp / size
  w.market.cells[id] = Object.fromEntries(w.goods.map((g) => {
    const sum = (k: keyof Cell) => old.reduce((n, o) => n + w.market.cells[o][g.id][k], 0)
    return [g.id, { cap: sum('cap') * scale * (c.capacity[g.id] ?? 1), stock: sum('stock') * scale, price: 1, orders: sum('orders') * scale }]
  }))
  const base = old.map((k) => w.market.base[k]).filter(Boolean)
  const sum = (k: 'output' | 'exports' | 'imports') => base.reduce((n, v) => n + v[k], 0) * scale
  w.market.base[id] = { output: sum('output') || c.profile.gdp / 12, prices: base.reduce((n, v) => n + v.prices, 0) / (base.length || 1) || 1, gdp: c.profile.gdp, exports: sum('exports'), imports: sum('imports') }
}
export interface Sample { output: number; exports: number; prices: number; trade: number; partners: Record<Id, number>; shortage: Record<Id, number> }
export function simulate(w: World, extra: Sanction[], months: number): Record<Id, Sample> {
  const b = board(w, extra), out: Record<Id, Sample> = {}
  const tail = Math.min(3, months)
  for (const id of b.ids) out[id] = { output: 0, exports: 0, prices: 0, trade: 0, partners: {}, shortage: {} }
  for (let t = 0; t < months; t++) {
    month(b)
    if (t < months - tail) continue
    b.ids.forEach((id, i) => {
      const s = summary(b, i), o = out[id]
      o.output += s.output / tail; o.exports += s.exports / tail; o.prices += s.prices / tail; o.trade += (s.imports + s.exports) / tail
      for (let j = 0; j < b.n; j++) {
        const q = (b.pair[i * b.n + j] + b.pair[j * b.n + i]) / tail
        if (q) o.partners[b.ids[j]] = (o.partners[b.ids[j]] ?? 0) + q
      }
      b.goods.forEach((g, k) => {
        const r = b.reports[i * b.m + k]
        o.shortage[g.id] = (o.shortage[g.id] ?? 0) + (r.need > 1e-12 ? r.unmet / r.need / tail : 0)
      })
    })
  }
  return out
}

interface Totals { pair: Map<string, number>; sum: Map<Id, number> }
const totals = new WeakMap<object, Totals>()
function trades(w: World) {
  const flows = w.market.flows
  let t = totals.get(flows)
  if (t) return t
  t = { pair: new Map(), sum: new Map() }
  const add = (a: Id, b: Id, q: number) => {
    t!.pair.set(a + '>' + b, (t!.pair.get(a + '>' + b) ?? 0) + q)
    t!.sum.set(a, (t!.sum.get(a) ?? 0) + q)
  }
  for (const [to, goods] of Object.entries(flows)) for (const rows of Object.values(goods))
    for (const [from, q] of rows) { add(to, from, q); add(from, to, q) }
  totals.set(flows, t)
  return t
}
/** 0–100: share of a's foreign trade with b, scaled by how open a is. */
export function dependence(w: World, a: Id, b: Id) {
  const t = trades(w), all = t.sum.get(a) ?? 0
  if (!all || !w.countries[a]) return 0
  return 100 * (t.pair.get(a + '>' + b) ?? 0) / all * Math.min(1, all / (0.25 * w.countries[a].profile.gdp / 12))
}
export function partners(w: World, id: Id) {
  const rows: Record<Id, { imports: number; exports: number }> = {}
  const at = (k: Id) => rows[k] ??= { imports: 0, exports: 0 }
  for (const list of Object.values(w.market.flows[id] ?? {})) for (const [k, q] of list) at(k).imports += q
  for (const [to, goods] of Object.entries(w.market.flows)) if (to !== id)
    for (const list of Object.values(goods)) for (const [k, q] of list) if (k === id) at(to).exports += q
  return Object.entries(rows).map(([k, v]) => ({ id: k, ...v, total: v.imports + v.exports })).sort((a, b) => b.total - a.total)
}
/** How different two production structures are, 0–1. */
export function complement(w: World, a: Id, b: Id) {
  const x = w.market.cells[a], y = w.market.cells[b]
  if (!x || !y) return 0
  const one = (row: Record<Id, Cell>) => {
    const s = w.goods.map((g) => g.source === 'services' ? 0 : row[g.id]?.cap ?? 0), all = s.reduce((n, v) => n + v, 0) || 1
    return s.map((v) => v / all)
  }
  const p = one(x), q = one(y)
  return clamp(p.reduce((n, v, i) => n + Math.abs(v - q[i]), 0) / 2, 0, 1)
}
/** Deviation from the reference path. Zero in an undisturbed world. */
export function conditions(w: World, id: Id) {
  const base = w.market.base[id], rows = w.market.reports[id]
  if (!base || !rows) return { output: 0, prices: 0, hardship: 0, exports: 0, imports: 0 }
  const shares = w.goods.reduce((v, g) => v + Math.max(0, g.final), 0) || 1
  let output = 0, prices = 0, exports = 0, imports = 0, lack = 0
  for (const g of w.goods) {
    const r = rows[g.id]
    if (!r) continue
    output += (1 - total(w.inputs[g.id] ?? {})) * r.made
    prices += Math.max(0, g.final) / shares * r.buy
    exports += r.exports; imports += r.imports
    if (g.essential && r.need > 1e-12) lack = Math.max(lack, 100 * r.unmet / r.need)
  }
  const scale = w.countries[id].profile.gdp / base.gdp
  const gap = (v: number, ref: number) => ref > 1e-12 && v > 0 ? 100 * Math.log(v / ref) : 0
  const o = clamp(gap(output, base.output * scale), -60, 30), p = clamp(gap(prices, base.prices), -40, 80)
  return {
    output: o, prices: p, exports: gap(exports, base.exports * scale), imports: gap(imports, base.imports * scale),
    // Lost exports hurt employers even when total output holds.
    hardship: Math.max(0, -o) * 0.8 + Math.max(0, -gap(exports, base.exports * scale) - 5) * 0.06 + Math.max(0, p) * 0.7 + lack * 0.25,
  }
}
/** Supply position of one good: self-sufficiency, concentration, substitutes. */
export function supplyRisk(w: World, id: Id, good: Id) {
  const r = w.market.reports[id]?.[good], g = w.goods.find((x) => x.id === good)
  if (!r || !g) return null
  const rows = w.market.flows[id]?.[good] ?? [], all = rows.reduce((n, [, q]) => n + q, 0)
  const reliance = r.need > 1e-12 ? clamp(100 * r.imports / (r.imports + Math.max(0, r.made - r.exports) + 1e-12)) : 0
  const concentration = all ? rows.reduce((n, [, q]) => n + (q / all) ** 2, 0) : 0
  const top = rows[0]?.[0] ?? ''
  const spare = Object.keys(w.countries).filter((k) => k !== id && k !== top && !rows.some(([x]) => x === k) &&
    (w.market.reports[k]?.[good]?.exports ?? 0) > 0.02 * r.need).length
  const months = r.need > 1e-12 ? r.end / r.need : 0
  const users = w.goods.filter((x) => (w.inputs[x.id]?.[good] ?? 0) > 0).map((x) => x.id)
  return {
    good, need: r.need, self: r.need > 1e-12 ? 100 * r.made / r.need : 100, reliance, concentration, top,
    topShare: all ? 100 * (rows[0]?.[1] ?? 0) / all : 0, suppliers: rows.length, spare, months, users,
    unmet: r.need > 1e-12 ? 100 * r.unmet / r.need : 0,
    risk: clamp(reliance * (0.35 + 0.65 * concentration) * (0.5 + g.specific / 2) * (months > 3 ? 0.7 : 1) * (spare > 3 ? 0.8 : 1)),
  }
}
