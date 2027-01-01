// 프로빈스 속성의 형식과, 나누고 합칠 때의 계산 방법을 한곳에 적는다
import { clamp } from '../simulation-math'
import type { Field, Industry, Names, ProvinceRecord, Source, Transport } from './types'

/** sum 나누면 쪼개지고 합치면 더해진다 · mean 가중 평균 · area 넓은 쪽의 값 · max 큰 값 · join 합집합 · keep 남는 쪽의 값 */
export type Rule = 'sum' | 'mean' | 'area' | 'max' | 'join' | 'keep'
type Spec = { rule: Rule; by?: 'population' | 'area' | 'output'; min?: number; max?: number; whole?: boolean; options?: readonly string[]; free?: boolean }
export const TERRAINS = ['plains', 'forest', 'hills', 'mountain', 'plateau', 'desert', 'wetland', 'farmland', 'urban', 'ice', 'water', 'ocean'] as const
export const CLIMATES = ['tropical', 'arid', 'temperate', 'continental', 'polar'] as const
export const SOILS = ['loam', 'clay', 'sand', 'silt', 'peat', 'chalk', 'rock', 'permafrost'] as const
export const COVERS = ['cropland', 'forest', 'grassland', 'shrub', 'wetland', 'built', 'bare', 'snow', 'water'] as const
export const STATUSES = ['overseas', 'autonomous', 'international', 'demilitarized', 'leased'] as const
export const WATERS = ['internal', 'territorial', 'eez', 'high'] as const
export const SOURCES = ['official', 'estimate', 'fiction', 'test'] as const
export const MODES = ['road', 'rail', 'port', 'air'] as const
export const FIELDS: Record<Field, Spec> = {
  names: { rule: 'keep' }, rgb: { rule: 'keep' }, source: { rule: 'keep' }, partial: { rule: 'join' },
  kind: { rule: 'area', options: ['land', 'sea', 'lake'] }, waters: { rule: 'area', options: WATERS }, status: { rule: 'area', options: STATUSES },
  terrain: { rule: 'area', options: TERRAINS }, terrainColor: { rule: 'area' },
  // 기후 · 토양 · 피복은 시대 확장과 모드가 새 이름을 쓸 수 있다
  climate: { rule: 'area', options: CLIMATES, free: true }, soil: { rule: 'area', options: SOILS, free: true }, cover: { rule: 'area', options: COVERS, free: true },
  elevation: { rule: 'mean', by: 'area', min: -12000, max: 12000 }, depth: { rule: 'mean', by: 'area', min: 0, max: 12000 },
  rivers: { rule: 'join' }, coast: { rule: 'max' }, surface: { rule: 'sum', min: 0, max: 1e9 },
  population: { rule: 'sum', min: 0, max: 1e11, whole: true }, urban: { rule: 'mean', by: 'population', min: 0, max: 100 },
  output: { rule: 'sum', min: 0, max: 1e15 }, industry: { rule: 'mean', by: 'output' }, resources: { rule: 'sum' },
  infra: { rule: 'mean', by: 'area', min: 0, max: 100 }, transport: { rule: 'max' }, access: { rule: 'mean', by: 'population', min: 0, max: 100 },
}
export const FIELD_IDS = Object.keys(FIELDS) as Field[]

