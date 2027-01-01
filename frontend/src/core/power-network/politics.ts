// What groups do about their relations: pacts, exits, betrayals, reprisals,
// neutrality, balancing and support for the leader. Each group weighs its own
// situation once a month. A choice is a probability, never a certainty.
import { clamp } from '../simulation-math'
import { fine, key, MONTH, nodes, pactsOf, stored, type Network, type NetworkEvent, type NodeId, type Pact, type PactKind, type Stored } from './model'
import type { Frame, Matrix } from './dynamics'
import { sigmoid } from './structure'

export type Emit = (e: Omit<NetworkEvent, 'offset'>) => void
export const bump = (m: Matrix, d: Stored, k: number, v: number) => { m[d][k] = fine(clamp(m[d][k] + v)) }
/** The same change on a saved network, outside the daily step. */
export function nudge(s: Network, a: NodeId, b: NodeId, change: Partial<Record<Stored, number>>) {
  const e = s.edges[key(a, b)]
  if (!e) return
  stored.forEach((d, x) => { if (change[d]) e[x] = fine(clamp(e[x] + change[d]!)) })
}
const top = (rows: [string, number][]) =>
  rows.filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id]) => id)
export const LIMIT = 3
// Offices that stay out of open alliances as long as the law protects and binds them.
const aloof: Partial<Record<NodeId, number>> = { court: 1, bureau: 0.8, army: 0.8, police: 0.8, intel: 0.8, press: 0.5 }
const terms: Record<PactKind, number> = { formal: 0, informal: 0, issue: 180, front: 540, balance: 540 }

export function addPact(s: Network, kind: PactKind, members: NodeId[], target?: NodeId): Pact {
  const pact: Pact = { id: ++s.serial, kind, members, age: 0, left: terms[kind], ...(target ? { target } : {}) }
  s.pacts.push(pact)
  return pact
}
function leave(s: Network, pact: Pact, id: NodeId) {
  pact.members = pact.members.filter((x) => x !== id)
  if (pact.members.length < 2) s.pacts = s.pacts.filter((p) => p !== pact)
}
/** Shares of the power of all groups, each bloc counted with its allies. */
function blocs(f: Frame, s: Network) {
  const sum = f.power.reduce((a, b) => a + b, 0) || 1
  return f.ids.map((id, i) => {
    const friends = new Set<NodeId>([id])
    for (const p of pactsOf(s, id)) if (p.kind === 'formal' || p.kind === 'front') p.members.forEach((x) => friends.add(x))
    return { id, i, friends, share: [...friends].reduce((n, x) => n + (f.power[f.ids.indexOf(x)] ?? 0), 0) / sum }
  })
}

