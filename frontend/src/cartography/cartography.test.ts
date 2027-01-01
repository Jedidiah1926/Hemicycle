import { describe, expect, it } from 'vitest'
import { createAtlas } from '../core/geography/atlas'
import { grid, input } from '../core/geography/fixtures'
import { groupSpots, placeLabels, type Label } from './labels'
import { buildMesh, createPicker, pickLevel, readRings, visible } from './mesh'
import { PATTERNS, patternId, tiles } from './patterns'
import { contours, fromProvinces, heightAt, niceInterval, shade, slopes, sun, tint, type Height } from './relief'
import { compose, FACETS, lineClass, LINES, linesAt, parseColor } from './style'
import { allowed, around, between, coverBox, enter, freshSetup, lineStyles, MODES, moveLayer, quantiles, readSetup, riverGroups, season, stepOf } from './themes'
import { TERRAINS } from '../core/geography/schema'

const make = (w: { shapes: Parameters<typeof readRings>[0]; viewBox: number[] }) => buildMesh(w.shapes, w.viewBox, readRings(w.shapes, [w.viewBox[0], w.viewBox[1]]))
const triangles = (m: ReturnType<typeof make>, level: number) => { const l = m.levels[level], sum = new Float64Array(m.count); for (let i = 0; i < l.index.length; i += 3) { const [a, b, c] = [0, 1, 2].map((k) => l.index[i + k]); sum[l.prov[a]] += Math.abs((l.pos[b * 2] - l.pos[a * 2]) * (l.pos[c * 2 + 1] - l.pos[a * 2 + 1]) - (l.pos[c * 2] - l.pos[a * 2]) * (l.pos[b * 2 + 1] - l.pos[a * 2 + 1])) / 2 } return sum }

