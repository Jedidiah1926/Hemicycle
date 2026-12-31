import { clamp } from '../simulation-math'
import { closeness, draw, emit, logistic, nextId, trait } from './state'
import { dependence } from './trade'
import { note, relation, shift, touch } from './diplomacy'
import { rightIds, type Dependency, type Id, type Right, type World, type WorldEvent } from './types'

type Preset = [number[], Partial<Pick<Dependency, 'garrison' | 'tribute' | 'war'>>]
// internal, diplomacy, military, economy, currency, treaty, election, head, government, territory
export const kinds: Record<string, Preset> = {
  autonomous: [[90, 25, 15, 75, 40, 20, 100, 50, 90, 70], {}],
  dependent: [[60, 20, 20, 50, 30, 15, 70, 40, 60, 50], { tribute: 0.5 }],
  satellite: [[55, 30, 30, 45, 60, 35, 40, 50, 45, 85], { garrison: true, war: true }],
  protectorate: [[85, 20, 10, 80, 80, 25, 90, 85, 85, 80], { garrison: true, tribute: -0.3 }],
  puppet: [[25, 5, 5, 25, 30, 5, 10, 5, 10, 60], { garrison: true, tribute: 1, war: true }],
  vassal: [[75, 25, 45, 70, 70, 20, 70, 75, 75, 75], { tribute: 1.2, war: true }],
  colony: [[15, 0, 0, 15, 5, 0, 10, 0, 5, 10], { garrison: true, tribute: 2, war: true }],
  tributary: [[95, 70, 85, 90, 100, 70, 100, 90, 95, 95], { tribute: 0.6 }],
  union: [[95, 60, 60, 95, 95, 60, 100, 0, 90, 95], { war: true }],
  associated: [[100, 70, 30, 85, 30, 75, 100, 100, 100, 95], { tribute: -0.6 }],
  custom: [[70, 50, 50, 70, 70, 50, 80, 70, 70, 70], {}],
}
export const kindIds = Object.keys(kinds)
export const lordOf = (w: World, id: Id) => w.dependencies.find((d) => d.subject === id)?.lord ?? ''
export const linkOf = (w: World, id: Id) => w.dependencies.find((d) => d.subject === id)
export const autonomy = (d: Dependency) =>
  rightIds.reduce((n, k) => n + d.rights[k], 0) / rightIds.length
/** Independent states hold every right in full. */
export const right = (w: World, id: Id, k: Right) => linkOf(w, id)?.rights[k] ?? 100

export function linkError(w: World, lord: Id, subject: Id) {
  if (!w.countries[lord] || !w.countries[subject]) return 'country'
  if (lord === subject) return 'self'
  if (lordOf(w, subject)) return 'taken'
  for (let at = lord, n = 0; at; at = lordOf(w, at)) {
    if (at === subject || ++n > w.dependencies.length + 1) return 'cycle'
  }
  return ''
}
export function link(w: World, lord: Id, subject: Id, kind: string, input: Partial<Dependency> = {}) {
  const error = linkError(w, lord, subject)
  if (error) return { ok: false as const, reason: error }
  const [rights, extra] = kinds[kind] ?? kinds.custom
  const d: Dependency = {
    id: nextId(w, 'd'), lord, subject, kind: kinds[kind] ? kind : 'custom', label: '',
    rights: Object.fromEntries(rightIds.map((k, i) => [k, rights[i]])) as Record<Right, number>,
    garrison: false, tribute: 0, supply: null, war: false,
    loyal: 40, independence: 25, demand: '', since: w.month, source: 'game',
    ...extra, ...input,
  }
  w.dependencies.push(d)
  touch(w, lord, subject); touch(w, subject, lord)
  note(w, lord, subject, 'linked')
  return { ok: true as const, link: d }
}
export function setRight(d: Dependency, k: Right, v: number) {
  d.rights[k] = clamp(Math.round(v))
}

