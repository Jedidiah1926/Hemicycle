// 지도 도형을 그리기 좋은 모양으로 바꾼다: 세모로 나눈 면, 이웃마다 묶은 경계선, 확대 수준별 단순화, 화면 밖을 거르는 칸.
// 이웃한 두 프로빈스는 같은 꼭짓점을 함께 줄이므로 단순화해도 사이가 벌어지지 않는다. 게임의 영토 · 이웃 판정에는 쓰지 않는다 (그것은 core/geography가 맡는다).
import earcut from 'earcut'
import { anchor, areaOf, rings as ringsOf, type Ring } from '../core/geography/shapes'
import type { Shape } from '../core/geography/types'

export const NONE = 0xffffffff
/** 면의 꼭짓점 · 경계 선분은 칸 차례로 늘어놓는다. 보이는 칸의 범위만 그린다 */
export interface Level {
  /** 이 상세도가 화면에서 달라 보이지 않는 가장 큰 크기 (지도 단위) */
  tolerance: number
  pos: Float32Array
  prov: Uint32Array
  index: Uint32Array
  /** 선분마다 x1 y1 x2 y2 시작거리 */
  seg: Float32Array
  /** 선분마다 이쪽 · 저쪽 프로빈스 (저쪽이 없으면 NONE) */
  pair: Uint32Array
  /** 칸마다 면 시작 · 끝, 선분 시작 · 끝 */
  cells: Uint32Array
  /** 프로빈스마다 고리의 꼭짓점 시작 번호. 캔버스가 길을 만들 때 쓴다 */
  ringStart: Uint32Array
  ringOf: Uint32Array
  ringPos: Float32Array
}
export interface Mesh {
  count: number
  origin: [number, number]
  size: [number, number]
  levels: Level[]
  /** 칸마다 그 안의 도형을 모두 담는 네모 (원점 기준) */
  cellBox: Float32Array
  /** 프로빈스마다 네모 · 중심 · 넓이: x1 y1 x2 y2 cx cy area */
  sites: Float32Array
  /** 이웃 쌍 */
  near: Uint32Array
  /** 이웃한 프로빈스 사이의 보통 거리 */
  step: number
}
const SITE = 7
export const siteOf = (m: Mesh, i: number) => m.sites.subarray(i * SITE, i * SITE + SITE)

/** 지도 도형 → 원점을 뺀 고리 */
export const readRings = (shapes: Shape[], [ox, oy]: [number, number]): Ring[][] =>
  shapes.map((s) => { try { return ringsOf(s).map((r) => r.map(([x, y]) => [x - ox, y - oy] as [number, number])) } catch { return [] } })

const contains = (r: Ring, x: number, y: number) => {
  let hit = false
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [ax, ay] = r[i], [bx, by] = r[j]
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) hit = !hit
  }
  return hit
}
const signed = (r: Ring) => { let n = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) n += (r[j][0] - r[0][0]) * (r[i][1] - r[0][1]) - (r[i][0] - r[0][0]) * (r[j][1] - r[0][1]); return n / 2 }
/** 짝수-홀수 규칙의 면을 세모로. 구멍은 자신을 담은 가장 작은 바깥 고리에 붙인다 */
export function triangulate(list: Ring[]): { points: number[]; index: number[] } {
  const points: number[] = [], index: number[] = []
  const add = (outer: Ring, holes: Ring[]) => {
    const flat: number[] = [], starts: number[] = []
    for (const r of [outer, ...holes]) { if (r !== outer) starts.push(flat.length / 2); for (const p of r) flat.push(p[0], p[1]) }
    const base = points.length / 2
    for (const i of earcut(flat, starts.length ? starts : undefined)) index.push(base + i)
    for (const v of flat) points.push(v)
  }
  if (list.length === 1) add(list[0], [])
  else {
    const outers = list.filter((r) => signed(r) > 0).map((ring) => ({ ring, area: signed(ring), holes: [] as Ring[] })).sort((a, b) => a.area - b.area)
    for (const h of list) if (signed(h) <= 0) {
      const x = (h[0][0] + h[1][0]) / 2, y = (h[0][1] + h[1][1]) / 2, size = -signed(h)
      outers.find((o) => o.area >= size && contains(o.ring, x, y))?.holes.push(h)
    }
    for (const o of outers) add(o.ring, o.holes)
  }
  return { points, index }
}

