import { clamp } from '../simulation-math'
import { requiredSeats } from '../legislation'
import { closeness, draw, emit, logistic, might, nextId, trait } from './state'
import { complement, dependence } from './trade'
import { note, relation, shift, tied } from './diplomacy'
import { lordOf, right } from './dependency'
import { clauseIds, type Clause, type Id, type Step, type Treaty, type World, type WorldEvent } from './types'

export const treatyKinds: Record<string, { clauses: Clause[]; term: number }> = {
  nonaggression: { clauses: ['nonaggression'], term: 120 },
  defense: { clauses: ['defense', 'nonaggression'], term: 240 },
  alliance: { clauses: ['defense', 'offense', 'nonaggression', 'transit'], term: 240 },
  trade: { clauses: ['tariff'], term: 120 },
  fta: { clauses: ['tariff', 'free'], term: 0 },
  customs: { clauses: ['tariff', 'free', 'customs'], term: 0 },
  economic: { clauses: ['tariff', 'free', 'customs', 'union', 'invest'], term: 0 },
  monetary: { clauses: ['currency', 'invest'], term: 0 },
  investment: { clauses: ['invest'], term: 180 },
  resource: { clauses: ['supply'], term: 60 },
  base: { clauses: ['base'], term: 120 },
  transit: { clauses: ['transit'], term: 60 },
  tech: { clauses: ['tech'], term: 60 },
  border: { clauses: ['border', 'nonaggression'], term: 0 },
  peace: { clauses: ['peace', 'nonaggression'], term: 0 },
  custom: { clauses: [], term: 60 },
}
export const treatyKindIds = Object.keys(treatyKinds)
const security: Clause[] = ['defense', 'offense', 'base', 'transit']
const sovereign: Clause[] = ['union', 'currency', 'offense']
export const active = (t: Treaty) => t.stage === 'force'
export const pending = (t: Treaty) => ['negotiating', 'agreed', 'ratifying'].includes(t.stage)
export function inForce(w: World, a: Id, b: Id) {
  return w.treaties.filter((t) => t.stage === 'force' && t.parties.includes(a) && t.parties.includes(b))
}
export function ruleFor(w: World, id: Id, clauses: Clause[]): Step[] {
  const c = w.countries[id]
  if (c.ratify) return c.ratify
  const d = trait(c, 'democracy')
  if (d < 30) return ['head']
  const deep = clauses.some((x) => sovereign.includes(x))
  if (d < 45) return deep ? ['legislature', 'head'] : ['executive']
  return deep ? ['super', 'head'] : ['legislature']
}

export function treatyError(w: World, parties: Id[], clauses: Clause[]) {
  const ids = [...new Set(parties)]
  if (ids.length < 2 || ids.length !== parties.length || ids.some((p) => !w.countries[p])) return 'parties'
  if (!clauses.length) return 'clauses'
  for (const id of ids) {
    const lord = lordOf(w, id)
    // The overlord may approve by being a party itself.
    if (lord && !ids.includes(lord) && right(w, id, 'treaty') < 40) return 'rights'
  }
  if (!clauses.includes('peace'))
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++)
      if (!tied(w, ids[i], ids[j])) return 'closed'
  return ''
}
export function propose(w: World, proposer: Id, parties: Id[], kind: string, input: {
  name?: string; clauses?: Clause[]; term?: number; renewable?: boolean; supply?: Treaty['supply']
} = {}, out?: WorldEvent[]) {
  const preset = treatyKinds[kind] ?? treatyKinds.custom
  const clauses = clauseIds.filter((c) => (input.clauses?.length ? input.clauses : preset.clauses).includes(c))
  let reason = treatyError(w, parties, clauses)
  if (!reason && !parties.includes(proposer)) reason = 'parties'
  if (!reason && clauses.includes('supply')) {
    const s = input.supply
    if (!s || !parties.includes(s.from) || !parties.includes(s.to) || s.from === s.to || !w.goods.some((g) => g.id === s.good)) reason = 'supply'
  }
  if (reason) return { ok: false as const, reason }
  const t: Treaty = {
    id: nextId(w, 't'), kind: treatyKinds[kind] ? kind : 'custom', name: input.name?.trim().slice(0, 80) ?? '',
    proposer, parties: [...parties], clauses,
    supply: clauses.includes('supply') ? { ...input.supply!, share: clamp(input.supply!.share, 1, 60) } : null,
    term: Math.round(clamp(input.term ?? preset.term, 0, 1200)), renewable: input.renewable !== false,
    stage: 'negotiating', rounds: 0, opened: w.month, signed: { [proposer]: true }, ratified: {}, since: null, until: null,
    origin: {}, breach: null, history: [{ month: w.month, kind: 'proposed', by: proposer }],
  }
  w.treaties.push(t)
  emit(w, { kind: 'treaty', how: 'proposed', actor: proposer, target: parties.find((p) => p !== proposer)!, ref: t.id }, out)
  return { ok: true as const, treaty: t }
}
const record = (w: World, t: Treaty, kind: string, by: Id, detail?: string) => {
  t.history.push({ month: w.month, kind, by, ...(detail ? { detail } : {}) })
  if (t.history.length > 60) t.history.splice(1, 1)
}

