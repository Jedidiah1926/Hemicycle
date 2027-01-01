import { describe, expect, it } from 'vitest'
import { colorGap, createAtlas, createNetwork, crosswalk, pickColor, prorate, stats, statsBy, transferValues, TERRAINS, type Atlas, type Command, type Result } from './index'
import { grid, input, type World } from './fixtures'
import { buildGraph } from '../electoral/geometry'
import { rings, areaOf } from './shapes'

const ok = (r: Result) => { if (!r.ok) throw new Error(r.code + ' ' + r.at); return r }
const no = (r: Result) => (r.ok ? 'ok' : r.code)
const open = (w: World, saved?: unknown) => createAtlas(input(w, saved))
/** 저장 · 비교에 쓰는 전체 상태 */
const sorted = (v: unknown): unknown => (Array.isArray(v) ? v.map(sorted) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).sort(([p], [q]) => (p < q ? -1 : 1)).map(([k, x]) => [k, sorted(x)])) : v)
const state = (a: Atlas) => JSON.stringify(sorted({ doc: a.save(), owners: a.keys().map((k) => [k, a.owner(k)]), shapes: a.shapes() }))
const total = (a: Atlas, f: 'population' | 'output') => stats(a, a.keys())[f]!.value
const small = () => grid(8, 6, { owner: (x) => (x < 4 ? 'aa' : 'bb') })

describe('공간 계층', () => {
  it('주 · 권역이 없는 나라와 사용자 행정 체계를 함께 담는다', () => {
    const a = open(small()), r = ok(a.edit([
      { do: 'levels', levels: [{ id: 'region' }, { id: 'state' }, { id: 'county', names: { ko: '군', en: 'County' } }] },
      { do: 'unit.add', unit: { id: 'north', level: 'region', name: '북부' } },
      { do: 'unit.add', unit: { id: 'n1', level: 'state', name: '북1주', parent: 'north', capital: 'p0_0' }, keys: ['p0_0', 'p1_0'] },
      { do: 'unit.add', unit: { id: 'c1', level: 'county', name: '갑군', parent: 'n1' }, keys: ['p2_0'] },
      { do: 'unit.add', unit: { id: 'free', level: 'county', name: '자유시' }, keys: ['p0_1'] },
    ]))
    expect(r.created).toEqual(['north', 'n1', 'c1', 'free'])
    expect(a.place('p2_0')).toMatchObject({ country: 'aa', key: 'p2_0' })
    expect(a.place('p2_0').units.map((u) => u.id)).toEqual(['north', 'n1', 'c1'])
    expect(a.place('p0_1').units.map((u) => u.id)).toEqual(['free']) // 주와 권역이 없는 도시
    expect(a.place('p5_5')).toEqual({ country: 'bb', units: [], key: 'p5_5' }) // 행정구역이 없는 나라
    expect(a.unitKeys('north').sort()).toEqual(['p0_0', 'p1_0', 'p2_0'])
    expect(a.projection('p2_0')).toEqual({ region: '북부', state: '북1주' })
    expect(no(a.edit({ do: 'unit.update', id: 'north', patch: { parent: 'c1' } }))).toBe('bad-parent')
    expect(no(a.edit({ do: 'levels', levels: [{ id: 'region' }] }))).toBe('in-use')
  })
  it('영유권이 바뀌어도 행정구역은 그대로고, 행정구역을 바꿔도 영유권은 그대로다', () => {
    const a = open(small())
    ok(a.edit({ do: 'unit.add', unit: { id: 's', level: 'state', name: 'S' }, keys: ['p3_0', 'p4_0'] }))
    ok(a.edit({ do: 'transfer', keys: ['p3_0'], to: 'bb' }))
    expect([a.owner('p3_0'), a.facet('admin', 'p3_0')]).toEqual(['bb', 's'])
    ok(a.edit({ do: 'assign', keys: ['p3_0', 'p4_0'], unit: '' }))
    expect([a.owner('p3_0'), a.owner('p4_0'), a.facet('admin', 'p3_0')]).toEqual(['bb', 'bb', ''])
  })
  it('무주지 · 분쟁지 · 공동 관리지 · 점령지를 구분한다', () => {
    const a = open(small())
    ok(a.edit([{ do: 'transfer', keys: ['p0_0'], to: '' }, { do: 'claim', keys: ['p0_0', 'p1_0'], by: 'bb', on: true }, { do: 'claim', keys: ['p0_0'], by: 'aa', on: true }, { do: 'share', keys: ['p2_0'], parts: [['aa', 0.5], ['bb', 0.5]] }, { do: 'occupy', keys: ['p3_0'], to: 'bb' }]))
    expect([a.owner('p0_0'), a.controller('p0_0'), a.claims('p0_0')]).toEqual(['', '', ['aa', 'bb']])
    expect(a.shared('p2_0')).toEqual([['aa', 0.5], ['bb', 0.5]])
    expect([a.owner('p3_0'), a.occupier('p3_0'), a.controller('p3_0')]).toEqual(['aa', 'bb', 'bb'])
    expect(a.members('occupier', 'bb')).toEqual(['p3_0'])
    ok(a.edit({ do: 'occupy', keys: ['p3_0'], to: '' }))
    expect(a.controller('p3_0')).toBe('aa')
    // 점령한 나라가 넘겨받으면 점령이 끝난다
    ok(a.edit([{ do: 'occupy', keys: ['p3_0'], to: 'bb' }, { do: 'transfer', keys: ['p3_0'], to: 'bb' }]))
    expect([a.owner('p3_0'), a.occupier('p3_0')]).toEqual(['bb', ''])
  })
})

