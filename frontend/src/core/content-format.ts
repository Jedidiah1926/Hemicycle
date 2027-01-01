// 사용자 제작 콘텐츠 파일의 공통 규칙: 종류 알아보기, 형식 번호, 읽기 오류의 위치, 구조 검사, 모르는 칸 보존.
// 화면 글자는 만들지 않는다. code와 values만 돌려주고 화면이 번역한다 (lang/*.js의 maker.content.<code>).
// 시나리오의 조건 · 효과 검사는 js/campaign-tools.js가 한다. 여기서는 되풀이하지 않는다.
import { fatalIssues } from './save-guard'

type Row = Record<string, unknown>
export type ContentKind = 'save' | 'campaign' | 'challenge' | 'map' | 'mapProject' | 'world' | 'script' | 'theme' | 'language'
export type Values = Record<string, string | number>
export type ContentIssue = { path: string; code: string; level: 'error' | 'warning'; values?: Values }
export type ReadResult =
  | { ok: true; kind: ContentKind; value: Row; version: number }
  | { ok: false; code: string; values: Values }

const isRow = (v: unknown): v is Row => !!v && typeof v === 'object' && !Array.isArray(v)
const CHAMBERS = ['house', 'senate', 'third'] as const

/** format 이름 → 종류와 이 게임이 읽는 가장 새 번호. 예전 이름(legacy)도 계속 읽는다 */
const FORMATS: Record<string, { kind: ContentKind; latest: number }> = {
  'hemicycle-campaign': { kind: 'campaign', latest: 1 },
  'hemicycle-challenge': { kind: 'challenge', latest: 1 },
  'hemicycle-scenario': { kind: 'challenge', latest: 1 }, // 챌린지의 첫 이름
  'hemicycle-districts': { kind: 'map', latest: 1 }, // 번호를 version 칸에 적는다
  'hemicycle-map-project': { kind: 'mapProject', latest: 1 },
  'hemicycle-world': { kind: 'world', latest: 1 }, // 세계 메이커의 작업 파일 (src/core/worldforge/project.ts)
  'hemicycle-script': { kind: 'script', latest: 1 },
  'hemicycle-theme': { kind: 'theme', latest: 1 },
  'hemicycle-lang': { kind: 'language', latest: 2 },
  'dno-lang-pack': { kind: 'language', latest: 2 },
}

/** 파일의 종류와 형식 번호. 모르는 파일은 null */
export function identify(value: unknown): { kind: ContentKind; version: number; newer: boolean } | null {
  if (!isRow(value)) return null
  if (typeof value.format === 'string') {
    const [, name, tail] = /^([a-z-]+)(?:@(\d+))?$/.exec(value.format) ?? []
    const known = name && Object.hasOwn(FORMATS, name) ? FORMATS[name] : undefined
    if (known) {
      const version = Number(tail ?? value.version ?? 1) || 1
      return { kind: known.kind, version, newer: version > known.latest }
    }
  }
  if (isRow(value.parliament) || (isRow(value.data) && Array.isArray(value.data.parties)))
    return { kind: 'save', version: isRow(value.meta) ? Number(value.meta.schema) || 0 : 0, newer: false }
  return null
}

/**
 * JSON이 깨진 자리. 줄과 칸은 1부터, 멀쩡하면 null.
 * 브라우저의 오류 글은 위치를 빼놓을 때가 있어 직접 훑는다 (되부르기 없이 — 깊게 겹친 파일도 멈추지 않게)
 */
