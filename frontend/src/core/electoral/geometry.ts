// 지도 도형(SVG)을 읽어 넓이 · 둘레 · 이웃 · 맞닿은 길이를 잰다. 도형은 읽기만 하고 바꾸지 않는다.
type Point = [number, number]
type Ring = Point[]
export type Shape = { key: string; tag: string; attrs: Record<string, unknown> }
export type Geo = { key: string; area: number; perimeter: number; x: number; y: number; box: [number, number, number, number] }
export type Graph = {
  geo: Geo[]
  /** 실제로 맞닿은 이웃: border[i].get(j) = 맞닿은 길이 */
  border: Map<number, number>[]
  /** 섬 · 떨어진 땅을 가장 가까운 땅에 이은 가상의 연결 */
  bridge: Map<number, number>[]
}
type Matrix = [number, number, number, number, number, number]
const identity: Matrix = [1, 0, 0, 1, 0, 0]
const multiply = (m: Matrix, n: Matrix): Matrix => [
  m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
]
const numbers = (s: unknown) => (String(s ?? '').match(/[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) ?? []).map(Number)

function transform(text: unknown): Matrix {
  let m = identity
  for (const [, name, args] of String(text ?? '').matchAll(/(\w+)\s*\(([^)]*)\)/g)) {
    const v = numbers(args), rad = ((v[0] || 0) * Math.PI) / 180
    if (name === 'matrix' && v.length === 6) m = multiply(m, v as Matrix)
    else if (name === 'translate') m = multiply(m, [1, 0, 0, 1, v[0] || 0, v[1] || 0])
    else if (name === 'scale') m = multiply(m, [v[0] ?? 1, 0, 0, v[1] ?? v[0] ?? 1, 0, 0])
    else if (name === 'rotate') {
      const [x, y] = [v[1] || 0, v[2] || 0]
      m = multiply(m, [1, 0, 0, 1, x, y])
      m = multiply(m, [Math.cos(rad), Math.sin(rad), -Math.sin(rad), Math.cos(rad), 0, 0])
      m = multiply(m, [1, 0, 0, 1, -x, -y])
    } else if (name === 'skewX') m = multiply(m, [1, 0, Math.tan(rad), 1, 0, 0])
    else if (name === 'skewY') m = multiply(m, [1, Math.tan(rad), 0, 1, 0, 0])
  }
  return m
}

function ellipse(cx: number, cy: number, rx: number, ry: number): Ring {
  return Array.from({ length: 24 }, (_, i) => {
    const a = (i / 24) * Math.PI * 2
    return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)] as Point
  })
}

