// 지도 모드의 색 단계 · 선 모양 · 저장하는 설정. 게임 자료를 읽지 않는 순수한 계산만 둔다.
import { LINES, none, parseColor, hex, type LineId, type LineStyle } from './style'

export const MODES = ['political', 'terrain', 'elevation', 'imagery', 'climate', 'hydro', 'population', 'economy', 'election', 'military', 'diplomacy', 'history'] as const
export type Mode = (typeof MODES)[number]
export const QUALITIES = ['low', 'mid', 'high'] as const
export type Quality = (typeof QUALITIES)[number]
/** 낮은 값에서 높은 값으로. 밝기가 한쪽으로만 변해 흑백으로도 차례가 읽힌다 */
export const RAMPS: Record<string, string[]> = {
  sea: ['#e3eef6', '#b5d2e8', '#7fb1d6', '#4c8cbd', '#27669b', '#123f6b'],
  ember: ['#fbeed9', '#f6cf9c', '#eda665', '#d9773f', '#b24a2a', '#7a2619'],
  leaf: ['#eaf2dd', '#c6deb0', '#98c383', '#67a35c', '#3c7c41', '#1c5230'],
  plum: ['#f1e8f3', '#d8c0df', '#ba95c6', '#9769a8', '#714285', '#48225b'],
  gray: ['#f0f0ef', '#cfd0d0', '#a8abad', '#7f8487', '#575d61', '#30363a'],
}
/** 가운데가 중립인 값 */
export const DIVERGING = ['#9c3a2e', '#d08468', '#e8cdbb', '#d9dcdc', '#b3cde0', '#6a9fc6', '#2d669a']
export interface Scale { cuts: number[]; colors: string[]; low: number; high: number; count: number }
/** 값이 고르게 나뉘는 분위 단계. 값이 몇 가지뿐이면 단계도 그만큼만 만든다. 모르는 값(NaN · null)은 넣지 않는다 */
export function quantiles(values: Iterable<number>, colors: string[]): Scale | null {
  const l = [...values].filter((v) => Number.isFinite(v)).sort((a, b) => a - b)
  if (!l.length) return null
  const cuts: number[] = []
  for (let i = 1; i < colors.length; i++) { const v = l[Math.min(l.length - 1, Math.floor((l.length * i) / colors.length))]; if (v > l[0] && v !== cuts[cuts.length - 1]) cuts.push(v) }
  const n = cuts.length + 1
  return { cuts, colors: Array.from({ length: n }, (_, i) => colors[n === 1 ? colors.length >> 1 : Math.round((i * (colors.length - 1)) / (n - 1))]), low: l[0], high: l[l.length - 1], count: l.length }
}
/** 0을 가운데 둔 고른 단계 */
export function around(limit: number, colors = DIVERGING): Scale { const n = colors.length; return { cuts: Array.from({ length: n - 1 }, (_, i) => -limit + (2 * limit * (i + 1)) / n), colors: [...colors], low: -limit, high: limit, count: 0 } }
export const stepOf = (s: Scale, v: number) => { let i = 0; while (i < s.cuts.length && v >= s.cuts[i]) i++; return i }
/** 두 색 사이를 나눈 단계 (사용자가 고른 색) */
export const between = (low: string, high: string, n = 6) => { const a = parseColor(low), b = parseColor(high); return Array.from({ length: n }, (_, i) => hex(a.map((v, c) => v + ((b[c] - v) * i) / (n - 1)))) }
export const rampOf = (id: string, colors?: { low?: string; high?: string }) => (id === 'custom' ? between(colors?.low ?? '#eeeeee', colors?.high ?? '#333333') : RAMPS[id] ?? RAMPS.sea)

