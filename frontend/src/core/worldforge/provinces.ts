// RGB 식별 지도와 프로빈스 경계. 색 하나가 프로빈스 하나이고, 떨어져 있어도 같은 프로빈스다
import { adjacency, around, compactLabels, components, freshColors, freshKeys, fromHex, isWater, locked, measure, toHex } from './grid'
import type { Picture } from './images'
import { readCsv, writeCsv } from './vector'
import { LAND, MAX_PROVINCES, fail, type Kind, type Province, type Report, type World } from './types'

export interface Audit {
  colors: number
  /** 경계에서 섞인 듯한 색의 수와 그 화소 수 */
  blended: number; blendedPixels: number
  /** 떨어진 덩어리가 있는 색 */
  scattered: { color: string; parts: number; /** 덩어리 사이의 거리(지도 너비의 몫) */ gap: number }[]
  /** 아주 작은 프로빈스 */
  tiny: { color: string; pixels: number }[]
  /** 거의 같은 색끼리. 사람이 같은 색으로 착각하기 쉽다 */
  close: [string, string][]
  transparent: number; faint: number; lossy: boolean
}
const gap = (a: number, b: number) => Math.max(Math.abs((a >> 16) - (b >> 16)), Math.abs(((a >> 8) & 255) - ((b >> 8) & 255)), Math.abs((a & 255) - (b & 255)))
function tally(p: Picture) { const n = new Map<number, number>(); for (const c of p.rgb) if (c >= 0) n.set(c, (n.get(c) ?? 0) + 1); return n }
/**
 * 안티앨리어싱으로 생긴 중간색을 찾는다. 섬처럼 작아도 혼자 서 있는 색은 지우지 않는다:
 * 드물거나 한 줄뿐인 색이면서, 그 화소의 이웃 두 색 사이를 잇는 선 위에 있을 때만 섞인 색으로 본다.
 */
