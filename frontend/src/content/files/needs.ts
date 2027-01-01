// 시나리오 · 챌린지가 필요로 하는 게임 버전 · 모드 · DLC. 모드와 같은 칸(gameVersion · dependencies · requiresContent)을 쓰고,
// 칸이 없어도 시작 세이브의 사용 기록(contentUse)과 시대 자료의 content에서 찾아낸다.
import { readUsedContent } from '../dlc/runtime'
import { readRequirements, satisfies, type ModRef } from '../mods/manifest'
import type { MetaIssue } from '../mods/manifest'
import type { ModIssue } from '../mods/resolve'
import { readUse } from '../mods/save-use'
import { sections } from '../../core/eras/types'

type Row = Record<string, unknown>
const isRow = (v: unknown): v is Row => !!v && typeof v === 'object' && !Array.isArray(v)

export type Needs = { gameVersion: string; mods: (ModRef & { name: string })[]; content: string[] }
export type InstalledMod = { name: string; version: string; on: boolean }

/** start: 고른 시작점. 없으면 파일에 든 모든 시작점을 본다 */
export function contentNeeds(file: unknown, start?: unknown): { needs: Needs; issues: MetaIssue[] } {
  const issues: MetaIssue[] = []
  const f = isRow(file) ? file : {}
  const own = readRequirements((key) => f[key], issues)
  const mods = new Map(own.dependencies.map((d) => [d.id, { ...d, name: d.id }]))
  const content = new Set(own.requiresContent.map((r) => r.id))
  const starts = start !== undefined ? [start] : [f.start, ...(Array.isArray(f.starts) ? f.starts : [])]
  for (const s of starts) {
    const use = isRow(s) && isRow(s.state) ? s.state.contentUse : null
    for (const m of readUse(use).mods) if (!mods.has(m.id)) mods.set(m.id, { id: m.id, range: '', name: m.name })
    for (const c of readUsedContent(use)) content.add(c.id)
  }
  const era = isRow(f.era) ? f.era : {}
  for (const section of sections)
    for (const e of Array.isArray(era[section]) ? (era[section] as unknown[]) : [])
      if (isRow(e) && typeof e.content === 'string' && e.content) content.add(e.content)
  return { needs: { gameVersion: own.gameVersion, mods: [...mods.values()], content: [...content] }, issues }
}

/** 지금 채워지지 않은 것. 이유는 모드와 같은 모양이라 같은 글(mods.issue.*)로 보여 준다 */
export function unmetNeeds(
  needs: Needs,
  env: { gameVersion: string; mods: ReadonlyMap<string, InstalledMod>; hasContent: (id: string) => boolean },
): ModIssue[] {
  const out: ModIssue[] = []
  if (env.gameVersion && !satisfies(env.gameVersion, needs.gameVersion))
    out.push({ code: 'game-version', range: needs.gameVersion, current: env.gameVersion })
  for (const m of needs.mods) {
    const have = env.mods.get(m.id)
    if (!have) out.push({ code: 'dependency-missing', id: m.name === m.id ? m.id : `${m.name} (${m.id})`, range: m.range })
    else if (!have.on) out.push({ code: 'dependency-off', id: m.id, name: have.name })
    else if (!satisfies(have.version, m.range))
      out.push({ code: 'dependency-version', id: m.id, name: have.name, range: m.range, current: have.version })
  }
  for (const id of needs.content) if (!env.hasContent(id)) out.push({ code: 'content', id })
  return out
}
