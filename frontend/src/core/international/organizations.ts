import { clamp } from '../simulation-math'
import { requiredSeats, tally as count } from '../legislation'
import { closeness, draw, emit, nextId, trait } from './state'
import { relation, shift } from './diplomacy'
import { dependence } from './trade'
import { right } from './dependency'
import { impose, lift } from './sanctions'
import type { Clause, Id, MemberStatus, Organization, Resolution, Tally, Vote, World, WorldEvent } from './types'

type Preset = Pick<Organization, 'weight' | 'pass' | 'threshold' | 'veto' | 'dues' | 'policies'>
const preset = (weight: Organization['weight'], pass: Organization['pass'], threshold: number, veto: boolean, dues: number, policies: Clause[] = []): Preset =>
  ({ weight, pass, threshold, veto, dues, policies })
export const orgKinds: Record<string, Preset> = {
  universal: preset('equal', 'super', 60, true, 0.02),
  security: preset('equal', 'super', 66.7, true, 0.04, ['nonaggression']),
  alliance: preset('equal', 'unanimous', 100, false, 0.06, ['defense', 'nonaggression']),
  economic: preset('population', 'double', 55, false, 0.08, ['tariff', 'free']),
  regional: preset('equal', 'simple', 50, false, 0.02),
  finance: preset('dues', 'super', 70, false, 0.05),
  producers: preset('equal', 'unanimous', 100, false, 0.01),
  supranational: preset('population', 'double', 55, false, 0.2, ['tariff', 'free', 'customs', 'union']),
  custom: preset('equal', 'simple', 50, false, 0.01),
}
export const resolutionKinds: Resolution['kind'][] = ['statement', 'sanction', 'lift', 'admit', 'suspend', 'restore', 'expel', 'policy', 'budget', 'chair']
export const orgKindIds = Object.keys(orgKinds)
export function found(w: World, founder: Id, kind: string, input: Partial<Organization> & { invite?: Id[] } = {}, out?: WorldEvent[]) {
  if (!w.countries[founder]) return null
  const { invite = [], ...rest } = input
  const o: Organization = {
    ...structuredClone(orgKinds[kind] ?? orgKinds.custom), id: nextId(w, 'o'), kind: orgKinds[kind] ? kind : 'custom', name: '', purpose: '', charter: '',
    members: {}, chair: founder, permanent: orgKinds[kind]?.veto ? [founder] : [], rotating: [],
    people: 65, budget: 0, council: false, join: { democracy: 0, trust: 0 }, resolutions: [], ...rest,
  }
  o.members = { [founder]: { status: 'full', since: w.month, weight: 1 } }
  w.organizations.push(o)
  for (const id of invite) if (w.countries[id] && id !== founder) o.members[id] = { status: 'full', since: w.month, weight: 1 }
  emit(w, { kind: 'org', how: 'founded', actor: founder, target: founder, ref: o.id, impact: { approval: 0.4 } }, out)
  return o
}
export const status = (o: Organization, id: Id) => o.members[id]?.status
export const membersOf = (o: Organization, s: MemberStatus = 'full') =>
  Object.keys(o.members).filter((id) => o.members[id].status === s)
export const membershipsOf = (w: World, id: Id) =>
  w.organizations.filter((o) => o.members[id] && o.members[id].status !== 'observer')
export const voters = (o: Organization) =>
  membersOf(o).filter((id) => !o.council || o.permanent.includes(id) || o.rotating.includes(id))
export const vetoers = (o: Organization) => o.veto ? membersOf(o).filter((id) => o.permanent.includes(id)) : []

