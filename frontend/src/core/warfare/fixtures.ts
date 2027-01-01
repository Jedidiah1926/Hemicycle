import { createWorld } from '../international/world'
import { state } from '../international/fixtures'
import type { Profile } from '../international/types'
import { buildGraph, content, createTheatre, type Env, type Provider, type Shape } from './index'

/** Square provinces from rows of letters. A dot is water. */
export function grid(rows: string[], province: Record<string, unknown> = {}) {
  const shapes: Shape[] = [], owners: Record<string, string> = {}
  rows.forEach((row, r) => [...row].forEach((id, c) => {
    if (id === '.') return
    const key = `p${c}_${r}`
    shapes.push({ key, tag: 'rect', attrs: { x: String(c * 40), y: String(r * 40), width: '40', height: '40' }, ...(province[key] ? { province: province[key] } : {}) })
    owners[key] = id
  }))
  const box = [0, 0, Math.max(...rows.map((r) => r.length)) * 40, rows.length * 40]
  return { shapes, owners, box, graph: buildGraph(shapes, box) }
}
export function scene(rows: string[], profiles: Record<string, Partial<Profile>> = {}, o: { auto?: string[] | 'all'; seed?: number; province?: Record<string, unknown>; provider?: Provider; home?: string } = {}) {
  const m = grid(rows, o.province), ids = [...new Set(Object.values(m.owners))].sort()
  const near = (id: string) => [...new Set(m.graph.list.flatMap((p) => (m.owners[p.key] === id ? p.land.map((j) => m.owners[m.graph.list[j].key]) : [])))].filter((k) => k !== id)
  const w = createWorld({ seed: o.seed ?? 5, home: o.home ?? ids[0], countries: ids.map((id) => state(id, { x: 0.3 + ids.indexOf(id) * 0.05, ...profiles[id] }, { neighbors: near(id) })) })
  const e: Env = {
    w, g: m.graph, owners: m.owners, c: content(o.provider), auto: (id) => (o.auto === 'all' ? true : (o.auto ?? ids.slice(1)).includes(id)),
    home: { budget: 2.5, loyalty: 60, graft: 0.1, censor: 10, freedom: 70, officers: [] },
  }
  return { w, e, t: createTheatre(o.seed ?? 5, o.home ?? ids[0]), ...m }
}
