// Everything the tests touch, plus a helper that empties a network.
import type { Network } from './model'
export * from './index'
export type { Input, Network } from './model'
/** Everyone is a stranger to everyone. */
export function tieless(s: Network) {
  for (const e of Object.values(s.edges)) { e[0] = 50; e[2] = 50 }
  s.pacts = []
}