export function voteWeight(w: World, o: Organization, id: Id) {
  const c = w.countries[id]
  const dues = c.profile.gdp * o.dues
  return Math.max(0, o.weight === 'population' ? trait(c, 'population')
    : o.weight === 'economy' ? c.profile.gdp
      : o.weight === 'dues' ? dues || c.profile.gdp
        : o.weight === 'custom' ? o.members[id]?.weight ?? 1 : 1)
}
/** Weighted tally. The seat-count convention is shared with the assembly. */
export function tally(w: World, o: Organization, votes: Record<Id, Vote>): Tally {
  const ids = voters(o)
  const sum = (v?: Vote) => ids.reduce((n, id) => n + (!v || votes[id] === v ? voteWeight(w, o, id) : 0), 0)
  const people = (v?: Vote) => ids.reduce((n, id) => n + (!v || votes[id] === v ? trait(w.countries[id], 'population') : 0), 0)
  const heads = count(ids, () => true, (id) => votes[id])
  const total = sum(), yea = sum('yea'), nay = sum('nay'), abs = total - yea - nay
  const share = clamp(o.threshold, 0, 100) / 100
  const vetoed = vetoers(o).filter((id) => votes[id] === 'nay')
  const equal = o.weight === 'equal'
  // Weighted shares use the same strict-majority rule without integer seats.
  const over = (value: number, all: number, part: number) =>
    all > 0 && (part >= 1 ? value >= all - 1e-9 : value > all * part + 1e-9)
  const limit = o.pass === 'simple' ? 0.5 : o.pass === 'unanimous' ? 1 : share
  const required = equal ? requiredSeats(heads.total, limit) : total * limit
  let pass = heads.total > 0
  if (o.pass === 'unanimous') pass &&= heads.nay === 0 && heads.yea > 0
  else if (o.pass === 'double') pass &&= heads.yea >= requiredSeats(heads.total, share) && people('yea') >= people() * o.people / 100
  else pass &&= equal ? heads.yea >= required : over(yea, total, limit)
  return {
    yea, nay, abs, total, required, countYea: heads.yea,
    peopleYea: people() ? 100 * people('yea') / people() : 0, vetoed, pass: pass && !vetoed.length,
  }
}
/** Position of a member on a motion, from its own interests. */
export function position(w: World, o: Organization, r: Pick<Resolution, 'kind' | 'proposer' | 'target'>, id: Id) {
  const c = w.countries[id]
  if (id === r.proposer) return 2
  const p = relation(w, id, r.proposer), proposer = p.affinity / 45 + (p.trust - 45) / 40
  const t = r.target && r.target !== id && w.countries[r.target] ? relation(w, id, r.target) : null
  const to = t ? t.affinity / 40 + (t.trust - 45) / 35 : r.target === id ? 3 : 0
  const need = t ? dependence(w, id, r.target) / 22 : 0
  const danger = t ? (t.threat - 35) / 30 : 0
  if (r.kind === 'sanction' || r.kind === 'suspend' || r.kind === 'expel')
    return 0.45 * proposer - 0.9 * to - need + 0.5 * danger - 0.1
  if (r.kind === 'admit') return w.countries[r.target]
    ? 0.4 + 0.5 * to + 0.25 * proposer - 0.4 * danger +
      Math.min(0, (trait(w.countries[r.target], 'democracy') - o.join.democracy) / 10) + Math.min(0, ((t?.trust ?? 50) - o.join.trust) / 12) : -2
  if (r.kind === 'lift' || r.kind === 'restore') return 0.9 * to + need + 0.2 * proposer - 0.4 * danger
  if (r.kind === 'chair') return 0.2 + to + 0.3 * proposer
  if (r.kind === 'budget') return 0.25 + 0.4 * proposer - (50 - trait(c, 'percapita')) / 60
  return 0.35 + 0.7 * proposer + 0.4 * to + (r.kind === 'policy' ? (closeness(c, w.countries[r.proposer]) - 50) / 40 : 0)
}
export function motion(w: World, o: Organization, proposer: Id, input: Pick<Resolution, 'kind'> & Partial<Resolution>) {
  const s = status(o, proposer)
  if (input.kind !== 'admit' ? s !== 'full' : !(s === 'full' || input.target === proposer)) return null
  if (o.resolutions.some((r) => !r.result && r.kind === input.kind && r.target === (input.target ?? ''))) return null
  if (['admit', 'suspend', 'restore', 'expel', 'sanction', 'lift', 'chair'].includes(input.kind) && !w.countries[input.target ?? '']) return null
  const r: Resolution = {
    id: nextId(w, 'r'), title: '', target: '', value: '', measures: [], ...input,
    proposer, month: w.month, votes: s === 'full' ? { [proposer]: 'yea' } : {}, result: null,
  }
  o.resolutions.unshift(r)
  if (o.resolutions.length > 60) o.resolutions.length = 60
  return r
}
export function cast(o: Organization, r: Resolution, id: Id, vote: Vote) {
  if (r.result || !voters(o).includes(id)) return false
  r.votes[id] = vote
  return true
}
export function poll(w: World, o: Organization, r: Resolution, automatic: (id: Id) => boolean) {
  for (const id of voters(o)) if (!r.votes[id] && automatic(id)) {
    const v = position(w, o, r, id) + (draw(w) - 0.5) * 0.6
    r.votes[id] = v > 0.12 ? 'yea' : v < -0.12 ? 'nay' : 'abs'
  }
}
export function resolve(w: World, o: Organization, r: Resolution, out?: WorldEvent[]) {
  if (r.result) return r.result
  r.result = tally(w, o, r.votes)
  if (r.result.pass) {
    const m = o.members[r.target]
    if (r.kind === 'admit') admit(w, o, r.target, (r.value as MemberStatus) || 'full')
    if (r.kind === 'suspend' && m) m.status = 'suspended'
    if (r.kind === 'restore' && m) m.status = 'full'
    if (r.kind === 'expel' && m) remove(o, r.target)
    if (r.kind === 'chair' && m?.status === 'full') o.chair = r.target
    if (r.kind === 'budget') o.dues = clamp(Number(r.value) || 0, 0, 5)
    if (r.kind === 'policy' && r.value) {
      const c = r.value as Clause
      o.policies = o.policies.includes(c) ? o.policies.filter((x) => x !== c) : [...o.policies, c]
    }
    // Members that voted against a coercive measure do not carry it out.
    if (r.kind === 'sanction') impose(w, voters(o).filter((id) => id !== r.target && r.votes[id] === 'yea'), r.target, r.measures, { org: o.id, reason: r.title }, out)
    if (r.kind === 'lift') for (const s of w.sanctions.filter((x) => x.org === o.id && x.target === r.target)) lift(w, s, '', out)
    if (['suspend', 'expel', 'sanction'].includes(r.kind))
      for (const id of voters(o)) if (r.votes[id] === 'yea') shift(w, r.target, id, { affinity: -6, trust: -4, tension: 3 })
  }
  emit(w, { kind: 'org', how: r.result.vetoed.length ? 'vetoed' : r.result.pass ? 'passed' : 'failed', actor: r.proposer, target: r.target || r.proposer, ref: o.id, detail: r.kind,
    impact: { approval: r.result.pass ? 0.4 : -0.6, opposition: r.result.pass ? 0 : 0.4 } }, out)
  return r.result
}
export function admit(w: World, o: Organization, id: Id, s: MemberStatus = 'full') {
  if (!w.countries[id]) return false
  o.members[id] = { status: ['full', 'associate', 'observer'].includes(s) ? s : 'full', since: w.month, weight: o.members[id]?.weight ?? 1 }
  return true
}
export function joinError(w: World, o: Organization, id: Id) {
  if (!w.countries[id]) return 'country'
  if (o.members[id]) return 'member'
  if (right(w, id, 'diplomacy') < 35) return 'rights'
  return trait(w.countries[id], 'democracy') < o.join.democracy ? 'democracy' : ''
}
function remove(o: Organization, id: Id) {
  delete o.members[id]
  o.permanent = o.permanent.filter((x) => x !== id)
  o.rotating = o.rotating.filter((x) => x !== id)
  if (o.chair === id) o.chair = membersOf(o)[0] ?? ''
}
export function leave(w: World, o: Organization, id: Id, out?: WorldEvent[]) {
  if (!o.members[id]) return false
  const rest = membersOf(o).filter((x) => x !== id)
  remove(o, id)
  for (const x of rest) shift(w, x, id, { trust: -5, affinity: -4 })
  emit(w, { kind: 'org', how: 'left', actor: id, target: id, ref: o.id, impact: { business: -1, approval: -0.3 } }, out)
  if (!Object.keys(o.members).length) w.organizations = w.organizations.filter((x) => x !== o)
  return true
}
/** Yearly contribution of one state, percent of its output. */
export const dues = (w: World, id: Id) => w.organizations.reduce((n, o) =>
  n + (o.members[id]?.status === 'full' ? o.dues : o.members[id]?.status === 'associate' ? o.dues / 2 : 0), 0)

export function advanceOrganizations(w: World, automatic: (id: Id) => boolean, out?: WorldEvent[]) {
  for (const o of [...w.organizations]) {
    for (const id of Object.keys(o.members)) if (o.members[id].status === 'full')
      o.budget += w.countries[id].profile.gdp * o.dues / 1200
    o.budget *= 0.97
    if (w.month % 24 === 0) {
      const pool = membersOf(o).filter((id) => !o.permanent.includes(id))
      if (o.council && pool.length) {
        const n = Math.max(1, Math.min(10, Math.round(pool.length / 4))), start = Math.floor(w.month / 24) * n
        o.rotating = Array.from({ length: Math.min(n, pool.length) }, (_, i) => pool[(start + i) % pool.length])
      }
    }
    for (const r of o.resolutions) if (!r.result) {
      poll(w, o, r, automatic)
      const waiting = voters(o).some((id) => !r.votes[id])
      if (!waiting || w.month - r.month >= 2) resolve(w, o, r, out)
    }
  }
}
