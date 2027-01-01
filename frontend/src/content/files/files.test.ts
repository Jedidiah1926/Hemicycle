import { describe, expect, it } from 'vitest'
import { installedMods, OFF_KEY, readImported, versionChange, compareUse, IMPORTED_KEY } from '../mods'
import {
  contentNeeds, decodeText, findLoop, inspectLanguage, inspectScript, MAX_DEPTH, MAX_ENTRIES, readContent, tooDeep, unmetNeeds,
} from '.'
import { inspectMap, shapeProblem } from '../../core/content-format'

const codes = (list: { path: string; code: string }[]) => list.map((x) => `${x.path} ${x.code}`)
const script = (more: object) => ({ format: 'hemicycle-script@1', id: 'a.b', name: 'x', ...more })
const store = (seed: Record<string, string>, full = false) => {
  const m = new Map(Object.entries(seed))
  return {
    m,
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (full) throw Error('full')
      m.set(k, v)
    },
  }
}

describe('글자 읽기', () => {
  it('UTF-8 · UTF-16은 그대로, 다른 형식은 읽되 깨졌다고 알린다', () => {
    const utf8 = new TextEncoder().encode('{"이름":"가"}')
    expect(decodeText(utf8)).toEqual({ text: '{"이름":"가"}', damaged: false })
    expect(decodeText(new Uint8Array([0xef, 0xbb, 0xbf, ...utf8])).text).toBe('{"이름":"가"}')
    const le = [...'가a'].flatMap((c) => [c.charCodeAt(0) & 255, c.charCodeAt(0) >> 8])
    expect(decodeText(new Uint8Array([0xff, 0xfe, ...le]))).toEqual({ text: '가a', damaged: false })
    expect(decodeText(new Uint8Array([0x22, 0xb0, 0xa1, 0x22])).damaged).toBe(true) // CP949 "가"
  })
  it('겹친 괄호를 되부르지 않고 센다', () => {
    const nest = (n: number) => JSON.parse('{"a":'.repeat(n) + '1' + '}'.repeat(n))
    expect(tooDeep(nest(MAX_DEPTH - 1))).toBe(false)
    expect(tooDeep(nest(50000))).toBe(true)
    const text = `{"format":"hemicycle-script@1","x":${'['.repeat(5000)}${']'.repeat(5000)}}`
    expect(readContent(text, ['script'])).toMatchObject({ ok: false, code: 'tooDeep' })
  })
})

describe('스크립트 모드 검사', () => {
  it('정상 모드에는 아무것도 없다', () => {
    const ok = script({
      variables: { n: 1 },
      events: [{ id: 'a', check: 'date', chance: 30, options: [{ effects: [{ fire_event: 'b' }] }] }, { id: 'b', trigger: { event_fired: 'a', date_after: '1990-01' } }],
      decisions: [{ id: 'd', cooldown_days: 10 }, { id: 'e', available: { decision_taken: 'd' } }],
    })
    expect(inspectScript(ok)).toEqual([])
  })
  it('겹친 ID · 없는 참조 · 이상한 숫자와 날짜 · 쓸 수 없는 이름을 자리와 함께 알린다', () => {
    const bad = script({
      variables: { n: 'many', constructor: 1 },
      events: [
        { id: 'a', chance: 300, check: 'someday' },
        { id: 'a' },
        { id: 'c', trigger: { all: [{ event_fired: 'gone' }, { date_before: '2020년' }] }, options: [{ effects: [{ fire_event: { id: 'lost' } }, { set_flag: '__proto__' }] }] },
      ],
      decisions: [{ id: 'd', cooldown_days: -1, visible: { decision_taken: 'x' } }],
    })
    expect(codes(inspectScript(bad)).sort()).toEqual(
      [
        'decisions.0.cooldown_days badNumber',
        'decisions.0.visible.decision_taken noDecision',
        'events.0.chance badNumber',
        'events.0.check badCheck',
        'events.1 duplicateId',
        'events.2.options.0.effects.0.fire_event noEvent',
        'events.2.options.0.effects.1.set_flag reservedName',
        'events.2.trigger.all.0.event_fired noEvent',
        'events.2.trigger.all.1.date_before badDate',
        'variables.constructor reservedName',
        'variables.n badNumber',
      ].sort(),
    )
    expect(inspectScript(bad).every((x) => x.level === 'warning')).toBe(true)
  })
  it('숨은 이벤트가 도는 길을 찾고, 너무 많은 항목은 막는다', () => {
    const ev = (id: string, to?: string) => ({ id, hidden: true, ...(to ? { immediate: [{ fire_event: to }] } : {}) })
    expect(inspectScript(script({ events: [ev('a', 'b'), ev('b', 'c'), ev('c', 'a'), ev('z', 'a')] }))[0]).toMatchObject({ code: 'hiddenLoop' })
    expect(inspectScript(script({ events: [ev('a', 'b'), ev('b', 'c'), ev('c')] }))).toEqual([])
    const many = { events: Array.from({ length: MAX_ENTRIES + 1 }, (_, i) => ({ id: String(i) })) }
    expect(inspectScript(script(many))).toMatchObject([{ code: 'tooMany', level: 'error' }])
    // 긴 사슬에서도 되부르지 않는다
    const long = new Map(Array.from({ length: 20000 }, (_, i) => [String(i), new Set([String(i + 1)])]))
    expect(findLoop(long)).toBeNull()
  })
  it('어떤 값이 와도 멈추지 않는다', () => {
    for (const v of [null, 1, 'x', [], {}, script({ events: 'x', decisions: [null, 1, { id: {} }], variables: [] }), script({ events: [{ id: 'a', trigger: { fire_event: [] } }] })])
      expect(() => inspectScript(v)).not.toThrow()
  })
})

