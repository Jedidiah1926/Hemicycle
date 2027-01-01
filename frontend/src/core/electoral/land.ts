// 나라의 땅이 바뀐 뒤 선거구를 정리하기 전까지의 명단. 세계지도와 지역구 지도는 따로 있는 자료라 여기서 이름으로만 잇는다.
// 명단에 있는 동안 선거구와 의석은 그대로다. 정리는 화면(districting.jsx)이 미수복 지역 · 획정 절차로 넘긴다.

export type Land = {
  /** 세계지도의 구역 키 */
  region: string
  name: string
  kind: 'lost' | 'gained'
  /** 잃은 땅의 새 주인, 얻은 땅의 옛 주인 (나라 id. 주인 없는 땅이면 '') */
  other: string
  otherName: string
  /** 날짜 번호 */
  at: number | null
  /** 사람이 이 구역에 든다고 고른 지역구 */
  add: string[]
}
export type LandMove = { region: string; name: string; from: string; to: string }

const LIMIT = 400
/** 땅이 오간 것을 명단에 적는다. 정리하기 전에 되찾거나 다시 내준 땅은 명단에서 빠진다 */
export function record(list: Land[], moves: LandMove[], home: string, nameOf: (id: string) => string, at: number | null): Land[] {
  if (!home) return list
  const out = new Map(list.map((x) => [x.region, x]))
  for (const m of moves) {
    if (m.from === m.to) continue
    const old = out.get(m.region)
    if (m.from === home || m.to === home) {
      const kind = m.from === home ? 'lost' : 'gained', other = m.from === home ? m.to : m.from
      if (old && old.kind !== kind) out.delete(m.region)
      else out.set(m.region, { region: m.region, name: m.name, kind, other, otherName: nameOf(other), at, add: [] })
    } else if (old?.kind === 'lost') out.set(m.region, { ...old, other: m.to, otherName: nameOf(m.to) })
  }
  return [...out.values()].slice(-LIMIT)
}
/** 손으로 칠하거나 실행 취소해 이미 맞지 않게 된 줄을 뺀다 */
export function prune(list: Land[], home: string, ownerOf: (region: string) => string): Land[] {
  return list.filter((x) => (ownerOf(x.region) === home) === (x.kind === 'gained'))
}

const plain = (s: unknown) => String(s ?? '').toLowerCase().replace(/[\s·._-]+/g, '')
export type Place = { key: string; name: string }
/**
 * 구역에 해당하는 지역구. 직접 이은 것 → 같은 키 → 같은 이름의 차례로 찾는다(경제권 화면과 같은 규칙).
 * 서로 다른 지도에 우연히 같은 키가 있을 수 있어, 처음 들어온 땅은 byKey를 끄고 이름으로만 찾는다
 */
export function match(region: { key: string; name: string; link?: string }, places: Place[], byKey = true): string[] {
  if (region.link === '-') return []
  const pick = (f: (p: Place) => boolean) => places.filter(f).map((p) => p.key)
  for (const found of [region.link ? pick((p) => p.key === region.link) : [], byKey ? pick((p) => p.key === region.key) : [], plain(region.name) ? pick((p) => plain(p.name) === plain(region.name)) : []])
    if (found.length) return found
  return []
}

export function restoreLand(v: unknown): Land[] {
  const text = (x: unknown) => (typeof x === 'string' ? x.slice(0, 200) : '')
  const out = new Map<string, Land>()
  for (const raw of Array.isArray(v) ? v : []) {
    const x = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>, region = text(x.region)
    if (!region || (x.kind !== 'lost' && x.kind !== 'gained')) continue
    out.set(region, {
      region, name: text(x.name) || region, kind: x.kind, other: text(x.other), otherName: text(x.otherName),
      at: typeof x.at === 'number' && Number.isFinite(x.at) ? x.at : null,
      add: [...new Set((Array.isArray(x.add) ? x.add : []).filter((k): k is string => typeof k === 'string' && !!k))].slice(0, LIMIT),
    })
  }
  return [...out.values()].slice(-LIMIT)
}
