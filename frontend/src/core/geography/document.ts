// 저장 형식 — 읽기 · 쓰기 · 옮기기. 망가진 줄은 버리고 나머지는 살린다
import { compact } from './history'
import { arr, cleanRecord, FIELD_IDS, finite, hex, idText, names, obj, slug, table, text } from './schema'
import { ENTRY_KINDS, LAYER_KINDS, LINK_KINDS, type Delta, type Entry, type Facet, type Field, type GeoDoc, type Key, type Layer, type Level, type Link, type Shape, type Share, type Structure, type Unit, type Zone } from './types'

export const VERSION = 1
export const defaultLevels = (): Level[] => [{ id: 'region' }, { id: 'state' }]
export const emptyDoc = (): GeoDoc => ({
  version: 1, serial: 0, scale: null, levels: defaultLevels(), units: table(), admin: table(), capitals: table(), records: table(),
  control: table(), occupier: table(), claims: table(), shared: table(), layers: table(), links: [], retired: table(), history: [],
})
const day = (v: unknown) => (finite(v) ? Math.round(v) : null)
export const cleanLevels = (v: unknown): Level[] => {
  const seen = new Set<string>(), out: Level[] = []
  for (const x of arr(v).map(obj)) if (slug(x.id) && !seen.has(x.id)) { seen.add(x.id); const n = names(x.names); out.push({ id: x.id, ...(n ? { names: n } : {}) }) }
  return out.slice(0, 8)
}
export const cleanUnit = (id: string, v: unknown): Unit | null => {
  const x = obj(v), n = names(x.names)
  if (!slug(id) || !slug(x.level)) return null
  return { id, level: x.level, name: text(x.name), ...(n ? { names: n } : {}), ...(slug(x.parent) ? { parent: x.parent } : {}), ...(idText(x.capital) ? { capital: x.capital } : {}), ...(hex(x.color) ? { color: x.color.toLowerCase() } : {}), ...(idText(x.country) ? { country: x.country } : {}) }
}
export const cleanZone = (id: string, v: unknown): Zone | null => {
  const x = obj(v), n = names(x.names)
  return slug(id) ? { id, name: text(x.name), ...(n ? { names: n } : {}), ...(hex(x.color) ? { color: x.color.toLowerCase() } : {}), ...(finite(x.value) ? { value: x.value } : {}) } : null
}
/** 몫의 합은 1을 넘지 않는다. 1보다 작으면 나머지는 어느 구획에도 들지 않는다. 쓸 수 없으면 null */
export function cleanShares(v: unknown, known: (id: string) => boolean): Share[] | null {
  const rows = new Map<string, number>()
  for (const p of arr(v)) {
    if (!Array.isArray(p) || typeof p[0] !== 'string' || !known(p[0]) || !finite(p[1]) || p[1] < 0) return null
    if (p[1] > 0) rows.set(p[0], (rows.get(p[0]) ?? 0) + p[1])
  }
  const all = [...rows.values()].reduce((a, b) => a + b, 0)
  if (all > 1 + 1e-9) return null
  return [...rows].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
}
export const cleanLink = (v: unknown): Link | null => {
  const x = obj(v), kind = LINK_KINDS.find((k) => k === x.kind)
  if (!kind || !slug(x.id) || !idText(x.a) || !idText(x.b) || x.a === x.b) return null
  return { id: x.id, kind, a: x.a, b: x.b, open: x.open !== false, ...(text(x.name) ? { name: text(x.name) } : {}), ...(finite(x.length) && x.length >= 0 ? { length: x.length } : {}) }
}
export const FACETS = ['owner', 'control', 'occupier', 'claims', 'shared', 'admin', 'parent']
export const isFacet = (v: unknown): v is Facet => typeof v === 'string' && (FACETS.includes(v) || (v.startsWith('zone/') && slug(v.slice(5))))
const shape = (v: unknown): Shape | null => {
  const x = obj(v)
  if (!idText(x.key) || !['path', 'polygon', 'polyline', 'rect', 'circle', 'ellipse'].includes(String(x.tag))) return null
  // 지도 파일과 같은 허용 목록. 저장 파일의 도형이 그대로 화면에 들어간다
  const attrs = Object.fromEntries(Object.entries(obj(x.attrs)).filter(([k, a]) => /^(d|points|c[xy]|r[xy]?|[xy]|width|height|transform|fill-rule)$/.test(k) && ['string', 'number'].includes(typeof a)).map(([k, a]) => [k, String(a)]))
  return { ...structuredClone(x), key: x.key, tag: String(x.tag), attrs }
}
const keyed = <T>(v: unknown, read: (x: unknown, k: string) => T | null | undefined) =>
  table(Object.entries(obj(v)).flatMap(([k, x]) => { const y = idText(k) ? read(x, k) : null; return y == null ? [] : [[k, y] as const] }))