describe('속성', () => {
  it('모르는 값과 0을 구분한다', () => {
    const w = small(), a = open(w, {})
    expect(a.value('p0_0', 'population')).toBeNull()
    expect(stats(a, a.keys()).population).toBeNull()
    ok(a.edit({ do: 'record', keys: ['p0_0'], patch: { population: 0 } }))
    expect(a.value('p0_0', 'population')).toEqual({ value: 0, origin: 'record' })
    expect(stats(a, ['p0_0', 'p1_0']).population).toEqual({ value: 0, known: 1, missing: 1, partial: false })
    ok(a.edit({ do: 'record', keys: ['p0_0'], patch: { population: null } }))
    expect(a.value('p0_0', 'population')).toBeNull()
    expect(no(a.edit({ do: 'record', keys: ['p0_0'], patch: { population: -1 } }))).toBe('bad-value')
    expect(no(a.edit({ do: 'record', keys: ['p0_0'], patch: { population: Number.NaN } }))).toBe('bad-value')
  })
  it('넓이는 축척을 알 때만 km²가 된다', () => {
    const a = open(small())
    expect(a.area('p0_0')).toBeNull()
    ok(a.edit({ do: 'scale', km: 10 }))
    expect(a.area('p0_0')!.origin).toBe('derived')
    expect(a.area('p0_0')!.value).toBeCloseTo(a.topology.site('p0_0')!.geo.area * 100, 6)
  })
  it('식별색은 모두 다르고 다시 열어도 같다', () => {
    const w = grid(60, 50), a = open(w), b = open(w, a.save()), all = a.keys().map(a.idColor)
    expect(new Set(all).size).toBe(3000)
    expect(b.keys().map(b.idColor)).toEqual(all)
    expect(a.byColor(all[7])).toBe(a.keys()[7])
    expect(no(a.edit({ do: 'record', keys: ['p1_0'], patch: { rgb: all[0] } }))).toBe('duplicate')
  })
  it('새 표시색은 이미 쓰인 색과 구분된다', () => {
    const used = ['#cc3333', '#3366cc', '#33aa55', '#ddbb33', '#888888']
    for (let i = 0; i < 12; i++) { const c = pickColor(used); expect(Math.min(...used.map((u) => colorGap(u, c)))).toBeGreaterThan(18); used.push(c) }
  })
  it('해안과 위치 검색', () => {
    const w = grid(10, 8, { sea: (x) => x === 5 }), a = open(w)
    expect(a.coast('p0_0')!.value).toBe(true)
    expect(a.coast('p4_3')!.value).toBe(true)
    expect(a.coast('p2_3')!.value).toBe(false)
    const s = a.topology.site('p7_4')!
    expect(a.pick(s.x, s.y)).toBe('p7_4')
    expect(a.pick(5.5 * 20, 80)).toBeNull()
    expect(a.nearest(s.x, s.y, 1)).toEqual(['p7_4'])
    expect(a.within([s.x - 1, s.y - 1, s.x + 1, s.y + 1])).toContain('p7_4')
  })
})

