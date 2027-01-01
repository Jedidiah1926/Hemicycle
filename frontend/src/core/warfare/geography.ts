import { clamp } from '../simulation-math'
import type { Graph, Province, ProvinceData, Shape } from './types'

type Point = [number, number]
type Affine = [number, number, number, number, number, number]
const numbers = (s: string) => (s.match(/[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) ?? []).map(Number)
const mix = (a: number, b: number, t: number) => a + (b - a) * t

/** Outline points of an SVG path. Curves are sampled, which is enough to find
 *  neighbours and centers. */
export function outline(d: string): Point[][] {
  const out: Point[][] = []
  let line: Point[] = [], x = 0, y = 0, sx = 0, sy = 0, px = 0, py = 0, last = ''
  const put = (a: number, b: number) => { line.push([a, b]); x = a; y = b }
  const bend = (c: number[]) => {
    const [x1, y1, x2, y2, x3, y3] = c, x0 = x, y0 = y
    for (let k = 1; k <= 5; k++) {
      const t = k / 5, u = 1 - t
      line.push([u * u * u * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3,
        u * u * u * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3])
    }
    x = x3; y = y3; px = x2; py = y2
  }
  for (const [, c, rest] of d.matchAll(/([mlhvcsqtaz])([^mlhvcsqtaz]*)/gi)) {
    const C = c.toUpperCase(), rel = c !== C
    // Arc flags may be written without separators.
    const v = C === 'A' ? numbers(rest.replace(/((?:[-+]?[\d.]+(?:e[-+]?\d+)?[\s,]+){3})([01])[\s,]*([01])[\s,]*/gi, '$1 $2 $3 ')) : numbers(rest)
    const X = (n: number) => (rel ? x + n : n), Y = (n: number) => (rel ? y + n : n)
    if (C === 'Z') { if (line.length) { line.push([sx, sy]); x = sx; y = sy } }
    const size = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 }[C]!
    for (let i = 0; size && i + size <= v.length; i += size) {
      const a = v.slice(i, i + size)
      if (C === 'M' && i === 0) {
        if (line.length > 1) out.push(line)
        const p: Point = [X(a[0]), Y(a[1])]
        line = []; put(...p); sx = x; sy = y
      } else if (C === 'M' || C === 'L') put(X(a[0]), Y(a[1]))
      else if (C === 'H') put(X(a[0]), y)
      else if (C === 'V') put(x, Y(a[0]))
      else if (C === 'C') bend([X(a[0]), Y(a[1]), X(a[2]), Y(a[3]), X(a[4]), Y(a[5])])
      else if (C === 'S') {
        const r = /[CS]/i.test(last)
        bend([r ? 2 * x - px : x, r ? 2 * y - py : y, X(a[0]), Y(a[1]), X(a[2]), Y(a[3])])
      } else if (C === 'Q' || C === 'T') {
        const r = /[QT]/i.test(last)
        const q: Point = C === 'Q' ? [X(a[0]), Y(a[1])] : [r ? 2 * x - px : x, r ? 2 * y - py : y]
        const e: Point = C === 'Q' ? [X(a[2]), Y(a[3])] : [X(a[0]), Y(a[1])]
        bend([mix(x, q[0], 2 / 3), mix(y, q[1], 2 / 3), mix(e[0], q[0], 2 / 3), mix(e[1], q[1], 2 / 3), ...e])
        px = q[0]; py = q[1]
      } else put(X(a[5]), Y(a[6]))
      last = C
    }
    last = C
  }
  if (line.length > 1) out.push(line)
  return out
}
function transform(text: string | undefined): Affine {
  let m: Affine = [1, 0, 0, 1, 0, 0]
  for (const [, name, args] of (text ?? '').matchAll(/(\w+)\s*\(([^)]*)\)/g)) {
    const v = numbers(args), r = (v[0] || 0) * Math.PI / 180
    let n: Affine = [1, 0, 0, 1, 0, 0]
    if (name === 'matrix' && v.length === 6) n = v as Affine
    else if (name === 'translate') n = [1, 0, 0, 1, v[0] || 0, v[1] || 0]
    else if (name === 'scale') n = [v[0], 0, 0, v[1] ?? v[0], 0, 0]
    else if (name === 'skewX') n = [1, 0, Math.tan(r), 1, 0, 0]
    else if (name === 'skewY') n = [1, Math.tan(r), 0, 1, 0, 0]
    else if (name === 'rotate') {
      const c = Math.cos(r), s = Math.sin(r), a = v[1] || 0, b = v[2] || 0
      n = [c, s, -s, c, a - c * a + s * b, b - s * a - c * b]
    }
    const [a, b, c, d, e, f] = m
    m = [a * n[0] + c * n[1], b * n[0] + d * n[1], a * n[2] + c * n[3], b * n[2] + d * n[3], a * n[4] + c * n[5] + e, b * n[4] + d * n[5] + f]
  }
  return m
}
export function points(s: Shape): Point[][] {
  const a = s.attrs, v = (k: string) => Number(a[k]) || 0
  let rows: Point[][] = []
  if (s.tag === 'path') rows = outline(a.d || '')
  else if (s.tag === 'polygon' || s.tag === 'polyline') {
    const p = numbers(a.points || ''), line: Point[] = []
    for (let i = 0; i + 1 < p.length; i += 2) line.push([p[i], p[i + 1]])
    if (line.length) { line.push(line[0]); rows = [line] }
  } else if (s.tag === 'rect') {
    const [x, y, w, h] = [v('x'), v('y'), v('width'), v('height')]
    rows = [[[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]]]
  } else {
    const rx = v('rx') || v('r'), ry = v('ry') || v('r')
    rows = [Array.from({ length: 25 }, (_, i) => [v('cx') + rx * Math.cos(i / 24 * 2 * Math.PI), v('cy') + ry * Math.sin(i / 24 * 2 * Math.PI)] as Point)]
  }
  if (!a.transform) return rows
  const m = transform(a.transform)
  return rows.map((l) => l.map(([x, y]) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]] as Point))
}
function middle(rows: Point[][]) {
  let area = 0, best = 0, cx = 0, cy = 0
  for (const l of rows) {
    let s = 0, x = 0, y = 0
    for (let i = 0; i + 1 < l.length; i++) {
      // Coordinates relative to the first point keep precision on large maps.
      const ax = l[i][0] - l[0][0], ay = l[i][1] - l[0][1], bx = l[i + 1][0] - l[0][0], by = l[i + 1][1] - l[0][1]
      const c = ax * by - bx * ay
      s += c; x += (ax + bx) * c; y += (ay + by) * c
    }
    area += Math.abs(s) / 2
    if (Math.abs(s) >= best && l.length) {
      best = Math.abs(s)
      if (best > 1e-12) { cx = l[0][0] + x / (3 * s); cy = l[0][1] + y / (3 * s) }
      else { cx = l.reduce((n, p) => n + p[0], 0) / l.length; cy = l.reduce((n, p) => n + p[1], 0) / l.length }
    }
  }
  return { area, x: cx, y: cy }
}
const median = (v: number[]) => (v.length ? [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)] : 0)
const level = (v: unknown, d: number, max: number) =>
  typeof v === 'number' && Number.isFinite(v) ? clamp(v, 0, max) : d