type Raw = Record<string, unknown>
export const obj = (v: unknown): Raw => (v && typeof v === 'object' && !Array.isArray(v) ? v as Raw : {})
export const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])
export const text = (v: unknown, max = 80) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
export const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
/** 프로빈스 · 나라의 이름표. 기존 지도는 한글과 쉼표도 쓴다 */
export const idText = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 200 && v !== '__proto__'
/** 엔진이 만드는 구획 · 행정구역의 이름표. 글자 [로 시작하지 않아 몫 목록과 섞이지 않는다 */
export const slug = (v: unknown): v is string => typeof v === 'string' && /^[\w.-]{1,64}$/.test(v) && v !== '__proto__'
export const hex = (v: unknown): v is string => typeof v === 'string' && /^#[\da-f]{6}$/i.test(v)
/** '__proto__' 같은 이름이 들어와도 안전한 표 */
export const table = <T>(rows: Iterable<readonly [string, T]> = []): Record<string, T> => {
  const out: Record<string, T> = Object.create(null)
  for (const [k, v] of rows) out[k] = v
  return out
}
export const names = (v: unknown): Names | undefined => {
  const rows = Object.entries(obj(v)).filter(([k, x]) => /^[\w-]{2,12}$/.test(k) && text(x)).map(([k, x]) => [k, text(x)] as const)
  return rows.length ? Object.fromEntries(rows) : undefined
}
/** 속성 하나를 읽는다. 쓸 수 없는 값이면 undefined이고 0으로 바꾸지 않는다 */
export function readField(field: Field, v: unknown): ProvinceRecord[Field] | undefined {
  const s = FIELDS[field]
  if (!s || v == null || v === '') return undefined
  if (field === 'names') return names(v)
  if (field === 'rgb' || field === 'terrainColor') return hex(v) ? v.toLowerCase() : undefined
  if (field === 'coast') return typeof v === 'boolean' ? v : undefined
  if (field === 'rivers' || field === 'partial') {
    const list = [...new Set(arr(v).map((x) => text(x)).filter((x) => x && (field === 'rivers' || Object.hasOwn(FIELDS, x))))]
    return list.length ? list.slice(0, 40) : undefined
  }
  if (field === 'industry') {
    const { agri, manuf, service } = obj(v), list = [agri, manuf, service]
    if (!list.every((x) => finite(x) && x >= 0)) return undefined
    const all = (list as number[]).reduce((a, b) => a + b, 0)
    return all > 0 ? { agri: (agri as number) / all, manuf: (manuf as number) / all, service: (service as number) / all } : undefined
  }
  if (field === 'resources') {
    const rows = Object.entries(obj(v)).filter(([k, x]) => slug(k) && finite(x) && x >= 0) as [string, number][]
    return rows.length ? Object.fromEntries(rows) : undefined
  }
  if (field === 'transport') {
    const rows = MODES.flatMap((k) => { const x = obj(v)[k]; return finite(x) ? [[k, clamp(Math.round(x), 0, 5)] as const] : [] })
    return rows.length ? Object.fromEntries(rows) as Transport : undefined
  }
  if (field === 'source') {
    const x = obj(v), kind = SOURCES.find((k) => k === x.kind)
    return kind ? { kind, ...(text(x.ref, 300) ? { ref: text(x.ref, 300) } : {}), ...(finite(x.year) ? { year: Math.round(x.year) } : {}) } as Source : undefined
  }
  if (s.options) return typeof v === 'string' && (s.options.includes(v) || (s.free && slug(v))) ? v as never : undefined
  if (!finite(v) || v < s.min! || v > s.max!) return undefined
  return s.whole ? Math.round(v) : v
}
export function cleanRecord(v: unknown): ProvinceRecord {
  const out: Raw = {}
  for (const f of FIELD_IDS) {
    const x = readField(f, obj(v)[f])
    if (x !== undefined) out[f] = x
  }
  return out as ProvinceRecord
}