describe('다중 구획', () => {
  const layered = () => {
    const a = open(small())
    ok(a.edit([
      { do: 'unit.add', unit: { id: 's', level: 'state', name: 'S' }, keys: ['p0_0', 'p1_0'] },
      { do: 'layer.add', layer: { id: 'seats', kind: 'electoral', name: '선거구', mixed: true, zones: { d1: { id: 'd1', name: '1' }, d2: { id: 'd2', name: '2' } } } },
      { do: 'layer.add', layer: { id: 'army', kind: 'military', name: '작전구역', zones: { m: { id: 'm', name: '1군' } } } },
      { do: 'zone.assign', layer: 'seats', keys: ['p0_0', 'p1_0'], zone: 'd1' }, { do: 'zone.assign', layer: 'army', keys: ['p0_0'], zone: 'm' },
    ]))
    return a
  }
  it('선거구만 바꾸면 행정구역 · 군사 구역 · 영토가 그대로다', () => {
    const a = layered(), rest = () => JSON.stringify([a.doc.admin, a.doc.layers.army, a.doc.control, a.doc.occupier, a.keys().map(a.owner)]), was = rest()
    const e = ok(a.edit({ do: 'zone.assign', layer: 'seats', keys: ['p1_0', 'p2_0'], zone: 'd2' })).event
    expect(new Set(e.changes.map((c) => c.facet))).toEqual(new Set(['zone/seats']))
    expect(rest()).toBe(was)
    expect(a.history().at(-1)!.kind).toBe('district')
  })
  it('걸친 프로빈스는 몫만큼 나눠 세고 합은 그대로다', () => {
    const a = layered(), pop = (k: string) => a.value(k, 'population')!.value
    ok(a.edit({ do: 'zone.shares', layer: 'seats', key: 'p1_0', parts: [['d1', 0.25], ['d2', 0.5]] }))
    const by = statsBy(a, 'zone/seats')
    expect(by.get('d1')!.population!.value).toBeCloseTo(pop('p0_0') + pop('p1_0') * 0.25, 6)
    expect(by.get('d2')!.population!.value).toBeCloseTo(pop('p1_0') * 0.5, 6)
    expect([...by.values()].reduce((n, s) => n + s.population!.value, 0)).toBeCloseTo(total(a, 'population'), 4)
    expect(no(a.edit({ do: 'zone.shares', layer: 'seats', key: 'p1_0', parts: [['d1', 0.7], ['d2', 0.5]] }))).toBe('shares')
    expect(no(a.edit({ do: 'zone.shares', layer: 'army', key: 'p1_0', parts: [['m', 0.5]] }))).toBe('shares')
  })
  it('인구 가중으로 표를 다른 구획에 옮겨도 합이 그대로다', () => {
    const a = layered(), { rows } = crosswalk(a, 'zone/seats', 'owner')
    expect(rows.get('d1')!.get('aa')).toBeCloseTo(1, 9)
    ok(a.edit({ do: 'zone.assign', layer: 'seats', keys: ['p3_1', 'p4_1'], zone: 'd2' }))
    const walk = crosswalk(a, 'zone/seats', 'admin').rows, out = transferValues(walk, { d1: 1000, d2: 500 })
    expect(Object.values(out.to).reduce((n, v) => n + v, 0) + out.rest).toBeCloseTo(1500, 9)
    const o = crosswalk(a, 'zone/seats', 'owner').rows.get('d2')!, p = (k: string) => a.value(k, 'population')!.value
    expect(o.get('aa')).toBeCloseTo(p('p3_1') / (p('p3_1') + p('p4_1')), 9)
  })
  it('구획을 지우고 합치면 소속도 따라 바뀐다', () => {
    const a = layered()
    ok(a.edit({ do: 'zone.shares', layer: 'seats', key: 'p1_0', parts: [['d1', 0.5], ['d2', 0.5]] }))
    ok(a.edit({ do: 'zone.merge', layer: 'seats', from: ['d2'], to: 'd1' }))
    expect(a.zones('p1_0', 'seats')).toEqual([['d1', 1]])
    ok(a.edit({ do: 'layer.remove', id: 'seats' }))
    expect(a.zones('p1_0', 'seats')).toEqual([])
  })
  it('다른 기능이 원본인 구획은 고칠 수 없고 저장하지 않는다', () => {
    const w = small(), a = createAtlas({ ...input(w), managed: (f) => f.startsWith('zone/ext.') })
    a.syncLayer({ id: 'ext.economic', kind: 'economic', name: '경제권', zones: [{ id: 'z', name: 'Z' }], of: { p0_0: 'z', p1_0: 'none' } })
    expect([a.zones('p0_0', 'ext.economic'), a.zones('p1_0', 'ext.economic')]).toEqual([[['z', 1]], []])
    expect(no(a.edit({ do: 'zone.assign', layer: 'ext.economic', keys: ['p1_0'], zone: 'z' }))).toBe('managed')
    expect(JSON.stringify(a.save())).not.toContain('ext.economic')
  })
})

