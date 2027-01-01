// How far a known technology is really in use. A technology without an entry in
// `adoption` or `pilot` is in general use, which is also how saves from before
// this system read.
import type { Condition, Content, Country, Id, SocietyKey, TechEntry, TerrainKey } from '../eras/types'

type Known = { c: Country; techs: ReadonlySet<Id> }
export const share = (r: Known, id: Id) => (!r.techs.has(id) ? 0 : id in r.c.adoption ? r.c.adoption[id] : id in r.c.pilot ? 0 : 1)

const after = new WeakMap<Content['techs'], Map<Id, Id[]>>()
/** What replaces each technology. */
export function successors(content: Content) {
  let m = after.get(content.techs)
  if (!m) {
    m = new Map()
    for (const t of content.techs.values()) for (const old of t.replaces ?? []) m.set(old, [...(m.get(old) ?? []), t.id])
    after.set(content.techs, m)
  }
  return m
}
/** How far newer technologies have pushed this one out, 0 to 1. */
export function wear(content: Content, r: Known, id: Id) {
  let v = 0
  for (const s of successors(content).get(id) ?? []) v = Math.max(v, share(r, s))
  return v
}
/** Share that still counts. What is obsolete keeps part of its worth, because the newer methods are built on it. */
export const use = (content: Content, r: Known, id: Id) => share(r, id) * (1 - 0.5 * wear(content, r, id))

/** How far what a condition asks for has spread. Anything that is not a technology counts as present. */
export function reach(r: Known, c?: Condition): number {
  if (!c) return 1
  if ('all' in c) return Math.min(1, ...c.all.map((x) => reach(r, x)))
  if ('any' in c) return Math.max(0, ...c.any.map((x) => reach(r, x)))
  return 'tech' in c ? share(r, c.tech) : 1
}
/** Sum of one kind of strength over the technologies in use. */
export function total(content: Content, r: Known, part: 'terrain', key: TerrainKey): number
export function total(content: Content, r: Known, part: 'society', key: SocietyKey): number
export function total(content: Content, r: Known, part: 'terrain' | 'society', key: string): number {
  let n = 0
  for (const id of r.techs) {
    const v = (content.techs.get(id)?.[part] as Record<string, number> | undefined)?.[key]
    if (v) n += v * use(content, r, id)
  }
  return n
}
