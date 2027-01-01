// 작업 파일(.hemiworld). 격자를 원래 해상도 그대로 담아 이어서 만들 수 있다
import { openGrid, packGrid } from './codec'
import { blankWorld } from './grid'
import { FORMAT, LAND, MAX_PROVINCES, fail, type Origin, type Province, type World } from './types'

type Row = Record<string, unknown>
export const GRIDS = ['label', 'land', 'elevation', 'real', 'ground', 'climate', 'rain'] as const
const PLAIN = ['name', 'seed', 'view', 'origin', 'provinces', 'states', 'regions', 'countries', 'cities', 'rivers', 'basins', 'palette', 'attrs', 'vector', 'base', 'source'] as const
export async function packWorld(W: World): Promise<Row> {
  const grids: Row = {}
  for (const g of GRIDS) grids[g] = await packGrid(W[g])
  return { format: FORMAT, meta: { name: W.name }, w: W.w, h: W.h, grids, ...Object.fromEntries(PLAIN.map((k) => [k, W[k]])) }
}
/** 작업 파일의 머리만 본다. 열기 전에 미리 알려 주려고 나눴다 */
export function checkWorldFile(v: unknown): Row & { w: number; h: number } {
  const r = (v && typeof v === 'object' ? v : {}) as Row
  if (typeof r.format !== 'string' || !/^hemicycle-world@\d+$/.test(r.format)) return fail('notWorld')
  if (Number(r.format.split('@')[1]) > 1) return fail('newerWorld')
  if (typeof r.w !== 'number' || typeof r.h !== 'number' || !Number.isInteger(r.w) || !Number.isInteger(r.h)) return fail('badWorld')
  return r as Row & { w: number; h: number }
}
export async function openWorld(v: unknown): Promise<World> {
  const r = checkWorldFile(v), g = (r.grids && typeof r.grids === 'object' ? r.grids : {}) as Row
  const view = r.view as World['view'] | undefined, W = blankWorld(r.w, r.h, { name: String(r.name ?? ''), seed: Number(r.seed) || 1, ...(view && ['equirect', 'mercator', 'equal-earth', 'plane'].includes(view.projection) && [view.west, view.east, view.south, view.north].every(Number.isFinite) ? { view } : {}) })
  for (const k of GRIDS) await openGrid(g[k], W[k])
  for (const k of ['provinces', 'states', 'regions', 'countries', 'cities', 'rivers', 'basins'] as const) { const l = r[k]; if (!Array.isArray(l) || !l.every((x) => x && typeof x === 'object')) fail('badWorld'); (W as unknown as Row)[k] = structuredClone(l) }
  const keys = new Set(W.provinces.map((p: Province) => p.key)), n = W.provinces.length
  if (n > MAX_PROVINCES || keys.size !== n || W.provinces.some((p) => typeof p.key !== 'string' || !/^#[\da-f]{6}$/.test(p.rgb) || !Object.hasOwn(LAND, p.kind))) fail('badWorld')
  for (const l of W.label) if (l < 0 || l > n) fail('badWorld')
  const o = (r.origin ?? {}) as Record<string, Origin>; for (const k of Object.keys(W.origin) as (keyof World['origin'])[]) if (['none', 'generated', 'imported', 'edited'].includes(o[k])) W.origin[k] = o[k]
  for (const k of ['palette', 'source'] as const) if (r[k] && typeof r[k] === 'object') (W as unknown as Row)[k] = structuredClone(r[k])
  const a = r.attrs as World['attrs'] | undefined; if (a && Array.isArray(a.columns) && a.rows && typeof a.rows === 'object') W.attrs = structuredClone(a)
  const x = r.vector as World['vector'] | undefined; if (x && Array.isArray(x.frame) && x.shapes && typeof x.shapes === 'object') W.vector = structuredClone(x)
  if (r.base && typeof r.base === 'object') W.base = structuredClone(r.base as Row)
  return W
}
