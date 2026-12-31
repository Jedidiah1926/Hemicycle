import { clamp } from '../simulation-math'
import { emit, nextId, trait } from './state'
import { note, relation, shift, touch } from './diplomacy'
import { dependence, simulate } from './trade'
import { linkOf } from './dependency'
import type { Id, Measure, Sanction, World, WorldEvent } from './types'

// Syropoulos et al. (2022), Table 2: PPML effects on log trade by coverage and
// number of senders. Interpolating between them by level is a game rule.
export const tradeEffect = {
  partial: { unilateral: -0.058, multilateral: -0.231 },
  complete: { unilateral: -1.239, multilateral: -1.353 },
}
const broad = ['import', 'export', 'embargo', 'shipping']
export function impose(w: World, senders: Id[], target: Id, measures: Measure[], input: Partial<Pick<Sanction, 'org' | 'reason' | 'until'>> = {}, out?: WorldEvent[]) {
  const list = [...new Set(senders)].filter((id) => id !== target && w.countries[id] && linkOf(w, id)?.lord !== target)
  const rows = measures.filter((m) => m.type !== 'embargo' || w.goods.some((g) => g.id === m.good))
    .map((m) => ({ ...m, level: clamp(m.level, 1, 100) }))
  if (!list.length || !w.countries[target] || !rows.length) return null
  const s: Sanction = { id: nextId(w, 's'), target, senders: list, measures: rows, since: w.month, until: null, reason: '', org: '', ...input }
  w.sanctions.push(s)
  const weight = Math.max(...rows.map((m) => m.level)) / 100
  for (const id of list) {
    shift(w, target, id, { trust: -10 * weight - 3, affinity: -14 * weight - 3, tension: 12 * weight + 2 })
    if (rows.some((m) => m.type === 'diplomatic')) touch(w, id, target).embassy = false
    note(w, id, target, 'sanction')
  }
  emit(w, { kind: 'sanction', how: 'imposed', actor: list[0], target, ref: s.id, bearer: list.includes(w.home) ? w.home : list[0],
    impact: { business: -2 * weight, approval: 0.3 } }, out)
  return s
}
export function lift(w: World, s: Sanction, by: Id = '', out?: WorldEvent[]) {
  if (!w.sanctions.includes(s)) return false
  const gone = by ? [by] : s.senders
  s.senders = s.senders.filter((id) => !gone.includes(id))
  if (!s.senders.length) w.sanctions = w.sanctions.filter((x) => x !== s)
  for (const id of gone) { shift(w, s.target, id, { trust: 4, affinity: 5, tension: -7 }); note(w, id, s.target, 'sanction:lifted') }
  emit(w, { kind: 'sanction', how: 'lifted', actor: gone[0], target: s.target, ref: s.id, impact: { business: 1 } }, out)
  return true
}

export interface Barrier { log: number; tariff: number; ban: number }
/** Restrictions on shipments of one good from seller to buyer. */
export function barrier(w: World, seller: Id, buyer: Id, good: { id: Id; source: string }, index: Record<string, Sanction[]>): Barrier {
  const out = { log: 0, tariff: 0, ban: 0 }
  for (const [sender, target] of [[seller, buyer], [buyer, seller]] as const) {
    let level = 0, partial = 0
    const many = index[sender + '>' + target] ?? []
    let multilateral = false
    for (const s of many) {
      multilateral ||= s.senders.length > 2 || !!s.org
      for (const m of s.measures) {
        const selling = sender === seller
        if (broad.includes(m.type) && !(m.type === 'import' && selling) && !(m.type === 'export' && !selling)) {
          if (m.type !== 'embargo') level = Math.max(level, m.level / 100)
          else if (m.good === good.id) out.ban = Math.max(out.ban, m.level / 100)
        }
        if (m.type === 'arms' && good.id === 'arms') out.ban = Math.max(out.ban, m.level / 100)
        if (m.type === 'tech' && selling && good.source === 'tech') out.ban = Math.max(out.ban, m.level / 100)
        if (m.type === 'tariff' && !selling) out.tariff += m.level
        if (m.type === 'finance' || m.type === 'freeze') partial = Math.max(partial, m.level / 100)
      }
    }
    const k = multilateral ? 'multilateral' : 'unilateral'
    if (level) out.log += tradeEffect.partial[k] + (tradeEffect.complete[k] - tradeEffect.partial[k]) * level * level
    // Payment restrictions raise trade costs but do not prohibit the shipment.
    else if (partial) out.log += tradeEffect.partial[k] * (0.5 + partial)
  }
  return out
}
export function sanctionIndex(w: World) {
  const index: Record<string, Sanction[]> = {}
  for (const s of w.sanctions) for (const id of s.senders) (index[id + '>' + s.target] ??= []).push(s)
  return index
}
export const sanctionsOn = (w: World, id: Id) => w.sanctions.filter((s) => s.target === id)

