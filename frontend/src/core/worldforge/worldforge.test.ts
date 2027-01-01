import { describe, expect, it } from 'vitest'
import { createAtlas } from '../geography/atlas'
import { fromBytes, inflateAll } from './bytes'
import { toText } from './codec'
import { fromHemimap, startWith, toHemimap } from './export'
import { inspect, take, type Input } from './files'
import { bmp, geotiff, png, shapefile, zip } from './fixtures'
import { generate, generateAll, generators, registerGenerator } from './generators'
import { adjacency, blankWorld, measure, provinceIndex } from './grid'
import { applyHeights, paintHeight } from './intake'
import { nameMaker } from './names'
import { openWorld, packWorld } from './project'
import { conic, cutRing, fromEpsg, LONLAT, screen, transverseMercator } from './projection'
import { absorbTiny, audit, exportTable, fromColors, joinTable, merge, paint, paintLand, repair, separate, toGrid } from './provinces'
import { readHeights } from './tiff'
import { toPath, traceLabels } from './trace'
import { LAND, UNKNOWN, type Report, type World } from './types'
import { validate } from './validate'
import { rings } from '../geography/shapes'

const quiet: Report = () => {}
const file = (name: string, b: Uint8Array): Input => fromBytes(name, b)
const text = (name: string, t: string) => file(name, new TextEncoder().encode(t))
const code = async (p: () => unknown) => { try { await p() } catch (e) { return (e as { code?: string }).code ?? String(e) } return 'none' }
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v))
const square = (x: number, y: number, s: number): [number, number][] => [[x, y], [x, y + s], [x + s, y + s], [x + s, y], [x, y]]
const geojson = (fs: unknown[]) => JSON.stringify({ type: 'FeatureCollection', features: fs })
const feature = (props: object, type: string, coordinates: unknown) => ({ type: 'Feature', properties: props, geometry: { type, coordinates } })
/** 색 네 개와 바다. 파랑 섬은 두 덩어리로 떨어져 있다 */
const COLORS = { sea: [20, 40, 90], a: [200, 30, 30], b: [30, 200, 30], c: [200, 200, 30] }
const at = (x: number, y: number) => (y > 5 && y < 30 && x > 5 && x < 30 ? COLORS.a : y > 5 && y < 30 && x >= 30 && x < 55 ? COLORS.b : (y > 40 && y < 50 && x > 5 && x < 15) || (y > 40 && y < 50 && x > 60 && x < 70) ? COLORS.c : COLORS.sea)
const four = () => png(80, 60, 2, 8, at)
const full = (seed = 11, w = 256, h = 128) => generateAll(blankWorld(w, h, { name: 'T', seed }), { provinces: { count: 120, sea: 20 }, admin: { countries: 6 } }, quiet)
let cached: World | null = null
const made = () => (cached ??= full())

describe('좌표계', () => {
  it('USGS 계산 예와 맞는다 (Snyder, 1987)', () => {
    const ell = { a: 6378206.4, f: 1 / 294.9786982 }
    const near = (p: number[], x: number, y: number) => { expect(p[0]).toBeCloseTo(x, -0.3); expect(p[1]).toBeCloseTo(y, -0.3) }
    near(transverseMercator('t', { ell, lon0: -75, k: 0.9996 }).forward(-73.5, 40.5), 127106.5, 4484124.4)
    near(conic('a', true, { ell, lat1: 29.5, lat2: 45.5, lat0: 23, lon0: -96 }).forward(-75, 35), 1885472.7, 1535925.0)
    near(conic('l', false, { ell, lat1: 33, lat2: 45, lat0: 23, lon0: -96 }).forward(-75, 35), 1894410.9, 1564649.5)
  })
  it('갔다가 돌아오면 제자리다', () => {
    for (const epsg of [3857, 32652, 5179, 6933, 8857]) {
      const c = fromEpsg(epsg); if (!c) continue
      const [x, y] = c.forward(127, 37), [l, p] = c.inverse(x, y); expect(l).toBeCloseTo(127, 5); expect(p).toBeCloseTo(37, 5)
    }
    for (const projection of ['equirect', 'mercator', 'equal-earth'] as const) { const s = screen({ projection, west: -180, east: 180, south: -85, north: 85, wrap: true }), g = s.from(...s.to(100, 50))!; expect(g[0]).toBeCloseTo(100, 4); expect(g[1]).toBeCloseTo(50, 4) }
  })
  it('180도 경계를 넘는 고리를 양쪽으로 나눈다', () => {
    const parts = cutRing([[170, 0], [170, 10], [-170, 10], [-170, 0], [170, 0]], -180)
    expect(parts).toHaveLength(2)
    for (const r of parts) { const xs = r.map((p) => p[0]); expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(10, 5) }
  })
})