function blends(p: Picture, count: Map<number, number>, minimum: number): Set<number> {
  const { w, h, rgb } = p, hit = new Map<number, number>(), near = new Int32Array(4), rare = (c: number) => count.get(c)! < minimum
  // 곧은 경계를 따라 한 줄로 길게 번진 색은 드물지 않다. 어디서도 2×2를 채우지 못하는 색을 함께 본다
  const solid = new Set<number>()
  for (let y = 1; y < h; y++) for (let x = 1, i = y * w + 1; x < w; x++, i++) { const c = rgb[i]; if (c === rgb[i - 1] && c === rgb[i - w] && c === rgb[i - w - 1]) solid.add(c) }
  for (let i = 0; i < rgb.length; i++) {
    const c = rgb[i]
    if (c < 0 || (!rare(c) && solid.has(c))) continue
    const x = i % w, y = (i / w) | 0, seen: number[] = []
    // 두 칸까지 본다. 경계가 여러 화소에 걸쳐 번지기도 한다
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const u = x + dx, v = y + dy; if (u < 0 || v < 0 || u >= w || v >= h) continue; const q = rgb[v * w + u]; if (q >= 0 && q !== c && !rare(q) && !seen.includes(q)) seen.push(q) }
    around(i, w, h, false, near)
    let mixed = false
    for (let a = 0; a < seen.length && !mixed; a++) for (let b = a + 1; b < seen.length && !mixed; b++) mixed = between(c, seen[a], seen[b])
    if (mixed) hit.set(c, (hit.get(c) ?? 0) + 1)
  }
  return new Set([...hit].filter(([c, n]) => n >= count.get(c)! * 0.5).map(([c]) => c))
}
function between(c: number, a: number, b: number) {
  let t = 0, n = 0
  const A = [a >> 16, (a >> 8) & 255, a & 255], B = [b >> 16, (b >> 8) & 255, b & 255], C = [c >> 16, (c >> 8) & 255, c & 255]
  for (let k = 0; k < 3; k++) { t += (C[k] - A[k]) * (B[k] - A[k]); n += (B[k] - A[k]) ** 2 }
  if (!n) return false
  t /= n
  return t > 0.02 && t < 0.98 && C.every((v, k) => Math.abs(v - (A[k] + (B[k] - A[k]) * t)) <= 4)
}
export function audit(p: Picture, tinyBelow = 8): Audit {
  const count = tally(p), minimum = Math.max(4, Math.round(p.rgb.length * 2e-6)), colors = [...count.keys()].sort((a, b) => a - b)
  const mixed = blends(p, count, Math.max(minimum, 24))
  const scattered: Audit['scattered'] = [], tiny: Audit['tiny'] = [], close: Audit['close'] = []
  if (colors.length <= MAX_PROVINCES * 2) {
    const c = components(p.w, p.h, false, (i) => p.rgb[i] >= 0, (i, j) => p.rgb[i] === p.rgb[j]), parts = new Map<number, number[]>()
    c.first.forEach((i, k) => { const s = parts.get(p.rgb[i]); if (s) s.push(k); else parts.set(p.rgb[i], [k]) })
    for (const [color, list] of parts) if (list.length > 1 && !mixed.has(color)) {
      const main = list.reduce((a, b) => (c.sizes[b] > c.sizes[a] ? b : a)), at = (k: number) => [c.first[k] % p.w, (c.first[k] / p.w) | 0]
      const [x, y] = at(main), far = Math.max(...list.map((k) => { const [u, v] = at(k); return Math.hypot(u - x, v - y) })) / Math.max(p.w, p.h)
      scattered.push({ color: toHex(color), parts: list.length, gap: Math.round(far * 1000) / 1000 })
    }
    for (const [color, n] of count) if (n < tinyBelow && !mixed.has(color)) tiny.push({ color: toHex(color), pixels: n })
    const solid = colors.filter((x) => !mixed.has(x))
    // 색을 정렬해 두면 빨강이 2보다 벌어진 뒤로는 볼 필요가 없다
    for (let i = 0; i < solid.length && close.length < 200; i++) for (let j = i + 1; j < solid.length && (solid[j] >> 16) - (solid[i] >> 16) <= 2; j++) if (gap(solid[i], solid[j]) <= 2) { close.push([toHex(solid[i]), toHex(solid[j])]); if (close.length >= 200) break }
  }
  let transparent = 0, blendedPixels = 0
  for (const c of p.rgb) if (c < 0) transparent++; else if (mixed.has(c)) blendedPixels++
  return { colors: colors.length, blended: mixed.size, blendedPixels, scattered: scattered.sort((a, b) => b.gap - a.gap).slice(0, 500), tiny: tiny.slice(0, 500), close, transparent, faint: p.faint, lossy: p.lossy }
}
/** 섞인 색 화소를 이웃한 진짜 색으로 돌려준다. 손실 압축 그림은 드문 색 전체를 자주 나오는 비슷한 색으로 모은다 */
export function repair(p: Picture, lossy = p.lossy): { picture: Picture; changed: number } {
  const count = tally(p), { w, h } = p, rgb = p.rgb.slice()
  let bad: (c: number) => boolean
  if (lossy) {
    const strong = [...count].filter(([, n]) => n >= Math.max(12, rgb.length * 4e-5)).sort((a, b) => b[1] - a[1]), keep: number[] = []
    for (const [c] of strong) if (!keep.some((k) => gap(k, c) <= 24)) { keep.push(c); if (keep.length > MAX_PROVINCES) fail('tooManyColors', { n: keep.length, max: MAX_PROVINCES }) }
    if (!keep.length) fail('noSolidColors')
    const to = new Map<number, number>()
    for (const c of count.keys()) { let best = -1, d = 25; for (const k of keep) { const g = gap(k, c); if (g < d) { d = g; best = k } } to.set(c, best) }
    for (let i = 0; i < rgb.length; i++) if (rgb[i] >= 0) { const t = to.get(rgb[i])!; rgb[i] = t < 0 ? -2 : t }
    bad = (c) => c === -2
  } else { const mixed = blends(p, count, Math.max(24, Math.round(rgb.length * 2e-6))); bad = (c) => mixed.has(c) }
  // 진짜 색에서 안쪽으로 번져 들어간다
  let queue: number[] = [], changed = 0
  const near = new Int32Array(4), open = new Uint8Array(rgb.length)
  for (let i = 0; i < rgb.length; i++) if (rgb[i] !== -1 && bad(rgb[i])) { open[i] = 1; changed++ }
  for (let i = 0; i < rgb.length; i++) if (!open[i] && rgb[i] >= 0) { around(i, w, h, false, near); for (const j of near) if (j >= 0 && open[j]) { queue.push(i); break } }
  while (queue.length) { const next: number[] = []; for (const i of queue) { around(i, w, h, false, near); for (const j of near) if (j >= 0 && open[j]) { open[j] = 0; rgb[j] = rgb[i]; next.push(j) } } queue = next }
  for (let i = 0; i < rgb.length; i++) if (open[i]) rgb[i] = -1
  return { picture: { ...p, rgb, lossy: false }, changed }
}
export interface ColorOptions { /** 바다로 읽을 색 */ sea?: string[]; lakes?: string[]; /** 프로빈스가 아니라 경계선 · 바탕인 색. 이웃에게 나눠 준다 */ lines?: string[] }
/** 색마다 프로빈스 하나. 색은 식별색으로만 남는다 */
export function fromColors(W: World, p: Picture, o: ColorOptions = {}): World {
  if (p.w !== W.w || p.h !== W.h) fail('sizeDiffers', { w: p.w, h: p.h })
  const sea = new Set(o.sea?.map(fromHex)), lakes = new Set(o.lakes?.map(fromHex)), lines = new Set(o.lines?.map(fromHex)), at = new Map<number, number>(), label = new Int32Array(p.rgb.length), land = new Uint8Array(p.rgb.length), list: Province[] = []
  for (let i = 0; i < p.rgb.length; i++) {
    const c = p.rgb[i]
    if (c < 0 || lines.has(c)) continue
    let n = at.get(c)
    if (!n) {
      if (list.length >= MAX_PROVINCES) fail('tooManyColors', { n: new Set(p.rgb).size, max: MAX_PROVINCES })
      const kind: Kind = sea.has(c) ? 'sea' : lakes.has(c) ? 'lake' : 'land', hex = toHex(c)
      list.push({ key: 'rgb_' + hex.slice(1), name: hex, rgb: hex, kind }); at.set(c, n = list.length)
    }
    label[i] = n; land[i] = LAND[list[n - 1].kind]
  }
  if (!list.length) fail('noProvinces')
  const next: World = { ...W, label, land, provinces: list, origin: { ...W.origin, label: 'imported', land: 'imported' }, vector: null, states: [], regions: [], cities: [], countries: W.countries.map(({ capital: _, ...c }) => c) }
  if (lines.size) spread(next, (i) => p.rgb[i] >= 0 && lines.has(p.rgb[i]))
  return next
}
/** 빈 칸을 가까운 프로빈스에 나눠 준다 */
export function spread(W: World, open: (i: number) => boolean) {
  const { w, h, label, land } = W, near = new Int32Array(4)
  let queue: number[] = [], n = 0
  const free = (i: number) => !label[i] && open(i)
  for (let i = 0; i < label.length; i++) if (label[i]) { around(i, w, h, W.view.wrap, near); for (const j of near) if (j >= 0 && free(j)) { queue.push(i); break } }
  while (queue.length) { const next: number[] = []; for (const i of queue) { around(i, w, h, W.view.wrap, near); for (const j of near) if (j >= 0 && free(j)) { label[j] = label[i]; land[j] = LAND[W.provinces[label[i] - 1].kind]; n++; next.push(j) } } queue = next }
  return n
}