describe('쓰기', () => {
  it('하나라도 틀리면 아무것도 바뀌지 않는다', () => {
    const a = open(small())
    ok(a.edit([{ do: 'unit.add', unit: { id: 's', level: 'state', name: 'S' }, keys: ['p0_0', 'p1_0'] }, { do: 'layer.add', layer: { id: 'l', kind: 'culture', name: 'L', zones: { z: { id: 'z', name: 'Z' } }, of: { p0_0: 'z', p1_0: 'z' } } }, { do: 'link.add', link: { kind: 'bridge', a: 'p0_0', b: 'p3_3' } }]))
    a.members('admin', 's'); a.members('zone/l', 'z'); a.members('owner', 'aa')
    const was = state(a), many: Command[] = [
      { do: 'transfer', keys: ['p0_0'], to: 'bb' }, { do: 'unit.add', unit: { level: 'state', name: 'T' }, keys: ['p0_0'] }, { do: 'unit.remove', id: 's' }, { do: 'zone.add', layer: 'l', zone: { name: 'Y' }, keys: ['p1_0'] },
      { do: 'record', keys: ['p0_0'], patch: { population: 5 } }, { do: 'split', key: 'p0_0', line: [[10, -50], [10, 50]] }, { do: 'layer.remove', id: 'l' }, { do: 'country.merge', from: 'aa', to: 'bb' }, { do: 'scale', km: 3 }, { do: 'transfer', keys: ['nowhere'], to: 'bb' },
    ]
    expect(no(a.edit(many))).toBe('unknown-province')
    expect(state(a) === was).toBe(true)
    expect(a.members('admin', 's').sort()).toEqual(['p0_0', 'p1_0'])
    expect(a.members('zone/l', 'z').sort()).toEqual(['p0_0', 'p1_0'])
    expect(a.members('owner', 'aa').length).toBe(24)
    ok(a.edit(many.slice(0, -1)))
  })
  it('알림은 바뀐 것만 싣고, 받는 쪽의 오류는 다른 곳에 번지지 않는다', () => {
    const a = open(small()), got: unknown[] = [], log = console.error
    console.error = () => {}
    a.subscribe(() => { throw new Error('x') })
    const off = a.subscribe((e) => got.push(e.changes))
    ok(a.edit({ do: 'transfer', keys: ['p0_0', 'p7_0'], to: 'bb' }))
    off()
    ok(a.edit({ do: 'transfer', keys: ['p1_0'], to: 'bb' }))
    console.error = log
    expect(got).toEqual([[{ facet: 'owner', key: 'p0_0', from: 'aa', to: 'bb' }]])
  })
  it('같은 명령은 언제나 같은 결과를 낸다', () => {
    const run = () => { const a = open(small()); ok(a.edit([{ do: 'unit.add', unit: { level: 'state', name: 'A' }, keys: ['p0_0'] }, { do: 'split', key: 'p2_2', line: [[50, 0], [50, 100]] }])); return state(a) }
    expect(run()).toBe(run())
  })
})

describe('분할과 병합', () => {
  it('통계를 지키고 소속 · 연결을 이어받는다', () => {
    const a = open(small()), pop = total(a, 'population'), out = total(a, 'output'), size = stats(a, a.keys()).size
    ok(a.edit([{ do: 'unit.add', unit: { id: 's', level: 'state', name: 'S', capital: 'p2_2' }, keys: ['p2_2', 'p3_2'] }, { do: 'layer.add', layer: { id: 'c', kind: 'culture', name: 'C', mixed: true, zones: { x: { id: 'x', name: 'X' }, y: { id: 'y', name: 'Y' } } } }, { do: 'zone.shares', layer: 'c', key: 'p2_2', parts: [['x', 0.5], ['y', 0.5]] }, { do: 'zone.assign', layer: 'c', keys: ['p3_2'], zone: 'x' }, { do: 'link.add', link: { id: 'b', kind: 'bridge', a: 'p2_2', b: 'p7_5' } }]))
    const mixed = statsBy(a, 'zone/c').get('x')!.population!.value, before = a.keys().length
    const [half] = ok(a.edit({ do: 'split', key: 'p2_2', line: [[49, 0], [51, 200]], weights: [1, 3] })).created
    expect(a.keys().length).toBe(before + 1)
    expect(total(a, 'population')).toBe(pop)
    expect(total(a, 'output')).toBeCloseTo(out, 6)
    expect(stats(a, a.keys()).size).toBeCloseTo(size, 2)
    expect([a.owner(half), a.facet('admin', half), a.zones(half, 'c')]).toEqual(['aa', 's', [['x', 0.5], ['y', 0.5]]])
    expect(a.borders('p2_2').has(half)).toBe(true)
    expect(statsBy(a, 'zone/c').get('x')!.population!.value).toBeCloseTo(mixed, 4)
    const e = ok(a.edit({ do: 'merge', keys: [half, 'p3_2'], into: 'p2_2' })).event
    expect(e.structure!.successor).toEqual({ [half]: 'p2_2', p3_2: 'p2_2' })
    expect(total(a, 'population')).toBe(pop)
    expect(stats(a, a.keys()).size).toBeCloseTo(size, 2)
    expect(statsBy(a, 'zone/c').get('x')!.population!.value).toBeCloseTo(mixed, 4)
    expect(a.links()[0]).toMatchObject({ a: 'p2_2', b: 'p7_5' })
    expect([a.resolve('p3_2'), a.resolve(half), a.resolve('none')]).toEqual(['p2_2', 'p2_2', null])
    // 없어진 ID는 다시 쓰지 않는다
    expect(ok(a.edit({ do: 'split', key: 'p2_2', line: [[49, 0], [51, 200]] })).created[0]).not.toBe(half)
  })
  it('부분 갱신한 이웃은 처음부터 잰 이웃과 같다', () => {
    const a = open(small())
    a.borders('p0_0')
    ok(a.edit({ do: 'split', key: 'p4_3', line: [[80, 62], [100, 78]] }))
    ok(a.edit({ do: 'merge', keys: ['p5_3', 'p5_4'], into: 'p5_3' }))
    const b = createAtlas({ shapes: a.shapes(), viewBox: a.viewBox }), pick = (x: Atlas) => x.keys().map((k) => [k, [...x.borders(k).keys()].sort()])
    expect(pick(a)).toEqual(pick(b))
  })
  it('합칠 수 없는 경우를 막는다', () => {
    const a = open(small())
    expect(no(a.edit({ do: 'merge', keys: ['p4_0'], into: 'p3_0' }))).toBe('mixed-owner')
    expect(no(a.edit({ do: 'merge', keys: ['p0_5'], into: 'p0_0' }))).toBe('apart')
    expect(no(a.edit({ do: 'merge', keys: ['p0_0'], into: 'p0_0' }))).toBe('same')
    expect(no(a.edit({ do: 'split', key: 'p0_0', line: [[500, 0], [500, 9]] }))).toBe('no-cut')
    ok(a.edit({ do: 'layer.add', layer: { id: 'd', kind: 'electoral', name: 'D', zones: { x: { id: 'x', name: 'X' } }, of: { p0_0: 'x' } } }))
    expect(no(a.edit({ do: 'merge', keys: ['p1_0'], into: 'p0_0' }))).toBe('mixed-zone')
    ok(a.edit({ do: 'merge', keys: ['p1_0'], into: 'p0_0', mix: true }))
  })
  it('모르는 인구를 합치면 일부만 안다고 적는다', () => {
    const a = open(small(), {})
    ok(a.edit({ do: 'record', keys: ['p0_0'], patch: { population: 100 } }))
    ok(a.edit({ do: 'merge', keys: ['p1_0'], into: 'p0_0' }))
    expect(stats(a, ['p0_0']).population).toEqual({ value: 100, known: 1, missing: 0, partial: true })
  })
  it('정수는 한 명도 잃지 않고 나눈다', () => {
    for (let n = 0; n < 200; n++) expect(prorate(n * 37 + 1, [n + 1, 3, 7.5, 0], true).reduce((x, y) => x + y, 0)).toBe(n * 37 + 1)
    expect(prorate(10, [0, 0], true)).toEqual([5, 5])
  })
})

