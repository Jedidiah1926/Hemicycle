// 벡터 지도 읽기: GeoJSON · TopoJSON · Shapefile(+DBF · PRJ · CPG). 좌표는 원본 그대로 두고 속성을 함께 읽는다
import { decode } from './bytes'
import { fromEpsg, fromWkt, LONLAT, PLANE, type Crs, type P } from './projection'
import { fail } from './types'

export type Cell = string | number
export interface Feature { id: string; props: Record<string, Cell>; /** 바깥 고리와 구멍. 짝수-홀수 규칙으로 칠한다 */ rings: P[][] }
export interface VectorFile { features: Feature[]; crs: Crs; /** 좌표계를 파일에서 읽었는가. 아니면 좌표 범위로 짐작했다 */ sure: boolean; /** 점 · 선처럼 건너뛴 도형 수 */ skipped: number; repaired: number }
const LIMIT = 2_000_000, MAX = 10_000
type Row = Record<string, unknown>
const row = (v: unknown): Row => (v && typeof v === 'object' && !Array.isArray(v) ? v as Row : {})
const rows = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])
const cell = (v: unknown): Cell | null => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' ? v.trim().slice(0, 200) : typeof v === 'boolean' ? Number(v) : null)
export const cells = (v: unknown) => Object.fromEntries(Object.entries(row(v)).flatMap(([k, x]) => { const c = cell(x); return c === null || c === '' || k === '__proto__' ? [] : [[k.slice(0, 60), c] as const] }).slice(0, 60))

function guess(features: Feature[], crs: Crs | null): { crs: Crs; sure: boolean } {
  if (crs) return { crs, sure: true }
  const ok = features.every((f) => f.rings.every((r) => r.every(([x, y]) => Math.abs(x) <= 360 && Math.abs(y) <= 90.0001)))
  return { crs: ok ? LONLAT : PLANE, sure: false }
}
/** 닫히지 않은 고리는 닫고, 세 점이 안 되는 고리는 버린다 */
function clean(raw: P[][], note: { repaired: number }): P[][] {
  return raw.flatMap((r) => {
    const a = r[0], b = r[r.length - 1]
    if (r.length > 2 && (a[0] !== b[0] || a[1] !== b[1])) { note.repaired++; r = [...r, a] }
    if (r.length < 4) { note.repaired++; return [] }
    return [r]
  })
}
export function readJson(text: string): VectorFile {
  let data: Row
  try { data = row(JSON.parse(text.replace(/^\ufeff/, ''))) } catch { return fail('badJson') }
  const topo = data.type === 'Topology', note = { repaired: 0 }, features: Feature[] = []
  let left = LIMIT, skipped = 0
  const t = topo ? row(data.transform) : {}, [sx, sy] = data.transform ? rows(t.scale).map(Number) : [1, 1], [tx, ty] = data.transform ? rows(t.translate).map(Number) : [0, 0]
  const point = (v: unknown): P => { const [x, y] = rows(v); return typeof x === 'number' && typeof y === 'number' && Number.isFinite(x) && Number.isFinite(y) ? [x, y] : fail('badPoint') }
  const arcs = topo ? rows(data.arcs).map((a) => { let x = 0, y = 0; return rows(a).map((p): P => { const [u, v] = point(p); if (!data.transform) return [u, v]; x += u; y += v; return [x * sx + tx, y * sy + ty] }) }) : []
  const ring = (v: unknown): P[] => {
    if (!topo) { const r = rows(v); if ((left -= r.length) < 0) fail('tooManyPoints', { max: LIMIT }); return r.map(point) }
    const out: P[] = []
    for (const id of rows(v)) {
      const n = Number(id), a = arcs[n < 0 ? ~n : n]
      if (!a || !Number.isInteger(n)) return fail('badArc', { id: String(id).slice(0, 20) })
      if ((left -= a.length) < 0) fail('tooManyPoints', { max: LIMIT })
      const use = n < 0 ? [...a].reverse() : a
      for (let i = out.length ? 1 : 0; i < use.length; i++) out.push(use[i])
    }
    return out
  }
  const visit = (v: unknown, depth: number, outer?: Row): void => {
    if (depth > 12) fail('badJson')
    const f = row(v)
    if (f.type === 'FeatureCollection') return rows(f.features).forEach((x) => visit(x, depth + 1))
    if (f.type === 'Feature') return f.geometry ? visit(f.geometry, depth + 1, f) : void skipped++
    if (f.type === 'GeometryCollection' && !outer) return rows(f.geometries).forEach((x) => visit(x, depth + 1))
    const from = topo ? f : outer ?? f, shapes: unknown[] = []
    const collect = (g: Row) => { const c = topo ? g.arcs : g.coordinates; if (g.type === 'Polygon') shapes.push(c); else if (g.type === 'MultiPolygon') shapes.push(...rows(c)); else if (g.type === 'GeometryCollection') rows(g.geometries).forEach((x) => collect(row(x))); else skipped++ }
    collect(f)
    const rings = clean(shapes.flatMap((p) => rows(p).map(ring)), note)
    if (!rings.length) return
    if (features.length >= MAX) fail('tooManyShapes', { max: MAX })
    const id = cell(from.id)
    features.push({ id: id === null ? '' : String(id), props: cells(from.properties), rings })
  }
  if (topo) {
    // 땅 윤곽과 그 세분이 함께 든 파일이 많다. 다각형이 가장 많은 층 하나만 쓴다
    const score = (o: unknown) => { const g = row(o).geometries; return rows(g ?? [o]).filter((x) => /Polygon$/.test(String(row(x).type))).length }
    const best = Object.values(row(data.objects)).sort((a, b) => score(b) - score(a))[0]
    visit(best, 0)
  } else if (/^(FeatureCollection|Feature|GeometryCollection|(Multi)?Polygon)$/.test(String(data.type))) visit(data, 0)
  else fail(typeof data.format === 'string' ? 'wrongFile' : 'notMap')
  if (!features.length) fail('noPolygons')
  const named = String(row(row(data.crs).properties).name ?? ''), code = /(\d{4,6})\s*$/.exec(named)?.[1], crs = /CRS84/i.test(named) ? LONLAT : code ? fromEpsg(Number(code)) : null
  if (code && !crs) fail('unknownCrs', { name: named.slice(0, 80) })
  return { features, ...guess(features, crs), skipped, ...note }
}

