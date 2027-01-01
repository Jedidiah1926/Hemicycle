// 이웃 · 맞닿은 길이 · 위치 검색. 도형이 바뀐 곳과 그 이웃만 다시 잰다
import { prepare, sharedBorder, tolerance, type Site as Base } from '../electoral/geometry'
import { anchor, inside, rings } from './shapes'
import type { Key, Shape } from './types'

export type Box = [number, number, number, number]
export interface Site extends Base {
  key: Key
  /** 가장 넓은 땅덩어리의 중심. 거리와 이름표는 이 점을 쓴다 */
  x: number
  y: number
  /** 이웃을 잰 성긴 둘레. 남는 길이가 바다에 닿은 쪽이다 */
  outer: number
}
/** 겹치는 네모를 칸으로 찾는다. 지도 전체를 돌지 않는다 */
class Cells {
  private cells = new Map<number, Set<Key>>()
  private placed = new Map<Key, number[]>()
  private cols: number
  constructor(private view: Box, private size: number) { this.cols = Math.ceil((view[2] - view[0]) / size) + 4 }
  private *span(b: Box) {
    const c = (v: number, o: number, n: number) => Math.max(-1, Math.min(n, Math.floor((v - o) / this.size)))
    const nx = this.cols - 2, ny = Math.ceil((this.view[3] - this.view[1]) / this.size) + 2
    for (let y = c(b[1], this.view[1], ny), y2 = c(b[3], this.view[1], ny); y <= y2; y++)
      for (let x = c(b[0], this.view[0], nx), x2 = c(b[2], this.view[0], nx); x <= x2; x++) yield (y + 1) * this.cols + x + 1
  }
  add(key: Key, b: Box) {
    const at = [...this.span(b)]
    this.placed.set(key, at)
    for (const c of at) { const s = this.cells.get(c); if (s) s.add(key); else this.cells.set(c, new Set([key])) }
  }
  remove(key: Key) {
    for (const c of this.placed.get(key) ?? []) this.cells.get(c)?.delete(key)
    this.placed.delete(key)
  }
  near(b: Box) {
    const out = new Set<Key>()
    for (const c of this.span(b)) for (const k of this.cells.get(c) ?? []) out.add(k)
    return out
  }
}
const grow = (b: Box, by: number): Box => [b[0] - by, b[1] - by, b[2] + by, b[3] + by]
const median = (v: number[]) => (v.length ? v.sort((a, b) => a - b)[v.length >> 1] : 0)

