import { clamp } from '../simulation-math'
import { key, MONTH, pairKey, type Input, type Network, type NetworkEvent, type NodeId } from './model'
import { bondsOf, ensure, frame, read, remember, stepDay, stepMood, write } from './dynamics'
import { addPact, bump, decide, LIMIT, nudge, tick, type Emit } from './politics'
import { costs, expose, groupOf, monthlyGraft, pairs } from './graft'
import { pactsOf } from './model'

const MAX_DAYS = 3660
/** Plays the days and changes `s` in place. Returns what happened and what graft cost in the meantime. */
export function advance(s: Network, input: Input, days: number, random: () => number) {
  const events: NetworkEvent[] = [], f = frame(input)
  const bill = { waste: 0, agencies: {} as Record<string, number> }
  const span = Number.isFinite(days) ? Math.floor(clamp(days, 0, MAX_DAYS)) : 0
  if (!span || f.n < 2) return { events, bill }
  ensure(f, s)
  succeed(s, input.leader ?? '', events)
  const m = read(f, s)
  let stamp = '', ties = bondsOf(f, s), due = costs(f, m)
  for (let day = 1; day <= span; day++) {
    const emit: Emit = (e) => events.push({ ...e, offset: day })
    s.clock++
    const now = s.serial + ':' + s.pacts.map((p) => p.id + '.' + p.members.length).join()
    if (now !== stamp) { stamp = now; ties = bondsOf(f, s) }
    stepDay(f, s, m, ties)
    stepMood(f, s, m)
    tick(s, emit)
    decide(f, s, m, random, emit)
    monthlyGraft(f, s, m, random, emit)
    if (day === 1 || s.clock % MONTH === 0) due = costs(f, m)
    bill.waste += due.waste / 365
    for (const [id, v] of Object.entries(due.agencies)) bill.agencies[id] = (bill.agencies[id] ?? 0) + v / MONTH
    if (s.clock % MONTH === 0) { write(f, s, m); remember(s) }
  }
  write(f, s, m)
  return { events, bill }
}
/** A new head of government inherits a third of the old accounts and none of the pledges. */
function succeed(s: Network, leader: string, events: NetworkEvent[]) {
  const before = s.leader
  s.leader = leader
  if (!before || !leader || before === leader) return
  for (const [k, e] of Object.entries(s.edges)) {
    if (!k.split('>').includes('leader')) continue
    e[0] = Math.round((50 + (e[0] - 50) * 0.5) * 1000) / 1000
    for (const d of [2, 5, 6]) e[d] = Math.round(e[d] * 350) / 1000
  }
  s.withdrawn = {}
  s.pacts = s.pacts.filter((p) => !p.members.includes('leader'))
  events.push({ kind: 'successor', a: 'leader', offset: 1 })
}

/**
 * Something another system did to a group. Only memory, fear and hostility
 * change here: the system that caused it keeps its own effects on loyalty,
 * organization and control (group-politics.ts, political-costs.ts).
 */
