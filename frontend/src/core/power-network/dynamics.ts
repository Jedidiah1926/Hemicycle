// How relations move. Every dimension follows dR/dt = (R*(state) - R) / tau with
// R* = 100 * sigmoid(...), so each value stays within 0-100 for any input. All
// pairs are updated from the same daily snapshot, and a skipped month runs the
// same days as a played one.
import { clamp } from '../simulation-math'
import {
  bond, fine, GREY, HISTORY, key, MONTH, net, stored, TALENT,
  type Actor, type Climate, type Dimension, type Edge, type Input, type Network, type NodeId, type Stored,
} from './model'
import { oversight, setting, sigmoid, strength, structure, type Setting, type Structure } from './structure'

/** Months to close 63% of the gap, rising and falling. Trust is slow to build and quick to lose. */
export const pace: Record<Stored, [number, number]> = {
  trust: [14, 5], fear: [2, 8], hostility: [5, 10], collusion: [12, 8], sharing: [3, 3], kept: [12, 24], broken: [12, 48],
}
/** Share of the gap closed in a day. */
const daily = Object.fromEntries(Object.entries(pace).map(([d, l]) => [d, l.map((t) => 1 - Math.exp(-1 / (MONTH * t)))])) as Record<Stored, number[]>
// Public power one side can trade, and what the other side can offer for it.
const office: Partial<Record<NodeId, number>> = {
  leader: 1, ruling: 0.8, bureau: 0.9, court: 0.6, police: 0.7, army: 0.7, intel: 0.6, local: 0.8, insiders: 0.8, royal: 0.5,
}
const offer: Partial<Record<NodeId, number>> = {
  business: 1, capital: 0.9, crime: 0.8, suzerain: 0.7, press: 0.6, leader: 0.5, ruling: 0.5, religion: 0.5, insiders: 0.5,
  labor: 0.4, army: 0.4, local: 0.4, bureau: 0.3, police: 0.3, militia: 0.4, royal: 0.4,
}
export const exchange = (a: NodeId, b: NodeId) =>
  Math.max((office[a] ?? 0) * (offer[b] ?? 0), (office[b] ?? 0) * (offer[a] ?? 0))
export const isPublic = (a: NodeId) => (office[a] ?? 0) > 0
const menace: Partial<Record<NodeId, number>> = {
  leader: 1, army: 0.8, police: 0.7, intel: 0.75, militia: 0.6, crime: 0.5, insiders: 0.5, suzerain: 0.7, enemy: 0.6,
  underground: 0.3, ruling: 0.3, royal: 0.3,
}
export const isOrgan = (id: NodeId) => ['leader', 'army', 'police', 'intel', 'insiders'].includes(id)

/** Everything that stays fixed while the days of one call are played. */
export type Frame = {
  actors: Actor[]
  ids: NodeId[]
  n: number
  s: Setting
  oversight: number
  climate: Climate
  power: number[]
  fixed: Structure
}
const sound = (v: number, base = 50) => (Number.isFinite(v) ? clamp(v) : base)
export function frame(input: Input): Frame {
  // Numbers come from other systems and from edited saves, so anything unreadable counts as missing here, once.
  const actors = input.actors.map((a) => ({
    ...a, influence: sound(a.influence), organization: sound(a.organization), satisfaction: sound(a.satisfaction), hard: sound(a.hard),
  }))
  const climate = Object.fromEntries(Object.entries(input.climate).filter(([, v]) => typeof v !== 'number' || Number.isFinite(v))) as Input['climate']
  const s = setting(climate)
  return {
    actors, ids: actors.map((a) => a.id), n: actors.length, s, oversight: oversight(s), climate,
    power: actors.map(strength), fixed: structure(actors, climate),
  }
}
export type Matrix = Record<Stored, Float64Array>
export const blank = (n: number) => Object.fromEntries(stored.map((d) => [d, new Float64Array(n * n)])) as Matrix

