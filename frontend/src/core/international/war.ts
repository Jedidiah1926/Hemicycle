import { relation, status } from './diplomacy'
import { inForce } from './treaties'
import { linkOf, lordOf, right } from './dependency'
import { sanctionsOn } from './sanctions'
import type { Clause, Id, World } from './types'

/** Read-only view for a future war engine. It holds no battle or movement rules. */
export interface WarView {
  allies(id: Id): Id[]
  hostile(id: Id): Id[]
  neutral(id: Id): Id[]
  transit(mover: Id, owner: Id): boolean
  defends(id: Id, attacked: Id): Duty | null
  joins(id: Id, attacker: Id): Duty | null
  obligations(attacked: Id, attacker: Id): Duty[]
  bases(id: Id): { host: Id; treaty: Id }[]
  arms(id: Id): { imports: number; exports: number; suppliers: [Id, number][] }
  reserves(id: Id, good?: Id): { good: Id; quantity: number; months: number }[]
  fuel(id: Id): { good: Id; quantity: number; months: number }[]
  armsCapacity(id: Id): { capacity: number; output: number; limitedBy: Id[] }
  suppliers(id: Id, good: Id): { id: Id; quantity: number }[]
  militaryAutonomy(id: Id): number
  sanctions(id: Id): { id: Id; senders: Id[]; since: number; org: Id }[]
}
export interface Duty { id: Id; toward: Id; basis: 'treaty' | 'organization' | 'dependency'; ref: Id; kind: 'defense' | 'offense' }

export function warView(w: World): WarView {
  const others = (id: Id) => Object.keys(w.countries).filter((k) => k !== id)
  const orgs = (a: Id, b: Id, c: Clause) => w.organizations.filter((o) =>
    o.members[a]?.status === 'full' && o.members[b]?.status === 'full' && o.policies.includes(c))
  const duty = (id: Id, toward: Id, clause: 'defense' | 'offense'): Duty | null => {
    if (id === toward || !w.countries[id] || !w.countries[toward]) return null
    const t = inForce(w, id, toward).find((x) => x.clauses.includes(clause))
    if (t) return { id, toward, basis: 'treaty', ref: t.id, kind: clause }
    const o = orgs(id, toward, clause)[0]
    if (o) return { id, toward, basis: 'organization', ref: o.id, kind: clause }
    const d = linkOf(w, id)
    if (d?.lord === toward && d.war) return { id, toward, basis: 'dependency', ref: d.id, kind: clause }
    const s = linkOf(w, toward)
    // An overlord with military control answers for its subject's defence.
    return clause === 'defense' && s?.lord === id && s.rights.military < 50
      ? { id, toward, basis: 'dependency', ref: s.id, kind: clause } : null
  }
  const stock = (id: Id, good: Id) => {
    const r = w.market.reports[id]?.[good]
    const quantity = w.market.cells[id]?.[good]?.stock ?? 0
    return { good, quantity, months: r && r.need > 1e-12 ? quantity / r.need : 0 }
  }
  const allies = (id: Id) => others(id).filter((k) => status(w, id, k) === 'ally' || !!duty(k, id, 'defense') || !!duty(id, k, 'defense'))
  const hostile = (id: Id) => others(id).filter((k) => ['hostile', 'war'].includes(status(w, id, k)))
  return {
    allies, hostile,
    neutral: (id) => { const used = new Set([...allies(id), ...hostile(id)]); return others(id).filter((k) => !used.has(k)) },
    transit: (mover, owner) => {
      if (mover === owner) return true
      if (inForce(w, mover, owner).some((t) => t.clauses.includes('transit') || t.clauses.includes('base'))) return true
      const d = linkOf(w, owner)
      return (d?.lord === mover && (d.garrison || d.rights.military < 50)) || orgs(mover, owner, 'transit').length > 0
    },
    defends: (id, attacked) => duty(id, attacked, 'defense'),
    joins: (id, attacker) => duty(id, attacker, 'offense'),
    obligations: (attacked, attacker) => others(attacked).filter((k) => k !== attacker)
      .flatMap((k) => { const d = duty(k, attacked, 'defense'); return d ? [d] : [] }),
    bases: (id) => w.treaties.filter((t) => t.stage === 'force' && t.clauses.includes('base') && t.parties.includes(id))
      .flatMap((t) => t.parties.filter((p) => p !== id).map((host) => ({ host, treaty: t.id }))),
    arms: (id) => {
      const r = w.market.reports[id]?.arms
      return { imports: r?.imports ?? 0, exports: r?.exports ?? 0, suppliers: [...(w.market.flows[id]?.arms ?? [])] }
    },
    reserves: (id, good) => w.goods.filter((g) => good ? g.id === good : g.strategic).map((g) => stock(id, g.id)),
    fuel: (id) => ['oil', 'gas', 'coal'].filter((k) => w.goods.some((g) => g.id === k)).map((k) => stock(id, k)),
    armsCapacity: (id) => ({
      capacity: w.market.cells[id]?.arms?.cap ?? 0, output: w.market.reports[id]?.arms?.made ?? 0,
      limitedBy: Object.keys(w.inputs.arms ?? {}).filter((k) => { const r = w.market.reports[id]?.[k]; return r && r.unmet > 0.02 * r.need }),
    }),
    suppliers: (id, good) => (w.market.flows[id]?.[good] ?? []).map(([k, quantity]) => ({ id: k, quantity })),
    militaryAutonomy: (id) => right(w, id, 'military'),
    sanctions: (id) => sanctionsOn(w, id).map(({ id: ref, senders, since, org }) => ({ id: ref, senders: [...senders], since, org })),
  }
}
export { lordOf, relation }