export function note(s: Network, kind: string, id: string, law = 0.5, weight = 1): boolean {
  const groups = Object.keys(s.edges).map((k) => k.split('>')[0] as NodeId)
  const all = [...new Set(groups)].filter((x) => x !== 'leader')
  const a = all.find((x) => x === id), w = clamp(weight, 0, 1)
  const blame = (who: NodeId, broken: number, hostility = broken * 0.6) => nudge(s, who, 'leader', { broken: broken * w, hostility: hostility * w, trust: -broken * 0.5 * w })
  const thank = (who: NodeId, v: number) => nudge(s, who, 'leader', { kept: v * w, trust: v * 0.5 * w })
  if (kind === 'crackdown' || kind === 'fraud') {
    for (const who of all) if (['citizens', 'civic', 'opposition', 'labor', 'press', 'academia', 'underground'].includes(who)) blame(who, kind === 'fraud' ? 14 : 10)
    if (kind === 'crackdown') s.terror = clamp(s.terror + 15 * (1 - 0.5 * law) * w)
    return true
  }
  if (!a) return false
  if (kind === 'deal' || kind === 'partial') {
    thank(a, kind === 'deal' ? 18 : 8)
    // What one wins its rivals count as a loss.
    for (const who of all) if (who !== a && (s.edges[key(who, a)]?.[2] ?? 0) > 50) blame(who, kind === 'deal' ? 6 : 2)
    return true
  }
  const wrong: Record<string, number> = { walkout: 10, strike: 10, revolt: 18, shakeup: 12, purge: 32 }
  if (!wrong[kind]) return false
  blame(a, wrong[kind])
  // A group cleaning its own house frightens people only where no law protects them.
  if (kind === 'shakeup') s.terror = clamp(s.terror + 10 * (1 - law) * w)
  if (kind === 'purge') {
    // The purged are weaker. Their friends draw conclusions, and their enemies approve.
    s.terror = clamp(s.terror + 35 * (1 - 0.5 * law) * w)
    for (const who of all) {
      if (who === a) continue
      const pact = pactsOf(s, who).some((p) => p.members.includes(a)), e = s.edges[key(who, a)]
      if (pact) blame(who, 14)
      else if ((e?.[2] ?? 0) > 55) thank(who, 5)
      nudge(s, who, 'leader', { fear: 12 * (1 - 0.5 * law) * w })
    }
    s.pacts = s.pacts.filter((p) => !(p.members.includes(a) && p.members.includes('leader')))
  }
  return true
}
/** Court cases, election commissions and plans reported by the election systems (docs/design/POWER_NETWORK_INTEGRATION.md). */
export function outside(s: Network, e: { kind?: unknown; actor?: unknown; target?: unknown; weight?: unknown }): boolean {
  const group = (v: unknown) => (typeof v === 'string' ? groupOf[v] ?? (v as NodeId) : undefined)
  const a = group(e.actor), b = group(e.target), w = typeof e.weight === 'number' && Number.isFinite(e.weight) ? clamp(e.weight, 0, 1) : 0.5
  const both = (x: NodeId | undefined, y: NodeId | undefined, v: Parameters<typeof nudge>[3]) => { if (x && y && x !== y) nudge(s, x, y, v) }
  switch (e.kind) {
    case 'plan-enacted': both('opposition', a ?? 'ruling', { broken: 14 * w, hostility: 10 * w }); return true
    case 'plan-struck': both(a ?? 'ruling', 'court', { broken: 8 * w, hostility: 10 * w }); both('opposition', 'court', { trust: 6 * w }); return true
    case 'charge': both(b, a ?? 'court', { hostility: 10 * w, trust: -6 * w, fear: 6 * w }); return true
    case 'conviction': both(b, a ?? 'court', { hostility: 14 * w, broken: 10 * w }); both('citizens', b, { trust: -8 * w }); return true
    case 'acquittal': both(b, a ?? 'court', { hostility: -6 * w, trust: 6 * w }); return true
    case 'pardon': both(b, 'leader', { kept: 14 * w }); both('court', 'leader', { broken: 12 * w }); return true
    case 'commission-capture': for (const [x, y] of [['bureau', 'leader'], ['leader', 'bureau']] as const) both(x, y, { collusion: 16 * w }); return true
    case 'commission-whistle': both('bureau', 'leader', { trust: -12 * w, hostility: 8 * w }); both('citizens', 'leader', { broken: 10 * w }); return true
  }
  return false
}

