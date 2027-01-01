// Collusion: cooperation that trades public power for private gain. It pays at
// once in cooperation and costs later, through the corruption levels of the
// agencies involved (integrity.ts), public debt, appointments and scandals.
import { clamp } from '../simulation-math'
import { GREY, ILLICIT, MONTH, pairKey, type Network, type NodeId } from './model'
import { exchange, isPublic, type Frame, type Matrix } from './dynamics'
import { bump, type Emit } from './politics'

// The agency whose integrity suffers. Treasury is left out because the money lost is charged as debt below.
const agencyOf: Partial<Record<NodeId, string>> = {
  leader: 'cabinet', ruling: 'assembly', bureau: 'statistics', court: 'court', police: 'police', army: 'army', intel: 'intel',
  local: 'local', press: 'press', insiders: 'cabinet', royal: 'cabinet',
}
/** Ids of the integrity system, and of other systems, as groups of the network. */
export const groupOf: Record<string, NodeId> = {
  cabinet: 'leader', assembly: 'ruling', election: 'bureau', audit: 'bureau', treasury: 'bureau', statistics: 'bureau',
  prosecution: 'court', court: 'court', police: 'police', intel: 'intel', army: 'army', local: 'local', press: 'press',
}
export const depth = (k: number) => (Math.max(0, k - GREY) / (100 - GREY)) ** 1.5
type Pair = { i: number; j: number; a: NodeId; b: NodeId; level: number; key: string }
export function pairs(f: Frame, m: Matrix): Pair[] {
  const out: Pair[] = []
  for (let i = 0; i < f.n; i++)
    for (let j = i + 1; j < f.n; j++)
      if (isPublic(f.ids[i]) || isPublic(f.ids[j]))
        out.push({ i, j, a: f.ids[i], b: f.ids[j], key: pairKey(f.ids[i], f.ids[j]), level: Math.min(m.collusion[i * f.n + j], m.collusion[j * f.n + i]) })
  return out
}
/** Monthly rise of agency corruption (points) and public money lost (% of GDP a year). */
export function costs(f: Frame, m: Matrix) {
  const raw: Record<string, number> = {}
  let waste = 0
  for (const p of pairs(f, m)) {
    const d = depth(p.level)
    if (!d) continue
    waste += d * exchange(p.a, p.b) * (Math.max(f.fixed.economic[p.i * f.n + p.j], f.fixed.economic[p.j * f.n + p.i]) / 100)
    for (const id of [p.a, p.b]) if (agencyOf[id]) raw[agencyOf[id]!] = (raw[agencyOf[id]!] ?? 0) + d
    // Whoever trades favours also leans on the auditors.
    raw.audit = (raw.audit ?? 0) + 0.3 * d
  }
  return {
    waste: 0.8 * Math.tanh(waste / 1.5),
    agencies: Object.fromEntries(Object.entries(raw).map(([id, v]) => [id, 1.5 * Math.tanh(v)])),
  }
}
const scrutiny = (f: Frame) => 0.5 * f.s.law + 0.3 * f.s.open + 0.2 * f.s.audit

function collapse(f: Frame, s: Network, m: Matrix, p: Pair, emit: Emit, kind: string) {
  const size = p.level / 100, people = f.ids.indexOf('citizens')
  for (const k of [p.i * f.n + p.j, p.j * f.n + p.i]) {
    m.collusion[k] *= 0.25
    bump(m, 'trust', k, -15); bump(m, 'hostility', k, 12); bump(m, 'broken', k, 10)
  }
  if (people >= 0) for (const x of [p.i, p.j]) if (x !== people) bump(m, 'broken', people * f.n + x, 20 * size)
  s.graft[p.key] = 1
  emit({ kind, a: p.a, b: p.b })
}
/** Exposes one pair and whatever unravels with it. Each pair is hit at most once. */
export function expose(f: Frame, s: Network, m: Matrix, first: string, random: () => number, emit: Emit) {
  const all = pairs(f, m), queue = all.filter((p) => p.key === first), seen = new Set(queue.map((p) => p.key))
  let count = 0
  while (queue.length && count < 6) {
    const p = queue.shift()!
    collapse(f, s, m, p, emit, count++ ? 'chain' : 'scandal')
    for (const q of all) {
      if (seen.has(q.key) || q.level < GREY || ![q.a, q.b].some((x) => x === p.a || x === p.b)) continue
      seen.add(q.key)
      if (random() < (0.1 + 0.5 * scrutiny(f)) * (q.level / 100)) queue.push(q)
    }
  }
  return count
}
export function monthlyGraft(f: Frame, s: Network, m: Matrix, random: () => number, emit: Emit) {
  if (s.clock % MONTH !== MONTH / 2) return
  for (const p of pairs(f, m)) {
    if (p.level >= ILLICIT && s.graft[p.key] !== 0) {
      s.graft[p.key] = 0
      emit({ kind: 'graft', a: p.a, b: p.b, why: ['exchange', 'oversight'] })
    } else if (p.level < GREY && s.graft[p.key] === 0) {
      delete s.graft[p.key]
      emit({ kind: 'graftEnd', a: p.a, b: p.b })
    }
    if (p.level < 45) continue
    // Someone who knows and has a grudge, or a press and courts that protect those who talk.
    let witness = 0, dread = 0
    for (const x of [p.i, p.j])
      for (let w = 0; w < f.n; w++) {
        if (w === p.i || w === p.j) continue
        witness = Math.max(witness, (m.sharing[x * f.n + w] * m.hostility[w * f.n + x]) / 1e4)
        dread = Math.max(dread, m.fear[w * f.n + x] / 100)
      }
    const chance = (0.008 + 0.05 * f.s.open * f.s.law + 0.03 * f.s.audit * f.s.law + 0.06 * witness) * (p.level / 60) * (1 - 0.6 * dread)
    if (random() >= chance) continue
    emit({ kind: 'whistle', a: p.a, b: p.b })
    if (random() < 0.1 + scrutiny(f)) expose(f, s, m, p.key, random, emit)
    else {
      // The report is buried. The failure stays, the record is false and everyone learns to keep quiet.
      s.hidden = clamp(s.hidden + 12 * (p.level / 60))
      s.terror = clamp(s.terror + 4)
      emit({ kind: 'coverup', a: p.a, b: p.b })
    }
    return
  }
}
