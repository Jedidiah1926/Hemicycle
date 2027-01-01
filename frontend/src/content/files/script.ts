// 스크립트 모드(hemicycle-script@1) 안쪽 검사. 모드 정보(id · 의존성)는 ../mods/manifest.ts, 시대 자료는 core/eras/validate.ts가 본다.
// 조건 · 효과 이름을 아는지는 기능마다 등록되는 것이라 실행할 때 안다 (frontend/screens/scriptmods.jsx).
import { dateShape, type ContentIssue, type Values } from '../../core/content-format'

type Row = Record<string, unknown>
const isRow = (v: unknown): v is Row => !!v && typeof v === 'object' && !Array.isArray(v)
const rows = (v: unknown): Row[] => (Array.isArray(v) ? v.filter(isRow) : [])
/** 모드 하나의 이벤트와 결정. 날짜를 넘길 때마다 모두 훑으므로 끝을 둔다 */
export const MAX_ENTRIES = 5000
/** 화면에는 앞의 것만 나온다 */
const MAX_ISSUES = 200
// 세이브의 저장 칸은 이 이름들을 객체 열쇠로 쓴다
const reserved = (name: string) => name in Object.prototype
const number = (v: unknown) => v !== '' && v != null && typeof v !== 'boolean' && Number.isFinite(Number(v))

/** error가 하나라도 있으면 모드를 켜지 않는다. 나머지는 켜고 알린다 */
export function inspectScript(data: unknown): ContentIssue[] {
  if (!isRow(data)) return [{ path: '', code: 'unknown', level: 'error' }]
  const out: ContentIssue[] = []
  const add = (path: string, code: string, values?: Values, level: ContentIssue['level'] = 'warning') => {
    if (out.length < MAX_ISSUES) out.push({ path, code, level, ...(values ? { values } : {}) })
  }
  const ids = { events: new Set<string>(), decisions: new Set<string>() }
  for (const key of ['events', 'decisions'] as const) {
    const list = data[key]
    if (list == null) continue
    if (!Array.isArray(list)) {
      add(key, 'notList')
      continue
    }
    if (list.length > MAX_ENTRIES) return [{ path: key, code: 'tooMany', level: 'error', values: { n: list.length, max: MAX_ENTRIES } }]
    const first = new Map<string, number>()
    list.forEach((item: unknown, i) => {
      if (!isRow(item) || item.id == null || item.id === '') return // 화면이 "id가 없어 건너뜀"으로 알린다
      const id = String(item.id)
      const path = `${key}.${i}`
      const before = first.get(id)
      if (reserved(id)) add(path, 'reservedName', { id })
      else if (before !== undefined) add(path, 'duplicateId', { id, n: before + 1 })
      else first.set(id, i)
      ids[key].add(id)
      for (const k of ['chance', 'cooldown_days'])
        if (item[k] != null && !(number(item[k]) && Number(item[k]) >= 0 && (k !== 'chance' || Number(item[k]) <= 100)))
          add(`${path}.${k}`, 'badNumber', { value: String(item[k]).slice(0, 40) })
      if (key === 'events' && item.check != null && !['date', 'election', 'world', 'any'].includes(String(item.check)))
        add(`${path}.check`, 'badCheck', { value: String(item.check).slice(0, 40) })
    })
  }
  if (data.variables != null && !isRow(data.variables)) add('variables', 'notObject')
  else
    for (const [name, v] of Object.entries(data.variables ?? {})) {
      if (reserved(name)) add(`variables.${name}`, 'reservedName', { id: name })
      else if (!number(v)) add(`variables.${name}`, 'badNumber', { value: String(v).slice(0, 40) })
    }

  // 조건과 효과가 가리키는 이름. 겹친 깊이는 readContent가 먼저 막으므로 되부르지 않고 훑는다
  const calls = new Map<string, Set<string>>() // 숨은 이벤트 → 바로 부르는 숨은 이벤트
  const hidden = new Set(rows(data.events).filter((e) => e.hidden).map((e) => String(e.id)))
  for (const key of ['events', 'decisions'] as const)
    (Array.isArray(data[key]) ? (data[key] as unknown[]) : []).forEach((item, i) => {
      if (!isRow(item)) return
      const todo: [unknown, string][] = [[item, `${key}.${i}`]]
      while (todo.length) {
        const [v, path] = todo.pop() as [unknown, string]
        if (!v || typeof v !== 'object') continue
        for (const [k, x] of Object.entries(v)) {
          const at = `${path}.${k}`
          if (k === 'fire_event') {
            const id = isRow(x) ? x.id : x
            if (typeof id === 'string' && !ids.events.has(id)) add(at, 'noEvent', { id })
            else if (key === 'events' && item.hidden && hidden.has(String(id))) {
              const from = String(item.id)
              calls.set(from, (calls.get(from) ?? new Set()).add(String(id)))
            }
          } else if (k === 'event_fired' && typeof x === 'string' && !ids.events.has(x)) add(at, 'noEvent', { id: x })
          else if (k === 'decision_taken' && typeof x === 'string' && !ids.decisions.has(x)) add(at, 'noDecision', { id: x })
          else if ((k === 'date_after' || k === 'date_before') && dateShape(String(x)) === 'bad') add(at, 'badDate', { value: String(x).slice(0, 40) })
          else if ((k === 'set_flag' || k === 'flag' || k === 'has_flag' || k === 'not_flag') && typeof x === 'string' && reserved(x)) add(at, 'reservedName', { id: x })
          todo.push([x, at])
        }
      }
    })
  const loop = findLoop(calls)
  if (loop) add('events', 'hiddenLoop', { ids: loop.join(' → ') })
  return out
}

/** 서로를 부르며 도는 길 하나. 없으면 null */
export function findLoop(edges: ReadonlyMap<string, ReadonlySet<string>>): string[] | null {
  const done = new Set<string>()
  for (const start of edges.keys()) {
    const trail: string[] = []
    const stack: { id: string; next: string[] }[] = []
    const enter = (id: string) => {
      trail.push(id)
      stack.push({ id, next: [...(edges.get(id) ?? [])] })
    }
    if (!done.has(start)) enter(start)
    while (stack.length) {
      const top = stack[stack.length - 1]
      const to = top.next.pop()
      if (to === undefined) {
        done.add(top.id)
        trail.pop()
        stack.pop()
      } else if (trail.includes(to)) return [...trail.slice(trail.indexOf(to)), to]
      else if (!done.has(to)) enter(to)
    }
  }
  return null
}