export interface Topology {
  site(key: Key): Site | undefined
  /** 이웃 → 맞닿은 길이(지도 단위) */
  borders(key: Key): ReadonlyMap<Key, number>
  /** 이웃한 프로빈스 사이의 보통 거리 */
  readonly step: number
  at(x: number, y: number): Key | null
  within(box: Box): Key[]
  nearest(x: number, y: number, count: number, accept?: (key: Key) => boolean): Key[]
  /** 도형이 바뀌거나 없어진 곳만 고친다 */
  update(changed: Iterable<Key>): void
}
export function createTopology(shapes: ReadonlyMap<Key, Shape>, viewBox: number[]): Topology {
  const sites = new Map<Key, Site>(), links = new Map<Key, Map<Key, number>>(), none: ReadonlyMap<Key, number> = new Map()
  const view: Box = [viewBox[0], viewBox[1], viewBox[0] + viewBox[2], viewBox[1] + viewBox[3]]
  const measure = (s: Shape): Site => {
    const r = rings(s), base = prepare(s.key, r), [x, y] = anchor(r)
    let outer = 0
    for (const l of base.rings) l.forEach((p, i) => { const q = l[(i + 1) % l.length]; outer += Math.hypot(p[0] - q[0], p[1] - q[1]) })
    return { ...base, key: s.key, x, y, outer }
  }
  for (const s of shapes.values()) sites.set(s.key, measure(s))
  const limit = tolerance([...sites.values()].map((s) => s.geo))
  const width = [...sites.values()].map((s) => Math.max(s.geo.box[2] - s.geo.box[0], s.geo.box[3] - s.geo.box[1]))
  const size = Math.max(median(width) || 0, Math.max(viewBox[2], viewBox[3]) / 400, 1e-6)
  const cells = new Cells(view, size)
  for (const s of sites.values()) if (s.geo.area > 0) cells.add(s.key, s.geo.box)
  let order = new Map([...shapes.keys()].map((k, i) => [k, i])), step = 0
  const join = (s: Site, all: boolean) => {
    if (!(s.geo.area > 0)) return
    for (const k of cells.near(grow(s.geo.box, limit))) {
      if (k === s.key || (!all && order.get(k)! < order.get(s.key)!)) continue
      const length = sharedBorder(s, sites.get(k)!, limit)
      if (!length) continue
      links.get(s.key)!.set(k, length)
      links.get(k)!.set(s.key, length)
    }
  }
  for (const k of sites.keys()) links.set(k, new Map())
  for (const s of sites.values()) join(s, false)
  const pace = () => {
    const d: number[] = []
    for (const [k, l] of links) for (const j of l.keys()) if (k < j) d.push(Math.hypot(sites.get(k)!.x - sites.get(j)!.x, sites.get(k)!.y - sites.get(j)!.y))
    return median(d) || size
  }
  // 도형 좌표는 물어본 곳만 잠깐 기억한다
  const recent = new Map<Key, ReturnType<typeof rings>>()
  const outlineOf = (k: Key) => {
    let r = recent.get(k)
    if (!r) { if (recent.size > 200) recent.clear(); recent.set(k, r = rings(shapes.get(k)!)) }
    return r
  }
  return {
    site: (k) => sites.get(k),
    borders: (k) => links.get(k) ?? none,
    get step() { return step ||= pace() },
    at(x, y) {
      // 겹쳐 그린 지도에서는 나중에 그린 도형이 위에 보인다
      const hits = [...cells.near([x, y, x, y])].filter((k) => { const b = sites.get(k)!.geo.box; return x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3] && inside(outlineOf(k), x, y) })
      return hits.length ? hits.reduce((a, b) => (order.get(b)! > order.get(a)! ? b : a)) : null
    },
    within: (b) => [...cells.near(b)].filter((k) => { const g = sites.get(k)!.geo.box; return g[0] <= b[2] && g[2] >= b[0] && g[1] <= b[3] && g[3] >= b[1] }).sort((a, c) => order.get(a)! - order.get(c)!),
    nearest(x, y, count, accept = () => true) {
      const far = (k: Key) => Math.hypot(sites.get(k)!.x - x, sites.get(k)!.y - y), whole = 2 * (Math.hypot(viewBox[2], viewBox[3]) + Math.hypot(x - view[0], y - view[1]))
      for (let r = size * 2; ; r *= 2) {
        const hits = [...cells.near([x - r, y - r, x + r, y + r])].filter(accept).map((k) => [far(k), k] as const).filter(([d]) => d <= r || r > whole)
        if (hits.length >= count || r > whole) return hits.sort((a, b) => a[0] - b[0] || order.get(a[1])! - order.get(b[1])!).slice(0, count).map((h) => h[1])
      }
    },
    update(changed) {
      const list = [...new Set(changed)]
      for (const k of list) {
        for (const j of links.get(k)?.keys() ?? []) links.get(j)?.delete(k)
        links.delete(k); sites.delete(k); cells.remove(k); recent.delete(k)
      }
      order = new Map([...shapes.keys()].map((k, i) => [k, i]))
      const fresh = list.filter((k) => shapes.has(k)).map((k) => measure(shapes.get(k)!))
      for (const s of fresh) { sites.set(s.key, s); links.set(s.key, new Map()); if (s.geo.area > 0) cells.add(s.key, s.geo.box) }
      for (const s of fresh) join(s, true)
      step = 0
    },
  }
}
