// A country played without a screen, for tests: the loop of links.jsx and
// network.jsx reduced to the calls that matter here.
import { governance, type Inputs } from '../governance'
import { resolveModel } from '../power-model'
import { advance, note } from './engine'
import { networkEffect } from './effects'
import { fresh, type Climate, type Input, type Network, type NetworkEvent } from './model'

export function seeded(seed: number) {
  let s = seed
  return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296
}
export type Country = Partial<Inputs> & { climate?: Partial<Climate>; leader?: string }
const defaults: Inputs = {
  regime: 'civil', government: 'parliamentary', martial: false, approval: 52, military: 60, cohesion: 65, local: 55, tension: 15,
  freedom: 75, independence: 75, growth: 2, inflation: 2, unemployment: 5, legislature: 55,
}
export const countries: Record<string, Country> = {
  democracy: {},
  personal: { regime: 'personal', freedom: 20, independence: 18, tension: 35, censorship: true, climate: { personal: 0.9, autonomy: false, market: 0.5 } },
  junta: { regime: 'junta', freedom: 22, independence: 25, martial: true, tension: 40, climate: { personal: 0.4, autonomy: false } },
  theocracy: { regime: 'theocracy', freedom: 25, independence: 35, climate: { autonomy: false } },
  absolute: { regime: 'absolute', monarchy: true, freedom: 30, independence: 30, climate: { personal: 0.7, autonomy: false } },
  party: { regime: 'party', freedom: 15, independence: 15, censorship: true, climate: { personal: 0.5, autonomy: false, market: 0.3 } },
  council: { regime: 'council', freedom: 65, independence: 55, climate: { market: 0.15 } },
}
export const inputsOf = (c: Country): Inputs => ({ ...defaults, ...c })
export function view(c: Country, s?: Network) {
  const x = inputsOf(c), bare = governance(x)
  return governance({ ...x, network: s && networkEffect(s, bare.groups) })
}
export function inputOf(c: Country, s?: Network): Input {
  const x = inputsOf(c), g = view(c, s)
  return {
    leader: c.leader ?? 'A',
    actors: [
      { id: 'leader', influence: g.authority, organization: g.administration, satisfaction: 50, hard: 40 },
      ...g.groups.filter((a) => a.active).map((a) => ({ id: a.id, influence: a.influence, organization: a.organization, satisfaction: a.satisfaction, hard: a.politics.hard })),
    ],
    climate: {
      freedom: x.freedom, censorship: x.censorship, independence: x.independence, martial: x.martial, tension: x.tension,
      coercion: g.coercion, information: g.information, audit: 80, pillars: g.pillars, signals: g.signals, ...c.climate,
    },
  }
}
export function play(c: Country, years: number, seed = 1, s = fresh(), step = 30) {
  const random = seeded(seed), events: (NetworkEvent & { month: number })[] = []
  for (let d = 0; d < years * 360; d += step)
    events.push(...advance(s, inputOf(c, s), step, random).events.map((e) => ({ ...e, month: Math.floor(d / 30) })))
  return { s, events, g: view(c, s), model: resolveModel(inputsOf(c)) }
}
export { note }
