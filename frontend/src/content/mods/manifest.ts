import { parseRange, parseVersion } from '../version'

/** 다른 모드를 가리키는 자리. range가 비어 있으면 모든 버전. */
export type ModRef = { id: string; range: string }
export type ModMeta = {
  id: string
  name: string
  description: string
  author: string
  version: string
  gameVersion: string
  dependencies: ModRef[]
  conflicts: ModRef[]
  loadAfter: string[]
  /** 이 모드가 쓰는 게임 콘텐츠 (DLC 콘텐츠 id) */
  requiresContent: string[]
}
export type MetaIssue =
  | { code: 'bad-id' }
  | { code: 'reserved-id'; id: string }
  | { code: 'bad-field'; field: string; value: string }

const ID = /^[a-z0-9_.-]{1,64}$/i
// 시나리오 · 챌린지 · 기본 게임이 쓰는 이름. 외부 모드가 먼저 차지하면 그 자료를 가린다.
const RESERVED = /^(?:campaign|challenge|hemicycle|builtin|dlc)\./i
const MAX_REFS = 100

export const validModId = (id: unknown): id is string =>
  typeof id === 'string' &&
  ID.test(id) &&
  // 모드별 저장 칸은 id를 객체 열쇠로 쓴다. "__proto__"나 "constructor"가 열쇠가 되면 공용 객체가 바뀐다.
  !(id in Object.prototype)

export const reservedModId = (id: string) => RESERVED.test(id)

const isObject = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === 'object' && !Array.isArray(v)
const text = (v: unknown, max: number) =>
  typeof v === 'string' || typeof v === 'number' ? String(v).slice(0, max) : ''

function shown(value: unknown): string {
  try {
    return (JSON.stringify(value) ?? String(value)).slice(0, 80)
  } catch {
    return '?'
  }
}

/** ["a", { "id": "b", "version": ">=1.2" }] 또는 { "a": "*", "b": ">=1.2" } */
function readRefs(value: unknown, field: string, issues: MetaIssue[]) {
  const refs: ModRef[] = []
  if (value == null) return refs
  const bad = (v: unknown) =>
    issues.push({ code: 'bad-field', field, value: shown(v) })
  const list: unknown[] | null = Array.isArray(value)
    ? value
    : isObject(value)
      ? Object.entries(value).map(([id, version]) => ({ id, version }))
      : null
  if (!list || list.length > MAX_REFS) {
    bad(value)
    return refs
  }
  for (const item of list) {
    const ref = typeof item === 'string' ? { id: item } : item
    if (!isObject(ref) || !validModId(ref.id)) {
      bad(item)
      continue
    }
    const range = ref.version == null ? '' : ref.version
    if (typeof range !== 'string' || !parseRange(range)) {
      bad(item)
      continue
    }
    if (!refs.some((r) => r.id === ref.id && r.range === range))
      refs.push({ id: ref.id, range: range.trim() })
  }
  return refs
}

/** 지원 게임 버전 · 꼭 필요한 모드 · DLC 콘텐츠. 시나리오와 챌린지도 같은 칸을 쓴다 (../files/needs.ts) */
export function readRequirements(
  pick: (key: string) => unknown,
  issues: MetaIssue[],
) {
  const value = pick('gameVersion')
  const range = value == null ? '' : value
  const ok = typeof range === 'string' && !!parseRange(range)
  if (!ok)
    issues.push({ code: 'bad-field', field: 'gameVersion', value: shown(value) })
  return {
    gameVersion: ok ? range.trim() : '',
    dependencies: readRefs(pick('dependencies'), 'dependencies', issues),
    requiresContent: readRefs(pick('requiresContent'), 'requiresContent', issues),
  }
}

/**
 * 모드 정보를 읽는다. 모드 파일(data)에 적은 값이 hemicycle-item.json(item)보다 앞선다.
 * 새 칸이 없는 예전 모드는 의존성 · 충돌 · 지원 버전이 없는 모드로 읽힌다.
 */
export function readModMeta(
  data: unknown,
  item?: unknown,
  { trusted = false }: { trusted?: boolean } = {},
): { meta: ModMeta | null; issues: MetaIssue[] } {
  const issues: MetaIssue[] = []
  const d = isObject(data) ? data : {}
  const m = isObject(item) ? item : {}
  const pick = (key: string) => d[key] ?? m[key]
  const id = text(pick('id'), 200).trim()
  if (!validModId(id)) return { meta: null, issues: [{ code: 'bad-id' }] }
  if (!trusted && reservedModId(id))
    return { meta: null, issues: [{ code: 'reserved-id', id }] }
  const needs = readRequirements(pick, issues)
  const refs = (list: ModRef[]) => list.filter((r) => r.id !== id)
  return {
    meta: {
      id,
      name: text(pick('name') ?? m.title, 120).trim() || id,
      description: text(pick('description') ?? d.desc, 4000),
      author: text(pick('author'), 120),
      version: text(pick('version'), 40).trim(),
      gameVersion: needs.gameVersion,
      dependencies: refs(needs.dependencies),
      conflicts: refs(readRefs(pick('conflicts'), 'conflicts', issues)),
      loadAfter: refs(readRefs(pick('loadAfter'), 'loadAfter', issues)).map((r) => r.id),
      requiresContent: refs(needs.requiresContent).map((r) => r.id),
    },
    issues,
  }
}

/** 버전을 적지 않은 모드는 범위를 요구하는 자리에 맞지 않는다. */
export function satisfies(version: string, range: string) {
  if (!range || range === '*') return true
  const v = parseVersion(version)
  const test = parseRange(range)
  return !!v && !!test && test(v)
}