/** DBF: 글자 · 숫자 · 날짜 · 참거짓 칸 */
export function readDbf(b: Uint8Array, cpg = ''): { columns: string[]; rows: Record<string, Cell>[] } {
  if (b.length < 33) return fail('badDbf')
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), n = v.getUint32(4, true), head = v.getUint16(8, true), size = v.getUint16(10, true)
  if (!size || head + size * n > b.length + 1) return fail('badDbf')
  const label = /^\s*(\d+)\s*$/.test(cpg) ? ({ 949: 'euc-kr', 65001: 'utf-8', 932: 'shift_jis', 936: 'gbk', 950: 'big5', 1252: 'windows-1252' } as Record<string, string>)[cpg.trim()] ?? '' : cpg.trim() || ({ 0x4e: 'euc-kr', 0x79: 'euc-kr', 0x13: 'shift_jis', 0x7b: 'shift_jis', 0x4d: 'gbk', 0x57: 'windows-1252', 0x03: 'windows-1252' } as Record<number, string>)[b[29]] || ''
  const cols: { name: string; type: string; at: number; len: number }[] = []
  for (let o = 32, at = 1; o + 32 <= head && b[o] !== 13; o += 32) { const raw = b.subarray(o, o + 11), z = raw.indexOf(0); cols.push({ name: decode(raw.slice(0, z < 0 ? 11 : z), label).trim(), type: String.fromCharCode(b[o + 11]), at, len: b[o + 16] }); at += b[o + 16] }
  const out: Record<string, Cell>[] = []
  for (let i = 0; i < n; i++) {
    const r = head + i * size, rec: Record<string, Cell> = {}
    for (const c of cols) {
      const t = decode(b.slice(r + c.at, r + c.at + c.len), label).replace(/\0/g, '').trim()
      if (!t || /^\*+$/.test(t)) continue
      if (c.type === 'N' || c.type === 'F') { const x = Number(t); if (Number.isFinite(x)) rec[c.name] = x } else if (c.type === 'L') { if (/[YyTtNnFf]/.test(t)) rec[c.name] = /[YyTt]/.test(t) ? 1 : 0 } else rec[c.name] = t.slice(0, 200)
    }
    out.push(rec)
  }
  return { columns: cols.map((c) => c.name), rows: out }
}
export function readShp(b: Uint8Array, side: { dbf?: Uint8Array; prj?: string; cpg?: string } = {}): VectorFile {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), int = (o: number) => v.getInt32(o, true), note = { repaired: 0 }, features: Feature[] = []
  if (b.length < 100 || v.getInt32(0) !== 9994 || int(28) !== 1000) return fail('badShp')
  if (![5, 15, 25].includes(int(32))) return fail('noPolygons')
  const table = side.dbf ? readDbf(side.dbf, side.cpg) : null
  let total = 0, skipped = 0
  for (let at = 100, n = 0; at + 12 <= b.length; n++) {
    const s = at + 8, end = s + v.getInt32(at + 4) * 2
    if (end <= s || end > b.length) return fail('badShp')
    at = end
    if (!int(s)) { skipped++; continue }
    if (int(s) !== int(32) || s + 44 > end) return fail('badShp')
    const parts = int(s + 36), size = int(s + 40), xy = s + 44 + 4 * parts
    if (parts < 1 || size < 1 || xy + 16 * size > end) return fail('badShp')
    if ((total += size) > LIMIT) return fail('tooManyPoints', { max: LIMIT })
    const rings: P[][] = []
    for (let i = 0; i < parts; i++) {
      const a = int(s + 44 + 4 * i), z = i + 1 < parts ? int(s + 48 + 4 * i) : size
      if (a < 0 || z <= a || z > size) return fail('badShp')
      const r: P[] = []
      for (let k = a; k < z; k++) { const x = v.getFloat64(xy + k * 16, true), y = v.getFloat64(xy + k * 16 + 8, true); if (!Number.isFinite(x) || !Number.isFinite(y)) return fail('badPoint'); r.push([x, y]) }
      rings.push(r)
    }
    const ok = clean(rings, note)
    if (!ok.length) { skipped++; continue }
    if (features.length >= MAX) return fail('tooManyShapes', { max: MAX })
    features.push({ id: '', props: table?.rows[n] ?? {}, rings: ok })
  }
  if (!features.length) return fail('noPolygons')
  const crs = side.prj?.trim() ? fromWkt(side.prj) : null
  if (side.prj?.trim() && !crs) return fail('unknownCrs', { name: side.prj.trim().slice(0, 60) })
  return { features, ...guess(features, crs), skipped, ...note }
}