// ----- 경계 수정. 모두 새 격자를 돌려준다 -----
const begin = (W: World): World => ({ ...W, label: W.label.slice(), land: W.land.slice(), provinces: W.provinces.map((p) => ({ ...p })), cities: W.cities.map((c) => ({ ...c })), countries: W.countries.map((c) => ({ ...c })), origin: { ...W.origin, label: 'edited' } })
const noVector = (W: World) => { if (W.vector) fail('vectorLocked') }
/** 벡터 지도를 격자 지도로 바꾼다. 그 뒤로는 화소 단위로 경계를 고칠 수 있다 */
export const toGrid = (W: World): World => ({ ...W, vector: null })
export function paint(W: World, at: Int32Array, key: string | null): World {
  noVector(W)
  const n = key === null ? 0 : W.provinces.findIndex((p) => p.key === key) + 1
  if (key !== null && !n) fail('unknownProvince', { key })
  const out = begin(W)
  for (const i of at) { out.label[i] = n; if (n) out.land[i] = LAND[out.provinces[n - 1].kind] }
  compactLabels(out)
  return out
}
export function newProvince(W: World, at: Int32Array, kind: Kind, name = ''): World {
  noVector(W)
  if (!at.length) fail('emptySelection')
  if (W.provinces.length >= MAX_PROVINCES) fail('tooManyColors', { n: W.provinces.length + 1, max: MAX_PROVINCES })
  const out = begin(W), key = freshKeys(W)()
  out.provinces.push({ key, name: name || key, rgb: freshColors(W.provinces.map((p) => p.rgb))(), kind })
  for (const i of at) { out.label[i] = out.provinces.length; out.land[i] = LAND[kind] }
  compactLabels(out)
  return out
}
export function merge(W: World, keys: string[], into: string): World {
  noVector(W)
  const at = new Map(W.provinces.map((p, i) => [p.key, i + 1])), n = at.get(into)
  if (!n || keys.some((k) => !at.has(k))) fail('unknownProvince', { key: into })
  const from = new Set(keys.filter((k) => k !== into).map((k) => at.get(k)!))
  if (!from.size) fail('pickTwo')
  const out = begin(W), m = measure(W), p = out.provinces[n! - 1]
  for (let i = 0; i < out.label.length; i++) if (from.has(out.label[i])) { out.label[i] = n!; out.land[i] = LAND[p.kind] }
  const parts = [n!, ...from].map((k) => ({ p: W.provinces[k - 1], area: m[k].area }))
  for (const f of ['population', 'output'] as const) { const known = parts.filter((x) => x.p[f] !== undefined); if (known.length) p[f] = known.reduce((s, x) => s + x.p[f]!, 0) }
  for (const f of ['elevation', 'depth', 'infra'] as const) { const known = parts.filter((x) => x.p[f] !== undefined), all = known.reduce((s, x) => s + x.area, 0); if (all) p[f] = Math.round(known.reduce((s, x) => s + x.p[f]! * x.area, 0) / all) }
  const people = parts.filter((x) => x.p.urban !== undefined && x.p.population), all = people.reduce((s, x) => s + x.p.population!, 0)
  if (all) p.urban = Math.round((people.reduce((s, x) => s + x.p.urban! * x.p.population!, 0) / all) * 10) / 10
  const goods: Record<string, number> = {}
  for (const x of parts) for (const [k, v] of Object.entries(x.p.resources ?? {})) goods[k] = Math.round(((goods[k] ?? 0) + v) * 10) / 10
  if (Object.keys(goods).length) p.resources = goods
  const gone = new Set(keys)
  for (const c of out.cities) if (gone.has(c.province)) c.province = into
  for (const c of out.countries) if (c.capital && gone.has(c.capital)) c.capital = into
  compactLabels(out)
  return out
}
/** 떨어진 덩어리마다 프로빈스를 따로 만든다. 가장 큰 덩어리가 원래 ID를 지킨다 */
export function separate(W: World, keys: string[], smallest = 1): { world: World; created: string[] } {
  noVector(W)
  const out = begin(W), pick = new Set(keys.map((k) => W.provinces.findIndex((p) => p.key === k) + 1)), c = components(W.w, W.h, W.view.wrap, (i) => pick.has(W.label[i]), (i, j) => W.label[i] === W.label[j])
  const big = new Map<number, number>(), key = freshKeys(W), color = freshColors(W.provinces.map((p) => p.rgb)), to = new Map<number, number>(), created: string[] = []
  c.first.forEach((i, k) => { const l = W.label[i]; if (!big.has(l) || c.sizes[k] > c.sizes[big.get(l)!]) big.set(l, k) })
  c.first.forEach((i, k) => {
    const l = W.label[i]
    if (big.get(l) === k || c.sizes[k] < smallest) return
    if (out.provinces.length >= MAX_PROVINCES) fail('tooManyColors', { n: out.provinces.length + 1, max: MAX_PROVINCES })
    const p = W.provinces[l - 1], id = key()
    out.provinces.push({ key: id, name: p.name + ' ' + (created.length + 2), rgb: color(), kind: p.kind, ...(p.state ? { state: p.state } : {}), ...(p.country ? { country: p.country } : {}), ...(p.terrain ? { terrain: p.terrain } : {}), ...(p.climate ? { climate: p.climate } : {}) })
    to.set(k, out.provinces.length); created.push(id)
  })
  for (let i = 0; i < out.label.length; i++) { const t = c.id[i] >= 0 ? to.get(c.id[i]) : undefined; if (t) out.label[i] = t }
  shareOut(W, out, created)
  return { world: out, created }
}
/** 나뉜 프로빈스의 인구 · 생산을 칸 수대로 나눈다. 합은 그대로다 */
export function shareOut(before: World, after: World, created: string[]) {
  if (!created.length) return
  const fresh = new Set(created), b = measure(before), a = measure(after), from = new Map<number, number[]>()
  for (let i = 0; i < after.label.length; i++) { const l = after.label[i]; if (l && fresh.has(after.provinces[l - 1].key) && !from.has(l)) from.set(l, [before.label[i]]) }
  const groups = new Map<number, number[]>()
  for (const [n, [o]] of from) if (o) { const s = groups.get(o); if (s) s.push(n); else groups.set(o, [n]) }
  for (const [o, list] of groups) {
    const src = before.provinces[o - 1], main = after.provinces.findIndex((p) => p.key === src.key) + 1
    for (const f of ['population', 'output'] as const) {
      if (src[f] === undefined) continue
      let left = src[f]!
      for (const n of list) { const v = Math.round(src[f]! * (a[n].area / (b[o].area || 1))); after.provinces[n - 1][f] = Math.min(left, v); left -= Math.min(left, v) }
      if (main) after.provinces[main - 1][f] = left
    }
    for (const n of list) for (const f of ['urban', 'infra', 'elevation', 'depth'] as const) if (src[f] !== undefined) after.provinces[n - 1][f] = src[f]
  }
}
/** 너무 작은 프로빈스를 가장 길게 맞닿은 같은 종류의 이웃에 붙인다. 이웃이 없는 섬은 둔다 */
export function absorbTiny(W: World, below: number): { world: World; merged: number } {
  noVector(W)
  let out = W, merged = 0
  for (let round = 0; round < 4; round++) {
    const m = measure(out), near = adjacency(out), to = new Map<number, number>()
    out.provinces.forEach((p, i) => {
      const n = i + 1
      if (m[n].count >= below) return
      const best = [...near[n]].filter(([k]) => out.provinces[k - 1].kind === p.kind && !to.has(k)).sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]
      if (best) to.set(n, best[0])
    })
    if (!to.size) break
    const next = begin(out)
    for (let i = 0; i < next.label.length; i++) { const t = to.get(next.label[i]); if (t) next.label[i] = t }
    for (const [a, b] of to) for (const f of ['population', 'output'] as const) { const v = out.provinces[a - 1][f]; if (v !== undefined) next.provinces[b - 1][f] = (next.provinces[b - 1][f] ?? 0) + v }
    const key = new Map([...to].map(([a, b]) => [out.provinces[a - 1].key, out.provinces[b - 1].key]))
    for (const c of next.cities) c.province = key.get(c.province) ?? c.province
    for (const c of next.countries) if (c.capital) c.capital = key.get(c.capital) ?? c.capital
    merged += to.size
    compactLabels(next)
    out = next
  }
  return { world: out, merged }
}
/** 경계를 매끈하게: 세 이웃 이상이 같은 다른 프로빈스면 그쪽으로 넘긴다 */
export function tidyBorders(W: World): World {
  noVector(W)
  const out = begin(W), near = new Int32Array(4), { w, h } = W
  for (let round = 0; round < 2; round++) for (let i = 0; i < out.label.length; i++) {
    const l = out.label[i]
    if (!l) continue
    around(i, w, h, W.view.wrap, near)
    for (let a = 0; a < 2; a++) { const c = near[a] >= 0 ? out.label[near[a]] : 0; if (!c || c === l || out.provinces[c - 1].kind !== out.provinces[l - 1].kind) continue; let n = 0; for (const j of near) if (j >= 0 && out.label[j] === c) n++; if (n >= 3) { out.label[i] = c; break } }
  }
  compactLabels(out)
  return out
}