export function read(f: Frame, s: Network): Matrix {
  const m = blank(f.n)
  f.ids.forEach((a, i) => f.ids.forEach((b, j) => {
    const e = i === j ? undefined : s.edges[key(a, b)]
    if (e) stored.forEach((d, x) => { m[d][i * f.n + j] = e[x] })
  }))
  return m
}
export function write(f: Frame, s: Network, m: Matrix) {
  f.ids.forEach((a, i) => f.ids.forEach((b, j) => {
    if (i !== j) s.edges[key(a, b)] = stored.map((d) => fine(m[d][i * f.n + j]))
  }))
}
/** Friends of friends and enemies of enemies: the mean of s_ik * s_kj over third parties. */
export function balance(n: number, m: Matrix) {
  const sign = new Float64Array(n * n), out = new Float64Array(n * n)
  // Measured from each group's own average, or a friendly country would count everyone as a friend's friend.
  for (let i = 0; i < n; i++) {
    let mean = 0
    for (let j = 0; j < n; j++) if (j !== i) mean += (m.trust[i * n + j] - m.hostility[i * n + j]) / (100 * (n - 1))
    for (let j = 0; j < n; j++) if (j !== i) sign[i * n + j] = (m.trust[i * n + j] - m.hostility[i * n + j]) / 100 - mean
  }
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      if (i === j) continue
      let sum = 0
      for (let k = 0; k < n; k++) if (k !== i && k !== j) sum += sign[i * n + k] * sign[k * n + j]
      out[i * n + j] = n > 2 ? sum / (n - 2) : 0
    }
  return out
}
export type Part = { id: string; value: number }
export function bondsOf(f: Frame, s: Network) {
  const out = new Float64Array(f.n * f.n)
  f.ids.forEach((a, i) => f.ids.forEach((b, j) => { if (i !== j) out[i * f.n + j] = bond(s, a, b) }))
  return out
}

export const forced = ['trust', 'hostility', 'fear', 'sharing', 'collusion'] as const
type Forced = (typeof forced)[number]
type Add = (d: Forced, cause: string, value: number) => void

/** The terms inside the sigmoid of each target. The screen lists the same terms as causes. */
function weigh(f: Frame, s: Network, m: Matrix, ties: Float64Array, circle: Float64Array, i: number, j: number, add: Add) {
  const { n, s: c, fixed: x } = f, k = i * n + j, r = j * n + i, a = f.actors[i], b = f.actors[j]
  const interest = (x.interest[k] - 50) / 50, distance = (x.ideology[k] - 42) / 42, rivalry = x.rivalry[k] / 100
  const need = (x.economic[k] + x.personnel[k]) / 100, mutual = Math.min(1.5, need + (x.economic[r] + x.personnel[r]) / 100)
  const kept = m.kept[k] / 50, broken = m.broken[k] / 50, tie = ties[k], third = Math.tanh(3 * circle[k])
  const content = b.id === 'leader' ? (a.satisfaction - 50) / 35 : a.id === 'leader' ? (b.satisfaction - 50) / 70 : 0
  const calm = (m.trust[k] - 50) / 50, scared = m.fear[k] / 100, shady = m.collusion[k] / 100
  const held = (menace[b.id] ?? 0.05) * (b.id === 'leader' ? 0.4 + 0.6 * c.coercion : 1)

  add('trust', 'base', 0.1)
  add('trust', 'interest', 1.3 * interest)
  // Where politics is open people sort by conviction. Where it is closed they rely on whom they know.
  add('trust', 'ideology', -(0.4 + 0.8 * c.open) * distance)
  add('trust', 'need', 0.5 * Math.min(1.2, need))
  add('trust', 'kept', (1.1 - 0.4 * c.law) * kept)
  add('trust', 'broken', -1.6 * broken)
  add('trust', 'pact', 0.7 * tie)
  add('trust', 'rivalry', -(2.9 - 1.1 * c.law) * rivalry)
  add('trust', 'collusion', 0.6 * shady)
  add('trust', 'fear', -0.6 * scared)
  add('trust', 'circle', 0.9 * third)
  add('trust', 'content', content)

  add('hostility', 'base', -2.3)
  add('hostility', 'rivalry', 3.4 * (1 - 0.35 * c.law) * rivalry)
  add('hostility', 'ideology', 1.1 * (0.6 + 0.6 * c.tension) * distance)
  add('hostility', 'interest', -0.7 * interest)
  add('hostility', 'broken', 1.6 * broken)
  add('hostility', 'kept', -0.6 * kept)
  add('hostility', 'fear', 0.8 * scared)
  add('hostility', 'mutual', -0.4 * mutual)
  add('hostility', 'pact', -0.9 * tie)
  add('hostility', 'circle', -0.8 * third)
  add('hostility', 'content', -0.8 * content)

  // Saturating in the exposure, not a sigmoid: no capacity to punish, no fear.
  add('fear', 'menace', 1.5 * held * (f.power[j] / 70) * (1 - 0.8 * c.law) * (1 + 0.5 * c.martial) * (1.2 - 0.6 * (x.leverage[k] / 100)))
  add('fear', 'terror', isOrgan(b.id) ? (s.terror / 55) * (1 - 0.5 * c.law) : 0)

  add('sharing', 'base', -0.9)
  add('sharing', 'trust', 2.2 * calm)
  add('sharing', 'pact', 1.2 * tie)
  add('sharing', 'collusion', shady)
  add('sharing', 'open', 0.8 * (c.open - 0.5))
  add('sharing', 'fear', -1.4 * scared)
  add('sharing', 'need', 1.1 * (x.personnel[k] / 100))

  add('collusion', 'base', -3.3)
  add('collusion', 'exchange', 3.3 * exchange(a.id, b.id))
  add('collusion', 'mutual', 0.9 * mutual)
  add('collusion', 'trust', 0.9 * calm)
  add('collusion', 'oversight', -4 * (f.oversight - 0.4))
  // Shared secrets hold an arrangement together once it exists.
  add('collusion', 'lockin', 1.2 * Math.max(0, m.collusion[k] - 25) / 75)
  add('collusion', 'hostility', -1.1 * (m.hostility[k] / 100))
}
const settleAt = (d: Forced, sum: number) =>
  100 * (d === 'fear' ? 1 - Math.exp(-Math.max(0, sum)) : sigmoid(sum * (d === 'collusion' ? 1.3 : 1)))
