// 이름표 배치. 중요한 것부터 자리를 잡고, 이미 놓인 이름표와 겹치면 놓지 않는다.
export interface Label {
  id: string
  text: string
  /** 지도 좌표 (원점 기준) */
  x: number
  y: number
  kind: 'country' | 'city' | 'unit' | 'province'
  /** 클수록 먼저 */
  rank: number
  /** 이 이름표가 가리키는 땅의 너비 (지도 단위). 글자가 이보다 훨씬 넓으면 아직 보이지 않는다 */
  room?: number
  capital?: boolean
}
export interface Placed extends Label { sx: number; sy: number; size: number; width: number }
export interface LabelView { toScreen(x: number, y: number): [number, number] | null; scale: number; width: number; height: number; measure(text: string, size: number, bold: boolean): number }
export const fontSize = (l: Label, scale: number) => {
  if (l.kind === 'country') return Math.max(11, Math.min(26, ((l.room ?? 0) * scale) / Math.max(4, l.text.length) * 1.1))
  return l.kind === 'city' ? (l.capital ? 12 : 11) : l.kind === 'unit' ? 11 : 10
}
export function placeLabels(list: Label[], v: LabelView, limit = 400): Placed[] {
  const out: Placed[] = [], size = 64, cells = new Map<number, [number, number, number, number][]>()
  const free = (b: [number, number, number, number]) => {
    const hit: number[] = []
    for (let y = Math.floor(b[1] / size); y <= Math.floor(b[3] / size); y++) for (let x = Math.floor(b[0] / size); x <= Math.floor(b[2] / size); x++) {
      const k = (y + 512) * 4096 + x + 512
      for (const o of cells.get(k) ?? []) if (o[0] < b[2] && o[2] > b[0] && o[1] < b[3] && o[3] > b[1]) return false
      hit.push(k)
    }
    for (const k of hit) { const c = cells.get(k); if (c) c.push(b); else cells.set(k, [b]) }
    return true
  }
  for (const l of [...list].sort((a, b) => b.rank - a.rank || (a.id < b.id ? -1 : 1))) {
    if (out.length >= limit) break
    const p = v.toScreen(l.x, l.y)
    if (!p || p[0] < -40 || p[1] < -20 || p[0] > v.width + 40 || p[1] > v.height + 20 || !l.text) continue
    const s = fontSize(l, v.scale), width = v.measure(l.text, s, l.kind === 'country')
    if (l.kind !== 'city' && l.room !== undefined && width > l.room * v.scale * (l.kind === 'country' ? 1.6 : 1.1)) continue
    // 도시는 점 오른쪽에, 나머지는 가운데에
    const x1 = l.kind === 'city' ? p[0] - 4 : p[0] - width / 2, b: [number, number, number, number] = [x1 - 2, p[1] - s * 0.65, x1 + width + (l.kind === 'city' ? 14 : 2), p[1] + s * 0.65]
    if (free(b)) out.push({ ...l, sx: p[0], sy: p[1], size: s, width })
  }
  return out
}
/** 나라(행정구역)마다 가장 넓게 이어진 땅의 가운데와 너비 */
export function groupSpots(sites: Float32Array, near: Uint32Array, group: ArrayLike<number>): Map<number, { x: number; y: number; room: number; area: number }> {
  const n = group.length, up = Int32Array.from({ length: n }, (_, i) => i), root = (i: number) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i }
  for (let k = 0; k < near.length; k += 2) { const a = near[k], b = near[k + 1]; if (group[a] && group[a] === group[b]) { const p = root(a), q = root(b); if (p !== q) up[p] = q } }
  const sum = new Map<number, { g: number; area: number; x: number; y: number; x1: number; x2: number }>()
  for (let i = 0; i < n; i++) {
    const s = i * 7, a = sites[s + 6]
    if (!group[i] || !a) continue
    const r = root(i), t = sum.get(r) ?? { g: group[i], area: 0, x: 0, y: 0, x1: Infinity, x2: -Infinity }
    t.area += a; t.x += sites[s + 4] * a; t.y += sites[s + 5] * a; t.x1 = Math.min(t.x1, sites[s]); t.x2 = Math.max(t.x2, sites[s + 2]); sum.set(r, t)
  }
  const best = new Map<number, { root: number; area: number }>()
  for (const [r, t] of sum) if (t.area > (best.get(t.g)?.area ?? 0)) best.set(t.g, { root: r, area: t.area })
  // 휘어진 나라의 가운데가 남의 땅에 찍히지 않게, 가운데에서 가장 가까운 자기 프로빈스로 옮긴다
  const at = new Map<number, { x: number; y: number; d: number }>()
  for (let i = 0; i < n; i++) {
    const g = group[i], r = g ? root(i) : -1
    if (!g || best.get(g)?.root !== r || !sites[i * 7 + 6]) continue
    const t = sum.get(r)!, x = t.x / t.area, y = t.y / t.area, s = i * 7, inBox = sites[s] <= x && sites[s + 2] >= x && sites[s + 1] <= y && sites[s + 3] >= y, d = inBox ? 0 : Math.hypot(sites[s + 4] - x, sites[s + 5] - y), was = at.get(g)
    if (!was || d < was.d) at.set(g, d ? { x: sites[s + 4], y: sites[s + 5], d } : { x, y, d })
  }
  return new Map([...at].map(([g, p]) => { const t = sum.get(best.get(g)!.root)!; return [g, { x: p.x, y: p.y, room: Math.min(t.x2 - t.x1, Math.sqrt(t.area) * 1.6), area: t.area }] }))
}