// ----- 바다와 육지 -----
export interface SeaRule { colors?: string[]; tolerance?: number; /** 투명한 칸을 바다로 */ transparent?: boolean; /** 이 고도 이하를 바다로 */ level?: number }
/** 그림의 색이나 고도로 바다를 가른다 */
export function classify(W: World, p: Picture | null, rule: SeaRule): World {
  const land = new Uint8Array(W.land.length), colors = rule.colors?.map(fromHex) ?? [], tol = rule.tolerance ?? 0
  if (p && (p.w !== W.w || p.h !== W.h)) fail('sizeDiffers', { w: p.w, h: p.h })
  for (let i = 0; i < land.length; i++) {
    const c = p ? p.rgb[i] : 0
    const sea = rule.level !== undefined ? W.elevation[i] <= rule.level : c < 0 ? rule.transparent !== false : colors.some((s) => gap(s, c) <= tol)
    land[i] = sea ? LAND.sea : LAND.land
  }
  lakesOf(land, W)
  return settle({ ...W, land, origin: { ...W.origin, land: 'imported' } })
}
/** 가장 큰 물과 지도 가장자리에 닿은 물은 바다, 땅에 갇힌 물은 호수 */
export function lakesOf(land: Uint8Array, W: Pick<World, 'w' | 'h' | 'view'>) {
  const c = components(W.w, W.h, W.view.wrap, (i) => isWater(land[i]), () => true), rim = new Uint8Array(c.sizes.length)
  let top = 0
  c.sizes.forEach((n, k) => { if (n > c.sizes[top]) top = k })
  for (let y = 0; y < W.h; y++) for (let x = 0; x < W.w; x++) if (y === 0 || y === W.h - 1 || (!W.view.wrap && (x === 0 || x === W.w - 1))) { const k = c.id[y * W.w + x]; if (k >= 0) rim[k] = 1 }
  for (let i = 0; i < land.length; i++) { const k = c.id[i]; if (k >= 0) land[i] = k === top || rim[k] || c.sizes[k] > W.w * W.h * 0.004 ? LAND.sea : LAND.lake }
}
/** 프로빈스의 종류를 그 안의 칸에 맞춘다 */
export function settle(W: World): World {
  if (!W.provinces.length) return W
  const m = measure(W)
  return { ...W, provinces: W.provinces.map((p, i) => { const c = m[i + 1], kind: Kind = c.land * 2 >= c.count ? 'land' : c.sea >= c.lake ? 'sea' : 'lake'; return kind === p.kind || !c.count ? p : { ...p, kind } }) }
}
/** 프로빈스의 종류를 바꾸면 그 칸도 바뀐다 */
export function setKind(W: World, keys: string[], kind: Kind): World {
  const pick = new Set(keys), land = W.land.slice(), provinces = W.provinces.map((p) => (pick.has(p.key) ? { ...p, kind, ...(kind === 'land' ? {} : { state: undefined, population: undefined }) } : p))
  for (let i = 0; i < land.length; i++) { const l = W.label[i]; if (l && pick.has(W.provinces[l - 1].key)) land[i] = LAND[kind] }
  return { ...W, land, provinces, origin: { ...W.origin, land: 'edited' } }
}
/** 붓으로 바다 · 육지를 칠한다. 프로빈스가 이미 있으면 그 경계는 그대로 둔다 */
export function paintLand(W: World, at: Int32Array, v: number): World {
  const land = W.land.slice()
  for (const i of at) land[i] = v
  return settle({ ...W, land, origin: { ...W.origin, land: 'edited' } })
}