// ----- 나누기 -----
/** 합을 지키며 나눈다. 정수는 최대 잔여 방식이라 한 명도 사라지지 않는다 */
export function prorate(total: number, weights: number[], whole = false): number[] {
  const all = weights.reduce((a, b) => a + b, 0), w = all > 0 ? weights.map((x) => x / all) : weights.map(() => 1 / weights.length)
  if (!whole) {
    const out = w.map((x) => total * x)
    out[0] += total - out.reduce((a, b) => a + b, 0)
    return out
  }
  const out = w.map((x) => Math.floor(total * x)), rest = w.map((x, i) => [total * x - out[i], i]).sort((a, b) => b[0] - a[0] || a[1] - b[1])
  for (let left = Math.round(total - out.reduce((a, b) => a + b, 0)), i = 0; left > 0; left--, i++) out[rest[i % rest.length][1]]++
  return out
}
export function splitRecord(r: ProvinceRecord, weights: number[], areas: number[]): ProvinceRecord[] {
  const out: ProvinceRecord[] = weights.map(() => structuredClone(r))
  // 식별색과 이름은 원래 ID를 지키는 첫 조각만 이어받는다
  out.slice(1).forEach((x) => { delete x.rgb; delete x.names })
  for (const f of FIELD_IDS) {
    const s = FIELDS[f], v = r[f]
    if (s.rule !== 'sum' || v === undefined) continue
    const w = f === 'surface' ? areas : weights
    if (f === 'resources') {
      out.forEach((x) => { x.resources = {} })
      for (const [k, n] of Object.entries(r.resources!)) prorate(n, w).forEach((x, i) => { out[i].resources![k] = x })
    } else prorate(v as number, w, s.whole).forEach((x, i) => { (out[i] as Raw)[f] = x })
  }
  return out
}

// ----- 합치기 -----
export interface Part { record: ProvinceRecord; area: number }
/** 첫 번째가 남는 프로빈스다. 모르는 값은 0으로 보지 않고 partial에 적는다 */
export function mergeRecords(parts: Part[]): ProvinceRecord {
  const out: Raw = {}, partial = new Set<string>(parts.flatMap((p) => p.record.partial ?? []))
  const widest = [...parts].sort((a, b) => b.area - a.area)
  const weight = (p: Part, by: Spec['by']) => (by === 'area' ? p.area : p.record[by!])
  for (const f of FIELD_IDS) {
    const s = FIELDS[f], known = parts.filter((p) => p.record[f] !== undefined)
    if (!known.length || f === 'partial') continue
    const gap = known.length < parts.length
    if (s.rule === 'keep') {
      if (f !== 'source') { if (parts[0].record[f] !== undefined) out[f] = parts[0].record[f] }
      else if (!gap && new Set(known.map((p) => JSON.stringify(p.record.source))).size === 1) out[f] = known[0].record[f]
    } else if (s.rule === 'area') out[f] = widest.find((p) => p.record[f] !== undefined)!.record[f]
    else if (f === 'rivers') out[f] = [...new Set(known.flatMap((p) => p.record.rivers!))]
    else if (f === 'coast') { if (known.some((p) => p.record.coast)) out[f] = true; else if (!gap) out[f] = false }
    else if (f === 'transport') {
      const t: Transport = {}
      for (const k of MODES) { const v = known.flatMap((p) => p.record.transport![k] ?? []); if (v.length) t[k] = Math.max(...v) }
      out[f] = t
    } else if (f === 'resources') {
      const r: Record<string, number> = {}
      for (const p of known) for (const [k, n] of Object.entries(p.record.resources!)) r[k] = (r[k] ?? 0) + n
      out[f] = r
      if (gap) partial.add(f)
    } else if (s.rule === 'sum') {
      out[f] = known.reduce((n, p) => n + (p.record[f] as number), 0)
      if (gap) partial.add(f)
    } else {
      // 가중치를 하나라도 모르면 모두 넓이로 잰다. 섞어 쓰면 단위가 달라진다
      const by = known.every((p) => finite(weight(p, s.by))) && known.some((p) => weight(p, s.by)! > 0) ? s.by : 'area'
      const all = known.reduce((n, p) => n + weight(p, by)!, 0), w = (p: Part) => (all > 0 ? weight(p, by)! / all : 1 / known.length)
      if (f === 'industry') {
        const v: Industry = { agri: 0, manuf: 0, service: 0 }
        for (const p of known) for (const k of ['agri', 'manuf', 'service'] as const) v[k] += p.record.industry![k] * w(p)
        out[f] = v
      } else out[f] = known.reduce((n, p) => n + (p.record[f] as number) * w(p), 0)
      if (gap) partial.add(f)
    }
  }
  if (partial.size) out.partial = [...partial]
  return out as ProvinceRecord
}