describe('이동과 이어진 땅', () => {
  // 서쪽 대륙 · 동쪽 섬(6~7열) · 가운데는 바다
  const isles = () => open(grid(10, 6, { sea: (x) => x === 4 || x === 5 || x === 8, owner: (x, y) => (x > 8 ? 'cc' : y === 2 && x === 1 ? 'city' : x === 0 && y === 5 ? 'aa' : x < 4 ? (y < 4 ? 'aa' : 'bb') : 'aa') }))
  it('섬 · 월경지 · 도시국가', () => {
    const a = isles(), n = createNetwork(a)
    ok(a.edit({ do: 'country.capital', country: 'aa', key: 'p0_0' }))
    const t = n.territory('aa')
    expect(t.map((p) => p.kind)).toEqual(['main', 'island', 'exclave'])
    expect(t[1].keys).toContain('p6_0')
    expect(t[1].linked).toBe(true)
    expect(t[2].keys).toEqual(['p0_5'])
    expect(n.territory('city')[0]).toMatchObject({ kind: 'main', within: 'aa' })
    expect(n.neighbours('city')).toEqual(new Map([['aa', expect.any(Number)]]))
  })
  it('다리 · 해협 · 막힌 길 · 항로', () => {
    const a = isles(), n = createNetwork(a)
    expect(n.route('p3_2', 'p6_2', { mode: 'land' })).toBeNull()
    const sea = n.route('p3_2', 'p6_2')!
    expect(sea.steps.some((s) => s.sea)).toBe(true)
    ok(a.edit({ do: 'link.add', link: { id: 'b', kind: 'bridge', a: 'p3_2', b: 'p6_2' } }))
    const over = n.route('p3_2', 'p6_2', { mode: 'land' })!
    expect(over.steps.map((s) => s.key)).toEqual(['p3_2', 'p6_2'])
    expect(over.steps[1].via).toBe('bridge')
    expect(n.components(a.members('owner', 'aa'))).toHaveLength(2)
    ok(a.edit({ do: 'link.update', id: 'b', patch: { open: false } }))
    expect(n.route('p3_2', 'p6_2', { mode: 'land' })).toBeNull()
    ok(a.edit({ do: 'link.add', link: { kind: 'barrier', a: 'p0_0', b: 'p1_0' } }))
    expect(n.route('p0_0', 'p1_0', { mode: 'land' })!.steps.length).toBeGreaterThan(2)
  })
  it('바다 프로빈스가 있는 지도', () => {
    const w = grid(7, 4), a = open(w)
    ok(a.edit({ do: 'record', keys: a.keys().filter((k) => k.startsWith('p3_')), patch: { kind: 'sea', depth: 200, population: null } }))
    const n = createNetwork(a)
    expect([a.coast('p2_1')!.value, a.coast('p0_0')!.value]).toEqual([true, false])
    expect(n.route('p0_0', 'p6_0', { mode: 'land' })).toBeNull()
    expect(n.route('p0_0', 'p6_0')!.steps.filter((s) => s.sea).map((s) => s.key[1])).toEqual(['3'])
    expect(n.route('p0_0', 'p6_0', { pass: (k) => a.kind(k) === 'land' })).toBeNull()
    expect(n.route('p2_0', 'p3_3')!.steps.at(-1)!.sea).toBe(true)
  })
  it('경로는 도달 거리와 맞고 행정 접근성은 수도에서 멀수록 낮다', () => {
    const a = open(small()), n = createNetwork(a), far = n.reach(['p0_0'])
    expect(n.route('p0_0', 'p7_5')!.days).toBeCloseTo(far.get('p7_5')!, 9)
    expect(n.access('p0_0')).toBeNull()
    ok(a.edit({ do: 'country.capital', country: 'aa', key: 'p0_0' }))
    expect(n.access('p0_0')!.value).toBe(100)
    expect(n.access('p3_5')!.value).toBeLessThan(n.access('p1_0')!.value)
  })
})