// ----- 표 -----
const COLS = ['key', 'r', 'g', 'b', 'hex', 'name', 'name_en', 'kind', 'terrain', 'climate', 'elevation', 'depth', 'population', 'urban', 'output', 'infra', 'resources', 'country', 'state', 'region', 'neighbors'] as const
/** 색상표와 속성표. 다시 불러올 수 있다 */
export function exportTable(W: World): string {
  const near = adjacency(W), state = new Map(W.states.map((s) => [s.id, s])), region = new Map(W.regions.map((s) => [s.id, s.name])), country = new Map(W.countries.map((c) => [c.id, c.name]))
  return writeCsv([...COLS], W.provinces.map((p, i) => {
    const c = fromHex(p.rgb), s = p.state ? state.get(p.state) : undefined
    return [p.key, c >> 16, (c >> 8) & 255, c & 255, p.rgb, p.name, p.names?.en, p.kind, p.terrain, p.climate, p.elevation, p.depth, p.population, p.urban, p.output, p.infra, Object.entries(p.resources ?? {}).map(([k, v]) => k + '=' + v).join(' '), p.country ? country.get(p.country) ?? p.country : '', s?.name, s?.region ? region.get(s.region) : '', [...near[i + 1].keys()].sort((a, b) => a - b).map((n) => W.provinces[n - 1].key).join(' ')]
  }))
}
export interface Joined { world: World; matched: number; /** 지도에 없는 줄 */ unknown: number; /** 같은 색이나 ID가 두 번 나온 줄 */ duplicates: string[]; by: 'key' | 'rgb' | 'name' }
const norm = (s: string) => s.toLowerCase().replace(/[\s_-]/g, '')
/** 표의 줄을 ID, 색, 이름 차례로 프로빈스에 잇는다. 같은 색이 두 번 나오면 먼저 나온 줄만 쓰고 알린다 */
export function joinTable(W: World, text: string): Joined {
  let t = readCsv(text)
  // 머리줄 없이 번호;R;G;B;이름만 적은 색상표
  if (t.columns.length >= 4 && t.columns.slice(0, 4).every((c) => /^\d+$/.test(c))) t = { columns: ['id', 'r', 'g', 'b', 'name', ...t.columns.slice(5).map((_, i) => 'x' + (i + 1))].slice(0, Math.max(5, t.columns.length)), rows: [t.columns, ...t.rows] }
  const col = t.columns.map(norm), find = (...n: string[]) => col.findIndex((c) => n.includes(c)), r = find('r', 'red'), g = find('g', 'green'), b = find('b', 'blue'), hex = find('hex', 'rgb', 'color', 'colour', '색'), key = find('key', 'provinceid', '프로빈스id'), name = find('name', 'province', '이름', 'provincename')
  const byKey = new Map(W.provinces.map((p) => [p.key, p.key])), byRgb = new Map(W.provinces.map((p) => [p.rgb, p.key])), byName = new Map(W.provinces.map((p) => [norm(p.name), p.key]))
  const color = (x: string[]) => { if (r >= 0 && g >= 0 && b >= 0) { const v = [x[r], x[g], x[b]].map(Number); return v.every((n) => Number.isInteger(n) && n >= 0 && n < 256) && x[r] !== '' ? toHex((v[0] << 16) | (v[1] << 8) | v[2]) : '' } const h = hex >= 0 ? x[hex]?.toLowerCase().replace(/^(0x|#)?/, '#') : ''; return /^#[\da-f]{6}$/.test(h) ? h : '' }
  const ways = ([['key', key >= 0 ? (x: string[]) => byKey.get(x[key]) : null, (x: string[]) => x[key]], ['rgb', r >= 0 || hex >= 0 ? (x: string[]) => byRgb.get(color(x)) : null, color], ['name', name >= 0 ? (x: string[]) => byName.get(norm(x[name] ?? '')) : null, (x: string[]) => x[name]]] as const)
  const best = ways.flatMap(([by, to, tag]) => (to ? [{ by, to, tag, n: t.rows.filter((x) => to(x)).length }] : [])).sort((a, b) => b.n - a.n)[0]
  if (!best) return fail('tableColumns')
  if (!best.n) return fail('tableMatch')
  const seen = new Set<string>(), duplicates: string[] = [], skip = new Set([key, r, g, b, hex].filter((i) => i >= 0)), columns = [...W.attrs.columns], index = t.columns.map((c, i) => { if (skip.has(i) || !c || norm(c) === 'neighbors') return -1; const k = columns.indexOf(c); return k >= 0 ? k : columns.push(c) - 1 }), rows: World['attrs']['rows'] = { ...W.attrs.rows }
  let matched = 0, unknown = 0
  for (const x of t.rows) {
    const tag = best.tag(x) ?? '', p = best.to(x)
    if (tag && seen.has(tag)) { duplicates.push(tag); continue }
    if (tag) seen.add(tag)
    if (!p) { unknown++; continue }
    matched++
    const line = [...(rows[p] ?? [])]
    index.forEach((k, i) => { if (k < 0) return; const v = x[i] ?? '', n = Number(v.replace(/,/g, '')); if (v !== '') line[k] = Number.isFinite(n) ? n : v })
    for (let k = 0; k < columns.length; k++) line[k] ??= ''
    rows[p] = line
  }
  return { world: { ...W, attrs: { columns, rows } }, matched, unknown, duplicates: duplicates.slice(0, 200), by: best.by }
}
