// 프로빈스 나누기, 행정구역과 나라, 인구 · 도시 · 자원. 불러왔거나 사람이 정한 값은 건드리지 않는다
import { adjacency, around, cellAreas, compactLabels, components, distance, freshColors, freshKeys, latitudes, locked, measure, type Cell } from './grid'
import { reattach, temperature } from './climate'
import { countryColor, withHeights } from './intake'
import { nameMaker } from './names'
import { noise3, random } from './random'
import { LAND, MAX_PROVINCES, RESOURCES, UNKNOWN, fail, type City, type Country, type Kind, type Province, type Report, type Unit, type World } from './types'

/** 정수 거리 양동이. 격자에서 힙보다 빠르다 */
class Buckets {
  private b: number[][] = []; private at = 0; size = 0
  push(d: number, v: number) { (this.b[d] ??= []).push(v); this.size++ ; if (d < this.at) this.at = d }
  pop(): [number, number] { while (!this.b[this.at]?.length) this.at++; this.size--; return [this.at, this.b[this.at].pop()!] }
}
export interface PartitionOptions { /** 만들 육지 프로빈스 수 */ count?: number; /** 바다 프로빈스 수 */ sea?: number; /** 경계가 산과 강을 따르는 정도 0–1 */ natural?: number; /** 이 프로빈스 안만 다시 나눈다 */ within?: string[] }
/** 살기 좋은 정도 0–1. 프로빈스 크기, 인구, 도시가 함께 쓴다 */
export function comfort(W: World): Float32Array {
  const { w, h } = W, out = new Float32Array(w * h), lat = latitudes(W), coast = distance(w, h, W.view.wrap, (i) => W.land[i] !== LAND.land), river = riverCells(W), toRiver = W.rivers.length ? distance(w, h, W.view.wrap, (i) => !!river[i]) : null, unit = Math.max(w, h) / 2048
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x
    if (W.land[i] !== LAND.land) continue
    const z = W.elevation[i] === UNKNOWN ? 100 : Math.max(0, W.elevation[i]), t = temperature(lat[y], z), p = W.origin.climate === 'none' ? 800 : W.rain[i]
    const warm = Math.exp(-(((t - 16) / 13) ** 2)), water = (p / (p + 420)) * Math.exp(-((Math.max(0, p - 2200) / 1800) ** 2)), low = Math.exp(-z / 1300)
    const by = 1 + 0.9 * Math.exp(-coast[i] / (14 * unit)) + (toRiver ? 1.1 * Math.exp(-toRiver[i] / (8 * unit)) : 0)
    out[i] = Math.min(1, warm * Math.min(1, water + (toRiver ? 0.45 * Math.exp(-toRiver[i] / (5 * unit)) : 0)) * low * by * 0.62)
  }
  return out
}
export function riverCells(W: World): Float32Array {
  const out = new Float32Array(W.w * W.h)
  for (const r of W.rivers) for (let a = 0; a + 3 < r.points.length; a += 2) { const x = r.points[a], y = r.points[a + 1], X = r.points[a + 2], Y = r.points[a + 3]; if (Math.abs(X - x) > W.w / 2) continue; const n = Math.max(1, Math.ceil(Math.hypot(X - x, Y - y) * 1.5)); for (let s = 0; s <= n; s++) { const i = Math.min(W.h - 1, (y + ((Y - y) * s) / n) | 0) * W.w + Math.min(W.w - 1, (x + ((X - x) * s) / n) | 0); out[i] = Math.max(out[i], r.flow) } }
  return out
}
/** 빈 칸을 프로빈스로 나눈다. 이미 있는 프로빈스의 경계는 그대로다 */
export function partition(W: World, o: PartitionOptions = {}, report: Report = () => {}): World {
  if (W.origin.land === 'none') fail('needLand')
  const within = o.within?.length ? new Set(o.within) : null
  if (within && W.vector) fail('vectorLocked')
  const { w, h } = W, wrap = W.view.wrap, n = w * h, keep = locked(W.origin.label) || !!within, r = random(W.seed, within ? 'split ' + [...within].join() + W.provinces.length : 'provinces')
  const inside = within ? new Set(W.provinces.flatMap((p, i) => (within.has(p.key) ? [i + 1] : []))) : null
  const label = keep ? W.label.slice() : new Int32Array(n), open = new Uint8Array(n), old = W.label
  for (let i = 0; i < n; i++) if (inside ? inside.has(label[i]) : !label[i]) { open[i] = 1; label[i] = 0 }
  const provinces: Province[] = keep ? W.provinces.map((p) => ({ ...p })) : [], good = comfort(W), areas = cellAreas(W)
  let landArea = 0, seaArea = 0
  for (let i = 0; i < n; i++) if (open[i]) { if (W.land[i] === LAND.land) landArea += areas[(i / w) | 0] * (0.35 + good[i]); else if (W.land[i] === LAND.sea) seaArea += areas[(i / w) | 0] }
  const count = Math.max(1, Math.min(MAX_PROVINCES - 1, Math.round(o.count ?? 600))), seas = Math.max(0, Math.min(MAX_PROVINCES - count, Math.round(o.sea ?? count / 5)))
  if (!landArea && !seaArea) return W
  const key = freshKeys({ provinces }), color = freshColors(provinces.map((p) => p.rgb)), cost = new Int32Array(n).fill(0x7fffffff), q = new Buckets(), coast = distance(w, h, wrap, (i) => W.land[i] === LAND.land)
  const kindAt = (i: number): Kind => (W.land[i] === LAND.land ? 'land' : W.land[i] === LAND.lake ? 'lake' : 'sea')
  const seed = (i: number) => {
    if (provinces.length >= MAX_PROVINCES) fail('tooManyColors', { n: provinces.length + 1, max: MAX_PROVINCES })
    const src = within ? W.provinces[old[i] - 1] : null
    provinces.push({ key: key(), name: '', rgb: color(), kind: src ? src.kind : kindAt(i), ...(src ? { country: src.country, state: src.state } : {}) })
    label[i] = provinces.length; cost[i] = 0; q.push(0, i)
  }
  // 씨앗 사이의 간격은 그곳의 프로빈스가 가질 넓이에서 나온다 (푸아송 원반). 살기 좋은 곳은 촘촘하다
  const taken: number[][] = [], cell = 16, cw = Math.ceil(w / cell), ch = Math.ceil(h / cell)
  const place = (kind: 'land' | 'sea', wanted: number, all: number) => {
    if (!wanted || !all) return 0
    let made = 0
    const fits = (i: number, gap: number) => { const x = i % w, y = (i / w) | 0, g = Math.min(64, Math.ceil(gap / cell)); for (let b = Math.max(0, ((y / cell) | 0) - g); b <= Math.min(ch - 1, ((y / cell) | 0) + g); b++) for (let a = ((x / cell) | 0) - g; a <= ((x / cell) | 0) + g; a++) { const c = wrap ? ((a % cw) + cw) % cw : a; if (c < 0 || c >= cw) continue; for (const j of taken[b * cw + c] ?? []) { let dx = Math.abs((j % w) - x); if (wrap) dx = Math.min(dx, w - dx); if (dx * dx + (((j / w) | 0) - y) ** 2 < gap * gap) return false } } return true }
    for (let round = 0, shrink = 0.86; round < 6 && made < wanted; round++, shrink *= 0.82) for (let t = 0, tries = wanted * 60; t < tries && made < wanted; t++) {
      const i = Math.floor(r() * n)
      if (!open[i] || label[i] || (kind === 'land' ? W.land[i] !== LAND.land : W.land[i] !== LAND.sea)) continue
      const a = areas[(i / w) | 0], dens = kind === 'land' ? 0.35 + good[i] : 1 + 1.4 * Math.exp(-coast[i] / (w / 40)), size = all / wanted / dens / a
      if (r() > dens / 2.4) continue
      if (!fits(i, Math.sqrt(size) * shrink)) continue
      seed(i); made++; (taken[((((i / w) | 0) / cell) | 0) * cw + (((i % w) / cell) | 0)] ??= []).push(i)
    }
    return made
  }
  // 호수는 덩어리마다 하나
  if (!within) { const lake = components(w, h, wrap, (i) => !!open[i] && W.land[i] === LAND.lake, () => true); lake.first.forEach((i, k) => { if (lake.sizes[k] >= 3) seed(i) }) }
  const first = provinces.length
  if (within) {
    const kinds = new Set([...within].map((k) => W.provinces.find((p) => p.key === k)?.kind)), sea = !kinds.has('land')
    place(sea ? 'sea' : 'land', count, sea ? seaArea : landArea)
  } else { place('land', count, landArea); report(0.2, 'seeds'); place('sea', seas, seaArea) }
  report(0.3, 'seeds')
  const rough = Math.max(0, Math.min(1, o.natural ?? 0.7)), river = riverCells(W), wobble = noise3(W.seed, 'border'), near = new Int32Array(4)
  let done = 0
  const grow = () => {
    while (q.size) {
      const [d, i] = q.pop()
      if (d !== cost[i]) continue
      if (!(++done & 0x3ffff)) report(0.3 + Math.min(0.5, (done / n) * 0.5), 'borders')
      around(i, w, h, wrap, near)
      for (const j of near) {
        if (j < 0 || !open[j] || (W.land[i] === LAND.land) !== (W.land[j] === LAND.land) || (W.land[i] === LAND.lake) !== (W.land[j] === LAND.lake)) continue
        if (inside && old[i] !== old[j] && inside.size > 1) continue
        const zi = W.elevation[i], zj = W.elevation[j], climb = zi === UNKNOWN || zj === UNKNOWN ? 0 : Math.min(60, Math.abs(zi - zj) / 9)
        const step = 10 + Math.round(rough * (climb + (river[j] > 0.12 && !river[i] ? 45 : 0)) + 6 * (1 + wobble((j % w) * 0.09, ((j / w) | 0) * 0.09, 0.5)))
        if (d + step < cost[j]) { cost[j] = d + step; label[j] = label[i]; q.push(cost[j], j) }
      }
    }
  }
  grow()
  // 씨앗이 닿지 않은 섬: 크면 따로 프로빈스가 되고, 작으면 가까운 땅에 붙는다
  const left = components(w, h, wrap, (i) => !!open[i] && !label[i] && W.land[i] !== LAND.unknown, (i, j) => W.land[i] === W.land[j] && (!inside || old[i] === old[j])), mean = n / Math.max(1, count) * 0.02
  if (left.sizes.length) {
    left.first.forEach((i, k) => { if (left.sizes[k] >= Math.max(6, mean) && provinces.length < MAX_PROVINCES && (W.land[i] !== LAND.sea || seas || within)) seed(i) })
    grow()
    for (const kind of [LAND.land, LAND.sea] as const) {
      const from = new Int32Array(n).fill(-1)
      if (kind === LAND.sea && !seas) break
      distance(w, h, wrap, (i) => !!label[i] && W.land[i] === kind && (!within || !!open[i]), from)
      for (let i = 0; i < n; i++) if (open[i] && !label[i] && from[i] >= 0 && (W.land[i] === kind || (kind === LAND.land && W.land[i] === LAND.lake))) label[i] = label[from[i]]
    }
  }
  report(0.9, 'names')
  const out: World = { ...W, label, provinces, cities: W.cities.map((c) => ({ ...c })), countries: W.countries.map((c) => ({ ...c })), states: W.states, origin: { ...W.origin, label: keep ? W.origin.label === 'generated' ? 'generated' : 'edited' : 'generated' } }
  if (!keep) { out.states = []; out.regions = []; out.cities = []; for (const c of out.countries) delete c.capital }
  const name = nameMaker(W.seed, 'provinces' + (within ? provinces.length : ''), provinces.map((p) => p.name))
  for (const p of provinces) if (!p.name) { const t = name('province'); p.name = t.name; p.names = t.names; p.made = { ...p.made, name: 1 } }
  if (within) {
    // 나눈 곳마다 첫 조각이 원래 ID와 이름, 적어 둔 값을 잇는다
    const size = new Map<number, Map<number, number>>()
    for (let i = 0; i < n; i++) if (open[i] && label[i]) { let m = size.get(old[i]); if (!m) size.set(old[i], m = new Map()); m.set(label[i], (m.get(label[i]) ?? 0) + 1) }
    const created: string[] = []
    for (const [o2, m] of size) { const top = [...m].sort((a, b) => b[1] - a[1])[0][0], src = W.provinces[o2 - 1]; for (let i = 0; i < n; i++) if (label[i] === top && open[i]) label[i] = o2; provinces[o2 - 1] = { ...src }; for (const l of m.keys()) if (l !== top) created.push(provinces[l - 1].key) }
    for (let i = 0; i < n; i++) if (open[i] && !label[i]) label[i] = old[i]
    splitTotals(W, out, created, old)
    for (const c of out.cities) { const l = label[Math.min(h - 1, c.y | 0) * w + Math.min(w - 1, c.x | 0)]; if (l) c.province = provinces[l - 1].key }
  }
  void first
  compactLabels(out)
  return reattach(withHeights(out))
}
function splitTotals(before: World, after: World, created: string[], old: Int32Array) {
  const fresh = new Set(created), m = measure(after), from = new Map<number, number>(), whole = measure(before)
  for (let i = 0; i < old.length; i++) { const l = after.label[i]; if (l && !from.has(l) && fresh.has(after.provinces[l - 1].key)) from.set(l, old[i]) }
  for (const f of ['population', 'output'] as const) {
    const left = new Map<number, number>()
    for (const [l, o] of from) { const v = before.provinces[o - 1][f]; if (v === undefined) continue; const part = Math.min(left.get(o) ?? v, Math.round((v * m[l].area) / (whole[o].area || 1))); after.provinces[l - 1][f] = part; left.set(o, (left.get(o) ?? v) - part) }
    for (const [o, v] of left) after.provinces[o - 1][f] = v
  }
  for (const [l, o] of from) for (const f of ['urban', 'infra', 'terrain', 'climate'] as const) if (before.provinces[o - 1][f] !== undefined) (after.provinces[l - 1] as unknown as Record<string, unknown>)[f] = before.provinces[o - 1][f]
}