export function decide(f: Frame, s: Network, m: Matrix, random: () => number, emit: Emit) {
  for (const [i, id] of f.ids.entries()) {
    if (id === 'leader') continue // the head of government is the player, or acts through the other systems
    if ((s.clock + nodes.indexOf(id)) % MONTH === 0) turn(f, s, m, i, random, emit)
  }
}
function turn(f: Frame, s: Network, m: Matrix, i: number, random: () => number, emit: Emit) {
  const { n, ids } = f, id = ids[i], me = f.actors[i], at = (j: number) => i * n + j
  const boss = ids.indexOf('leader')

  // ---- Support for the leader: a threshold that falls as others defect ----
  if (boss >= 0) {
    const k = at(boss), all = f.power.reduce((a, b) => a + b, 0) - f.power[boss] || 1
    const gone = (Object.keys(s.withdrawn) as NodeId[]).filter((x) => x !== id).reduce((a, x) => a + (f.power[ids.indexOf(x)] ?? 0), 0) / all
    const tied = (f.fixed.economic[k] + f.fixed.personnel[k]) / 100
    const reasons: [string, number][] = [
      ['trust', (45 - m.trust[k]) / 15], ['broken', m.broken[k] / 35], ['content', (45 - me.satisfaction) / 25], ['cascade', 3 * gone],
    ]
    const held = m.fear[k] / 35 + m.collusion[k] / 50 + 0.8 * tied
    const urge = reasons.reduce((a, [, v]) => a + v, 0) - held
    if (s.withdrawn[id] == null) {
      if (random() < 0.7 * sigmoid(4 * (urge - 1.7))) {
        s.withdrawn[id] = 0
        bump(m, 'hostility', k, 12)
        for (const p of pactsOf(s, id)) if (p.members.includes('leader')) leave(s, p, id)
        emit({ kind: 'withdraw', a: id, b: 'leader', why: top(reasons) })
        return
      }
    } else if (s.withdrawn[id]! > 60 && random() < 0.4 * sigmoid(4 * (-urge - 0.1))) {
      delete s.withdrawn[id]
      emit({ kind: 'endorse', a: id, b: 'leader' })
      return
    }
  }
  // ---- Reprisal for a betrayal ----
  for (let j = 0; j < n; j++) {
    const other = ids[j], k = at(j), r = j * n + i
    if (j === i || j === boss || m.broken[k] < 30 || s.grudges[key(id, other)]) continue
    const nerve = (m.broken[k] - 40) / 20 + (f.fixed.leverage[k] - 50) / 25 + (me.hard - 45) / 30 - m.fear[k] / 50
    if (random() >= 0.5 * sigmoid(nerve)) continue
    s.grudges[key(id, other)] = 360
    s.damage[other] = clamp((s.damage[other] ?? 0) + 4 + 8 * (f.fixed.leverage[k] / 100), 0, 30)
    s.damage[id] = clamp((s.damage[id] ?? 0) + 3, 0, 30)
    bump(m, 'broken', k, -12); bump(m, 'broken', r, 10); bump(m, 'hostility', r, 12); bump(m, 'trust', r, -10)
    emit({ kind: 'retaliate', a: id, b: other, why: ['broken'] })
    return
  }
  // ---- Existing pacts: stay, give notice or break them ----
  for (const pact of pactsOf(s, id)) {
    if (pact.members.includes('leader') || pact.age < 60) continue
    const others = pact.members.filter((x) => x !== id).map((x) => ids.indexOf(x))
    const [j] = others.sort((a, b) => m.trust[at(a)] - m.hostility[at(a)] - m.trust[at(b)] + m.hostility[at(b)])
    const k = at(j), r = j * n + i, enemy = pact.target ? ids.indexOf(pact.target) : -1
    const value = (m.trust[k] - 42) / 15 + (f.fixed.interest[k] - 50) / 35 - m.hostility[k] / 30 + m.collusion[k] / 90 +
      (enemy >= 0 ? (m.hostility[at(enemy)] - 35) / 20 : 0.6)
    if (random() >= 0.35 * sigmoid(-1.5 * value - 0.5)) continue
    const why: [string, number][] = [
      ['trust', (50 - m.trust[k]) / 50], ['interest', (50 - f.fixed.interest[k]) / 50], ['hostility', m.hostility[k] / 60],
      ['ideology', (f.fixed.ideology[k] - 40) / 60], ['rivalry', (f.fixed.rivalry[k] - 30) / 60],
    ]
    // Turning on a partner pays when it is weaker, when hardliners lead and when no court or memory restrains it.
    const tempt = (f.fixed.leverage[k] - 50) / 20 + (me.hard - 50) / 25 + m.hostility[k] / 40 - m.kept[k] / 35 - 1.2 * f.s.law + 0.1
    const betrays = pact.kind !== 'issue' && random() < sigmoid(tempt)
    leave(s, pact, id)
    if (betrays) {
      const size = pact.kind === 'formal' ? 1 : 0.7
      for (const o of others) {
        const back = o * n + i
        bump(m, 'broken', back, 50 * size); bump(m, 'trust', back, -35 * size); bump(m, 'hostility', back, 28 * size); bump(m, 'kept', back, -20 * size)
      }
      // Everyone who hears of it trusts the traitor a little less.
      for (let w = 0; w < n; w++) if (w !== i && !others.includes(w))
        bump(m, 'trust', w * n + i, -10 * size * Math.max(...others.map((o) => m.sharing[o * n + w])) / 100)
      emit({ kind: 'betray', a: id, b: ids[j], members: others.map((o) => ids[o]), why: top(why) })
    } else {
      bump(m, 'trust', r, -5)
      emit({ kind: 'exit', a: id, b: ids[j], why: top(why) })
    }
    return
  }
  if (s.neutral[id]) return
  // ---- Neutrality between two camps ----
  const order = ids.map((_, j) => j).filter((j) => j !== i && j !== boss)
  const friends = order.filter((j) => m.trust[at(j)] >= 50)
  const split = friends.some((a) => friends.some((b) => a < b && m.hostility[a * n + b] + m.hostility[b * n + a] > 90))
  if (split && !pactsOf(s, id).length && random() < 0.06) {
    s.neutral[id] = 180
    emit({ kind: 'neutral', a: id, why: ['crossfire'] })
    return
  }
  // ---- Making up ----
  for (const j of order) {
    const k = at(j), r = j * n + i
    if (m.hostility[k] < 45 || m.kept[k] > 20 || m.broken[k] > 30 || m.broken[r] > 30) continue
    const shared = order.some((t) => t !== j && m.hostility[at(t)] > 55 && m.hostility[j * n + t] > 55)
    const wish = (f.fixed.interest[k] - 60) / 15 + (shared ? 1 : 0) + (f.fixed.economic[k] + f.fixed.economic[r]) / 120 - 2.2
    if (random() >= 0.15 * sigmoid(wish)) continue
    for (const e of [k, r]) { bump(m, 'hostility', e, -20); bump(m, 'kept', e, 12); bump(m, 'trust', e, 8) }
    emit({ kind: 'reconcile', a: id, b: ids[j], why: shared ? ['enemy'] : ['interest'] })
    return
  }
  // ---- New pacts ----
  if (pactsOf(s, id).length >= LIMIT) return
  const camps = blocs(f, s), giant = camps.filter((c) => c.id !== 'leader' && !c.friends.has(id)).sort((a, b) => b.share - a.share)[0]
  const fair = 1 / Math.max(3, n / 2.5)
  type Plan = { kind: PactKind; j: number; wish: number; target?: NodeId; why: string[] }
  const plans: Plan[] = []
  for (const j of order) {
    const k = at(j), r = j * n + i, other = ids[j]
    if (s.neutral[other] || pactsOf(s, other).length >= LIMIT || pactsOf(s, id).some((p) => p.members.includes(other))) continue
    // Every further partner asks for attention and for favours the group may not have.
    const crowd = pactsOf(s, id).length + pactsOf(s, other).length
    const trust = Math.min(m.trust[k], m.trust[r]), hate = Math.max(m.hostility[k], m.hostility[r])
    const interest = (f.fixed.interest[k] - 50) / 25, both = (trust - 55) / 12 - hate / 35 - 0.9 * crowd
    // Recognized organizations can sign openly where the law lets them.
    const lawful = f.s.open + 0.4 * f.s.law - 0.5, duty = f.s.law * ((aloof[id] ?? 0) + (aloof[other] ?? 0))
    plans.push({ kind: 'formal', j, wish: both + interest + lawful - 1.6 - 2 * duty - f.fixed.ideology[k] / 50, why: ['trust', 'interest'] })
    plans.push({ kind: 'informal', j, wish: both + 0.6 * interest + m.collusion[k] / 60 - 1.3 - 0.5 * lawful - duty, why: m.collusion[k] > 35 ? ['collusion', 'trust'] : ['trust'] })
    plans.push({ kind: 'issue', j, wish: 1.5 * interest + (trust - 40) / 20 - hate / 40 - 3.2 - 0.7 * crowd, why: ['interest'] })
    for (const t of order) {
      if (t === j || pactsOf(s, other).some((p) => p.members.includes(ids[t])) || pactsOf(s, id).some((p) => p.members.includes(ids[t]))) continue
      const anger = Math.min(m.hostility[at(t)], m.hostility[j * n + t])
      if (anger > 40 && duty < 0.8) plans.push({ kind: 'front', j, target: ids[t], wish: (anger - 50) / 12 + f.power[t] / 60 + (trust - 40) / 20 - hate / 30 - 1.5 - 0.5 * crowd, why: ['enemy'] })
    }
    if (giant && giant.share > 1.5 * fair && !giant.friends.has(other))
      plans.push({ kind: 'balance', j, target: giant.id, wish: 8 * (giant.share - 1.5 * fair) + (trust - 40) / 20 - hate / 40 + (m.fear[at(giant.i)] + m.hostility[at(giant.i)]) / 80 - 2.3 - 0.5 * crowd, why: ['threat'] })
  }
  const best = plans.sort((a, b) => b.wish - a.wish)[0]
  if (!best || random() >= 0.25 * sigmoid(2 * best.wish)) return
  const other = ids[best.j]
  // A third group joins an existing front against the same enemy instead of starting its own.
  const joined = best.target && s.pacts.find((p) => p.kind === best.kind && p.target === best.target && p.members.length < 4 && p.members.includes(other) && !p.members.includes(id))
  if (joined) joined.members.push(id)
  else addPact(s, best.kind, [id, other], best.target)
  for (const k of [at(best.j), best.j * n + i]) bump(m, 'kept', k, 6)
  emit({ kind: best.kind, a: id, b: other, ...(best.target ? { target: best.target } : {}), why: best.why })
}
/** Clocks of pacts, neutrality, grudges and withdrawn support. */
export function tick(s: Network, emit: Emit) {
  for (const p of [...s.pacts]) {
    p.age++
    if (!p.left || --p.left > 0) continue
    s.pacts = s.pacts.filter((x) => x !== p)
    emit({ kind: 'lapse', a: p.members[0], b: p.members[1], members: p.members })
  }
  for (const k of Object.keys(s.neutral) as NodeId[]) if (--s.neutral[k]! <= 0) delete s.neutral[k]
  for (const k of Object.keys(s.withdrawn) as NodeId[]) s.withdrawn[k]!++
  for (const k of Object.keys(s.grudges)) if (--s.grudges[k] <= 0) delete s.grudges[k]
  if (s.rest > 0) s.rest--
}
