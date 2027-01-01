// 기후와 강. 위도, 고도, 바다에서 오는 습기로 기온과 강수량을 어림하고, 내린 비를 흘려 강과 유역을 만든다.
// 계수는 게임 설계값이다. 실측 기후 자료에 맞춘 모형이 아니다.
import { around, cellAreas, components, latitudes, locked } from './grid'
import { nameMaker } from './names'
import { fbm, noise3, sampler } from './random'
import { CLIMATE_IDS, GROUNDS, LAND, UNKNOWN, fail, type Basin, type Province, type Report, type River, type World } from './types'

export interface ClimateOptions { /** 기온을 통째로 올리거나 내린다 (°C) */ warmth?: number; /** 강수량 배율 */ wetness?: number }
const height = (W: World, i: number) => (W.elevation[i] === UNKNOWN ? 0 : W.elevation[i])
/** 연평균 기온 °C */
export const temperature = (lat: number, z: number, warmth = 0) => 27.5 - 44 * Math.sin((Math.min(90, Math.abs(lat)) * Math.PI) / 180) ** 3 - Math.max(0, z) * 0.0062 + warmth
export function makeClimate(W: World, o: ClimateOptions = {}, report: Report = () => {}): World {
  const { w, h, view } = W, n = w * h, lat = latitudes(W), rain = new Uint16Array(n), climate = new Uint8Array(n), f = new Float32Array(n), put = sampler(w, h, view.wrap, lat), q = new Float64Array(3), vary = noise3(W.seed, 'rain')
  if (W.origin.land === 'none') fail('needLand')
  const km = Math.sqrt(cellAreas(W)[h >> 1]), take = Math.exp(-km / 260), fall = 1 - Math.exp(-km / 2600), wet = o.wetness ?? 1
  for (let y = 0; y < h; y++) {
    if (!(y & 31)) report((y / h) * 0.6, 'rain')
    const L = Math.abs(lat[y]), east = L < 30 || L > 62 // 무역풍과 극풍은 동쪽에서, 편서풍은 서쪽에서 분다
    // 적도에서 많고 아열대 고압대에서 적다
    const zone = (0.35 + 1.45 * Math.exp(-((L / 13) ** 2)) + 0.75 * Math.exp(-(((L - 50) / 15) ** 2)) - 0.18 * Math.exp(-(((L - 26) / 8) ** 2))) * (L > 66 ? 0.5 : 1)
    let m = 0.5, last = 0
    for (let k = view.wrap ? -Math.floor(w / 3) : 0; k < w; k++) {
      const x = ((east ? w - 1 - k : k) % w + w) % w, i = y * w + x, z = Math.max(0, height(W, i))
      if (W.land[i] !== LAND.land) { m = 1 - (1 - m) * take; last = 0; if (k >= 0) f[i] = zone * 900 * m; continue }
      const lift = Math.max(0, z - last) / 900, drop = Math.min(m, m * (fall + lift * 0.9))
      last = z
      if (k >= 0) f[i] = zone * (330 + 900 * m + Math.min(1600, (drop / Math.max(km, 1)) * 90_000 * 0.55)) * (0.4 + 0.6 * m)
      m = Math.max(0.12, m - drop * 0.7)
    }
  }
  // 바람이 줄마다 따로 불어 생긴 가로 줄무늬를 위아래로 섞는다
  const r = Math.max(1, Math.round(h / 90)), col = new Float32Array(h)
  for (let pass = 0; pass < 2; pass++) for (let x = 0; x < w; x++) {
    let sum = 0, c = 0
    for (let y = -r; y < h; y++) { const a = y + r, b = y - r - 1; if (a < h) { sum += f[a * w + x]; c++ } if (b >= 0) { sum -= f[b * w + x]; c-- } if (y >= 0) col[y] = sum / c }
    for (let y = 0; y < h; y++) f[y * w + x] = col[y]
  }
  for (let y = 0; y < h; y++) {
    if (!(y & 31)) report(0.7 + (y / h) * 0.3, 'climate')
    for (let x = 0; x < w; x++) {
      const i = y * w + x
      put(x, y, q)
      const t = temperature(lat[y], height(W, i), o.warmth) + 5 * (fbm(vary, q[0] * 2.1 + 9, q[1] * 2.1, q[2] * 2.1, 4) * 1), p = Math.max(0, Math.min(9000, f[i] * wet * (1 + 0.45 * fbm(vary, q[0] * 3.3, q[1] * 3.3, q[2] * 3.3, 4))))
      rain[i] = p
      if (W.land[i] !== LAND.land) { climate[i] = 0; continue }
      // 쾨펜 구분을 크게 나눈 것. 기온이 높을수록 같은 비로도 메마르다
      climate[i] = t < -4 ? 5 : p < Math.max(90, 15 * t + 110) ? 2 : t >= 19.5 ? 1 : t >= 7.5 ? 3 : 4
    }
  }
  return perProvince({ ...W, rain, climate, origin: { ...W.origin, climate: 'generated' } })
}
/** 칸의 기후와 지형을 프로빈스 값으로. 적었거나 불러온 값은 그대로 둔다 */
export function perProvince(W: World): World {
  if (!W.provinces.length) return W
  const n = W.provinces.length + 1, C = CLIMATE_IDS.length, G = GROUNDS.length, a = new Float64Array(n * C), b = new Float64Array(n * G)
  for (let i = 0; i < W.label.length; i++) { const l = W.label[i]; if (!l) continue; if (W.climate[i]) a[l * C + W.climate[i]]++; if (W.ground[i]) b[l * G + W.ground[i]]++ }
  const top = (t: Float64Array, l: number, size: number, skip: number[] = []) => { let best = 0; for (let k = 1; k < size; k++) if (!skip.includes(k) && t[l * size + k] > (best ? t[l * size + best] : 0)) best = k; return best }
  return { ...W, provinces: W.provinces.map((p, i) => {
    const q: Province = { ...p, made: { ...p.made } }, c = top(a, i + 1, C), g = p.kind === 'sea' ? 12 : p.kind === 'lake' ? 11 : top(b, i + 1, G, [11, 12])
    if (c && p.kind === 'land' && (p.climate === undefined || p.made?.climate)) { q.climate = CLIMATE_IDS[c]; q.made!.climate = 1 }
    if (g && W.origin.ground !== 'none' && (p.terrain === undefined || p.made?.terrain) && p.terrain !== 'urban') { q.terrain = GROUNDS[g]; q.made!.terrain = 1 }
    return q
  }) }
}