/** Net value of each clause for one party, on the logit scale. */
export function appraise(w: World, t: Pick<Treaty, 'clauses' | 'parties' | 'supply' | 'term'>, id: Id) {
  const me = w.countries[id], others = t.parties.filter((p) => p !== id)
  const mean = (f: (p: Id) => number) => others.reduce((n, p) => n + f(p), 0) / Math.max(1, others.length)
  const trust = mean((p) => (relation(w, id, p).trust - 45) / 25)
  const threat = mean((p) => (relation(w, id, p).threat - 35) / 30)
  const tension = mean((p) => relation(w, id, p).tension / 45)
  const credit = mean((p) => (relation(w, id, p).credit - 50) / 25)
  const strength = mean((p) => might(w.countries[p]) / (might(me) + might(w.countries[p])))
  const trade = mean((p) => dependence(w, id, p) / 30)
  const fit = mean((p) => complement(w, id, p))
  const close = mean((p) => (closeness(me, w.countries[p]) - 55) / 30)
  // Common danger comes from third states already dealt with by both sides.
  let danger = 0
  for (const k of Object.keys(w.relations)) {
    const [a, x] = k.split('>')
    if (a !== id || others.includes(x)) continue
    const both = mean((p) => w.relations[p + '>' + x]?.threat ?? 25)
    danger = Math.max(danger, (Math.min(w.relations[k].threat, both) - 30) / 25)
  }
  const values: Record<Clause, number> = {
    nonaggression: 0.5 + 0.4 * threat + 0.3 * credit,
    defense: -0.9 + 1.1 * danger + 1.5 * strength + 0.7 * trust + 0.4 * credit,
    offense: -1.7 + 0.9 * danger + 0.8 * trust + 0.5 * close,
    tariff: 0.3 + 0.5 * trade + 0.6 * fit,
    free: -0.2 + 0.5 * trade + 0.7 * fit - 0.4 * Math.max(0, strength - 0.75),
    customs: -0.5 + 0.4 * trade + 0.5 * close,
    union: -0.9 + 0.5 * trade + 0.8 * close + 0.4 * trust,
    currency: -1.2 + 0.6 * trade + 0.8 * close + 0.5 * trust,
    invest: 0.3 + 0.3 * trade + 0.3 * credit,
    supply: !t.supply ? 0 : t.supply.to === id ? 0.9 : t.supply.from === id ? 0.2 + 0.3 * trade - t.supply.share / 60 : 0,
    base: -1.4 + 0.7 * danger + 0.8 * trust + 0.6 * strength,
    transit: -0.7 + 0.8 * trust - 0.4 * threat,
    tech: 0.2 + 0.4 * trust + 0.4 * strength,
    border: 0.3 + 0.3 * trust + 0.4 * threat,
    peace: mean((p) => w.engaged?.[id + '>' + p] ?? 0.4 + 0.5 * threat + 0.3 * tension),
  }
  const parts: { key: string; value: number }[] = t.clauses.map((c) => ({ key: c, value: values[c] }))
  if (!t.parties.includes(lordOf(w, id)) && lordOf(w, id)) parts.push({ key: 'overlord', value: -0.6 })
  parts.push({ key: 'trust', value: 0.5 * trust })
  parts.push({ key: 'tension', value: t.clauses.includes('peace') ? 0 : -0.7 * Math.max(0, tension - 0.5) })
  parts.push({ key: 'length', value: t.term === 0 || t.term > 180 ? -0.15 : 0.05 })
  return { value: parts.reduce((n, p) => n + p.value, 0), parts }
}

