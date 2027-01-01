import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { expect, it } from 'vitest'
import {
  dateShape,
  fromJsxAttr,
  identify,
  inspectChallenge,
  inspectMap,
  keepMapExtras,
  jsonErrorAt,
  readContent,
  structureIssues,
  toJsxAttr,
  type ContentIssue,
} from './content-format'

const codes = (list: ContentIssue[]) => list.map((i) => `${i.path}:${i.code}`)
const example = (name: string): string => {
  const b = readFileSync(new URL('../../../docs/' + name, import.meta.url))
  return (b[0] === 0x1f && b[1] === 0x8b ? gunzipSync(b) : b).toString('utf8')
}
const map = () => ({
  format: 'hemicycle-districts',
  version: 1,
  meta: { name: '지도' },
  district: {
    mapMode: 'svg',
    seatCounts: { a: { house: 2, senate: 0, third: 0 }, b: { house: 1 } },
    svgMap: {
      viewBox: '0 0 10 10',
      shapes: [
        { key: 'a', tag: 'path', attrs: { d: 'M0 0H5V5Z' } },
        { key: 'b', tag: 'rect', attrs: { width: '2', height: '2' } },
      ],
    },
  },
  regions: { regions: { house: [{ id: 'r', name: '권역' }] }, districtRegionMap: { house: { a: 'r' } } },
})
const challenge = () => ({
  format: 'hemicycle-challenge@1',
  id: 'x',
  title: '도전',
  start: { kind: 'preset', preset: 'builtin:tutorial' },
  goals: [{ id: 'g1', condition: { ruling: '가' } }],
  failures: [],
})

it('저장소의 예제와 예전 형식 이름을 모두 알아본다', () => {
  for (const [file, kind] of [
    ['example-scenario/border-agreement.hemicmp', 'campaign'],
    ['example-scenario/industrialization.hemicmp', 'campaign'],
    ['example-scenario/steam.hemicmp', 'campaign'],
    ['example-scenario/border-map.hemimap', 'map'],
    ['example-script-mod/script.json', 'script'],
  ] as const) {
    const r = readContent(example(file), [kind])
    expect(r.ok, file).toBe(true)
    if (r.ok) {
      expect(structureIssues(kind, r.value), file).toEqual([])
      expect(r.value).toEqual(JSON.parse(example(file))) // 읽기만 하고 고치지 않는다
    }
  }
  expect(inspectMap(JSON.parse(example('example-scenario/border-map.hemimap')))).toEqual([])
  expect(identify({ format: 'hemicycle-scenario@1' })).toMatchObject({ kind: 'challenge', newer: false })
  expect(identify({ format: 'dno-lang-pack@1' })).toMatchObject({ kind: 'language', version: 1, newer: false })
  expect(identify({ format: 'hemicycle-lang@2' })?.newer).toBe(false)
  expect(identify({ data: { parties: [] } })?.kind).toBe('save')
  expect(identify({ format: 'constructor' })).toBeNull()
})

it('읽지 못하는 까닭과 깨진 줄을 알려 준다', () => {
  expect(readContent('  ', ['campaign'])).toEqual({ ok: false, code: 'empty', values: {} })
  expect(readContent('{\n "a": 1,\n "b": }\n', ['campaign'])).toEqual({ ok: false, code: 'json', values: { line: 3, column: 7 } })
  expect(readContent('{"a": 1', ['campaign'])).toEqual({ ok: false, code: 'json', values: { line: 1, column: 8 } })
  expect(readContent('[]', ['campaign'])).toMatchObject({ code: 'unknown' })
  expect(readContent(JSON.stringify(map()), ['campaign'])).toMatchObject({ code: 'wrongKind', values: { kind: 'map' } })
  expect(readContent('{"format":"hemicycle-campaign@2"}', ['campaign'])).toMatchObject({ code: 'newer', values: { version: 2 } })
  expect(readContent('{"__hemiFiles":1}', ['campaign'])).toMatchObject({ code: 'folder' })
  expect(readContent('{"parliament":{"parties":[]}}', ['save'])).toMatchObject({ code: 'saveBroken', values: { path: 'parliament.ideologies' } })
  expect(readContent('\uFEFF' + JSON.stringify(challenge()), ['challenge']).ok).toBe(true)
  expect(readContent(JSON.stringify({ ...map(), version: 9 }), ['map'])).toMatchObject({ ok: true, version: 9 })
})

it('JSON 위치 찾기는 JSON.parse와 같은 글만 멀쩡하다고 한다', () => {
  const good = JSON.stringify({ a: [1, -2.5e3, true, null, 'x\n"é'], b: {}, c: [], d: { e: [[]] } }, null, 1)
  const texts = [good, '1', ' "a" ', '[1,]', '{"a":1,}', '{a:1}', "{'a':1}", '[1 2]', '01', '"a', '"a\tb"', '[}', '{} {}', '', '[tru]', '{"a"}', '[,1]']
  for (let i = 0; i < good.length; i++) texts.push(good.slice(0, i), good.slice(0, i) + good.slice(i + 1), good.slice(0, i) + '}' + good.slice(i))
  for (const t of texts) {
    let ok = true
    try {
      JSON.parse(t)
    } catch {
      ok = false
    }
    expect(jsonErrorAt(t) === null, JSON.stringify(t)).toBe(ok)
  }
  expect(jsonErrorAt('{\n  "a": 1\n  "b": 2}')).toEqual({ line: 3, column: 3 })
  expect(jsonErrorAt('['.repeat(200000))).toEqual({ line: 1, column: 200001 })
})

