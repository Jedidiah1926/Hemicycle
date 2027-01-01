// 이동망. 이웃 관계에 다리 · 해협 · 항로를 더해 거리와 경로, 이어진 땅을 구한다.
// 걸리는 날은 전쟁 엔진의 보통 부대와 같은 설계값이고 실측값이 아니다.
import { defaultCatalog } from '../warfare/catalog'
import { pace, spread } from '../warfare/move'
import type { Atlas } from './atlas'
import type { Id, Key, LinkKind } from './types'

const SAIL = 0.3 * pace, BOARD = 0.5 * pace, LAND = { port: 0.25 * pace, beach: pace }
/** 마른땅처럼 건너는 연결의 걸리는 시간 배율 */
const OVERLAND: Partial<Record<LinkKind, number>> = { bridge: 1, tunnel: 1, strait: 1.5, road: 0.8, rail: 0.5 }
const WATER: LinkKind[] = ['sea', 'canal', 'ferry']
const move = new Map(defaultCatalog.terrains!.map((t) => [t.id, t.move]))
// 지도 편집기의 지형 이름을 전쟁 엔진의 지형에 맞춘다
for (const [a, b] of [['wetland', 'marsh'], ['farmland', 'plains'], ['ice', 'hills'], ['plateau', 'hills']]) move.set(a, move.get(b)!)

export type Mode = 'any' | 'land' | 'sea'
export interface Options { mode?: Mode; /** false인 곳은 지나가지 못한다. 출발지와 목적지는 묻지 않는다 */ pass?: (key: Key) => boolean }
export interface Step { key: Key; /** 배로 지나는 곳 */ sea: boolean; /** 여기까지 걸린 날 */ days: number; via?: LinkKind }
export interface Route { steps: Step[]; days: number; /** 지도 단위 */ length: number; km: number | null }
export interface Part {
  keys: Key[]
  area: number
  /** main 본토 · island 다른 나라와 땅이 닿지 않음 · exclave 다른 나라 너머의 땅 */
  kind: 'main' | 'island' | 'exclave'
  /** 사방을 둘러싼 나라. 바다에도 닿지 않을 때만 */
  within: Id | null
  /** 자기 땅과 바다만 지나 본토에 닿는가 */
  linked: boolean
}
interface Edge { to: number; cost: number; via?: LinkKind }