class Heap {
  private k = new Float32Array(1024); private v = new Int32Array(1024); size = 0
  push(key: number, value: number) {
    if (this.size === this.k.length) { const k = new Float32Array(this.size * 2), v = new Int32Array(this.size * 2); k.set(this.k); v.set(this.v); this.k = k; this.v = v }
    let i = this.size++
    while (i) { const p = (i - 1) >> 1; if (this.k[p] <= key) break; this.k[i] = this.k[p]; this.v[i] = this.v[p]; i = p }
    this.k[i] = key; this.v[i] = value
  }
  pop() {
    const out = this.v[0], key = this.k[--this.size], value = this.v[this.size]
    let i = 0
    for (;;) { let c = i * 2 + 1; if (c >= this.size) break; if (c + 1 < this.size && this.k[c + 1] < this.k[c]) c++; if (this.k[c] >= key) break; this.k[i] = this.k[c]; this.v[i] = this.v[c]; i = c }
    this.k[i] = key; this.v[i] = value
    return out
  }
}
export interface RiverOptions { /** 강의 수. 1이 보통 */ density?: number; /** 웅덩이를 호수로 만든다. 만든 지형에서만 */ lakes?: boolean }
/**
 * 물길. 바다에서부터 낮은 곳을 차례로 메워 올라가면(priority flood) 모든 칸의 물이 바다로 가는 길이 정해진다.
 * 큰 지도는 줄인 격자에서 계산하고 길만 원래 좌표로 되돌린다.
 */
