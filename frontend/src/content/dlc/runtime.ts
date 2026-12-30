import {
  contentAccess,
  expandOwned,
  type Access,
  type AccessState,
} from './access'
import { requiredDlcs, type Catalog, type Names } from './catalog'
import type { OwnershipAnswer, OwnershipProvider } from './ownership'

export type KeyValue = {
  get(key: string): string | null
  set(key: string, value: string): void
}
export type DlcOptions = {
  catalog: Catalog
  provider: OwnershipProvider
  store: KeyValue
  release: string
  /** 상점이 답하지 않을 때 기다리는 시간 */
  timeoutMs?: number
}
/** 세이브에 적는 사용 기록. 이름은 목록에 없는 콘텐츠도 알려 줄 수 있게 함께 적는다. */
export type UsedContent = { id: string; dlc: string; name: Names }
export type MissingContent = UsedContent & { access: Access }

export const OFF = 'hemicycleDlcOff'
const strings = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []

export function readUsedContent(value: unknown): UsedContent[] {
  const list = (value as { content?: unknown } | null | undefined)?.content
  const out = new Map<string, UsedContent>()
  for (const c of Array.isArray(list) ? list.slice(0, 1000) : []) {
    if (!c || typeof c.id !== 'string' || !c.id || out.has(c.id)) continue
    const name = c.name && typeof c.name === 'object' ? c.name : {}
    out.set(c.id, {
      id: c.id.slice(0, 64),
      dlc: typeof c.dlc === 'string' ? c.dlc.slice(0, 64) : '',
      name: Object.fromEntries(
        Object.entries(name)
          .filter(([, v]) => typeof v === 'string')
          .map(([k, v]) => [k, (v as string).slice(0, 120)]),
      ),
    })
  }
  return [...out.values()]
}

export function createDlc(options: DlcOptions) {
  const { catalog, provider, store, release, timeoutMs = 3000 } = options
  const listeners = new Set<() => void>()
  const load = (key: string): any => {
    try {
      return JSON.parse(store.get(key) ?? 'null')
    } catch {
      return null
    }
  }
  const save = (key: string, value: unknown) => {
    try {
      store.set(key, JSON.stringify(value))
    } catch {
      // 저장할 수 없는 환경에서는 이번 실행에만 적용된다
    }
  }
  let known = false
  let owned: string[] = []
  let source: 'store' | 'last-check' | 'none' = 'none'
  let off = new Set(strings(load(OFF)))
  let used: UsedContent[] = []

  const state = (): AccessState => ({
    release,
    known,
    off,
    owned: expandOwned(owned, catalog),
  })
  const access = (id: string) => contentAccess(id, catalog, state())
  const changed = () => listeners.forEach((fn) => fn())

  async function ask(): Promise<OwnershipAnswer> {
    let timer: ReturnType<typeof setTimeout> | undefined
    try {
      const answer = await Promise.race([
        provider.read(),
        new Promise<OwnershipAnswer>((resolve) => {
          timer = setTimeout(() => resolve({ status: 'offline' }), timeoutMs)
        }),
      ])
      return answer ?? { status: 'offline' }
    } catch {
      return { status: 'offline' }
    } finally {
      clearTimeout(timer)
    }
  }
  let turn = 0
  async function refresh() {
    const mine = ++turn
    const answer = await ask()
    if (mine !== turn) return // 더 늦게 시작한 확인이 있으면 그 결과를 따른다
    if (answer.status === 'ok') {
      owned = strings(answer.owned)
      known = true
      source = answer.lastCheck ? 'last-check' : 'store'
    } else source = known ? 'last-check' : 'none'
    changed()
  }

  return {
    catalog,
    access,
    available: (id: string) => access(id).available,
    refresh,
    get source() {
      return source
    },
    onChange(fn: () => void) {
      listeners.add(fn)
      return () => void listeners.delete(fn)
    },
    /** 다른 창(설정)에서 켜고 끈 것을 다시 읽는다. */
    syncChoices() {
      off = new Set(strings(load(OFF)))
      changed()
    },
    /** 설정 › DLC용. 지금은 등록된 DLC가 없다. */
    list: () =>
      [...catalog.dlcs.values()].map((d) => {
        const has = state().owned
        return {
          ...d,
          owned: has.has(d.id),
          known,
          off: off.has(d.id),
          missing: requiredDlcs(d.id, catalog.dlcs).filter(
            (r) => !has.has(r) || off.has(r),
          ),
          content: [...catalog.content.values()].filter((c) => c.dlc === d.id),
        }
      }),
    setEnabled(dlc: string, on: boolean) {
      off = new Set(off)
      if (on) off.delete(dlc)
      else off.add(dlc)
      save(OFF, [...off])
      changed()
    },
    /**
     * 이 세이브가 콘텐츠를 쓰기 시작했다고 적는다. 쓸 수 없는 콘텐츠면 적지 않고 false.
     * 테마는 화면만 바꾸고, 기본 콘텐츠는 늘 있으므로 적지 않는다.
     */
    use(id: string) {
      const c = catalog.content.get(id)
      if (!c || !access(id).available) return false
      if (c.dlc && c.kind !== 'theme' && !used.some((u) => u.id === id))
        used = [...used, { id, dlc: c.dlc, name: c.name }]
      return true
    },
    loadUsed(value: unknown) {
      used = readUsedContent(value)
    },
    /** 저장할 기록. 지금 쓸 수 없는 콘텐츠도 지우지 않는다. */
    usedContent: () => used.map((u) => ({ ...u })),
    missing: (): MissingContent[] =>
      used
        .map((u) => ({ ...u, access: access(u.id) }))
        .filter((u) => !u.access.available),
  }
}
export type Dlc = ReturnType<typeof createDlc>
