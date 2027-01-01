// 세계 ↔ .hemimap. 공간 값은 F-1 엔진(createAtlas)의 명령으로만 적는다
import { createAtlas } from '../geography/atlas'
import type { Command, GeoDoc, ProvinceRecord, Shape } from '../geography/types'
import { around, kmPerCell, measure } from './grid'
import { expand, fromText, squeeze, toText } from './codec'
import { countryColor, fromShapes, withHeights } from './intake'
import { toPath, traceLabels } from './trace'
import { CLIMATE_IDS, GROUNDS, LAND, UNKNOWN, fail, type City, type Kind, type Made, type Province, type River, type Unit, type View, type World } from './types'

type Row = Record<string, unknown>
const row = (v: unknown): Row => (v && typeof v === 'object' && !Array.isArray(v) ? v as Row : {})
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const str = (v: unknown) => (typeof v === 'string' ? v : '')
const SIDE = 2000, RELIEF = 768
export interface ExportOptions { /** 경계를 다듬는 정도(칸). 0이면 화소 그대로 */ smooth?: number; /** 음영과 등고선에 쓰는 고도 격자를 함께 넣는다 */ relief?: boolean }

/** 줄인 고도 격자. 푸는 쪽은 HemiWorldMapData.relief (shared/world-map-data.ts) */
export function packRelief(W: World, box: number[]) {
  const k = Math.max(1, Math.ceil(Math.max(W.w, W.h) / RELIEF)), width = Math.ceil(W.w / k), height = Math.ceil(W.h / k), step = 10, data = new Int16Array(width * height), mask = new Int16Array(width * height)
  let real = 0, known = 0
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    let s = 0, n = 0, r = 0
    for (let b = y * k; b < Math.min(W.h, y * k + k); b++) for (let a = x * k; a < Math.min(W.w, x * k + k); a++) { const i = b * W.w + a; if (W.elevation[i] === UNKNOWN) continue; s += W.elevation[i]; n++; r += W.real[i] }
    if (n) { known++; if (r * 2 >= n) { real++; mask[y * width + x] = 1 } }
    // 바다와 땅이 바뀌지 않게, 0에 가까운 값은 부호를 지킨다
    const z = n ? s / n : 0, q = Math.round(z / step)
    data[y * width + x] = n ? (q || (z < 0 ? -1 : z > 0 ? 1 : 0)) : UNKNOWN
  }
  // 마지막 칸이 모자라면 상자를 그만큼 늘려 적는다
  return known ? { version: 1, width, height, box: [box[0], box[1], (box[2] * width * k) / W.w, (box[3] * height * k) / W.h], source: real * 2 >= known ? 'real' : 'generated', step, data: toText(squeeze(data)), ...(real && real < known ? { mask: toText(squeeze(mask)) } : {}) } : null
}
export function toHemimap(W: World, o: ExportOptions = {}): Row {
  if (!W.provinces.length) fail('needProvinces')
  const base = structuredClone(W.base ?? {}), raster = !W.vector, k = SIDE / Math.max(W.w, W.h), frame = W.vector?.frame ?? [0, 0, W.w * k, W.h * k], unit = frame[2] / W.w, at = measure(W)
  const r4 = (v: number) => Math.round(v * 1e4) / 1e4, mx = (x: number) => r4(frame[0] + x * unit), my = (y: number) => r4(frame[1] + y * (frame[3] / W.h))
  const old = row(row(base.district).svgMap), before = new Map(list(old.shapes).map((s) => [str(row(s).key), row(s)])), rings = raster ? traceLabels(W.label, W.w, W.h, o.smooth ?? 0.75) : null, shapes: Shape[] = [], kept: Province[] = [], city = new Map<string, number>()
  for (const c of W.cities) city.set(c.province, Math.max(city.get(c.province) ?? 0, c.capital ? 3 : c.population >= 1_000_000 ? 2 : 1))
  W.provinces.forEach((p, i) => {
    const extra = before.get(p.key) ?? {}, own = raster ? rings!.get(i + 1) : null
    if (raster && !own) return
    const shape = raster ? { tag: 'path', attrs: { d: toPath(own!.map((r) => r.map(([x, y]) => [x * unit, y * unit] as [number, number])), 100), 'fill-rule': 'evenodd' } } : W.vector!.shapes[p.key]
    if (!shape) return
    const held = { ...row(extra.province) }
    if (city.has(p.key)) held.city = city.get(p.key); else delete held.city
    const out: Shape = { ...extra, ...shape, key: p.key }
    if (Object.keys(held).length) out.province = held; else delete out.province
    shapes.push(out); kept.push(p)
  })
  if (!shapes.length) fail('noProvinces')
  const viewBox = frame.join(' '), worldMap = row(base.worldMap), geo = row(worldMap.provinceGeography), names = Object.fromEntries(kept.map((p) => [p.key, p.name])), owners = Object.fromEntries(kept.flatMap((p) => (p.country ? [[p.key, p.country]] : [])))
  // ----- F-1 문서 -----
  const ids = new Set(W.countries.map((c) => c.id)), atlas = createAtlas({ shapes, viewBox: [...frame], owners, saved: worldMap.geography, names: (key) => names[key] ?? key, country: (id) => ids.has(id), elsewhere: ['terrain', 'terrainColor', 'elevation'] })
  const run = (cmds: Command[], why: string) => { for (let i = 0; i < cmds.length; i += 4000) { const r = atlas.edit(cmds.slice(i, i + 4000), { source: 'world-forge', record: false }); if (!r.ok) fail('atlas', { why, code: r.code, at: r.at }) } }
  const hereKeys = new Set(kept.map((p) => p.key)), cmds: Command[] = [], of = (key: string, level: string) => atlas.lineage(atlas.doc.admin[key]).find((u) => u.level === level)?.id ?? ''
  if (!atlas.doc.levels.some((l) => l.id === 'region') || !atlas.doc.levels.some((l) => l.id === 'state')) cmds.push({ do: 'levels', levels: [...[{ id: 'region' }, { id: 'state' }].filter((l) => !atlas.doc.levels.some((x) => x.id === l.id)), ...atlas.doc.levels] })
  const used = new Set(kept.map((p) => p.state)), states = W.states.filter((s) => used.has(s.id) || !s.made), put = (u: Unit, level: string, parent?: string) => {
    const body = { name: u.name || u.id, ...(u.names ? { names: u.names } : {}), ...(u.color ? { color: u.color } : {}) }
    cmds.push(atlas.doc.units[u.id] ? { do: 'unit.update', id: u.id, patch: { ...body, parent: parent ?? '' } } : { do: 'unit.add', unit: { id: u.id, level, ...body, ...(parent ? { parent } : {}) } })
  }
  for (const u of W.regions) put(u, 'region')
  for (const u of states) if (!u.bare) put(u, 'state', u.region)
  run(cmds.splice(0), 'units')
  const unitsNow = new Set([...W.regions, ...states.filter((s) => !s.bare)].map((u) => u.id)), byState = new Map<string, string[]>()
  for (const p of kept) {
    const s = W.states.find((x) => x.id === p.state), to = s ? (s.bare ? s.region ?? '' : s.id) : '', now = s && !s.bare ? of(p.key, 'state') : s ? (of(p.key, 'state') ? '' : of(p.key, 'region')) : atlas.doc.admin[p.key] ?? ''
    if (to !== now) { const l = byState.get(to); if (l) l.push(p.key); else byState.set(to, [p.key]) }
  }
  for (const [unit, keys] of byState) cmds.push({ do: 'assign', keys, unit })
  for (const u of Object.values(atlas.doc.units)) if ((u.level === 'state' || u.level === 'region') && !unitsNow.has(u.id)) cmds.push({ do: 'unit.remove', id: u.id })
  run(cmds.splice(0), 'admin')
  // 속성. 식별색은 먼저 모두 지우고 다시 적어야 서로 바꾼 색이 걸리지 않는다
  const withRgb = kept.filter((p) => atlas.record(p.key).rgb).map((p) => p.key)
  if (withRgb.length) run([{ do: 'record', keys: withRgb, patch: { rgb: null } }], 'colors')
  kept.forEach((p) => {
    const i = W.provinces.indexOf(p) + 1, c = at[i], made = Object.keys(p.made ?? {}).length, rec: { [K in keyof ProvinceRecord]?: ProvinceRecord[K] | null } = {
      rgb: p.rgb, kind: p.kind, terrain: p.terrain ?? null, terrainColor: (p.terrain && W.palette[p.terrain]) || null, climate: p.climate ?? null, elevation: p.kind === 'land' ? p.elevation ?? null : null, depth: p.kind === 'land' ? null : p.depth ?? null,
      coast: p.coast ?? null, rivers: p.rivers?.length ? p.rivers : null, population: p.population ?? null, urban: p.urban ?? null, output: p.output ?? null, infra: p.infra ?? null, resources: p.resources && Object.keys(p.resources).length ? p.resources : null,
      source: { kind: made && W.source.kind === 'official' ? 'estimate' : W.source.kind, ...(W.source.ref ? { ref: W.source.ref } : {}), ...(W.source.year !== undefined ? { year: W.source.year } : {}) },
    }
    if (p.names) rec.names = p.names
    // 도형이 그대로면 이미 적힌 면적도 그대로 둔다
    if (c.area > 0 && (raster || atlas.record(p.key).surface === undefined) && (W.view.projection !== 'plane' || W.view.km)) rec.surface = Math.round(c.area * 100) / 100
    const was = atlas.record(p.key).transport
    if (p.port) rec.transport = { ...was, port: p.port }
    cmds.push({ do: 'record', keys: [p.key], patch: rec })
  })
  for (const c of W.countries) cmds.push({ do: 'country.capital', country: c.id, key: c.capital && hereKeys.has(c.capital) ? c.capital : null })
  cmds.push({ do: 'scale', km: Math.round((kmPerCell(W) / unit) * 1e5) / 1e5 })
  // 유역과 기후는 구획이기도 하다. 예전에 만든 것은 지우고 새로 적는다
  for (const id of ['forge-basin', 'forge-climate']) if (atlas.doc.layers[id]) cmds.push({ do: 'layer.remove', id })
  const layer = (id: string, kind: 'basin' | 'climate', name: string, en: string, zones: { id: string; name: string; names?: Record<string, string> }[], zone: (p: Province) => string | undefined) => {
    const of2 = Object.fromEntries(kept.flatMap((p) => { const z = zone(p); return z && zones.some((x) => x.id === z) ? [[p.key, z]] : [] }))
    if (Object.keys(of2).length) cmds.push({ do: 'layer.add', layer: { id, kind, name, names: { ko: name, en }, basis: 'area', zones: Object.fromEntries(zones.map((z) => [z.id, z])), of: of2 } })
  }
  layer('forge-basin', 'basin', '하천 유역', 'River basins', W.basins, (p) => p.basin)
  // 좌우가 이어진 지도: 화면의 양 끝은 떨어져 보이지만 실제로는 맞닿아 있다
  const seams = atlas.doc.links.filter((l) => l.id.startsWith('seam')), again = raster || !seams.length
  if (again) for (const l of seams) cmds.push({ do: 'link.remove', id: l.id })
  if (W.view.wrap && again) {
    const pairs = new Map<string, [Province, Province]>(), near = new Int32Array(4)
    for (let y = 0; y < W.h; y++) { const i = y * W.w; around(i, W.w, W.h, true, near); const a = W.provinces[W.label[i] - 1], b = W.provinces[W.label[near[0]] - 1]; if (a && b && a !== b && hereKeys.has(a.key) && hereKeys.has(b.key)) pairs.set([a.key, b.key].sort().join('\n'), [a, b]) }
    let n = 0
    for (const [a, b] of pairs.values()) cmds.push({ do: 'link.add', link: { id: 'seam' + ++n, kind: a.kind === 'land' && b.kind === 'land' ? 'road' : 'sea', a: a.key, b: b.key, length: 1 } })
  }
  run(cmds, 'records')
  // ----- 파일 -----
  const regionOf = (p: Province) => { const s = W.states.find((x) => x.id === p.state); return [W.regions.find((x) => x.id === s?.region)?.name ?? '', s && !s.bare ? s.name : ''] }
  const provinceGeography = Object.fromEntries(kept.map((p) => { const [region, state] = regionOf(p), r = atlas.record(p.key); return [p.key, { ...row(geo[p.key]), region, state, terrain: r.terrain ?? '', elevation: r.elevation ?? null, terrainColor: r.terrainColor ?? '' }] }))
  const relief = o.relief === false ? null : packRelief(W, [...frame]), made = Object.fromEntries(kept.flatMap((p) => { const m = Object.keys(p.made ?? {}); return m.length ? [[p.key, m]] : [] }))
  const district = row(base.district), nameTable = { ...row(row(district.names).house) }, oldCountries = new Map(list(worldMap.countries).map((c) => [str(row(c).id), row(c)]))
  for (const key of Object.keys(nameTable)) if (before.has(key) && !hereKeys.has(key)) delete nameTable[key]
  const next: Row = {
    ...base, format: 'hemicycle-districts', version: 1, meta: { ...row(base.meta), name: W.name },
    district: { ...district, mapMode: 'svg', names: { ...row(district.names), house: { ...nameTable, ...names } }, svgMap: { ...old, viewBox, shapes } },
    worldMap: {
      ...worldMap, version: 1, countries: W.countries.map((c) => ({ ...oldCountries.get(c.id), id: c.id, name: c.name, flag: c.flag || '🏳', self: !!c.self, ...(c.names ? { names: c.names } : {}) })), owners, colors: Object.fromEntries(W.countries.map((c) => [c.id, c.color])),
      provinceGeography, geography: atlas.save(),
      rivers: W.rivers.map((r) => ({ id: r.id, name: r.name, ...(r.names ? { names: r.names } : {}), flow: r.flow, ...(r.basin ? { basin: r.basin } : {}), ...(r.made ? { made: 1 } : {}), points: r.points.map((v, i) => Math.round((i & 1 ? my(v) : mx(v)) * 100) / 100) })),
      cities: W.cities.filter((c) => hereKeys.has(c.province)).map((c) => ({ ...c, x: mx(c.x), y: my(c.y) })),
      forge: { version: 1, seed: W.seed, w: W.w, h: W.h, view: W.view, source: W.source, palette: W.palette, made, generated: { countries: W.countries.filter((c) => c.made).map((c) => c.id), units: [...W.states, ...W.regions].filter((u) => u.made).map((u) => u.id) } },
    },
  }
  const wm = next.worldMap as Row
  if (relief) wm.relief = relief; else delete wm.relief
  for (const k2 of ['rivers', 'cities']) if (!(wm[k2] as unknown[]).length) delete wm[k2]
  return next
}