/** What drives support for independence. Values are contributions in points. */
export function pressure(w: World, d: Dependency) {
  const lord = w.countries[d.lord], subject = w.countries[d.subject]
  const r = relation(w, d.subject, d.lord), free = autonomy(d)
  const size = subject.profile.gdp / (lord.profile.gdp + subject.profile.gdp)
  return [
    { key: 'autonomy', value: (60 - free) * 0.35 },
    { key: 'identity', value: (60 - closeness(lord, subject)) * 0.22 },
    { key: 'size', value: size * 45 },
    { key: 'burden', value: d.tribute * 9 + (d.supply ? d.supply.share * 0.12 : 0) },
    { key: 'relation', value: (45 - r.trust) * 0.25 - r.affinity * 0.1 },
    { key: 'dependence', value: -dependence(w, d.subject, d.lord) * 0.22 },
    { key: 'garrison', value: d.garrison ? (trait(subject, 'democracy') - 35) * 0.12 : 0 },
    { key: 'overlord', value: (50 - trait(lord, 'stability')) * 0.25 },
  ]
}
export function sever(w: World, d: Dependency, how: 'peaceful' | 'declared' | 'released', out?: WorldEvent[]) {
  w.dependencies = w.dependencies.filter((x) => x !== d)
  const r = touch(w, d.subject, d.lord), back = touch(w, d.lord, d.subject)
  r.recognized = r.embassy = true
  // Full foreign-policy rights return because no dependency remains to limit them.
  if (how === 'declared') {
    back.recognized = false
    shift(w, d.lord, d.subject, { trust: -25, affinity: -25, tension: 30 })
    shift(w, d.subject, d.lord, { trust: -20, affinity: -20, tension: 28, threat: 20 })
  } else {
    back.recognized = true
    shift(w, d.subject, d.lord, { trust: 12, affinity: 12, tension: -15 })
  }
  note(w, d.subject, d.lord, 'independence:' + how)
  const impact = d.lord === w.home
    ? { approval: how === 'declared' ? -3 : -0.5, army: how === 'declared' ? -4 : -1, opposition: how === 'declared' ? 1.5 : 0.3 }
    : { approval: 5 }
  emit(w, { kind: 'dependency', how, actor: d.subject, target: d.lord, ref: d.id, impact,
    bearer: d.lord === w.home ? d.lord : d.subject }, out)
}
/** Response of the overlord to a request, by the same rule for every state. */
export function concede(w: World, d: Dependency) {
  const lord = w.countries[d.lord], r = relation(w, d.lord, d.subject)
  return logistic(-1.2 + (trait(lord, 'democracy') - 50) / 30 + r.affinity / 60 +
    (d.independence - 60) / 25 - (trait(lord, 'military') - 50) / 60 - (d.demand === 'independence' ? 0.9 : 0))
}
export function answer(w: World, d: Dependency, how: 'grant' | 'refuse' | 'negotiate', out?: WorldEvent[]) {
  if (!d.demand) return false
  const demand = d.demand
  d.demand = ''
  if (how === 'refuse') {
    d.independence = clamp(d.independence + 7); d.loyal = clamp(d.loyal - 5)
    shift(w, d.subject, d.lord, { trust: -8, affinity: -9, tension: 9 })
  } else if (demand === 'independence' && how === 'grant') { sever(w, d, 'peaceful', out); return true }
  else {
    const step = how === 'grant' ? 14 : 7
    for (const k of rightIds) setRight(d, k, d.rights[k] + step)
    d.independence = clamp(d.independence - step); d.loyal = clamp(d.loyal + 5)
    shift(w, d.subject, d.lord, { trust: 6, affinity: 6, tension: -6 })
  }
  emit(w, { kind: 'dependency', how, actor: d.lord, target: d.subject, ref: d.id, detail: demand,
    impact: { opposition: how === 'refuse' ? 0 : 0.2 } }, out)
  return true
}
export function interfere(w: World, d: Dependency, k: Right, out?: WorldEvent[]) {
  setRight(d, k, d.rights[k] - 15)
  d.independence = clamp(d.independence + 5); d.loyal = clamp(d.loyal - 3)
  shift(w, d.subject, d.lord, { trust: -7, affinity: -8, tension: 8 })
  emit(w, { kind: 'dependency', how: 'interfere', actor: d.lord, target: d.subject, ref: d.id, detail: k, impact: { civic: -1 } }, out)
}
/** Peaceful unification needs consent in both states. */
export function unionChance(w: World, a: Id, b: Id) {
  const x = w.countries[a], y = w.countries[b]
  const one = (p: Id, q: Id) => logistic(-4 + closeness(w.countries[p], w.countries[q]) / 28 +
    (relation(w, p, q).trust - 50) / 18 + relation(w, p, q).affinity / 45 -
    (linkOf(w, p)?.independence ?? 40) / 30)
  return { p: Math.min(one(a, b), one(b, a)), similar: closeness(x, y) }
}
export function advanceDependencies(w: World, out?: WorldEvent[]) {
  for (const d of [...w.dependencies]) {
    if (!w.dependencies.includes(d)) continue
    const goal = clamp(25 + pressure(w, d).reduce((n, p) => n + p.value, 0))
    d.independence += (goal - d.independence) * 0.05
    d.loyal += (clamp(80 - goal * 0.8) - d.loyal) * 0.05
    const subject = w.countries[d.subject].profile
    subject.stability = clamp((subject.stability ?? 55) - Math.max(0, d.independence - 60) * 0.01)
    if (d.demand && d.lord !== w.home) {
      if (draw(w) < 0.4) answer(w, d, draw(w) < concede(w, d) ? 'grant' : draw(w) < 0.5 ? 'negotiate' : 'refuse', out)
      continue
    }
    if (d.subject === w.home) continue
    // Refused or ignored movements can declare independence.
    if (d.independence > 82 && draw(w) < (d.independence - 82) / 260) { sever(w, d, 'declared', out); continue }
    if (!d.demand && d.independence > 50 && draw(w) < (d.independence - 50) / 420) {
      d.demand = d.independence > 72 ? 'independence' : 'autonomy'
      emit(w, { kind: 'dependency', how: 'demand', actor: d.subject, target: d.lord, ref: d.id, detail: d.demand }, out)
    }
  }
}