// SVG 1.1 부록 F.6의 호 변환
function arc(from: Point, rx: number, ry: number, tilt: number, large: number, sweep: number, to: Point): Point[] {
  rx = Math.abs(rx)
  ry = Math.abs(ry)
  if (!rx || !ry) return [to]
  const a = (tilt * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a)
  const dx = (from[0] - to[0]) / 2, dy = (from[1] - to[1]) / 2
  const x = c * dx + s * dy, y = -s * dx + c * dy
  const grow = Math.sqrt(Math.max(1, (x * x) / (rx * rx) + (y * y) / (ry * ry)))
  rx *= grow
  ry *= grow
  const low = rx * rx * y * y + ry * ry * x * x
  const k = low ? Math.sqrt(Math.max(0, (rx * rx * ry * ry - low) / low)) * (large === sweep ? -1 : 1) : 0
  const ux = (k * rx * y) / ry, uy = (-k * ry * x) / rx
  const cx = c * ux - s * uy + (from[0] + to[0]) / 2, cy = s * ux + c * uy + (from[1] + to[1]) / 2
  const start = Math.atan2((y - uy) / ry, (x - ux) / rx)
  let turn = Math.atan2((-y - uy) / ry, (-x - ux) / rx) - start
  if (sweep && turn < 0) turn += Math.PI * 2
  if (!sweep && turn > 0) turn -= Math.PI * 2
  const n = Math.max(2, Math.ceil(Math.abs(turn) / 0.4))
  return Array.from({ length: n }, (_, i) => {
    const t = start + (turn * (i + 1)) / n, px = rx * Math.cos(t), py = ry * Math.sin(t)
    return [cx + c * px - s * py, cy + s * px + c * py] as Point
  })
}
const arity: Record<string, number> = { m: 2, l: 2, h: 1, v: 1, c: 6, s: 4, q: 4, t: 2, a: 7, z: 0 }
function path(d: string): Ring[] {
  const rings: Ring[] = []
  let ring: Ring = [], p: Point = [0, 0], start: Point = [0, 0], control: Point | null = null, last = ''
  const curve = (points: Point[]) => {
    const all = [p, ...points], n = 5
    for (let i = 1; i <= n; i++) {
      let row = all
      while (row.length > 1)
        row = row.slice(1).map((b, j) => [row[j][0] + ((b[0] - row[j][0]) * i) / n, row[j][1] + ((b[1] - row[j][1]) * i) / n])
      ring.push(row[0])
    }
    p = points[points.length - 1]
  }
  for (const [, op, rest] of d.matchAll(/([mlhvcsqtaz])([^mlhvcsqtaz]*)/gi)) {
    const kind = op.toLowerCase(), relative = op === kind, size = arity[kind]
    if (kind === 'z') {
      p = start
      last = 'z'
      continue
    }
    // 호의 깃발 두 개는 붙여 쓸 수 있다 (예: a5 5 0 01.5 2)
    const v = kind === 'a'
      ? [...rest.matchAll(/([-+]?[\d.]+(?:e[-+]?\d+)?)[\s,]*([-+]?[\d.]+(?:e[-+]?\d+)?)[\s,]*([-+]?[\d.]+(?:e[-+]?\d+)?)[\s,]*([01])[\s,]*([01])[\s,]*([-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)[\s,]*([-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)/gi)]
          .flatMap((m) => m.slice(1).map(Number))
      : numbers(rest)
    for (let i = 0; i + size <= v.length; i += size) {
      const at = (k: number): Point => [v[i + k] + (relative ? p[0] : 0), v[i + k + 1] + (relative ? p[1] : 0)]
      let next: Point | null = null
      if (kind === 'm' && i === 0) {
        ring = []
        rings.push(ring)
        p = start = at(0)
        ring.push(p)
      } else {
        if (last === 'z' || !rings.length) {
          ring = [p]
          start = p
          rings.push(ring)
        }
        if (kind === 'm' || kind === 'l') ring.push((p = at(0)))
        else if (kind === 'h') ring.push((p = [v[i] + (relative ? p[0] : 0), p[1]]))
        else if (kind === 'v') ring.push((p = [p[0], v[i] + (relative ? p[1] : 0)]))
        else if (kind === 'a') {
          const to = at(5)
          ring.push(...arc(p, v[i], v[i + 1], v[i + 2], v[i + 3], v[i + 4], to))
          p = to
        } else {
          const mirror: Point = control ? [2 * p[0] - control[0], 2 * p[1] - control[1]] : p
          const points = kind === 'c' ? [at(0), at(2), at(4)] : kind === 's' ? [mirror, at(0), at(2)]
            : kind === 'q' ? [at(0), at(2)] : [mirror, at(0)]
          next = points[points.length - 2]
          curve(points)
        }
      }
      control = next
      last = kind
    }
  }
  return rings
}
export function outline(shape: Shape): Ring[] {
  const a = shape.attrs ?? {}, n = (k: string) => Number.parseFloat(String(a[k] ?? 0)) || 0
  let rings: Ring[] = []
  if (shape.tag === 'path') rings = path(String(a.d ?? ''))
  else if (shape.tag === 'polygon' || shape.tag === 'polyline') {
    const v = numbers(a.points)
    rings = [Array.from({ length: v.length >> 1 }, (_, i) => [v[i * 2], v[i * 2 + 1]] as Point)]
  } else if (shape.tag === 'rect') {
    const [x, y, w, h] = ['x', 'y', 'width', 'height'].map(n)
    rings = [[[x, y], [x + w, y], [x + w, y + h], [x, y + h]]]
  } else if (shape.tag === 'circle') rings = [ellipse(n('cx'), n('cy'), n('r'), n('r'))]
  else if (shape.tag === 'ellipse') rings = [ellipse(n('cx'), n('cy'), n('rx'), n('ry'))]
  const m = transform(a.transform)
  return rings
    .map((r) => r.map(([x, y]) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]] as Point)
      .filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y)))
    .filter((r) => r.length > 2)
}
function measure(key: string, rings: Ring[]): Geo {
  let area = 0, x = 0, y = 0, perimeter = 0
  const box: Geo['box'] = [Infinity, Infinity, -Infinity, -Infinity]
  for (const r of rings)
    r.forEach((a, i) => {
      const b = r[(i + 1) % r.length], cross = a[0] * b[1] - b[0] * a[1]
      area += cross / 2
      x += ((a[0] + b[0]) * cross) / 6
      y += ((a[1] + b[1]) * cross) / 6
      perimeter += Math.hypot(a[0] - b[0], a[1] - b[1])
      box[0] = Math.min(box[0], a[0])
      box[1] = Math.min(box[1], a[1])
      box[2] = Math.max(box[2], a[0])
      box[3] = Math.max(box[3], a[1])
    })
  if (!rings.length) return { key, area: 0, perimeter: 0, x: 0, y: 0, box: [0, 0, 0, 0] }
  const inside = Math.abs(area) > 1e-9
  return {
    key, area: Math.abs(area), perimeter, box,
    x: inside ? x / area : (box[0] + box[2]) / 2,
    y: inside ? y / area : (box[1] + box[3]) / 2,
  }
}
const reach = (g: Geo, limit: number) => Math.min(limit, 0.12 * Math.sqrt(g.area || 1))
// 작은 쪽의 둘레를 고르게 찍어 큰 쪽 선까지의 거리를 잰다. 그림 사이의 가는 틈은 도형 크기에 비례해 봐준다.
function touching(a: { geo: Geo; rings: Ring[] }, b: { geo: Geo; rings: Ring[] }, limit: number) {
  const near = reach(a.geo, limit)
  const [x1, y1, x2, y2] = b.geo.box, [u1, v1, u2, v2] = a.geo.box
  if (u1 > x2 + near || u2 < x1 - near || v1 > y2 + near || v2 < y1 - near) return 0
  // [x, y, dx, dy, 1/길이²]를 한 줄로 이어 담는다 — 지도 한 장에 수천만 번 도는 자리라 배열을 새로 만들지 않는다
  const lines: number[] = []
  for (const r of b.rings)
    for (let i = 0; i < r.length; i++) {
      const p = r[i], q = r[i + 1] ?? r[0]
      if (Math.max(p[0], q[0]) < u1 - near || Math.min(p[0], q[0]) > u2 + near ||
        Math.max(p[1], q[1]) < v1 - near || Math.min(p[1], q[1]) > v2 + near) continue
      const dx = q[0] - p[0], dy = q[1] - p[1], l = dx * dx + dy * dy
      lines.push(p[0], p[1], dx, dy, l ? 1 / l : 0)
    }
  if (!lines.length) return 0
  const close = (x: number, y: number) => {
    for (let i = 0; i < lines.length; i += 5) {
      const px = x - lines[i], py = y - lines[i + 1], dx = lines[i + 2], dy = lines[i + 3]
      const t = Math.max(0, Math.min(1, (px * dx + py * dy) * lines[i + 4]))
      if ((px - t * dx) ** 2 + (py - t * dy) ** 2 <= near * near) return true
    }
    return false
  }
  let length = 0
  for (const r of a.rings) for (let i = 0; i < r.length; i++) length += Math.hypot((r[i + 1] ?? r[0])[0] - r[i][0], (r[i + 1] ?? r[0])[1] - r[i][1])
  const step = Math.max(length / 180, 1e-6)
  let hits = 0, carry = 0
  for (const r of a.rings)
    for (let i = 0; i < r.length; i++) {
      const p = r[i], q = r[i + 1] ?? r[0], l = Math.hypot(q[0] - p[0], q[1] - p[1])
      for (let t = step - carry; t <= l; t += step) {
        const x = p[0] + ((q[0] - p[0]) * t) / l, y = p[1] + ((q[1] - p[1]) * t) / l
        if (x >= x1 - near && x <= x2 + near && y >= y1 - near && y <= y2 + near && close(x, y)) hits++
      }
      carry = (carry + l) % step
    }
  return hits * step
}
// 이웃을 찾을 때만 쓰는 성긴 둘레 — 촘촘한 해안선에서 계산이 불어나지 않게
function coarse(rings: Ring[], size: number) {
  const least = 0.02 * size
  return rings.map((r) => {
    const out: Ring = [r[0]]
    for (const p of r) {
      const q = out[out.length - 1]
      if (Math.hypot(p[0] - q[0], p[1] - q[1]) >= least) out.push(p)
    }
    return out
  }).filter((r) => r.length > 2)
    // 아주 작은 섬은 이웃 판정에 보태는 것이 없다
    .sort((a, b) => b.length - a.length).slice(0, 40)
}
export function components(nodes: number[], next: (i: number) => Iterable<number>) {
  const left = new Set(nodes), parts: number[][] = []
  for (const first of nodes) {
    if (!left.delete(first)) continue
    const part = [first]
    for (let i = 0; i < part.length; i++)
      for (const j of next(part[i])) if (left.delete(j)) part.push(j)
    parts.push(part)
  }
  return parts
}
/** 떨어진 무리들을 가장 가까운 것끼리 이어 붙일 쌍 */
export function links(parts: number[][], geo: Geo[]) {
  const pairs: [number, number][] = [], groups = parts.map((p) => p.slice()).sort((a, b) => b.length - a.length)
  const main = groups.shift()
  if (!main) return pairs
  while (groups.length) {
    let best: [number, number, number, number] = [Infinity, 0, 0, 0]
    groups.forEach((g, k) => {
      for (const i of g) for (const j of main) {
        const a = geo[i].box, b = geo[j].box
        const d = Math.hypot(Math.max(0, a[0] - b[2], b[0] - a[2]), Math.max(0, a[1] - b[3], b[1] - a[3])) +
          0.05 * Math.hypot(geo[i].x - geo[j].x, geo[i].y - geo[j].y)
        if (d < best[0]) best = [d, i, j, k]
      }
    })
    pairs.push([best[1], best[2]])
    main.push(...groups.splice(best[3], 1)[0])
  }
  return pairs
}
/** 이웃 판정에 쓰는 도형 하나 — core/geography도 같은 잣대로 경계를 잰다 */
export type Site = { geo: Geo; rings: Ring[] }
export function prepare(key: string, rings: Ring[]): Site {
  const geo = measure(key, rings)
  return { geo, rings: coarse(rings, Math.sqrt(geo.area)) }
}
/** 그림 사이의 틈으로 봐주는 폭. 지도 전체 크기에서 정한다 */
export function tolerance(geo: Geo[]) {
  const drawn = geo.filter((g) => g.area > 0), box = [Infinity, Infinity, -Infinity, -Infinity]
  for (const g of drawn) {
    box[0] = Math.min(box[0], g.box[0])
    box[1] = Math.min(box[1], g.box[1])
    box[2] = Math.max(box[2], g.box[2])
    box[3] = Math.max(box[3], g.box[3])
  }
  return drawn.length ? 0.006 * Math.hypot(box[2] - box[0], box[3] - box[1]) : 0
}
/** 두 도형이 맞닿은 길이. 이웃이 아니면 0 */
export function sharedBorder(p: Site, q: Site, limit: number) {
  const [a, b] = p.geo.area <= q.geo.area ? [p, q] : [q, p]
  if (!a.geo.area) return 0
  const shared = touching(a, b, limit)
  // 꼭짓점 하나만 닿은 것은 이웃으로 보지 않는다
  return shared - 2 * reach(a.geo, limit) >= 0.01 * a.geo.perimeter ? shared : 0
}
export function buildGraph(shapes: Shape[]): Graph {
  const items = shapes.map((s) => prepare(s.key, outline(s)))
  const geo = items.map((i) => i.geo), limit = tolerance(geo)
  const border = geo.map(() => new Map<number, number>()), bridge = geo.map(() => new Map<number, number>())
  for (let i = 0; i < items.length; i++)
    for (let j = i + 1; j < items.length; j++) {
      const shared = sharedBorder(items[i], items[j], limit)
      if (shared) {
        border[i].set(j, shared)
        border[j].set(i, shared)
      }
    }
  for (const [i, j] of links(components(geo.map((_, i) => i), (i) => border[i].keys()), geo)) {
    bridge[i].set(j, 0)
    bridge[j].set(i, 0)
  }
  return { geo, border, bridge }
}
