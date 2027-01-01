// 격자의 공통 계산: 이웃, 거리, 이어진 덩어리, 빈 세계
import { FORMAT, LAND, MAX_CELLS, MAX_SIDE, UNKNOWN, fail, type Country, type Province, type View, type World } from './types'

export const WORLD_VIEW: View = { projection: 'equirect', west: -180, east: 180, south: -90, north: 90, wrap: true }
export function blankWorld(w: number, h: number, o: Partial<Pick<World, 'name' | 'seed' | 'view'>> = {}): World {
  w = Math.round(w); h = Math.round(h)
  if (!(w >= 4 && h >= 4)) fail('tooSmall')
  if (w > MAX_SIDE || h > MAX_SIDE || w * h > MAX_CELLS) fail('tooLarge', { w, h })
  const n = w * h
  return {
    format: FORMAT, name: o.name ?? '', seed: o.seed ?? 1, w, h, view: o.view ?? { ...WORLD_VIEW },
    label: new Int32Array(n), land: new Uint8Array(n), elevation: new Int16Array(n).fill(UNKNOWN), real: new Uint8Array(n),
    ground: new Uint8Array(n), climate: new Uint8Array(n), rain: new Uint16Array(n),
    origin: { land: 'none', label: 'none', elevation: 'none', climate: 'none', ground: 'none', rivers: 'none' },
    provinces: [], states: [], regions: [], countries: [], cities: [], rivers: [], basins: [], palette: {}, attrs: { columns: [], rows: {} },
    vector: null, base: null, source: { kind: 'fiction', ref: '' },
  }
}
export const locked = (o: string) => o === 'imported' || o === 'edited'
export const toHex = (n: number) => '#' + (n & 0xffffff).toString(16).padStart(6, '0')
export const fromHex = (s: string) => parseInt(s.slice(1), 16)
export const isWater = (v: number) => v === LAND.sea || v === LAND.lake
/** 네 이웃. 밖이면 −1. 좌우가 이어진 지도는 반대쪽 끝을 준다 */
export function around(i: number, w: number, h: number, wrap: boolean, out: Int32Array) {
  const x = i % w
  out[0] = x > 0 ? i - 1 : wrap ? i + w - 1 : -1
  out[1] = x < w - 1 ? i + 1 : wrap ? i - w + 1 : -1
  out[2] = i >= w ? i - w : -1
  out[3] = i < w * (h - 1) ? i + w : -1
}
/** 위도. 평면 지도도 위아래 위도를 정해 두면 기후를 계산할 수 있다 */
export function latitudes(W: Pick<World, 'h' | 'view'>): Float64Array {
  const { view: v, h } = W, out = new Float64Array(h)
  const merc = (d: number) => Math.log(Math.tan(Math.PI / 4 + (Math.max(-85, Math.min(85, d)) * Math.PI) / 360))
  const top = merc(v.north), low = merc(v.south), [north, south] = v.projection === 'plane' ? v.lat ?? [45, 30] : [v.north, v.south]
  for (let y = 0; y < h; y++) {
    const t = (y + 0.5) / h
    out[y] = v.projection === 'mercator' ? (360 / Math.PI) * Math.atan(Math.exp(top + (low - top) * t)) - 90 : north + (south - north) * t
  }
  return out
}
/** 칸 하나의 km². 등거리 원통 도법과 메르카토르는 위도에 따라 줄어든다 */
export function cellAreas(W: Pick<World, 'w' | 'h' | 'view'>): Float64Array {
  const { view: v, w, h } = W, lat = latitudes(W), out = new Float64Array(h), deg = 111.195
  if (v.projection === 'plane') return out.fill(((v.km ?? 1000) / w) ** 2)
  const wide = Math.abs(v.east - v.west) / w
  for (let y = 0; y < h; y++) {
    const c = Math.max(0.01, Math.cos((lat[y] * Math.PI) / 180))
    const high = v.projection === 'mercator' ? wide * c : Math.abs(v.north - v.south) / h
    const across = v.projection === 'equal-earth' ? wide * 0.85 : wide * c
    out[y] = across * high * deg * deg
  }
  return out
}
/** 지도 단위 하나의 km (공간 엔진의 scale). 지도 가운데 위도에서 잰다 */
export const kmPerCell = (W: Pick<World, 'w' | 'h' | 'view'>) => { const a = cellAreas(W); return Math.round(Math.sqrt(a.reduce((x, y) => x + y, 0) / a.length) * 1000) / 1000 }

