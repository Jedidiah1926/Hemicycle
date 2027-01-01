// The six dimensions that follow from the structure of the state: what the
// groups want, what they believe, who pays and who appoints whom, and over what
// they compete. No country is named here. The same pair stands in a different
// relation when prices rise, courts weaken or the regime changes.
// The tables are design values (docs/qa/POWER_NETWORK.md).
import { profiles } from '../power-groups'
import { clamp } from '../simulation-math'
import { derived, type Actor, type Climate, type Derived, type NodeId } from './model'

const part = (n: number | undefined, base = 50) => clamp(Number.isFinite(n) ? n! : base) / 100
export const sigmoid = (z: number) => 1 / (1 + Math.exp(-z))

/** The country as the shares the coefficients depend on, each 0-1. */
export function setting(c: Climate) {
  const law = part(c.independence), open = part((c.freedom ?? 50) - (c.censorship ? 30 : 0))
  const martial = c.martial ? 1 : 0
  return {
    law: law * (1 - 0.35 * martial), open: open * (1 - 0.35 * martial), closed: 1 - open, martial,
    tension: part(c.tension, 20), coercion: part(c.coercion), audit: part(c.audit, 70),
    market: clamp(c.market ?? 0.6, 0, 1), personal: clamp(c.personal ?? 0.2, 0, 1),
    local: c.autonomy === false ? 0 : 1,
  }
}
export type Setting = ReturnType<typeof setting>
/** Strength of outside scrutiny, which decides whether favours can turn into graft. */
export const oversight = (s: Setting) => 0.4 * s.law + 0.3 * s.open + 0.3 * s.audit

// ---- Interests: a quadratic form I_i' S I_j over the signals of power-groups.ts ----
const overlaps: [string, string, number][] = [
  ['growth', 'jobs', 0.6], ['growth', 'prices', 0.2], ['jobs', 'prices', 0.3], ['approval', 'jobs', 0.3],
  ['approval', 'growth', 0.3], ['approval', 'cohesion', 0.4], ['cohesion', 'order', 0.3], ['order', 'growth', 0.3],
  ['speech', 'independence', 0.6], ['speech', 'emergency', -0.6], ['independence', 'emergency', -0.5],
  ['independence', 'local', 0.2], ['local', 'emergency', -0.3], ['military', 'order', 0.4], ['military', 'emergency', 0.3],
  ['order', 'emergency', 0.2], ['crown', 'military', 0.3], ['crown', 'emergency', 0.2], ['crown', 'speech', -0.2],
  ['dependence', 'independence', -0.4], ['dependence', 'cooperation', 0.4], ['concession', 'military', -0.6],
  ['concession', 'dependence', 0.3], ['cooperation', 'growth', 0.3],
]
const overlap = new Map(overlaps.flatMap(([a, b, v]) => [[a + b, v], [b + a, v]] as [string, number][]))
type Wants = [string, number][]
// An interest weighs more the worse it is served.
function wants(id: NodeId, signals: Record<string, number>): Wants {
  const row = profiles.find((p) => p[0] === id)
  const keys: [string, number][] = row ? [[row[2], 0.65], [row[3], 0.35]]
    : [['approval', 0.5], ['order', 0.3], ['cohesion', 0.2]]
  return keys.map(([k, w]) => {
    const against = k.startsWith('-'), name = against ? k.slice(1) : k
    const level = part(signals[name])
    return [name, (against ? -w : w) * (0.5 + (against ? level : 1 - level))]
  })
}
const dot = (a: Wants, b: Wants) =>
  a.reduce((n, [x, v]) => n + b.reduce((m, [y, w]) => m + v * w * (x === y ? 1 : overlap.get(x + y) ?? 0), 0), 0)

