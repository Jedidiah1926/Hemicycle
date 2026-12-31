import { expect, test } from 'vitest'
import { five } from './fixtures'
import { coupReaction, relation } from './index'

test('only democracies react, and only when democracy fell', () => {
  const w = five(), before = (id: string) => relation(w, id, 'a').trust
  const b = before('b'), c = before('c')
  expect(coupReaction(w, 'a', 0)).toBe(0)
  expect(coupReaction(w, 'a', 50)).toBeCloseTo(-8)
  expect(before('b')).toBeLessThan(b)
  expect(before('c')).toBe(c)
})
