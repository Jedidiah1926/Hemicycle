// 선거구 획정 — 기존 지도의 행정 단위를 묶어 선거구를 만든다. 지도 원본은 바꾸지 않는다.
// 선거구의 이름표(id)는 그 안의 단위 하나(대표 단위)의 키다. 개표 결과 · 당선자 · 기록이 모두 이 키로 남아 기존 형식과 맞는다.
import { districtWinners } from '../../election'
import { components, links, type Graph } from './geometry'

export type Votes = Record<string, number>
export type Unit = {
  id: string
  /** 획정에 쓰는 인구(마지막 인구조사) */
  pop: number
  voters: number
  region?: string
  /** 정당별 지지 몫 — 표로 셀 때는 voters를 곱한다 */
  votes: Votes
}
export type Plan = {
  /** 단위 → 선거구(대표 단위의 키) */
  of: Record<string, string>
  seats: Record<string, number>
  names?: Record<string, string>
}
export type Rules = {
  /** 선거구 하나의 의석 범위 — 1~1은 소선거구, 2~5는 중대선거구 */
  min: number
  max: number
  /** 의석당 인구가 평균에서 벗어나도 되는 폭(%) */
  tolerance: number
  regions: boolean
  contiguous: boolean
  islands: boolean
}
export type Row = {
  id: string
  units: string[]
  pop: number
  voters: number
  seats: number
  /** 의석당 인구의 편차. 0.1이면 평균보다 10% 많다 */
  deviation: number
  votes: Votes
  area: number
  perimeter: number
  /** Polsby–Popper: 원이면 1 */
  compactness: number
  parts: number
  island: boolean
  regions: string[]
}
export type IssueKind = 'deviation' | 'indivisible' | 'gap' | 'island' | 'region' | 'magnitude' | 'seats'
export type Issue = { kind: IssueKind; id: string; value: number }
export type Random = () => number

