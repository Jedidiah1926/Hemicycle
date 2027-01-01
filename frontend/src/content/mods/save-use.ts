// 세이브의 contentUse 칸. 이 세이브를 저장할 때 쓰던 모드와 DLC 콘텐츠를 적어, 나중에 열 때 빠진 것을 알린다.
import type { UsedContent } from '../dlc/runtime'
import { compareVersions, parseVersion } from '../version'
import { validModId } from './manifest'

export type UsedMod = { id: string; version: string; name: string }
export type ContentUse = { v: 1; mods: UsedMod[]; content?: UsedContent[] }
export type ModDifference = UsedMod &
  ({ kind: 'missing' | 'inactive' } | { kind: 'version'; current: string; change: VersionChange })
/** older: 지금 것이 더 예전. major: 맨 앞 번호가 오름. 둘은 자료가 맞지 않을 수 있어 크게 알린다. other: 번호를 읽을 수 없어 다르다는 것만 앎 */
export type VersionChange = 'newer' | 'older' | 'major' | 'other'

const label = (v: unknown, max: number) =>
  typeof v === 'string' ? v.slice(0, max) : ''

/** 손상된 기록은 읽을 수 있는 항목만 남긴다. 기록이 없는 예전 세이브는 빈 기록이다. */
export function readUse(value: unknown): ContentUse {
  const raw = (value as { mods?: unknown } | null | undefined)?.mods
  const seen = new Set<string>()
  const mods: UsedMod[] = []
  for (const item of Array.isArray(raw) ? raw.slice(0, 1000) : []) {
    if (!item || !validModId(item.id) || seen.has(item.id)) continue
    seen.add(item.id)
    mods.push({
      id: item.id,
      version: label(item.version, 40),
      name: label(item.name, 120) || item.id,
    })
  }
  return { v: 1, mods }
}

/**
 * 저장할 기록. 지금 꺼졌거나 없는 모드라도 이 세이브에 변수 · 플래그가 남아 있으면 기록을 지우지 않는다.
 * 그래야 모드 없이 한 번 저장한 뒤에도 어떤 모드가 필요한지 알 수 있다.
 */
export function writeUse(
  previous: ContentUse,
  active: readonly UsedMod[],
  hasData: (id: string) => boolean,
  content: readonly UsedContent[] = [],
): ContentUse | null {
  const on = new Set(active.map((m) => m.id))
  const mods = [
    ...active.map(({ id, version, name }) => ({ id, version, name })),
    ...previous.mods.filter((m) => !on.has(m.id) && hasData(m.id)),
  ]
  if (!mods.length && !content.length) return null
  return { v: 1, mods, ...(content.length ? { content: [...content] } : {}) }
}

export function versionChange(saved: string, current: string): VersionChange {
  const a = parseVersion(saved)
  const b = parseVersion(current)
  if (!a || !b) return 'other'
  if (compareVersions(b, a) < 0) return 'older'
  return b.nums[0] > a.nums[0] ? 'major' : 'newer'
}

export function compareUse(
  use: ContentUse,
  installed: ReadonlyMap<string, { version: string; active: boolean }>,
): ModDifference[] {
  return use.mods.flatMap((m): ModDifference[] => {
    const now = installed.get(m.id)
    if (!now) return [{ ...m, kind: 'missing' }]
    if (!now.active) return [{ ...m, kind: 'inactive' }]
    return now.version === m.version
      ? []
      : [{ ...m, kind: 'version', current: now.version, change: versionChange(m.version, now.version) }]
  })
}