// ----- 나라 · 주 · 권역 -----
/** 그래프를 이어진 묶음 k개로 나눈다. 늘 가장 덜 찬 묶음이 가까운 이웃 하나를 가져간다 */
function group(nodes: number[], near: Map<number, number>[], weight: (i: number) => number, at: Cell[], k: number, span: number, wrap: boolean, r: () => number, uneven = 0): number[][] {
  if (!nodes.length) return []
  const pool = new Set(nodes), far = (a: number, b: number) => { let dx = Math.abs(at[a].x - at[b].x); if (wrap) dx = Math.min(dx, span - dx); return Math.hypot(dx, at[a].y - at[b].y) }
  k = Math.max(1, Math.min(k, nodes.length))
  // 서로 먼 씨앗을 차례로 고른다
  const seeds = [nodes.reduce((a, b) => (weight(b) * (0.7 + r() * 0.3) > weight(a) ? b : a))], gap = new Map(nodes.map((i) => [i, far(i, seeds[0])]))
  while (seeds.length < k) { let best = -1, top = -1; for (const [i, d] of gap) { const v = d * (0.6 + 0.4 * r()); if (!seeds.includes(i) && v > top) { top = v; best = i } } if (best < 0) break; seeds.push(best); for (const i of nodes) gap.set(i, Math.min(gap.get(i)!, far(i, best))) }
  const out = seeds.map((i) => [i]), sum = seeds.map(weight), want = seeds.map(() => 1 + uneven * (r() ** 2 * 6)), edge = seeds.map((i) => new Set([...near[i].keys()].filter((j) => pool.has(j)))), live = new Set(seeds.keys())
  seeds.forEach((i) => pool.delete(i))
  while (pool.size) {
    let g = -1
    for (const i of live) if (g < 0 || sum[i] / want[i] < sum[g] / want[g]) g = i
    if (g < 0) break
    let best = -1, score = Infinity
    for (const j of edge[g]) { if (!pool.has(j)) { edge[g].delete(j); continue } let touch = 0; for (const [m, l] of near[j]) if (out[g].includes(m)) touch += l; const v = far(j, seeds[g]) / (1 + Math.sqrt(touch) * 0.25); if (v < score) { score = v; best = j } }
    if (best < 0) { live.delete(g); continue }
    pool.delete(best); out[g].push(best); sum[g] += weight(best); edge[g].delete(best)
    for (const j of near[best].keys()) if (pool.has(j)) edge[g].add(j)
  }
  // 이어지지 않은 섬은 가장 가까운 묶음에 든다
  for (const i of pool) { let g = 0, d = Infinity; out.forEach((list, x) => { for (const j of list) { const v = far(i, j); if (v < d) { d = v; g = x } } }); out[g].push(i) }
  return out
}
export interface AdminOptions { countries?: number; /** 나라 크기의 차이 0–1 */ uneven?: number; /** 주 하나의 프로빈스 수 */ perState?: number; /** 권역 하나의 주 수 */ perRegion?: number }
/** 나라와 주, 권역을 정한다. 이미 정해진 배정은 바꾸지 않는다 */
export function makeAdmin(W: World, o: AdminOptions = {}, report: Report = () => {}): World {
  if (!W.provinces.length) fail('needProvinces')
  const near = adjacency(W), at = measure(W), r = random(W.seed, 'admin'), good = comfort(W), worth = new Float64Array(W.provinces.length + 1)
  for (let i = 0; i < good.length; i++) worth[W.label[i]] += 0.15 + good[i]
  const provinces = W.provinces.map((p) => { const q = { ...p, made: { ...p.made } }; if (q.made.country) { delete q.country; delete q.made.country } if (q.made.state || (q.state && !W.states.some((s) => s.id === q.state))) { delete q.state; delete q.made.state } return q })
  const names = nameMaker(W.seed, 'admin', [...W.countries, ...W.states, ...W.regions].map((x) => x.name)), countries: Country[] = W.countries.filter((c) => !c.made || provinces.some((p) => p.country === c.id)).map((c) => ({ ...c })), land = provinces.flatMap((p, i) => (p.kind === 'land' && at[i + 1].count ? [i + 1] : []))
  const free = land.filter((i) => !provinces[i - 1].country), wanted = Math.max(0, Math.round(o.countries ?? Math.max(1, Math.min(40, Math.sqrt(land.length)))))
  if (free.length && wanted) {
    const taken = new Set(countries.map((c) => c.id)), empty = countries.filter((c) => !provinces.some((p) => p.country === c.id)), id = () => { let n = countries.length + 1; while (taken.has('wf' + n)) n++; taken.add('wf' + n); return 'wf' + n }
    for (const list of group(free, near, (i) => worth[i], at, wanted, W.w, W.view.wrap, r, o.uneven ?? 0.5)) {
      let c = empty.shift()
      if (!c) { c = { id: id(), ...names('country'), color: countryColor(countries.map((x) => x.color)), made: 1 }; countries.push(c) }
      for (const i of list) { provinces[i - 1].country = c.id; provinces[i - 1].made!.country = 1 }
    }
  }
  if (countries.length && !countries.some((c) => c.self)) { const size = new Map<string, number>(); for (const i of land) { const c = provinces[i - 1].country; if (c) size.set(c, (size.get(c) ?? 0) + worth[i]) } const top = [...size].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0]; if (top) countries.find((c) => c.id === top[0])!.self = true }
  report(0.4, 'states')
  const states: Unit[] = W.states.filter((s) => provinces.some((p) => p.state === s.id)).map((s) => ({ ...s })), regions: Unit[] = W.regions.filter((g) => states.some((s) => s.region === g.id)).map((s) => ({ ...s }))
  const unitId = (list: Unit[], stem: string) => { const used = new Set(list.map((x) => x.id)); let n = list.length; return () => { do n++; while (used.has(stem + n)); used.add(stem + n); return stem + n } }, sid = unitId(states, 's'), rid = unitId(regions, 'r')
  const byCountry = new Map<string, number[]>()
  for (const i of land) if (!provinces[i - 1].state) { const c = provinces[i - 1].country ?? ''; const s = byCountry.get(c); if (s) s.push(i); else byCountry.set(c, [i]) }
  const perState = Math.max(1, o.perState ?? 6), perRegion = Math.max(1, o.perRegion ?? 4)
  let done = 0
  for (const [, list] of byCountry) {
    const made: { id: string; list: number[] }[] = []
    for (const part of group(list, near, (i) => worth[i], at, Math.max(1, Math.round(list.length / perState)), W.w, W.view.wrap, r)) { const s: Unit = { id: sid(), ...names('state'), made: 1 }; states.push(s); made.push({ id: s.id, list: part }); for (const i of part) { provinces[i - 1].state = s.id; provinces[i - 1].made!.state = 1 } }
    // 주끼리의 이웃 관계로 권역을 묶는다
    const where = new Map(made.flatMap((m, x) => m.list.map((i) => [i, x + 1] as const))), links = Array.from({ length: made.length + 1 }, () => new Map<number, number>()), spot: Cell[] = [at[0], ...made.map((m) => ({ ...at[m.list[0]] }))]
    for (const [i, x] of where) for (const [j, l] of near[i]) { const y = where.get(j); if (y && y !== x) links[x].set(y, (links[x].get(y) ?? 0) + l) }
    for (const g of group(made.map((_, x) => x + 1), links, (x) => made[x - 1].list.reduce((s, i) => s + worth[i], 0), spot, Math.max(1, Math.round(made.length / perRegion)), W.w, W.view.wrap, r)) { const u: Unit = { id: rid(), ...names('region'), made: 1 }; regions.push(u); for (const x of g) states.find((s) => s.id === made[x - 1].id)!.region = u.id }
    report(0.4 + (++done / byCountry.size) * 0.6, 'states')
  }
  return { ...W, provinces, countries, states, regions }
}

