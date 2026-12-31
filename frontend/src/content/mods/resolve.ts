import { satisfies, type MetaIssue, type ModMeta, type ModRef } from './manifest'

export type ModIssue =
  | MetaIssue
  | { code: 'game-version'; range: string; current: string }
  | { code: 'dependency-missing'; id: string; range: string }
  | { code: 'dependency-off'; id: string; name: string }
  | { code: 'dependency-blocked'; id: string; name: string }
  | {
      code: 'dependency-version'
      id: string
      name: string
      range: string
      current: string
    }
  | { code: 'cycle'; ids: string[] }
  | { code: 'conflict'; id: string; name: string }
  | { code: 'content'; id: string }
  | { code: 'duplicate-id'; id: string }

export type ModStatus = 'active' | 'off' | 'blocked'
export type ResolveInput = {
  meta: ModMeta
  /** 모드 정보를 읽을 때 나온 문제. 하나라도 있으면 켜지 않는다. */
  issues?: ModIssue[]
}
export type ResolvedMod = {
  id: string
  status: ModStatus
  issues: ModIssue[]
}
export type ResolveOptions = {
  /** 사용자가 정한 순서. 없는 모드는 찾은 순서대로 뒤에 온다. */
  order?: readonly string[]
  off?: ReadonlySet<string>
  /** 비어 있으면 지원 게임 버전을 검사하지 않는다. */
  gameVersion?: string
  /** 모드가 쓰는 DLC 콘텐츠를 지금 쓸 수 있는지. 모드는 소유권을 바꿀 수 없다. */
  hasContent?: (id: string) => boolean
}

/** 사용자 순서를 먼저, 나머지는 찾은 순서 그대로. */
export function sortByOrder(
  ids: readonly string[],
  order: readonly string[] = [],
) {
  const known = new Set(ids)
  const first = [...new Set(order)].filter((id) => known.has(id))
  const placed = new Set(first)
  return [...first, ...ids.filter((id) => !placed.has(id))]
}

/** 서로를 필요로 하는 묶음 안에 있는 모드만 돌려준다. 그 묶음에 기대기만 하는 모드는 포함하지 않는다. */
function cycleOf(id: string, needs: (id: string) => string[]): string[] {
  const reach = (from: string) => {
    const seen = new Set<string>()
    const todo = needs(from)
    while (todo.length) {
      const next = todo.pop() as string
      if (seen.has(next)) continue
      seen.add(next)
      todo.push(...needs(next))
    }
    return seen
  }
  const mine = reach(id)
  return mine.has(id) ? [...mine].filter((x) => reach(x).has(id)).sort() : []
}

/**
 * 켤 모드와 불러올 순서를 정한다. 문제가 있는 모드와 그 모드가 꼭 필요한 모드만 빠지고 나머지는 그대로 켜진다.
 * 같은 입력에는 항상 같은 결과가 나온다.
 */
export function resolveMods(
  list: readonly ResolveInput[],
  { order, off = new Set(), gameVersion = '', hasContent = () => false }: ResolveOptions = {},
): { mods: ResolvedMod[]; active: string[] } {
  const byId = new Map(list.map((m) => [m.meta.id, m]))
  const ids = sortByOrder([...byId.keys()], order)
  const issues = new Map<string, ModIssue[]>(
    ids.map((id) => [id, [...(byId.get(id)?.issues ?? [])]]),
  )
  const meta = (id: string) => (byId.get(id) as ResolveInput).meta
  const note = (id: string, issue: ModIssue) =>
    (issues.get(id) as ModIssue[]).push(issue)
  const on = ids.filter((id) => !off.has(id))
  const isOn = new Set(on)
  const needs = (id: string) =>
    meta(id)
      .dependencies.map((d) => d.id)
      .filter((d) => isOn.has(d))

  // 필요한 모드가 먼저. loadAfter는 순서만 부탁하는 것이라 서로 엇갈리면 무시한다.
  const queue: string[] = []
  const left = new Set(on)
  const waiting = (deps: string[]) => deps.some((d) => left.has(d))
  while (left.size) {
    const ready = [...left].filter((id) => !waiting(needs(id)))
    const next =
      ready.find((id) => !waiting(meta(id).loadAfter)) ??
      ready[0] ??
      ([...left][0] as string)
    left.delete(next)
    queue.push(next)
  }

  const active: string[] = []
  const isActive = new Set<string>()
  const clash = (a: ModMeta, b: ModMeta) => {
    const names = (refs: ModRef[], other: ModMeta) =>
      refs.some(
        (r) => r.id === other.id && satisfies(other.version, r.range),
      )
    return names(a.conflicts, b) || names(b.conflicts, a)
  }
  for (const id of queue) {
    const m = meta(id)
    if (gameVersion && !satisfies(gameVersion, m.gameVersion))
      note(id, {
        code: 'game-version',
        range: m.gameVersion,
        current: gameVersion,
      })
    for (const c of m.requiresContent)
      if (!hasContent(c)) note(id, { code: 'content', id: c })
    const cycle = cycleOf(id, needs)
    if (cycle.length) note(id, { code: 'cycle', ids: cycle })
    for (const dep of m.dependencies) {
      if (!byId.has(dep.id)) {
        note(id, { code: 'dependency-missing', id: dep.id, range: dep.range })
        continue
      }
      const target = meta(dep.id)
      const ref = { id: dep.id, name: target.name }
      if (!isOn.has(dep.id)) note(id, { code: 'dependency-off', ...ref })
      else if (!satisfies(target.version, dep.range))
        note(id, {
          code: 'dependency-version',
          ...ref,
          range: dep.range,
          current: target.version,
        })
      else if (!isActive.has(dep.id) && !cycle.includes(dep.id))
        note(id, { code: 'dependency-blocked', ...ref })
    }
    if ((issues.get(id) as ModIssue[]).length) continue
    // 먼저 불러온 모드가 남는다. 순서를 바꾸면 남길 모드를 고를 수 있다.
    for (const other of active)
      if (clash(m, meta(other)))
        note(id, { code: 'conflict', id: other, name: meta(other).name })
    if ((issues.get(id) as ModIssue[]).length) continue
    active.push(id)
    isActive.add(id)
  }
  return {
    active,
    mods: ids.map((id) => ({
      id,
      status: !isOn.has(id) ? 'off' : isActive.has(id) ? 'active' : 'blocked',
      issues: isOn.has(id) ? (issues.get(id) as ModIssue[]) : [],
    })),
  }
}

/** 이유를 번역문(mods.issue.*)에 넣을 값. */
export function issueVars({ code, ...issue }: ModIssue) {
  const v: Record<string, string> = {}
  for (const [key, value] of Object.entries(issue))
    v[key] = Array.isArray(value) ? value.join(', ') : String(value)
  if (code === 'dependency-missing')
    v.range = v.range && v.range !== '*' ? ` (${v.range})` : ''
  if (v.current === '') v.current = '?'
  return v
}

/** 모드 하나를 한 칸 위 · 아래로 옮긴 전체 순서. */
export function moveMod(
  ids: readonly string[],
  order: readonly string[],
  id: string,
  step: -1 | 1,
) {
  const next = sortByOrder(ids, order)
  const from = next.indexOf(id)
  const to = from + step
  if (from < 0 || to < 0 || to >= next.length) return next
  ;[next[from], next[to]] = [next[to], next[from]]
  return next
}
