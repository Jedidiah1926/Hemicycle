import { createWorld } from './world'
import type { Country, Id, Profile } from './types'

export const base: Partial<Profile> = {
  democracy: 70, stability: 60, approval: 52, legislature: 56, ideology: 0, gdp: 40, percapita: 55, population: 40,
  manuf: 15, agri: 6, resources: 50, openness: 50, military: 50, infra: 55, currency: 100, x: 0.5, y: 0.5,
}
export const state = (id: Id, profile: Partial<Profile> = {}, extra: Partial<Country> = {}) =>
  ({ id, ...extra, profile: { ...base, ...profile } as Profile })
/** Five invented states with different institutions and economies. */
export const five = (ids = ['a', 'b', 'c', 'd', 'e'], seed = 11) => {
  const [a, b, c, d, e] = ids
  return createWorld({
    seed, home: a, countries: [
      state(a, { x: 0.3 }, { neighbors: [b, c] }),
      state(b, { x: 0.35, gdp: 60, manuf: 24, resources: 25 }, { neighbors: [a] }),
      state(c, { x: 0.25, democracy: 20, ideology: 60, gdp: 30, resources: 90, manuf: 8 }, { neighbors: [a, d] }),
      state(d, { x: 0.2, democracy: 25, ideology: 55, gdp: 15, agri: 22 }, { neighbors: [c] }),
      state(e, { x: 0.8, gdp: 80, percapita: 75 }),
    ],
  })
}
export const none = { auto: () => false }
export const all = { auto: () => true }