export type Network = ReturnType<typeof createNetwork>
export function createNetwork(a: Atlas) {
  let built = -1, keys: Key[] = [], at = new Map<Key, number>(), land: Edge[][] = [], wet: Edge[][] = [], water: boolean[] = []
  const site = (k: Key) => a.topology.site(k)!
  const distance = (p: Key, q: Key) => { const s = a.topology.site(p), t = a.topology.site(q); return s && t ? Math.hypot(s.x - t.x, s.y - t.y) : Infinity }
  // 0…n−1은 땅 위, n…2n−1은 그 프로빈스의 바다(또는 앞바다)
  function build() {
    const v = a.version('shapes', 'links', 'records')
    if (v === built) return
    built = v
    keys = a.keys(); at = new Map(keys.map((k, i) => [k, i]))
    const n = keys.length, step = a.topology.step, far = (i: number, j: number) => Math.min(4, Math.max(0.35, distance(keys[i], keys[j]) / step))
    water = keys.map((k) => a.kind(k) !== 'land')
    const rough = keys.map((k) => {
      const infra = a.value(k, 'infra')?.value
      return (move.get(a.value(k, 'terrain')?.value ?? 'plains') ?? 1) * (1.5 - (infra ?? 50) / 125)
    })
    const ports = keys.map((k) => (a.value(k, 'transport')?.value.port ?? 0) > 0)
    const pairs = (i: number, j: number) => (i < j ? i * n + j : j * n + i), links = new Map<number, { kinds: LinkKind[]; length?: number }>()
    for (const l of a.links()) {
      const i = at.get(l.a), j = at.get(l.b)
      if (i == null || j == null || !l.open) continue
      const p = links.get(pairs(i, j))
      if (p) p.kinds.push(l.kind); else links.set(pairs(i, j), { kinds: [l.kind], length: l.length })
    }
    land = keys.map(() => []); wet = keys.map(() => [])
    const both = (list: Edge[][], i: number, j: number, cost: number, via?: LinkKind) => { list[i].push({ to: j, cost, via }); list[j].push({ to: i, cost, via }) }
    const dry = (i: number, j: number, times: number, via?: LinkKind) => both(land, i, j, pace * far(i, j) * (rough[i] + rough[j]) / 2 * times, via)
    const afloat = new Set<number>()
    keys.forEach((k, i) => {
      for (const q of a.borders(k).keys()) {
        const j = at.get(q)!
        if (j < i) continue
        const l = links.get(pairs(i, j))?.kinds ?? []
        if (l.includes('barrier')) continue
        if (!water[i] && !water[j]) {
          const best = l.flatMap((x) => (OVERLAND[x] != null ? [[OVERLAND[x]!, x] as const] : [])).sort((p, r) => p[0] - r[0])[0]
          // 맞닿은 땅에 놓은 다리는 강을 건너기 쉽게 할 뿐, 없는 길보다 느려지지 않는다
          dry(i, j, Math.min(1, best?.[0] ?? 1), best?.[1])
        } else if (water[i] && water[j]) both(wet, i, j, SAIL * far(i, j))
        else { const [s, t] = water[i] ? [j, i] : [i, j]; land[s].push({ to: n + t, cost: BOARD + SAIL * far(s, t) / 2 }); wet[t].push({ to: -1 - s, cost: ports[s] ? LAND.port : LAND.beach }) }
      }
    })
    const lane = (i: number, j: number, via?: LinkKind) => { afloat.add(i); afloat.add(j); both(wet, i, j, SAIL * far(i, j), via) }
    for (const [p, { kinds }] of links) {
      const i = Math.floor(p / n), j = p % n, touch = a.borders(keys[i]).has(keys[j])
      for (const via of kinds) {
        if (WATER.includes(via)) lane(i, j, via)
        else if (OVERLAND[via] != null && !touch && !water[i] && !water[j]) dry(i, j, OVERLAND[via]!, via)
      }
    }
    if (!water.some(Boolean)) {
      // 바다 프로빈스가 없는 지도는 마주 보는 해안끼리 항로를 잇는다. 전쟁 엔진과 같은 기준이다
      const shore = new Set(keys.filter((k) => a.coast(k)?.value))
      for (const k of shore) {
        const s = site(k), i = at.get(k)!
        for (const q of a.topology.nearest(s.x, s.y, 9, (x) => shore.has(x) && x !== k && !a.borders(k).has(x)).slice(0, 3)) {
          const j = at.get(q)!
          if (distance(k, q) <= 5 * step && !wet[i].some((e) => e.to === j)) lane(i, j)
        }
        for (const q of a.borders(k).keys()) if (shore.has(q) && q > k) lane(i, at.get(q)!)
      }
      // 그래도 떨어진 섬은 가장 가까운 해안과 잇는다. 작은 무리부터 하나씩 합친다
      const root = keys.map((_, i) => i), find = (i: number): number => { while (root[i] !== i) i = root[i] = root[root[i]]; return i }
      for (const l of [land, wet]) l.forEach((e, i) => { for (const { to } of e) root[find(i)] = find(to) })
      const groups = new Map<number, number[]>()
      for (const k of shore) { const i = at.get(k)!, r = find(i); groups.set(r, [...(groups.get(r) ?? []), i]) }
      for (const own of [...groups.values()].sort((p, q) => p.length - q.length || p[0] - q[0]).slice(0, -1)) {
        let best: [number, number, number] | null = null
        for (const i of own) {
          const s = site(keys[i]), q = a.topology.nearest(s.x, s.y, 1, (x) => shore.has(x) && find(at.get(x)!) !== find(i))[0], d = q == null ? Infinity : distance(keys[i], q)
          if (q != null && (!best || d < best[0])) best = [d, i, at.get(q)!]
        }
        if (best) { lane(best[1], best[2]); root[find(best[1])] = find(best[2]) }
      }
    }
    for (const i of afloat) if (!water[i]) { land[i].push({ to: n + i, cost: BOARD }); wet[i].push({ to: -1 - i, cost: ports[i] ? LAND.port : LAND.beach }) }
  }
  /** wet의 도착지: 0 이상이면 바다, 음수면 뭍 */
  function run(from: number[], o: Options, stop: number) {
    const n = keys.length, mode = o.mode ?? 'any', ok = (i: number) => !o.pass || i === stop || o.pass(keys[i])
    return spread(2 * n, from.map((i) => [water[i] ? n + i : i, 0]), (v, go) => {
      if (v < n) { for (const e of land[v]) if (e.to < n ? mode !== 'sea' && ok(e.to) : mode !== 'land' && ok(e.to - n)) go(e.to, e.cost) }
      // 남의 앞바다는 지날 수 있고 뭍에 오를 때만 허락을 묻는다. 바다 프로빈스는 그 자체를 묻는다
      else for (const e of wet[v - n]) { const j = e.to < 0 ? -1 - e.to : e.to; if (e.to >= 0 ? !water[j] || ok(j) : ok(j)) go(e.to < 0 ? j : n + j, e.cost) }
    }, stop >= 0 && water[stop] ? n + stop : stop)
  }
  function route(from: Key, to: Key, o: Options = {}): Route | null {
    build()
    const i = at.get(from), j = at.get(to), n = keys.length
    if (i == null || j == null) return null
    const { d, prev } = run([i], o, j), end = water[j] ? n + j : j
    if (!Number.isFinite(d[end])) return null
    const steps: Step[] = []
    const via = (v: number) => { const p = prev[v], e = p < 0 ? undefined : (p < n ? land[p] : wet[p - n]).find((x) => (p < n ? x.to === v : x.to === (v < n ? -1 - v : v - n))); return e?.via ? { via: e.via } : {} }
    for (let v = end; v >= 0; v = prev[v]) {
      const p = prev[v], port = p >= 0 && p % n === v % n
      if (port && p < n) continue // 항구에서 배에 타는 것은 따로 적지 않는다
      // 배에서 내린 곳은 배로 닿은 한 단계로 적는다
      steps.unshift({ key: keys[v % n], sea: v >= n || port, days: d[v], ...via(port ? p : v) })
      if (port) v = p
    }
    const length = steps.reduce((m, s, k) => m + (k ? distance(steps[k - 1].key, s.key) : 0), 0)
    return { steps, days: d[end], length, km: a.doc.scale == null ? null : length * a.doc.scale }
  }
  /** 가장 가까운 출발지에서 걸리는 날. 닿지 못하는 곳은 들어 있지 않다 */
  function reach(from: Iterable<Key>, o: Options & { days?: number } = {}): Map<Key, number> {
    build()
    const n = keys.length, { d } = run([...from].flatMap((k) => at.get(k) ?? []), o, -1), out = new Map<Key, number>()
    keys.forEach((k, i) => { const v = water[i] ? d[n + i] : d[i]; if (v <= (o.days ?? Infinity) && v < Infinity) out.set(k, v) })
    return out
  }
  /** 땅으로 이어진 덩어리. 다리와 해협은 이어진 것으로 본다. 넓은 것부터 */
  function components(list: Iterable<Key>, o: { links?: boolean } = {}): Key[][] {
    build()
    const left = new Set([...list].filter((k) => at.has(k))), out: [number, Key[]][] = []
    for (const k of left) {
      const part = [k]
      left.delete(k)
      for (let i = 0; i < part.length; i++) {
        const w = water[at.get(part[i])!]
        const near = o.links === false ? a.borders(part[i]).keys() : (w ? wet : land)[at.get(part[i])!].flatMap((e) => (e.to >= 0 && e.to < keys.length ? [keys[e.to]] : []))
        for (const q of near) if (left.has(q) && water[at.get(q)!] === w) { left.delete(q); part.push(q) }
      }
      out.push([part.reduce((m, q) => m + site(q).geo.area, 0), part])
    }
    return out.sort((p, q) => q[0] - p[0]).map((p) => p[1])
  }
  /** 나라의 땅을 본토 · 섬 · 월경지로 나눈다. by를 controller로 두면 실제로 쥔 땅을 본다 */
  function territory(id: Id, by: 'owner' | 'controller' = 'owner'): Part[] {
    const who = by === 'owner' ? a.owner : a.controller, list = (by === 'owner' ? a.members('owner', id) : a.keys().filter((k) => who(k) === id)).filter((k) => a.kind(k) === 'land')
    const parts = components(list), capital = a.capital(id), first = Math.max(0, parts.findIndex((p) => capital != null && p.includes(capital)))
    if (!parts.length) return []
    const own = new Set(list), home = reach([parts[first][0]], { pass: (k) => own.has(k) || a.kind(k) !== 'land' })
    return [parts[first], ...parts.filter((_, i) => i !== first)].map((p, i) => {
      const around = new Set<Id>()
      let open = false
      for (const k of p) { if (a.coast(k)?.value) open = true; for (const q of a.borders(k).keys()) if (a.kind(q) === 'land' && !own.has(q)) around.add(who(q)) }
      return { keys: p, area: p.reduce((n, k) => n + site(k).geo.area, 0), kind: !i ? 'main' : around.size ? 'exclave' : 'island', within: !open && around.size === 1 ? [...around][0] || null : null, linked: home.has(p[0]) }
    })
  }
  /** 국경을 맞댄 나라와 맞닿은 길이 */
  function neighbours(id: Id, by: 'owner' | 'controller' = 'owner'): Map<Id, number> {
    const who = by === 'owner' ? a.owner : a.controller, out = new Map<Id, number>()
    for (const k of by === 'owner' ? a.members('owner', id) : a.keys().filter((x) => who(x) === id)) for (const [q, n] of a.borders(k)) { const w = who(q); if (w && w !== id) out.set(w, (out.get(w) ?? 0) + n) }
    return out
  }
  /** 행정 접근성. 적힌 값이 없으면 수도와 소속 행정구역의 중심지까지 걸리는 날로 어림한다 (설계값) */
  let accessed = -1, near = new Map<Id, Map<Key, number>>()
  function access(k: Key) {
    const known = a.value(k, 'access')
    if (known) return known
    const v = a.version('shapes', 'links', 'records', 'owner', 'units', 'capitals', 'admin', 'parent')
    if (v !== accessed) { accessed = v; near = new Map() }
    const id = a.owner(k), seat = id ? a.capital(id) : null
    if (!seat || a.kind(k) !== 'land') return null
    let from = near.get(id)
    if (!from) near.set(id, from = reach([seat]))
    const days = from.get(k), local = a.place(k).units.map((u) => u.capital).filter((c): c is Key => !!c && c !== seat)
    const hops = local.length ? Math.min(...local.map((c) => { let m = near.get('@' + c); if (!m) near.set('@' + c, m = reach([c])); return m.get(k) ?? Infinity })) : Infinity
    // 지방 중심지는 수도까지의 거리를 반까지만 덜어 준다
    const felt = Math.min(days ?? Infinity, (days ?? 120) / 2 + hops)
    return { value: 100 / (1 + felt / 40), origin: 'derived' as const }
  }
  return {
    distance, route, reach, components, territory, neighbours, access,
    /** 땅으로 · 바다로 바로 이어진 곳 */
    links(k: Key) {
      build()
      const i = at.get(k), n = keys.length
      if (i == null) return { land: [], sea: [] }
      const sea = new Set<Key>()
      for (const e of land[i]) if (e.to >= n && e.to - n !== i) sea.add(keys[e.to - n])
      for (const e of wet[i]) if (e.to >= 0) sea.add(keys[e.to])
      return { land: [...new Set(land[i].flatMap((e) => (e.to < n ? [keys[e.to]] : [])))], sea: [...sea] }
    },
  }
}