/** 더글러스-패커. 꼭짓점마다 "이만큼 허용하면 없어진다"는 값을 적는다 */
function weigh(ids: Int32Array, from: number, to: number, size: number, start: number, px: Float64Array, py: Float64Array, weight: Float64Array) {
  const at = (i: number) => ids[start + (i % size)], stack: [number, number, number][] = [[from, to, Infinity]]
  while (stack.length) {
    const [a, b, limit] = stack.pop()!
    if (b - a < 2) continue
    const p = at(a), q = at(b), dx = px[q] - px[p], dy = py[q] - py[p], l = dx * dx + dy * dy
    let top = -1, best = a + 1
    for (let i = a + 1; i < b; i++) {
      const v = at(i), ex = px[v] - px[p], ey = py[v] - py[p], t = l ? Math.max(0, Math.min(1, (ex * dx + ey * dy) / l)) : 0, d = Math.hypot(ex - t * dx, ey - t * dy)
      if (d > top) { top = d; best = i }
    }
    const w = Math.min(limit, top), v = at(best)
    if (w > weight[v]) weight[v] = w
    stack.push([a, best, w], [best, b, w])
  }
}

export function buildMesh(shapes: Shape[], viewBox: number[], given?: Ring[][]): Mesh {
  const origin: [number, number] = [viewBox[0], viewBox[1]], all = given ?? readRings(shapes, origin), n = all.length, size: [number, number] = [viewBox[2], viewBox[3]], span = Math.max(size[0], size[1])
  // ----- 꼭짓점을 모은다. 지도 폭의 400만분의 1 안에 있으면 같은 점이다 -----
  const grain = span / 4e6, table = new Map<number, number>()
  let total = 0, ringCount = 0
  for (const l of all) for (const r of l) { total += r.length; ringCount++ }
  const ids = new Int32Array(total), px = new Float64Array(total), py = new Float64Array(total), start = new Uint32Array(ringCount + 1), owner = new Uint32Array(ringCount), sites = new Float32Array(n * SITE)
  let points = 0, at = 0, ring = 0
  all.forEach((l, i) => {
    const box = [Infinity, Infinity, -Infinity, -Infinity]
    for (const r of l) {
      owner[ring] = i; start[ring++] = at
      for (const [x, y] of r) {
        if (x < box[0]) box[0] = x; if (y < box[1]) box[1] = y; if (x > box[2]) box[2] = x; if (y > box[3]) box[3] = y
        const key = (Math.round(x / grain) + 16777216) * 67108864 + Math.round(y / grain) + 16777216
        let id = table.get(key)
        if (id === undefined) { id = points++; table.set(key, id); px[id] = x; py[id] = y }
        ids[at++] = id
      }
    }
    const c = l.length ? anchor(l) : [0, 0]
    sites.set(l.length ? [...box, c[0], c[1], areaOf(l)] : [0, 0, 0, 0, 0, 0, 0], i * SITE)
  })
  start[ring] = total
  table.clear()
  // ----- 선분의 맞은편을 찾는다 -----
  const other = new Uint32Array(total).fill(NONE), twin = new Uint8Array(total), edges = new Map<number, number>()
  const next = (i: number, r: number) => (i + 1 < start[r + 1] ? i + 1 : start[r])
  const ringAt = new Uint32Array(total)
  for (let r = 0; r < ring; r++) for (let i = start[r]; i < start[r + 1]; i++) {
    ringAt[i] = r
    const a = ids[i], b = ids[next(i, r)]
    if (a === b) continue
    const key = a < b ? a * 67108864 + b : b * 67108864 + a, was = edges.get(key)
    if (was === undefined) edges.set(key, i)
    else if (owner[ringAt[was]] !== owner[r]) { other[i] = owner[ringAt[was]]; other[was] = owner[r]; twin[i] = 1; edges.delete(key) }
  }
  edges.clear()
  const finder = createFinder(all, sites, size)
  // 꼭짓점이 어긋난 지도: 선분 가운데에서 바깥으로 조금 나간 자리에 있는 도형을 이웃으로 본다
  for (let r = 0; r < ring; r++) for (let i = start[r]; i < start[r + 1]; i++) {
    if (other[i] !== NONE) continue
    const a = ids[i], b = ids[next(i, r)], dx = px[b] - px[a], dy = py[b] - py[a], l = Math.hypot(dx, dy), me = owner[r]
    if (!l) continue
    const mx = (px[a] + px[b]) / 2, my = (py[a] + py[b]) / 2, far = Math.min(span * 0.002, 0.12 * Math.sqrt(sites[me * SITE + 6]))
    for (const d of [far * 0.15, far]) {
      const hit = finder(mx + (dy / l) * d, my - (dx / l) * d, me)
      if (hit >= 0) { other[i] = hit; break }
    }
  }
  const pairs = new Set<number>()
  for (let i = 0; i < total; i++) if (other[i] !== NONE) { const a = owner[ringAt[i]], b = other[i]; pairs.add(a < b ? a * 67108864 + b : b * 67108864 + a) }
  const near = new Uint32Array(pairs.size * 2)
  { let k = 0; for (const p of pairs) { near[k++] = Math.floor(p / 67108864); near[k++] = p % 67108864 } }
  const gaps: number[] = []
  for (let k = 0; k < near.length; k += 2 * Math.max(1, near.length >> 13)) gaps.push(Math.hypot(sites[near[k] * SITE + 4] - sites[near[k + 1] * SITE + 4], sites[near[k] * SITE + 5] - sites[near[k + 1] * SITE + 5]))
  const step = gaps.length ? gaps.sort((a, b) => a - b)[gaps.length >> 1] : Math.sqrt((size[0] * size[1]) / Math.max(1, n))
  // ----- 단순화: 세 프로빈스가 만나는 점은 지우지 않는다 -----
  const weight = new Float64Array(points)
  for (let r = 0; r < ring; r++) {
    const s = start[r], m = start[r + 1] - s, turns: number[] = []
    for (let i = 0; i < m; i++) if (other[s + i] !== other[s + ((i + m - 1) % m)]) { turns.push(i); weight[ids[s + i]] = Infinity }
    if (!turns.length) {
      // 섬: 가장 먼 두 점을 잡고 둘로 나눈다
      let far = 0, top = -1
      for (let i = 1; i < m; i++) { const d = Math.hypot(px[ids[s + i]] - px[ids[s]], py[ids[s + i]] - py[ids[s]]); if (d > top) { top = d; far = i } }
      weight[ids[s]] = Math.max(weight[ids[s]], top); weight[ids[s + far]] = Math.max(weight[ids[s + far]], top)
      turns.push(0, far)
    }
    turns.forEach((a, k) => weigh(ids, a, k + 1 < turns.length ? turns[k + 1] : turns[0] + m, m, s, px, py, weight))
  }
  // ----- 칸 차례 -----
  const side = Math.max(1, Math.min(40, Math.round(Math.sqrt(n / 24)))), cellOf = new Uint32Array(n), bound = (v: number, l: number) => Math.max(0, Math.min(side - 1, Math.floor((v / (l || 1)) * side)))
  for (let i = 0; i < n; i++) cellOf[i] = bound(sites[i * SITE + 5], size[1]) * side + bound(sites[i * SITE + 4], size[0])
  const order = Uint32Array.from({ length: n }, (_, i) => i).sort((a, b) => cellOf[a] - cellOf[b] || a - b), cells = side * side, cellBox = new Float32Array(cells * 4)
  for (let c = 0; c < cells; c++) cellBox.set([Infinity, Infinity, -Infinity, -Infinity], c * 4)
  for (let i = 0; i < n; i++) {
    const c = cellOf[i] * 4, s = i * SITE
    if (!sites[s + 6]) continue
    cellBox[c] = Math.min(cellBox[c], sites[s]); cellBox[c + 1] = Math.min(cellBox[c + 1], sites[s + 1]); cellBox[c + 2] = Math.max(cellBox[c + 2], sites[s + 2]); cellBox[c + 3] = Math.max(cellBox[c + 3], sites[s + 3])
  }
  const firstRing = new Uint32Array(n + 1)
  for (let r = 0; r < ring; r++) firstRing[owner[r] + 1] = r + 1
  for (let i = 1; i <= n; i++) firstRing[i] = Math.max(firstRing[i], firstRing[i - 1])

  function level(tolerance: number): Level {
    const pos: number[] = [], prov: number[] = [], index: number[] = [], seg: number[] = [], pair: number[] = [], range = new Uint32Array(cells * 4)
    const ringStart: number[] = [], ringPos: number[] = [], ringOf = new Uint32Array(n + 1), kept: Ring[][] = Array(n)
    let cell = -1
    const close = () => { if (cell >= 0) { range[cell * 4 + 1] = index.length; range[cell * 4 + 3] = seg.length / 5 } }
    for (const i of order) {
      if (cellOf[i] !== cell) { close(); cell = cellOf[i]; range[cell * 4] = index.length; range[cell * 4 + 2] = seg.length / 5 }
      const list: Ring[] = [], widest = { area: -1, r: -1 }
      for (let r = firstRing[i]; r < firstRing[i + 1]; r++) {
        const s = start[r], m = start[r + 1] - s, out: Ring = []
        let dist = 0, last = -1, first = -1
        const draw = (a: number, b: number) => {
          const p = ids[s + a], q = ids[s + b], o = other[s + a]
          const l = Math.hypot(px[q] - px[p], py[q] - py[p])
          // 두 쪽이 같은 꼭짓점을 쓰는 선분은 한 번만 그린다
          if (l && !(twin[s + a])) { seg.push(px[p], py[p], px[q], py[q], dist); pair.push(i, o) }
          dist += l
        }
        for (let k = 0; k < m; k++) {
          const v = ids[s + k]
          if (tolerance && weight[v] < tolerance) continue
          out.push([px[v], py[v]])
          if (last >= 0) draw(last, k); else first = k
          last = k
        }
        if (last >= 0 && last !== first) draw(last, first)
        if (out.length > 2) list.push(out)
        else { const a = (sites[i * SITE + 2] - sites[i * SITE]) * (sites[i * SITE + 3] - sites[i * SITE + 1]); if (a > widest.area) { widest.area = a; widest.r = r } }
      }
      // 모두 사라질 만큼 작은 프로빈스도 점으로는 남긴다
      if (!list.length && widest.r >= 0) { const s = start[widest.r], m = start[widest.r + 1] - s; list.push([0, Math.floor(m / 3), Math.floor((2 * m) / 3)].map((k) => [px[ids[s + k]], py[ids[s + k]]] as [number, number])) }
      kept[i] = list
      const t = triangulate(list), base = pos.length / 2
      for (const v of t.points) pos.push(v)
      for (let k = 0; k < t.points.length / 2; k++) prov.push(i)
      for (const v of t.index) index.push(base + v)
    }
    close()
    kept.forEach((l, i) => { ringOf[i] = ringStart.length; for (const r of l) { ringStart.push(ringPos.length / 2); for (const p of r) ringPos.push(p[0], p[1]) } })
    ringOf[n] = ringStart.length; ringStart.push(ringPos.length / 2)
    return { tolerance, pos: new Float32Array(pos), prov: new Uint32Array(prov), index: new Uint32Array(index), seg: new Float32Array(seg), pair: new Uint32Array(pair), cells: range, ringStart: new Uint32Array(ringStart), ringOf, ringPos: new Float32Array(ringPos) }
  }
  // 꼭짓점이 적으면 단순화한 것을 따로 두지 않는다
  const levels = [level(0)], base = span / 1400
  for (const t of total > 20000 ? [base / 6, base * 0.7] : []) { const l = level(t); if (l.index.length < levels[levels.length - 1].index.length * 0.8) levels.push(l) }
  return { count: n, origin, size, levels, cellBox, sites, near, step }
}