describe('벡터', () => {
  it('구멍, 섬, 다중 다각형을 지킨다', async () => {
    const f = geojson([feature({ name: '고리', pop: 5000 }, 'Polygon', [square(0, 0, 40), square(10, 10, 10)]), feature({ name: '안쪽' }, 'Polygon', [square(10, 10, 10)]), feature({ name: '섬들' }, 'MultiPolygon', [[square(50, 0, 10)], [square(70, 20, 10)]])])
    const { world: W } = await take(null, [text('a.geojson', f)], { seed: 1 }), m = measure(W), total = m.slice(1).reduce((n, c) => n + c.count, 0)
    expect(W.provinces.map((p) => p.name)).toEqual(['고리', '안쪽', '섬들']); expect(W.provinces[0].population).toBe(5000)
    expect(m[1].count / total).toBeCloseTo(1500 / 1800, 1); expect(m[2].count).toBeGreaterThan(0)
    expect(rings(W.vector!.shapes[W.provinces[2].key])).toHaveLength(2)
    expect([...adjacency(W)[2].keys()]).toEqual([1])
  })
  it('전 세계 자료에서 날짜 변경선을 넘는 땅이 지도를 가로지르지 않는다', async () => {
    const f = geojson([feature({ name: 'A' }, 'Polygon', [[[170, 60], [170, 70], [-170, 70], [-170, 60], [170, 60]]]), feature({ name: 'B' }, 'Polygon', [[[-175, -40], [-175, 20], [0, 20], [125, 20], [125, -40], [0, -40], [-175, -40]]])])
    const { world: W, cut } = await take(null, [text('a.json', f)], { vector: { whole: true } })
    expect(cut).toBe(1); expect(W.view.wrap).toBe(true)
    expect(measure(W)[1].count / (W.w * W.h)).toBeCloseTo((20 * 10) / (360 * 180), 2)
  })
  it('SHP, DBF, PRJ를 함께 읽고 zip도 연다', async () => {
    const utm = fromEpsg(32652)!, { shp, dbf } = shapefile([[126, 37, '가주'], [127, 37, '나주']].map(([x, y, name]) => ({ rings: [square(x as number, y as number, 1).map(([a, b]) => utm.forward(a, b))], props: { NAME: name as string, POP: 1234 } })))
    const prj = 'PROJCS["WGS 84 / UTM zone 52N",GEOGCS["WGS 84",DATUM["WGS_1984",SPHEROID["WGS 84",6378137,298.257223563]],PRIMEM["Greenwich",0],UNIT["degree",0.0174532925199433]],PROJECTION["Transverse_Mercator"],PARAMETER["latitude_of_origin",0],PARAMETER["central_meridian",129],PARAMETER["scale_factor",0.9996],PARAMETER["false_easting",500000],PARAMETER["false_northing",0],UNIT["metre",1]]'
    const side = { 'x.shp': shp, 'x.dbf': dbf, 'x.prj': new TextEncoder().encode(prj) }
    for (const files of [Object.entries(side).map(([n, b]) => file(n, b)), [file('x.zip', zip(side))]]) {
      const { world: W } = await take(null, files)
      expect(W.provinces.map((p) => [p.name, p.population])).toEqual([['가주', 1234], ['나주', 1234]])
      expect(W.view.west).toBeGreaterThan(125.8); expect(W.view.east).toBeLessThan(128.2)
    }
    expect(await code(() => take(null, [file('x.dbf', dbf)]))).toBe('needShp')
  })
  it('TopoJSON의 공유 경계를 잇는다', async () => {
    const t = { type: 'Topology', arcs: [[[10, 0], [10, 10]], [[10, 10], [0, 10], [0, 0], [10, 0]], [[10, 0], [20, 0], [20, 10], [10, 10]]], objects: { x: { type: 'GeometryCollection', geometries: [{ type: 'Polygon', arcs: [[0, 1]], properties: { name: 'L' } }, { type: 'Polygon', arcs: [[2, -1]], properties: { name: 'R' } }] } } }
    const { world: W } = await take(null, [text('t.topojson', JSON.stringify(t))]), m = measure(W)
    expect(W.provinces.map((p) => p.name)).toEqual(['L', 'R']); expect(Math.abs(m[1].count - m[2].count)).toBeLessThan(m[1].count * 0.02)
  })
  it('깨진 자료는 이유를 말하고 멈춘다', async () => {
    for (const [name, body] of [['a.json', '{"type":"FeatureCollection","features":[{}]}'], ['b.shp', 'abc'], ['c.png', 'not png'], ['d.tif', 'II*\0'], ['e.xyz', '?'], ['f.zip', 'PK']] as const) expect(await code(() => take(null, [text(name, body)])), name).toMatch(/^[a-zA-Z]+$/)
  })
})