const finite = (v: unknown, low = 0) => (typeof v === 'number' && Number.isFinite(v) && v > low ? v : low)
export const tally = (votes: Votes, add: Votes, w: number) => {
  for (const id in add) votes[id] = (votes[id] ?? 0) + finite(add[id]) * w
}
export function members(plan: Plan) {
  const map = new Map<string, string[]>()
  for (const [unit, id] of Object.entries(plan.of)) {
    const list = map.get(id)
    if (list) list.push(unit)
    else map.set(id, [unit])
  }
  return map
}
/** 단위 하나가 곧 선거구 하나인 지금까지의 방식 */
export function identity(seats: Record<string, number>): Plan {
  return { of: Object.fromEntries(Object.keys(seats).map((k) => [k, k])), seats: { ...seats } }
}
/** 대표 단위가 다른 선거구로 옮겨 갔으면 남은 단위 가운데 인구가 가장 많은 곳을 대표로 삼는다. 없는 단위는 버린다 */
export function normalize(plan: Plan, units: Unit[]): Plan {
  const byId = new Map(units.map((u) => [u.id, u])), of: Plan['of'] = {}, seats: Plan['seats'] = {}, names: Record<string, string> = {}
  const groups = new Map<string, Unit[]>()
  for (const u of units) {
    const id = plan.of[u.id] ?? u.id
    groups.set(id, [...(groups.get(id) ?? []), u])
  }
  for (const [id, list] of groups) {
    const head = list.some((u) => u.id === id) && byId.has(id) ? id : list.reduce((a, b) => (b.pop > a.pop ? b : a)).id
    for (const u of list) of[u.id] = head
    seats[head] = Math.max(0, Math.round(finite(plan.seats[id])))
    if (plan.names?.[id]) names[head] = plan.names[id]
  }
  return { of, seats, ...(Object.keys(names).length ? { names } : {}) }
}
export function rows(plan: Plan, units: Unit[], graph?: Graph): Row[] {
  const at = new Map(units.map((u, i) => [u.id, i])), total = units.reduce((n, u) => n + finite(u.pop), 0)
  const all = Object.values(plan.seats).reduce((n, v) => n + v, 0), quota = all ? total / all : 0
  return [...members(plan)].map(([id, list]) => {
    const idx = list.map((k) => at.get(k)).filter((i): i is number => i != null)
    const votes: Votes = {}, inside = new Set(idx), regions = new Set<string>()
    let pop = 0, voters = 0, area = 0, perimeter = 0
    for (const i of idx) {
      const u = units[i]
      pop += finite(u.pop)
      voters += finite(u.voters)
      tally(votes, u.votes, finite(u.voters))
      if (u.region) regions.add(u.region)
      if (!graph) continue
      area += graph.geo[i].area
      perimeter += graph.geo[i].perimeter
      for (const [j, shared] of graph.border[i]) if (inside.has(j)) perimeter -= shared
    }
    const parts = graph ? components(idx, (i) => graph.border[i].keys()).length : 1
    const joined = graph && parts > 1
      ? components(idx, function* (i) { yield* graph.border[i].keys(); yield* graph.bridge[i].keys() }).length : 1
    const seats = plan.seats[id] ?? 0
    return {
      id, units: list, pop, voters, seats, votes, area, perimeter,
      deviation: seats && quota ? pop / seats / quota - 1 : 0,
      compactness: perimeter > 0 ? Math.min(1, (4 * Math.PI * area) / perimeter ** 2) : 0,
      parts, island: parts > 1 && joined === 1, regions: [...regions],
    }
  })
}
export function audit(list: Row[], rules: Rules, seats?: number): Issue[] {
  const out: Issue[] = [], sum = list.reduce((n, r) => n + r.seats, 0)
  if (seats != null && sum !== seats) out.push({ kind: 'seats', id: '', value: sum - seats })
  for (const r of list) {
    if (!r.seats) continue
    const single = r.units.length === 1
    if (Math.abs(r.deviation) * 100 > rules.tolerance + 1e-6)
      out.push({ kind: single && r.deviation > 0 ? 'indivisible' : 'deviation', id: r.id, value: r.deviation * 100 })
    if (r.seats < rules.min || r.seats > rules.max)
      out.push({ kind: single && r.seats > rules.max ? 'indivisible' : 'magnitude', id: r.id, value: r.seats })
    if (rules.contiguous && r.parts > 1) out.push({ kind: r.island && rules.islands ? 'island' : 'gap', id: r.id, value: r.parts })
    if (rules.regions && r.regions.length > 1) out.push({ kind: 'region', id: r.id, value: r.regions.length })
  }
  return out
}
/** 생트라귀(웹스터) 방식으로 의석을 나눈다. 최소를 채울 수 없으면 null */
export function apportion(weights: number[], seats: number, min = 1, caps?: number[]): number[] | null {
  const out = weights.map(() => min)
  let left = seats - min * weights.length
  if (left < 0 || !weights.length) return null
  while (left-- > 0) {
    let best = -1, high = -1
    for (let i = 0; i < out.length; i++) {
      if (caps && out[i] >= caps[i]) continue
      const v = finite(weights[i]) / (out[i] + 0.5)
      if (v > high) { high = v; best = i }
    }
    if (best < 0) return null
    out[best]++
  }
  return out
}
/** 게임의 개표 공식에서 개표 변동만 뺀 예상 당선 의석 */
export function project(list: Pick<Row, 'id' | 'votes' | 'seats'>[], run?: (id: string) => boolean) {
  const seats: Record<string, number> = {}, wins: Record<string, Record<string, number>> = {}
  for (const r of list) {
    const field = Object.entries(r.votes).filter(([id]) => !run || run(id)).map(([id, w]) => ({ id, w }))
    if (!r.seats || !field.some((f) => f.w > 0)) continue
    const won: Record<string, number> = (wins[r.id] = {})
    for (const id of districtWinners(field, r.seats, () => 0, () => 0)) {
      won[id] = (won[id] ?? 0) + 1
      seats[id] = (seats[id] ?? 0) + 1
    }
  }
  return { seats, wins }
}