it('편집기를 멈추게 하는 구조만 막고 빠진 칸은 허용한다', () => {
  expect(structureIssues('campaign', { format: 'hemicycle-campaign@1', id: 'a' })).toEqual([])
  expect(
    codes(
      structureIssues('campaign', {
        focus: [{ prereq: 'x', effects: [null] }],
        crises: [{ events: [{ options: {} }] }],
        events: 3,
        variables: [],
      }),
    ),
  ).toEqual([
    'focus.0.prereq:notList',
    'focus.0.effects.0:badItem',
    'crises.0.events.0.options:notList',
    'events:notList',
    'variables:notObject',
  ])
})

it('챌린지의 필수 칸 · 중복 ID · 날짜 · 조건을 자리와 함께 찾는다', () => {
  expect(inspectChallenge(challenge())).toEqual([])
  const bad = {
    ...challenge(),
    title: ' ',
    start: { kind: 'save' },
    deadline: '1990/01',
    goals: [{ id: 'g', condition: null }, { id: 'g', condition: {} }],
  }
  const found = inspectChallenge(bad)
  expect(codes(found)).toEqual(['title:noTitle', 'start:noStartSave', 'deadline:badDate', 'goals.0:badCondition', 'goals.1:duplicateId', 'goals.1:emptyCondition'])
  expect(found[4].values).toEqual({ id: 'g', n: 1 })
  expect(codes(inspectChallenge({ ...challenge(), surviveToDeadline: true, goals: [] }))).toEqual(['deadline:noDeadline', 'goals:noGoals'])
  expect(codes(inspectChallenge({ ...challenge(), goals: [null] }))).toEqual(['goals.0:badItem'])
  expect(['1990', '-44-03-15', '1990-02-30', '1990-13-01', 'x'].map(dateShape)).toEqual(['ok', 'ok', 'odd', 'odd', 'bad'])
})

it('지도의 빈 모양 · 겹친 키 · 끊어진 권역을 찾고 칸 방식은 통과시킨다', () => {
  expect(inspectMap(map())).toEqual([])
  expect(inspectMap({ district: { mapMode: 'grid', grid: { house: { '1,1': true } } } })).toEqual([])
  expect(codes(inspectMap({ district: { mapMode: 'grid' } }))).toEqual(['district.grid:noShapes'])
  const m = map()
  m.district.svgMap.shapes[1].key = 'a'
  m.district.svgMap.viewBox = '0 0 0 1'
  m.district.seatCounts.a.house = -1
  m.regions.districtRegionMap.house.a = 'gone'
  expect(codes(inspectMap(m))).toEqual([
    'district.svgMap.shapes.1:duplicateKey',
    'district.svgMap.viewBox:badViewBox',
    'district.seatCounts.a.house:badSeats',
    'regions.districtRegionMap.house.a:missingRegion',
  ])
})

it('맵 메이커 왕복에서 모르는 칸은 남고 지운 구역과 아는 칸은 되살아나지 않는다', () => {
  const m = map()
  const opened = {
    ...m,
    future: { a: 1 },
    economicRegions: { zones: [] },
    meta: { ...m.meta, license: 'CC0' },
    district: {
      ...m.district,
      note: 'n',
      svgMap: { ...m.district.svgMap, strokeMode: 'theme', layer: 2, shapes: m.district.svgMap.shapes.map((s) => ({ ...s, tagline: s.key })) },
    },
    regions: { ...m.regions, custom: 'kept' },
  }
  const next = map()
  next.district.svgMap.shapes.pop()
  const out = keepMapExtras(opened, next)
  expect(out).toMatchObject({
    future: { a: 1 },
    meta: { name: '지도', license: 'CC0' },
    district: { note: 'n', svgMap: { layer: 2 } },
    regions: { custom: 'kept' },
  })
  expect(out.district.svgMap.shapes).toEqual([{ key: 'a', tag: 'path', attrs: { d: 'M0 0H5V5Z' }, tagline: 'a' }])
  expect(out).not.toHaveProperty('economicRegions')
  expect(out.district.svgMap).not.toHaveProperty('strokeMode')
  expect(keepMapExtras(null, next)).toBe(next)
})

it('.jsx 속성 글자는 꺾쇠 · 따옴표 · 역따옴표가 들어도 왕복한다', () => {
  for (const s of ['가>나', '<b>', 'A & B', '&lt;', '"큰" 마을', '`x`', '&amp;quot;']) {
    expect(toJsxAttr(s)).not.toMatch(/[<>"]/)
    expect(fromJsxAttr(toJsxAttr(s))).toBe(s)
  }
  expect(toJsxAttr('A & B')).toBe('A & B') // 예전 판도 그대로 읽는다
})
