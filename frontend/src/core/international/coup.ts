import type { Id, World } from './types'
import { shift } from './diplomacy'
import { trait } from './state'

/**
 * Democracies cool toward a country whose democracy has just been overthrown.
 * The fall in the democracy index sets the size. Points are design values.
 * Returns the mean change of trust among those who react.
 */
export function coupReaction(w: World, id: Id, fall: number) {
  const depth = Math.min(1, Math.max(0, fall) / 50)
  let total = 0, n = 0
  for (const [other, c] of Object.entries(w.countries)) {
    const weight = Math.max(0, (trait(c, 'democracy') - 50) / 50) * depth
    if (other === id || !weight) continue
    shift(w, other, id, { trust: -20 * weight, affinity: -20 * weight, tension: 8 * weight })
    total -= 20 * weight
    n++
  }
  return n ? total / n : 0
}