// ---- 수동 편집 ----
export function move(plan: Plan, units: Unit[], unit: string, to: string): Plan {
  return normalize({ ...plan, of: { ...plan.of, [unit]: to } }, units)
}
export function merge(plan: Plan, units: Unit[], a: string, b: string): Plan {
  if (a === b) return plan
  const of = Object.fromEntries(Object.entries(plan.of).map(([k, id]) => [k, id === b ? a : id]))
  const seats = { ...plan.seats, [a]: (plan.seats[a] ?? 0) + (plan.seats[b] ?? 0) }
  delete seats[b]
  return normalize({ ...plan, of, seats }, units)
}
/** 선거구 하나를 인구가 비슷한 둘로 나눈다. 단위가 하나뿐이거나 의석이 모자라면 그대로 둔다 */
export function split(plan: Plan, units: Unit[], graph: Graph, id: string, random: Random): Plan {
  const idx = units.map((_, i) => i).filter((i) => plan.of[units[i].id] === id), seats = plan.seats[id] ?? 0
  if (idx.length < 2 || seats < 2) return plan
  const cut = bisect(idx, seats, { units, graph, rules: { min: 1, max: 1, tolerance: 0, regions: false, contiguous: true, islands: true }, random }, 40)
  if (!cut) return plan
  const of = { ...plan.of }, next = { ...plan.seats }
  delete next[id]
  cut.forEach(([part, n]) => {
    const head = part.some((i) => units[i].id === id) ? id : units[part[0]].id
    part.forEach((i) => { of[units[i].id] = head })
    next[head] = n
  })
  return normalize({ ...plan, of, seats: next }, units)
}
export function reapportion(plan: Plan, units: Unit[], rules: Rules, seats: number): Plan {
  const list = rows(plan, units)
  const given = spread(list.map((r) => r.pop), list.map((r) => r.units.length), rules, seats)
  return given ? { ...plan, seats: Object.fromEntries(list.map((r, i) => [r.id, given[i]])) } : plan
}
// 나눌 수 없는 단위 하나짜리 선거구만 상한을 넘길 수 있다. 그래도 자리가 남으면 상한을 한 칸씩 푼다
function spread(pops: number[], sizes: number[], rules: Rules, seats: number) {
  const total = pops.reduce((a, b) => a + b, 0), quota = total / seats
  for (let extra = 0; extra < 40; extra++)
    for (const low of [rules.min, 1]) {
      const caps = pops.map((p, i) => (sizes[i] === 1 ? Math.max(rules.max, Math.ceil(p / quota)) : rules.max) + extra)
      const given = apportion(pops, seats, low, caps)
      if (given) return given
    }
  return apportion(pops, seats, 1) ?? apportion(pops, seats, 0)
}