const id = (v: unknown) => (idText(v) ? v : null)
function structure(v: unknown): Structure {
  const x = obj(v), keys = (k: string) => arr(x[k]).filter(idText)
  return { removed: keys('removed'), added: keys('added'), shapes: keyed(x.shapes, shape), records: keyed(x.records, cleanRecord), facets: keyed(x.facets, (row) => Object.fromEntries(Object.entries(obj(row)).filter(([f, s]) => isFacet(f) && typeof s === 'string')) as Partial<Record<Facet, string>>) }
}
function entry(v: unknown): Entry | null {
  const x = obj(v), kind = ENTRY_KINDS.find((k) => k === x.kind)
  if (!kind || !slug(x.id)) return null
  const changes = arr(x.changes).map(obj).flatMap((d): Delta[] => {
    const keys = arr(d.keys).filter(idText)
    return isFacet(d.facet) && typeof d.from === 'string' && typeof d.to === 'string' && keys.length ? [{ facet: d.facet, from: d.from, to: d.to, keys }] : []
  })
  if (!changes.length && !x.structure) return null
  return { id: x.id, day: day(x.day), kind, source: text(x.source, 40), ...(text(x.note, 400) ? { note: text(x.note, 400) } : {}), changes, ...(x.structure ? { structure: structure(x.structure) } : {}) }
}