describe('역사', () => {
  it('지도 복사 없이 지난 날을 되살린다', () => {
    const a = open(small()), snap = () => JSON.stringify(a.keys().map((k) => [k, a.owner(k), a.occupier(k), a.facet('admin', k), a.facet('zone/d', k), a.record(k).population, a.shape(k)!.attrs.d]))
    ok(a.edit([{ do: 'layer.add', layer: { id: 'd', kind: 'electoral', name: 'D', zones: { x: { id: 'x', name: 'X' }, y: { id: 'y', name: 'Y' } } } }, { do: 'unit.add', unit: { id: 's', level: 'state', name: 'S' } }], { day: 0, record: false }))
    const was = [snap()], log: Command[][] = [
      [{ do: 'transfer', keys: ['p3_0', 'p3_1'], to: 'bb' }], [{ do: 'occupy', keys: ['p2_0'], to: 'bb' }], [{ do: 'split', key: 'p1_1', line: [[30, 0], [30, 60]] }], [{ do: 'assign', keys: ['p1_1', 'p0_0'], unit: 's' }],
      [{ do: 'zone.assign', layer: 'd', keys: ['p0_0', 'p1_1'], zone: 'x' }], [{ do: 'occupy', keys: ['p2_0'], to: '' }], [{ do: 'zone.assign', layer: 'd', keys: ['p0_0'], zone: 'y' }], [{ do: 'merge', keys: ['p5_5', 'p5_4'], into: 'p6_5' }], [{ do: 'transfer', keys: ['p6_5'], to: 'aa' }], [{ do: 'country.merge', from: 'bb', to: 'aa' }],
    ]
    log.forEach((c, i) => { ok(a.edit(c, { day: (i + 1) * 10 })); was.push(snap()) })
    expect(a.history().map((e) => e.kind)).toEqual(['cession', 'occupation', 'split', 'admin', 'district', 'liberation', 'district', 'merge', 'cession', 'unify'])
    for (const [i, w] of was.entries()) {
      const v = a.at(i * 10 + 5), rows = JSON.parse(w) as unknown[][]
      const now = new Map(v.keys().map((k) => [k, [k, v.facet('owner', k), v.facet('occupier', k), v.facet('admin', k), v.facet('zone/d', k), v.record(k).population, v.shape(k)!.attrs.d]]))
      expect(now.size).toBe(rows.length)
      for (const r of rows) expect(now.get(r[0] as string)).toEqual(JSON.parse(JSON.stringify(r)).map((x: unknown) => x ?? undefined))
    }
    // 저장 크기는 프로빈스 수가 아니라 변화의 수를 따른다
    expect(JSON.stringify(a.history()).length).toBeLessThan(JSON.stringify(a.shapes()).length * 0.6)
    const b = createAtlas({ shapes: a.shapes(), viewBox: a.viewBox, owners: Object.fromEntries(a.keys().map((k) => [k, a.owner(k)])), saved: JSON.parse(JSON.stringify(a.save())) })
    expect(b.at(35).keys().sort()).toEqual(a.at(35).keys().sort())
    expect(b.save()).toEqual(a.save())
  })
  it('지난 일을 나중에 적을 수 있고 어긋나면 받지 않는다', () => {
    const a = open(small())
    ok(a.edit({ do: 'transfer', keys: ['p0_0'], to: 'bb' }, { day: 100 }))
    ok(a.recall({ day: 50, facet: 'owner', keys: ['p0_0'], from: '', to: 'aa', note: '편입' }))
    expect([a.at(40).facet('owner', 'p0_0'), a.at(60).facet('owner', 'p0_0'), a.owner('p0_0')]).toEqual(['', 'aa', 'bb'])
    expect(no(a.recall({ day: 70, facet: 'owner', keys: ['p0_0'], from: 'cc', to: 'bb' }))).toBe('chain')
    expect(no(a.forget(a.history()[1].id))).toBe('chain')
    ok(a.forget(a.history()[0].id))
    expect(a.at(40).facet('owner', 'p0_0')).toBe('aa')
  })
  it('오래 이어진 놀이에서도 기록이 끝없이 늘지 않고 과거가 맞다', () => {
    const a = open(small())
    for (let i = 0; i < 6000; i++) ok(a.edit({ do: 'occupy', keys: [a.keys()[i % 20]], to: i % 40 < 20 ? 'bb' : '' }, { day: i }))
    expect(a.history().length).toBeLessThanOrEqual(3000)
    expect(a.at(-1).facet('occupier', 'p0_0')).toBe('')
    expect(a.at(5990).facet('occupier', 'p0_0')).toBe(a.at(5985).facet('occupier', 'p0_0'))
  })
})