describe('높이 자료', () => {
  it('16비트 PNG의 값을 줄이지 않고 읽는다', async () => {
    const H = await readHeights(fromBytes('h.png', png(40, 20, 0, 16, (x, y) => [x * 1000 + y])))
    expect(H.bits).toBe(16); expect(H.data[5 * 40 + 7]).toBe(7005); expect(H.max).toBe(39019)
  })
  it('GeoTIFF를 좌표에 맞춰 얹고 빈 값은 비워 둔다', async () => {
    const B = blankWorld(360, 180, { seed: 1 })
    for (const o of [{}, { deflate: true, predictor: true }, { float: true }]) {
      const t = geotiff(40, 20, (x, y) => (x < 2 ? -9999 : 100 * y + x), { west: 100, north: 50, dx: 1, dy: 1, epsg: 4326, nodata: -9999, ...o }), H = await readHeights(fromBytes('a.tif', t)), { world: W, placed } = applyHeights(B, H)
      expect(placed).toBe('coordinates')
      // 경도 110.5 · 위도 45.5 → 자료의 10열 4행
      expect(W.elevation[44 * 360 + 290]).toBe(410); expect(W.real[44 * 360 + 290]).toBe(1)
      expect(W.elevation[44 * 360 + 280]).toBe(UNKNOWN); expect(W.elevation[0]).toBe(UNKNOWN)
    }
    expect(B.elevation.every((z) => z === UNKNOWN)).toBe(true)
  })
  it('실제 고도는 자동 생성이 덮지 않는다', async () => {
    const H = await readHeights(fromBytes('a.tif', geotiff(120, 60, (x, y) => 300 + x + y, { west: -60, north: 30, dx: 1, dy: 1, epsg: 4326 }))), W = applyHeights(generate('relief', blankWorld(360, 180, { seed: 3 }), {}, quiet), H).world
    const next = generate('people', generate('ground', generate('rivers', generate('climate', generate('relief', W, { mountains: 2 }, quiet), {}, quiet), {}, quiet), {}, quiet).provinces.length ? W : generate('provinces', W, { count: 40 }, quiet), {}, quiet), again = generate('relief', W, { seed: 99 }, quiet)
    for (let i = 0; i < W.real.length; i++) if (W.real[i]) { expect(again.elevation[i]).toBe(W.elevation[i]); expect(next.elevation[i]).toBe(W.elevation[i]) }
    expect(again.land).toEqual(W.land)
    const L = W.land.indexOf(LAND.land), P = paintHeight(again, new Int32Array([L]), { set: 1234 })
    expect(generate('relief', P, { seed: 5 }, quiet).elevation[L]).toBe(1234)
    // 지도 파일로 나갔다 들어와도 불러온 칸과 만든 칸을 구분한다
    const back = fromHemimap(toHemimap(next), 1).world, share = (w: World) => w.real.reduce((n, v) => n + v, 0) / w.real.length
    expect(share(next)).toBeGreaterThan(0.05); expect(share(next)).toBeLessThan(0.5); expect(Math.abs(share(back) - share(next))).toBeLessThan(0.02)
    const anew = generate('relief', back, { seed: 99 }, quiet); let moved = 0; for (let i = 0; i < back.real.length; i++) if (back.real[i] && back.elevation[i] !== anew.elevation[i]) moved++
    expect(moved).toBe(0)
  })
})

