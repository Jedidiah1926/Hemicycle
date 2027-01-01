// 고른 파일이 무엇인지 알아보고, 쓰임새에 맞게 세계로 바꾼다
import { all, decode, extension, fromBlob, stem, unzip, type Source } from './bytes'
import { fromHemimap } from './export'
import { blankWorld, toHex } from './grid'
import { readPicture, type Picture } from './images'
import { applyHeights, connect, fromShapes, fromVector, guessColumns, type HeightOptions, type VectorOptions } from './intake'
import { audit, classify, fromColors, joinTable, repair, type Audit, type ColorOptions, type Joined, type SeaRule } from './provinces'
import { checkWorldFile, openWorld } from './project'
import { readHeights, withPrj, type Heights } from './tiff'
import { LAND, fail, type Report, type View, type World } from './types'
import { readCsv, readJson, readShp, type VectorFile } from './vector'
import type { Shape } from '../geography/types'

/** SVG는 화면 쪽에서 도형으로 바꿔 보낸다. 게임의 JSON 파일(.hemimap · .hemiworld)은 풀어서 보낸다 */
export type Input = Blob & { name?: string } | Source | { name: string; drawing: { shapes: Shape[]; frame: [number, number, number, number]; names?: Record<string, string> } } | { name: string; json: unknown }
export type Found = 'vector' | 'picture' | 'heights' | 'table' | 'drawing' | 'map' | 'world'
export interface Opened { kind: Found; name: string; vector?: VectorFile; source?: Source; prj?: string; text?: string; json?: unknown; drawing?: { shapes: Shape[]; frame: [number, number, number, number]; names?: Record<string, string> } }
const PICTURES = ['png', 'bmp', 'webp', 'jpg', 'jpeg'], TIFF = ['tif', 'tiff']
export async function open(files: Input[], report: Report = () => {}): Promise<Opened> {
  if (!files.length) fail('noFile')
  const first = files[0]
  if ('drawing' in first) return { kind: 'drawing', name: stem(first.name), drawing: first.drawing }
  if ('json' in first) {
    const f = String((first.json as { format?: unknown } | null)?.format ?? '')
    return f.startsWith('hemicycle-world@') ? { kind: 'world', name: stem(first.name), json: first.json } : f === 'hemicycle-districts' ? { kind: 'map', name: stem(first.name), json: first.json } : { kind: 'vector', name: stem(first.name), vector: readJson(JSON.stringify(first.json)) }
  }
  let list = files.map((f) => ('arrayBuffer' in f ? fromBlob(f) : f as Source))
  const zips = list.filter((s) => extension(s.name) === 'zip')
  if (zips.length) list = [...list.filter((s) => !zips.includes(s)), ...(await Promise.all(zips.map((z) => unzip(z)))).flat()]
  const find = (...e: string[]) => list.filter((s) => e.includes(extension(s.name))), text = async (s: Source) => decode(await all(s))
  const shp = find('shp')
  if (shp.length > 1) return fail('manyShp', { n: shp.length })
  if (shp.length) {
    // 이름이 같은 짝을 먼저 찾고, 파일 선택 창이 이름을 바꿨으면 하나뿐인 것을 쓴다
    const mate = (e: string) => find(e).find((s) => stem(s.name).toLowerCase() === stem(shp[0].name).toLowerCase()) ?? (find(e).length === 1 ? find(e)[0] : undefined), [dbf, prj, cpg] = ['dbf', 'prj', 'cpg'].map(mate)
    return { kind: 'vector', name: stem(shp[0].name), vector: readShp(await all(shp[0]), { ...(dbf ? { dbf: await all(dbf) } : {}), ...(prj ? { prj: await text(prj) } : {}), ...(cpg ? { cpg: await text(cpg) } : {}) }) }
  }
  const s = find(...PICTURES, ...TIFF, 'geojson', 'topojson', 'json', 'csv', 'tsv', 'txt')[0]
  if (!s) return fail(find('dbf', 'prj', 'cpg', 'shx').length ? 'needShp' : 'unknownFile', { name: list[0]?.name ?? '' })
  const e = extension(s.name), prj = find('prj')[0], name = stem(s.name)
  if (TIFF.includes(e)) return { kind: 'heights', name, source: s, ...(prj ? { prj: await text(prj) } : {}) }
  if (PICTURES.includes(e)) return { kind: 'picture', name, source: s }
  report(0.2)
  const t = await text(s)
  if (e === 'csv' || e === 'tsv' || e === 'txt') return { kind: 'table', name, text: t }
  return { kind: 'vector', name, vector: readJson(t) }
}
/** 미리보기용으로 줄인 그림. 원본 해상도는 작업에만 쓴다 */
export interface Thumb { w: number; h: number; rgba: Uint8ClampedArray<ArrayBuffer> }
const thumbOf = (w: number, h: number, at: (i: number) => number, side = 1024): Thumb => {
  const k = Math.max(1, Math.max(w, h) / side), W = Math.max(1, Math.round(w / k)), H = Math.max(1, Math.round(h / k)), rgba = new Uint8ClampedArray(W * H * 4)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const c = at(Math.min(h - 1, ((y + 0.5) * k) | 0) * w + Math.min(w - 1, ((x + 0.5) * k) | 0)), o = (y * W + x) * 4; if (c >= 0) { rgba[o] = c >> 16; rgba[o + 1] = (c >> 8) & 255; rgba[o + 2] = c & 255; rgba[o + 3] = 255 } }
  return { w: W, h: H, rgba }
}
export interface Seen {
  kind: Found; name: string; w?: number; h?: number
  /** 그림: 프로빈스 색 지도로 볼 만한가 */
  suits?: 'provinces' | 'land' | 'heights'
  colors?: [string, number][]; sea?: string; lines?: string[]; audit?: Audit; thumb?: Thumb
  heights?: { min: number; max: number; bits: number; lossy: boolean; placed: boolean; epsg: number }
  features?: number; skipped?: number; repaired?: number; crs?: string; sure?: boolean; columns?: string[]; countries?: number
  rows?: number
}
export async function inspect(files: Input[], report: Report = () => {}): Promise<Seen> {
  const o = await open(files, (d) => report(d * 0.3, 'read')), base = { kind: o.kind, name: o.name }, read: Report = (d) => report(0.1 + d * 0.7, 'read')
  if (o.vector) { const v = o.vector; return { ...base, features: v.features.length, skipped: v.skipped, repaired: v.repaired, crs: v.crs.kind, sure: v.sure, columns: [...new Set(v.features.slice(0, 2000).flatMap((f) => Object.keys(f.props)))].slice(0, 60) } }
  if (o.kind === 'heights') { const H = withPrj(await readHeights(o.source!, read), o.prj ?? ''); return { ...base, ...heightFacts(H) } }
  if (o.kind === 'picture') {
    const p = await readPicture(o.source!, read), grey = isGrey(p), a = audit(p), count = new Map<number, number>()
    for (const c of p.rgb) if (c >= 0) count.set(c, (count.get(c) ?? 0) + 1)
    const colors = [...count].sort((x, y) => y[1] - x[1] || x[0] - y[0]), solid = a.colors - a.blended, line = lineColors(p, colors.slice(0, 6).map((c) => c[0])), blue = colors.slice(0, 12).filter(([c, n]) => (c & 255) > (c >> 16) * 1.15 && (c & 255) >= ((c >> 8) & 255) && n > p.rgb.length * 0.04)[0]
    report(0.95, 'check')
    // 색 수가 화소 수에 견줘 적고 손실 압축이 아니면 프로빈스 색 지도로 본다
    const heights = grey ? heightFacts(await readHeights(o.source!)).heights : null
    const suits = !p.lossy && !grey && solid >= 8 && solid <= 10_000 && solid < p.rgb.length / 30 ? 'provinces' : grey && (solid > 24 || heights!.bits === 16) ? 'heights' : 'land'
    return { ...base, w: p.w, h: p.h, suits, audit: a, colors: colors.slice(0, 24).map(([c, n]) => [toHex(c), n]), lines: line.map(toHex), ...(blue ? { sea: toHex(blue[0]) } : colors[0] ? { sea: toHex(colors[0][0]) } : {}), thumb: thumbOf(p.w, p.h, (i) => p.rgb[i]), ...(heights ? { heights } : {}) }
  }
  if (o.kind === 'table') { const t = readCsv(o.text!); return { ...base, columns: t.columns, rows: t.rows.length } }
  if (o.kind === 'drawing') return { ...base, features: o.drawing!.shapes.length }
  if (o.kind === 'world') checkWorldFile(o.json)
  const j = o.json as { district?: { svgMap?: { shapes?: unknown[] } }; worldMap?: { countries?: unknown[] }; provinces?: unknown[]; countries?: unknown[]; meta?: { name?: string } }
  return { ...base, name: j.meta?.name || o.name, features: (o.kind === 'world' ? j.provinces : j.district?.svgMap?.shapes)?.length ?? 0, countries: (o.kind === 'world' ? j.countries : j.worldMap?.countries)?.length ?? 0 }
}
function heightFacts(H: Heights) {
  const span = H.max - H.min || 1
  return { w: H.from[0], h: H.from[1], heights: { min: H.min, max: H.max, bits: H.bits, lossy: H.lossy, placed: !!H.geo, epsg: H.geo?.epsg ?? 0 }, thumb: thumbOf(H.w, H.h, (i) => (Number.isNaN(H.data[i]) ? -1 : Math.round(((H.data[i] - H.min) / span) * 255) * 0x10101)) }
}
const isGrey = (p: Picture) => { let n = 0, g = 0; for (let i = 0; i < p.rgb.length; i += 7) { const c = p.rgb[i]; if (c < 0) continue; n++; if (Math.max(Math.abs((c >> 16) - (c & 255)), Math.abs(((c >> 8) & 255) - (c & 255))) < 4) g++ } return n > 0 && g > n * 0.995 }
/** 경계선으로 보이는 색: 검정 · 흰색 · 회색이면서 두껍게 뭉친 곳이 거의 없다 */
function lineColors(p: Picture, top: number[]) {
  return top.filter((c) => {
    if (Math.max(Math.abs((c >> 16) - (c & 255)), Math.abs(((c >> 8) & 255) - (c & 255))) > 12) return false
    let n = 0, thick = 0
    for (let y = 2; y < p.h - 2; y++) for (let x = 2; x < p.w - 2; x++) { const i = y * p.w + x; if (p.rgb[i] !== c) continue; n++; if (p.rgb[i - 2] === c && p.rgb[i + 2] === c && p.rgb[i - 2 * p.w] === c && p.rgb[i + 2 * p.w] === c) thick++ }
    return n > 20 && thick < n * 0.08
  })
}

