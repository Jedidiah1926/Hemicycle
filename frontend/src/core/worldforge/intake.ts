// 불러온 자료를 세계에 얹는다: 벡터 도형, 높이 자료, 속성표의 열
import { rings as ringsOf } from '../geography/shapes'
import { CLIMATES, TERRAINS, finite, slug } from '../geography/schema'
import { blankWorld, freshColors, freshKeys, locked, measure, provinceIndex, toHex } from './grid'
import { cutRing, LONLAT, screen, type P } from './projection'
import { rasterize, toPath } from './trace'
import type { Heights } from './tiff'
import type { Feature, VectorFile } from './vector'
import { LAND, MAX_PROVINCES, UNKNOWN, fail, type Country, type Kind, type Made, type Province, type Report, type Unit, type View, type World } from './types'
import type { Shape } from '../geography/types'

export interface VectorOptions { size?: number; projection?: View['projection']; /** 지도 가운데의 경도. 날짜 변경선을 지도 안쪽에 두고 싶을 때 */ center?: number; whole?: boolean }
const bounds = (fs: Feature[]) => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const f of fs) for (const r of f.rings) for (const [x, y] of r) { if (x < a) a = x; if (x > c) c = x; if (y < b) b = y; if (y > d) d = y } return [a, b, c, d] }
export function fromVector(file: VectorFile, name: string, seed: number, o: VectorOptions = {}, report: Report = () => {}): { world: World; lost: string[]; cut: number } {
  const plane = file.crs.kind === 'plane', size = Math.max(64, Math.min(8192, Math.round(o.size ?? 2048)))
  let features = file.features, view: View, cut = 0
  if (plane) {
    const [a, b, c, d] = bounds(features)
    if (!(c > a && d > b)) fail('flat')
    const m = Math.max(c - a, d - b) * 0.02
    view = { projection: 'plane', west: a - m, east: c + m, south: b - m, north: d + m, wrap: false, lat: [45, 30], km: c - a > 5000 ? Math.round((c - a + 2 * m) / 100) / 10 : 1000 }
  } else {
    if (file.crs.kind === 'projected') features = features.map((f) => ({ ...f, rings: f.rings.map((r) => r.map(([x, y]) => file.crs.inverse(x, y))) }))
    for (const f of features) for (const r of f.rings) for (const p of r) if (!Number.isFinite(p[0]) || !Number.isFinite(p[1]) || Math.abs(p[1]) > 90.01) fail('outOfRange')
    const [a, b, c, d] = bounds(features), all = o.whole ?? (c - a > 300 || (d - b > 150))
    const west = o.center === undefined ? -180 : o.center - 180
    if (all) view = { projection: o.projection ?? 'equirect', west, east: west + 360, south: -90, north: 90, wrap: (o.projection ?? 'equirect') !== 'equal-earth' }
    else {
      const m = Math.max(c - a, d - b, 1e-6) * 0.02
      if (!(c > a && d > b)) fail('flat')
      view = { projection: o.projection ?? 'equirect', west: a - m, east: c + m, south: Math.max(-90, b - m), north: Math.min(90, d + m), wrap: false }
    }
    if (view.projection === 'mercator') { view.north = Math.min(85, view.north); view.south = Math.max(-85, view.south) }
    if (all) features = features.map((f) => ({ ...f, rings: f.rings.flatMap((r) => { const parts = cutRing(r, view.west); if (parts.length > 1) cut++; return parts }) }))
  }
  const s = screen(view), mid = ((view.north + view.south) / 2) * (Math.PI / 180)
  const aspect = view.projection === 'equirect' && !view.wrap ? s.aspect * Math.max(0.2, Math.cos(mid)) : s.aspect
  const w = aspect >= 1 ? size : Math.max(16, Math.round(size * aspect)), h = aspect >= 1 ? Math.max(16, Math.round(size / aspect)) : size
  const W = blankWorld(w, h, { name, seed, view }), bend = view.projection === 'equal-earth'
  const project = (r: P[]): P[] => r.flatMap((p, i) => {
    const q = r[(i + 1) % r.length], n = bend ? Math.min(90, Math.ceil(Math.max(Math.abs(q[0] - p[0]), Math.abs(q[1] - p[1])) / 2)) : 1
    return Array.from({ length: n || 1 }, (_, k): P => { const [x, y] = s.to(p[0] + ((q[0] - p[0]) * k) / (n || 1), p[1] + ((q[1] - p[1]) * k) / (n || 1)); return [x * w, y * h] })
  })
  const shapes: Shape[] = [], provinces: Province[] = [], used = new Set<string>(), color = freshColors([]), attrs: World['attrs'] = { columns: [], rows: {} }, place = new Map<string, number>()
  features.forEach((f, i) => {
    if (!(i % 200)) report((i / features.length) * 0.6)
    // 예전 GIS 가져오기와 같은 ID를 써서, 같은 파일로 만든 영토 배정이 이어진다
    const code = f.id || String(f.props.id ?? f.props.ISO_A3 ?? f.props.ADM0_A3 ?? '')
    let key = 'gis_' + (/^[\w-]+$/.test(code) ? code : i + 1)
    if (used.has(key)) key += '_' + (i + 1)
    while (used.has(key)) key += '_'
    used.add(key)
    const d = toPath(f.rings.map(project).filter((r) => r.length > 2), 1e4)
    shapes.push({ key, tag: 'path', attrs: { d, 'fill-rule': 'evenodd' } })
    provinces.push({ key, name: key, rgb: color(), kind: 'land' })
    for (const k of Object.keys(f.props)) if (!place.has(k) && attrs.columns.length < 60) { place.set(k, attrs.columns.length); attrs.columns.push(k) }
    attrs.rows[key] = attrs.columns.map((c) => f.props[c] ?? '')
  })
  for (const r of Object.values(attrs.rows)) while (r.length < attrs.columns.length) r.push('')
  const g = rasterize(shapes, [0, 0, w, h], w, h)
  W.label = g.label; W.provinces = provinces; W.attrs = attrs
  for (let i = 0; i < W.land.length; i++) W.land[i] = W.label[i] ? LAND.land : LAND.sea
  W.origin = { ...W.origin, label: 'imported', land: 'imported' }
  W.vector = { frame: [0, 0, w, h], shapes: Object.fromEntries(shapes.map((x) => [x.key, x])) }
  W.source = { kind: 'estimate', ref: '' }
  return { world: connect(W, guessColumns(attrs.columns)), lost: g.lost.map((n) => shapes[n].key), cut }
}
/** SVG나 .hemimap의 도형 → 세계. 도형은 그대로 보존한다 */
export function fromShapes(shapes: Shape[], frame: [number, number, number, number], name: string, seed: number, o: { size?: number; names?: Record<string, string>; colors?: Record<string, string>; view?: View } = {}): { world: World; lost: string[] } {
  if (!shapes.length) fail('noPolygons')
  if (shapes.length > MAX_PROVINCES) fail('tooManyShapes', { max: MAX_PROVINCES })
  if (!(frame[2] > 0 && frame[3] > 0)) fail('flat')
  const size = Math.min(8192, o.size ?? 2048), k = size / Math.max(frame[2], frame[3]), w = Math.max(16, Math.round(frame[2] * k)), h = Math.max(16, Math.round(frame[3] * k))
  const W = blankWorld(w, h, { name, seed, view: o.view ?? { projection: 'equirect', west: -60, east: 60, south: -60 * (h / w), north: 60 * (h / w), wrap: false } })
  if (W.view.north > 90) { W.view.north = 90; W.view.south = -90 }
  const g = rasterize(shapes, frame, w, h), taken = new Set<string>(), color = freshColors(Object.values(o.colors ?? {}))
  W.label = g.label
  W.provinces = shapes.map((s) => { let rgb = o.colors?.[s.key] ?? ''; if (!/^#[\da-f]{6}$/i.test(rgb) || taken.has(rgb)) rgb = color(); taken.add(rgb); return { key: s.key, name: o.names?.[s.key] || s.key, rgb, kind: 'land' } })
  for (let i = 0; i < W.land.length; i++) W.land[i] = W.label[i] ? LAND.land : LAND.sea
  W.origin = { ...W.origin, label: 'imported', land: 'imported' }
  W.vector = { frame, shapes: Object.fromEntries(shapes.map((x) => [x.key, x])) }
  return { world: W, lost: g.lost.map((n) => shapes[n].key) }
}

// ----- 속성 열 -----
export const COLUMN_FIELDS = ['name', 'name_en', 'country', 'region', 'state', 'kind', 'terrain', 'climate', 'elevation', 'depth', 'population', 'urban', 'output', 'infra', 'resources'] as const
export type ColumnField = (typeof COLUMN_FIELDS)[number]
export type Columns = Partial<Record<ColumnField, string>>
const HINT: Record<ColumnField, RegExp> = {
  name: /^(name|name_ko|이름|nom|nombre|nl_name_1|province|provincename|admin)$/i, name_en: /^(name_en|eng_name|name_eng|영문)$/i, country: /^(country|sovereignt|owner|name_0|국가|나라)$/i, region: /^(region|region_un|권역)$/i, state: /^(state|name_1|주)$/i,
  kind: /^(kind|종류)$/i, terrain: /^(terrain|지형)$/i, climate: /^(climate|기후)$/i, elevation: /^(elevation|elev|height|고도)$/i, depth: /^(depth|수심)$/i, population: /^(population|pop|pop_est|pop_total|인구)$/i, urban: /^(urban|도시화율)$/i, output: /^(output|gdp|gdp_md|gdp_md_est|생산)$/i, infra: /^(infra|기반시설)$/i, resources: /^(resources|자원)$/i,
}
export const guessColumns = (columns: string[]): Columns => Object.fromEntries(COLUMN_FIELDS.flatMap((f) => { const c = columns.find((x) => HINT[f].test(x.trim())); return c ? [[f, c] as const] : [] }))
const number = (v: string | number, min: number, max: number) => { const n = typeof v === 'number' ? v : v === '' ? NaN : Number(v.replace(/,/g, '')); return Number.isFinite(n) && n >= min && n <= max ? n : undefined }
const own = (p: Province, f: Made) => { if (p.made?.[f]) { const { [f]: _, ...rest } = p.made; p.made = rest } }
const tint = (n: number) => { const h = (n * 137.508) % 360, c = 0.42, l = 0.5, f = (k: number) => { const t = (k + h / 30) % 12; return Math.round(255 * (l - c * Math.min(l, 1 - l) * Math.max(-1, Math.min(t - 3, 9 - t, 1)))) }; return toHex((f(0) << 16) | (f(8) << 8) | f(4)) }
export const countryColor = (used: Iterable<string>) => { const s = new Set(used); let n = s.size; while (s.has(tint(n))) n++; return tint(n) }
/** 연결한 열을 프로빈스에 적는다. 표에 빈 칸인 값은 건드리지 않는다 */
export function connect(W: World, c: Columns): World {
  const { columns, rows } = W.attrs, at = Object.fromEntries(Object.entries(c).map(([f, n]) => [f, columns.indexOf(n!)])) as Record<ColumnField, number | undefined>
  const provinces = W.provinces.map((p) => ({ ...p })), states = W.states.map((s) => ({ ...s })), regions = W.regions.map((s) => ({ ...s })), countries = W.countries.map((s) => ({ ...s }))
  const unit = (list: Unit[], stem: string, name: string, region?: string) => { let u = list.find((x) => x.name === name && (region === undefined || x.region === region)); if (!u) { let n = list.length + 1; while (list.some((x) => x.id === stem + n)) n++; list.push(u = { id: stem + n, name, ...(region ? { region } : {}) }) } return u.id }
  const nation = (name: string) => { let x: Country | undefined = countries.find((k) => k.name === name || k.id === name); if (!x) { let n = countries.length + 1; while (countries.some((k) => k.id === 'wf' + n)) n++; countries.push(x = { id: 'wf' + n, name, color: countryColor(countries.map((k) => k.color)) }) } return x.id }
  for (const p of provinces) {
    const r = rows[p.key]
    if (!r) continue
    const v = (f: ColumnField) => { const i = at[f]; return i === undefined || i < 0 ? '' : r[i] ?? '' }, text = (f: ColumnField) => String(v(f)).trim().slice(0, 80)
    if (text('name')) { p.name = text('name'); own(p, 'name') }
    if (text('name_en')) p.names = { ...p.names, en: text('name_en') }
    const k = text('kind'); if (k === 'land' || k === 'sea' || k === 'lake') p.kind = k as Kind
    const t = text('terrain').toLowerCase(); if ((TERRAINS as readonly string[]).includes(t)) { p.terrain = t; own(p, 'terrain') }
    const cl = text('climate').toLowerCase(); if ((CLIMATES as readonly string[]).includes(cl) || (cl && slug(cl))) { p.climate = cl; own(p, 'climate') }
    for (const [f, lo, hi] of [['elevation', -12000, 12000], ['depth', 0, 12000], ['population', 0, 1e11], ['urban', 0, 100], ['output', 0, 1e15], ['infra', 0, 100]] as const) { const n = number(v(f), lo, hi); if (n !== undefined) { p[f] = f === 'population' ? Math.round(n) : n; own(p, f) } }
    const goods = Object.fromEntries(text('resources').split(/[\s,;]+/).flatMap((x) => { const [id, n] = x.split('='); return id && slug(id) && n && finite(Number(n)) && Number(n) >= 0 ? [[id, Number(n)] as const] : [] }))
    if (Object.keys(goods).length) { p.resources = goods; own(p, 'resources') }
    const region = text('region') ? unit(regions, 'r', text('region')) : undefined
    if (text('state') || region) { p.state = unit(states, 's', text('state') || text('region'), region); own(p, 'state'); if (!text('state')) states.find((x) => x.id === p.state)!.bare = 1 }
    if (text('country')) { p.country = nation(text('country')); own(p, 'country') }
  }
  let land = W.land
  if (at.kind !== undefined && at.kind >= 0) { land = land.slice(); for (let i = 0; i < land.length; i++) if (W.label[i]) land[i] = LAND[provinces[W.label[i] - 1].kind] }
  return { ...W, land, provinces, states, regions, countries }
}

// ----- 높이 -----
export interface HeightOptions { /** 그림의 가장 어두운 값 · 가장 밝은 값이 뜻하는 m. 실제 m 자료면 비운다 */ low?: number; high?: number; /** 이미 있는 바다와 어긋난 칸을 어떻게 할까 */ coast?: 'keep' | 'redraw' }
/** 높이 자료를 지도의 좌표에 맞춰 얹는다. 자료가 있는 칸은 그 뒤로 자동 생성이 덮지 않는다 */
export function applyHeights(W: World, H: Heights, o: HeightOptions = {}, report: Report = () => {}): { world: World; covered: number; placed: 'coordinates' | 'stretched' } {
  const { w, h } = W, elevation = W.elevation.slice(), real = W.real.slice(), v = W.view
  const k = o.low !== undefined && o.high !== undefined ? (o.high - o.low) / (H.bits === 16 ? 65535 : 255) : 1, base = o.low !== undefined && o.high !== undefined ? o.low : 0
  const planeBoth = v.projection === 'plane' && H.geo && !H.geo.crs, byPlace = !!H.geo && (planeBoth || (v.projection !== 'plane' && !!H.geo.crs)), s = screen(v), fx = H.w / H.from[0], fy = H.h / H.from[1]
  const shift = (x: number) => { if (!byPlace || planeBoth) return [x]; return [x, x - 360, x + 360] }
  const at = (x: number, y: number) => {
    if (x < 0 || y < 0 || x > H.w || y > H.h) return NaN
    const X = Math.min(H.w - 1, Math.max(0, x - 0.5)), Y = Math.min(H.h - 1, Math.max(0, y - 0.5)), a = X | 0, b = Y | 0, u = X - a, t = Y - b
    let sum = 0, all = 0
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { const z = H.data[Math.min(H.h - 1, b + j) * H.w + Math.min(H.w - 1, a + i)], g = (i ? u : 1 - u) * (j ? t : 1 - t); if (g > 0 && !Number.isNaN(z)) { sum += z * g; all += g } }
    return all > 0.3 ? sum / all : NaN
  }
  // 지도 칸이 자료 칸보다 크면 안쪽 여러 점의 평균을 낸다
  const n = Math.max(1, Math.min(4, Math.ceil(H.w / w / 1.5)))
  let covered = 0
  for (let y = 0; y < h; y++) {
    if (!(y & 63)) report(y / h)
    for (let x = 0; x < w; x++) {
      let sum = 0, got = 0
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const px = (x + (i + 0.5) / n) / w, py = (y + (j + 0.5) / n) / h
        let z = NaN
        if (byPlace) {
          const g = s.from(px, py)
          if (!g) continue
          for (const l of shift(g[0])) { const [a, b] = planeBoth ? g : (H.geo!.crs ?? LONLAT).forward(l, g[1]), [c, d] = H.geo!.toPixel(a, b); z = at(c * fx, d * fy); if (!Number.isNaN(z)) break }
        } else z = at(px * H.w, py * H.h)
        if (!Number.isNaN(z)) { sum += z; got++ }
      }
      if (!got) continue
      const i = y * w + x
      elevation[i] = Math.max(-12000, Math.min(12000, Math.round(base + (sum / got) * k))); real[i] = 1; covered++
    }
  }
  if (!covered) fail('noOverlap')
  const land = W.land.slice()
  // 바다가 아직 없는 지도는 높이로 가른다. 이미 있으면 물어본 대로
  if (W.origin.land === 'none' || o.coast === 'redraw') { for (let i = 0; i < land.length; i++) if (real[i] && land[i] !== LAND.lake) land[i] = elevation[i] <= 0 ? LAND.sea : LAND.land; for (let i = 0; i < land.length; i++) if (!land[i]) land[i] = LAND.sea }
  const out: World = { ...W, elevation, real, land, origin: { ...W.origin, elevation: 'imported', land: W.origin.land === 'none' || o.coast === 'redraw' ? 'imported' : W.origin.land } }
  return { world: withHeights(out), covered: covered / (w * h), placed: byPlace ? 'coordinates' : 'stretched' }
}
/** 프로빈스의 고도 · 수심을 칸의 평균으로 채운다. 불러왔거나 적은 값은 그대로 둔다 */
export function withHeights(W: World): World {
  if (!W.provinces.length) return W
  const n = W.provinces.length + 1, sum = new Float64Array(n), count = new Float64Array(n), known = new Float64Array(n)
  for (let i = 0; i < W.label.length; i++) { const z = W.elevation[i], l = W.label[i]; if (z !== UNKNOWN && l) { sum[l] += z; count[l]++; known[l] += W.real[i] } }
  return { ...W, provinces: W.provinces.map((p, i) => {
    const l = i + 1, f = p.kind === 'land' ? 'elevation' : 'depth'
    if (!count[l] || (p[f] !== undefined && !p.made?.[f])) return p
    const z = Math.round(sum[l] / count[l]), q: Province = { ...p, [f]: p.kind === 'land' ? z : Math.max(0, -z) }
    // made는 실제 자료에서 나온 값이 아니라는 표시다. 평균을 낸 칸의 절반 이상이 실제 자료면 붙이지 않는다
    const { [f]: _, ...rest } = p.made ?? {}
    q.made = known[l] * 2 >= count[l] ? rest : { ...rest, [f]: 1 }
    return q
  }) }
}
/** 붓으로 높이를 고친다. 고친 칸은 실제 자료와 같이 지켜진다 */
export function paintHeight(W: World, at: Int32Array, o: { set?: number; add?: number }): World {
  const elevation = W.elevation.slice(), real = W.real.slice()
  for (const i of at) { const z = o.set ?? (elevation[i] === UNKNOWN ? (W.land[i] === LAND.land ? 50 : -50) : elevation[i]) + (o.add ?? 0), dry = W.land[i] === LAND.land; elevation[i] = Math.round(Math.max(dry ? -500 : -12000, Math.min(dry || W.land[i] === LAND.lake ? 12000 : -1, z))); real[i] = 1 }
  return withHeights({ ...W, elevation, real, origin: { ...W.origin, elevation: 'edited' } })
}
/** 도형을 나누고 합치는 편집은 벡터에서 하지 않는다 — 어느 프로빈스가 격자에서 너무 작은지 알려 준다 */
export const hiddenProvinces = (W: World) => measure(W).flatMap((c, i) => (i && !c.count ? [W.provinces[i - 1].key] : []))
export { freshKeys, locked, provinceIndex, ringsOf }