/** .hemimap → 세계. 도형, 모르는 칸, F-1 문서를 그대로 안고 간다 */
export function fromHemimap(file: unknown, seed: number, size = 2048): { world: World; lost: string[] } {
  const f = row(file), district = row(f.district), svg = row(district.svgMap), wm = row(f.worldMap), forge = row(wm.forge), box = str(svg.viewBox).trim().split(/[\s,]+/).map(Number)
  if (f.format !== 'hemicycle-districts') fail('notMap')
  if (!list(svg.shapes).length) fail('noShapes')
  if (box.length !== 4 || !box.every(Number.isFinite)) fail('flat')
  const shapes = list(svg.shapes).map((s) => { const x = row(s); return { key: str(x.key), tag: str(x.tag).replace(/^[\w-]+:/, '') || 'path', attrs: Object.fromEntries(Object.entries(row(x.attrs)).map(([k, v]) => [k, String(v)])) } }), keys = new Set(shapes.map((s) => s.key))
  if (keys.size !== shapes.length || keys.has('')) fail('badMapKeys')
  const names = Object.fromEntries(Object.entries(row(row(district.names).house)).flatMap(([k, v]) => (str(v) ? [[k, str(v)]] : []))), v = row(forge.view), view: View | undefined = ['equirect', 'mercator', 'equal-earth', 'plane'].includes(str(v.projection)) && ['west', 'east', 'south', 'north'].every((k) => num(v[k])) ? v as unknown as View : undefined
  const owners = Object.fromEntries(Object.entries(row(wm.owners)).filter((e): e is [string, string] => keys.has(e[0]) && typeof e[1] === 'string' && !!e[1]))
  const atlas = createAtlas({ shapes, viewBox: box, owners, saved: wm.geography, elsewhere: ['terrain', 'terrainColor', 'elevation'] }), doc: GeoDoc = atlas.doc
  const out = fromShapes(shapes, box as [number, number, number, number], str(row(f.meta).name), num(forge.seed) ? forge.seed : seed, { size: num(forge.w) && num(forge.h) ? Math.max(256, Math.min(8192, Math.max(forge.w, forge.h))) : size, names, colors: Object.fromEntries(shapes.flatMap((s) => { const c = doc.records[s.key]?.rgb; return c ? [[s.key, c]] : [] })), view }), W = out.world
  W.base = structuredClone(f)
  const src = row(forge.source); if (['official', 'estimate', 'fiction', 'test'].includes(str(src.kind))) W.source = { kind: src.kind as never, ref: str(src.ref).slice(0, 300), ...(num(src.year) ? { year: src.year } : {}) }; else W.source = { kind: 'estimate', ref: '' }
  W.palette = Object.fromEntries(Object.entries(row(forge.palette)).filter((e): e is [string, string] => (GROUNDS as readonly string[]).includes(e[0]) && /^#[\da-f]{6}$/i.test(str(e[1]))))
  const geo = row(wm.provinceGeography), colors = row(wm.colors), made = row(forge.made), gen = row(forge.generated), madeUnits = new Set(list(gen.units)), madeCountries = new Set(list(gen.countries))
  for (const c of list(wm.countries).map(row)) if (str(c.id) && typeof c.name === 'string' && !W.countries.some((x) => x.id === c.id)) W.countries.push({ id: str(c.id), name: c.name, color: /^#[\da-f]{6}$/i.test(str(colors[str(c.id)])) ? str(colors[str(c.id)]).toLowerCase() : countryColor(W.countries.map((x) => x.color)), ...(c.self ? { self: true } : {}), ...(str(c.flag) && c.flag !== '🏳' ? { flag: str(c.flag) } : {}), ...(Object.keys(row(c.names)).length ? { names: row(c.names) as Record<string, string> } : {}), ...(doc.capitals[str(c.id)] ? { capital: doc.capitals[str(c.id)] } : {}), ...(madeCountries.has(c.id) ? { made: 1 } : {}) })
  for (const id of new Set(Object.values(owners))) if (!W.countries.some((c) => c.id === id)) W.countries.push({ id, name: id, color: /^#[\da-f]{6}$/i.test(str(colors[id])) ? str(colors[id]).toLowerCase() : countryColor(W.countries.map((x) => x.color)) })
  const unit = (u: { id: string; name: string; names?: Record<string, string>; color?: string }, extra: Partial<Unit> = {}): Unit => ({ id: u.id, name: u.name, ...(u.names ? { names: u.names } : {}), ...(u.color ? { color: u.color } : {}), ...(madeUnits.has(u.id) ? { made: 1 } : {}), ...extra })
  for (const u of Object.values(doc.units)) { const up = atlas.lineage(u.id).find((x) => x.level === 'region'); if (u.level === 'region') W.regions.push(unit(u)); else if (u.level === 'state') W.states.push(unit(u, up ? { region: up.id } : {})) }
  const fresh = (l: Unit[], stem: string) => { let n = l.length + 1; while (l.some((x) => x.id === stem + n)) n++; return stem + n }
  for (const p of W.provinces) {
    const r = doc.records[p.key] ?? {}, g = row(geo[p.key]), line = atlas.lineage(doc.admin[p.key])
    p.kind = r.kind ?? (g.terrain === 'ocean' ? 'sea' : g.terrain === 'water' ? 'lake' : 'land')
    if (owners[p.key]) p.country = owners[p.key]
    for (const k of ['names', 'climate', 'depth', 'population', 'urban', 'output', 'infra', 'resources', 'rivers', 'coast'] as const) if (r[k] !== undefined) (p as unknown as Row)[k] = structuredClone(r[k])
    if (r.transport?.port !== undefined) p.port = r.transport.port
    if (str(g.terrain) || r.terrain) p.terrain = str(g.terrain) || r.terrain
    if (num(g.elevation)) p.elevation = g.elevation
    const b = doc.layers['forge-basin']?.of[p.key]; if (typeof b === 'string') p.basin = b
    let region = line.find((u) => u.level === 'region')?.id, state = line.find((u) => u.level === 'state')?.id
    // 공간 문서가 없는 예전 지도는 이름만 적혀 있다
    if (!line.length && str(g.region)) { let u = W.regions.find((x) => x.name === g.region); if (!u) W.regions.push(u = { id: fresh(W.regions, 'r'), name: str(g.region) }); region = u.id }
    if (!line.length && str(g.state)) { let u = W.states.find((x) => x.name === g.state && x.region === region && !x.bare); if (!u) W.states.push(u = { id: fresh(W.states, 's'), name: str(g.state), ...(region ? { region } : {}) }); state = u.id }
    if (!state && region) { let u = W.states.find((x) => x.bare && x.region === region); if (!u) W.states.push(u = { id: fresh(W.states, 's'), name: W.regions.find((x) => x.id === region)?.name ?? '', region, bare: 1 }); state = u.id }
    if (state) p.state = state
    const m = list(made[p.key]).filter((x): x is Made => typeof x === 'string'); if (m.length) p.made = Object.fromEntries(m.map((x) => [x, 1]))
  }
  for (const z of Object.values(doc.layers['forge-basin']?.zones ?? {})) W.basins.push({ id: z.id, name: z.name, ...(z.names ? { names: z.names } : {}), size: W.provinces.filter((p) => p.basin === z.id).length })
  const cl = W.provinces.map((p) => CLIMATE_IDS.indexOf(p.climate as never)), gr = W.provinces.map((p) => GROUNDS.indexOf(p.terrain as never))
  for (let i = 0; i < W.label.length; i++) { const l = W.label[i]; if (l) { W.land[i] = LAND[W.provinces[l - 1].kind as Kind]; if (cl[l - 1] > 0) W.climate[i] = cl[l - 1]; if (gr[l - 1] > 0) W.ground[i] = gr[l - 1] } }
  const ux = W.w / box[2], uy = W.h / box[3], points = (v: unknown) => list(v).filter(num).map((n, i) => Math.round((i & 1 ? (n - box[1]) * uy : (n - box[0]) * ux) * 100) / 100), label = (v: Row) => (Object.keys(row(v.names)).length ? { names: row(v.names) as Record<string, string> } : {})
  W.rivers = list(wm.rivers).map(row).flatMap((r, i): River[] => { const p = points(r.points); return p.length >= 4 && p.length % 2 === 0 ? [{ id: str(r.id) || 'w' + (i + 1), name: str(r.name), ...label(r), points: p, flow: num(r.flow) ? Math.max(0, Math.min(1, r.flow)) : 0.3, basin: str(r.basin), ...(r.made ? { made: 1 as const } : {}) }] : [] })
  W.cities = list(wm.cities).map(row).flatMap((c, i): City[] => { const [x, y] = points([c.x, c.y]); return num(x) && num(y) && keys.has(str(c.province)) ? [{ id: str(c.id) || 'c' + (i + 1), name: str(c.name), ...label(c), x, y, province: str(c.province), population: num(c.population) ? c.population : 0, ...(c.capital ? { capital: true } : {}), ...(c.made ? { made: 1 as const } : {}) }] : [] })
  if (W.rivers.length) W.origin.rivers = W.rivers.every((r) => r.made) ? 'generated' : 'imported'
  const rel = openRelief(wm.relief)
  if (rel) {
    for (let y = 0; y < W.h; y++) for (let x = 0; x < W.w; x++) {
      const a = Math.floor(((box[0] + (x + 0.5) / ux - rel.box[0]) / rel.box[2]) * rel.width), b = Math.floor(((box[1] + (y + 0.5) / uy - rel.box[1]) / rel.box[3]) * rel.height), z = a >= 0 && b >= 0 && a < rel.width && b < rel.height ? rel.data[b * rel.width + a] : UNKNOWN, i = y * W.w + x
      if (z !== UNKNOWN) { W.elevation[i] = z; W.real[i] = rel.mask ? rel.mask[b * rel.width + a] && 1 : Number(rel.source === 'real') }
    }
    W.origin.elevation = rel.mask || rel.source === 'real' ? 'imported' : 'generated'
  }
  // 파일에 적힌 프로빈스의 고도가 먼저다. 줄인 격자에서 다시 잰 값으로 바꾸지 않는다
  const full = rel ? withHeights(W).provinces.map((q, i) => { const p = W.provinces[i]; return p.elevation !== undefined || p.depth !== undefined ? p : q }) : W.provinces
  return { world: { ...W, provinces: full }, lost: out.lost }
}
export function openRelief(v: unknown): { width: number; height: number; box: number[]; source: 'real' | 'generated'; data: Int16Array; /** 불러온 칸과 만든 칸이 섞였을 때, 불러온 칸이 1 */ mask?: Int16Array } | null {
  const r = row(v), w = r.width, h = r.height, step = r.step, box = list(r.box)
  if (r.version !== 1 || !num(w) || !num(h) || !num(step) || !(w > 0 && h > 0 && w * h <= 4e6) || box.length !== 4 || !box.every(num)) return null
  try { const data = expand(fromText(r.data), new Int16Array(w * h)); for (let i = 0; i < data.length; i++) if (data[i] !== UNKNOWN) data[i] *= step; return { width: w, height: h, box: box as number[], source: r.source === 'real' ? 'real' : 'generated', data, ...(typeof r.mask === 'string' ? { mask: expand(fromText(r.mask), new Int16Array(w * h)) } : {}) } } catch { return null }
}

/**
 * 시나리오의 시작 상태에 세계를 넣는다. read는 HemiWorldMapData.read의 결과다.
 * 의회와 정당은 원래 시작 상태의 것을 그대로 쓰고, 나라 목록과 지도, 나라 이름만 바꾼다.
 */
export function startWith(state: Row, read: Row, title: string): Row {
  const next = structuredClone(state), countries = list(read.countries).map(row), self = countries.find((c) => c.self)
  if (!self) return fail('needSelf')
  const records = row(row(row(read.extra).geography).records), owners = row(read.owners), output = new Map<string, number>()
  for (const [key, id] of Object.entries(owners)) { const r = row(records[key]), v = num(r.output) ? r.output : 0; output.set(str(id), (output.get(str(id)) ?? 0) + v) }
  const top = Math.max(0, ...output.values()), rows = countries.map((c) => ({ id: c.id, name: c.name, flag: c.flag || '🏳', bloc: '', ideo: '', score: top ? Math.round(((output.get(str(c.id)) ?? 0) / top) * 1000) / 10 : 0, prevRank: null as number | null, self: !!c.self })).sort((a, b) => b.score - a.score)
  const economic = read.economic
  next.worldMap = Object.fromEntries(Object.entries(read).filter(([k]) => k !== 'economic'))
  if (economic) next.economicRegions = economic; else delete next.economicRegions
  delete next.worldColors
  next.history = { ...row(next.history), ranking: { title, rows }, blocs: list(row(next.history).blocs) }
  next.config = { ...row(next.config), nationName: self.name }
  return next
}
