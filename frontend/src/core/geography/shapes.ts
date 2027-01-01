// 도형을 나누고 합친다. 원본은 바꾸지 않고 새 도형을 돌려준다
import { outline } from '../electoral/geometry'
import type { Key, Point, Shape } from './types'

export type Ring = Point[]
const cross = (r: Ring) => r.reduce((n, a, i) => { const b = r[(i + 1) % r.length]; return n + (a[0] - r[0][0]) * (b[1] - r[0][1]) - (b[0] - r[0][0]) * (a[1] - r[0][1]) }, 0) / 2
const box = (r: Ring) => r.reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [Infinity, Infinity, -Infinity, -Infinity])
/** 짝수-홀수 규칙. 게임 지도가 칠하는 방식과 같다 */
export function inside(rings: Ring[], x: number, y: number) {
  let hit = false
  for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [ax, ay] = r[i], [bx, by] = r[j]
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) hit = !hit
  }
  return hit
}
/** 바깥 고리는 양수, 구멍은 음수 방향으로 맞춘다. 파일마다 방향이 달라도 넓이를 바로 잰다 */
export function orient(rings: Ring[]): Ring[] {
  const list = rings.filter((r) => r.length > 2), boxes = list.map(box)
  return list.map((r, i) => {
    let depth = 0
    if (list.length > 1) for (let j = 0; j < list.length; j++) {
      const a = boxes[i], b = boxes[j]
      if (i === j || b[0] > a[0] || b[1] > a[1] || b[2] < a[2] || b[3] < a[3]) continue
      // 꼭짓점이 겹쳐 있어도 흔들리지 않게 변의 가운데로 묻는다
      if (inside([list[j]], (r[0][0] + r[1][0]) / 2, (r[0][1] + r[1][1]) / 2)) depth++
    }
    return cross(r) > 0 === (depth % 2 === 0) ? r : [...r].reverse()
  })
}
export const rings = (s: Shape): Ring[] => orient(outline(s).map((r) => {
  const a = r[0], b = r[r.length - 1]
  return r.length > 3 && a[0] === b[0] && a[1] === b[1] ? r.slice(0, -1) : r
}))
export const areaOf = (list: Ring[]) => Math.abs(list.reduce((n, r) => n + cross(r), 0))
/** 가장 넓은 땅덩어리의 중심. 군도의 중심이 바다에 찍히지 않는다 */
export function anchor(list: Ring[]): Point {
  let best: Ring | null = null, top = -1
  for (const r of list) { const a = cross(r); if (a > top) { top = a; best = r } }
  if (!best) return [0, 0]
  let x = 0, y = 0, n = 0
  const [ox, oy] = best[0]
  best.forEach((a, i) => {
    const b = best[(i + 1) % best.length], c = (a[0] - ox) * (b[1] - oy) - (b[0] - ox) * (a[1] - oy)
    n += c; x += (a[0] + b[0] - 2 * ox) * c; y += (a[1] + b[1] - 2 * oy) * c
  })
  return Math.abs(n) > 1e-12 ? [ox + x / (3 * n), oy + y / (3 * n)] : [ox, oy]
}
const show = (v: number) => String(Math.round(v * 1e4) / 1e4)
export function toShape(base: Shape, key: Key, list: Ring[]): Shape {
  const { attrs: _a, key: _k, tag: _t, ...extra } = base
  const d = list.map((r) => 'M' + r.map((p) => show(p[0]) + ' ' + show(p[1])).join('L') + 'Z').join('')
  return { ...structuredClone(extra), key, tag: 'path', attrs: { d, 'fill-rule': 'evenodd' } }
}
/** 직선의 왼쪽과 오른쪽. 어느 한쪽이 비면 null */
export function cut(list: Ring[], [a, b]: [Point, Point]): [Ring[], Ring[]] | null {
  const dx = b[0] - a[0], dy = b[1] - a[1], size = Math.hypot(dx, dy)
  if (!(size > 0)) return null
  const side = (p: Point) => ((p[0] - a[0]) * dy - (p[1] - a[1]) * dx) / size
  const half = (sign: number) => list.map((r) => {
    const out: Ring = []
    r.forEach((p, i) => {
      const q = r[(i + 1) % r.length], s = side(p) * sign, t = side(q) * sign
      if (s >= 0) out.push(p)
      if (s > 0 !== t > 0 && s !== 0 && t !== 0) { const k = s / (s - t); out.push([p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]) }
    })
    return out
  }).filter((r) => r.length > 2 && Math.abs(cross(r)) > 1e-9)
  const left = half(1), right = half(-1), all = areaOf(list)
  return areaOf(left) > all * 1e-4 && areaOf(right) > all * 1e-4 ? [left, right] : null
}
/** 맞닿은 변을 지우고 바깥선만 남긴다. 꼭짓점이 어긋난 변은 그대로 두므로 넓이는 언제나 같다 */
export function dissolve(groups: Ring[][]): Ring[] {
  const at = (p: Point) => show(p[0]) + ' ' + show(p[1]), points = new Map<string, Point>(), edges = new Map<string, string[]>()
  for (const r of groups.flat()) r.forEach((p, i) => {
    const a = at(p), b = at(r[(i + 1) % r.length])
    if (a === b) return
    points.set(a, p)
    const back = edges.get(b), k = back ? back.indexOf(a) : -1
    if (k >= 0) { back!.splice(k, 1); if (!back!.length) edges.delete(b) }
    else if (edges.has(a)) edges.get(a)!.push(b)
    else edges.set(a, [b])
  })
  const out: Ring[] = []
  while (edges.size) {
    const first = edges.keys().next().value!, ring: Ring = []
    for (let k: string | undefined = first; k !== undefined;) {
      const next: string[] | undefined = edges.get(k)
      if (!next) break
      ring.push(points.get(k)!)
      const to: string = next.pop()!
      if (!next.length) edges.delete(k)
      k = to === first ? undefined : to
    }
    if (ring.length > 2) out.push(ring)
  }
  return orient(out)
}