describe('RGB 프로빈스', () => {
  it('색마다 하나, 떨어진 섬은 같은 프로빈스로 읽는다', async () => {
    for (const f of [file('m.png', four()), file('m.bmp', bmp(80, 60, at))]) {
      const s = await inspect([f]); expect(s.audit!.colors).toBe(4); expect(s.audit!.blended).toBe(0); expect(s.audit!.scattered.map((x) => [x.color, x.parts])).toEqual([['#c8c81e', 2]])
      const { world: W } = await take(null, [f], { as: 'provinces', colors: { sea: ['#14285a'] } })
      expect(W.provinces.map((p) => p.rgb).sort()).toEqual(['#14285a', '#1ec81e', '#c81e1e', '#c8c81e']); expect(W.provinces.find((p) => p.rgb === '#14285a')!.kind).toBe('sea')
      const i = provinceIndex(W), near = adjacency(W)[i.get('rgb_c81e1e')!]; expect([...near.keys()].sort()).toEqual([i.get('rgb_14285a'), i.get('rgb_1ec81e')].sort())
      const s2 = separate(W, ['rgb_c8c81e']); expect(s2.created).toHaveLength(1); expect(s2.world.provinces).toHaveLength(5); expect(W.provinces).toHaveLength(4)
      expect(new Set(s2.world.provinces.map((p) => p.rgb)).size).toBe(5)
    }
  })
  it('투명한 칸은 프로빈스가 아니고, 번진 경계는 찾아서 고친다', () => {
    const w = 60, h = 40, rgb = new Int32Array(w * h)
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) rgb[y * w + x] = y < 4 ? -1 : x < 30 ? 0xc81e1e : x === 30 && y % 4 === 0 ? 0x731e73 + y : x === 30 ? 0x6e1e78 + y : 0x141ed2
    for (let y = 4; y < h; y++) { const t = 0.3 + (y % 7) * 0.05, m = (a: number, b: number) => Math.round(a + (b - a) * t); rgb[y * w + 30] = (m(0xc8, 0x14) << 16) | (0x1e << 8) | m(0x1e, 0xd2) }
    const p = { w, h, rgb, lossy: false, faint: 0 }, a = audit(p)
    expect(a.transparent).toBe(240); expect(a.blended).toBe(7); expect(a.blendedPixels).toBe(36)
    const r = repair(p); expect(r.changed).toBe(36); expect(audit(r.picture).colors).toBe(2); expect(r.picture.rgb[0]).toBe(-1)
    const W = fromColors(blankWorld(w, h), r.picture); expect(W.provinces).toHaveLength(2); expect(W.label[0]).toBe(0)
  })
  it('혼자 떨어진 아주 작은 색은 지우지 않고 알린다', () => {
    const w = 40, h = 40, rgb = new Int32Array(w * h).fill(0x14285a); rgb[820] = 0xff00aa; rgb[821] = 0xff00aa
    const p = { w, h, rgb, lossy: false, faint: 0 }, a = audit(p)
    expect(a.tiny).toEqual([{ color: '#ff00aa', pixels: 2 }]); expect(repair(p).changed).toBe(0)
    const W = fromColors(blankWorld(w, h), p); expect(absorbTiny(W, 8).merged).toBe(1)
  })
  it('경계를 고치면 새 지도가 나오고 원래 지도는 그대로다', async () => {
    const { world: W } = await take(null, [file('m.png', four())], { as: 'provinces' }), i = 10 * 80 + 40, was = W.label[i], P = paint(W, new Int32Array([i]), 'rgb_c81e1e')
    expect(P.provinces[P.label[i] - 1].key).toBe('rgb_c81e1e'); expect(W.label[i]).toBe(was); expect(P.origin.label).toBe('edited')
    const M = merge({ ...W, provinces: W.provinces.map((p) => ({ ...p, population: 10 })) }, ['rgb_c81e1e', 'rgb_1ec81e'], 'rgb_c81e1e'); expect(M.provinces).toHaveLength(3); expect(M.provinces.find((p) => p.key === 'rgb_c81e1e')!.population).toBe(20)
    const sea = paintLand(W, new Int32Array([i]), LAND.sea); expect(sea.land[i]).toBe(LAND.sea)
  })
  it('색상표를 내보냈다가 다시 들여오면 이름과 값이 이어진다', async () => {
    const { world: W } = await take(null, [file('m.png', four())], { as: 'provinces' }), named = { ...W, provinces: W.provinces.map((p, i) => ({ ...p, name: '곳, "' + i + '"', population: i * 1000, terrain: 'hills' })) }, csv = exportTable(named)
    const { world: R, joined } = await take(W, [text('t.csv', csv)])
    expect(joined!.matched).toBe(4); expect(R.provinces.map((p) => [p.name, p.population, p.terrain])).toEqual(named.provinces.map((p) => [p.name, p.population, p.terrain]))
    const dup = joinTable(W, 'hex;name\n#c81e1e;갑\n#c81e1e;을\n#000001;병'); expect(dup.duplicates).toEqual(['#c81e1e']); expect(dup.unknown).toBe(1)
    expect(await code(() => joinTable(W, 'foo\nbar'))).toBe('tableColumns')
  })
  it('다듬은 경계에도 틈과 겹침이 없다', () => {
    const W = made(), t = traceLabels(W.label, W.w, W.h, 0.75)
    let area = 0
    for (const r of t.values()) for (const q of r) for (let i = 0; i < q.length; i++) { const a = q[i], b = q[(i + 1) % q.length]; area += a[0] * b[1] - b[0] * a[1] }
    expect(Math.abs(area / 2)).toBeCloseTo(W.label.filter((l) => l > 0).length, 5)
    expect(toPath(t.get(1)!, 100)).toMatch(/^M/)
  })
})