/** Capital-account pressure, points. It depends on how much the target relies
 *  on the senders; it never takes a fixed share of output. */
export function financePressure(w: World, id: Id) {
  let v = 0
  for (const s of sanctionsOn(w, id)) {
    const tie = s.senders.reduce((n, x) => n + dependence(w, id, x), 0)
    for (const m of s.measures) if (['finance', 'freeze', 'invest'].includes(m.type))
      v += tie / 100 * m.level / 100 * (m.type === 'finance' ? 6 : m.type === 'freeze' ? 4 : 3)
  }
  return clamp(v, 0, 12)
}
/** Monthly change in support for the sanctioned government. */
export function politicalEffect(w: World, id: Id, hardship: number) {
  const rows = sanctionsOn(w, id)
  if (!rows.length) return { rally: 0, hardship: 0, net: 0 }
  const c = w.countries[id]
  const age = w.month - Math.min(...rows.map((s) => s.since))
  const senders = new Set(rows.flatMap((s) => s.senders))
  const tie = clamp([...senders].reduce((n, x) => n + dependence(w, id, x), 0)) / 100
  const threat = Math.max(...[...senders].map((x) => relation(w, id, x).threat)) / 100
  const claim = (trait(c, 'approval') + trait(c, 'stability')) / 200
  const rally = 2.2 * claim * (1 - tie) * (0.4 + threat) * Math.exp(-age / 9)
  const cost = 0.22 * Math.max(0, hardship)
  return { rally, hardship: cost, net: rally - cost }
}
export interface Estimate {
  id: Id; output: number; prices: number; trade: number; exports: number; shortage: { good: Id; value: number }[]; replaced: number
}
/** Compare the same world with and without the proposal. Nothing is written. */
export function estimate(w: World, senders: Id[], target: Id, measures: Measure[], months = 12): Estimate[] {
  const plain = simulate(w, [], months)
  const change = simulate(w, [{ id: 'trial', target, senders, measures, since: w.month, until: null, reason: '', org: '' }], months)
  return [target, ...senders].map((id) => {
    const a = plain[id], b = change[id]
    const lost = [...(id === target ? senders : [target])]
      .reduce((n, x) => n + Math.max(0, (a.partners[x] ?? 0) - (b.partners[x] ?? 0)), 0)
    const found = Math.max(0, b.trade - (a.trade - lost))
    return {
      id, output: 100 * (b.output / a.output - 1), prices: 100 * (b.prices / a.prices - 1), trade: 100 * (b.trade / Math.max(1e-9, a.trade) - 1),
      exports: 100 * (b.exports / Math.max(1e-9, a.exports) - 1),
      shortage: Object.keys(b.shortage).map((good) => ({ good, value: 100 * (b.shortage[good] - a.shortage[good]) }))
        .filter((x) => x.value > 1).sort((x, y) => y.value - x.value).slice(0, 5),
      replaced: lost > 1e-9 ? clamp(100 * found / lost) : 0,
    }
  })
}
export function advanceSanctions(w: World, automatic: (id: Id) => boolean, hardship: (id: Id) => number, out?: WorldEvent[]) {
  for (const s of [...w.sanctions]) {
    if (s.until != null && w.month >= s.until) { lift(w, s, '', out); continue }
    // Senders leave when the dispute has eased or their own trade cost is high.
    for (const id of [...s.senders]) if (automatic(id) && w.month - s.since > 6) {
      const r = relation(w, id, s.target)
      const wish = (r.affinity + 10) / 40 - (r.tension - 25) / 30 + dependence(w, id, s.target) / 35 + hardship(id) / 12 - (s.org ? 0.6 : 0)
      if (wish > 1.4) lift(w, s, id, out)
    }
  }
}
