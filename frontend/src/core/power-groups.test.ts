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