describe('자동 생성', () => {
  it('같은 씨앗이면 완전히 같고 다른 씨앗이면 다르다', () => {
    const a = made(), b = full(), c = full(12)
    expect(b.label).toEqual(a.label); expect(b.elevation).toEqual(a.elevation); expect(JSON.stringify([b.provinces, b.countries, b.rivers, b.cities])).toBe(JSON.stringify([a.provinces, a.countries, a.rivers, a.cities]))
    expect(c.land).not.toEqual(a.land)
  })
  it('열한 단계의 결과가 모두 채워진다', () => {
    const W = made(), land = W.provinces.filter((p) => p.kind === 'land')
    expect(land.length).toBeGreaterThan(90)
    for (const p of land) { expect(p.terrain, p.key).toBeTruthy(); expect(p.climate).toBeTruthy(); expect(p.country).toBeTruthy(); expect(p.state).toBeTruthy(); expect(p.population).toBeGreaterThanOrEqual(0); expect(p.elevation).toBeDefined() }
    expect(W.rivers.length).toBeGreaterThan(3); expect(W.basins.length).toBeGreaterThan(1); expect(W.countries.filter((c) => c.self)).toHaveLength(1)
    for (const c of W.countries) expect(W.provinces.find((p) => p.key === c.capital)?.country).toBe(c.id)
    expect(validate(W).filter((i) => i.level === 'error')).toEqual([])
    // 프로빈스는 육지와 바다를 넘지 않는다
    measure(W).slice(1).forEach((c, i) => { if (W.provinces[i].kind === 'land') expect(c.sea).toBe(0) })
  })
  it('강은 위에서 아래로 흐른다', () => {
    const W = made(), z = (x: number, y: number) => W.elevation[(y | 0) * W.w + (x | 0)]
    for (const r of W.rivers.slice(0, 10)) expect(z(r.points[0], r.points[1])).toBeGreaterThan(z(r.points.at(-2)!, r.points.at(-1)!))
  })
  it('적어 둔 값과 불러온 값은 그대로 둔다', () => {
    const W = made(), p = W.provinces.findIndex((x) => x.kind === 'land'), { population: _, terrain: _t, climate: _c, country: _o, state: _s, name: _n, ...rest } = W.provinces[p].made!, fixed = { ...W.provinces[p], population: 777, terrain: 'ice', climate: 'polar', country: 'own', state: 'sx', name: '내 땅', made: rest }
    const E: World = { ...W, countries: [...W.countries, { id: 'own', name: '내 나라', color: '#123456' }], states: [...W.states, { id: 'sx', name: '내 주' }], provinces: W.provinces.map((x, i) => (i === p ? fixed : x)) }
    const out = ['climate', 'ground', 'admin', 'people'].reduce((w, id) => generate(id, w, { seed: 50 }, quiet), E).provinces[p]
    expect([out.population, out.terrain, out.climate, out.country, out.state, out.name]).toEqual([777, 'ice', 'polar', 'own', 'sx', '내 땅'])
  })
  it('불러온 프로빈스의 경계는 그대로고 빈 땅만 나눈다', async () => {
    const { world: W } = await take(null, [file('m.png', four())], { as: 'provinces', colors: { sea: ['#14285a'] } }), E = { ...W, label: W.label.map((l, i) => (i % 80 > 30 && i % 80 < 55 ? 0 : l)), land: W.land } as World, P = generate('provinces', E, { count: 4, sea: 0 }, quiet)
    for (let i = 0; i < E.label.length; i++) if (E.label[i]) expect(P.provinces[P.label[i] - 1].key).toBe(E.provinces[E.label[i] - 1].key)
    expect(P.provinces.length).toBeGreaterThan(E.provinces.length)
  })
  it('고른 프로빈스만 다시 나누고 인구의 합을 지킨다', () => {
    const W = made(), m = measure(W), big = W.provinces.reduce((a, p, i) => (p.kind === 'land' && m[i + 1].count > m[a + 1].count || W.provinces[a].kind !== 'land' ? i : a), 0), key = W.provinces[big].key, S = generate('provinces', W, { within: [key], count: 4 }, quiet), sum = (w: World) => w.provinces.reduce((n, p) => n + (p.population ?? 0), 0)
    expect(S.provinces.length).toBeGreaterThan(W.provinces.length); expect(sum(S)).toBe(sum(W)); expect(S.provinces.some((p) => p.key === key)).toBe(true)
  })
  it('확장팩이 생성기를 더할 수 있다', () => {
    registerGenerator({ id: 'test.flat', stage: 'relief', requires: 'fantasy-pack', run: (W) => ({ ...W, land: W.land.slice().fill(1), origin: { ...W.origin, land: 'generated' } }) })
    expect(generators('relief').map((g) => [g.id, g.requires])).toEqual([['relief', undefined], ['test.flat', 'fantasy-pack']]); expect(generate('test.flat', blankWorld(8, 8), {}, quiet).land[3]).toBe(1)
    expect(() => registerGenerator({ id: 'relief', stage: 'relief', run: (W) => W })).toThrow()
  })
  it('이름은 겹치지 않고 글자가 온전하다', () => { const n = nameMaker(1, 'x'), all = Array.from({ length: 3000 }, () => n('province')); expect(new Set(all.map((x) => x.name)).size).toBe(3000); expect(all.every((x) => /^[가-힣]+$/.test(x.name) && /^[A-Z][a-z]+$/.test(x.names.en))).toBe(true) })
})

