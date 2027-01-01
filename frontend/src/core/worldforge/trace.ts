// 격자 ↔ 도형. 이웃한 프로빈스가 같은 선을 함께 쓰므로 경계를 다듬어도 틈이나 겹침이 생기지 않는다
import { rings as ringsOf } from '../geography/shapes'
import type { Shape } from '../geography/types'
import type { P } from './projection'

interface Arc { a: number; b: number; right: number; left: number; points: number[] }
function simplify(p: number[], eps: number): number[] {
  const n = p.length / 2
  if (n < 3) return p
  const keep = new Uint8Array(n); keep[0] = keep[n - 1] = 1
  const run = (from: number, to: number) => {
    const stack = [[from, to]]
    while (stack.length) {
      const [s, e] = stack.pop()!, ax = p[s * 2], ay = p[s * 2 + 1], dx = p[e * 2] - ax, dy = p[e * 2 + 1] - ay, L = Math.hypot(dx, dy) || 1
      let best = eps, at = -1
      for (let i = s + 1; i < e; i++) { const d = Math.abs(dy * (p[i * 2] - ax) - dx * (p[i * 2 + 1] - ay)) / L; if (d > best) { best = d; at = i } }
      if (at > 0) { keep[at] = 1; stack.push([s, at], [at, e]) }
    }
  }
  if (p[0] === p[(n - 1) * 2] && p[1] === p[(n - 1) * 2 + 1]) { let far = 0, top = -1; for (let i = 1; i < n; i++) { const d = (p[i * 2] - p[0]) ** 2 + (p[i * 2 + 1] - p[1]) ** 2; if (d > top) { top = d; far = i } } keep[far] = 1; run(0, far); run(far, n - 1) } else run(0, n - 1)
  const out: number[] = []
  for (let i = 0; i < n; i++) if (keep[i]) out.push(p[i * 2], p[i * 2 + 1])
  return out
}
/** 번호마다의 고리. smooth는 허용 오차(칸)이고 0이면 화소 경계 그대로다 */
export function traceLabels(label: Int32Array, w: number, h: number, smooth: number): Map<number, P[][]> {
  const V = w + 1, at = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : label[y * w + x])
  // 방향 0 오른쪽 · 1 아래 · 2 왼쪽 · 3 위. 그 방향의 경계선이 있는가
  const edge = (x: number, y: number, d: number) => d === 0 ? x < w && at(x, y - 1) !== at(x, y) : d === 1 ? y < h && at(x - 1, y) !== at(x, y) : d === 2 ? x > 0 && at(x - 1, y - 1) !== at(x - 1, y) : y > 0 && at(x - 1, y - 1) !== at(x, y - 1)
  const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1], seen = new Uint8Array(V * (h + 1)), count = new Map<number, number>()
  for (const l of label) if (l) count.set(l, (count.get(l) ?? 0) + 1)
  const arcs: Arc[] = []
  const walk = (x: number, y: number, d: number, node: (x: number, y: number) => boolean) => {
    const a = y * V + x, pts = [x, y]
    const right = d === 0 ? at(x, y) : d === 1 ? at(x - 1, y) : d === 2 ? at(x - 1, y - 1) : at(x, y - 1), left = d === 0 ? at(x, y - 1) : d === 1 ? at(x, y) : d === 2 ? at(x - 1, y) : at(x - 1, y - 1)
    for (let was = -1;;) {
      seen[y * V + x] |= 1 << d
      if (was >= 0 && was !== d) pts.push(x, y)
      x += DX[d]; y += DY[d]
      seen[y * V + x] |= 1 << ((d + 2) & 3)
      was = d
      if (y * V + x === a || node(x, y)) break
      for (let k = 0; k < 4; k++) if (k !== ((was + 2) & 3) && edge(x, y, k)) { d = k; break }
    }
    pts.push(x, y)
    arcs.push({ a, b: y * V + x, right, left, points: pts })
  }
  const degree = (x: number, y: number) => Number(edge(x, y, 0)) + Number(edge(x, y, 1)) + Number(edge(x, y, 2)) + Number(edge(x, y, 3)), isNode = (x: number, y: number) => degree(x, y) > 2
  for (let y = 0; y <= h; y++) for (let x = 0; x <= w; x++) if (isNode(x, y)) for (let d = 0; d < 4; d++) if (edge(x, y, d) && !(seen[y * V + x] & (1 << d))) walk(x, y, d, isNode)
  for (let y = 0; y <= h; y++) for (let x = 0; x <= w; x++) for (let d = 0; d < 2; d++) if (edge(x, y, d) && !(seen[y * V + x] & (1 << d))) walk(x, y, d, isNode)
  // 작은 프로빈스의 경계는 다듬지 않는다 — 한 점으로 줄어들 수 있다
  const small = (l: number) => l > 0 && count.get(l)! < 24
  if (smooth > 0) for (const a of arcs) if (!small(a.left) && !small(a.right)) a.points = simplify(a.points, smooth)
  const of = new Map<number, { from: Map<number, { arc: Arc; back: boolean }[]> }>()
  const use = (l: number, from: number, arc: Arc, back: boolean) => { if (!l) return; let t = of.get(l); if (!t) of.set(l, t = { from: new Map() }); const s = t.from.get(from); if (s) s.push({ arc, back }); else t.from.set(from, [{ arc, back }]) }
  for (const a of arcs) { use(a.right, a.a, a, false); use(a.left, a.b, a, true) }
  const out = new Map<number, P[][]>()
  for (const [l, t] of of) {
    const list: P[][] = []
    while (t.from.size) {
      const start = t.from.keys().next().value!, ring: P[] = []
      let v = start
      do {
        const s = t.from.get(v)
        if (!s) break
        const { arc, back } = s.pop()!, p = arc.points
        if (!s.length) t.from.delete(v)
        if (back) for (let i = p.length - 2; i > 0; i -= 2) ring.push([p[i], p[i + 1]]); else for (let i = 0; i < p.length - 2; i += 2) ring.push([p[i], p[i + 1]])
        v = back ? arc.a : arc.b
      } while (v !== start)
      if (ring.length > 2) list.push(ring)
    }
    if (list.length) out.set(l, list)
  }
  return out
}
export const toPath = (list: P[][], digits = 100) => { const show = (v: number) => String(Math.round(v * digits) / digits); return list.map((r) => 'M' + r.map((p) => show(p[0]) + ' ' + show(p[1])).join('L') + 'Z').join('') }