/** Every kind of event the network can record. Saves with anything else drop that line. */
export const kinds = [
  'withdraw', 'endorse', 'retaliate', 'betray', 'exit', 'neutral', 'reconcile', 'formal', 'informal', 'issue', 'front', 'balance', 'lapse',
  'graft', 'graftEnd', 'whistle', 'coverup', 'scandal', 'chain', 'favour', 'pledge', 'refused', 'mediated', 'mediateFail', 'divided', 'plotKnown',
  'nothing', 'blockedProbe', 'successor', 'purge',
]
export const actions = ['favour', 'pledge', 'mediate', 'divide', 'expose', 'purge'] as const
export type Action = (typeof actions)[number]
/** Days before the leader can act again. Attention is limited, whatever the regime. */
export const REST = 30
export type Outcome = { ok: boolean; reason?: string; events: NetworkEvent[]; chance?: number }
/** Odds of an intervention, for the screen and for the draw itself. */
export function odds(s: Network, input: Input, action: Action, a: NodeId, b?: NodeId): number {
  const f = frame(input), e = (x: string, y: string) => s.edges[key(x, y)] ?? [50, 0, 0, 0, 0, 0, 0]
  const p = (v: number) => Math.round(100 * clamp(v, 0.03, 0.97)) / 100
  const actor = input.actors.find((x) => x.id === a)
  if (action === 'pledge') return p(0.1 + e(a, 'leader')[0] / 120 + ((actor?.satisfaction ?? 50) - 50) / 120 - e(a, 'leader')[6] / 100)
  if (action === 'mediate' && b) return p(0.1 + (e(a, 'leader')[0] + e(b, 'leader')[0]) / 260 - (e(a, b)[6] + e(b, a)[6]) / 160)
  if (action === 'divide') return p(0.75 - 0.35 * f.s.open - 0.25 * (e(a, b ?? '')[4] / 100)) // chance that it stays secret
  if (action === 'expose') return p(0.25 + 0.5 * (0.5 * f.s.law + 0.3 * f.s.open + 0.2 * f.s.audit) + 0.2 * (e('leader', a)[4] / 100))
  return 1
}
/** Direct intervention by the head of government. `purge` is carried out by the caller through the existing purge. */
export function intervene(s: Network, input: Input, action: Action, a: NodeId, b: NodeId | undefined, random: () => number): Outcome {
  const events: NetworkEvent[] = [], emit: Emit = (e) => events.push({ ...e, offset: 0 })
  const fail = (reason: string): Outcome => ({ ok: false, reason, events })
  const f = frame(input)
  if (s.rest > 0) return fail('rest')
  if (a === 'leader' || !f.ids.includes(a) || !actions.includes(action)) return fail('target')
  const pair = action === 'mediate' || action === 'divide' || action === 'expose'
  if (pair && (!b || b === a || !f.ids.includes(b))) return fail('pair')
  if (b === 'leader' && action !== 'expose') return fail('pair')
  ensure(f, s)
  const chance = odds(s, input, action, a, b), m = read(f, s)
  const k = (x: NodeId, y: NodeId) => f.ids.indexOf(x) * f.n + f.ids.indexOf(y)
  const rivals = (x: NodeId) => f.ids.filter((w) => w !== 'leader' && w !== x && m.hostility[k(w, x)] > 50)
  if (action === 'favour') {
    bump(m, 'kept', k(a, 'leader'), 14); bump(m, 'trust', k(a, 'leader'), 6)
    // Favours outside the rules are where graft begins, more so where nobody is watching.
    for (const e of [k(a, 'leader'), k('leader', a)]) bump(m, 'collusion', e, 10 * (1.2 - f.oversight))
    for (const w of rivals(a)) { bump(m, 'broken', k(w, 'leader'), 7); bump(m, 'trust', k(w, 'leader'), -4) }
    emit({ kind: 'favour', a, b: 'leader', members: rivals(a) })
  } else if (action === 'pledge') {
    if (pactsOf(s, a).length >= LIMIT || pactsOf(s, a).some((p) => p.members.includes('leader'))) return fail('pact')
    if (random() < chance) {
      addPact(s, 'formal', [a, 'leader'])
      delete s.withdrawn[a]
      for (const w of rivals(a)) bump(m, 'broken', k(w, 'leader'), 5)
      emit({ kind: 'pledge', a, b: 'leader' })
    } else { bump(m, 'trust', k(a, 'leader'), -4); emit({ kind: 'refused', a, b: 'leader' }) }
  } else if (action === 'mediate') {
    const good = random() < chance
    for (const e of [k(a, b!), k(b!, a)]) { bump(m, 'hostility', e, good ? -25 : 4); if (good) { bump(m, 'kept', e, 10); bump(m, 'broken', e, -12) } }
    for (const x of [a, b!]) bump(m, good ? 'kept' : 'broken', k(x, 'leader'), 4)
    emit({ kind: good ? 'mediated' : 'mediateFail', a, b })
  } else if (action === 'divide') {
    for (const e of [k(a, b!), k(b!, a)]) { bump(m, 'trust', e, -18); bump(m, 'hostility', e, 15) }
    if (random() < chance) emit({ kind: 'divided', a, b })
    else {
      for (const x of [a, b!]) { bump(m, 'broken', k(x, 'leader'), 25); bump(m, 'trust', k(x, 'leader'), -15); bump(m, 'hostility', k(x, 'leader'), 12) }
      emit({ kind: 'plotKnown', a, b })
    }
  } else if (action === 'expose') {
    const p = pairs(f, m).find((x) => x.key === pairKey(a, b!))
    if (!p || p.level < GREY_MIN) { emit({ kind: 'nothing', a, b }); for (const x of [a, b!]) if (x !== 'leader') bump(m, 'broken', k(x, 'leader'), 8) }
    else if (random() < chance) {
      expose(f, s, m, p.key, random, emit)
      for (const x of [a, b!]) if (x !== 'leader') { bump(m, 'broken', k(x, 'leader'), 15); bump(m, 'hostility', k(x, 'leader'), 12) }
      if (f.ids.includes('citizens')) bump(m, 'kept', k('citizens', 'leader'), 8)
    } else {
      for (const x of [a, b!]) if (x !== 'leader') bump(m, 'broken', k(x, 'leader'), 10)
      s.hidden = clamp(s.hidden + 6)
      emit({ kind: 'blockedProbe', a, b })
    }
  }
  write(f, s, m)
  s.rest = REST
  return { ok: true, events, chance }
}
const GREY_MIN = 35
