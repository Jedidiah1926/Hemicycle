// Units for the war system. This only hands over data: which units exist, which a
// country may raise now, and how its condition alters them. It fights no battles.
import { clamp } from '../simulation-math'
import { holds, read, z } from './model'
import type { Content, Id, State } from './types'

export type UnitType = { id: Id; name?: Record<string, string>; branch: 'land' | 'sea' | 'air'; men: number; gear: number; attack: number; defense: number; speed: number; supply: number; fuel: Record<Id, number>; arms?: Id; range?: number; terrain?: Record<Id, number> }
export type Modifiers = { attack: number; defense: number; speed: number; supply: number; organization: number }
export const armyEffects: Record<Id, Partial<Modifiers>> = {
  'tribal-levy': { organization: 0.75, supply: 0.8 }, 'citizen-militia': { defense: 1.1, organization: 0.9 }, 'knight-service': { attack: 1.05, organization: 0.8 }, mercenaries: { attack: 1.05, organization: 0.9 },
  'standing-army': { organization: 1.1 }, conscription: { defense: 1.05, organization: 1 }, 'professional-force': { attack: 1.05, organization: 1.15 }, 'private-security': { attack: 1.05, defense: 0.9 },
}
export function military(content: Content, state: () => State | null, nameOf: (id: Id) => Record<string, string> | undefined) {
  const units = (): UnitType[] => [...content.units.values()].map((u) => ({
    id: u.id, ...(nameOf(u.id) ? { name: nameOf(u.id) } : {}), branch: u.branch, men: u.men ?? 1, gear: u.gear ?? 1, attack: u.attack ?? 1, defense: u.defense ?? 1, speed: u.speed ?? 1, supply: u.supply ?? 1,
    fuel: u.fuel ?? {}, ...(u.arms ? { arms: u.arms } : {}), ...(u.range ? { range: u.range } : {}), ...(u.terrain ? { terrain: u.terrain } : {}),
  }))
  return {
    id: 'era',
    catalog: () => ({ version: 1 as const, units: units() }),
    /** Units this country may raise, or null when nothing is known about it. */
    access(country: Id): Id[] | null {
      const s = state(), c = s?.countries[country]
      if (!s || !c) return null
      const r = read(c)
      return [...content.units.values()].filter((u) => (s.alternate || !u.fictional) && holds(r, u.requires)).map((u) => u.id)
    },
    /** Multipliers, 1 when neutral. Organisation follows the state's reach and standing, not the form of government. */
    modifiers(country: Id): Modifiers {
      const c = state()?.countries[country], out: Modifiers = { attack: 1, defense: 1, speed: 1, supply: 1, organization: 1 }
      if (!c) return out
      const m = c.metrics
      out.speed = 1 + 0.25 * z(m.transport)
      out.supply = 1 + 0.2 * z(m.transport) + 0.15 * z(m.admin)
      out.organization = 1 + 0.2 * z(m.admin) + 0.15 * z(m.comms) + 0.15 * z(m.legitimacy)
      for (const i of c.institutions) for (const [k, v] of Object.entries(armyEffects[i] ?? {})) out[k as keyof Modifiers] *= v
      for (const k of Object.keys(out) as (keyof Modifiers)[]) out[k] = clamp(out[k], 0.5, 1.6)
      return out
    },
  }
}