describe('언어 팩', () => {
  it('없는 자리 · 모르는 키 · 읽지 못한 글자 · 빠진 번역을 센다', () => {
    const source = { a: '{n}개', b: '가', c: '나', d: { other: '{count}' } }
    const out = inspectLanguage({ a: '{m} items', b: 3, old: 'x', d: { one: '1', other: '{count}' } }, source)
    expect(out.map((x) => [x.code, x.values?.n])).toEqual([['langSlots', 1], ['langUnread', 1], ['langUnknown', 1], ['langMissing', 2]])
    expect(inspectLanguage({ a: '{n}', b: 'b', c: 'c', d: 'd' }, source)).toEqual([])
  })
})

describe('시나리오 · 챌린지가 필요로 하는 것', () => {
  const env = (mods: [string, string, boolean][], content: string[] = []) => ({
    gameVersion: '1.7.9',
    mods: new Map(mods.map(([id, version, on]) => [id, { name: id.toUpperCase(), version, on }])),
    hasContent: (id: string) => content.includes(id),
  })
  const file = {
    gameVersion: '>=1.8',
    dependencies: [{ id: 'm.one', version: '>=2' }],
    requiresContent: ['dlc.map'],
    era: { ages: [{ id: 'x', content: 'dlc.age' }] },
    starts: [{ id: 's', state: { contentUse: { v: 1, mods: [{ id: 'm.two', version: '1', name: '둘' }], content: [{ id: 'dlc.law', dlc: 'd', name: {} }] } } }],
  }
  it('적은 것과 시작 세이브 · 시대 자료에서 찾은 것을 모은다', () => {
    const { needs, issues } = contentNeeds(file)
    expect(issues).toEqual([])
    expect(needs.mods.map((m) => m.id)).toEqual(['m.one', 'm.two'])
    expect(needs.content.sort()).toEqual(['dlc.law', 'dlc.map'].concat(needs.content.includes('dlc.age') ? ['dlc.age'] : []).sort())
    expect(contentNeeds(file, { id: 'other' }).needs.mods.map((m) => m.id)).toEqual(['m.one'])
  })
  it('빠진 것만 이유와 함께 준다', () => {
    const { needs } = contentNeeds({ ...file, era: undefined })
    expect(unmetNeeds(needs, env([['m.one', '1.0', true], ['m.two', '1', false]])).map((x) => x.code)).toEqual(['game-version', 'dependency-version', 'dependency-off', 'content', 'content'])
    expect(unmetNeeds({ ...needs, gameVersion: '' }, env([['m.one', '2.1', true], ['m.two', '9', true]], ['dlc.map', 'dlc.law']))).toEqual([])
    expect(unmetNeeds(contentNeeds({}).needs, env([]))).toEqual([])
  })
  it('읽을 수 없는 칸은 알리고 나머지는 쓴다', () => {
    const r = contentNeeds({ gameVersion: 5, dependencies: ['ok.mod', 7] })
    expect(r.issues.map((x) => 'field' in x && x.field)).toEqual(['gameVersion', 'dependencies'])
    expect(r.needs.mods.map((m) => m.id)).toEqual(['ok.mod'])
  })
})