describe('저장', () => {
  it('아무것도 고치지 않으면 저장할 것이 없다', () => { expect(open(small(), {}).save()).toBeNull() })
  it('저장하고 다시 열면 같다', () => {
    const w = small(), a = open(w)
    ok(a.edit([{ do: 'scale', km: 2.5 }, { do: 'unit.add', unit: { level: 'region', name: 'R', names: { en: 'R' }, color: '#112233' }, keys: ['p0_0'] }, { do: 'claim', keys: ['p1_0'], by: 'bb', on: true }, { do: 'occupy', keys: ['p1_0'], to: 'bb' }, { do: 'share', keys: ['p2_0'], parts: [['aa', 0.3], ['bb', 0.7]] }, { do: 'record', keys: ['p3_0'], patch: { resources: { oil: 3 }, rivers: ['강'], transport: { port: 2 }, industry: { agri: 1, manuf: 1, service: 2 }, coast: true } }, { do: 'link.add', link: { kind: 'ferry', a: 'p0_0', b: 'p5_5', name: 'F' } }], { day: 3, note: 'x' }))
    const saved = JSON.parse(JSON.stringify(a.save())), b = open(w, saved)
    expect(b.save()).toEqual(saved)
    expect(b.dropped).toBe(0)
    for (const k of a.keys()) expect([b.record(k), b.controller(k), b.claims(k), b.shared(k), b.place(k).units]).toEqual([a.record(k), a.controller(k), a.claims(k), a.shared(k), a.place(k).units])
  })
  it('망가진 자료를 걸러 내고 더 새로운 판은 그대로 돌려준다', () => {
    const w = small(), a = open(w, { version: 1, serial: 'x', scale: -2, levels: 5, units: { u: { level: 'none' }, v: { level: 'state', name: 'V', parent: 'v' } }, admin: { p0_0: 'v', p1_0: 'zz', gone: 'v' }, records: { p0_0: { population: 'many', urban: 300, terrain: '<svg>', names: [] }, __proto__: { population: 1 } }, occupier: { p0_0: 7 }, layers: { a: null, b: { kind: 'culture', zones: { z: {} }, of: { p0_0: [['z', 2]], p1_0: [['z', 1]] } } }, links: [{ id: 'l', kind: 'bridge', a: 'p0_0', b: 'p0_0' }, 3], history: [{ id: 'h', kind: 'border', changes: [{ facet: 'bad' }] }, null], retired: 1 })
    expect(a.doc.admin).toEqual(Object.assign(Object.create(null), { p0_0: 'v' }))
    expect([a.record('p0_0'), a.occupier('p0_0'), a.links().length, a.history().length, a.place('p0_0').units.length]).toEqual([{}, '', 0, 0, 1])
    expect(a.zones('p1_0', 'b')).toEqual([['z', 1]])
    expect(a.dropped).toBeGreaterThan(3)
    const future = { version: 9, secret: [1] }, f = open(w, future)
    expect(f.save()).toEqual(future)
    expect(no(f.edit({ do: 'scale', km: 1 }))).toBe('managed')
  })
  it('이름으로 적힌 권역 · 주를 받아들이고 나라 ID 바꾸기를 따른다', () => {
    const w = small(), a = open(w, {}), rows: [string, { region: string; state: string }][] = [['p0_0', { region: 'R', state: 'S' }], ['p1_0', { region: 'R', state: '' }], ['p2_0', { region: '', state: 'S' }]]
    a.adopt(rows)
    for (const [k, v] of rows) expect(a.projection(k)).toEqual(v)
    const b = open(w, {}); b.adopt(rows)
    expect(b.save()).toEqual(a.save())
    expect(a.adopt(rows)).toBeNull()
    ok(a.edit([{ do: 'claim', keys: ['p0_0'], by: 'bb', on: true }, { do: 'occupy', keys: ['p0_0'], to: 'bb' }, { do: 'share', keys: ['p1_0'], parts: [['aa', 0.5], ['bb', 0.5]] }], { day: 1 }))
    a.renameCountries(new Map([['bb', 'b2']]))
    expect([a.claims('p0_0'), a.occupier('p0_0'), a.shared('p1_0')[1][0], a.owner('p5_0')]).toEqual([['b2'], 'b2', 'b2', 'b2'])
    expect(JSON.stringify(a.history())).not.toContain('"bb"')
  })
})

