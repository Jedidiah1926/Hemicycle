import { expect, test } from 'vitest'
import { available, decide, replay, type World } from './session'

const world: World = {
  revision: 4, warfare: true, neighbors: { a: ['b'], b: ['a'], c: [] },
  units: { first: { country: 'north', province: 'a' } }
}
const role = { country: 'north', canMove: true }
const move = { type: 'move', expectedRevision: 4, unit: 'first', to: 'b' } as const

test('a saved snapshot and journal reproduce the host state exactly once', () => {
  const event = decide(world, role, move)
  if (typeof event === 'string') throw Error(event)
  const next = replay(world, event)
  expect(next.units.first.province).toBe('b')
  expect(world.units.first.province).toBe('a')
  expect(replay(JSON.parse(JSON.stringify(world)), event)).toEqual(next)
  expect(decide(next, role, move)).toBe('stale')
  expect(() => replay(next, event)).toThrow('resync-required')
  expect(() => replay(world, {...event, revision: 6})).toThrow('resync-required')
})
test('host checks scenario and role independently', () => {
  expect(decide({...world, warfare:false}, role, move)).toBe('disabled')
  expect(decide(world, {...role, canMove:false}, move)).toBe('forbidden')
  expect(decide(world, {...role, country:'south'}, move)).toBe('forbidden')
})
test.each(['a','c','missing','constructor'])('reject invalid destination %s', to => {
  expect(decide(world, role, {...move,to})).toBe('invalid-route')
})
test('advance converts at the designated release, exclusive content stays gated', () => {
  const free = new Set<string>()
  const advance = {kind:'advance', pack:'cold-war', freeFrom:12} as const
  expect(available(advance, free, 11)).toBe(false)
  expect(available(advance, new Set(['cold-war']), 11)).toBe(true)
  expect(available(advance, free, 12)).toBe(true)
  expect(available({...advance, kind:'exclusive'}, free, 12)).toBe(false)
  expect(available({kind:'free'}, free, 11)).toBe(true)
})
