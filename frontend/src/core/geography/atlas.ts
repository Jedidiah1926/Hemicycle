// 공간 데이터의 한 벌. 읽기는 여기의 함수로, 쓰기는 edit 하나로만 한다.
// 게임의 다른 기능이 원본인 값(영토, 경제권, 전쟁의 점령)은 sync로 받아들인다.
import { cleanLevels, cleanLink, cleanShares, cleanUnit, cleanZone, emptyDoc, openDoc, packDoc } from './document'
import { compact, days, kindOf, net, pack, rewind, until } from './history'
import { arr, cleanRecord, FIELDS, finite, hex, idText, mergeRecords, obj, readField, slug, splitRecord, table, text, type Part } from './schema'
import { areaOf, cut, dissolve, inside, rings, toShape } from './shapes'
import { createTopology, type Box, type Topology } from './topology'
import { LAYER_KINDS, type Change, type Command, type Entry, type EntryKind, type ErrorCode, type Facet, type Field, type GeoDoc, type GeoEvent, type Id, type Key, type Kind, type Known, type Layer, type Link, type Meta, type ProvinceRecord, type Result, type Shape, type Share, type Structure, type Unit, type Zone } from './types'

export interface Input {
  shapes: Shape[]
  viewBox: number[]
  owners?: Record<Key, Id>
  names?: (key: Key) => string
  /** 저장된 문서 (docs/geography/DATA_SCHEMA.md) */
  saved?: unknown
  /** 나라 ID 검사. 없으면 모두 받는다 */
  country?: (id: Id) => boolean
  /** 다른 기능이 원본이라 엔진이 쓸 수 없는 값 */
  managed?: (facet: Facet, key: Key) => boolean
  /** 다른 기능이 원본이라 적어도 소용없는 속성 */
  fixed?: (field: Field, key: Key) => boolean
  /** 다른 기능이 그때그때 계산하는 값. 모르면 null */
  external?: { [K in Field]?: (key: Key) => ProvinceRecord[K] | null | undefined }
  /** 다른 세이브 칸에 저장되어 이 문서에는 적지 않는 속성 */
  elsewhere?: Iterable<Field>
}
export interface View {
  day: number
  has(key: Key): boolean
  keys(): Key[]
  facet(facet: Facet, key: Key): string
  controller(key: Key): Id
  shape(key: Key): Shape | undefined
  record(key: Key): ProvinceRecord
  /** 지금과 다른 프로빈스 */
  changed: Key[]
}
export interface Place { country: Id; units: Unit[]; key: Key }
class Fail extends Error { constructor(public code: ErrorCode, public at = '') { super(code + ' ' + at) } }
const fail = (code: ErrorCode, at = ''): never => { throw new Fail(code, at) }
const zoneFacet = (layer: Id): Facet => `zone/${layer}`
const parts = (v: string): Share[] => (!v ? [] : v[0] === '[' ? JSON.parse(v) as Share[] : [[v, 1]])
const encode = (s: Share[]) => (!s.length ? '' : s.length === 1 && s[0][1] > 1 - 1e-9 ? s[0][0] : JSON.stringify(s))
const code = (t: string) => { let h = 2166136261; for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619); h ^= h >>> 15; h = Math.imul(h, 0x85ebca6b); return (h ^ (h >>> 13)) >>> 0 }
const color = (n: number) => '#' + (n & 0xffffff).toString(16).padStart(6, '0')