describe('넣은 모드의 목록', () => {
  const list = JSON.stringify([{ data: script({ version: '2' }) }, null])
  it('깨진 기록은 옮겨 두고, 옮기지 못하면 덮어쓰지 말라고 한다', () => {
    expect(readImported(store({})).list).toEqual([])
    expect(readImported(store({ [IMPORTED_KEY]: list })).list).toHaveLength(1)
    const s = store({ [IMPORTED_KEY]: '[{"data":' })
    expect(readImported(s)).toEqual({ list: [], broken: true, kept: true })
    expect(s.m.get('hemiQuarantine:' + IMPORTED_KEY)).toBe('[{"data":')
    expect(readImported(store({ [IMPORTED_KEY]: '{}' }, true))).toMatchObject({ broken: true, kept: false })
  })
  it('앱 · 파일 · 다른 종류의 모드를 켠 상태와 함께 모은다', () => {
    const found = installedMods(
      { modScripts: [{ data: script({ id: 'c.d' }), item: {} }], modItems: [{ meta: { id: 'look', name: '테마', version: '1' }, status: 'off' }] },
      store({ [IMPORTED_KEY]: list, [OFF_KEY]: '["a.b"]' }),
    )
    expect([...found].map(([id, m]) => [id, m.on])).toEqual([['c.d', true], ['a.b', false], ['look', false]])
    expect(installedMods(null, store({ [OFF_KEY]: '{' })).size).toBe(0)
  })
})

describe('버전 변경', () => {
  it('예전 버전으로 돌아간 것과 첫 번호가 오른 것을 가린다', () => {
    expect([['1.2', '1.3'], ['1.3', '1.2'], ['1.9', '2.0'], ['봄', '여름'], ['2.0', '1.9']].map(([a, b]) => versionChange(a, b))).toEqual(['newer', 'older', 'major', 'other', 'older'])
    const use = { v: 1 as const, mods: [{ id: 'm', version: '2', name: 'M' }] }
    expect(compareUse(use, new Map([['m', { version: '1', active: true }]]))).toMatchObject([{ kind: 'version', change: 'older', current: '1' }])
  })
})

describe('지도 도형', () => {
  const at = (tag: string, attrs: object) => shapeProblem({ tag, attrs })
  it('그려지는 도형은 지나치고, 그려지지 않는 것만 알린다', () => {
    expect([
      at('path', { d: 'M0 0L9 0L9 9Z' }), at('path', { d: 'm0,0h5v5z' }), at('path', { d: 'M0 0a5 5 0 1010 0z' }), at('path', { d: 'M1e1-2L.5.5 3-4z' }),
      at('polygon', { points: '0,0 5,0 5,5' }), at('rect', { width: 2, height: 3 }), at('ns0:circle', { r: '4' }),
    ]).toEqual(Array(7).fill(null))
    expect([at('path', {}), at('path', { d: 'M0 0L5 5' }), at('polygon', { points: '1,1 1,1 2,2' }), at('rect', { width: 0, height: 3 })]).toEqual(Array(4).fill('flatShape'))
    expect([at('path', { d: 'M0 0L5' }), at('path', { d: 'M0 NaNL5 5' }), at('path', { d: 'L0 0' }), at('polygon', { points: '1,2 3' }), at('circle', { r: 'x' })]).toEqual(Array(5).fill('oddShape'))
  })
  it('인구가 이상한 구역은 열되 알린다', () => {
    const map = { district: { mapMode: 'svg', svgMap: { shapes: [{ key: 'a', tag: 'path', attrs: { d: 'M0 0H5V5Z' } }] }, population: { house: { a: -3 } } } }
    expect(inspectMap(map)).toMatchObject([{ code: 'badPopulation', level: 'warning' }])
  })
})
