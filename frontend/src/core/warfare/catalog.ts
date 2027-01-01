import { clamp } from '../simulation-math'
import type { Catalog, Id, Modifiers, Provider, Terrain, UnitType } from './types'

// Scenario values. They describe roles of formations, not real equipment.
const unit = (id: string, branch: UnitType['branch'], v: Partial<UnitType>): UnitType =>
  ({ id, branch, men: 1, gear: 1, attack: 1, defense: 1, speed: 1, supply: 1, fuel: {}, ...v })
export const defaultCatalog: Catalog = {
  version: 1,
  units: [
    unit('infantry', 'land', { attack: 0.8, defense: 1.15, gear: 0.6, supply: 0.8, terrain: { mountain: 1.15, forest: 1.15, urban: 1.2 } }),
    unit('mechanized', 'land', { attack: 1.2, defense: 1.1, gear: 1.6, speed: 1.6, supply: 1.3, fuel: { oil: 1 }, terrain: { mountain: 0.8, marsh: 0.75 } }),
    unit('armor', 'land', { men: 0.6, attack: 2.2, defense: 1.3, gear: 4, speed: 1.7, supply: 1.8, fuel: { oil: 2 }, terrain: { mountain: 0.55, forest: 0.7, marsh: 0.5, urban: 0.65 } }),
    unit('artillery', 'land', { men: 0.5, attack: 2, defense: 1.5, gear: 2.5, speed: 0.8, supply: 1.7, fuel: { oil: 0.4 } }),
    unit('fleet', 'sea', { men: 0.5, attack: 1, defense: 1, gear: 8, speed: 2.5, supply: 1.2, fuel: { oil: 2 } }),
    unit('submarine', 'sea', { men: 0.2, attack: 1.3, defense: 0.6, gear: 9, speed: 2, supply: 0.7, fuel: { oil: 0.7 } }),
    unit('fighter', 'air', { men: 0.3, attack: 0.7, defense: 1.4, gear: 10, speed: 8, supply: 1.3, range: 4, fuel: { oil: 2 } }),
    unit('bomber', 'air', { men: 0.3, attack: 1.5, defense: 0.5, gear: 12, speed: 7, supply: 1.6, range: 6, fuel: { oil: 2.6 } }),
  ],
  terrains: [
    { id: 'plains', move: 1, defense: 1, width: 1, supply: 1 },
    { id: 'hills', move: 1.35, defense: 1.2, width: 0.8, supply: 0.85 },
    { id: 'mountain', move: 2.1, defense: 1.5, width: 0.5, supply: 0.6 },
    { id: 'forest', move: 1.5, defense: 1.25, width: 0.75, supply: 0.8 },
    { id: 'marsh', move: 1.9, defense: 1.2, width: 0.65, supply: 0.6 },
    { id: 'desert', move: 1.4, defense: 1, width: 1, supply: 0.55 },
    { id: 'urban', move: 1.1, defense: 1.4, width: 0.6, supply: 1.2 },
  ],
}
const n = (v: unknown, d: number, a: number, b: number) =>
  typeof v === 'number' && Number.isFinite(v) ? clamp(v, a, b) : d
const text = (v: unknown, max = 60) => (typeof v === 'string' ? v.slice(0, max) : '')
const row = (v: unknown, max: number) => Object.fromEntries(Object.entries(v && typeof v === 'object' ? v : {})
  .filter(([, x]) => typeof x === 'number' && Number.isFinite(x) && x >= 0).map(([k, x]) => [k, Math.min(max, x as number)]))

/** Read an untrusted catalog. Bad numbers fall back and unusable rows drop out. */
export function cleanCatalog(value: unknown): Catalog {
  const v = (value && typeof value === 'object' ? value : {}) as Partial<Catalog>
  const seen = new Set<string>()
  const units: UnitType[] = []
  for (const u of Array.isArray(v.units) ? v.units : []) {
    const id = text(u?.id)
    if (!id || seen.has(id) || !['land', 'sea', 'air'].includes(u.branch)) continue
    seen.add(id)
    units.push({
      id, name: text(u.name), branch: u.branch, men: n(u.men, 1, 0.01, 20), gear: n(u.gear, 1, 0, 100), attack: n(u.attack, 1, 0, 50),
      defense: n(u.defense, 1, 0, 50), speed: n(u.speed, 1, 0.1, 50), supply: n(u.supply, 1, 0, 20), fuel: row(u.fuel, 50),
      arms: text(u.arms) || 'arms', range: n(u.range, 4, 0.5, 100), terrain: row(u.terrain, 5),
      requires: Array.isArray(u.requires) ? u.requires.map(String) : [],
    })
  }
  // A world without land formations cannot hold a province.
  const list = units.some((u) => u.branch === 'land') ? units : defaultCatalog.units.map((u) => ({ arms: 'arms', ...u }))
  const places = new Map(defaultCatalog.terrains!.map((t) => [t.id, t]))
  for (const t of Array.isArray(v.terrains) ? v.terrains : []) if (text(t?.id))
    places.set(t.id, { id: text(t.id), name: text(t.name), move: n(t.move, 1, 0.2, 10), defense: n(t.defense, 1, 0.2, 5), width: n(t.width, 1, 0.1, 5), supply: n(t.supply, 1, 0.1, 5) })
  return { version: 1, units: list, terrains: [...places.values()] }
}
export interface Content {
  id: string
  unit(id: string): UnitType
  terrain(id: string): Terrain
  units: UnitType[]
  terrains: Terrain[]
  allowed(country: Id): UnitType[]
  mods(country: Id): Required<Modifiers>
}
export function content(provider: Provider | null = null): Content {
  const c = cleanCatalog(provider ? provider.catalog() : defaultCatalog)
  const units = new Map(c.units.map((u) => [u.id, u])), terrains = new Map(c.terrains!.map((t) => [t.id, t]))
  // Formations raised in another era keep working after the catalog changes.
  for (const u of defaultCatalog.units) if (!units.has(u.id)) units.set(u.id, { arms: 'arms', ...u })
  return {
    id: provider?.id ?? '', units: c.units, terrains: c.terrains!,
    unit: (id) => units.get(id) ?? c.units.find((u) => u.branch === 'land')!,
    terrain: (id) => terrains.get(id) ?? terrains.get('plains')!,
    allowed: (country) => {
      const list = provider?.access?.(country)
      const own = list ? c.units.filter((u) => list.includes(u.id)) : c.units
      return own.some((u) => u.branch === 'land') ? own : [...own, c.units.find((u) => u.branch === 'land')!]
    },
    mods: (country) => {
      const m = provider?.modifiers?.(country) ?? {}
      const read = (v: unknown) => n(v, 1, 0.1, 10)
      return { attack: read(m.attack), defense: read(m.defense), speed: read(m.speed), supply: read(m.supply), organization: read(m.organization) }
    },
  }
}
