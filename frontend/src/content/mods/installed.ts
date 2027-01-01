// 게임 화면을 열지 않고도 어떤 모드가 있는지 — 시작 화면의 시나리오 · 챌린지 확인용. 실제로 켤 모드는 resolve.ts가 정한다.
import { readModMeta } from './manifest'
import type { InstalledMod } from '../files/needs'
import { IMPORTED_KEY } from './sources'

type Row = Record<string, unknown>
const isRow = (v: unknown): v is Row => !!v && typeof v === 'object' && !Array.isArray(v)
export const OFF_KEY = 'hemicycleScriptModsOff'
const IMPORTED_MAX = 1000

export type Store = { getItem(key: string): string | null; setItem(key: string, value: string): void }
/**
 * 파일로 넣은 모드 목록. 기록이 깨졌으면 원래 글을 hemiQuarantine:에 옮겨 두고 빈 목록으로 본다.
 * 옮기지도 못하면 kept가 false다. 그때는 목록을 새로 쓰면 안 된다.
 */
export function readImported(store: Store): { list: Row[]; broken: boolean; kept: boolean } {
  let raw: string | null = null
  try {
    raw = store.getItem(IMPORTED_KEY)
    if (raw == null) return { list: [], broken: false, kept: true }
    const list: unknown = JSON.parse(raw)
    if (list === null) return { list: [], broken: false, kept: true }
    if (Array.isArray(list)) return { list: list.filter(isRow).slice(0, IMPORTED_MAX), broken: false, kept: true }
  } catch {
    if (raw == null) return { list: [], broken: false, kept: false } // 저장소를 쓸 수 없는 환경
  }
  try {
    store.setItem('hemiQuarantine:' + IMPORTED_KEY, raw)
    return { list: [], broken: true, kept: true }
  } catch {
    return { list: [], broken: true, kept: false }
  }
}

export function installedMods(desktop: unknown, store: Store): Map<string, InstalledMod> {
  const out = new Map<string, InstalledMod>()
  const d = isRow(desktop) ? desktop : {}
  const list = (v: unknown) => (Array.isArray(v) ? v.filter(isRow) : [])
  let off: unknown
  try {
    off = JSON.parse(store.getItem(OFF_KEY) ?? '[]')
  } catch {
    off = []
  }
  const isOff = new Set(Array.isArray(off) ? off.map(String) : [])
  for (const m of [...list(d.modScripts), ...readImported(store).list]) {
    const { meta } = readModMeta(m.data, m.item)
    if (meta && !out.has(meta.id)) out.set(meta.id, { name: meta.name, version: meta.version, on: !isOff.has(meta.id) })
  }
  for (const m of list(d.modItems)) {
    const meta = isRow(m.meta) ? m.meta : {}
    const id = String(meta.id ?? '')
    if (id && !out.has(id)) out.set(id, { name: String(meta.name ?? id), version: String(meta.version ?? ''), on: m.status === 'active' })
  }
  return out
}
