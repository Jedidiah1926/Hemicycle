// 시험용 가상 세계. 실제 나라나 공식 통계가 아니며 source.kind는 언제나 'test'다. 게임에는 들어가지 않는다
import type { Input } from './atlas'
import type { Key, ProvinceRecord, Shape } from './types'

const noise = (a: number, b: number, c = 0) => { let h = Math.imul(a + 1, 374761393) ^ Math.imul(b + 1, 668265263) ^ Math.imul(c + 1, 2147483647); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296 }
export interface World { shapes: Shape[]; viewBox: number[]; owners: Record<Key, string>; records: Record<Key, ProvinceRecord>; cols: number; rows: number; id: (x: number, y: number) => Key }
/** 꼭짓점을 이웃과 나눠 쓰는 울퉁불퉁한 격자. sea를 주면 그 칸은 비운다 */
export function grid(cols: number, rows: number, o: { sea?: (x: number, y: number) => boolean; owner?: (x: number, y: number) => string; detail?: number } = {}): World {
  const S = 20, n = o.detail ?? 3, id = (x: number, y: number) => `p${x}_${y}`
  const node = (x: number, y: number) => [x * S + (noise(x, y) - 0.5) * 7, y * S + (noise(x, y, 1) - 0.5) * 7]
  const edge = (x1: number, y1: number, x2: number, y2: number) => {
    const a = node(x1, y1), b = node(x2, y2), flat = y1 === y2 ? 1 : 0
    return Array.from({ length: n + 1 }, (_, i) => { const t = i / (n + 1), w = i ? (noise(x1 * 31 + i, y1, 2 + flat) - 0.5) * 3 : 0; return [a[0] + (b[0] - a[0]) * t + (flat ? 0 : w), a[1] + (b[1] - a[1]) * t + (flat ? w : 0)] })
  }
  const shapes: Shape[] = [], owners: Record<Key, string> = {}, records: Record<Key, ProvinceRecord> = {}
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    if (o.sea?.(x, y)) continue
    const back = (l: number[][], end: number[]) => [end, ...l.slice(1).reverse()]
    const pts = [...edge(x, y, x + 1, y), ...edge(x + 1, y, x + 1, y + 1), ...back(edge(x, y + 1, x + 1, y + 1), node(x + 1, y + 1)), ...back(edge(x, y, x, y + 1), node(x, y + 1))]
    const k = id(x, y)
    shapes.push({ key: k, tag: 'path', attrs: { d: 'M' + pts.map((p) => p.map((v) => v.toFixed(3)).join(' ')).join('L') + 'Z' } })
    owners[k] = o.owner?.(x, y) ?? 'n' + (Math.floor(x / Math.max(2, cols / 5)) + 5 * Math.floor(y / Math.max(2, rows / 4)))
    records[k] = { population: Math.round(1000 + noise(x, y, 5) * 90000), output: Math.round(noise(x, y, 6) * 1e6), urban: Math.round(noise(x, y, 7) * 100), infra: Math.round(20 + noise(x, y, 8) * 70), elevation: Math.round(noise(x, y, 9) * 1500), terrain: ['plains', 'forest', 'hills', 'farmland'][Math.floor(noise(x, y, 10) * 4)], source: { kind: 'test' } }
  }
  return { shapes, viewBox: [-10, -10, cols * S + 20, rows * S + 20], owners, records, cols, rows, id }
}
export const input = (w: World, saved?: unknown): Input => ({ shapes: w.shapes, viewBox: w.viewBox, owners: w.owners, saved: saved ?? { version: 1, records: w.records } })