type Goals = Record<Forced, number>
/** Where each dimension of one pair is heading. */
function goals(f: Frame, s: Network, m: Matrix, ties: Float64Array, circle: Float64Array, i: number, j: number): Goals {
  const sum: Goals = { trust: 0, hostility: 0, fear: 0, sharing: 0, collusion: 0 }
  weigh(f, s, m, ties, circle, i, j, (d, _, v) => { sum[d] += v })
  for (const d of forced) sum[d] = settleAt(d, sum[d])
  return sum
}

/** One day for every pair, from one snapshot. */
export function stepDay(f: Frame, s: Network, m: Matrix, ties: Float64Array) {
  const { n } = f, circle = balance(n, m), next = blank(n)
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      if (i === j) continue
      const k = i * n + j, to = goals(f, s, m, ties, circle, i, j)
      for (const d of stored) {
        const now = m[d][k]
        const goal = d === 'kept' ? Math.max(40 * ties[k], 0) : d === 'broken' ? 0 : to[d]
        next[d][k] = fine(clamp(now + (goal - now) * daily[d][goal > now ? 0 : 1]))
      }
    }
  for (const d of stored) m[d].set(next[d])
}
/** Slow moods of the whole system. */
export function stepMood(f: Frame, s: Network, m: Matrix) {
  s.terror = fine(s.terror * Math.exp(-1 / (MONTH * 9)))
  s.hidden = fine(s.hidden * Math.exp(-1 / (MONTH * 24)))
  // Posts handed out through graft, weighted by how far they are filled from above.
  let posts = 0, graft = 0
  for (let k = 0; k < f.n * f.n; k++) {
    const w = f.fixed.personnel[k]
    posts += w
    graft += (w * Math.max(0, m.collusion[k] - GREY)) / (100 - GREY)
  }
  const goal = clamp(TALENT - 45 * (posts ? graft / posts : 0) - 0.5 * s.terror)
  s.talent = fine(s.talent + (goal - s.talent) * (1 - Math.exp(-1 / (MONTH * 24))))
  for (const [id, v] of Object.entries(s.damage) as [NodeId, number][]) {
    const left = fine(v * Math.exp(-1 / (MONTH * 3)))
    if (left < 0.05) delete s.damage[id]
    else s.damage[id] = left
  }
}
/** Where the relations of a country would settle if nobody remembered anything. Used for a first day. */
export function settle(f: Frame, s: Network): Matrix {
  const m = blank(f.n), ties = bondsOf(f, s)
  m.trust.fill(50)
  for (let round = 0; round < 12; round++) {
    const circle = balance(f.n, m), next = blank(f.n)
    for (let i = 0; i < f.n; i++)
      for (let j = 0; j < f.n; j++) {
        if (i === j) continue
        const k = i * f.n + j, to = goals(f, s, m, ties, circle, i, j)
        for (const d of forced) next[d][k] = fine((m[d][k] + to[d]) / 2)
      }
    for (const d of stored) m[d].set(next[d])
  }
  // Illicit ties have to grow in play: a loaded save must not open with a scandal it never earned.
  for (let k = 0; k < m.collusion.length; k++) m.collusion[k] = Math.min(m.collusion[k], GREY)
  return m
}
/** Gives every active pair an edge and forgets groups that have left. */
export function ensure(f: Frame, s: Network) {
  const ids = new Set<string>(f.ids)
  const gone = (k: string, mark: string) => k.split(mark).some((id) => !ids.has(id))
  for (const k of Object.keys(s.edges)) if (gone(k, '>')) delete s.edges[k]
  for (const k of Object.keys(s.past)) if (gone(k, '>')) delete s.past[k]
  for (const k of Object.keys(s.grudges)) if (gone(k, '>')) delete s.grudges[k]
  for (const k of Object.keys(s.graft)) if (gone(k, '|')) delete s.graft[k]
  for (const o of [s.neutral, s.withdrawn, s.damage]) for (const k of Object.keys(o)) if (!ids.has(k)) delete o[k as NodeId]
  s.pacts = s.pacts
    .map((p) => ({ ...p, members: p.members.filter((id) => ids.has(id)) }))
    .filter((p) => p.members.length > 1 && (!p.target || ids.has(p.target)))
  let start: Matrix | undefined
  f.ids.forEach((a, i) => f.ids.forEach((b, j) => {
    if (i === j || s.edges[key(a, b)]) return
    start ??= settle(f, s)
    s.edges[key(a, b)] = stored.map((d) => start![d][i * f.n + j]) as Edge
  }))
}
export function remember(s: Network) {
  for (const [k, e] of Object.entries(s.edges)) s.past[k] = [...(s.past[k] ?? []), Math.round(net(e))].slice(-HISTORY)
}