/** 고리들을 격자에 칠한다. 이미 칠한 칸은 덮지 않고, 칠한 칸 수를 돌려준다 */
export function fillRings(list: P[][], w: number, h: number, each: (i: number) => void) {
  let y1 = Infinity, y2 = -Infinity
  for (const r of list) for (const p of r) { if (p[1] < y1) y1 = p[1]; if (p[1] > y2) y2 = p[1] }
  const from = Math.max(0, Math.ceil(y1 - 0.5)), to = Math.min(h - 1, Math.floor(y2 - 0.5))
  if (to < from) return
  const hits: number[][] = Array.from({ length: to - from + 1 }, () => [])
  for (const r of list) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    let [ax, ay] = r[j], [bx, by] = r[i]
    if (ay === by) continue
    if (ay > by) { [ax, bx] = [bx, ax]; [ay, by] = [by, ay] }
    for (let y = Math.max(from, Math.ceil(ay - 0.5)); y <= to && y + 0.5 < by; y++) hits[y - from].push(ax + ((y + 0.5 - ay) * (bx - ax)) / (by - ay))
  }
  hits.forEach((xs, k) => {
    xs.sort((a, b) => a - b)
    for (let i = 0; i + 1 < xs.length; i += 2) for (let x = Math.max(0, Math.ceil(xs[i] - 0.5)), e = Math.min(w, xs[i + 1] - 0.5); x < e; x++) each((from + k) * w + x)
  })
}
/** 게임 지도의 도형을 격자에 옮긴다 */
export function rasterize(shapes: Shape[], frame: [number, number, number, number], w: number, h: number): { label: Int32Array; lost: number[] } {
  const label = new Int32Array(w * h), lost: number[] = [], sx = w / frame[2], sy = h / frame[3]
  shapes.forEach((s, n) => {
    const list = ringsOf(s).map((r) => r.map(([x, y]): P => [(x - frame[0]) * sx, (y - frame[1]) * sy]))
    let hit = 0
    fillRings(list, w, h, (i) => { label[i] = n + 1; hit++ })
    if (!hit) lost.push(n)
  })
  // 한 칸보다 작은 도형은 가운데 칸 하나를 준다. 나중에 그린 것이 위에 보이는 지도 규칙과 같다
  const size = new Int32Array(shapes.length + 1)
  for (const l of label) size[l]++
  return { label, lost: shapes.flatMap((s, n) => {
    if (size[n + 1]) return []
    const pts = ringsOf(s).flat()
    if (!pts.length) return [n]
    const x = Math.floor((pts.reduce((a, p) => a + p[0], 0) / pts.length - frame[0]) * sx), y = Math.floor((pts.reduce((a, p) => a + p[1], 0) / pts.length - frame[1]) * sy), i = y * w + x
    if (x < 0 || y < 0 || x >= w || y >= h || (label[i] && size[label[i]] < 2)) return [n]
    size[label[i]]--; label[i] = n + 1; size[n + 1] = 1
    return []
  }) }
}