/** Expected share of an assembly that would vote for the treaty. */
export function domesticSupport(w: World, t: Treaty, id: Id) {
  const c = w.countries[id], v = appraise(w, t, id).value
  const government = trait(c, 'legislature')
  // Opposition parties criticize costly or unpopular agreements.
  const other = clamp(100 * logistic(v - 0.7 + (trait(c, 'approval') - 50) / 40))
  const loyal = clamp(100 * logistic(2 + v * 0.5 + (trait(c, 'stability') - 50) / 35))
  return {
    legislature: (government * loyal + (100 - government) * other) / 100,
    people: clamp(100 * logistic(v * 0.6 + (trait(c, 'approval') - 48) / 30)),
  }
}
/** Same quorum convention as bills: a strict fraction of all seats. */
export const passes = (percent: number, step: Step) =>
  percent >= requiredSeats(100, step === 'super' ? 2 / 3 : 1 / 2)

export function amend(w: World, t: Treaty, by: Id, change: Partial<Pick<Treaty, 'clauses' | 'term' | 'name' | 'renewable' | 'supply'>>, out?: WorldEvent[]) {
  if (t.stage !== 'negotiating' || !t.parties.includes(by)) return false
  if (change.clauses) {
    const next = clauseIds.filter((c) => change.clauses!.includes(c) && (c !== 'supply' || (change.supply ?? t.supply)))
    if (!next.length) return false
    t.clauses = next
    if (!next.includes('supply')) t.supply = null
  }
  if (change.supply && t.clauses.includes('supply')) t.supply = { ...change.supply }
  if (change.term != null) t.term = Math.round(clamp(change.term, 0, 1200))
  if (change.name != null) t.name = change.name.trim().slice(0, 80)
  if (change.renewable != null) t.renewable = change.renewable
  // New wording needs fresh consent from everyone else.
  t.signed = { [by]: true }
  record(w, t, 'amended', by)
  emit(w, { kind: 'treaty', how: 'amended', actor: by, target: t.parties.find((p) => p !== by)!, ref: t.id }, out)
  return true
}
/** Consent to the current wording. This is not a signature. */
export function agree(t: Treaty, by: Id) {
  if (t.stage !== 'negotiating' || !t.parties.includes(by)) return false
  t.signed[by] = true
  return true
}
export function reject(w: World, t: Treaty, by: Id, how = 'rejected', out?: WorldEvent[]) {
  if (!pending(t)) return false
  const failed = t.stage === 'ratifying'
  t.stage = 'rejected'
  record(w, t, how, by)
  for (const p of t.parties) if (p !== by) shift(w, p, by, { trust: failed ? -6 : -2, credit: failed ? -4 : 0 })
  emit(w, { kind: 'treaty', how: failed ? 'unratified' : 'rejected', actor: by, target: t.parties.find((p) => p !== by)!, ref: t.id,
    impact: failed ? { approval: -1.2, opposition: 0.8 } : undefined }, out)
  return true
}
/** Signature only opens domestic ratification. */
export function sign(w: World, t: Treaty, by: Id, out?: WorldEvent[]) {
  if (t.stage !== 'agreed' || !t.parties.includes(by) || t.signed[by]) return false
  t.signed[by] = true
  record(w, t, 'signed', by)
  if (t.parties.every((p) => t.signed[p])) {
    t.stage = 'ratifying'
    for (const p of t.parties) {
      t.ratified[p] = { steps: ruleFor(w, p, t.clauses), done: [], result: '' }
      t.origin[p] = { democracy: trait(w.countries[p], 'democracy'), might: might(w.countries[p]) }
    }
    emit(w, { kind: 'treaty', how: 'signed', actor: by, target: t.parties.find((p) => p !== by)!, ref: t.id }, out)
  }
  return true
}
export const nextStep = (t: Treaty, id: Id): Step | undefined => {
  const r = t.ratified[id]
  return t.stage === 'ratifying' && r && !r.result ? r.steps[r.done.length] : undefined
}
export function ratify(w: World, t: Treaty, id: Id, step: Step, pass: boolean, out?: WorldEvent[]) {
  if (nextStep(t, id) !== step) return false
  const r = t.ratified[id]
  record(w, t, pass ? 'ratified' : 'unratified', id, step)
  if (!pass) {
    r.result = 'fail'
    // A multilateral treaty can survive without one signatory.
    if (t.parties.length > 2 && id !== t.proposer) {
      t.parties = t.parties.filter((p) => p !== id)
      shift(w, t.proposer, id, { trust: -4, credit: -3 })
      emit(w, { kind: 'treaty', how: 'left', actor: id, target: t.proposer, ref: t.id, impact: { approval: -0.6, opposition: 0.5 } }, out)
    } else return reject(w, t, id, 'unratified', out)
  } else {
    r.done.push(step)
    if (r.done.length === r.steps.length) r.result = 'pass'
  }
  if (t.parties.every((p) => t.ratified[p]?.result === 'pass')) enact(w, t, out)
  return true
}
/** Bring treaties into force when every remaining party has ratified. */
export function enforceTreaties(w: World, out?: WorldEvent[]) {
  for (const t of w.treaties) if (t.stage === 'ratifying' && t.parties.every((p) => t.ratified[p]?.result === 'pass')) enact(w, t, out)
}
function enact(w: World, t: Treaty, out?: WorldEvent[]) {
  t.stage = 'force'
  t.since = w.month
  t.until = t.term ? w.month + t.term : null
  record(w, t, 'force', t.proposer)
  const military = t.clauses.some((c) => security.includes(c))
  for (const a of t.parties) for (const b of t.parties) if (a !== b) {
    shift(w, a, b, { trust: 6, affinity: 5, tension: t.clauses.includes('peace') ? -40 : -5 })
    if (t.clauses.includes('peace')) {
      const r = relation(w, a, b)
      if (r.manual === 'war' || r.manual === 'hostile') r.manual = 'neutral'
      r.severed = false; r.recognized = true
    }
    if (t.parties.indexOf(a) < t.parties.indexOf(b)) note(w, a, b, 'treaty:' + t.kind)
  }
  emit(w, { kind: 'treaty', how: 'force', actor: t.proposer, target: t.parties.find((p) => p !== t.proposer)!, ref: t.id,
    bearer: t.parties.includes(w.home) ? w.home : undefined,
    impact: { approval: 0.8, army: military ? 2 : 0, civic: military ? -1 : 1, business: military ? 0 : 2 } }, out)
}
export function terminate(w: World, t: Treaty, by: Id, out?: WorldEvent[]) {
  if (!active(t) && t.stage !== 'breached') return false
  const rest = t.parties.filter((p) => p !== by)
  for (const p of rest) shift(w, p, by, { trust: -9, affinity: -7, credit: -6 })
  record(w, t, 'terminated', by)
  if (rest.length > 1) t.parties = rest
  else t.stage = 'terminated'
  emit(w, { kind: 'treaty', how: 'terminated', actor: by, target: rest[0], ref: t.id, impact: { approval: -0.8, opposition: 0.6 } }, out)
  return true
}
export function breach(w: World, t: Treaty, by: Id, out?: WorldEvent[]) {
  if (!active(t)) return false
  t.stage = 'breached'
  t.breach = { by, month: w.month }
  record(w, t, 'breached', by)
  const injured = t.parties.filter((p) => p !== by)
  for (const p of injured) shift(w, p, by, { trust: -24, affinity: -18, credit: -22, tension: 14 })
  // Reputation reaches states that already deal with the violator.
  for (const k of Object.keys(w.relations)) {
    const [a, b] = k.split('>')
    if (b === by && !injured.includes(a)) shift(w, a, b, { credit: -7, trust: -2 })
  }
  emit(w, { kind: 'treaty', how: 'breached', actor: by, target: injured[0], ref: t.id, impact: { approval: -1.2, opposition: 1 } }, out)
  return true
}
/** The injured side may forgive a breach and keep the treaty. */
export function forgive(w: World, t: Treaty, out?: WorldEvent[]) {
  if (t.stage !== 'breached') return false
  t.stage = 'force'
  const by = t.breach!.by
  t.breach = null
  record(w, t, 'restored', by)
  for (const p of t.parties) if (p !== by) shift(w, by, p, { trust: 5, affinity: 5 })
  emit(w, { kind: 'treaty', how: 'restored', actor: by, target: t.parties.find((p) => p !== by)!, ref: t.id }, out)
  return true
}
/** Monthly breach probability. Leeds (2003) motivates the signs: institutional
 *  or power change, nondemocracy and greater power raise it. The base rate and
 *  magnitudes are scenario values and not her estimates. */