export type Account = { now: number; goal: number; parts: Part[] }
/** Why one relation stands where it does and where it is heading. */
export function explain(s: Network, input: Input, a: NodeId, b: NodeId) {
  const f = frame(input), i = f.ids.indexOf(a), j = f.ids.indexOf(b)
  if (i < 0 || j < 0 || i === j) return
  const m = read(f, s), k = i * f.n + j
  const parts: Record<Forced, Part[]> = { trust: [], hostility: [], fear: [], sharing: [], collusion: [] }
  weigh(f, s, m, bondsOf(f, s), balance(f.n, m), i, j, (d, id, value) => parts[d].push({ id, value }))
  const account = (d: Forced): Account => ({
    now: m[d][k], goal: settleAt(d, parts[d].reduce((n, p) => n + p.value, 0)),
    parts: parts[d].filter((p) => p.id !== 'base' && Math.abs(p.value) >= 0.05).sort((x, y) => Math.abs(y.value) - Math.abs(x.value)),
  })
  const values = Object.fromEntries([
    ...stored.map((d) => [d, m[d][k]]),
    ...Object.entries(f.fixed).map(([d, v]) => [d, v[k]]),
  ]) as Record<Dimension, number>
  return { values, trust: account('trust'), hostility: account('hostility'), collusion: account('collusion'), fear: account('fear'), sharing: account('sharing') }
}