// ----- 사람 · 도시 · 자원 -----
export interface PeopleOptions { /** 온 세계의 인구 */ population?: number; /** 도시에 사는 몫 0–1 */ urban?: number; cities?: number; resources?: number; /** 한 사람의 한 해 생산 */ income?: number }
/** 인구, 도시, 생산, 자원을 놓는다. 아는 인구가 있는 프로빈스는 그 값을 지킨다 */
export function makePeople(W: World, o: PeopleOptions = {}, report: Report = () => {}): World {
  if (!W.provinces.length) fail('needProvinces')
  const { w, h } = W, good = comfort(W), n = W.provinces.length + 1, at = measure(W), areas = cellAreas(W), worth = new Float64Array(n), best = new Int32Array(n).fill(-1), r = random(W.seed, 'people'), jitter = Array.from({ length: n }, () => 0.6 + r() * 0.8)
  const shore = new Uint8Array(n), near = new Int32Array(4)
  for (let i = 0; i < good.length; i++) { const l = W.label[i]; if (!l || W.land[i] !== LAND.land) continue; worth[l] += good[i] ** 1.6 * areas[(i / w) | 0]; if (best[l] < 0 || good[i] > good[best[l]]) best[l] = i; around(i, w, h, W.view.wrap, near); for (const j of near) if (j >= 0 && W.land[j] === LAND.sea) shore[l] = 1 }
  report(0.3, 'people')
  const keepCities = W.cities.filter((c) => !c.made), provinces = W.provinces.map((p): Province => { const q = { ...p, made: { ...p.made } }; for (const f of ['population', 'urban', 'output', 'infra', 'resources'] as const) if (q.made[f]) { delete q[f]; delete q.made[f] } if (q.terrain === 'urban' && q.made.terrain) delete q.terrain; return q })
  const land = provinces.flatMap((p, i) => (p.kind === 'land' && at[i + 1].count ? [i + 1] : [])), known = land.filter((i) => provinces[i - 1].population !== undefined), free = land.filter((i) => provinces[i - 1].population === undefined)
  const all = free.reduce((s, i) => s + worth[i] * jitter[i], 0), target = Math.max(0, (o.population ?? Math.round(land.reduce((s, i) => s + at[i].area, 0) * 38)) - known.reduce((s, i) => s + provinces[i - 1].population!, 0)), share = Math.max(0.02, Math.min(0.95, o.urban ?? 0.45))
  // 도시: 좋은 자리를 서로 떨어뜨려 고르고, 순위 규칙(지프)으로 크기를 나눈다
  const list: number[] = [], want = Math.max(0, Math.round(o.cities ?? Math.max(1, land.length / 7))), gap = Math.sqrt((w * h * 0.3) / Math.max(1, want)) * 0.5, home = new Set(keepCities.map((c) => c.province))
  for (const i of [...land].sort((a, b) => good[best[b]] * jitter[b] - good[best[a]] * jitter[a] || a - b)) { if (list.length >= want) break; if (best[i] < 0 || home.has(provinces[i - 1].key)) continue; const x = best[i] % w, y = (best[i] / w) | 0; if (list.every((j) => Math.hypot((best[j] % w) - x, ((best[j] / w) | 0) - y) > gap)) list.push(i) }
  // 나라마다 적어도 한 곳
  for (const c of W.countries) { const mine = land.filter((i) => provinces[i - 1].country === c.id && best[i] >= 0); if (mine.length && !mine.some((i) => list.includes(i) || home.has(provinces[i - 1].key))) list.push(mine.reduce((a, b) => (worth[b] > worth[a] ? b : a))) }
  // 가장 큰 도시의 몫은 세계가 클수록 작다. 나머지 도시 인구는 이름 없는 읍과 시로 프로빈스에 퍼진다
  const zipf = list.map((_, k) => 1 / (k + 1) ** 0.75), z = zipf.reduce((a, b) => a + b, 0), names = nameMaker(W.seed, 'cities', W.cities.map((c) => c.name)), cities: City[] = keepCities.map((c) => ({ ...c })), town = new Map<number, number>(), settled = Math.min(target * share * 0.8, z * 0.15 * target * Math.sqrt(1e7 / Math.max(1e7, target)))
  list.forEach((i, k) => {
    const p = provinces[i - 1], people = p.population === undefined ? Math.round((settled * zipf[k]) / z) : Math.round(p.population * (p.urban !== undefined ? p.urban / 100 : 0.5))
    town.set(i, people)
    cities.push({ id: '', ...names('city'), x: (best[i] % w) + 0.5, y: ((best[i] / w) | 0) + 0.5, province: p.key, population: people, made: 1 })
  })
  const ids = new Set(cities.map((c) => c.id)); let serial = 0
  for (const c of cities) if (!c.id) { do serial++; while (ids.has('c' + serial)); c.id = 'c' + serial; ids.add(c.id) }
  const placed = free.reduce((s, i) => s + (town.get(i) ?? 0), 0), fields = Math.max(0, target - placed), ore = RESOURCES.map((id) => [id, noise3(W.seed, 'ore ' + id)] as const), rich = o.resources ?? 1, income = o.income ?? 12000, rest = Math.max(0, Math.min(0.95, (target * share - placed) / Math.max(1, fields)))
  report(0.6, 'resources')
  for (const i of land) {
    const p = provinces[i - 1], m = p.made!, c = at[i], t = town.get(i) ?? 0
    if (p.population === undefined) { const v = all > 0 ? (fields * worth[i] * jitter[i]) / all : 0; p.population = Math.round(v) + t; m.population = 1; if (p.urban === undefined) { p.urban = p.population ? Math.round(((t + v * rest) / p.population) * 1000) / 10 : 0; m.urban = 1 } }
    const density = p.population / Math.max(1, c.area)
    if (p.urban === undefined) { p.urban = Math.round(Math.min(95, 12 + 20 * Math.log10(1 + density)) * 10) / 10; m.urban = 1 }
    if (p.infra === undefined) { p.infra = Math.round(Math.min(95, 14 + 17 * Math.log10(1 + density) + p.urban * 0.25)); m.infra = 1 }
    if (p.output === undefined) { p.output = Math.round(p.population * income * (0.55 + p.urban / 110) * jitter[i] ** 0.5); m.output = 1 }
    if (density > 900 && (p.terrain === undefined || m.terrain)) { p.terrain = 'urban'; m.terrain = 1 }
    if (t && shore[i] && p.port === undefined) p.port = Math.max(1, Math.min(5, Math.round(Math.log10(1 + t) - 3)))
    if (p.resources === undefined) {
      const hill = p.terrain === 'mountain' || p.terrain === 'hills' || p.terrain === 'plateau', dry = p.terrain === 'desert', x = c.x / w * 9, y = c.y / w * 9, size = Math.sqrt(c.area / 2500), got: Record<string, number> = {}
      for (const [id, noise] of ore) {
        if (id === 'crops') { const v = (worth[i] / Math.max(1, c.area)) * (p.terrain === 'farmland' ? 60 : p.terrain === 'plains' ? 26 : 9) * size; if (v >= 1) got.crops = Math.round(v * 10) / 10; continue }
        const fit = id === 'oil' || id === 'gas' ? (dry ? 0.22 : hill ? -0.3 : 0.02) + (shore[i] ? 0.06 : 0) : id === 'coal' ? (hill ? 0.08 : 0) : hill ? 0.16 : -0.14, v = noise(x, y, 0.5) * 0.75 + fit - 0.34 + (rich - 1) * 0.2
        if (v > 0) got[id] = Math.round(Math.min(100, v * 130 * size) * 10) / 10
      }
      if (Object.keys(got).length) { p.resources = got; m.resources = 1 }
    }
  }
  for (const [i, p] of provinces.entries()) if (p.kind === 'land') p.coast = !!shore[i + 1]
  const countries = W.countries.map((c) => ({ ...c }))
  for (const c of countries) {
    const mine = cities.filter((x) => provinces[(W.provinces.findIndex((p) => p.key === x.province))]?.country === c.id)
    if (!c.capital || !provinces.some((p) => p.key === c.capital && p.country === c.id)) { const top = mine.sort((a, b) => b.population - a.population)[0]; if (top) c.capital = top.province; else delete c.capital }
    for (const x of mine) { if (x.province === c.capital) x.capital = true; else delete x.capital }
  }
  return { ...W, provinces, cities, countries }
}
