// Places for the technology graph. They depend only on the list of technologies,
// so choosing or finishing one never moves another. Cards stand on a grid with
// free gaps between rows and columns, and lines run in the gaps alone.
import { techFields, type Content, type Id, type TechEntry, type TechField } from '../eras/types'
import { needs } from './outlook'

export const CARD = { w: 156, h: 42 }
export const GAP = { x: 48, y: 16, lane: 22, top: 34 }
export type Place = { id: Id; x: number; y: number; col: number; row: number; field: TechField | 'other' }
export type Lane = { field: TechField | 'other'; y: number; h: number }
export type Band = { era: Id; x: number; w: number }
export type Layout = { places: Map<Id, Place>; lanes: Lane[]; bands: Band[]; width: number; height: number }

export function layout(content: Content, shown: (t: TechEntry) => boolean = () => true): Layout {
  const list = [...content.techs.values()].filter(shown), here = new Set(list.map((t) => t.id)), eras = [...content.eras.keys()]
  const col = new Map<Id, number>(), start = new Map<Id, number>()
  let end = 0
  const column = (t: TechEntry, from: number, path: Set<Id>): number => {
    const old = col.get(t.id)
    if (old !== undefined) return old
    let c = from
    for (const n of needs(t.requires)) if (here.has(n.id) && !path.has(n.id)) c = Math.max(c, 1 + column(content.techs.get(n.id)!, start.get(content.techs.get(n.id)!.era ?? '') ?? from, new Set(path).add(t.id)))
    col.set(t.id, c)
    end = Math.max(end, c + 1)
    return c
  }
  // Periods stand side by side from left to right.
  for (const e of [...eras, '']) {
    const own = list.filter((t) => (e ? t.era === e : !t.era || !eras.includes(t.era)))
    if (!own.length) continue
    start.set(e, end)
    for (const t of own) column(t, start.get(e)!, new Set())
  }
  const places = new Map<Id, Place>(), lanes: Lane[] = [], step = CARD.w + GAP.x, line = CARD.h + GAP.y
  let y = GAP.top, row = 0
  for (const field of [...techFields, 'other'] as const) {
    const own = list.filter((t) => (t.field ?? 'other') === field)
    if (!own.length) continue
    const taken = new Map<number, Set<number>>(), lane: [TechEntry, number][] = []
    let deep = 0
    for (const t of own.sort((a, b) => col.get(a.id)! - col.get(b.id)!)) {
      const c = col.get(t.id)!, used = taken.get(c) ?? new Set<number>()
      // Next to what it grows out of, if that is free.
      const near = needs(t.requires).map((n) => lane.find(([x]) => x.id === n.id)?.[1]).filter((x): x is number => x !== undefined)
      const wish = near.length ? Math.round(near.reduce((a, b) => a + b, 0) / near.length) : 0
      let k = 0
      for (let d = 0; ; d++) { if (!used.has(wish + d)) { k = wish + d; break } if (wish - d >= 0 && !used.has(wish - d)) { k = wish - d; break } }
      used.add(k)
      taken.set(c, used)
      lane.push([t, k])
      deep = Math.max(deep, k + 1)
    }
    for (const [t, k] of lane) places.set(t.id, { id: t.id, x: GAP.x + col.get(t.id)! * step, y: y + GAP.y + k * line, col: col.get(t.id)!, row: row + k, field })
    const h = GAP.y + deep * line
    lanes.push({ field, y, h })
    y += h + GAP.lane
    row += deep
  }
  const firsts = [...start].sort((a, b) => a[1] - b[1])
  const bands = firsts.filter(([e]) => e).map(([e, c]) => { const next = firsts.find(([, n]) => n > c)?.[1] ?? end; return { era: e, x: GAP.x / 2 + c * step, w: (next - c) * step } })
  return { places, lanes, bands, width: GAP.x + end * step, height: y }
}
export type Point = [number, number]
/** A line from one card to another with right angles, through the gaps only. */
export function wire(a: Place, b: Place): Point[] {
  const ya = a.y + CARD.h / 2, yb = b.y + CARD.h / 2, out = a.x + CARD.w
  // Different rows use different tracks, so that parallel lines stay apart.
  const from = out + 6 + ((a.row * 7) % 18), to = b.x - 6 - ((b.row * 5) % 14)
  if (b.col === a.col + 1) return ya === yb ? [[out, ya], [b.x, yb]] : [[out, ya], [from, ya], [from, yb], [b.x, yb]]
  const between = b.y - GAP.y / 2 + ((a.col * 3) % 9) - 4
  return [[out, ya], [from, ya], [from, between], [to, between], [to, yb], [b.x, yb]]
}
