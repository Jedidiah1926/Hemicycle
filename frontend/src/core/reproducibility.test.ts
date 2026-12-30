import { expect, it } from 'vitest'
import { createTimeline } from './timeline'
import { combine, primaryScores } from './unions'
import { districtWinners, finalizeSeats } from '../election'

const parliament = { parties: [], ideologies: [], coalitions: [] }
const bound = () => {
  const t = createTimeline()
  t.bind(
    () => ({ parliament }),
    () => {},
  )
  return t
}
const take = (t: ReturnType<typeof createTimeline>, n: number) =>
  Array.from({ length: n }, () => t.random())

it('continues the same sequence after a save and a load', () => {
  const a = bound()
  a.ensureSeed()
  take(a, 7)
  const save = JSON.parse(JSON.stringify(a.snapshot()))
  const after = take(a, 20)
  const b = bound()
  b.restore(save)
  expect(take(b, 20)).toEqual(after)
})
it('seeds only an unseeded game and reseeds after loading a save without a cursor', () => {
  const t = bound()
  expect(t.cursor).toBeNull()
  t.seed(5)
  t.ensureSeed()
  expect(t.cursor).toBe(5)
  t.restore({ parliament })
  expect(t.cursor).toBeNull()
  t.ensureSeed()
  expect(t.snapshot().simulationClock).toEqual({ version: 1, cursor: t.cursor })
})
it('does not move the game sequence while peeking, even when the calculation throws', () => {
  const t = bound()
  t.seed(9)
  const inside = t.peek(() => take(t, 50))
  expect(t.cursor).toBe(9)
  expect(() =>
    t.peek(() => {
      t.random()
      throw Error('boom')
    }),
  ).toThrow('boom')
  expect(take(t, 50)).toEqual(inside)
})
it('draws candidate primaries and elections only from the given generator', () => {
  const run = () => {
    const t = bound()
    t.seed(77)
    const members = [{ id: 'a' }, { id: 'b' }]
    const union = { method: 'primary', mix: 100 }
    const group = { union, members, method: { kind: 'primary' as const }, assignment: () => ({}) }
    const out = [
      primaryScores(members, () => 0.5, 'house', 50, () => 10, t.random),
      combine({ a: 40, b: 40, c: 20 }, 'district', { chamber: 'house' }, [group], () => 10, t.random).scores,
      districtWinners([{ id: 'a', w: 1 }, { id: 'b', w: 1 }], 1, () => 0, t.random),
      finalizeSeats([{ id: 'a', w: 1, origProb: 1 }, { id: 'b', w: 1, origProb: 1 }], [], { a: 3, b: 3 }, 3, t.random).seatMap,
    ]
    return { out, cursor: t.cursor }
  }
  const real = Math.random
  Math.random = () => {
    throw Error('game calculation used Math.random')
  }
  try {
    expect(run()).toEqual(run())
  } finally {
    Math.random = real
  }
})
