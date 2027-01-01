// What technology does to distance, height, climate and resources, for the map
// engine (project F). Values are plain numbers, so a map engine that does not
// exist yet only has to multiply them. Nothing here reads a map.
import { clamp } from '../simulation-math'
import { logistic, read, z, type Reading } from '../eras/model'
import type { Content, Id, State, TerrainKey } from '../eras/types'
import { inRegion, type Region } from './outlook'
import { total } from './use'

export interface TerrainTechnology {
  version: 1
  country: Id
  /** null for the whole country. */
  region: string | null
  /** Cost of moving over land by road against an unpaved track. 1 or less. */
  roadCost: number
  /** Cost of carrying goods far by rail against the same track. 1 where there are no railways. */
  railCost: number
  /** Share of the extra cost of mountains that tunnels and bridges remove, 0 to 1. */
  tunnelAccess: number
  /** How many times farther fresh food can be carried. 1 or more. */
  coldRange: number
  /** How far flying and seafaring make up for being an island or remote, 0 to 1. */
  airAccess: number
  /** Cost of passing on news over a distance. 1 or less. */
  informationCost: number
  /** Share of a water shortage that can be made good, 0 to 1. */
  waterRelief: number
  /** Share of energy that depends on fuel, which has to be bought where there is none, 0 to 1. */
  energyDependence: number
}
export interface TerrainProvider {
  id: 'era'
  version: 1
  /** null for a country nothing is known about, or while the era system is off. Use ordinary values then. */
  country(id: Id): TerrainTechnology | null
  /** A region of the player's country. Technologies reach regions at different times. */
  region(id: string): TerrainTechnology | null
}
const gain = (v: number, k: number) => 1 - Math.exp(-k * Math.max(0, v))
export function terrainTechnology(content: Content, r: Reading, country: Id, region: string | null = null): TerrainTechnology {
  const t = (k: TerrainKey) => total(content, r, 'terrain', k)
  return {
    version: 1, country, region,
    roadCost: 1 - 0.8 * gain(t('road'), 0.5), railCost: 1 - 0.85 * gain(t('rail'), 0.8), tunnelAccess: gain(t('tunnel'), 0.8), coldRange: 1 + 9 * gain(t('cold'), 0.9), airAccess: gain(t('air'), 0.6),
    informationCost: 1 - 0.99 * gain(t('information'), 0.7), waterRelief: gain(t('water'), 0.6), energyDependence: logistic(0.2 + 1.2 * z(r.c.metrics.industry) - 1.5 * t('energy')),
  }
}
export function terrainProvider(content: () => Content, state: () => State | null, regions: () => Region[]): TerrainProvider {
  return {
    id: 'era', version: 1,
    country(id) { const s = state(), c = s?.countries[id]; return c ? terrainTechnology(content(), read(c), id) : null },
    region(id) {
      const s = state(), list = regions()
      if (!s || !list.some((x) => x.id === id)) return null
      return terrainTechnology(content(), inRegion(content(), read(s.countries[s.home]), list, id), s.home, id)
    },
  }
}

// ----- ready-made sums for the map engine -----
export type Ground = { /** Cost of crossing it on foot over level ground. */ base: number; /** Extra cost of height, in the same units. */ climb?: number; road?: boolean; rail?: boolean; tunnel?: boolean }
/** Cost of crossing a piece of ground. Roads, railways and tunnels help only where they have been built. */
export function crossing(t: TerrainTechnology, g: Ground) {
  const climb = Math.max(0, g.climb ?? 0) * (g.tunnel ? 1 - t.tunnelAccess : 1)
  return (Math.max(0, g.base) + climb) * Math.min(g.road ? t.roadCost : 1, g.rail ? t.railCost : 1)
}
export const foodRange = (t: TerrainTechnology, days: number) => Math.max(0, days) * t.coldRange
/** Remoteness that remains, 0 to 1, for islands and places without roads. */
export const remoteness = (t: TerrainTechnology, v: number) => clamp(v, 0, 1) * (1 - t.airAccess)
export const waterShortage = (t: TerrainTechnology, v: number) => clamp(v, 0, 1) * (1 - t.waterRelief)
export const newsDelay = (t: TerrainTechnology, v: number) => Math.max(0, v) * t.informationCost
/** Dependence on fuel from abroad, given the share of its fuel a country has itself. */
export const fuelImports = (t: TerrainTechnology, own: number) => t.energyDependence * (1 - clamp(own, 0, 1))