// ----- 계절 -----
/** 기후 · 달 · 반구 → 지표에 얹는 색과 진하기. 눈 덮임과 초목의 철을 어림한 표시용 설계값이며 기상 자료가 아니다 */
export function season(climate: string | undefined, month: number, south = false): { color: string; amount: number } | null {
  if (!climate) return null
  // 한겨울 1, 한여름 -1
  const cold = Math.cos((((month - 1 + (south ? 6 : 0)) % 12) / 12) * Math.PI * 2), snow = (v: number) => (v > 0.02 ? { color: '#f4f8fb', amount: Math.min(0.85, v) } : null)
  switch (climate) {
    case 'polar': return snow(0.55 + cold * 0.3)
    case 'continental': return snow(cold * 0.65 - 0.05) ?? { color: '#5b8f45', amount: -cold * 0.22 }
    case 'temperate': return cold > 0.25 ? { color: '#a99f86', amount: (cold - 0.25) * 0.4 } : cold < 0 ? { color: '#4f8f45', amount: -cold * 0.2 } : null
    case 'arid': return cold < 0 ? { color: '#cdb36f', amount: -cold * 0.25 } : null
    case 'tropical': return cold > 0 ? { color: '#b9a95f', amount: cold * 0.18 } : { color: '#3f8c45', amount: -cold * 0.18 }
  }
  return null
}
// ----- 선 -----
export interface LineLook { dark: boolean; /** 강조할 경계 */ emphasis: LineId | ''; show: Partial<Record<LineId, boolean>> }
/** 경계마다 굵기 · 색 · 선 모양이 다르다. 색을 보지 못해도 나라(굵은 실선) · 권역(긴 파선) · 주(파선) · 구획(점선) · 프로빈스(가는 실선)를 가른다 */
export function lineStyles(o: LineLook): Record<LineId, LineStyle> {
  const base: Record<LineId, LineStyle> = {
    coast: { width: 1.1, color: o.dark ? [150, 176, 196, 220] : [40, 62, 82, 255], dash: [0, 0] },
    country: { width: 2.2, color: o.dark ? [8, 12, 18, 255] : [18, 24, 32, 255], dash: [0, 0] },
    region: { width: 1.5, color: o.dark ? [10, 14, 20, 235] : [24, 30, 38, 235], dash: [9, 3] },
    state: { width: 1.1, color: o.dark ? [12, 18, 26, 215] : [32, 40, 50, 215], dash: [4, 3] },
    zone: { width: 1.7, color: o.dark ? [236, 196, 92, 255] : [120, 62, 8, 255], dash: [2, 3] },
    province: { width: 0.7, color: [23, 33, 43, 170], dash: [0, 0] },
  }
  const out = {} as Record<LineId, LineStyle>
  for (const k of LINES) {
    const l = base[k], on = o.show[k] ?? (k === 'coast' || k === 'country' || k === 'province')
    out[k] = k === o.emphasis ? { width: Math.max(2.4, l.width * 1.7), color: o.dark ? [255, 214, 92, 255] : [176, 24, 34, 255], dash: l.dash } : on ? l : none
  }
  return out
}
// ----- 설정 -----
export interface LayerSetup { id: Mode; on: boolean; /** 0–1 */ opacity: number; metric: string; ramp: string; low: string; high: string; /** 갈래마다 고른 색 */ colors: Record<string, string> }
export interface Setup {
  mode: Mode
  /** 아래에서 위로 */
  layers: LayerSetup[]
  lines: Record<Exclude<LineId, 'coast'>, boolean>
  emphasis: Exclude<LineId, 'coast'> | ''
  labels: { country: boolean; city: boolean; region: boolean; province: boolean }
  /** auto: 지형의 결만 품질을 따른다, all: 언제나, off: 쓰지 않는다 */
  patterns: 'auto' | 'all' | 'off'; relief: boolean; contour: boolean; /** 미터. 0이면 자동 */ interval: number
  tilt: boolean; shadows: boolean; season: boolean; south: boolean
  /** 북쪽에서 시계 방향 도 */ sun: number; exaggerate: number
}
const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const color = (v: unknown, or: string) => (typeof v === 'string' && /^#[\da-f]{6}$/i.test(v) ? v.toLowerCase() : or)
const within = (v: unknown, a: number, b: number, or: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : or)
const pick = <T extends string>(v: unknown, list: readonly T[], or: T): T => (list.includes(v as T) ? (v as T) : or)
const RAMP: Partial<Record<Mode, string>> = { population: 'plum', economy: 'leaf', military: 'ember', elevation: 'sea' }
export const freshLayer = (id: Mode): LayerSetup => ({ id, on: false, opacity: 1, metric: '', ramp: RAMP[id] ?? 'sea', low: '#f0f0ef', high: '#123f6b', colors: {} })
/** 모드를 고르면 그 레이어만 켠다. 사용자가 고친 색 · 지표는 그대로 둔다 */
export function enter(s: Setup, mode: Mode): Setup {
  const layers = s.layers.map((l) => ({ ...l, on: l.id === mode, opacity: l.id === mode ? 1 : l.opacity }))
  // 사진 위에서는 어느 나라인지 보이게 정치 지도를 옅게 겹친다
  if (mode === 'imagery') { const i = layers.findIndex((l) => l.id === 'political'), [p] = layers.splice(i, 1); layers.push({ ...p, on: true, opacity: 0.35 }) }
  return { ...s, mode, layers }
}
export const freshSetup = (): Setup => enter({
  mode: 'political', layers: MODES.map(freshLayer), lines: { country: true, region: false, state: false, zone: false, province: true }, emphasis: '',
  labels: { country: true, city: true, region: false, province: false }, patterns: 'auto', relief: true, contour: false, interval: 0, tilt: false, shadows: false, season: false, south: false, sun: 315, exaggerate: 1,
}, 'political')
/** 저장된 설정을 읽는다. 모르는 값은 버리고 빠진 레이어는 채운다 */
export function readSetup(v: unknown): Setup {
  const d = freshSetup()
  if (!object(v)) return d
  const seen = new Set<Mode>(), layers: LayerSetup[] = [], flag = (x: unknown, or: boolean) => (typeof x === 'boolean' ? x : or)
  for (const l of Array.isArray(v.layers) ? v.layers : []) {
    if (!object(l) || !MODES.includes(l.id as Mode) || seen.has(l.id as Mode)) continue
    const id = l.id as Mode, f = freshLayer(id)
    seen.add(id)
    layers.push({ id, on: l.on === true, opacity: within(l.opacity, 0.05, 1, 1), metric: typeof l.metric === 'string' ? l.metric.slice(0, 120) : '', ramp: l.ramp === 'custom' ? 'custom' : pick(l.ramp, Object.keys(RAMPS), f.ramp), low: color(l.low, f.low), high: color(l.high, f.high), colors: object(l.colors) ? Object.fromEntries(Object.entries(l.colors).filter(([k, c]) => k.length < 120 && color(c, '')).slice(0, 200)) as Record<string, string> : {} })
  }
  const lines = object(v.lines) ? v.lines : {}, labels = object(v.labels) ? v.labels : {}
  return {
    mode: pick(v.mode, MODES, d.mode), layers: [...MODES.filter((m) => !seen.has(m)).map((m) => ({ ...freshLayer(m), on: !seen.size && m === 'political' })), ...layers],
    lines: Object.fromEntries(Object.entries(d.lines).map(([k, b]) => [k, flag(lines[k], b)])) as Setup['lines'], emphasis: pick(v.emphasis, ['', 'country', 'region', 'state', 'zone', 'province'] as const, ''),
    labels: Object.fromEntries(Object.entries(d.labels).map(([k, b]) => [k, flag(labels[k], b)])) as Setup['labels'],
    patterns: pick(v.patterns, ['auto', 'all', 'off'] as const, 'auto'), relief: flag(v.relief, true), contour: flag(v.contour, false), interval: within(v.interval, 0, 2000, 0), tilt: flag(v.tilt, false), shadows: flag(v.shadows, false), season: flag(v.season, false), south: flag(v.south, false), sun: within(v.sun, 0, 359, 315), exaggerate: within(v.exaggerate, 0.2, 4, 1),
  }
}
/** 품질이 허락하는 효과. 정보(무늬 · 경계 · 범례)는 어느 품질에서도 빠지지 않는다 */
export const allowed = (q: Quality) => ({ texture: q !== 'low', relief: q !== 'low', smooth: q !== 'low', contour: q !== 'low', tilt: q === 'high', shadows: q === 'high', season: q === 'high', grid: q === 'high' ? 1536 : 1024 })
export const moveLayer = (s: Setup, id: Mode, by: number): Setup => { const layers = [...s.layers], i = layers.findIndex((l) => l.id === id), on = layers.map((l, k) => (l.on ? k : -1)).filter((k) => k >= 0), at = on.indexOf(i), to = on[at + by]; if (at < 0 || to === undefined) return s; const [l] = layers.splice(i, 1); layers.splice(to, 0, l); return { ...s, layers } }
/** 사용자 배경 그림을 지도에 맞춘다: 비율을 지키며 지도를 덮는다 */
export function coverBox(w: number, h: number, box: number[]): [number, number, number, number] { const k = Math.max(box[2] / w, box[3] / h); return [(box[2] - w * k) / 2, (box[3] - h * k) / 2, w * k, h * k] }
/** 강 자료 → 굵기 세 단계의 선분 (원점을 뺀 좌표) */
export function riverGroups(list: { points: number[]; flow?: number }[], origin: number[]): { width: number; seg: Float32Array }[] {
  const out: number[][] = [[], [], []]
  for (const r of list) { const g = out[(r.flow ?? 0) > 0.66 ? 2 : (r.flow ?? 0) > 0.33 ? 1 : 0]; for (let i = 0; i + 3 < r.points.length; i += 2) g.push(r.points[i] - origin[0], r.points[i + 1] - origin[1], r.points[i + 2] - origin[0], r.points[i + 3] - origin[1]) }
  return [0.8, 1.5, 2.5].map((width, i) => ({ width, seg: new Float32Array(out[i]) })).filter((g) => g.seg.length)
}