/** 예전 판의 문서를 지금 판으로. 판이 바뀌면 여기에 한 단계씩 더한다 */
const MIGRATIONS: ((v: Record<string, unknown>) => Record<string, unknown>)[] = [
  // 0: 판 번호가 없던 시험용 문서. 칸의 뜻은 1과 같다
  (v) => ({ ...v, version: 1 }),
]
export type Opened = { doc: GeoDoc; /** 더 새로운 판의 문서. 읽기 전용으로 두고 원본을 그대로 저장한다 */ newer: boolean; dropped: number }
/** keys: 지금 지도에 있는 프로빈스. 없는 곳을 가리키는 자료는 다른 곳에 붙이지 않고 버린다 */
export function openDoc(value: unknown, keys: ReadonlySet<Key>): Opened {
  let v = obj(value)
  const at = finite(v.version) ? Math.floor(v.version) : 0
  if (!Object.keys(v).length) return { doc: emptyDoc(), newer: false, dropped: 0 }
  if (at > VERSION) return { doc: emptyDoc(), newer: true, dropped: 0 }
  for (let i = Math.max(0, at); i < VERSION; i++) v = MIGRATIONS[i](v)
  const doc = emptyDoc(), levels = cleanLevels(v.levels)
  let dropped = 0
  const here = <T>(part: unknown, read: (x: unknown, k: string) => T | null | undefined) => keyed(part, (x, k) => { const y = keys.has(k) ? read(x, k) : null; if (y == null) dropped++; return y })
  doc.serial = finite(v.serial) ? Math.max(0, Math.floor(v.serial)) : 0
  doc.scale = finite(v.scale) && v.scale > 0 ? v.scale : null
  if (levels.length) doc.levels = levels
  const rank = new Map(doc.levels.map((l, i) => [l.id, i]))
  doc.units = keyed(v.units, (x, k) => { const u = cleanUnit(k, x); return u && rank.has(u.level) ? u : null })
  for (const u of Object.values(doc.units)) {
    const p = u.parent ? doc.units[u.parent] : undefined
    if (u.parent && !(p && rank.get(p.level)! < rank.get(u.level)!)) delete u.parent
    if (u.capital && !keys.has(u.capital)) delete u.capital
  }
  doc.admin = here(v.admin, (x) => (typeof x === 'string' && doc.units[x] ? x : null))
  doc.capitals = keyed(v.capitals, (x) => (typeof x === 'string' && keys.has(x) ? x : null))
  doc.records = here(v.records, (x) => { const r = cleanRecord(x); return Object.keys(r).length ? r : null })
  doc.control = here(v.control, id)
  doc.occupier = here(v.occupier, id)
  doc.claims = here(v.claims, (x) => { const l = [...new Set(arr(x).filter(idText))].sort(); return l.length ? l : null })
  doc.shared = here(v.shared, (x) => { const l = cleanShares(x, idText); return l?.length ? l : null })
  doc.layers = keyed(v.layers, (x, k): Layer | null => {
    const l = obj(x), kind = LAYER_KINDS.find((y) => y === l.kind), n = names(l.names)
    if (!slug(k) || !kind) return null
    const zones = keyed(l.zones, (z, zk) => cleanZone(zk, z))
    return {
      id: k, kind, name: text(l.name), ...(n ? { names: n } : {}), ...(l.mixed === true ? { mixed: true } : {}), ...(l.external === true ? { external: true } : {}), basis: l.basis === 'area' ? 'area' : 'population', zones,
      of: here(l.of, (m) => {
        if (typeof m === 'string') return zones[m] ? m : null
        const s = cleanShares(m, (z) => !!zones[z])
        return s?.length ? s : null
      }),
    }
  })
  const seen = new Set<string>()
  doc.links = arr(v.links).map(cleanLink).filter((l): l is Link => !!l && keys.has(l.a) && keys.has(l.b) && !seen.has(l.id) && !!seen.add(l.id))
  doc.retired = keyed(v.retired, id)
  doc.history = compact(arr(v.history).map(entry).filter((e): e is Entry => !!e))
  return { doc, newer: false, dropped }
}
/** 비어 있는 칸은 적지 않는다. external: 게임의 다른 세이브 칸이 원본인 속성 */
export function packDoc(doc: GeoDoc, external: ReadonlySet<Field> = new Set()): Record<string, unknown> | null {
  const out: Record<string, unknown> = { version: doc.version, serial: doc.serial }
  if (doc.scale != null) out.scale = doc.scale
  if (JSON.stringify(doc.levels) !== JSON.stringify(defaultLevels())) out.levels = doc.levels
  const records = Object.entries(doc.records).flatMap(([k, r]) => {
    // 칸의 차례를 고정해 같은 상태가 언제나 같은 파일이 되게 한다
    const row = Object.fromEntries(FIELD_IDS.flatMap((f) => (r[f] === undefined || external.has(f) ? [] : [[f, r[f]] as const])))
    return Object.keys(row).length ? [[k, row] as const] : []
  })
  if (records.length) out.records = Object.fromEntries(records)
  const layers = Object.entries(doc.layers).filter(([, l]) => !l.external)
  if (layers.length) out.layers = Object.fromEntries(layers)
  for (const k of ['units', 'admin', 'capitals', 'control', 'occupier', 'claims', 'shared', 'retired'] as const) if (Object.keys(doc[k]).length) out[k] = doc[k]
  if (doc.links.length) out.links = doc.links
  if (doc.history.length) out.history = doc.history
  return Object.keys(out).length > 2 ? JSON.parse(JSON.stringify(out)) : null
}