// ---- Ideology: [economic left-right, liberty-order, secular-traditional, open-national] ----
const beliefs: Partial<Record<NodeId, number[]>> = {
  army: [0.2, 0.7, 0.4, 0.7], police: [0.1, 0.7, 0.3, 0.4], intel: [0.1, 0.8, 0.1, 0.6], bureau: [0, 0.2, 0, 0],
  court: [0, -0.3, 0.1, -0.1], business: [0.8, 0.1, 0.1, -0.4], labor: [-0.8, -0.2, -0.1, 0.1], religion: [0.1, 0.3, 0.9, 0.2],
  press: [0, -0.7, -0.3, -0.3], local: [0, -0.1, 0.2, 0.2], citizens: [-0.2, -0.1, 0, 0.1], royal: [0.4, 0.6, 0.8, 0.3],
  ethnic: [-0.1, -0.3, 0.4, -0.1], militia: [0.1, 0.5, 0.4, 0.8], crime: [0.5, -0.2, 0, 0], insiders: [0.3, 0.7, 0, 0.2],
  academia: [-0.2, -0.6, -0.5, -0.5], civic: [-0.3, -0.7, -0.3, -0.4], underground: [-0.6, -0.5, -0.5, 0],
  suzerain: [0.1, 0.3, 0, -0.5], ally: [0.1, 0, 0, -0.4], enemy: [0, 0.3, 0, -0.8], org: [-0.1, -0.6, -0.2, -0.9], capital: [0.9, 0, 0, -0.9],
}
const party = (lean: number, order: number) => [lean, clamp(0.8 * lean * lean + order, -1, 1), 0.6 * lean, 0.4 * lean]
function positions(c: Climate, s: Setting, actors: Actor[]) {
  const lean = clamp(c.ruling ?? 0, -1, 1)
  const at: Partial<Record<NodeId, number[]>> = {
    ...beliefs, ruling: party(lean, 0.5 * s.closed - 0.2), opposition: party(clamp(c.opposition ?? -lean, -1, 1), -0.3),
  }
  // A leader stands between the party and the constituencies the regime rests on.
  const base = (c.pillars ?? []).filter((p) => at[p.id as NodeId])
  const total = base.reduce((n, p) => n + p.weight, 0)
  at.leader = at.ruling!.map((v, k) => 0.5 * v + 0.5 * (total ? base.reduce((n, p) => n + p.weight * at[p.id as NodeId]![k], 0) / total : v))
  // The hard faction in command moves a group away from the centre, the moderate one towards it.
  return actors.map((a) => at[a.id]!.map((v) => v * (1 + (a.hard - 40) / 150)))
}

// ---- Who pays whom: [from, to, constant, slope, factor]: `from` depends on `to` ----
type Share = 'market' | 'planned' | 'closed' | 'foreign'
const payments: [NodeId, NodeId, number, number, Share][] = [
  ['bureau', 'leader', 60, 0, 'market'], ['army', 'leader', 65, 0, 'market'], ['police', 'leader', 60, 0, 'market'],
  ['intel', 'leader', 65, 0, 'market'], ['court', 'leader', 35, 0, 'market'], ['local', 'leader', 40, 20, 'planned'],
  ['ruling', 'leader', 25, 20, 'closed'], ['insiders', 'leader', 65, 0, 'market'], ['royal', 'leader', 40, 0, 'market'],
  ['academia', 'leader', 40, 20, 'planned'], ['militia', 'leader', 20, 0, 'market'], ['religion', 'leader', 10, 15, 'closed'],
  ['press', 'leader', 5, 45, 'closed'], ['business', 'leader', 15, 65, 'planned'], ['labor', 'leader', 10, 55, 'planned'],
  ['citizens', 'leader', 20, 35, 'planned'], ['ethnic', 'leader', 20, 0, 'market'], ['leader', 'business', 10, 40, 'market'],
  ['leader', 'citizens', 25, 0, 'market'], ['leader', 'capital', 5, 35, 'foreign'], ['leader', 'suzerain', 20, 60, 'foreign'],
  ['leader', 'ally', 10, 30, 'foreign'], ['labor', 'business', 0, 65, 'market'], ['business', 'labor', 15, 30, 'market'],
  ['press', 'business', 0, 55, 'market'], ['business', 'capital', 10, 45, 'foreign'], ['capital', 'business', 30, 0, 'market'],
  ['local', 'business', 0, 40, 'market'], ['business', 'bureau', 25, 25, 'planned'], ['ruling', 'business', 0, 40, 'market'],
  ['opposition', 'business', 0, 20, 'market'], ['opposition', 'labor', 20, 0, 'market'], ['citizens', 'business', 0, 40, 'market'],
  ['business', 'citizens', 0, 35, 'market'], ['army', 'business', 15, 0, 'market'], ['insiders', 'business', 0, 35, 'market'],
  ['militia', 'local', 30, 0, 'market'], ['militia', 'crime', 15, 0, 'market'], ['crime', 'business', 25, 0, 'market'],
  ['religion', 'citizens', 30, 0, 'market'], ['civic', 'citizens', 25, 0, 'market'], ['underground', 'citizens', 20, 0, 'market'],
]
// How far posts in a group are filled from outside it.
const appointed: Partial<Record<NodeId, (s: Setting) => number>> = {
  bureau: () => 0.6, army: () => 0.7, police: () => 0.7, intel: () => 0.8, insiders: () => 0.9,
  ruling: () => 0.4, court: (s) => 0.8 * (1 - s.law), local: (s) => 0.7 - 0.5 * s.local,
  press: (s) => 0.6 * s.closed, academia: (s) => 0.1 + 0.4 * s.closed, religion: (s) => 0.3 * s.closed,
}
// ---- What they compete over: [force, office, money, voice, territory] ----
const fields: Record<NodeId, number[]> = {
  leader: [0.4, 1, 0.3, 0.2, 0.1], ruling: [0, 1, 0.2, 0.3, 0.1], opposition: [0, 1, 0, 0.5, 0.1], army: [1, 0.2, 0.3, 0, 0.1],
  police: [0.8, 0, 0.1, 0, 0.2], intel: [0.8, 0.3, 0, 0.2, 0], bureau: [0, 0.5, 0.4, 0, 0.3], court: [0, 0.3, 0, 0.1, 0],
  business: [0, 0.1, 1, 0.1, 0], labor: [0, 0.1, 0.9, 0.3, 0], religion: [0, 0.1, 0.1, 0.7, 0.1], press: [0, 0.1, 0.1, 1, 0],
  local: [0, 0.3, 0.3, 0, 0.9], citizens: [0, 0.1, 0.5, 0.3, 0.1], royal: [0.1, 0.8, 0.2, 0.1, 0.1], ethnic: [0, 0.2, 0.1, 0.2, 0.8],
  militia: [0.8, 0, 0.1, 0, 0.6], crime: [0.4, 0, 0.6, 0, 0.5], insiders: [0.1, 0.9, 0.3, 0, 0], academia: [0, 0, 0.2, 0.6, 0],
  civic: [0, 0.1, 0, 0.7, 0.1], underground: [0.3, 0.7, 0, 0.4, 0.1], suzerain: [0.3, 0.7, 0.3, 0, 0.2], ally: [0.3, 0, 0, 0, 0],
  enemy: [0.7, 0.4, 0, 0.2, 0.4], org: [0, 0.2, 0.1, 0.3, 0], capital: [0, 0, 1, 0, 0],
}
const inner = (a: number[], b: number[]) => a.reduce((n, v, i) => n + v * b[i], 0)
export const strength = (a: Actor) => clamp(a.influence) * (0.5 + clamp(a.organization) / 200)

