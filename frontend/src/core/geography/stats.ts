// 공간 통계. 모르는 값은 0으로 세지 않고 몇 곳을 모르는지 함께 알린다
import type { Atlas } from './atlas'
import type { Facet, Id, Key, Share } from './types'

export interface Sum { value: number; /** 값을 아는 프로빈스 */ known: number; /** 모르는 프로빈스 */ missing: number; /** 일부만 아는 값이 섞였다 */ partial: boolean }
export interface Mean { value: number; /** 가중치를 아는 몫 0–1 */ coverage: number }
export interface Stats {
  count: number
  /** 지도 단위² */
  size: number
  area: Sum | null
  population: Sum | null
  output: Sum | null
  density: number | null
  urban: Mean | null
  infra: Mean | null
  access: Mean | null
  elevation: Mean | null
  industry: { agri: number; manuf: number; service: number } | null
  resources: Record<string, number>
  coast: number
  terrain: Record<string, number>
}
/** 구획에 일부만 든 프로빈스는 몫만큼 센다 */
export function stats(a: Atlas, list: Iterable<Key | readonly [Key, number]>, access?: (k: Key) => { value: number } | null): Stats {
  const rows = [...list].map((x) => (typeof x === 'string' ? [x, 1] as const : x)).filter(([k, w]) => a.has(k) && w > 0)
  const size = (k: Key) => a.topology.site(k)!.geo.area
  const sum = (f: 'population' | 'output' | 'surface'): Sum | null => {
    let value = 0, known = 0, partial = false
    for (const [k, w] of rows) {
      const v = f === 'surface' ? a.area(k) : a.value(k, f)
      if (!v) continue
      value += v.value * w; known++
      if (v.origin === 'record' && a.record(k).partial?.includes(f)) partial = true
    }
    return known ? { value, known, missing: rows.length - known, partial } : null
  }
  // 가중치(인구)를 모두 알 때만 인구로, 아니면 넓이로 잰다
  const mean = (read: (k: Key) => number | undefined, by: 'population' | 'area'): Mean | null => {
    const got = rows.flatMap(([k, w]) => { const v = read(k); return v == null ? [] : [[k, w, v] as const] })
    if (!got.length) return null
    const people = by === 'population' && got.every(([k]) => a.value(k, 'population')) && got.some(([k]) => a.value(k, 'population')!.value > 0)
    const weight = (k: Key) => (people ? a.value(k, 'population')?.value ?? 0 : size(k))
    const all = got.reduce((n, [k, w]) => n + weight(k) * w, 0), whole = rows.reduce((n, [k, w]) => n + weight(k) * w, 0)
    return { value: all > 0 ? got.reduce((n, [k, w, v]) => n + v * weight(k) * w, 0) / all : got.reduce((n, g) => n + g[2], 0) / got.length, coverage: whole > 0 ? all / whole : 1 }
  }
  const population = sum('population'), area = sum('surface'), resources: Record<string, number> = {}, terrain: Record<string, number> = {}
  let coast = 0, made = 0
  const mix = { agri: 0, manuf: 0, service: 0 }
  for (const [k, w] of rows) {
    for (const [r, n] of Object.entries(a.value(k, 'resources')?.value ?? {})) resources[r] = (resources[r] ?? 0) + n * w
    const t = a.value(k, 'terrain')?.value
    if (t) terrain[t] = (terrain[t] ?? 0) + size(k) * w
    if (a.coast(k)?.value && a.kind(k) === 'land') coast++
    const v = a.value(k, 'industry')?.value
    if (v) { const m = (a.value(k, 'output')?.value ?? a.value(k, 'population')?.value ?? size(k)) * w; made += m; for (const i of ['agri', 'manuf', 'service'] as const) mix[i] += v[i] * m }
  }
  return {
    count: rows.length, size: rows.reduce((n, [k, w]) => n + size(k) * w, 0), area, population, output: sum('output'),
    density: population && area && !population.missing && !area.missing && area.value > 0 ? population.value / area.value : null,
    urban: mean((k) => a.value(k, 'urban')?.value, 'population'), infra: mean((k) => a.value(k, 'infra')?.value, 'area'), access: mean((k) => (access ? access(k)?.value : a.value(k, 'access')?.value), 'population'),
    elevation: mean((k) => a.value(k, 'elevation')?.value, 'area'),
    industry: made > 0 ? { agri: mix.agri / made, manuf: mix.manuf / made, service: mix.service / made } : null, resources, coast, terrain,
  }
}
/** 구획에 든 프로빈스와 몫 */
export const zoneShares = (a: Atlas, layer: Id, zone: Id): [Key, number][] =>
  a.members(`zone/${layer}`, zone).map((k) => [k, a.zones(k, layer).find((s) => s[0] === zone)?.[1] ?? 0])
