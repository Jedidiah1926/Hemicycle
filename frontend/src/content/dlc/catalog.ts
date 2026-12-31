// 콘텐츠와 DLC 목록의 형식. 가격 · 출시일은 다루지 않으며, 소유권과 무료 전환은 따로 판단한다.
import { parseVersion } from '../version'

/**
 * base 기본 게임 · free-update 무료 업데이트 · free-dlc 무료 DLC
 * early-access 선제 제공(DLC 소유자 먼저, 나중에 모두에게 무료) · exclusive 영구 독점
 */
export type Tier =
  | 'base'
  | 'free-update'
  | 'free-dlc'
  | 'early-access'
  | 'exclusive'
export type ContentKind = 'system' | 'era' | 'scenario' | 'theme' | 'special'
export type Names = Record<string, string>

export type ContentEntry = {
  id: string
  kind: ContentKind
  tier: Tier
  name: Names
  /** 이 콘텐츠를 담은 DLC. base와 free-update에는 적지 않는다. */
  dlc?: string
  /** 제공을 시작하는 게임 버전 */
  since?: string
  /** 선제 제공을 끝내고 모두에게 여는 게임 버전. 정하지 않았으면 비워 둔다. */
  freeFrom?: string
}
export type DlcEntry = {
  id: string
  kind: 'expansion' | 'theme' | 'special'
  name: Names
  free?: boolean
  requires?: string[]
}
/** 확장팩 묶음. 묶음을 소유하면 안에 든 확장팩을 모두 소유한 것으로 본다. */
export type DeluxePack = { id: string; name: Names; expansions: string[] }
export type CatalogData = {
  content: ContentEntry[]
  dlcs: DlcEntry[]
  packs: DeluxePack[]
}
export type Catalog = {
  content: ReadonlyMap<string, ContentEntry>
  dlcs: ReadonlyMap<string, DlcEntry>
  packs: ReadonlyMap<string, DeluxePack>
}

export const localName = (names: Names, lang: string, id: string) =>
  names[lang] || names.en || Object.values(names)[0] || id

export const EXPANSIONS_PER_PACK = 3
const ID = /^[a-z0-9][a-z0-9_.-]{0,63}$/

/** 목록의 잘못을 모두 찾는다. 배포 전 테스트에서 비어 있어야 한다. */
export function checkCatalog(data: CatalogData): string[] {
  const errors: string[] = []
  const seen = new Set<string>()
  for (const { id } of [...data.content, ...data.dlcs, ...data.packs]) {
    if (!ID.test(id)) errors.push(`${id}: bad id`)
    if (seen.has(id)) errors.push(`${id}: duplicate id`)
    seen.add(id)
  }
  const dlcs = new Map(data.dlcs.map((d) => [d.id, d]))
  for (const d of data.dlcs) {
    for (const r of d.requires ?? []) {
      if (!dlcs.has(r)) errors.push(`${d.id}: requires unknown DLC ${r}`)
      else if (d.free && !dlcs.get(r)?.free)
        errors.push(`${d.id}: free DLC requires paid DLC ${r}`)
    }
    if (requiredDlcs(d.id, dlcs).includes(d.id))
      errors.push(`${d.id}: requires itself`)
  }
  for (const c of data.content) {
    const open = c.tier === 'base' || c.tier === 'free-update'
    const dlc = c.dlc === undefined ? undefined : dlcs.get(c.dlc)
    if (open && c.dlc !== undefined)
      errors.push(`${c.id}: ${c.tier} content cannot belong to a DLC`)
    if (!open && !dlc) errors.push(`${c.id}: needs a known DLC`)
    if (dlc && !!dlc.free !== (c.tier === 'free-dlc'))
      errors.push(`${c.id}: ${c.tier} does not match DLC ${dlc.id}`)
    if (c.freeFrom !== undefined && c.tier !== 'early-access')
      errors.push(`${c.id}: only early-access content can become free`)
    for (const key of ['since', 'freeFrom'] as const)
      if (c[key] !== undefined && !parseVersion(c[key]))
        errors.push(`${c.id}: bad ${key}`)
  }
  for (const p of data.packs) {
    const items = new Set(p.expansions)
    if (items.size !== EXPANSIONS_PER_PACK || p.expansions.length !== items.size)
      errors.push(`${p.id}: needs ${EXPANSIONS_PER_PACK} different expansions`)
    for (const id of items)
      if (dlcs.get(id)?.kind !== 'expansion')
        errors.push(`${p.id}: ${id} is not an expansion`)
  }
  return errors
}

export function createCatalog(data: CatalogData): Catalog {
  const errors = checkCatalog(data)
  if (errors.length) throw Error('Invalid DLC catalog\n' + errors.join('\n'))
  return {
    content: new Map(data.content.map((c) => [c.id, c])),
    dlcs: new Map(data.dlcs.map((d) => [d.id, d])),
    packs: new Map(data.packs.map((p) => [p.id, p])),
  }
}

/** 이 DLC에 필요한 다른 DLC 전부. 순환이 있으면 자기 자신도 들어간다. */
export function requiredDlcs(id: string, dlcs: ReadonlyMap<string, DlcEntry>) {
  const found = new Set<string>()
  const todo = [...(dlcs.get(id)?.requires ?? [])]
  while (todo.length) {
    const next = todo.pop() as string
    if (found.has(next)) continue
    found.add(next)
    todo.push(...(dlcs.get(next)?.requires ?? []))
  }
  return [...found]
}