export type Atlas = ReturnType<typeof createAtlas>
export function createAtlas(input: Input) {
  const shapes = new Map(input.shapes.map((s) => [s.key, s])), opened = openDoc(input.saved, new Set(shapes.keys()))
  const doc: GeoDoc = opened.doc, elsewhere = new Set(input.elsewhere ?? [])
  const owners = table<Id>(Object.entries(input.owners ?? {}).filter(([k, v]) => shapes.has(k) && idText(v)))
  const added = new Map<Key, string>()
  let revision = 0, topology: Topology | null = null, silent = 0
  const versions = new Map<string, number>(), listeners = new Set<(e: GeoEvent) => void>()
  const stamp = (k: string) => versions.set(k, (versions.get(k) ?? 0) + 1)
  const topo = () => (topology ??= createTopology(shapes, input.viewBox))

  // ----- 소속 값 -----
  const layerOf = (f: Facet): Layer | undefined => doc.layers[f.slice(5)]
  function read(f: Facet, key: Key): string {
    if (f === 'owner') return owners[key] ?? ''
    if (f === 'control' || f === 'occupier' || f === 'admin') return doc[f][key] ?? ''
    if (f === 'claims' || f === 'shared') return doc[f][key] ? JSON.stringify(doc[f][key]) : ''
    if (f === 'parent') return doc.units[key]?.parent ?? ''
    const v = layerOf(f)?.of[key]
    return v === undefined ? '' : typeof v === 'string' ? v : JSON.stringify(v)
  }
  function write(f: Facet, key: Key, v: string) {
    const set = <T>(t: Record<string, T>, x: T) => { if (v) t[key] = x; else delete t[key] }
    if (f === 'owner') set(owners, v)
    else if (f === 'control' || f === 'occupier' || f === 'admin') set(doc[f], v)
    else if (f === 'claims') set(doc.claims, v ? JSON.parse(v) as Id[] : [])
    else if (f === 'shared') set(doc.shared, v ? JSON.parse(v) as Share[] : [])
    else if (f === 'parent') { const u = doc.units[key]; if (u) { if (v) u.parent = v; else delete u.parent } }
    else { const l = layerOf(f); if (l) set(l.of, v[0] === '[' ? JSON.parse(v) as Share[] : v) }
  }
  // 어느 값을 가진 프로빈스가 어디인지. 처음 물을 때 만들고 그 뒤에는 바뀐 곳만 옮긴다
  const index = new Map<Facet, Map<string, Set<Key>>>()
  const groups = (f: Facet, v: string): string[] => (f === 'claims' ? (v ? JSON.parse(v) as string[] : ['']) : f === 'shared' || f.startsWith('zone/') ? (v ? parts(v).map((p) => p[0]) : ['']) : [v])
  function membership(f: Facet) {
    let m = index.get(f)
    if (!m) {
      index.set(f, m = new Map())
      for (const k of f === 'parent' ? Object.keys(doc.units) : shapes.keys()) for (const g of groups(f, read(f, k))) { const s = m.get(g); if (s) s.add(k); else m.set(g, new Set([k])) }
    }
    return m
  }
  function shift(f: Facet, key: Key, from: string | null, to: string | null) {
    const m = index.get(f)
    if (!m) return
    if (from != null) for (const g of groups(f, from)) { const s = m.get(g); s?.delete(key); if (s && !s.size) m.delete(g) }
    if (to != null) for (const g of groups(f, to)) { const s = m.get(g); if (s) s.add(key); else m.set(g, new Set([key])) }
  }
  function put(f: Facet, key: Key, v: string) {
    const from = read(f, key)
    if (from === v) return from
    shift(f, key, from, v)
    write(f, key, v)
    return from
  }

  // ----- 읽기 -----
  const has = (k: Key) => shapes.has(k)
  const record = (k: Key): ProvinceRecord => doc.records[k] ?? {}
  function value<F extends Field>(k: Key, f: F): Known<NonNullable<ProvinceRecord[F]>> | null {
    const out = input.external?.[f]?.(k)
    if (out != null) return { value: out as NonNullable<ProvinceRecord[F]>, origin: 'external' }
    const own = record(k)[f]
    return own != null ? { value: own as NonNullable<ProvinceRecord[F]>, origin: 'record' } : null
  }
  const kind = (k: Key): Kind => { const r = record(k); return r.kind ?? (r.terrain === 'ocean' ? 'sea' : r.terrain === 'water' ? 'lake' : 'land') }
  let seaRev = -1, seas = false
  const hasSea = () => { if (seaRev !== revision) { seaRev = revision; seas = [...shapes.keys()].some((k) => kind(k) === 'sea') } return seas }
  /** 바다 프로빈스가 있는 지도는 바다와 맞닿은 곳, 없는 지도는 이웃이 없는 둘레가 긴 곳 */
  function coast(k: Key): Known<boolean> | null {
    const r = value(k, 'coast')
    if (r) return r
    if (!has(k)) return null
    if (kind(k) === 'sea') return { value: true, origin: 'derived' }
    const t = topo(), b = t.borders(k)
    if (hasSea()) return { value: [...b.keys()].some((j) => kind(j) === 'sea'), origin: 'derived' }
    const s = t.site(k)!, shared = [...b.values()].reduce((n, v) => n + v, 0)
    return { value: s.outer > 0 && shared < s.outer * 0.88, origin: 'derived' }
  }
  const owner = (k: Key): Id => owners[k] ?? ''
  const controller = (k: Key): Id => doc.occupier[k] || doc.control[k] || owner(k)
  const nameOf = (k: Key, lang = '') => (lang && record(k).names?.[lang]) || added.get(k) || input.names?.(k) || Object.values(record(k).names ?? {})[0] || k
  const labelOf = (x: { id: Id; name?: string; names?: Record<string, string> } | undefined, lang = '') => (x ? (lang && x.names?.[lang]) || x.name || Object.values(x.names ?? {})[0] || x.id : '')
  const rank = (level: Id) => doc.levels.findIndex((l) => l.id === level)
  function lineage(id: Id | undefined): Unit[] {
    const out: Unit[] = []
    for (let u = id ? doc.units[id] : undefined; u && !out.includes(u); u = u.parent ? doc.units[u.parent] : undefined) out.unshift(u)
    return out
  }
  const place = (k: Key): Place => ({ country: owner(k), units: lineage(doc.admin[k]), key: k })
  const children = (id: Id) => [...(membership('parent').get(id) ?? [])].map((k) => doc.units[k]).filter(Boolean)
  /** 행정구역과 그 아래 모든 구역에 속한 프로빈스 */
  function unitKeys(id: Id): Key[] {
    const own = membership('admin'), out: Key[] = [], stack = [id]
    while (stack.length) { const u = stack.pop()!; out.push(...(own.get(u) ?? [])); stack.push(...children(u).map((c) => c.id)) }
    return out
  }
  const members = (f: Facet, v: string) => [...(membership(f).get(v) ?? [])]
  const sharesOf = (k: Key, layer: Id): Share[] => parts(read(zoneFacet(layer), k))
  function resolve(k: Key): Key | null {
    for (let n = 0; n < 1000 && !shapes.has(k); n++) { if (!doc.retired[k]) return null; k = doc.retired[k] }
    return shapes.has(k) ? k : null
  }
  /** km². 적힌 값이 먼저고, 축척을 알면 도형으로 잰다. 둘 다 없으면 null */
  function area(k: Key): Known<number> | null {
    const r = value(k, 'surface')
    if (r) return r
    const s = doc.scale == null ? undefined : topo().site(k)
    return s ? { value: s.geo.area * doc.scale! ** 2, origin: 'derived' } : null
  }
  function density(k: Key): number | null {
    const p = value(k, 'population'), a = area(k)
    return p && a && a.value > 0 ? p.value / a.value : null
  }
  const capital = (id: Id): Key | null => doc.capitals[id] ?? members('owner', id).find((k) => obj(shapes.get(k)!.province).city === 3) ?? null

  // ----- 식별색 -----
  // ID에서 만든 색을 쓰고, 겹칠 때만 문서에 적는다. 나라 · 지형 · 정당의 표시색과는 아무 관계가 없다
  let ids: Map<string, Key> | null = null
  function palette() {
    if (ids) return ids
    const used = new Map<string, Key>(), rest: Key[] = []
    for (const k of shapes.keys()) {
      const own = doc.records[k]?.rgb ?? (/^rgb_[\da-f]{6}$/i.test(k) ? '#' + k.slice(4).toLowerCase() : '')
      if (own && !used.has(own)) used.set(own, k)
      else rest.push(k)
    }
    for (const k of rest.sort()) {
      let n = code(k), c = color(n)
      // 검정과 흰색은 지도 파일에서 경계선과 바탕으로 자주 쓰여 비워 둔다
      for (; used.has(c) || c === '#000000' || c === '#ffffff'; c = color(++n)) { /* 다음 색 */ }
      used.set(c, k)
      if (c !== color(code(k)) || doc.records[k]?.rgb) (doc.records[k] ??= {}).rgb = c
    }
    return (ids = used)
  }
  const colors = new Map<Key, string>()
  let colored: unknown = null
  function idColor(k: Key) {
    const p = palette()
    if (colored !== p) { colored = p; colors.clear(); for (const [c, j] of p) colors.set(j, c) }
    return colors.get(k) ?? ''
  }

  // ----- 쓰기 -----
  interface Draft { changes: Change[]; records: Set<Key>; definitions: Set<GeoEvent['definitions'][number]>; undo: (() => void)[]; created: Id[]; structure: (Structure & { reshaped: Set<Key>; parent: Record<Key, Key>; successor: Record<Key, Key>; share: Record<Key, number> }) | null; }
  const next = (d: Draft, p: string, taken: (id: string) => boolean) => {
    const was = doc.serial
    let id = ''
    do id = p + (++doc.serial).toString(36); while (taken(id))
    d.undo.push(() => { doc.serial = was })
    return id
  }
  function change(d: Draft, f: Facet, key: Key, to: string) {
    const from = put(f, key, to)
    if (from === to) return
    d.changes.push({ facet: f, key, from, to })
    d.undo.push(() => { put(f, key, from) })
  }
  /** 정의 표(행정구역 · 구획 · 속성)의 한 칸을 통째로 바꾼다 */
  function swap<T>(d: Draft, t: Record<string, T>, k: string, v: T | undefined) {
    const had = Object.hasOwn(t, k), old = t[k]
    if (v === undefined) delete t[k]
    else t[k] = v
    d.undo.push(() => { if (had) t[k] = old; else delete t[k] })
  }
  const provinces = (keys: unknown) => {
    const list = [...new Set(arr(keys))] as Key[]
    if (!list.length) fail('empty')
    for (const k of list) if (!has(k)) fail('unknown-province', String(k))
    return list
  }
  const country = (id: unknown, none = true): Id => {
    if (id === '' && none) return ''
    if (!idText(id) || (input.country && !input.country(id))) fail('unknown-country', String(id))
    return id as Id
  }
  const free = (f: Facet, keys: Key[]) => { if (input.managed) for (const k of keys) if (input.managed(f, k)) fail('managed', k) }
  const unit = (id: unknown): Unit => doc.units[String(id)] ?? fail('unknown-unit', String(id))
  const layer = (id: unknown): Layer => doc.layers[String(id)] ?? fail('unknown-layer', String(id))
  const zone = (l: Layer, id: unknown): Zone => l.zones[String(id)] ?? fail('unknown-zone', String(id))
  const editable = (id: unknown) => { const l = layer(id); if (l.external && (!input.managed || input.managed(zoneFacet(l.id), ''))) fail('managed', l.id); return l }
  const parent = (level: Id, id: unknown) => {
    const u = unit(id)
    return rank(u.level) < rank(level) ? u.id : fail('bad-parent', u.id)
  }
  function shares(v: unknown, known: (id: string) => boolean) {
    const s = cleanShares(v, known)
    return s ?? fail('shares')
  }
  function apply(d: Draft, c: Command) {
    switch (c.do) {
      case 'transfer': {
        const to = country(c.to), keys = provinces(c.keys)
        free('owner', keys)
        // 넘겨받은 나라가 이미 지배하거나 점령한 곳은 점령이 끝난다
        for (const k of keys) { change(d, 'owner', k, to); if (doc.control[k] === to) change(d, 'control', k, ''); if (doc.occupier[k] === to) { free('occupier', [k]); change(d, 'occupier', k, '') } }
        break
      }
      case 'control': case 'occupy': {
        const to = country(c.to), keys = provinces(c.keys), f = c.do === 'control' ? 'control' : 'occupier'
        free(f, keys)
        for (const k of keys) change(d, f, k, to === owner(k) ? '' : to)
        break
      }
      case 'claim': {
        const by = country(c.by, false), keys = provinces(c.keys)
        free('claims', keys)
        for (const k of keys) {
          const l = new Set(doc.claims[k] ?? [])
          if (c.on) l.add(by); else l.delete(by)
          change(d, 'claims', k, l.size ? JSON.stringify([...l].sort()) : '')
        }
        break
      }
      case 'share': {
        const keys = provinces(c.keys), s = shares(c.parts, (id) => idText(id) && (!input.country || input.country(id)))
        for (const k of keys) change(d, 'shared', k, s.length > 1 ? JSON.stringify(s) : '')
        break
      }
      case 'country.merge': {
        const from = country(c.from, false), to = country(c.to, false)
        if (from === to) fail('same', from)
        const keys = members('owner', from)
        free('owner', keys)
        for (const k of keys) change(d, 'owner', k, to)
        for (const f of ['control', 'occupier'] as const) for (const k of shapes.keys()) {
          const v = doc[f][k] === from ? to : doc[f][k]
          if (v && v === owner(k)) { free(f, [k]); change(d, f, k, '') } else if (v && v !== doc[f][k]) { free(f, [k]); change(d, f, k, v) }
        }
        for (const k of members('claims', from)) { const l = [...new Set(doc.claims[k].map((x) => (x === from ? to : x)))].sort(); change(d, 'claims', k, JSON.stringify(l)) }
        for (const k of members('shared', from)) { const l = shares(doc.shared[k].map(([x, w]) => [x === from ? to : x, w]), idText); change(d, 'shared', k, l.length > 1 ? JSON.stringify(l) : '') }
        for (const u of Object.values(doc.units)) if (u.country === from) { swap(d, doc.units, u.id, { ...u, country: to }); d.definitions.add('units') }
        if (doc.capitals[from]) { swap(d, doc.capitals, from, undefined); d.definitions.add('capitals') }
        break
      }
      case 'country.capital': {
        const id = country(c.country, false)
        if (c.key != null && !has(c.key)) fail('unknown-province', String(c.key))
        swap(d, doc.capitals, id, c.key ?? undefined)
        d.definitions.add('capitals')
        break
      }
      case 'assign': {
        const keys = provinces(c.keys), to = c.unit === '' ? '' : unit(c.unit).id
        for (const k of keys) change(d, 'admin', k, to)
        break
      }
      case 'unit.add': {
        const v = obj(c.unit), id = v.id == null ? next(d, 'u', (x) => !!doc.units[x]) : slug(v.id) ? v.id : fail('bad-id', String(v.id))
        if (doc.units[id]) fail('duplicate', id)
        const u = cleanUnit(id, v)
        if (!u || rank(u.level) < 0 || !u.name) return void fail('bad-value', id)
        if (v.parent) u.parent = parent(u.level, v.parent)
        if (u.capital && !has(u.capital)) fail('unknown-province', u.capital)
        if (u.country) country(u.country)
        const to = u.parent
        delete u.parent
        swap(d, doc.units, id, u)
        shift('parent', id, null, '')
        d.undo.push(() => shift('parent', id, read('parent', id), null))
        if (to) change(d, 'parent', id, to)
        d.definitions.add('units'); d.created.push(id)
        if (c.keys?.length) for (const k of provinces(c.keys)) change(d, 'admin', k, id)
        break
      }
      case 'unit.update': {
        const u = unit(c.id), p = obj(c.patch), v = cleanUnit(u.id, { ...u, ...p, level: u.level })!
        if (!v.name) fail('bad-value', u.id)
        if (p.color != null && !hex(p.color)) fail('bad-value', 'color')
        if (v.capital && !has(v.capital)) fail('unknown-province', v.capital)
        if (v.country && p.country) country(v.country)
        if (u.parent) v.parent = u.parent; else delete v.parent
        swap(d, doc.units, u.id, v)
        if ('parent' in p) change(d, 'parent', u.id, p.parent ? parent(u.level, p.parent) : '')
        d.definitions.add('units')
        break
      }
      case 'unit.remove': {
        const u = unit(c.id), up = u.parent ?? ''
        for (const x of children(u.id)) change(d, 'parent', x.id, up)
        for (const k of members('admin', u.id)) change(d, 'admin', k, up)
        retire(d, u.id)
        break
      }
      case 'unit.merge': {
        const to = unit(c.to), from = [...new Set(arr(c.from))].map(unit).filter((u) => u !== to)
        if (!from.length) fail('same', to.id)
        for (const u of from) {
          if (lineage(to.id).includes(u) || rank(u.level) !== rank(to.level)) fail('bad-parent', u.id)
          for (const x of children(u.id)) change(d, 'parent', x.id, to.id)
          for (const k of members('admin', u.id)) change(d, 'admin', k, to.id)
          retire(d, u.id)
        }
        break
      }
      case 'levels': {
        const l = cleanLevels(c.levels), was = doc.levels
        if (!l.length || l.length !== arr(c.levels).length) fail('bad-value', 'levels')
        for (const u of Object.values(doc.units)) {
          const at = l.findIndex((x) => x.id === u.level), up = u.parent ? l.findIndex((x) => x.id === doc.units[u.parent!].level) : -1
          if (at < 0) fail('in-use', u.level)
          if (up >= at) fail('bad-parent', u.id)
        }
        doc.levels = l
        d.undo.push(() => { doc.levels = was })
        d.definitions.add('levels')
        break
      }
      case 'layer.add': {
        const v = obj(c.layer), id = slug(v.id) && !v.id.startsWith('ext.') ? v.id : fail('bad-id', String(v.id)), k = LAYER_KINDS.find((x) => x === v.kind)
        if (doc.layers[id]) fail('duplicate', id)
        if (!k || !text(v.name)) return void fail('bad-value', id)
        const zones = table(Object.entries(obj(v.zones)).map(([z, x]) => [z, cleanZone(z, x) ?? fail('bad-value', z)] as const))
        swap(d, doc.layers, id, { id, kind: k, name: text(v.name), ...(v.mixed === true ? { mixed: true } : {}), ...(obj(v.names) && v.names ? { names: v.names as Record<string, string> } : {}), basis: v.basis === 'area' ? 'area' : 'population', zones, of: table<Id | Share[]>() })
        index.delete(zoneFacet(id))
        d.undo.push(() => { index.delete(zoneFacet(id)) })
        for (const [key, m] of Object.entries(obj(v.of))) { provinces([key]); change(d, zoneFacet(id), key, encode(shares(typeof m === 'string' ? [[m, 1]] : m, (z) => !!zones[z]))) }
        d.definitions.add('layers'); d.created.push(id)
        break
      }
      case 'layer.update': {
        const l = editable(c.id), p = obj(c.patch), mixed = 'mixed' in p ? p.mixed === true : !!l.mixed
        if (!mixed && Object.values(l.of).some((v) => typeof v !== 'string')) fail('in-use', l.id)
        const { mixed: _m, ...rest } = l
        swap(d, doc.layers, l.id, { ...rest, ...(text(p.name) ? { name: text(p.name) } : {}), ...(p.names ? { names: p.names as Record<string, string> } : {}), ...(p.basis === 'area' || p.basis === 'population' ? { basis: p.basis } : {}), ...(mixed ? { mixed: true } : {}) })
        d.definitions.add('layers')
        break
      }
      case 'layer.remove': {
        const l = editable(c.id)
        for (const k of Object.keys(l.of)) change(d, zoneFacet(l.id), k, '')
        swap(d, doc.layers, l.id, undefined)
        d.definitions.add('layers')
        break
      }
      case 'zone.add': {
        const l = editable(c.layer), v = obj(c.zone), id = v.id == null ? next(d, 'z', (x) => !!l.zones[x]) : slug(v.id) ? v.id : fail('bad-id', String(v.id))
        if (l.zones[id]) fail('duplicate', id)
        const z = cleanZone(id, v)
        if (!z?.name) return void fail('bad-value', id)
        swap(d, l.zones, id, z)
        d.definitions.add('layers'); d.created.push(id)
        if (c.keys?.length) for (const k of provinces(c.keys)) change(d, zoneFacet(l.id), k, id)
        break
      }
      case 'zone.update': {
        const l = editable(c.layer), z = zone(l, c.id), v = cleanZone(z.id, { ...z, ...obj(c.patch) })!
        if (!v.name) fail('bad-value', z.id)
        swap(d, l.zones, z.id, v)
        d.definitions.add('layers')
        break
      }
      case 'zone.remove': case 'zone.merge': {
        const l = editable(c.layer), to = c.do === 'zone.merge' ? zone(l, c.to).id : '', from = (c.do === 'zone.merge' ? [...new Set(arr(c.from))] : [c.id]).map((id) => zone(l, id)).filter((z) => z.id !== to)
        if (!from.length) fail('same', to)
        for (const z of from) {
          for (const k of members(zoneFacet(l.id), z.id)) {
            const rest = sharesOf(k, l.id).flatMap(([id, w]): Share[] => (id !== z.id ? [[id, w]] : to ? [[to, w]] : []))
            change(d, zoneFacet(l.id), k, encode(cleanShares(rest, () => true)!))
          }
          swap(d, l.zones, z.id, undefined)
        }
        d.definitions.add('layers')
        break
      }
      case 'zone.assign': {
        const l = editable(c.layer), to = c.zone === '' ? '' : zone(l, c.zone).id
        for (const k of provinces(c.keys)) change(d, zoneFacet(l.id), k, to)
        break
      }
      case 'zone.shares': {
        const l = editable(c.layer), [k] = provinces([c.key]), s = shares(c.parts, (z) => !!l.zones[z])
        if (!l.mixed && (s.length > 1 || (s[0] && s[0][1] < 1 - 1e-9))) fail('shares', l.id)
        change(d, zoneFacet(l.id), k, encode(s))
        break
      }
      case 'record': {
        const keys = provinces(c.keys), rows = Object.entries(obj(c.patch)).map(([f, v]) => {
          if (!Object.hasOwn(FIELDS, f)) fail('bad-value', f)
          const x = v === null ? undefined : readField(f as Field, v)
          if (v !== null && x === undefined) fail('bad-value', f)
          return [f as Field, x] as const
        })
        for (const [f] of rows) for (const k of keys) if (input.fixed?.(f, k)) fail('managed', k)
        for (const k of keys) {
          const r: Record<string, unknown> = { ...record(k) }
          for (const [f, x] of rows) {
            if (f === 'rgb' && x) { const at = palette().get(x as string); if (at && at !== k) fail('duplicate', x as string) }
            if (x === undefined) delete r[f]
            else r[f] = structuredClone(x)
            // 직접 적은 값은 더 이상 일부만 아는 값이 아니다
            if (Array.isArray(r.partial)) { const left = r.partial.filter((p) => p !== f); if (left.length) r.partial = left; else delete r.partial }
          }
          swap(d, doc.records, k, Object.keys(r).length ? r as ProvinceRecord : undefined)
          d.records.add(k)
        }
        break
      }
      case 'migrate': {
        const [from] = provinces([c.from]), [to] = provinces([c.to]), a = value(from, 'population'), b = value(to, 'population')
        if (from === to) fail('same', from)
        // 모르는 인구에서 빼거나 더하면 없던 사람이 생긴다
        if (!a || !b || !(finite(c.people) && c.people > 0 && Math.round(c.people) <= a.value)) return void fail('bad-value', 'people')
        for (const k of [from, to]) if (input.fixed?.('population', k)) fail('managed', k)
        const n = Math.round(c.people)
        swap(d, doc.records, from, { ...record(from), population: a.value - n })
        swap(d, doc.records, to, { ...record(to), population: b.value + n })
        d.records.add(from); d.records.add(to)
        break
      }
      case 'scale': {
        const was = doc.scale
        if (c.km !== null && !(finite(c.km) && c.km > 0)) fail('bad-value', 'scale')
        doc.scale = c.km
        d.undo.push(() => { doc.scale = was })
        d.definitions.add('scale')
        break
      }
      case 'link.add': case 'link.update': case 'link.remove': {
        const was = doc.links, at = c.do === 'link.add' ? -1 : was.findIndex((l) => l.id === c.id)
        if (c.do !== 'link.add' && at < 0) fail('unknown-link', c.id)
        d.undo.push(() => { doc.links = was })
        d.definitions.add('links')
        if (c.do === 'link.remove') { doc.links = was.filter((_, i) => i !== at); break }
        const raw = c.do === 'link.add' ? { ...c.link, id: c.link.id ?? next(d, 'l', (x) => was.some((l) => l.id === x)) } : { ...was[at], ...obj(c.patch), id: c.id }
        for (const k of [raw.a, raw.b]) if (!has(k)) fail('unknown-province', String(k))
        if (raw.a === raw.b) fail('same', raw.a)
        const l = cleanLink(raw)
        if (!l) return void fail('bad-value', String(raw.id))
        if (c.do === 'link.add' && was.some((x) => x.id === l.id)) fail('duplicate', l.id)
        doc.links = at < 0 ? [...was, l] : was.map((x, i) => (i === at ? l : x))
        if (at < 0) d.created.push(l.id)
        break
      }
      case 'split': split(d, c); break
      case 'merge': merge(d, c); break
      default: fail('bad-value', String((c as { do: string })?.do))
    }
  }
  function retire(d: Draft, id: Id) {
    const was = read('parent', id)
    shift('parent', id, was, null)
    d.undo.push(() => shift('parent', id, null, was))
    swap(d, doc.units, id, undefined)
    d.definitions.add('units')
  }

  // ----- 프로빈스 분할 · 병합 -----
  const perProvince = (): Facet[] => ['owner', 'control', 'occupier', 'claims', 'shared', 'admin', ...Object.keys(doc.layers).map(zoneFacet)]
  // 밖에서 온 구획은 원본을 가진 기능이 알림을 받아 함께 고친다
  const inner = () => perProvince().filter((f) => !layerOf(f)?.external)
  /** 다른 화면이 인구나 생산을 맡은 곳은 나누거나 합치면 두 쪽의 합이 어긋난다 */
  const settled = (keys: Key[]) => { for (const k of keys) for (const f of ['population', 'output'] as const) if (input.fixed?.(f, k)) fail('managed', k) }
  function reshape(d: Draft): NonNullable<Draft['structure']> {
    if (d.structure) fail('bad-value', 'structure') // 한 번에 하나씩. 역사 기록 하나가 도형 변화 하나를 적는다
    return (d.structure = { removed: [], added: [], shapes: table(), records: table(), facets: table(), reshaped: new Set<Key>(), parent: table<Key>(), successor: table<Key>(), share: table<number>() })
  }
  function place2(d: Draft, key: Key, s: Shape | null, after?: Key) {
    const was = [...shapes]
    d.undo.push(() => { shapes.clear(); for (const [k, v] of was) shapes.set(k, v) })
    if (!s) shapes.delete(key)
    else if (shapes.has(key)) shapes.set(key, s)
    else {
      // 나뉜 땅은 원래 자리 바로 뒤에 둔다. 겹쳐 그린 지도의 순서가 바뀌지 않는다
      shapes.clear()
      for (const [k, v] of was) { shapes.set(k, v); if (k === after) shapes.set(key, s) }
    }
  }
  function split(d: Draft, c: Extract<Command, { do: 'split' }>) {
    const [key] = provinces([c.key]), base = shapes.get(key)!, line = c.line
    if (!Array.isArray(line) || line.length !== 2 || !line.every((p) => Array.isArray(p) && p.length === 2 && p.every(finite))) fail('bad-value', 'line')
    for (const f of inner()) if (read(f, key)) free(f, [key])
    settled([key])
    const halves = cut(rings(base), line) ?? fail('no-cut', key)
    if (c.weights && (c.weights.length !== 2 || !c.weights.every((w) => finite(w) && w >= 0) || !(c.weights[0] + c.weights[1] > 0))) fail('bad-value', 'weights')
    // 넓은 쪽이 원래 ID를 지킨다
    const areas = halves.map(areaOf), order = areas[0] >= areas[1] ? [0, 1] : [1, 0]
    const s = reshape(d), taken = (k: string) => shapes.has(k) || !!doc.retired[k] || doc.history.some((e) => e.structure && [...e.structure.added, ...e.structure.removed].includes(k))
    const stem = key.replace(/\.p[\da-z]+$/, ''), fresh = next(d, stem + '.p', taken)
    const made = splitRecord(record(key), order.map((i) => (c.weights ?? areas)[i]), order.map((i) => areas[i]))
    s.shapes[key] = base; s.records[key] = structuredClone(record(key)); s.added = [fresh]; s.reshaped.add(key); s.reshaped.add(fresh); s.parent[fresh] = key
    const ratio = c.weights ?? areas, whole = ratio[0] + ratio[1]
    s.share[key] = ratio[order[0]] / whole; s.share[fresh] = ratio[order[1]] / whole
    // 새로 생긴 곳이 원래 있던 곳의 식별색을 밀어내지 않는다
    const used = palette()
    let hue = code(fresh)
    while (used.has(color(hue)) || ['#000000', '#ffffff'].includes(color(hue))) hue++
    if (color(hue) !== color(code(fresh))) made[1].rgb = color(hue)
    place2(d, key, toShape(base, key, halves[order[0]]))
    place2(d, fresh, toShape(base, fresh, halves[order[1]]), key)
    ;[key, fresh].forEach((k, i) => {
      const label = text(c.names?.[order[i]])
      if (label || i) { const was = added.get(k); added.set(k, label || nameOf(key) + ' 2'); d.undo.push(() => { if (was == null) added.delete(k); else added.set(k, was) }) }
      swap(d, doc.records, k, Object.keys(made[i]).length ? made[i] : undefined)
      d.records.add(k)
    })
    for (const f of perProvince()) {
      const v = read(f, key)
      write(f, fresh, v)
      shift(f, fresh, null, v)
      d.undo.push(() => { shift(f, fresh, v, null); write(f, fresh, '') })
    }
    relink(d, key, [key, fresh])
    d.created.push(fresh)
  }
  /** 끊어진 연결을 반대쪽 끝에서 가까운 조각에 붙인다 */
  function relink(d: Draft, key: Key, to: Key[]) {
    const was = doc.links, at = (k: Key) => { const r = rings(shapes.get(k)!)[0] ?? []; return r.reduce((n, p) => [n[0] + p[0] / r.length, n[1] + p[1] / r.length], [0, 0]) }
    if (!was.some((l) => l.a === key || l.b === key)) return
    d.undo.push(() => { doc.links = was })
    const best = (other: Key) => { const o = at(other); return [...to].sort((p, q) => Math.hypot(at(p)[0] - o[0], at(p)[1] - o[1]) - Math.hypot(at(q)[0] - o[0], at(q)[1] - o[1]))[0] }
    doc.links = was.map((l) => (l.a === key ? { ...l, a: best(l.b) } : l.b === key ? { ...l, b: best(l.a) } : l))
    d.definitions.add('links')
  }
  function merge(d: Draft, c: Extract<Command, { do: 'merge' }>) {
    const into = provinces([c.into])[0], keys = [into, ...provinces(c.keys).filter((k) => k !== into)], gone = keys.slice(1)
    if (!gone.length) fail('same', into)
    for (const f of ['owner', 'control', 'occupier', 'shared'] as const) for (const k of gone) if (read(f, k) !== read(f, into)) fail('mixed-owner', k)
    for (const f of inner()) for (const k of keys) if (read(f, k)) free(f, [k])
    settled(keys)
    // 떨어진 땅도 합칠 수 있지만 사이에 다른 프로빈스가 낀 채로는 안 된다
    const t = topo(), seen = new Set([into]), stack = [into]
    while (stack.length) for (const j of t.borders(stack.pop()!).keys()) if (keys.includes(j) && !seen.has(j)) { seen.add(j); stack.push(j) }
    for (const k of gone) if (!seen.has(k) && [...t.borders(k).keys()].some((j) => kind(j) !== 'sea')) fail('apart', k)
    const list: Part[] = keys.map((k) => ({ record: full(k), area: t.site(k)!.geo.area })), all = list.reduce((n, p) => n + p.area, 0)
    for (const l of Object.values(doc.layers)) {
      const f = zoneFacet(l.id), now = new Set(keys.map((k) => read(f, k)))
      if (now.size < 2) continue
      if (!l.mixed && !c.mix) fail('mixed-zone', l.id)
      // 몫은 그 구획이 쓰는 기준(인구 · 넓이)으로 다시 잰다. 인구를 하나라도 모르면 넓이로 잰다
      const people = l.basis === 'population' && list.every((p) => p.record.population != null) && list.some((p) => p.record.population! > 0)
      const weight = list.map((p) => (people ? p.record.population! : p.area)), sum = weight.reduce((a, b) => a + b, 0) || all || 1, rows = new Map<Id, number>()
      keys.forEach((k, i) => sharesOf(k, l.id).forEach(([z, w]) => rows.set(z, (rows.get(z) ?? 0) + w * weight[i] / sum)))
      const mixed = [...rows].map(([z, w]): Share => [z, Math.min(1, w)]).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
      change(d, f, into, l.mixed ? encode(mixed) : mixed[0]?.[0] ?? '')
    }
    const claims = [...new Set(keys.flatMap((k) => doc.claims[k] ?? []))].sort()
    change(d, 'claims', into, claims.length ? JSON.stringify(claims) : '')
    const s = reshape(d), merged = mergeRecords(list)
    s.removed = gone; s.reshaped.add(into)
    for (const k of keys) { s.shapes[k] = shapes.get(k)!; s.records[k] = structuredClone(record(k)) }
    palette()
    const outline = dissolve(keys.map((k) => rings(shapes.get(k)!)))
    for (const k of gone) {
      s.facets[k] = Object.fromEntries(perProvince().map((f) => [f, read(f, k)]).filter(([, v]) => v))
      for (const f of perProvince()) { const v = read(f, k); shift(f, k, v, null); write(f, k, ''); d.undo.push(() => { write(f, k, v); shift(f, k, null, v) }) }
      swap(d, doc.records, k, undefined)
      swap(d, doc.retired, k, into)
      s.successor[k] = into
      place2(d, k, null)
    }
    place2(d, into, toShape(shapes.get(into)!, into, outline))
    swap(d, doc.records, into, Object.keys(merged).length ? merged : undefined)
    d.records.add(into)
    const was = doc.links, move = (k: Key) => (gone.includes(k) ? into : k)
    if (was.some((l) => gone.includes(l.a) || gone.includes(l.b))) {
      d.undo.push(() => { doc.links = was })
      doc.links = was.map((l) => ({ ...l, a: move(l.a), b: move(l.b) })).filter((l) => l.a !== l.b)
      d.definitions.add('links')
    }
    for (const u of Object.values(doc.units)) if (u.capital && gone.includes(u.capital)) { swap(d, doc.units, u.id, { ...u, capital: into }); d.definitions.add('units') }
    for (const [id, k] of Object.entries(doc.capitals)) if (gone.includes(k)) { swap(d, doc.capitals, id, into); d.definitions.add('capitals') }
  }
  /** 다른 기능이 계산하는 값까지 합친 속성. 합칠 때 통계를 잃지 않게 한다 */
  function full(k: Key): ProvinceRecord {
    const r: Record<string, unknown> = { ...record(k) }
    for (const f of Object.keys(input.external ?? {}) as Field[]) { const v = value(k, f); if (v) r[f] = v.value }
    return r as ProvinceRecord
  }

  // ----- 확정 -----
  const draft = (): Draft => ({ changes: [], records: new Set(), definitions: new Set(), undo: [], created: [], structure: null })
  function commit(d: Draft, meta: Meta): GeoEvent {
    const changes = net(d.changes), s = d.structure, source = text(meta.source, 40) || 'edit', day = finite(meta.day) ? Math.round(meta.day) : null
    if (s) { topology?.update([...s.removed, ...s.reshaped]); ids = null }
    else if ([...d.records].length) ids = null
    revision++
    for (const f of new Set(changes.map((c) => c.facet))) stamp(f)
    if (d.records.size) stamp('records')
    for (const x of d.definitions) stamp(x)
    if (s) stamp('shapes')
    const dated = changes.filter((c) => c.facet !== 'parent' || doc.units[c.key])
    if (meta.record !== false && (dated.length || s)) {
      const kind: EntryKind = meta.kind ?? (s ? (s.added.length ? 'split' : 'merge') : kindOf(dated, (f) => layerOf(f)?.kind === 'electoral')), last = days(doc.history).at(-1) ?? -Infinity
      const entry: Entry = { id: 'h' + (++doc.serial).toString(36), day: day == null ? null : Math.max(day, Number.isFinite(last) ? last : day), kind, source, ...(text(meta.note, 400) ? { note: text(meta.note, 400) } : {}), changes: pack(dated) }
      if (s) entry.structure = { removed: s.removed, added: s.added, shapes: s.shapes, records: s.records, facets: s.facets }
      doc.history.push(entry)
      if (doc.history.length > 3000) doc.history = compact(doc.history)
      stamp('history')
    }
    const event: GeoEvent = {
      revision, source, day, changes, records: [...d.records], definitions: [...d.definitions],
      structure: s ? { removed: s.removed, added: s.added, reshaped: [...s.reshaped], successor: s.successor, parent: s.parent, share: s.share } : null,
    }
    if (!silent) for (const f of [...listeners]) { try { f(event) } catch (x) { console.error('[geography]', x) } }
    return event
  }
  /** 명령을 차례로 적용한다. 하나라도 틀리면 아무것도 바뀌지 않는다 */
  function edit(commands: Command | Command[], meta: Meta = {}): Result {
    const d = draft()
    try {
      if (opened.newer) fail('managed', 'version')
      const list = Array.isArray(commands) ? commands : [commands]
      if (!list.length) fail('empty')
      for (const c of list) apply(d, c)
      if (!meta.kind && list.some((c) => c.do === 'country.merge')) meta = { ...meta, kind: 'unify' }
    } catch (x) {
      for (const u of d.undo.reverse()) u()
      if (x instanceof Fail) return { ok: false, code: x.code, at: x.at }
      throw x
    }
    return { ok: true, event: commit(d, meta), created: d.created }
  }
  /** 다른 기능이 이미 바꾼 값을 받아들인다. 검사하지 않고, 기본은 역사에 적지 않는다 */
  function sync(rows: { facet: Facet; values: Record<Key, string | undefined> }[], meta: Meta = {}): GeoEvent | null {
    const d = draft()
    for (const { facet, values } of rows) for (const k of shapes.keys()) change(d, facet, k, values[k] ?? '')
    return d.changes.length ? commit(d, { source: 'sync', record: false, ...meta }) : null
  }
  /** 다른 세이브 칸이 원본인 속성(지형 · 고도)을 받아들인다 */
  function syncRecords(rows: Iterable<readonly [Key, ProvinceRecord]>, fields: Field[]) {
    let n = 0
    for (const [k, v] of rows) {
      if (!has(k)) continue
      const now: Record<string, unknown> = { ...record(k) }, clean = cleanRecord(v) as Record<string, unknown>
      for (const f of fields) if (clean[f] === undefined) delete now[f]; else now[f] = clean[f]
      if (JSON.stringify(now) === JSON.stringify(record(k))) continue
      n++
      if (Object.keys(now).length) doc.records[k] = now as ProvinceRecord; else delete doc.records[k]
    }
    if (n) { revision++; stamp('records') }
    return n
  }
  /** 다른 기능이 원본인 구획을 통째로 받아들인다 (경제권 · 선거구). id는 ext. 로 시작한다 */
  function syncLayer(l: Pick<Layer, 'id' | 'kind' | 'name'> & { zones: Zone[]; of: Record<Key, Id> }, meta: Meta = {}): GeoEvent | null {
    const old = doc.layers[l.id], zones = table(l.zones.flatMap((z) => { const c = cleanZone(z.id, z); return c ? [[c.id, c] as const] : [] }))
    if (!old) doc.layers[l.id] = { id: l.id, kind: l.kind, name: l.name, basis: 'population', external: true, zones, of: table() }
    else if (JSON.stringify(old.zones) !== JSON.stringify(zones) || old.name !== l.name) { old.zones = zones; old.name = l.name; old.external = true; revision++; stamp('layers') }
    else old.external = true
    return sync([{ facet: zoneFacet(l.id), values: table(Object.entries(l.of).filter(([, z]) => zones[z])) }], meta)
  }
  function dropLayer(id: Id) { if (doc.layers[id]?.external) { delete doc.layers[id]; index.delete(zoneFacet(id)); revision++; stamp('layers') } }

  // ----- 이름으로 적힌 권역 · 주 (지도 편집기의 provinceGeography) -----
  const label = (k: Key, level: Id) => lineage(doc.admin[k]).find((u) => u.level === level)?.name ?? ''
  const projection = (k: Key) => ({ region: label(k, 'region'), state: label(k, 'state') })
  /** 이름이 같은 행정구역에 넣고, 없으면 만든다. 이미 맞으면 더 낮은 소속(시군구 등)을 그대로 둔다 */
  function adopt(rows: Iterable<readonly [Key, { region: string; state: string }]>, meta: Meta = {}) {
    const d = draft(), byName = new Map<string, Unit>(), tag = (level: Id, name: string, up = '') => level + '\n' + name + '\n' + up
    for (const u of Object.values(doc.units)) if (!byName.has(tag(u.level, u.name, u.parent))) byName.set(tag(u.level, u.name, u.parent), u)
    const ensure = (level: Id, name: string, up: Id) => {
      const old = byName.get(tag(level, name, up))
      if (old) return old.id
      // 이름에서 만든 ID라 저장하지 않은 지도도 열 때마다 같은 ID가 된다
      const stem = level[0] + '_' + code(tag(level, name, up)).toString(36)
      let id = stem
      for (let n = 2; doc.units[id]; n++) id = stem + '_' + n
      const u: Unit = { id, level, name }
      swap(d, doc.units, id, u); shift('parent', id, null, '')
      if (up) change(d, 'parent', id, up)
      byName.set(tag(level, name, up), u); d.definitions.add('units')
      return id
    }
    const levels = new Set(doc.levels.map((l) => l.id))
    for (const [k, row] of rows) {
      if (!has(k)) continue
      // 사용자가 없앤 단계의 이름은 읽지 않는다
      const now = projection(k), region = levels.has('region') ? row.region : '', state = levels.has('state') ? row.state : ''
      if (now.region === region && now.state === state) continue
      const top = region ? ensure('region', region, '') : ''
      change(d, 'admin', k, state ? ensure('state', state, top) : top)
    }
    return d.changes.length || d.definitions.size ? commit(d, { source: 'map', record: false, ...meta }) : null
  }
  /** 지도 파일을 들여오며 나라 ID가 바뀌었을 때 */
  function renameCountries(map: ReadonlyMap<Id, Id>) {
    const to = (id: Id) => map.get(id) ?? id, all = (f: Facet, v: string) => (!v ? v : f === 'claims' ? JSON.stringify([...new Set((JSON.parse(v) as Id[]).map(to))].sort()) : f === 'shared' ? JSON.stringify((JSON.parse(v) as Share[]).map(([a, w]) => [to(a), w])) : to(v))
    const mine: Facet[] = ['owner', 'control', 'occupier', 'claims', 'shared']
    for (const f of mine) for (const k of shapes.keys()) put(f, k, all(f, read(f, k)))
    for (const u of Object.values(doc.units)) if (u.country) u.country = to(u.country)
    doc.capitals = table(Object.entries(doc.capitals).map(([a, k]) => [to(a), k] as const))
    for (const e of doc.history) {
      for (const c of e.changes) if (mine.includes(c.facet)) { c.from = all(c.facet, c.from); c.to = all(c.facet, c.to) }
      for (const row of Object.values(e.structure?.facets ?? {})) for (const f of mine) if (row[f]) row[f] = all(f, row[f]!)
    }
    revision++
    for (const f of mine) stamp(f)
  }

  // ----- 역사 -----
  function at(day: number): View {
    const p = rewind(doc.history, until(doc.history, day)), exists = (k: Key) => (shapes.has(k) ? !p.later.has(k) : p.gone.has(k))
    const facet = (f: Facet, k: Key) => p.facet(f, k) ?? (shapes.has(k) || f === 'parent' ? read(f, k) : '')
    return {
      day, has: exists, keys: () => [...[...shapes.keys()].filter(exists), ...p.gone], facet,
      controller: (k) => facet('occupier', k) || facet('control', k) || facet('owner', k),
      shape: (k) => (exists(k) ? p.shape(k) ?? shapes.get(k) : undefined), record: (k) => p.record(k) ?? record(k),
      changed: [...p.touched, ...p.gone].filter((k, i, l) => exists(k) && l.indexOf(k) === i),
    }
  }
  /** 지난 날의 변화를 적는다. 지금 상태는 그대로고, 그날 뒤의 상태와 맞지 않으면 받지 않는다 */
  function recall(e: { day: number; facet: Facet; keys: Key[]; from: string; to: string; kind?: EntryKind; note?: string; source?: string }): Result {
    try {
      if (!finite(e.day)) fail('bad-value', 'day')
      if (!e.facet || e.facet === 'parent' || (e.facet.startsWith('zone/') && !layerOf(e.facet))) fail('bad-value', 'facet')
      if (typeof e.from !== 'string' || typeof e.to !== 'string' || e.from === e.to) fail('same')
      if (['owner', 'control', 'occupier'].includes(e.facet)) { country(e.from); country(e.to) } else if (e.facet === 'admin') { if (e.from) unit(e.from); if (e.to) unit(e.to) } else if (e.facet.startsWith('zone/')) { const l = layerOf(e.facet)!; if (e.from) zone(l, e.from); if (e.to) zone(l, e.to) } else fail('bad-value', 'facet')
      if (!e.keys?.length) fail('empty')
      const then = at(e.day)
      for (const k of e.keys) { if (!then.has(k)) fail('unknown-province', k); if (then.facet(e.facet, k) !== e.to) fail('chain', k) }
    } catch (x) { if (x instanceof Fail) return { ok: false, code: x.code, at: x.at }; throw x }
    const list = e.keys.map((key) => ({ facet: e.facet, key, from: e.from, to: e.to }))
    const entry: Entry = { id: 'h' + (++doc.serial).toString(36), day: Math.round(e.day), kind: e.kind ?? kindOf(list, (f) => layerOf(f)?.kind === 'electoral'), source: e.source ?? 'chronicle', ...(text(e.note, 400) ? { note: text(e.note, 400) } : {}), changes: pack(list) }
    doc.history.splice(until(doc.history, e.day), 0, entry)
    revision++; stamp('history')
    return { ok: true, event: { revision, source: entry.source, day: entry.day, changes: [], records: [], structure: null, definitions: [] }, created: [entry.id] }
  }
  /** 기록을 지운다. 그보다 오래된 기록이 이어져 있으면 과거가 어긋나므로 남겨 둔다 */
  function forget(id: Id): Result {
    const i = doc.history.findIndex((e) => e.id === id), e = doc.history[i]
    if (!e) return { ok: false, code: 'unknown-entry', at: id }
    const mine = new Set(e.changes.flatMap((c) => c.keys.map((k) => c.facet + '\n' + k)))
    if (e.structure || doc.history.slice(0, i).some((x) => x.changes.some((c) => c.keys.some((k) => mine.has(c.facet + '\n' + k))))) return { ok: false, code: 'chain', at: id }
    doc.history.splice(i, 1)
    revision++; stamp('history')
    return { ok: true, event: { revision, source: 'chronicle', day: e.day, changes: [], records: [], structure: null, definitions: [] }, created: [] }
  }

  return {
    /** 읽기 전용으로 쓴다. 고치려면 edit */
    doc: doc as Readonly<GeoDoc>, newer: opened.newer, dropped: opened.dropped, viewBox: input.viewBox,
    get revision() { return revision },
    version: (...k: string[]) => k.reduce((n, x) => n + (versions.get(x) ?? 0), 0),
    keys: () => [...shapes.keys()], get size() { return shapes.size }, has, resolve, shape: (k: Key) => shapes.get(k), shapes: () => [...shapes.values()],
    name: nameOf, label: labelOf, record, value, kind, coast, area, density, idColor, byColor: (c: string) => palette().get(c.toLowerCase()) ?? null,
    owner, control: (k: Key) => doc.control[k] ?? '', occupier: (k: Key) => doc.occupier[k] ?? '', controller, claims: (k: Key) => doc.claims[k] ?? [], shared: (k: Key) => doc.shared[k] ?? [],
    capital, place, unit: (id: Id): Unit | undefined => doc.units[id], units: (level?: Id) => Object.values(doc.units).filter((u) => !level || u.level === level), children, unitKeys, lineage,
    layer: (id: Id): Layer | undefined => doc.layers[id], layers: () => Object.values(doc.layers), zones: sharesOf, facet: read, members, groups: (f: Facet) => [...membership(f).keys()].filter(Boolean),
    links: () => doc.links as readonly Link[],
    get topology() { return topo() },
    borders: (k: Key) => topo().borders(k), pick: (x: number, y: number) => topo().at(x, y), within: (b: Box) => topo().within(b), nearest: (x: number, y: number, n = 1, accept?: (k: Key) => boolean) => topo().nearest(x, y, n, accept),
    search(q: string, limit = 50): Key[] {
      const t = q.trim().toLowerCase(), out: Key[] = []
      if (t) for (const k of shapes.keys()) { if (k.toLowerCase().includes(t) || nameOf(k).toLowerCase().includes(t) || Object.values(record(k).names ?? {}).some((n) => n.toLowerCase().includes(t))) out.push(k); if (out.length >= limit) break }
      return out
    },
    inside: (k: Key, x: number, y: number) => shapes.has(k) && inside(rings(shapes.get(k)!), x, y),
    /** 밖에서 온 값이 바뀌어 다시 읽어야 할 때 */
    touch(k: string) { revision++; stamp(k) },
    edit, sync, syncRecords, syncLayer, dropLayer, adopt, projection, renameCountries,
    /** 알림 없이 여러 번 고칠 때 */
    quietly<T>(f: () => T): T { silent++; try { return f() } finally { silent-- } },
    subscribe(f: (e: GeoEvent) => void) { listeners.add(f); return () => { listeners.delete(f) } },
    at, recall, forget, history: () => doc.history as readonly Entry[],
    save: () => (opened.newer ? JSON.parse(JSON.stringify(input.saved)) as Record<string, unknown> : (palette(), packDoc(doc, elsewhere))),
  }
}
export const blank = emptyDoc