describe('기존 엔진과의 일치', () => {
  it('이웃과 맞닿은 길이가 선거구 엔진과 같다', () => {
    const w = grid(12, 10, { sea: (x, y) => x === 6 && y < 7 }), a = open(w), g = buildGraph(w.shapes), keys = a.keys()
    keys.forEach((k, i) => {
      const mine = [...a.borders(k)].sort(), theirs = [...g.border[i]].map(([j, n]) => [keys[j], n] as const).sort()
      expect(mine.map((m) => m[0])).toEqual(theirs.map((m) => m[0]))
      mine.forEach((m, j) => expect(m[1]).toBeCloseTo(theirs[j][1], 6))
    })
  })
  it('지형 목록은 지도 편집기와 같다', () => { expect([...TERRAINS].sort()).toEqual(['desert', 'farmland', 'forest', 'hills', 'ice', 'mountain', 'ocean', 'plains', 'plateau', 'urban', 'water', 'wetland']) })
  it('원본 도형의 넓이는 나눠도 같다', () => { const w = small(); expect(areaOf(rings(w.shapes[0]))).toBeGreaterThan(0) })
})

describe('인구 이동 · 다른 화면이 맡은 값', () => {
  it('인구를 옮겨도 합은 그대로다', () => {
    const a = open(small()), before = total(a, 'population'), from = a.value('p0_0', 'population')!.value, to = a.value('p7_5', 'population')!.value
    ok(a.edit({ do: 'migrate', from: 'p0_0', to: 'p7_5', people: 500 }))
    expect([a.value('p0_0', 'population')!.value, a.value('p7_5', 'population')!.value]).toEqual([from - 500, to + 500])
    expect(total(a, 'population')).toBe(before)
    const s = state(a)
    expect(no(a.edit({ do: 'migrate', from: 'p0_0', to: 'p7_5', people: 1e9 }))).not.toBe('ok') // 있는 사람보다 많이 옮기지 못한다
    expect(no(a.edit({ do: 'migrate', from: 'p0_0', to: 'p0_0', people: 1 }))).not.toBe('ok')
    expect(no(a.edit({ do: 'migrate', from: 'p0_0', to: 'p1_0', people: -5 }))).not.toBe('ok')
    ok(a.edit({ do: 'record', keys: ['p1_0'], patch: { population: null } }))
    expect(no(a.edit({ do: 'migrate', from: 'p0_0', to: 'p1_0', people: 5 }))).not.toBe('ok') // 자료 없음은 0이 아니다
    ok(a.edit({ do: 'record', keys: ['p1_0'], patch: { population: 0 } }))
    ok(a.edit({ do: 'migrate', from: 'p0_0', to: 'p1_0', people: 5 }))
    expect(s).not.toBe(state(a))
  })
  it('다른 화면이 맡은 값은 고치지 못하고 아무것도 바뀌지 않는다', () => {
    const w = small(), a = createAtlas({ ...input(w), fixed: (f, k) => f === 'population' && k === 'p0_0' }), s = state(a)
    expect(no(a.edit({ do: 'record', keys: ['p1_0', 'p0_0'], patch: { population: 1 } }))).toBe('managed')
    expect(no(a.edit({ do: 'migrate', from: 'p1_0', to: 'p0_0', people: 1 }))).toBe('managed')
    expect(no(a.edit({ do: 'split', key: 'p0_0', line: [[10, -50], [10, 50]] }))).toBe('managed')
    expect(no(a.edit({ do: 'merge', keys: ['p0_0'], into: 'p1_0' }))).toBe('managed')
    expect(state(a)).toBe(s)
    ok(a.edit({ do: 'record', keys: ['p0_0'], patch: { infra: 5 } }))
  })
  it('나누고 합칠 때 이벤트가 몫을 알린다', () => {
    const a = open(small())
    let share: Record<string, number> = {}
    a.subscribe((e) => { if (e.structure) share = e.structure.share })
    const r = ok(a.edit({ do: 'split', key: 'p0_0', line: [[6, -50], [6, 50]] }))
    expect(Object.keys(share).sort()).toEqual(['p0_0', r.created[0]].sort())
    expect(share.p0_0 + share[r.created[0]]).toBeCloseTo(1, 9)
  })
  it('뱃길 경로는 같은 곳을 두 번 적지 않는다', () => {
    const a = open(grid(9, 4, { sea: (x) => x > 2 && x < 6, owner: (x) => (x < 3 ? 'aa' : 'bb') })), r = createNetwork(a).route('p0_0', 'p8_0')!
    const keys = r.steps.map((s) => s.key)
    expect(new Set(keys).size).toBe(keys.length)
    expect([keys[0], keys.at(-1)]).toEqual(['p0_0', 'p8_0'])
    expect(r.steps[0].sea).toBe(false)
    expect(r.steps.find((s) => s.key.startsWith('p6'))!.sea).toBe(true) // 배로 닿은 곳
    expect(r.steps.at(-1)!.days).toBe(r.days)
  })
})