describe('내보내기', () => {
  it('내보낸 지도를 F-1 엔진이 그대로 읽는다', () => {
    const W = made(), m = clone(toHemimap(W)) as never as { district: { svgMap: { viewBox: string; shapes: never[] } }; worldMap: { owners: Record<string, string>; geography: unknown } }, a = createAtlas({ shapes: m.district.svgMap.shapes, viewBox: m.district.svgMap.viewBox.split(' ').map(Number), owners: m.worldMap.owners, saved: m.worldMap.geography })
    const p = W.provinces.find((x) => x.kind === 'land' && x.resources && x.state)!, r = a.record(p.key)
    expect(r.population).toBe(p.population); expect(r.rgb).toBe(p.rgb); expect(r.climate).toBe(p.climate); expect(a.lineage(a.doc.admin[p.key]).map((u) => u.level)).toEqual(['region', 'state'])
    expect(a.doc.layers['forge-basin'].kind).toBe('basin'); expect(a.doc.scale).toBeGreaterThan(0); expect(a.doc.links.some((l) => l.id.startsWith('seam'))).toBe(true)
    expect(a.borders(p.key).size).toBeGreaterThan(0)
  })
  it('다시 불러오면 값과 배정이 같고, 또 내보내도 변하지 않는다', () => {
    const W = made(), m = clone(toHemimap(W)), { world: R, lost } = fromHemimap(m, 1)
    expect(lost).toEqual([])
    const pick = (w: World) => Object.fromEntries(w.provinces.map((p) => [p.key, [p.name, p.names, p.rgb, p.kind, p.terrain, p.climate, p.elevation, p.depth, p.population, p.urban, p.output, p.infra, p.port, p.resources, p.country, p.state, p.basin, p.rivers, p.made]]))
    expect(pick(R)).toEqual(pick(W))
    expect(R.countries).toEqual(W.countries); expect(R.states).toEqual(W.states); expect(R.rivers.length).toBe(W.rivers.length); expect(R.cities.length).toBe(W.cities.length); expect(R.view).toEqual(W.view)
    const again = clone(toHemimap(R)) as { district: unknown; worldMap: Record<string, unknown> }, first = m as typeof again
    expect(again.district).toEqual(first.district); expect(again.worldMap.provinceGeography).toEqual(first.worldMap.provinceGeography); expect(again.worldMap.geography).toEqual(first.worldMap.geography)
  })
  it('예전 지도의 모르는 칸을 버리지 않는다', () => {
    const shape = (key: string, x: number) => ({ key, tag: 'path', attrs: { d: `M${x} 0L${x + 50} 0L${x + 50} 50L${x} 50Z` }, mine: 7 })
    const old = { format: 'hemicycle-districts', version: 1, meta: { name: '옛', by: 'me' }, district: { mapMode: 'svg', names: { house: { '가, 나': '가나' } }, seatCounts: { '가, 나': { house: 3 } }, svgMap: { viewBox: '0 0 100 50', shapes: [shape('가, 나', 0), shape('b', 50)] } }, worldMap: { version: 1, countries: [{ id: 'x', name: 'X', flag: 'F', self: true, motto: 'm' }], owners: { b: 'x' }, colors: { x: '#112233' }, provinceGeography: { b: { region: '동부', state: '', terrain: 'hills', elevation: 400, terrainColor: '' } }, future: { a: 1 } }, economicRegions: { version: 1, zones: [], regions: {} } }
    const { world: W } = fromHemimap(clone(old), 1); expect(W.provinces[1]).toMatchObject({ country: 'x', terrain: 'hills', elevation: 400 })
    const out = clone(toHemimap(W)) as never as typeof old
    expect(out.district.seatCounts).toEqual(old.district.seatCounts); expect(out.meta).toEqual(old.meta); expect(out.worldMap.future).toEqual({ a: 1 }); expect(out.worldMap.countries[0]).toMatchObject({ motto: 'm', flag: 'F' }); expect(out.district.svgMap.shapes[0]).toMatchObject({ mine: 7, attrs: old.district.svgMap.shapes[0].attrs }); expect(out.worldMap.provinceGeography.b).toMatchObject({ region: '동부', state: '', terrain: 'hills', elevation: 400 })
  })
  it('작업 파일은 격자까지 그대로 돌아온다', async () => {
    const W = made(), R = await openWorld(clone(await packWorld(W)))
    for (const k of ['label', 'land', 'elevation', 'real', 'ground', 'climate', 'rain', 'provinces', 'origin', 'view', 'rivers'] as const) expect(R[k], k).toEqual(W[k])
    const bad = clone(await packWorld(W)) as Record<string, never>
    expect(await code(() => openWorld({ ...bad, grids: {} }))).toBe('badWorld'); expect(await code(() => openWorld({ ...bad, format: 'hemicycle-world@9' }))).toBe('newerWorld'); expect(await code(() => openWorld({ ...bad, provinces: [] }))).toBe('badWorld'); expect(await code(() => openWorld(null))).toBe('notWorld')
    expect((bad.grids as { label: string }).label.length).toBeLessThan(W.label.length); void inflateAll; void toText
  })
  it('시나리오의 시작 상태가 된다', () => {
    const W = made(), m = clone(toHemimap(W)) as never as { worldMap: { countries: { id: string; name: string; self: boolean }[]; owners: object; geography: object } }, state = { meta: {}, config: { nationName: '옛 나라', keep: 1 }, parliament: { a: 1 } }
    const s = startWith(state, { preset: {}, countries: m.worldMap.countries, owners: m.worldMap.owners, colors: {}, extra: { geography: m.worldMap.geography }, economic: null }, '순위') as never as { config: { nationName: string; keep: number }; history: { ranking: { rows: { self: boolean; score: number }[] } }; worldMap: object; parliament: object }
    expect(s.config.nationName).toBe(W.countries.find((c) => c.self)!.name); expect(s.config.keep).toBe(1); expect(s.parliament).toEqual({ a: 1 }); expect(s.history.ranking.rows[0].score).toBe(100); expect(s.history.ranking.rows.filter((r) => r.self)).toHaveLength(1); expect(state.config.nationName).toBe('옛 나라')
  })
  it('검증이 빠진 것을 짚는다', () => {
    const codes = (w: World) => validate(w).map((i) => i.code), W = made()
    expect(codes(blankWorld(8, 8))).toEqual(['noSea', 'noProvinces'])
    expect(codes({ ...W, countries: W.countries.map(({ self: _, ...c }) => c) })).toContain('noSelf'); expect(codes({ ...W, countries: [] })).toEqual(expect.arrayContaining(['noCountry', 'ghostCountry']))
    expect(codes({ ...W, label: W.label.map((l) => (l === 1 ? 0 : l)) as Int32Array })).toContain('hidden')
  })
})
void toGrid; void LONLAT
