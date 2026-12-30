import { expect, test } from 'vitest'
import { governance, type Inputs } from './governance'

const base: Inputs = { regime: 'civil', martial: false, approval: 50 }
const get = (id: string, x: Partial<Inputs> = {}) =>
  governance({ ...base, ...x }).groups.find((g) => g.id === id)!

test('13 core, 8 conditional and 5 external profiles, without invented alliances', () => {
  const { groups } = governance(base)
  expect(new Set(groups.map((g) => g.id)).size).toBe(26)
  expect(groups.filter((g) => g.active)).toHaveLength(13)
  expect(groups.filter((g) => g.category === 'conditional')).toHaveLength(8)
  expect(get('royal', { monarchy: true }).active).toBe(true)
  expect(get('ally').impact).toBe(0)
  expect(
    get('ally', { active: { ally: true }, traits: { ally: { priority: 100 } } })
      .impact,
  ).toBeGreaterThan(0)
})

test('economic demands diverge and civil liberties produce opposing reactions', () => {
  const x = { growth: 7, unemployment: 12 }
  expect(get('business', x).position).toBe('support')
  expect(get('labor', x).position).toBe('resist')
  expect(get('press', { freedom: 90 }).stance).toBeGreaterThan(
    get('press', { freedom: 90, censorship: true }).stance,
  )
  expect(get('intel', { freedom: 90 }).stance).toBeLessThan(
    get('intel', { freedom: 90, censorship: true }).stance,
  )
})

test('political links propagate once, without altering the legal mandate', () => {
  const strong = { traits: { police: { priority: 100, secondary: 100 } } }
  const weak = { traits: { police: { priority: 0, secondary: 0 } } }
  expect(get('army', strong).stance).toBeGreaterThan(get('army', weak).stance)
  expect(get('court', strong)).toEqual(get('court', weak))
  const a = governance({ ...base, ...strong }),
    b = governance({ ...base, ...weak })
  expect(a.control).toBeGreaterThan(b.control)
  expect(a.authority).toBe(b.authority)
})

test('invalid save values stay bounded and inactive actors have no effect', () => {
  const result = governance({
    ...base,
    growth: NaN,
    traits: { crime: { loyalty: 100 }, army: { influence: Infinity } },
  })
  expect(result.control).toBe(governance(base).control)
  expect(Math.abs(result.groupImpact)).toBeLessThanOrEqual(10)
})

test('no bloc inference without a defense treaty and no inversion of dependency', () => {
  const home = { id: 1, self: true, bloc: 'west' }
  const peer = { id: 2, name: 'B', bloc: 'west' }
  expect(get('ally', { countries: [home, peer] }).active).toBe(false)
  const treaty = { ...home, defenseBloc: 'west' }
  expect(get('ally', { countries: [treaty, peer] }).sources).toEqual(['B'])
  const countries = [treaty, { ...peer, relation: 'subject' as const }]
  expect(get('ally', { countries }).active).toBe(false)
  expect(get('suzerain', { countries }).active).toBe(false)
  expect(get('ally', { countries, active: { ally: true } }).active).toBe(true)
})

test('multiple partners count once and the last departure removes influence', () => {
  const home = { id: 'a', self: true, memberships: 'UN, UN; WTO' }
  const partner = {
    id: 'b',
    relation: 'hostile' as const,
    name: 'B',
    investor: true,
  }
  const other = { ...partner, id: 'c', name: 'C' }
  const countries = [home, partner, other]
  expect(get('org', { countries }).sources).toEqual(['UN', 'WTO'])
  expect(get('enemy', { countries }).sources).toEqual(['B', 'C'])
  expect(get('enemy', { countries }).impact).toBe(
    get('enemy', { countries: [home, partner] }).impact,
  )
  expect(get('capital', { countries: [home, other] }).active).toBe(true)
  expect(get('capital', { countries: [home] }).active).toBe(false)
  expect(get('enemy', { countries: [partner] }).active).toBe(false)
})

test('aligned and opposing groups support and constrain each other reciprocally', () => {
  const high = {priority:100, secondary:100, loyalty:100}
  const low = {priority:0, secondary:0, loyalty:0}
  const bloc = {traits:{army:high,police:high}}
  const split = {traits:{army:high,police:low}}
  expect(get('army',bloc).allies).toContain('police')
  expect(get('police',bloc).allies).toContain('army')
  expect(get('army',split).rivals).toContain('police')
  expect(get('police',split).rivals).toContain('army')
  expect(get('army',bloc).organization).toBeGreaterThan(get('army',split).organization)
})