export function provinceData(s: Shape): ProvinceData {
  return s.province && typeof s.province === 'object' && !Array.isArray(s.province) ? s.province as ProvinceData : {}
}
export const signature = (shapes: Shape[], viewBox: number[]) => {
  let h = 2166136261
  const eat = (t: string) => { for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619) }
  eat(viewBox.join(' '))
  for (const s of shapes) { eat(s.key); eat(s.attrs.d ?? JSON.stringify(s.attrs)); if (s.attrs.transform) eat(s.attrs.transform); if (s.province) eat(JSON.stringify(s.province)) }
  return shapes.length + ':' + (h >>> 0).toString(36)
}

/** Build the movement graph from the shapes alone. Borders that touch become
 *  roads. Coasts that face each other become sea lanes. */
export function buildGraph(shapes: Shape[], viewBox: number[]): Graph {
  const big = Math.max(viewBox[2], viewBox[3]) || 1, n = shapes.length
  const rows = shapes.map(points), mid = rows.map(middle)
  const typical = Math.sqrt(median(mid.map((m) => m.area))) || big / 20
  // Map files often leave a thin gap between drawn regions.
  const tol = clamp(typical * 0.12, big / 4000, big / 300)
  const grid = new Map<number, number[]>(), width = Math.ceil(big / tol) * 4 + 7
  const cell = (x: number, y: number) => (Math.floor((y - viewBox[1]) / tol) + 2) * width + Math.floor((x - viewBox[0]) / tol) + 2
  const walk = (i: number, f: (x: number, y: number) => void) => {
    for (const l of rows[i]) for (let k = 0; k + 1 < l.length; k++) {
      const [x, y] = l[k], [u, v] = l[k + 1], parts = Math.min(5000, Math.max(1, Math.ceil(Math.hypot(u - x, v - y) / tol)))
      for (let s = 0; s < parts; s++) f(mix(x, u, s / parts), mix(y, v, s / parts))
    }
  }
  const visited: number[][] = []
  for (let i = 0; i < n; i++) {
    const own = new Set<number>()
    walk(i, (x, y) => own.add(cell(x, y)))
    visited.push([...own])
    for (const c of own) { const at = grid.get(c); if (at) at.push(i); else grid.set(c, [i]) }
  }
  const touch: Map<number, number>[] = shapes.map(() => new Map()), open = new Array<number>(n).fill(0)
  for (let i = 0; i < n; i++) for (const c of visited[i]) {
    const near = new Set<number>()
    for (const dy of [-width, 0, width]) for (const dx of [-1, 0, 1]) for (const j of grid.get(c + dy + dx) ?? []) if (j !== i) near.add(j)
    if (!near.size) open[i]++
    for (const j of near) touch[i].set(j, (touch[i].get(j) ?? 0) + 1)
  }
  const at = new Map(shapes.map((s, i) => [s.key, i])), land = shapes.map(() => new Set<number>()), sea = shapes.map(() => new Set<number>())
  const join = (set: Set<number>[], a: number, b: number) => { if (a !== b) { set[a].add(b); set[b].add(a) } }
  for (let i = 0; i < n; i++) for (const [j, k] of touch[i]) {
    // A shared corner is not a road.
    const both = Math.min(k, touch[j].get(i) ?? 0), edge = Math.min(visited[i].length, visited[j].length)
    if (both >= Math.min(5, Math.max(2, edge * 0.15))) join(land, i, j)
  }
  const data = shapes.map(provinceData)
  const keys = (v: unknown) => (Array.isArray(v) ? v : []).flatMap((k) => { const i = at.get(String(k)); return i == null ? [] : [i] })
  data.forEach((d, i) => {
    for (const j of keys(d.land)) join(land, i, j)
    for (const j of keys(d.cut)) { land[i].delete(j); land[j].delete(i) }
  })
  const far = (a: number, b: number) => Math.hypot(mid[a].x - mid[b].x, mid[a].y - mid[b].y)
  const hops: number[] = []
  for (let i = 0; i < n; i++) for (const j of land[i]) if (j > i) hops.push(far(i, j))
  const step = median(hops) || typical * 1.1
  const coast = data.map((d, i) => (typeof d.coast === 'boolean' ? d.coast : open[i] >= Math.max(2, visited[i].length * 0.12)))
  const shores = [...coast.keys()].filter((i) => coast[i])
  for (const i of shores) {
    const near = shores.filter((j) => j !== i && !land[i].has(j) && far(i, j) < step * 5).sort((a, b) => far(i, a) - far(i, b) || a - b)
    for (const j of near.slice(0, 3)) join(sea, i, j)
  }
  data.forEach((d, i) => {
    for (const j of keys(d.sea)) { join(sea, i, j); coast[i] = coast[j] = true }
    for (const j of keys(d.cut)) { sea[i].delete(j); sea[j].delete(i) }
  })
  bridge(n, land, sea, coast, far)
  const all = mid.reduce((s, m) => s + m.area, 0) || 1, people = data.map((d) => level(d.people, 0, 1e12))
  const known = people.some((v) => v > 0), sum = people.reduce((s, v) => s + v, 0) || 1
  let assumed = 0
  const list: Province[] = shapes.map((s, i) => {
    const d = data[i]
    if (!d.terrain || d.infra == null) assumed++
    return {
      key: s.key, i, x: mid[i].x, y: mid[i].y, size: mid[i].area / all, people: known ? people[i] / sum : Math.sqrt(mid[i].area / all),
      terrain: typeof d.terrain === 'string' ? d.terrain : 'plains', infra: level(d.infra, 50, 100), coast: coast[i],
      port: coast[i] ? level(d.port, 1, 3) : 0, city: Math.round(level(d.city, 0, 3)),
      land: [...land[i]].sort((a, b) => a - b), sea: [...sea[i]].sort((a, b) => a - b),
    }
  })
  if (!known) { const s = list.reduce((v, p) => v + p.people, 0) || 1; for (const p of list) p.people /= s }
  return { sign: signature(shapes, viewBox), list, at, step, assumed }
}
/** Join isolated groups with their nearest shore so that no island is lost. */
function bridge(n: number, land: Set<number>[], sea: Set<number>[], coast: boolean[], far: (a: number, b: number) => number) {
  const root = [...Array(n).keys()]
  const find = (i: number): number => { while (root[i] !== i) i = root[i] = root[root[i]]; return i }
  for (let i = 0; i < n; i++) for (const s of [land[i], sea[i]]) for (const j of s) root[find(i)] = find(j)
  for (let round = 0; round < 32; round++) {
    const groups = new Map<number, number[]>()
    for (let i = 0; i < n; i++) { const r = find(i); const g = groups.get(r); if (g) g.push(i); else groups.set(r, [i]) }
    if (groups.size < 2) return
    const best = new Map<number, [number, number, number]>()
    // Inland groups have no shore, so any member may serve as the crossing.
    const gates = [...groups].map(([r, g]) => [r, g.some((i) => coast[i]) ? g.filter((i) => coast[i]) : g] as const)
    for (let p = 0; p < gates.length; p++) for (let q = p + 1; q < gates.length; q++) for (const i of gates[p][1]) for (const j of gates[q][1]) {
      const d = far(i, j)
      for (const r of [gates[p][0], gates[q][0]]) { const b = best.get(r); if (!b || d < b[2]) best.set(r, [i, j, d]) }
    }
    for (const [i, j] of best.values()) {
      if (find(i) === find(j)) continue
      root[find(i)] = find(j)
      sea[i].add(j); sea[j].add(i); coast[i] = coast[j] = true
    }
  }
}