// ---- 자동 획정 ----
type Job = { units: Unit[]; graph: Graph; rules: Rules; random: Random }
// 무작위 신장 트리를 그려 한 변을 끊는다 — 재조합(ReCom) 방식에서 선거구를 가르는 단계
// (DeFord, Duchin, & Solomon, 2021, https://doi.org/10.1162/99608f92.eb30390f)
function bisect(nodes: number[], seats: number, job: Job, tries: number): [number[], number][] | null {
  const { units, graph, rules, random } = job, inside = new Set(nodes)
  const total = nodes.reduce((n, i) => n + finite(units[i].pop), 0) || 1, quota = total / seats
  const edges: [number, number][] = []
  for (const i of nodes) for (const j of graph.border[i].keys()) if (i < j && inside.has(j)) edges.push([i, j])
  const extra = links(components(nodes, function* (i) { for (const j of graph.border[i].keys()) if (inside.has(j)) yield j }), graph.geo)
  let best: { error: number; part: Set<number>; seats: number } | null = null
  for (let t = 0; t < tries; t++) {
    const root = new Map(nodes.map((i) => [i, i])), tree = new Map<number, number[]>(nodes.map((i) => [i, []]))
    const find = (i: number): number => {
      let r = i
      while (root.get(r) !== r) r = root.get(r)!
      while (root.get(i) !== r) { const n = root.get(i)!; root.set(i, r); i = n }
      return r
    }
    const ranked = edges.map((e) => [random(), e] as const).sort((a, b) => a[0] - b[0]).map((e) => e[1])
    for (const [i, j] of [...ranked, ...extra]) {
      const a = find(i), b = find(j)
      if (a === b) continue
      root.set(a, b)
      tree.get(i)!.push(j)
      tree.get(j)!.push(i)
    }
    const order = [nodes[Math.floor(random() * nodes.length)]], parent = new Map<number, number>([[order[0], -1]])
    for (let k = 0; k < order.length; k++)
      for (const j of tree.get(order[k])!) if (!parent.has(j)) { parent.set(j, order[k]); order.push(j) }
    const pop = new Map<number, number>(), count = new Map<number, number>()
    for (let k = order.length - 1; k > 0; k--) {
      const i = order[k], p = parent.get(i)!
      const w = (pop.get(i) ?? 0) + finite(units[i].pop), c = (count.get(i) ?? 0) + 1
      pop.set(p, (pop.get(p) ?? 0) + w)
      count.set(p, (count.get(p) ?? 0) + c)
      const low = seats >= 2 * rules.min ? Math.max(1, rules.min) : 1, high = seats - low
      const n = Math.max(low, Math.min(high, Math.round(w / quota)))
      // 치우친 쪽이 작을수록 편차가 커지므로 의석당 편차로 재고, 지나치게 한쪽으로 쏠린 자르기는 조금 덜 좋게 본다
      const error = Math.max(Math.abs(w / n / quota - 1), Math.abs((total - w) / (seats - n) / quota - 1)) +
        0.04 * Math.abs(n / seats - 0.5)
      if (best && error >= best.error) continue
      const part = new Set([i])
      for (let q = k; q < order.length; q++) if (part.has(parent.get(order[q])!)) part.add(order[q])
      best = { error, part, seats: n }
    }
  }
  if (!best) return null
  const { part, seats: n } = best
  return [[[...part], n], [nodes.filter((i) => !part.has(i)), seats - n]]
}
function carve(nodes: number[], seats: number, job: Job): [number[], number][] {
  const { min, max } = job.rules
  if (nodes.length < 2 || seats < 2 || (seats <= max && seats < 2 * Math.max(min, Math.ceil(max / 2) + 1))) return [[nodes, seats]]
  const cut = bisect(nodes, seats, job, nodes.length > 60 ? 6 : 14)
  return cut ? cut.flatMap(([part, n]) => carve(part, n, job)) : [[nodes, seats]]
}
/** 처음부터 새로 그린다 */
export function draw(job: Job & { seats: number }): Plan | null {
  const { units, rules, seats } = job, all = units.map((_, i) => i).filter((i) => units[i].pop > 0)
  if (!all.length || seats < 1) return null
  const groups = new Map<string, number[]>()
  for (const i of all) {
    const k = rules.regions ? (units[i].region ?? '') : ''
    groups.set(k, [...(groups.get(k) ?? []), i])
  }
  let lots = [...groups.values()]
  let given = apportion(lots.map((l) => l.reduce((n, i) => n + units[i].pop, 0)), seats)
  if (!given) { lots = [all]; given = [seats] }
  const pieces = lots.flatMap((l, k) => carve(l, given[k], job))
  const plan: Plan = { of: {}, seats: {} }
  for (const [part, n] of pieces) {
    const head = part.reduce((a, b) => (units[b].pop > units[a].pop ? b : a))
    for (const i of part) plan.of[units[i].id] = units[head].id
    plan.seats[units[head].id] = n
  }
  for (const u of units) plan.of[u.id] ??= u.id
  for (const id of new Set(Object.values(plan.of))) plan.seats[id] ??= 0
  return plan
}
/** 지금 경계를 되도록 지키면서 의석을 다시 나누고, 편차가 큰 곳만 이웃과 주고받는다 */
export function rebalance(job: Job & { seats: number; plan: Plan }): Plan {
  const { units, graph, rules, seats } = job
  // 의석 범위가 바뀌어(소선거구 → 중대선거구) 지금 구역으로는 맞출 수 없으면 새로 그린다
  if (Object.keys(job.plan.seats).length * rules.min > seats) return draw(job) ?? job.plan
  let plan = reapportion(normalize(job.plan, units), units, rules, seats)
  for (let n = 0; n < 12; n++) {
    const list = rows(plan, units, graph), small = list.filter((r) => r.seats && r.deviation * 100 < -rules.tolerance * 1.5)
      .sort((a, b) => a.deviation - b.deviation)
    let done = false
    for (const r of small) {
      const near = neighbours(plan, units, graph, r.id).map((id) => list.find((x) => x.id === id)!)
        .filter((x) => x?.seats && (!rules.regions || [...new Set([...x.regions, ...r.regions])].length < 2))
      const share = list.reduce((a, x) => a + x.pop, 0) / seats
      const fit = near.map((x) => {
        const n = Math.max(1, Math.round((x.pop + r.pop) / share))
        return { x, n, error: Math.abs((x.pop + r.pop) / n / share - 1) }
      }).filter((f) => f.n <= rules.max && f.error * 100 <= rules.tolerance).sort((a, b) => a.error - b.error)[0]
      if (!fit || fit.n >= fit.x.seats + r.seats) continue
      const next = reapportion(merge(plan, units, fit.x.id, r.id), units, rules, seats)
      if (strain(next, units, rules) >= strain(plan, units, rules)) continue
      plan = next
      done = true
      break
    }
    if (!done) break
  }
  return refine({ ...job, plan, steps: Math.min(4000, units.length * 12), keep: job.plan })
}
const strain = (plan: Plan, units: Unit[], rules: Rules) =>
  rows(plan, units).reduce((n, r) => n + Math.max(0, Math.abs(r.deviation) * 100 - rules.tolerance) ** 2, 0)