export function breachRisk(w: World, t: Treaty, id: Id) {
  const c = w.countries[id], o = t.origin[id]
  const others = t.parties.filter((p) => p !== id)
  const trust = others.reduce((n, p) => n + relation(w, id, p).trust, 0) / Math.max(1, others.length)
  const change = o ? Math.abs(trait(c, 'democracy') - o.democracy) / 30 + Math.abs(Math.log(might(c) / o.might)) : 0
  const share = might(c) / t.parties.reduce((n, p) => n + might(w.countries[p]), 0)
  return clamp(0.0006 * Math.exp(1.1 * change + (50 - trait(c, 'democracy')) / 45 + (share - 0.5) * 1.2 + (45 - trust) / 20), 0, 0.2)
}

export function advanceTreaties(w: World, automatic: (id: Id) => boolean, out?: WorldEvent[]) {
  for (const t of [...w.treaties]) {
    if (t.stage === 'negotiating') {
      t.rounds++
      let ready = true
      for (const id of t.parties) {
        if (!automatic(id)) { if (!t.signed[id]) ready = false; continue }
        const v = appraise(w, t, id)
        if (v.value >= 0.25) continue
        ready = false
        const worst = v.parts.filter((p) => (t.clauses as string[]).includes(p.key)).sort((a, b) => a.value - b.value)[0]
        if (v.value < -2.2 || t.rounds >= 6) { reject(w, t, id, 'rejected', out); break }
        // Seek agreement by dropping the costliest clause or shortening the term.
        if (t.clauses.length > 1 && worst.value < -0.3) amend(w, t, id, { clauses: t.clauses.filter((c) => c !== worst.key) }, out)
        else if (t.term === 0 || t.term > 60) amend(w, t, id, { term: 60 }, out)
        else { reject(w, t, id, 'rejected', out) }
        break
      }
      if (t.stage === 'negotiating' && ready) {
        t.stage = 'agreed'; t.signed = {}
        record(w, t, 'agreed', t.proposer)
        emit(w, { kind: 'treaty', how: 'agreed', actor: t.proposer, target: t.parties.find((p) => p !== t.proposer)!, ref: t.id }, out)
      } else if (t.stage === 'negotiating' && t.rounds >= 12) reject(w, t, t.proposer, 'lapsed', out)
    } else if (t.stage === 'agreed') {
      for (const id of t.parties) if (automatic(id)) sign(w, t, id, out)
    } else if (t.stage === 'ratifying') {
      for (const id of [...t.parties]) {
        const step = nextStep(t, id)
        if (!step || !automatic(id)) continue
        const s = domesticSupport(w, t, id), swing = (draw(w) - 0.5) * 12
        const ok = step === 'legislature' || step === 'super' ? passes(s.legislature + swing, step)
          : step === 'referendum' ? s.people + swing > 50
            : appraise(w, t, id).value > -0.4
        ratify(w, t, id, step, ok, out)
        if (t.stage !== 'ratifying') break
      }
    } else if (active(t)) {
      if (t.until != null && w.month >= t.until) {
        const keep = t.renewable && t.parties.every((p) => (automatic(p) ? appraise(w, t, p).value > 0 : !t.signed['end:' + p]))
        if (keep) {
          t.until = w.month + t.term
          record(w, t, 'renewed', t.proposer)
          emit(w, { kind: 'treaty', how: 'renewed', actor: t.proposer, target: t.parties.find((p) => p !== t.proposer)!, ref: t.id }, out)
        } else {
          t.stage = 'expired'
          record(w, t, 'expired', t.proposer)
          emit(w, { kind: 'treaty', how: 'expired', actor: t.proposer, target: t.parties.find((p) => p !== t.proposer)!, ref: t.id }, out)
        }
        continue
      }
      for (const id of t.parties) if (id !== w.home && draw(w) < breachRisk(w, t, id)) { breach(w, t, id, out); break }
    } else if (t.stage === 'breached' && t.breach && w.month - t.breach.month >= 3) {
      const injured = t.parties.find((p) => p !== t.breach!.by && automatic(p))
      if (injured) {
        if (relation(w, injured, t.breach.by).trust > 35) forgive(w, t, out)
        else terminate(w, t, injured, out)
      }
    }
  }
  const closed = w.treaties.filter((t) => ['rejected', 'terminated', 'expired'].includes(t.stage))
  if (closed.length > 80) {
    const drop = new Set(closed.slice(0, closed.length - 80))
    w.treaties = w.treaties.filter((t) => !drop.has(t))
  }
}