export interface Sketch { format: 'hemicycle-districts'; version: number; meta: { name: string }; district: Record<string, unknown>; worldMap: Record<string, unknown> }
/** A schematic world of hexagons for a game that has no map yet. Countries get
 *  room by size and sit near states they already border. */
export function sketchMap(countries: { id: string; name: string; weight: number; self?: boolean }[], seed: number, title: string): Sketch {
  let s = seed | 0
  const random = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
  const list = [...countries].sort((a, b) => Number(!!b.self) - Number(!!a.self) || b.weight - a.weight).slice(0, 40)
  const top = Math.max(...list.map((c) => c.weight), 1e-9)
  const quota = list.map((c) => Math.round(3 + 9 * Math.sqrt(Math.max(0, c.weight) / top)))
  const total = quota.reduce((n, v) => n + v, 0), cols = Math.ceil(Math.sqrt(total * 2.6)), lines = Math.ceil(total * 1.55 / cols)
  const key = (c: number, r: number) => c + ',' + r, owner = new Map<string, string>()
  const near = (c: number, r: number) => [[c - 1, r], [c + 1, r], ...[-1, 1].flatMap((d) => [[c + (r & 1 ? 0 : -1), r + d], [c + (r & 1 ? 1 : 0), r + d]])]
    .filter(([x, y]) => x >= 0 && y >= 0 && x < cols && y < lines)
  // Random-walk water keeps coasts and a few straits in every world.
  const water = new Set<string>(), want = cols * lines - total
  while (water.size < want * 0.6) {
    let c = Math.floor(random() * cols), r = random() < 0.5 ? 0 : lines - 1
    for (let k = 0; k < lines && water.size < want * 0.6; k++) { water.add(key(c, r)); const p = near(c, r); [c, r] = p[Math.floor(random() * p.length)] }
  }
  const free = () => { const out: [number, number][] = []; for (let r = 0; r < lines; r++) for (let c = 0; c < cols; c++) if (!owner.has(key(c, r)) && !water.has(key(c, r))) out.push([c, r]); return out }
  list.forEach((country, i) => {
    const open = free(); if (!open.length) return
    const target = i ? Math.floor(random() * open.length) : open.reduce((b, p, k) => Math.hypot(p[0] - cols / 2, p[1] - lines / 2) < Math.hypot(open[b][0] - cols / 2, open[b][1] - lines / 2) ? k : b, 0)
    // Prefer a seat beside an existing neighbour. This avoids scattered dots.
    const beside = open.filter(([c, r]) => near(c, r).some(([x, y]) => owner.has(key(x, y))))
    const start = i && beside.length ? beside[Math.floor(random() * beside.length)] : open[target]
    const mine: [number, number][] = [start]
    owner.set(key(...start), country.id)
    while (mine.length < quota[i]) {
      const edge = mine.flatMap(([c, r]) => near(c, r)).filter(([c, r]) => !owner.has(key(c, r)) && !water.has(key(c, r))) as [number, number][]
      if (!edge.length) break
      const score = (p: [number, number]) => near(...p).filter(([x, y]) => owner.get(key(x, y)) === country.id).length
      const next = edge.map((p) => [p, score(p) + random()] as const).sort((a, b) => b[1] - a[1])[0][0]
      owner.set(key(...next), country.id); mine.push(next)
    }
  })
  const R = 30, W = R * Math.sqrt(3), shapes: Shape[] = [], owners: Record<string, string> = {}, names: Record<string, string> = {}, count: Record<string, number> = {}
  for (let r = 0; r < lines; r++) for (let c = 0; c < cols; c++) {
    const id = owner.get(key(c, r)); if (!id) continue
    const x = W * (c + 1 + (r & 1) / 2), y = R * (1.5 * r + 1.5), k = 'h' + c + '_' + r, t = random()
    const p = Array.from({ length: 6 }, (_, j) => [x + R * Math.cos((j * 60 - 30) * Math.PI / 180), y + R * Math.sin((j * 60 - 30) * Math.PI / 180)].map((v) => v.toFixed(2)).join(','))
    shapes.push({ key: k, tag: 'polygon', attrs: { points: p.join(' ') }, province: { terrain: t < 0.5 ? 'plains' : t < 0.66 ? 'hills' : t < 0.82 ? 'forest' : t < 0.93 ? 'mountain' : t < 0.97 ? 'marsh' : 'desert', infra: Math.round(35 + random() * 35) } })
    owners[k] = id
    count[id] = (count[id] ?? 0) + 1
    names[k] = (list.find((q) => q.id === id)!.name + ' ' + count[id]).trim()
  }
  return {
    format: 'hemicycle-districts', version: 1, meta: { name: title },
    district: { svgMap: { viewBox: `0 0 ${Math.ceil(W * (cols + 1.5))} ${Math.ceil(R * (1.5 * lines + 1.5))}`, shapes }, names: { house: names } },
    worldMap: { version: 1, owners, colors: {}, countries: countries.map((c) => ({ id: c.id, name: c.name, self: !!c.self })) },
  }
}