export function neighbours(plan: Plan, units: Unit[], graph: Graph, id: string) {
  const out = new Set<string>()
  units.forEach((u, i) => {
    if (plan.of[u.id] !== id) return
    for (const map of [graph.border[i], graph.bridge[i]])
      for (const j of map.keys()) if (plan.of[units[j].id] !== id) out.add(plan.of[units[j].id])
  })
  return [...out]
}
type Aim = {
  /** 이 정당들의 의석을 늘리는 쪽으로 그린다 (게리맨더링) */
  bloc?: string[]
  /** 처음 안에서 벗어난 단위마다 벌점 */
  keep?: Plan
}
/** 경계의 단위를 옮기거나 맞바꾸며 목적을 높인다 (담금질). 반복 횟수가 정해져 있어 같은 난수면 같은 결과다 */
export function refine(job: Job & Aim & { plan: Plan; steps: number }): Plan {
  const { units, graph, rules, random, keep } = job, n = units.length
  const total = units.reduce((a, u) => a + finite(u.pop), 0)
  const ids = [...new Set(Object.values(job.plan.of))], at = new Map(ids.map((id, k) => [id, k]))
  const home = units.map((u) => at.get(job.plan.of[u.id])!), seats = ids.map((id) => job.plan.seats[id] ?? 0)
  const origin = keep ? units.map((u) => keep.of[u.id]) : null
  const anchor = units.map((u) => u.id)
  const quota = total / (seats.reduce((a, b) => a + b, 0) || 1), bloc = new Set(job.bloc ?? [])
  const names = [...new Set(units.flatMap((u) => Object.keys(u.votes)))]
  const votes = units.map((u) => names.map((p) => finite(u.votes[p]) * finite(u.voters)))
  const pop = ids.map(() => 0), size = ids.map(() => 0), held = ids.map(() => names.map(() => 0))
  units.forEach((u, i) => {
    const d = home[i]
    pop[d] += finite(u.pop)
    size[d]++
    votes[i].forEach((v, p) => { held[d][p] += v })
  })
  const side = names.map((p) => bloc.has(p))
  const fitness = (d: number, p: number, v: number[]) => {
    if (!seats[d]) return 0
    const off = Math.max(0, Math.abs(p / seats[d] / quota - 1) * 100 - rules.tolerance)
    let value = -0.02 * off * off - 0.02 * Math.abs(p / seats[d] / quota - 1)
    if (!bloc.size) return value
    let mine = 0, other = 0, sum = 0, all = 0
    v.forEach((x, k) => {
      all += x
      if (side[k]) { mine = Math.max(mine, x); sum += x } else other = Math.max(other, x)
    })
    if (!all) return value
    if (seats[d] === 1) value += 1 / (1 + Math.exp(-(mine - other) / all / 0.025))
    else {
      const got = project([{ id: 'd', seats: seats[d], votes: Object.fromEntries(names.map((name, k) => [name, v[k]])) }]).seats
      value += names.reduce((a, name, k) => a + (side[k] ? (got[name] ?? 0) : 0), 0) + (0.3 * sum) / all
    }
    return value
  }
  const score = ids.map((_, d) => fitness(d, pop[d], held[d]))
  const edges = function* (i: number) { yield* graph.border[i].keys(); yield* graph.bridge[i].keys() }
  // 연결(섬은 다리 포함)이 끊기지 않았는가
  const whole = (start: number, d: number) => {
    const seen = new Set([start]), queue = [start]
    for (let q = 0; q < queue.length; q++) for (const j of edges(queue[q])) if (home[j] === d && !seen.has(j)) { seen.add(j); queue.push(j) }
    return seen.size === size[d]
  }
  const touches = (i: number, d: number) => {
    for (const j of graph.border[i].keys()) if (home[j] === d) return true
    return false
  }
  const cut = (i: number, d: number) => {
    let c = 0
    for (const j of graph.border[i].keys()) if (home[j] !== d) c++
    return c
  }
  const strayed = (i: number, d: number) => (origin && origin[i] !== ids[d] ? 0.05 : 0)
  const transfer = (i: number, from: number, to: number) => {
    const u = finite(units[i].pop)
    pop[from] -= u; pop[to] += u; size[from]--; size[to]++
    votes[i].forEach((v, p) => { held[from][p] -= v; held[to][p] += v })
    home[i] = to
  }
  for (let step = 0; step < job.steps; step++) {
    const heat = 0.15 * (1 - step / job.steps) ** 2 + 1e-4
    const i = Math.floor(random() * n), from = home[i], pick = random(), luck = random()
    const options = [...graph.border[i].keys()].filter((j) => home[j] !== from && seats[home[j]])
    if (!options.length || !seats[from]) continue
    const beside = options[Math.floor(pick * options.length)], to = home[beside]
    const swap = size[from] < 2 || random() < 0.5
    let j = beside
    if (swap) {
      if (size[from] < 2 && size[to] < 2) continue
      const back: number[] = []
      for (let k = 0; k < n; k++) if (home[k] === to && touches(k, from)) back.push(k)
      j = back[Math.floor(random() * back.length)]
      if (rules.regions && units[j].region !== units[i].region) continue
    }
    if (rules.regions && units[i].region !== units[beside].region) continue
    const before = score[from] + score[to] - 0.03 * (cut(i, from) + (swap ? cut(j, to) : 0)) - strayed(i, from) - (swap ? strayed(j, to) : 0)
    transfer(i, from, to)
    if (swap) transfer(j, to, from)
    const a = fitness(from, pop[from], held[from]), b = fitness(to, pop[to], held[to])
    const after = a + b - 0.03 * (cut(i, to) + (swap ? cut(j, from) : 0)) - strayed(i, to) - (swap ? strayed(j, from) : 0)
    const rest = swap ? j : home.indexOf(from)
    const linked = (k: number) => size[home[k]] === 1 || touches(k, home[k])
    if ((after >= before || luck < Math.exp((after - before) / heat)) && linked(i) && (!swap || linked(j)) && whole(i, to) && whole(rest, from)) {
      score[from] = a
      score[to] = b
    } else {
      if (swap) transfer(j, from, to)
      transfer(i, to, from)
    }
  }
  return normalize({
    of: Object.fromEntries(anchor.map((id, i) => [id, ids[home[i]]])),
    seats: Object.fromEntries(ids.map((id, d) => [id, seats[d]])), names: job.plan.names,
  }, units)
}
/** 같은 규칙의 중립 획정안을 여러 벌 그려 정당별 의석 몫의 분포를 얻는다 */
export function ensemble(job: Job & { seats: number; runs: number }) {
  const shares: Record<string, number>[] = []
  for (let k = 0; k < job.runs; k++) {
    const plan = draw(job)
    if (!plan) break
    const { seats } = project(rows(plan, job.units)), all = Object.values(seats).reduce((a, b) => a + b, 0) || 1
    shares.push(Object.fromEntries(Object.entries(seats).map(([id, v]) => [id, v / all])))
  }
  return shares
}
/** 두 안 사이에 선거구가 바뀐 인구의 몫(0~1). 대표 단위의 이름이 아니라 묶음을 견준다 */
export function changed(a: Plan, b: Plan, units: Unit[]) {
  const pop = new Map(units.map((u) => [u.id, finite(u.pop)])), before = members(a), total = [...pop.values()].reduce((x, y) => x + y, 0) || 1
  let kept = 0
  for (const list of members(b).values()) {
    const overlap = new Map<string, number>()
    for (const k of list) { const id = a.of[k] ?? k; overlap.set(id, (overlap.get(id) ?? 0) + (pop.get(k) ?? 0)) }
    let best = 0
    for (const [id, n] of overlap) {
      const whole = (before.get(id) ?? [id]).reduce((x, k) => x + (pop.get(k) ?? 0), 0)
      if (n * 2 > whole) best = Math.max(best, n)
    }
    kept += best
  }
  return Math.max(0, 1 - kept / total)
}