export interface IntakeOptions {
  as?: 'provinces' | 'land' | 'heights'
  name?: string; seed?: number; view?: View
  colors?: ColorOptions; /** 섞인 색을 고친다 */ repair?: boolean
  sea?: SeaRule; heights?: HeightOptions; vector?: VectorOptions; size?: number
}
export interface Taken { world: World; lost?: string[]; cut?: number; changed?: number; joined?: Omit<Joined, 'world'>; covered?: number; placed?: 'coordinates' | 'stretched' }
const PICTURE_VIEW = (w: number, h: number): View => (Math.abs(w / h - 2) < 0.02 ? { projection: 'equirect', west: -180, east: 180, south: -90, north: 90, wrap: true } : { projection: 'plane', west: 0, east: w, south: 0, north: h, wrap: false, lat: [60, 20], km: 4000 })
/** 파일을 세계로. W가 있으면 높이와 표는 그 위에 얹는다. 실패하면 던지고 W는 바뀌지 않는다 */
export async function take(W: World | null, files: Input[], o: IntakeOptions = {}, report: Report = () => {}): Promise<Taken> {
  const f = await open(files, (d) => report(d * 0.2, 'read')), name = o.name || f.name, seed = o.seed ?? W?.seed ?? 1, read: Report = (d) => report(0.05 + d * 0.55, 'read'), work: Report = (d) => report(0.6 + d * 0.4, 'place')
  if (f.kind === 'world') return { world: await openWorld(f.json) }
  if (f.kind === 'map') return fromHemimap(f.json, seed, o.size)
  if (f.kind === 'vector') return fromVector(f.vector!, name, seed, o.vector, work)
  if (f.kind === 'drawing') return fromShapes(f.drawing!.shapes, f.drawing!.frame, name, seed, { size: o.size, names: f.drawing!.names })
  if (f.kind === 'table') { if (!W?.provinces.length) return fail('needProvinces'); const { world, ...joined } = joinTable(W, f.text!); return { world: connect(world, guessColumns(world.attrs.columns)), joined } }
  if (f.kind === 'heights' || o.as === 'heights') {
    const H = withPrj(await readHeights(f.source!, read), f.prj ?? '')
    if (W) return applyHeights(W, H, o.heights, work)
    // 지도가 아직 없으면 자료의 모양대로 새 세계를 만든다
    const k = Math.min(1, 2048 / Math.max(H.from[0], H.from[1])), w = Math.max(16, Math.round(H.from[0] * k)), h = Math.max(16, Math.round(H.from[1] * k)), B = blankWorld(w, h, { name, seed, view: o.view ?? viewOf(H) ?? PICTURE_VIEW(w, h) })
    return applyHeights(B, H, o.heights, work)
  }
  let p = await readPicture(f.source!, read), changed = 0
  if (o.repair) { const r = repair(p); p = r.picture; changed = r.changed }
  const B = blankWorld(p.w, p.h, { name, seed, view: o.view ?? PICTURE_VIEW(p.w, p.h) })
  B.source = { kind: 'fiction', ref: '' }
  if (o.as === 'provinces') return { world: fromColors(B, p, o.colors), changed }
  return { world: classify(B, p, o.sea ?? {}), changed }
}
function viewOf(H: Heights): View | undefined {
  if (!H.geo?.crs) return
  let west = Infinity, east = -Infinity, south = Infinity, north = -Infinity
  const [w, h] = H.from
  for (let k = 0; k <= 16; k++) for (const [x, y] of [[(w * k) / 16, 0], [(w * k) / 16, h], [0, (h * k) / 16], [w, (h * k) / 16]]) { const g = H.geo.crs.inverse(...H.geo.toMap(x, y)); if (!Number.isFinite(g[0]) || !Number.isFinite(g[1])) return; west = Math.min(west, g[0]); east = Math.max(east, g[0]); south = Math.min(south, g[1]); north = Math.max(north, g[1]) }
  if (!(east - west > 0.001 && north - south > 0.001) || east - west > 360.5) return
  return { projection: 'equirect', west, east, south: Math.max(-90, south), north: Math.min(90, north), wrap: east - west > 359.5 }
}
/** 불러온 그림의 색으로 프로빈스를 다시 읽는다. 육지와 바다는 이미 나눈 것을 따른다 */
export async function colorsInto(W: World, files: Input[], o: { colors?: ColorOptions; repair?: boolean }, report: Report = () => {}): Promise<Taken> {
  const f = await open(files)
  if (f.kind !== 'picture') return fail('needPicture')
  let p = await readPicture(f.source!, (d) => report(d * 0.7, 'read')), changed = 0
  if (o.repair) { const r = repair(p); p = r.picture; changed = r.changed }
  const next = fromColors(W, p, o.colors)
  if (W.origin.land !== 'none') {
    // 프로빈스의 종류는 더 넓은 쪽을 따른다
    const n = new Float64Array((next.provinces.length + 1) * 4)
    for (let i = 0; i < W.land.length; i++) n[next.label[i] * 4 + W.land[i]]++
    next.provinces = next.provinces.map((q, i) => { const c = n.subarray((i + 1) * 4, (i + 2) * 4), k = c[LAND.sea] > c[LAND.land] && c[LAND.sea] >= c[LAND.lake] ? 'sea' : c[LAND.lake] > c[LAND.land] ? 'lake' : 'land'; return { ...q, kind: k } })
    for (let i = 0; i < next.label.length; i++) next.land[i] = next.label[i] ? LAND[next.provinces[next.label[i] - 1].kind] : W.land[i]
  }
  return { world: next, changed }
}