/** 점이 어느 도형 안에 있는가. 겹치면 나중에 그린 것. except는 빼고 찾는다 */
export function createFinder(all: Ring[][], sites: Float32Array, size: [number, number]) {
  const n = all.length, side = Math.max(1, Math.min(256, Math.ceil(Math.sqrt(n)))), cells: number[][] = Array.from({ length: side * side }, () => []), c = (v: number, l: number) => Math.max(0, Math.min(side - 1, Math.floor((v / (l || 1)) * side)))
  for (let i = 0; i < n; i++) {
    const s = i * SITE
    if (!sites[s + 6]) continue
    for (let y = c(sites[s + 1], size[1]); y <= c(sites[s + 3], size[1]); y++) for (let x = c(sites[s], size[0]); x <= c(sites[s + 2], size[0]); x++) cells[y * side + x].push(i)
  }
  return (x: number, y: number, except = -1) => {
    const l = cells[c(y, size[1]) * side + c(x, size[0])]
    for (let k = l.length - 1; k >= 0; k--) {
      const i = l[k], s = i * SITE
      if (i === except || x < sites[s] || x > sites[s + 2] || y < sites[s + 1] || y > sites[s + 3]) continue
      let hit = false
      for (const r of all[i]) if (contains(r, x, y)) hit = !hit
      if (hit) return i
    }
    return -1
  }
}
/** 그린 모양으로 점을 찾는다. 공간 엔진의 pick과 같은 답을 주되 이웃 계산을 기다리지 않는다 */
export function createPicker(m: Mesh) {
  const { ringOf, ringStart, ringPos } = m.levels[0], n = m.count, all: Ring[][] = Array(n)
  // 고리는 물어본 도형만 푼다
  const view = new Proxy(all, { get: (t, k) => (k === 'length' ? n : (t[+(k as string)] ??= read(+(k as string)))) })
  const read = (i: number) => { const out: Ring[] = []; for (let r = ringOf[i]; r < ringOf[i + 1]; r++) { const ring: Ring = []; for (let p = ringStart[r]; p < ringStart[r + 1]; p++) ring.push([ringPos[p * 2], ringPos[p * 2 + 1]]); out.push(ring) } return out }
  const find = createFinder(view, m.sites, m.size)
  return { at: (x: number, y: number) => find(x - m.origin[0], y - m.origin[1]), rings: (i: number): Ring[] => view[i].map((r) => r.map(([x, y]) => [x + m.origin[0], y + m.origin[1]] as [number, number])) }
}
/** 이 확대에서 쓸 상세도: 한 픽셀보다 작은 차이는 버린다 */
export const pickLevel = (m: Mesh, perPixel: number) => { let best = 0; m.levels.forEach((l, i) => { if (l.tolerance <= perPixel * 0.75) best = i }); return best }
/** 네모에 걸친 칸의 범위를 이어 붙인다. kind 0 면, 1 선분 */
export function visible(m: Mesh, level: number, box: [number, number, number, number], kind: 0 | 1): [number, number][] {
  const out: [number, number][] = [], c = m.levels[level].cells
  for (let i = 0; i < m.cellBox.length / 4; i++) {
    const b = i * 4, from = c[b + kind * 2], to = c[b + kind * 2 + 1]
    if (to <= from || m.cellBox[b] > box[2] || m.cellBox[b + 2] < box[0] || m.cellBox[b + 1] > box[3] || m.cellBox[b + 3] < box[1]) continue
    const last = out[out.length - 1]
    if (last && last[1] === from) last[1] = to; else out.push([from, to])
  }
  return out
}
export const transfers = (m: Mesh) => [m.cellBox, m.sites, m.near, ...m.levels.flatMap((l) => [l.pos, l.prov, l.index, l.seg, l.pair, l.cells, l.ringStart, l.ringOf, l.ringPos])].map((a) => a.buffer)