function flood(W: World, report: Report) {
  const k = Math.max(1, Math.ceil(Math.max(W.w, W.h * 2) / 1400)), w = Math.ceil(W.w / k), h = Math.ceil(W.h / k), n = w * h, wrap = W.view.wrap && W.w % k === 0
  const z = new Float32Array(n), dry = new Uint8Array(n), wet = new Float32Array(n), areas = cellAreas(W), jitter = noise3(W.seed, 'rivers')
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let s = 0, c = 0, d = 0, r = 0, all = 0
    for (let b = y * k; b < Math.min(W.h, (y + 1) * k); b++) for (let a = x * k; a < Math.min(W.w, (x + 1) * k); a++) { const i = b * W.w + a; all++; if (W.land[i] !== LAND.sea) d++; if (W.elevation[i] !== UNKNOWN) { s += W.elevation[i]; c++ } r += W.origin.climate === 'none' ? 800 : W.rain[i] }
    const i = y * w + x
    dry[i] = d * 2 >= all ? 1 : 0; z[i] = (c ? s / c : 0) + jitter(x * 0.35, y * 0.35, 0.5) * 6; wet[i] = Math.max(0, r / all - 180) * areas[Math.min(W.h - 1, y * k)] * k * k
  }
  const to = new Int32Array(n).fill(-2), order = new Int32Array(n), fill = new Float32Array(n), heap = new Heap(), near = new Int32Array(8)
  const eight = (i: number) => { const x = i % w, l = x > 0 ? i - 1 : wrap ? i + w - 1 : -1, r = x < w - 1 ? i + 1 : wrap ? i - w + 1 : -1, u = i >= w ? w : 0, d = i < n - w ? w : 0; near[0] = l; near[1] = r; near[2] = u ? i - w : -1; near[3] = d ? i + w : -1; near[4] = l >= 0 && u ? l - w : -1; near[5] = r >= 0 && u ? r - w : -1; near[6] = l >= 0 && d ? l + w : -1; near[7] = r >= 0 && d ? r + w : -1 }
  for (let i = 0; i < n; i++) { const x = i % w; if (!dry[i]) { to[i] = -1; continue } eight(i); let mouth = -1; for (const j of near) if (j >= 0 && !dry[j]) { mouth = j; break } if (mouth >= 0 || i < w || i >= n - w || (!wrap && (x === 0 || x === w - 1))) { to[i] = mouth >= 0 ? mouth : -1; fill[i] = z[i]; heap.push(z[i], i) } }
  let m = 0
  while (heap.size) {
    const i = heap.pop()
    order[m++] = i
    if (!(m & 65535)) report((m / n) * 0.6, 'flow')
    eight(i)
    for (const j of near) if (j >= 0 && to[j] === -2) { to[j] = i; fill[j] = Math.max(z[j], fill[i] + 0.001); heap.push(fill[j], j) }
  }
  const outlet = new Int32Array(n).fill(-1)
  for (let t = 0; t < m; t++) { const i = order[t], j = to[i]; outlet[i] = j >= 0 && dry[j] ? outlet[j] : i }
  return { k, w, h, n, m, z, dry, wet, to, order, fill, outlet }
}
/** 프로빈스가 든 유역과 지나는 강. basinOf는 물이 나가는 칸 → 유역 ID */
function attach(W: World, f: { k: number; w: number; outlet: Int32Array }, basinOf: Map<number, string>): World {
  const basins = W.basins.map((b) => ({ ...b, size: 0 })), provinces = W.provinces.map((p) => { const { basin: _, ...q } = p; if (q.made?.rivers) { delete q.rivers; q.made = { ...q.made }; delete q.made.rivers } return q as Province })
  const N = provinces.length + 1, votes = Array.from({ length: N }, () => new Map<string, number>()), through = Array.from({ length: N }, () => new Set<string>())
  for (let y = 0; y < W.h; y++) for (let x = 0; x < W.w; x++) { const l = W.label[y * W.w + x]; if (!l) continue; const id = basinOf.get(f.outlet[((y / f.k) | 0) * f.w + ((x / f.k) | 0)]); if (id) votes[l].set(id, (votes[l].get(id) ?? 0) + 1) }
  for (const r of W.rivers) for (let a = 0; a < r.points.length; a += 2) { const l = W.label[Math.min(W.h - 1, r.points[a + 1] | 0) * W.w + Math.min(W.w - 1, r.points[a] | 0)]; if (l) through[l].add(r.name) }
  provinces.forEach((p, i) => {
    if (p.kind === 'sea') return
    const v = [...votes[i + 1]].sort((a, b) => b[1] - a[1])[0]
    if (v) { p.basin = v[0]; const b = basins.find((x) => x.id === v[0]); if (b) b.size++ }
    if (through[i + 1].size && !p.rivers) { p.rivers = [...through[i + 1]].slice(0, 6); p.made = { ...p.made, rivers: 1 } }
  })
  return { ...W, provinces, basins }
}
/** 강은 그대로 두고, 새로 나눈 프로빈스에 유역과 강 이름을 다시 적는다 */
export function reattach(W: World): World {
  if (!W.rivers.length || W.origin.elevation === 'none') return W
  const f = flood(W, () => {}), of = new Map<number, string>()
  for (const r of W.rivers) if (r.basin && W.basins.some((b) => b.id === r.basin)) { const n = r.points.length, at = (a: number) => Math.min(f.h - 1, (r.points[a + 1] / f.k) | 0) * f.w + Math.min(f.w - 1, (r.points[a] / f.k) | 0); for (const i of [at(n - 2), at(n - 4)]) if (f.outlet[i] === i && !of.has(i)) { of.set(i, r.basin); break } }
  return attach(W, f, of)
}
export function makeRivers(W: World, o: RiverOptions = {}, report: Report = () => {}): World {
  if (W.origin.land === 'none') fail('needLand')
  if (W.origin.elevation === 'none') fail('needHeights')
  if (locked(W.origin.rivers)) return W
  const f = flood(W, report), { k, w, n, m, z, dry, wet, to, order, fill, outlet } = f
  const flow = Float64Array.from(wet)
  for (let t = m - 1; t >= 0; t--) { const i = order[t], j = to[i]; if (j >= 0 && dry[j]) flow[j] += flow[i] }
  // 강이 시작하는 물의 양은 육지 넓이에 비례한다. 지도의 크기가 달라도 강의 밀도가 비슷하다
  let total = 0, top = 0
  for (let t = 0; t < m; t++) { total += wet[order[t]]; if (flow[order[t]] > top) top = flow[order[t]] }
  const need = Math.max(total / Math.max(1, m) * 60, (total / 700) / Math.max(0.1, o.density ?? 1)), best = new Int32Array(n).fill(-1), heads: number[] = []
  for (let t = m - 1; t >= 0; t--) { const i = order[t], j = to[i]; if (flow[i] < need) continue; if (j >= 0 && dry[j] && (best[j] < 0 || flow[i] > flow[best[j]])) best[j] = i }
  // 하구와, 더 큰 물줄기에 밀린 지류가 강 하나의 시작이다
  for (let t = 0; t < m; t++) { const i = order[t], j = to[i]; if (flow[i] >= need && (!(j >= 0 && dry[j]) || best[j] !== i)) heads.push(i) }
  const name = nameMaker(W.seed, 'rivers'), rivers: River[] = [], basinSize = new Map<number, number>()
  for (let t = 0; t < m; t++) basinSize.set(outlet[order[t]], (basinSize.get(outlet[order[t]]) ?? 0) + 1)
  const mains = [...basinSize].filter(([i, c]) => c > m * 0.002 && flow[i] >= need).sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, 80), basinId = new Map(mains.map(([i], x) => [i, 'b' + (x + 1)])), basins: Basin[] = []
  for (const mouth of heads.sort((a, b) => flow[b] - flow[a] || a - b).slice(0, 1500)) {
    const pts: number[] = []
    const push = (i: number) => pts.push(Math.round(((i % w) + 0.5) * k * 10) / 10, Math.round((((i / w) | 0) + 0.5) * k * 10) / 10)
    for (let i = mouth; i >= 0; i = best[i]) push(i)
    pts.reverse(); for (let a = 0; a < pts.length; a += 2) { const t = pts[a]; pts[a] = pts[a + 1]; pts[a + 1] = t }
    if (to[mouth] >= 0) push(to[mouth])
    if (pts.length < 8) continue
    const id = basinId.get(outlet[mouth]) ?? '', main = mouth === outlet[mouth], title = name('river')
    rivers.push({ id: 'w' + (rivers.length + 1), ...title, points: pts, flow: Math.round(Math.sqrt(flow[mouth] / top) * 1000) / 1000, basin: id, made: 1 })
    if (main && id) basins.push({ id, name: title.name, names: title.names, size: 0 })
  }
  report(0.8, 'basins')
  let land = W.land
  if (o.lakes && W.origin.land === 'generated' && !locked(W.origin.label)) {
    land = land.slice()
    for (let i = 0; i < land.length; i++) { const j = ((((i / W.w) | 0) / k) | 0) * w + (((i % W.w) / k) | 0); if (land[i] === LAND.lake) land[i] = LAND.land; if (land[i] === LAND.land && dry[j] && fill[j] - z[j] > 45 && W.real[i] === 0) land[i] = LAND.lake }
    // 몇 칸짜리 웅덩이는 호수로 두지 않는다
    const least = Math.max(12, land.length / 20_000), c = components(W.w, W.h, W.view.wrap, (i) => land[i] === LAND.lake, () => true)
    for (let i = 0; i < land.length; i++) if (c.id[i] >= 0 && c.sizes[c.id[i]] < least) land[i] = LAND.land
  }
  const next: World = { ...W, land, rivers, basins, origin: { ...W.origin, rivers: 'generated' } }
  return attach(next, f, basinId)
}