/** 이어진 덩어리 번호. same(i, j)가 참인 이웃끼리 묶는다. 대상이 아닌 칸은 −1 */
export function components(w: number, h: number, wrap: boolean, take: (i: number) => boolean, same: (i: number, j: number) => boolean) {
  const n = w * h, id = new Int32Array(n).fill(-1), queue = new Int32Array(n), sizes: number[] = [], first: number[] = [], near = new Int32Array(4)
  for (let s = 0; s < n; s++) {
    if (id[s] >= 0 || !take(s)) continue
    const c = sizes.length
    let a = 0, b = 0
    queue[b++] = s; id[s] = c
    while (a < b) {
      const i = queue[a++]
      around(i, w, h, wrap, near)
      for (let k = 0; k < 4; k++) { const j = near[k]; if (j >= 0 && id[j] < 0 && take(j) && same(i, j)) { id[j] = c; queue[b++] = j } }
    }
    sizes.push(b); first.push(s)
  }
  return { id, sizes, first }
}
/** source인 칸까지의 어림 거리(칸). from을 주면 가장 가까운 source의 번호도 적는다 */
export function distance(w: number, h: number, wrap: boolean, source: (i: number) => boolean, from?: Int32Array): Float32Array {
  const n = w * h, d = new Float32Array(n).fill(1e9), D = Math.SQRT2
  for (let i = 0; i < n; i++) if (source(i)) { d[i] = 0; if (from) from[i] = i }
  const relax = (i: number, j: number, c: number) => { if (d[j] + c < d[i]) { d[i] = d[j] + c; if (from) from[i] = from[j] } }
  for (let pass = 0; pass < (wrap ? 2 : 1); pass++) {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, l = x > 0 ? i - 1 : wrap ? i + w - 1 : -1
      if (l >= 0) relax(i, l, 1)
      if (y > 0) { relax(i, i - w, 1); if (x > 0) relax(i, i - w - 1, D); if (x < w - 1) relax(i, i - w + 1, D) }
    }
    for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) {
      const i = y * w + x, r = x < w - 1 ? i + 1 : wrap ? i - w + 1 : -1
      if (r >= 0) relax(i, r, 1)
      if (y < h - 1) { relax(i, i + w, 1); if (x > 0) relax(i, i + w - 1, D); if (x < w - 1) relax(i, i + w + 1, D) }
    }
  }
  return d
}
/** 프로빈스 사이의 맞닿은 길이(칸). 번호는 label 값(1부터) */
export function adjacency(W: Pick<World, 'w' | 'h' | 'view' | 'label' | 'provinces'>): Map<number, number>[] {
  const { w, h, label } = W, out = Array.from({ length: W.provinces.length + 1 }, () => new Map<number, number>())
  const add = (a: number, b: number) => { if (a === b || !a || !b) return; out[a].set(b, (out[a].get(b) ?? 0) + 1); out[b].set(a, (out[b].get(a) ?? 0) + 1) }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x
    if (x < w - 1) add(label[i], label[i + 1]); else if (W.view.wrap) add(label[i], label[i - x])
    if (y < h - 1) add(label[i], label[i + w])
  }
  return out
}
export interface Cell { count: number; x: number; y: number; area: number; land: number; sea: number; lake: number }
/** 프로빈스마다의 칸 수, 중심, 넓이. 좌우가 이어진 지도에서 끝에 걸친 프로빈스의 중심도 바르게 잡는다 */
export function measure(W: Pick<World, 'w' | 'h' | 'view' | 'label' | 'provinces' | 'land'>): Cell[] {
  const { w, h, label, land } = W, km = cellAreas(W), n = W.provinces.length + 1
  const out = Array.from({ length: n }, (): Cell => ({ count: 0, x: 0, y: 0, area: 0, land: 0, sea: 0, lake: 0 })), first = new Int32Array(n).fill(-1)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, c = out[label[i]], l = label[i]
    if (first[l] < 0) first[l] = x
    let at = x
    if (W.view.wrap) { if (at - first[l] > w / 2) at -= w; else if (first[l] - at > w / 2) at += w }
    c.count++; c.x += at; c.y += y; c.area += km[y]
    if (land[i] === LAND.sea) c.sea++; else if (land[i] === LAND.lake) c.lake++; else c.land++
  }
  for (const c of out) if (c.count) { c.x = (((c.x / c.count + 0.5) % w) + w) % w; c.y = c.y / c.count + 0.5 }
  return out
}
/** 서로 다른 식별색. 이미 쓰는 색과 겹치지 않는다 */
export function freshColors(used: Iterable<string>) {
  const taken = new Set(used)
  let n = 0
  return () => { for (;;) { n = (n + 0x9e3779) & 0xffffff; const c = toHex(n); if (!taken.has(c) && n) { taken.add(c); return c } } }
}
export const provinceIndex = (W: World) => new Map(W.provinces.map((p, i) => [p.key, i + 1]))
export const countryOf = (W: World, id: string | undefined): Country | undefined => W.countries.find((c) => c.id === id)
export function freshKeys(W: { provinces: Province[] }, stem = 'p') {
  const taken = new Set(W.provinces.map((p) => p.key))
  let n = W.provinces.length
  return () => { do n++; while (taken.has(stem + n)); taken.add(stem + n); return stem + n }
}
/** 쓰지 않는 프로빈스를 목록에서 빼고 번호를 다시 매긴다 */
export function compactLabels(W: World, keepEmpty: (p: Province) => boolean = () => false) {
  const seen = new Uint8Array(W.provinces.length + 1)
  for (const l of W.label) seen[l] = 1
  const to = new Int32Array(W.provinces.length + 1), list: Province[] = []
  W.provinces.forEach((p, i) => { if (seen[i + 1] || keepEmpty(p)) { list.push(p); to[i + 1] = list.length } })
  if (list.length === W.provinces.length) return
  const label = new Int32Array(W.label.length)
  for (let i = 0; i < label.length; i++) label[i] = to[W.label[i]]
  W.label = label; W.provinces = list
  const live = new Set(list.map((p) => p.key))
  W.cities = W.cities.filter((c) => live.has(c.province))
  for (const c of W.countries) if (c.capital && !live.has(c.capital)) delete c.capital
  if (W.vector) for (const k of Object.keys(W.vector.shapes)) if (!live.has(k)) delete W.vector.shapes[k]
}