export function jsonErrorAt(text: string): { line: number; column: number } | null {
  const token = /[ \t\n\r]*(?:([{}[\]:,])|("(?:[^"\\\u0000-\u001f]|\\(?:["\\/bfnrt]|u[\da-fA-F]{4}))*")|(-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null))/y
  const stack: string[] = []
  // 다음에 올 수 있는 것: value 값, first 값이나 ], key 이름, open 이름이나 }, colon, next 쉼표나 닫기, end
  let want: 'value' | 'first' | 'key' | 'open' | 'colon' | 'next' | 'end' = 'value'
  const space = /[ \t\n\r]*/y
  let at = 0
  for (;;) {
    token.lastIndex = at
    const m = token.exec(text)
    space.lastIndex = at
    space.exec(text)
    const start = space.lastIndex
    if (!m) {
      if (want === 'end' && start === text.length) return null
      at = start
      break
    }
    const [mark, string] = [m[1], m[2]]
    const top = stack[stack.length - 1]
    const isValue = want === 'value' || want === 'first'
    if ((mark === '{' || mark === '[') && isValue) {
      stack.push(mark)
      want = mark === '{' ? 'open' : 'first'
    } else if ((mark === '}' && top === '{' && (want === 'open' || want === 'next')) || (mark === ']' && top === '[' && (want === 'first' || want === 'next'))) {
      stack.pop()
      want = stack.length ? 'next' : 'end'
    } else if (mark === ',' && want === 'next') want = top === '{' ? 'key' : 'value'
    else if (mark === ':' && want === 'colon') want = 'value'
    else if (string && (want === 'key' || want === 'open')) want = 'colon'
    else if (!mark && isValue) want = stack.length ? 'next' : 'end'
    else {
      at = start
      break
    }
    at = token.lastIndex
  }
  const before = text.slice(0, at).split('\n')
  return { line: before.length, column: before[before.length - 1].length + 1 }
}

// 이 검사를 나눠 쓰는 화면들이 같은 글을 쓰도록 — 처음부터 있던 코드는 maker.content.*, 나중에 더한 것은 compat.*
const LATER = new Set([
  'tooBig', 'tooBigText', 'encoding', 'encodingLoaded', 'tooDeep', 'tooMany', 'flatShape', 'oddShape', 'badPopulation', 'reservedName', 'badNumber', 'badCheck', 'noEvent', 'noDecision', 'hiddenLoop',
  'langSlots', 'langUnread', 'langUnknown', 'langMissing', 'langTwice', 'langCode', 'langBuiltin', 'langName', 'langEmpty', 'langGone',
  'themeId', 'themeName', 'themeBase', 'themeColors', 'themeCss', 'themeTwice',
  'noFile', 'outside', 'notPreset', 'noFont', 'badFont', 'unknownType', 'typeMismatch', 'noContent', 'nested', 'looseFile', 'tooManyFiles', 'scanFailed', 'noPermission',
])
/** 오류 코드의 번역 키 */
export const messageKey = (code: string) => (LATER.has(code) ? 'compat.' : 'maker.content.') + code
/** 겹친 괄호의 한도. 게임의 파일은 20겹을 넘지 않는다. 조건을 되부르며 읽는 화면이 멈추지 않게 한다 */
export const MAX_DEPTH = 200
export function tooDeep(value: unknown, max = MAX_DEPTH): boolean {
  let level: unknown[] = [value]
  for (let depth = 0; level.length; depth++) {
    if (depth > max) return true
    const next: unknown[] = []
    for (const v of level) if (v && typeof v === 'object') for (const k in v) { const x = (v as Row)[k]; if (x && typeof x === 'object') next.push(x) }
    level = next
  }
  return false
}
/** 파일 글자 → 내용. expected에 없는 종류, 더 새 형식, 깨진 JSON은 까닭과 함께 거절한다 */
export function readContent(text: string, expected: ContentKind[]): ReadResult {
  const no = (code: string, values: Values = {}): ReadResult => ({ ok: false, code, values })
  const source = text.replace(/^\uFEFF/, '')
  if (!source.trim()) return no('empty')
  let value: unknown
  try {
    value = JSON.parse(source)
  } catch {
    return no('json', jsonErrorAt(source) ?? { line: 1, column: 1 })
  }
  if (!isRow(value)) return no('unknown')
  if (value.__hemiFiles) return no('folder')
  const found = identify(value)
  if (!found) return no('unknown')
  if (tooDeep(value)) return no('tooDeep', { max: MAX_DEPTH })
  if (!expected.includes(found.kind)) return no('wrongKind', { kind: found.kind })
  // 지도는 형식 번호와 상관없이 읽어 왔고, 세이브는 save-guard가 알린다
  if (found.newer && found.kind !== 'map') return no('newer', { version: found.version })
  if (found.kind === 'save' && fatalIssues(value).length) return no('saveBroken', { path: fatalIssues(value)[0].path })
  return { ok: true, kind: found.kind, value, version: found.version }
}

// ---- 구조: 편집기가 그리다 멈추게 하는 모양만 ----
const LISTS: Partial<Record<ContentKind, string[]>> = {
  campaign: ['starts', 'focus', 'crises', 'endings', 'events', 'decisions', 'articles', 'resources', 'facilities', 'tech', 'units', 'trades'],
  challenge: ['goals', 'failures', 'events', 'decisions', 'scripts'],
}
// 항목 안의 목록. '*'는 글자 목록, 나머지는 객체 목록
const INNER: Record<string, string[]> = {
  focus: ['prereq*', 'any*', 'exclusive*', 'effects'],
  tech: ['prereq*', 'any*', 'exclusive*', 'effects'],
  events: ['options', 'immediate', 'effects'],
  decisions: ['effects'],
  options: ['effects'],
  crises: ['meters', 'missions', 'outcomes', 'events', 'decisions', 'onStart'],
  missions: ['success', 'fail'],
  outcomes: ['effects'],
}

/** 열어서 고칠 수도 없는 곳 — 있으면 파일을 열지 않는다 (없는 칸은 문제가 아니다) */
export function structureIssues(kind: ContentKind, value: unknown): ContentIssue[] {
  const out: ContentIssue[] = []
  if (!isRow(value)) return [{ path: '', code: 'unknown', level: 'error' }]
  const list = (owner: Row, spec: string, base: string) => {
    const strings = spec.endsWith('*')
    const key = strings ? spec.slice(0, -1) : spec
    const v = owner[key]
    const path = base ? `${base}.${key}` : key
    if (v == null) return
    if (!Array.isArray(v)) {
      out.push({ path, code: 'notList', level: 'error' })
      return
    }
    v.forEach((item: unknown, i) => {
      if (strings ? typeof item !== 'string' : !isRow(item)) out.push({ path: `${path}.${i}`, code: 'badItem', level: 'error' })
      else if (isRow(item)) for (const inner of INNER[key] ?? []) list(item, inner, `${path}.${i}`)
    })
  }
  for (const key of LISTS[kind] ?? []) list(value, key, '')
  if (value.variables != null && !isRow(value.variables)) out.push({ path: 'variables', code: 'notObject', level: 'error' })
  if (kind === 'challenge' && value.start != null && !isRow(value.start)) out.push({ path: 'start', code: 'notObject', level: 'error' })
  return out
}

/** 게임이 읽는 날짜 모양(YYYY, YYYY-MM, YYYY-MM-DD, 앞의 -는 기원전). odd: 실제 달력에는 없는 날(직접 만든 달력에는 있을 수 있다) */
export function dateShape(text: string): 'ok' | 'odd' | 'bad' {
  const m = /^-?\d{1,5}(?:-(\d{1,2}))?(?:-(\d{1,2}))?$/.exec(text.trim())
  if (!m) return 'bad'
  const month = Number(m[1] ?? 1)
  const day = Number(m[2] ?? 1)
  return day >= 1 && day <= ([31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1] ?? 0) ? 'ok' : 'odd'
}

/** 챌린지에만 있는 칸: 꼭 필요한 칸 · 겹치는 ID · 마감일 · 읽지 못한 조건 */
export function inspectChallenge(value: unknown): ContentIssue[] {
  const out = structureIssues('challenge', value)
  if (out.length || !isRow(value)) return out
  const d = value
  const text = (v: unknown) => typeof v === 'string' && v.trim() !== ''
  if (!text(d.title)) out.push({ path: 'title', code: 'noTitle', level: 'warning' })
  const start = isRow(d.start) ? d.start : {}
  if (start.kind === 'save') {
    if (!isRow(start.state)) out.push({ path: 'start', code: 'noStartSave', level: 'error' })
    else if (fatalIssues(start.state).length) out.push({ path: 'start', code: 'saveBroken', level: 'error', values: { path: fatalIssues(start.state)[0].path } })
  } else if (!text(start.preset)) out.push({ path: 'start', code: 'noStart', level: 'error' })
  const deadline = d.deadline == null ? '' : String(d.deadline)
  const date = deadline.trim() ? dateShape(deadline) : 'ok'
  if (date !== 'ok') out.push({ path: 'deadline', code: date === 'bad' ? 'badDate' : 'oddDate', level: date === 'bad' ? 'error' : 'warning', values: { value: deadline } })
  if (d.surviveToDeadline && !deadline.trim()) out.push({ path: 'deadline', code: 'noDeadline', level: 'error' })
  const goals = rows(d.goals)
  if (!goals.length) out.push({ path: 'goals', code: 'noGoals', level: 'warning' })
  for (const key of ['goals', 'failures']) {
    const first = new Map<string, number>()
    rows(d[key]).forEach((g, i) => {
      const id = String(g.id ?? '')
      if (id && first.has(id)) out.push({ path: `${key}.${i}`, code: 'duplicateId', level: 'error', values: { id, n: (first.get(id) ?? 0) + 1 } })
      else if (id) first.set(id, i)
      if (g.condition == null) out.push({ path: `${key}.${i}`, code: 'badCondition', level: 'error' })
      else if (isRow(g.condition) && !Object.keys(g.condition).length) out.push({ path: `${key}.${i}`, code: 'emptyCondition', level: 'warning' })
    })
  }
  return out
}

/** 지역구 프리셋(.hemimap): 모양 · 키 · 의석 · 권역 참조. 칸(그리드) 방식도 정상이다 */
export function inspectMap(value: unknown): ContentIssue[] {
  if (!isRow(value) || !isRow(value.district)) return [{ path: 'district', code: 'noDistrict', level: 'error' }]
  const out: ContentIssue[] = []
  const d = value.district
  const keys = new Set<string>()
  if (d.mapMode === 'svg' || isRow(d.svgMap)) {
    const map = isRow(d.svgMap) ? d.svgMap : {}
    if (!Array.isArray(map.shapes) || !map.shapes.length) return [{ path: 'district.svgMap.shapes', code: 'noShapes', level: 'error' }]
    const first = new Map<string, number>()
    map.shapes.forEach((s: unknown, i) => {
      const path = `district.svgMap.shapes.${i}`
      const key = isRow(s) && (typeof s.key === 'string' || typeof s.key === 'number') ? String(s.key) : ''
      if (!isRow(s) || !key.trim()) out.push({ path, code: 'noKey', level: 'error', values: { n: i + 1 } })
      else if (first.has(key)) out.push({ path, code: 'duplicateKey', level: 'error', values: { id: key, n: (first.get(key) ?? 0) + 1, m: i + 1 } })
      else if (s.attrs != null && !isRow(s.attrs)) out.push({ path: `${path}.attrs`, code: 'badShape', level: 'error', values: { id: key } })
      else {
        const why = shapeProblem(s)
        if (why) out.push({ path: `${path}.attrs`, code: why, level: 'warning', values: { id: key } })
      }
      first.set(key, first.get(key) ?? i)
      keys.add(key)
    })
    if (map.viewBox != null) {
      const box = String(map.viewBox).trim().split(/[\s,]+/).map(Number)
      if (box.length !== 4 || !box.every(Number.isFinite) || box[2] <= 0 || box[3] <= 0) out.push({ path: 'district.svgMap.viewBox', code: 'badViewBox', level: 'error' })
    }
  } else {
    const grid = isRow(d.grid) ? d.grid : {}
    for (const c of CHAMBERS) for (const k of Object.keys(isRow(grid[c]) ? (grid[c] as Row) : {})) keys.add(k)
    if (!keys.size) return [{ path: 'district.grid', code: 'noShapes', level: 'error' }]
  }
  for (const [key, seats] of Object.entries(isRow(d.seatCounts) ? d.seatCounts : {}))
    for (const c of CHAMBERS) {
      const n = isRow(seats) ? seats[c] : undefined
      if (n != null && !(typeof n === 'number' && Number.isInteger(n) && n >= 0)) out.push({ path: `district.seatCounts.${key}.${c}`, code: 'badSeats', level: 'error', values: { id: key } })
    }
  const people = isRow(d.population) ? d.population : {}
  for (const c of CHAMBERS)
    for (const [key, n] of Object.entries(isRow(people[c]) ? (people[c] as Row) : {}))
      if (n != null && n !== '' && !(Number.isFinite(Number(n)) && Number(n) >= 0)) out.push({ path: `district.population.${c}.${key}`, code: 'badPopulation', level: 'warning', values: { id: key } })
  const regions = isRow(value.regions) ? value.regions : {}
  for (const c of CHAMBERS) {
    const known = new Set(rows(isRow(regions.regions) ? regions.regions[c] : []).map((r) => String(r.id)))
    const map = isRow(regions.districtRegionMap) ? regions.districtRegionMap[c] : {}
    for (const [key, id] of Object.entries(isRow(map) ? map : {}))
      if (id != null && id !== '' && !known.has(String(id))) out.push({ path: `regions.districtRegionMap.${c}.${key}`, code: 'missingRegion', level: 'warning', values: { id: key, region: String(id) } })
  }
  return out
}

const rows = (v: unknown): Row[] => (Array.isArray(v) ? v.filter(isRow) : [])

// ---- 모르는 칸 보존 ----
/** from에만 있고 게임이 모르는 칸. 아는 칸(known)은 지웠을 수 있으므로 되살리지 않는다 */
function unknownFields(from: unknown, known: string[]): Row {
  if (!isRow(from)) return {}
  return Object.fromEntries(Object.entries(from).filter(([k]) => !known.includes(k) && k !== '__proto__'))
}

const DISTRICT = ['mapMode', 'view', 'grid', 'names', 'abbr', 'population', 'order', 'seatCounts', 'svgMap', 'svgSplit', 'svgMaps']
const SVG = ['viewBox', 'strokeColor', 'abbrStrokeColor', 'strokeMode', 'strokeRel', 'abbrStrokeMode', 'abbrStrokeRel', 'shapes']

/** 맵 메이커가 새로 만든 .hemimap에, 열었던 파일의 모르는 칸을 이어 담는다. 남아 있는 구역의 것만 */
export function keepMapExtras<T extends Row>(opened: unknown, next: T): T {
  if (!isRow(opened)) return next
  const was = isRow(opened.district) ? opened.district : {}
  const now = isRow(next.district) ? next.district : {}
  const oldSvg = isRow(was.svgMap) ? was.svgMap : {}
  const svg = isRow(now.svgMap) ? now.svgMap : {}
  const extras = new Map(rows(oldSvg.shapes).map((s) => [String(s.key), unknownFields(s, ['key', 'tag', 'attrs'])]))
  return {
    ...unknownFields(opened, ['format', 'version', 'meta', 'district', 'regions', 'worldMap', 'economicRegions']),
    ...next,
    meta: { ...unknownFields(opened.meta, []), ...(isRow(next.meta) ? next.meta : {}) },
    district: {
      ...unknownFields(was, DISTRICT),
      ...now,
      svgMap: {
        ...unknownFields(oldSvg, SVG),
        ...svg,
        shapes: rows(svg.shapes).map((s) => ({ ...extras.get(String(s.key)), ...s })),
      },
    },
    regions: { ...unknownFields(opened.regions, ['regions', 'districtRegionMap']), ...(isRow(next.regions) ? next.regions : {}) },
  }
}

// ---- 맵 메이커 .jsx의 속성 글자 ----
// 꺾쇠가 그대로 들어가면 읽는 쪽이 그 도형을 통째로 놓친다. &는 예전 판도 바로 읽게 헷갈리는 자리에서만 바꾼다
export const toJsxAttr = (text: unknown): string =>
  String(text ?? '')
    .replace(/&(?=(?:amp|lt|gt|quot);)/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/`/g, '\\`')
export const fromJsxAttr = (text: string): string =>
  text
    .replace(/\\`/g, '`')
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')

// ---- 지도 도형 ----
export const SHAPE_TAGS = ['path', 'polygon', 'polyline', 'rect', 'circle', 'ellipse']
const SHAPE_ATTRS = new Set(['d', 'points', 'cx', 'cy', 'r', 'x', 'y', 'width', 'height', 'rx', 'ry', 'transform', 'fill-rule'])
/** 'ns0:path'처럼 이름 앞에 접두어가 붙은 예전 지도의 도형 이름도 읽는다 */
export const shapeTag = (tag: unknown): string => String(tag ?? 'path').replace(/^[\w-]+:/, '').toLowerCase()

/** 화면에 그려도 되는 것만: 아는 도형과 모양 속성. 모르는 도형은 빈 path가 된다 */
export function drawable(shape: { tag?: unknown; attrs?: unknown }): { tag: string; attrs: Record<string, string> } {
  const tag = shapeTag(shape.tag)
  if (!SHAPE_TAGS.includes(tag)) return { tag: 'path', attrs: {} }
  const attrs: Record<string, string> = {}
  for (const [k, v] of Object.entries(isRow(shape.attrs) ? shape.attrs : {}))
    if (SHAPE_ATTRS.has(k) && (typeof v === 'string' || typeof v === 'number')) attrs[k] = String(v)
  return { tag, attrs }
}
// 명령마다 필요한 숫자의 수
const ARITY: Record<string, number> = { M: 2, L: 2, T: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, A: 7, Z: 0 }
const NUMBER = /[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/g
/**
 * 그려지지 않거나 일부만 그려지는 도형: oddShape 읽을 수 없는 좌표, flatShape 넓이가 없음. 괜찮으면 null.
 * 예전부터 열리던 지도를 막지 않도록 부르는 쪽은 경고로만 쓴다
 */
export function shapeProblem(shape: { tag?: unknown; attrs?: unknown }): 'oddShape' | 'flatShape' | null {
  const a = isRow(shape.attrs) ? shape.attrs : {}
  const n = (k: string) => (a[k] == null || a[k] === '' ? 0 : Number(a[k]))
  const size = (...keys: string[]) => (keys.some((k) => !Number.isFinite(n(k)) || n(k) < 0) ? 'oddShape' : keys.some((k) => n(k) === 0) ? 'flatShape' : null)
  switch (shapeTag(shape.tag)) {
    case 'rect': return Number.isFinite(n('x')) && Number.isFinite(n('y')) ? size('width', 'height') : 'oddShape'
    case 'circle': return Number.isFinite(n('cx')) && Number.isFinite(n('cy')) ? size('r') : 'oddShape'
    case 'ellipse': return Number.isFinite(n('cx')) && Number.isFinite(n('cy')) ? size('rx', 'ry') : 'oddShape'
    case 'polygon':
    case 'polyline': {
      const text = String(a.points ?? '')
      const p = (text.match(NUMBER) ?? []).map(Number)
      if (p.length % 2 || text.replace(NUMBER, '').trim().replace(/[\s,]/g, '') || !p.every(Number.isFinite)) return 'oddShape'
      return new Set(Array.from({ length: p.length / 2 }, (_, i) => `${p[i * 2]},${p[i * 2 + 1]}`)).size < 3 ? 'flatShape' : null
    }
    case 'path': {
      const d = String(a.d ?? '').trim()
      if (!d) return 'flatShape'
      if (!/^[Mm]/.test(d) || /[^MmLlHhVvCcSsQqTtAaZz\d\s,.eE+-]/.test(d)) return 'oddShape'
      let points = 0
      for (const [, letter, rest] of d.matchAll(/([MmLlHhVvCcSsQqTtAaZz])([^MmLlHhVvCcSsQqTtAaZz]*)/g)) {
        const key = letter.toUpperCase()
        const need = ARITY[key]
        // 호(A)의 깃발은 숫자를 붙여 쓸 수 있어 수를 세지 않는다
        const nums = rest.match(NUMBER) ?? []
        if (nums.some((x) => !Number.isFinite(Number(x)))) return 'oddShape'
        if (key === 'A' ? !nums.length : need ? !nums.length || nums.length % need : nums.length) return 'oddShape'
        points += key === 'A' ? 2 : need ? nums.length / need : 0
      }
      return points < 3 ? 'flatShape' : null
    }
    default: return null
  }
}
