import { expect, it } from 'vitest'
import { createGame } from './game'
import { transfer } from './territory'
import { central } from './localGovernment'

it('restores seeded saves, flushes commands and forgets checkpoints across slots', () => {
  const game = createGame()
  const t = game.timeline
  const parliament = { parties: [], ideologies: [], coalitions: [] }
  let value = 1
  t.bind(
    () => ({ parliament, value }),
    (s) => {
      value = (s as { value: number }).value
    },
  )
  t.start(0)
  const first = game.random()
  game.send({ type: 'bill.add', bill: { id: 'a', title: 'Budget' } })
  value = 2
  t.stop()
  expect(t.list()[1].events).toHaveLength(1)
  t.replay(0)
  expect(value).toBe(1)
  expect(game.random()).toBe(first)
  t.replay(1)
  expect(value).toBe(2)
  expect(() =>
    t.restore({ parliament, simulationClock: { version: 1, cursor: -1 } }),
  ).toThrow()
  expect(t.list()).toHaveLength(2)
  t.restore({ data: parliament })
  expect(t.list()).toEqual([])
  expect(t.snapshot().simulationClock).toBeUndefined()
})
it('limits history and coalesces events', async () => {
  const t = createGame().timeline
  t.bind(
    () => ({ parliament: { parties: [], ideologies: [], coalitions: [] } }),
    () => {},
  )
  t.start(1)
  for (let i = 0; i < 70; i++) t.capture()
  t.touch('a')
  t.touch('b')
  await Promise.resolve()
  expect(t.list()).toHaveLength(64)
  expect(t.list().at(-1)?.events).toEqual(['a', 'b'])
  expect(() => t.replay(0)).toThrow()
})
it('rejects the entire transfer when one province is unknown', () => {
  const map = { a: 'x' }
  expect(
    transfer(map, new Set(['a']), [
      { key: 'a', to: 'y' },
      { key: 'b', to: 'y' },
    ]),
  ).toEqual([])
  expect(map.a).toBe('x')
})
it('dissolves the local council and caps popularity', () => {
  const unit = { status: 'normal', comp: { a: 5 }, head: { fav: 98 } }
  expect(central(unit, 'dissolve', true)).toBe(-3)
  expect(unit).toEqual({ status: 'dissolved', comp: {}, head: { fav: 100 } })
  expect(central(unit, 'restore', true)).toBe(0)
  expect(unit.status).toBe('normal')
})
