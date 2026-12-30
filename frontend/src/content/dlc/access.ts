import { compareVersions, parseVersion } from '../version'
import { requiredDlcs, type Catalog } from './catalog'

export type Reason =
  | 'included'
  | 'now-free'
  | 'owned'
  | 'unknown'
  | 'not-yet'
  | 'off'
  | 'not-owned'
  | 'not-claimed'
  | 'needs-dlc'
  | 'unverified'
export type Access = {
  available: boolean
  reason: Reason
  dlc?: string
  /** needs-dlc일 때 더 필요한 DLC */
  missing?: string[]
}
export type AccessState = {
  /** 게임 버전. 무료 전환은 사용자 PC 시계가 아니라 이 값으로 판단한다. */
  release: string
  owned: ReadonlySet<string>
  /** 사용자가 끈 DLC */
  off: ReadonlySet<string>
  /** 플랫폼에서 확인했거나, 전에 확인한 기록이 있는지 */
  known: boolean
}

/** 묶음을 안에 든 확장팩으로 풀고, 목록에 없는 상품은 버린다. */
export function expandOwned(ids: Iterable<string>, catalog: Catalog) {
  const owned = new Set<string>()
  for (const id of ids) {
    if (catalog.dlcs.has(id)) owned.add(id)
    catalog.packs.get(id)?.expansions.forEach((x) => owned.add(x))
  }
  return owned
}

const reached = (release: string, target?: string) => {
  const now = parseVersion(release),
    then = parseVersion(target)
  return !!now && !!then && compareVersions(now, then) >= 0
}

export function contentAccess(
  id: string,
  catalog: Catalog,
  state: AccessState,
): Access {
  const c = catalog.content.get(id)
  if (!c) return { available: false, reason: 'unknown' }
  if (c.since && !reached(state.release, c.since))
    return { available: false, reason: 'not-yet', dlc: c.dlc }
  if (!c.dlc) return { available: true, reason: 'included' }
  const at = (available: boolean, reason: Reason, missing?: string[]) => ({
    available,
    reason,
    dlc: c.dlc,
    ...(missing ? { missing } : {}),
  })
  // 무료로 풀린 콘텐츠는 DLC를 사지 않았거나 꺼 두었어도 쓸 수 있다
  if (reached(state.release, c.freeFrom)) return at(true, 'now-free')
  if (!state.owned.has(c.dlc)) {
    if (!state.known) return at(false, 'unverified')
    const free = catalog.dlcs.get(c.dlc)?.free
    return at(false, free ? 'not-claimed' : 'not-owned')
  }
  if (state.off.has(c.dlc)) return at(false, 'off')
  const missing = requiredDlcs(c.dlc, catalog.dlcs).filter(
    (d) => !state.owned.has(d) || state.off.has(d),
  )
  return missing.length ? at(false, 'needs-dlc', missing) : at(true, 'owned')
}