/** 쉼표 · 쌍반점 · 탭 표. 따옴표 안의 줄바꿈도 읽는다 */
export function readCsv(text: string): { columns: string[]; rows: string[][] } {
  const t = text.replace(/^\ufeff/, ''), line = t.slice(0, t.search(/[\r\n]|$/)), sep = [',', ';', '\t', '|'].map((c) => [c, line.split(c).length] as const).sort((a, b) => b[1] - a[1])[0][0]
  const out: string[][] = []
  let r: string[] = [], c = '', q = false
  for (let i = 0; i < t.length; i++) {
    const ch = t[i]
    if (q) { if (ch === '"') { if (t[i + 1] === '"') { c += '"'; i++ } else q = false } else c += ch }
    else if (ch === '"' && !c) q = true
    else if (ch === sep) { r.push(c.trim()); c = '' }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && t[i + 1] === '\n') i++; r.push(c.trim()); c = ''; if (r.some(Boolean)) out.push(r); r = [] }
    else c += ch
  }
  r.push(c.trim()); if (r.some(Boolean)) out.push(r)
  if (q) fail('badCsv')
  if (out.length < 1) fail('emptyTable')
  if (out.length > 200_000) fail('tooManyRows', { max: 200_000 })
  return { columns: out[0], rows: out.slice(1) }
}
const quote = (v: unknown) => { const s = v == null ? '' : String(v); return /[",\n\r]/.test(s) || /^[=+@]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s }
export const writeCsv = (columns: string[], list: unknown[][]) => '\ufeff' + [columns, ...list].map((r) => r.map(quote).join(',')).join('\r\n') + '\r\n'