describe('mesh', () => {
  const w = grid(30, 20, { detail: 6 }), m = make(w)
  it('covers every province with exactly its own area', () => {
    const t = triangles(m, 0)
    for (let i = 0; i < m.count; i++) expect(t[i]).toBeCloseTo(m.sites[i * 7 + 6], 2)
  })
  it('simplifies without opening gaps: the total area stays', () => {
    const big = make(grid(70, 70, { detail: 8 }))
    expect(big.levels.length).toBeGreaterThan(1)
    const sum = (k: number) => triangles(big, k).reduce((a, b) => a + b, 0), last = big.levels.length - 1
    expect(big.levels[last].index.length).toBeLessThan(big.levels[0].index.length * 0.8)
    expect(Math.abs(sum(last) / sum(0) - 1)).toBeLessThan(0.002)
    expect(pickLevel(big, 1e-6)).toBe(0); expect(pickLevel(big, 1e6)).toBe(last)
  })
  it('draws a shared border once and knows both sides', () => {
    const l = m.levels[0], seen = new Map<string, number>()
    for (let i = 0; i < l.seg.length / 5; i++) { const s = Array.from(l.seg.subarray(i * 5, i * 5 + 4)), k = [s.slice(0, 2).join(), s.slice(2).join()].sort().join('|'); seen.set(k, (seen.get(k) ?? 0) + 1) }
    expect([...seen.values()].every((n) => n === 1)).toBe(true)
    const a = createAtlas(input(w)), pairs = new Set<string>()
    for (let i = 0; i < m.near.length; i += 2) pairs.add([w.shapes[m.near[i]].key, w.shapes[m.near[i + 1]].key].sort().join())
    // 공간 엔진은 모서리에서 스치는 곳도 이웃으로 친다. 여기 것은 선을 함께 쓰는 곳뿐이라 언제나 그 안에 든다
    for (const p of pairs) { const [k, q] = p.split(','); expect(a.borders(k).has(q)).toBe(true) }
    expect(pairs.size).toBe(29 * 20 + 30 * 19)
  })
  it('finds the same province as the spatial engine', () => {
    const a = createAtlas(input(w)), p = createPicker(m), [x, y, W, H] = w.viewBox
    let hits = 0
    for (let i = 0; i < 600; i++) { const px = x + ((i * 0.6180339) % 1) * W, py = y + ((i * 0.3819661 * 1.37) % 1) * H, k = a.pick(px, py), q = p.at(px, py); if (k) hits++; expect(q < 0 ? null : w.shapes[q].key).toBe(k || null) }
    expect(hits).toBeGreaterThan(100)
    expect(p.at(x - 50, y - 50)).toBe(-1)
  })
  it('keeps only the cells inside the view', () => {
    const all = visible(m, 0, [-1e9, -1e9, 1e9, 1e9], 0).reduce((n, [a, b]) => n + b - a, 0), few = visible(m, 0, [0, 0, m.size[0] / 6, m.size[1] / 6], 0).reduce((n, [a, b]) => n + b - a, 0)
    expect(all).toBe(m.levels[0].index.length); expect(few).toBeGreaterThan(0); expect(few).toBeLessThan(all / 4)
    expect(visible(m, 0, [1e8, 1e8, 2e8, 2e8], 1)).toEqual([])
  })
  it('reads holes, islands, broken shapes and an empty map', () => {
    const s: Parameters<typeof readRings>[0] = [{ key: 'ring', tag: 'path', attrs: { d: 'M0 0H10V10H0ZM3 3H7V7H3Z' } }, { key: 'in', tag: 'rect', attrs: { x: '3', y: '3', width: '4', height: '4' } }, { key: 'bad', tag: 'path', attrs: { d: 'M nope' } }], h = make({ shapes: s, viewBox: [0, 0, 20, 10] }), p = createPicker(h)
    expect(triangles(h, 0)[0]).toBeCloseTo(84); expect([p.at(1, 1), p.at(5, 5), p.at(15, 5)]).toEqual([0, 1, -1])
    expect(make({ shapes: [], viewBox: [0, 0, 1, 1] }).count).toBe(0)
  })
})
describe('style', () => {
  it('draws the highest border that is switched on', () => {
    const f = new Uint16Array([1, 1, 1, 1, 1, 2, 2, 1, 2, 3, 3, 2]), s = LINES.map(() => ({ width: 1, color: [0, 0, 0, 0] as [number, number, number, number], dash: [0, 0] as [number, number] }))
    expect(f.length).toBe(3 * FACETS)
    expect([lineClass(f, 0, 0xffffffff, s), lineClass(f, 0, 2, s), lineClass(f, 0, 1, s), lineClass(f, 0, 0, s)]).toEqual([0, 1, 2, 5])
    s[1].width = s[2].width = 0
    expect(lineClass(f, 0, 1, s)).toBe(3)
  })
  it('gives every border its own width or dash and hides small ones when far', () => {
    const l = lineStyles({ dark: true, emphasis: '', show: { region: true, state: true, zone: true } })
    expect(new Set(LINES.map((k) => l[k].width + '/' + l[k].dash)).size).toBe(LINES.length)
    const s = { sheets: [], lines: l, light: { azimuth: 0, altitude: 45, exaggerate: 1 }, tilt: 0, shadows: false, detail: true }
    expect(linesAt(s, 2)[5].width).toBe(0); expect(linesAt(s, 2)[1].width).toBeGreaterThan(0); expect(linesAt(s, 50)[5]).toEqual(l.province)
    expect(lineStyles({ dark: false, emphasis: 'state', show: {} }).state.width).toBeGreaterThan(2)
  })
  it('reads colours and blends layers bottom to top', () => {
    expect([parseColor('#fff'), parseColor('#102030'), parseColor('hsl(120,100%,50%)'), parseColor('rgb(1, 2, 3)'), parseColor('nonsense')]).toEqual([[255, 255, 255], [16, 32, 48], [0, 255, 0], [1, 2, 3], [53, 64, 75]])
    const p = compose(2, [{ opacity: 1, color: () => '#000000' }, { opacity: 0.5, color: (i) => (i ? '#ffffff' : null), pattern: () => ({ id: 'dots' }) }], true, patternId)
    expect([p[0], p[3], p[7]]).toEqual([0, 255, 0]); expect(p[8]).toBe(127); expect(p[15]).toBe(PATTERNS.indexOf('dots'))
    expect(compose(1, [{ opacity: 1, color: () => null }], true, patternId)[3]).toBe(0)
  })
  it('has a different tile for every pattern and one for every terrain', () => {
    const l = tiles(), keys = l.map((t) => t.join())
    expect(new Set(keys).size).toBe(PATTERNS.length)
    for (const t of TERRAINS) expect(patternId(t), t).toBeGreaterThan(0)
  })
})
describe('relief', () => {
  const w = grid(12, 8), m = make(w)
  it('never invents a height', () => {
    expect(fromProvinces(m, new Float32Array(m.count).fill(NaN))).toBeNull()
    const v = new Float32Array(m.count).map((_, i) => (i % 12 < 6 ? 100 * i : NaN)), h = fromProvinces(m, v, 128)!
    const seen = heightAt(h, m.sites[4], m.sites[5]); expect(seen).toBe(seen)
    const gap = 9 * 7; expect(heightAt(h, m.sites[gap + 4], m.sites[gap + 5])).toBeNaN()
    const low = Math.min(...h.data.filter((z) => z === z)), high = Math.max(...h.data.filter((z) => z === z)), known = v.filter((z) => z === z)
    expect(low).toBeGreaterThanOrEqual(Math.min(...known) - 1e-3); expect(high).toBeLessThanOrEqual(Math.max(...known) + 1e-3)
  })
  const cone: Height = { width: 41, height: 41, box: [0, 0, 40, 40], source: 'real', data: Float32Array.from({ length: 41 * 41 }, (_, i) => 1000 - 50 * Math.hypot((i % 41) - 20, Math.floor(i / 41) - 20)) }
  it('traces contours at the right height and spacing', () => {
    const c = contours(cone, 200)
    expect(c.length).toBeGreaterThan(4); expect(c.every((l) => l.level % 200 === 0)).toBe(true)
    const ring = c.find((l) => l.level === 600)!
    for (let i = 0; i < ring.lines.length; i += 2) expect(Math.hypot(ring.lines[i] - 20, ring.lines[i + 1] - 20) * (41 / 40)).toBeCloseTo(8, 0)
    expect(contours(cone, 0)).toEqual([]); expect(niceInterval(cone)).toBeGreaterThan(50)
  })
  it('lights the side that faces the sun and leaves unknown ground clear', () => {
    const light = { azimuth: 315, altitude: 45, exaggerate: 1 }, s = shade(cone, 40, light), at = (x: number, y: number) => s[(y * 41 + x) * 4]
    expect(at(10, 10)).toBe(255); expect(at(30, 30)).toBe(0); expect(sun(light)[0]).toBeLessThan(0); expect(slopes(cone, 40, 1).length).toBe(41 * 41 * 2)
    const part = { ...cone, data: cone.data.map((v, i) => (i < 41 ? NaN : v)) }
    expect(shade(part, 40, light)[3]).toBe(0); expect(tint(part, [[0, 0, 0, 0], [1000, 255, 255, 255]])[3]).toBe(0); expect(tint(part, [[0, 0, 0, 0], [1000, 255, 255, 255]])[(20 * 41 + 20) * 4]).toBe(255)
  })
})
describe('labels', () => {
  const view = { toScreen: (x: number, y: number): [number, number] => [x, y], scale: 1, width: 500, height: 300, measure: (t: string, s: number) => t.length * s * 0.6 }
  it('never overlaps and keeps the important one', () => {
    const l: Label[] = Array.from({ length: 300 }, (_, i) => ({ id: 'l' + i, text: 'Name' + i, x: (i * 37) % 500, y: (i * 53) % 300, kind: 'city', rank: i })), out = placeLabels(l, view)
    expect(out[0].id).toBe('l299'); expect(out.length).toBeGreaterThan(20); expect(out.length).toBeLessThan(300)
    for (const a of out) for (const b of out) if (a !== b) expect(Math.abs(a.sy - b.sy) >= a.size * 1.2 || a.sx + a.width < b.sx || b.sx + b.width < a.sx, a.id + b.id).toBe(true)
    expect(placeLabels(l, view)).toEqual(out)
  })
  it('shows more when closer', () => {
    const l: Label[] = [{ id: 'a', text: 'Long country name', x: 100, y: 100, kind: 'country', rank: 1, room: 20 }]
    expect(placeLabels(l, view)).toHaveLength(0); expect(placeLabels(l, { ...view, scale: 12 })).toHaveLength(1)
  })
  it('puts a country name on its own largest land', () => {
    const w = grid(12, 8, { owner: (x) => (x < 3 || x > 6 ? 'a' : 'b') }), m = make(w), g = w.shapes.map((s) => (w.owners[s.key] === 'a' ? 1 : 2)), s = groupSpots(m.sites, m.near, g), p = createPicker(m)
    for (const [k, v] of s) expect(g[p.at(v.x + m.origin[0], v.y + m.origin[1])]).toBe(k)
    expect(s.get(1)!.x).toBeGreaterThan(m.size[0] / 2)
  })
})
describe('themes', () => {
  it('splits values evenly and never counts unknown ones', () => {
    const q = quantiles([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, NaN], ['a', 'b', 'c'])!
    expect(q.count).toBe(12); expect([1, 5, 12].map((v) => stepOf(q, v))).toEqual([0, 1, 2])
    expect(quantiles([NaN], ['a'])).toBeNull(); expect(quantiles([0, 0, 0], ['a', 'b', 'c'])!.colors).toEqual(['b'])
    const a = around(100); expect(a.colors[stepOf(a, 0)]).toBe(a.colors[3]); expect(stepOf(a, -100)).toBe(0); expect(stepOf(a, 100)).toBe(6)
    expect(between('#000000', '#ffffff', 3)).toEqual(['#000000', '#808080', '#ffffff'])
  })
  it('turns the seasons with the hemisphere', () => {
    expect(season('continental', 1)!.color).toBe('#f4f8fb'); expect(season('continental', 7)!.color).not.toBe('#f4f8fb')
    expect(season('continental', 7, true)).toEqual(season('continental', 1)); expect(season(undefined, 1)).toBeNull(); expect(season('made-up', 1)).toBeNull()
  })
  it('repairs a broken setup and keeps a good one', () => {
    for (const v of [null, 3, [], { mode: 'x', layers: [{ id: 'nope' }, null, { id: 'terrain', on: true, opacity: 99, colors: { a: 'url(x)' } }] }]) { const s = readSetup(v); expect(s.layers.map((l) => l.id).sort()).toEqual([...MODES].sort()); expect(s.layers.every((l) => l.opacity <= 1)).toBe(true) }
    const s = enter(freshSetup(), 'economy'); s.layers[3].colors = { a: '#112233' }; s.emphasis = 'state'
    expect(readSetup(JSON.parse(JSON.stringify(s)))).toEqual(s); expect(s.layers.filter((l) => l.on).map((l) => l.id)).toEqual(['economy'])
    expect(enter(s, 'imagery').layers.filter((l) => l.on).map((l) => l.id)).toEqual(['imagery', 'political'])
  })
  it('reorders only what is shown', () => {
    let s = enter(freshSetup(), 'terrain'); s = { ...s, layers: s.layers.map((l) => ({ ...l, on: ['terrain', 'climate', 'history'].includes(l.id) })) }
    const on = (x: typeof s) => x.layers.filter((l) => l.on).map((l) => l.id)
    expect(on(moveLayer(s, 'terrain', 1))).toEqual(['climate', 'terrain', 'history']); expect(moveLayer(s, 'terrain', -1)).toBe(s); expect(on(moveLayer(s, 'history', -1))).toEqual(['terrain', 'history', 'climate'])
  })
  it('limits effects by quality but never information', () => {
    expect(Object.entries(allowed('low')).filter(([, v]) => v === true)).toEqual([]); expect(allowed('high').tilt).toBe(true); expect(allowed('mid').tilt).toBe(false)
    expect(coverBox(200, 100, [0, 0, 100, 100])).toEqual([-50, 0, 200, 100])
    expect(riverGroups([{ points: [10, 10, 20, 20, 30, 30], flow: 1 }, { points: [1, 1] }], [10, 10])).toEqual([{ width: 2.5, seg: new Float32Array([0, 0, 10, 10, 10, 10, 20, 20]) }])
  })
})