/** 소속 값마다 따로 모은다. 빈 글자는 어디에도 들지 않은 곳이라 합이 언제나 전체와 같다 */
export function statsBy(a: Atlas, facet: Facet): Map<string, Stats> {
  const rows = new Map<string, [Key, number][]>(), add = (g: string, k: Key, w: number) => { if (w <= 1e-12) return; const r = rows.get(g); if (r) r.push([k, w]); else rows.set(g, [[k, w]]) }
  for (const k of a.keys()) {
    if (!facet.startsWith('zone/')) { add(a.facet(facet, k), k, 1); continue }
    const s = a.zones(k, facet.slice(5))
    for (const [z, w] of s) add(z, k, w)
    add('', k, 1 - s.reduce((n, x) => n + x[1], 0))
  }
  return new Map([...rows].map(([g, r]) => [g, stats(a, r)]))
}
export type Basis = 'population' | 'area'
const weightOf = (a: Atlas, k: Key, by: Basis) => (by === 'area' ? a.topology.site(k)?.geo.area ?? 0 : a.value(k, 'population')?.value)
/** 두 구획이 겹치는 정도. from의 구역마다 to의 구역에 든 몫(합 1 이하)이다. 인구를 모르면 missing에 든다 */
export function crosswalk(a: Atlas, from: Facet, to: Facet, by: Basis = 'population'): { rows: Map<string, Map<string, number>>; missing: Key[] } {
  const parts = (f: Facet, k: Key): Share[] => (f.startsWith('zone/') ? a.zones(k, f.slice(5)) : a.facet(f, k) ? [[a.facet(f, k), 1]] : [])
  const raw = new Map<string, Map<string, number>>(), total = new Map<string, number>(), missing: Key[] = []
  for (const k of a.keys()) {
    const p = parts(from, k)
    if (!p.length) continue
    const n = weightOf(a, k, by)
    if (n == null) { missing.push(k); continue }
    for (const [x, w] of p) {
      total.set(x, (total.get(x) ?? 0) + n * w)
      const row = raw.get(x) ?? new Map<string, number>()
      raw.set(x, row)
      for (const [y, v] of parts(to, k)) row.set(y, (row.get(y) ?? 0) + n * w * v)
    }
  }
  for (const [x, row] of raw) for (const [y, n] of row) row.set(y, total.get(x)! > 0 ? n / total.get(x)! : 0)
  return { rows: raw, missing }
}
/** 한 구획의 값(득표 · 세수 …)을 다른 구획으로 옮긴다. 옮기지 못한 몫은 rest에 남아 합이 그대로다 */
export function transferValues(walk: Map<string, Map<string, number>>, values: Record<string, number>): { to: Record<string, number>; rest: number } {
  const to: Record<string, number> = {}
  let rest = 0
  for (const [x, n] of Object.entries(values)) {
    let used = 0
    for (const [y, w] of walk.get(x) ?? []) { to[y] = (to[y] ?? 0) + n * w; used += n * w }
    rest += n - used
  }
  return { to, rest }
}