export type Structure = Record<Derived, Float64Array>
export function structure(actors: Actor[], climate: Climate): Structure {
  const n = actors.length, s = setting(climate)
  const out = Object.fromEntries(derived.map((d) => [d, new Float64Array(n * n)])) as Structure
  const at = new Map(actors.map((a, i) => [a.id, i]))
  const cell = (a: NodeId, b: NodeId) => (at.has(a) && at.has(b) ? at.get(a)! * n + at.get(b)! : -1)
  const signals = climate.signals ?? {}, want = actors.map((a) => wants(a.id, signals)), norm = want.map((w) => Math.sqrt(Math.max(dot(w, w), 1e-9)))
  const where = positions(climate, s, actors), power = actors.map(strength)
  const foreign = part(signals.dependence, 30)
  const share: Record<Share, number> = { market: s.market, planned: 1 - s.market, closed: s.closed, foreign }
  // Each axis counts for more when the country is quarrelling about it.
  const axes = [0.7 + (1 - part(signals.jobs)) + 0.5 * (1 - part(signals.prices)), 0.7 + s.tension + 0.6 * s.martial, 0.6, 0.4 + foreign]
  const mass = axes.reduce((a, b) => a + b, 0)
  for (const [from, to, base, slope, factor] of payments) {
    const k = cell(from, to)
    if (k >= 0) out.economic[k] = clamp(base + slope * share[factor])
  }
  // Appointments belong to the leader and to the constituencies the regime rests on.
  const pillars = climate.pillars ?? []
  const total = pillars.reduce((a, p) => a + p.weight, 0) || 1
  const seats = new Map<string, number>()
  for (const p of pillars) {
    const id = p.id === 'legislature' ? 'ruling' : p.id
    seats.set(id, (seats.get(id) ?? 0) + p.weight / total)
  }
  actors.forEach((a, i) => {
    const held = appointed[a.id]?.(s) ?? 0
    actors.forEach((b, j) => {
      if (i === j) return
      const k = i * n + j, weight = seats.get(b.id) ?? 0
      out.personnel[k] = a.id === 'leader' ? clamp(100 * weight)
        : b.id === 'leader' ? 100 * held * (0.5 + 0.5 * s.personal)
          : clamp(120 * held * weight * (1 - 0.5 * s.law))
      out.interest[k] = 50 + 50 * clamp(dot(want[i], want[j]) / (norm[i] * norm[j]), -1, 1)
      const gap = where[i].reduce((m, v, x) => m + axes[x] * (v - where[j][x]) ** 2, 0)
      out.ideology[k] = clamp((100 * Math.sqrt(gap / mass)) / 1.3)
      const same = inner(fields[a.id], fields[b.id]) / Math.sqrt(inner(fields[a.id], fields[a.id]) * inner(fields[b.id], fields[b.id]))
      const both = power[i] + power[j]
      const parity = both ? 1 - Math.abs(power[i] - power[j]) / both : 0
      // The weaker side feels the contest more.
      out.rivalry[k] = clamp(85 * same * (0.35 + 0.65 * parity) * (0.7 + (both ? (0.6 * power[j]) / both : 0.3)))
    })
  })
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      if (i === j) continue
      const k = i * n + j, r = j * n + i
      const need = out.economic[r] + out.personnel[r] - out.economic[k] - out.personnel[k]
      out.leverage[k] = 100 * sigmoid((power[i] - power[j]) / 25 + need / 60)
    }
  return out
}