export interface GroundOptions { warmth?: number; /** 농지의 몫 0–1 */ farms?: number }
/** 지형 유형. 고도와 기복, 기온, 비로 정한다 */
export function makeGround(W: World, o: GroundOptions = {}, report: Report = () => {}): World {
  if (W.origin.elevation === 'none') fail('needHeights')
  const { w, h } = W, lat = latitudes(W), ground = new Uint8Array(w * h), near = new Int32Array(4), km = Math.sqrt(cellAreas(W)[h >> 1]), id = (g: (typeof GROUNDS)[number]) => GROUNDS.indexOf(g), vary = noise3(W.seed, 'ground'), farms = o.farms ?? 0.5
  const river = new Uint8Array(w * h)
  for (const r of W.rivers) for (let a = 0; a + 3 < r.points.length; a += 2) { const [x, y, X, Y] = r.points.slice(a, a + 4), n = Math.max(1, Math.ceil(Math.hypot(X - x, Y - y))); for (let s = 0; s <= n; s++) { const u = Math.min(w - 1, (x + ((X - x) * s) / n) | 0), v = Math.min(h - 1, (y + ((Y - y) * s) / n) | 0); river[v * w + u] = 1 } }
  // 기복은 두 칸 밖까지의 높이 차이를 20km 기준으로 본다
  for (let y = 0; y < h; y++) {
    if (!(y & 31)) report(y / h, 'ground')
    for (let x = 0; x < w; x++) {
      const i = y * w + x
      if (W.land[i] === LAND.sea) { ground[i] = id('ocean'); continue }
      if (W.land[i] === LAND.lake) { ground[i] = id('water'); continue }
      const z = height(W, i), v = vary(x * 0.045, y * 0.045, 0.5), t = temperature(lat[y], z, o.warmth) + v * 3, p = W.origin.climate === 'none' ? 700 : W.rain[i]
      around(i, w, h, W.view.wrap, near)
      let low = z, high = z, wet = river[i]
      for (const j of near) if (j >= 0) { const q = Math.max(0, height(W, j)); if (W.land[j] === LAND.land) { if (q < low) low = q; if (q > high) high = q } wet |= river[j] }
      // 칸이 클수록 안쪽의 기복이 깎여 보이므로 칸 크기의 제곱근만큼 되돌린다
      const slope = ((high - low) / Math.max(1, 2 * km)) * 20 * Math.max(1, Math.sqrt(km / 8))
      ground[i] = id(
        t < -9 || W.climate[i] === 5 && t < -6 ? 'ice' : z > 2100 && slope > 200 || slope > 480 || z > 4200 ? 'mountain' : z > 900 && slope < 230 ? 'plateau' : slope > 190 || z > 1000 ? 'hills'
          : p < 260 && t > 2 && (!wet || p < 60) ? 'desert' : wet && z < 120 && p > 1100 && v > 0 || p > 1500 && z < 40 && slope < 25 && v > 0.25 ? 'wetland'
            : t > 4 && p > 380 && p < 1700 && slope < 170 && (wet ? 0.35 : 0) + farms * 0.9 - 0.4 + v * 0.7 > 0 ? 'farmland' : p > 460 + Math.max(0, t) * 14 + v * 220 ? 'forest' : 'plains')
    }
  }
  return perProvince({ ...W, ground, origin: { ...W.origin, ground: 'generated' } })
}
