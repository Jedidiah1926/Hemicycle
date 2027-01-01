// 그리는 데 필요한 것만 담은 상태. 화면(React)과 그리기 방식(WebGL2 · 캔버스)이 이 모양으로만 이야기한다.
import type { Light } from './relief'

export const LINES = ['coast', 'country', 'region', 'state', 'zone', 'province'] as const
export type LineId = (typeof LINES)[number]
export interface LineStyle { /** 픽셀. 0이면 그리지 않는다 */ width: number; color: [number, number, number, number]; /** 그린 길이, 비운 길이 (픽셀). 0이면 실선 */ dash: [number, number] }
/** 아래에서 위로 쌓는 한 장. fill은 프로빈스마다 색 하나, 나머지는 그림 한 장이다 */
export type Sheet =
  | { kind: 'fill'; id: string; /** 프로빈스마다 r g b a · 무늬색 r g b · 무늬 번호 */ paint: Uint8Array; revision: number }
  | { kind: 'image'; opacity: number }
  | { kind: 'relief'; opacity: number }
  | { kind: 'contour'; opacity: number; interval: number; color: [number, number, number] }
  /** 고도를 이어진 색으로. stops는 낮은 곳부터 [미터, r, g, b] */
  | { kind: 'ground'; opacity: number; stops: [number, number, number, number][] }
  /** 강. 굵기마다 선분 x1 y1 x2 y2 (원점을 뺀 지도 좌표) */
  | { kind: 'rivers'; opacity: number; color: [number, number, number]; groups: { width: number; seg: Float32Array }[] }
export interface Style {
  sheets: Sheet[]
  lines: Record<LineId, LineStyle>
  light: Light
  /** 3D 기울기 도. 0이면 평면 */
  tilt: number
  shadows: boolean
  /** 작게 보일 때 낮은 경계부터 숨긴다 */
  detail: boolean
}
export const PAINT = 8
/** 경계를 가르는 소속: 프로빈스마다 나라 · 권역 · 주 · 고른 구획의 번호 (0은 없음) */
export const FACETS = 4
export const none: LineStyle = { width: 0, color: [0, 0, 0, 0], dash: [0, 0] }
/** 이 확대에서 그릴 선. step은 이웃한 프로빈스 사이가 화면에서 몇 픽셀인가 */
export function linesAt(s: Style, step: number): LineStyle[] {
  const show: Record<LineId, number> = { coast: 0, country: 0, region: 1.5, state: 3, zone: 1.5, province: 7 }
  return LINES.map((k) => { const l = s.lines[k], low = show[k]; return !s.detail || !low || !l.width ? l : step < low ? none : step < low * 3 ? { ...l, width: l.width * (0.45 + (0.55 * (step - low)) / (low * 2)) } : l })
}
/** 두 프로빈스 사이의 선이 어느 경계인가. 여러 경계가 겹치면 그릴 수 있는 것 가운데 가장 높은 것 */
export function lineClass(facets: Uint16Array, a: number, b: number, lines: LineStyle[]): number {
  if (b === 0xffffffff) return 0
  const p = a * FACETS, q = b * FACETS
  for (let i = 0; i < FACETS; i++) if (facets[p + i] !== facets[q + i] && lines[i + 1].width > 0) return i + 1
  return 5
}
/** #rgb · #rrggbb · rgb() · hsl() → 0–255 */
export function parseColor(text: string): [number, number, number] {
  const s = text.trim()
  let m = /^#([\da-f]{3}|[\da-f]{6})$/i.exec(s)
  if (m) { const h = m[1].length === 3 ? [...m[1]].map((c) => c + c).join('') : m[1]; return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4), 16)] }
  m = /^(rgb|hsl)a?\(([^)]*)\)$/i.exec(s)
  const v = (m?.[2].match(/[-+]?[\d.]+/g) ?? []).map(Number)
  if (!m || v.length < 3) return [53, 64, 75]
  if (m[1].toLowerCase() === 'rgb') return [v[0], v[1], v[2]]
  const [h, sat, l] = [v[0], v[1] / 100, v[2] / 100], f = (n: number) => { const k = (n + h / 30) % 12; return Math.round(255 * (l - sat * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)))) }
  return [f(0), f(8), f(4)]
}
export const hex = (c: ArrayLike<number>) => '#' + [0, 1, 2].map((i) => Math.round(c[i]).toString(16).padStart(2, '0')).join('')
/** 무늬는 바탕보다 어둡거나 밝게: 색을 구분하지 못해도 보인다 */
export const inkOn = (c: ArrayLike<number>): [number, number, number] => { const light = 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2] > 120, k = light ? 0.45 : 1; return light ? [c[0] * k, c[1] * k, c[2] * k] : [c[0] + (255 - c[0]) * 0.5, c[1] + (255 - c[1]) * 0.5, c[2] + (255 - c[2]) * 0.5] }
export interface Fill { opacity: number | ((i: number) => number); /** 없으면 칠하지 않는다 */ color(i: number): string | null; pattern?(i: number): { id: string; ink?: string } | null }
/** 이어진 면 레이어 여러 장을 프로빈스마다 한 색으로 섞는다 (아래에서 위로) */
export function compose(n: number, fills: Fill[], textures: boolean, patternIndex: (id?: string) => number): Uint8Array {
  const out = new Uint8Array(n * PAINT), colors = new Map<string, [number, number, number]>(), rgb = (s: string) => { let c = colors.get(s); if (!c) colors.set(s, (c = parseColor(s))); return c }
  for (let i = 0; i < n; i++) {
    let r = 0, g = 0, b = 0, a = 0, mark: { id: string; ink?: string } | null = null
    for (const f of fills) {
      const c = f.color(i)
      if (c == null) continue
      const v = rgb(c), o = typeof f.opacity === 'number' ? f.opacity : f.opacity(i), k = a + o - a * o
      if (k > 0) { r = (v[0] * o + r * a * (1 - o)) / k; g = (v[1] * o + g * a * (1 - o)) / k; b = (v[2] * o + b * a * (1 - o)) / k }
      a = k
      if (textures) mark = f.pattern?.(i) ?? (o > 0.6 ? null : mark)
    }
    const p = i * PAINT
    out[p] = r; out[p + 1] = g; out[p + 2] = b; out[p + 3] = a * 255
    if (mark?.id) { const ink = mark.ink ? rgb(mark.ink) : inkOn([r, g, b]); out[p + 4] = ink[0]; out[p + 5] = ink[1]; out[p + 6] = ink[2]; out[p + 7] = patternIndex(mark.id) }
  }
  return out
}
