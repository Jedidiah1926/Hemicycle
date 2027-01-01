// 바뀐 것만 적는 역사. 지도를 복사하지 않고 지금 상태에서 거꾸로 되짚는다
import type { Change, Delta, Entry, EntryKind, Facet, Key, ProvinceRecord, Shape } from './types'

export const LIMIT = 3000
/** 같은 변화를 한 줄로 묶는다 */
export function pack(changes: Change[]): Delta[] {
  const rows = new Map<string, Delta>()
  for (const { facet, key, from, to } of changes) {
    if (from === to) continue
    const id = JSON.stringify([facet, from, to]), old = rows.get(id)
    if (old) old.keys.push(key)
    else rows.set(id, { facet, from, to, keys: [key] })
  }
  return [...rows.values()]
}
/** 한 번에 여러 번 바뀐 값은 처음과 끝만 남긴다 */
export function net(changes: Change[]): Change[] {
  const last = new Map<string, Change>()
  for (const c of changes) {
    const id = c.facet + '\n' + c.key, old = last.get(id)
    if (old) old.to = c.to
    else last.set(id, { ...c })
  }
  return [...last.values()].filter((c) => c.from !== c.to)
}
export function kindOf(list: Change[], electoral: (facet: Facet) => boolean): EntryKind {
  const has = (f: Facet) => list.filter((c) => c.facet === f), owner = has('owner'), held = has('occupier')
  if (owner.length) return owner.some((c) => c.from && c.to) ? 'cession' : 'border'
  if (held.length) return held.some((c) => c.to) ? 'occupation' : 'liberation'
  if (has('control').length || has('shared').length) return 'control'
  if (has('claims').length) return 'claim'
  const zone = list.find((c) => c.facet.startsWith('zone/'))
  return zone ? (electoral(zone.facet) ? 'district' : 'zone') : 'admin'
}
/** 기록의 차례가 곧 시간의 차례다. 날짜가 없는 기록은 앞 기록의 날짜를 따른다 */
export function days(list: Entry[]): number[] {
  let day = -Infinity
  return list.map((e) => (day = Math.max(day, e.day ?? day)))
}
/** day가 끝난 때의 기록 수. 그 뒤의 기록은 아직 일어나지 않았다 */
export function until(list: Entry[], day: number) {
  const at = days(list)
  let lo = 0, hi = at.length
  while (lo < hi) { const m = (lo + hi) >> 1; if (at[m] <= day) lo = m + 1; else hi = m }
  return lo
}
export interface Past {
  /** 그 뒤에 바뀐 값만 들어 있다 */
  facet(facet: Facet, key: Key): string | undefined
  shape(key: Key): Shape | undefined
  record(key: Key): ProvinceRecord | undefined
  /** 그때는 있었고 지금은 없는 곳 · 지금만 있는 곳 */
  gone: Set<Key>
  later: Set<Key>
  touched: Set<Key>
}
export function rewind(list: Entry[], count: number): Past {
  const facets = new Map<string, string>(), shapes = new Map<Key, Shape>(), records = new Map<Key, ProvinceRecord>()
  const gone = new Set<Key>(), later = new Set<Key>(), touched = new Set<Key>(), id = (f: string, k: string) => f + '\n' + k
  for (let i = list.length - 1; i >= count; i--) {
    const e = list[i]
    if (e.structure) {
      for (const k of e.structure.added) { later.add(k); gone.delete(k); shapes.delete(k); records.delete(k) }
      for (const k of e.structure.removed) { later.delete(k); gone.add(k) }
      for (const [k, s] of Object.entries(e.structure.shapes)) { shapes.set(k, s); touched.add(k) }
      for (const [k, r] of Object.entries(e.structure.records)) records.set(k, r)
      for (const [k, row] of Object.entries(e.structure.facets)) for (const [f, v] of Object.entries(row)) facets.set(id(f, k), v!)
    }
    for (const d of e.changes) for (const k of d.keys) { facets.set(id(d.facet, k), d.from); if (d.facet !== 'parent') touched.add(k) }
  }
  return { facet: (f, k) => facets.get(id(f, k)), shape: (k) => shapes.get(k), record: (k) => records.get(k), gone, later, touched }
}
/** 오래된 기록을 줄인다. 분할 · 병합은 도형이 들어 있어 합치지 않는다 */
export function compact(list: Entry[], limit = LIMIT): Entry[] {
  if (list.length <= limit) return list
  const old = list.slice(0, list.length - Math.floor(limit * 0.8)), out: Entry[] = []
  let run: Entry[] = []
  const flush = () => {
    if (!run.length) return
    const last = run[run.length - 1], changes = net(run.flatMap((e) => e.changes.flatMap((d) => d.keys.map((key) => ({ facet: d.facet, key, from: d.from, to: d.to })))))
    if (changes.length) out.push({ id: last.id, day: last.day, kind: run.length === 1 ? last.kind : 'border', source: run.length === 1 ? last.source : 'archive', ...(run.length === 1 && last.note ? { note: last.note } : {}), changes: pack(changes) })
    run = []
  }
  for (const e of old) { if (e.structure) { flush(); out.push(e) } else run.push(e) }
  flush()
  return [...out, ...list.slice(old.length)]
}
