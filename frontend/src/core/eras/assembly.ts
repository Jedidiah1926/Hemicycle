// How a body fills its seats when there is no general election. The seats go to
// the parties of the save, which stand for houses, factions or orders here.
import { sum } from '../simulation-math'
import type { Id, Selection } from './types'

export type Row = { id: Id; support: number; seats: number; government: boolean }
/** Weight of public support, of present holders and of the ruler's choice. Design values. */
export const selectionWeights: Record<Selection, { support: number; present: number; patronage: number; noise: number }> = {
  hereditary: { support: 0.05, present: 0.92, patronage: 0.03, noise: 0.02 },
  acclamation: { support: 0.45, present: 0.4, patronage: 0.15, noise: 0.05 },
  appointment: { support: 0.1, present: 0.5, patronage: 0.4, noise: 0.03 },
  lot: { support: 1, present: 0, patronage: 0, noise: 0 },
  property: { support: 0.65, present: 0.3, patronage: 0.05, noise: 0.05 },
  estates: { support: 0.4, present: 0.5, patronage: 0.1, noise: 0.04 },
  universal: { support: 1, present: 0, patronage: 0, noise: 0.04 },
  shares: { support: 0.05, present: 0.75, patronage: 0.2, noise: 0.03 },
  algorithm: { support: 1, present: 0, patronage: 0, noise: 0.02 },
}
const shares = (v: number[]) => { const t = sum(v); return v.map((x) => (t > 0 ? x / t : 1 / Math.max(1, v.length))) }
export function compose(selection: Selection, rows: Row[], total: number, random: () => number): Record<Id, number> {
  if (!rows.length || total <= 0) return {}
  const w = selectionWeights[selection], support = shares(rows.map((r) => Math.max(0, r.support)))
  const present = sum(rows.map((r) => r.seats)) > 0 ? shares(rows.map((r) => r.seats)) : support
  const rulers = rows.filter((r) => r.government).length
  const weight = rows.map((r, i) => Math.max(0, w.support * support[i] + w.present * present[i] + w.patronage * (rulers ? (r.government ? 1 / rulers : 0) : present[i])) * Math.exp(w.noise * 2 * (random() - 0.5) * 3))
  const out = Object.fromEntries(rows.map((r) => [r.id, 0]))
  const p = shares(weight)
  if (selection === 'lot') {
    // Every seat is drawn on its own, so small groups can win or lose by luck.
    for (let n = 0; n < total; n++) { let x = random(), i = 0; while (i < p.length - 1 && (x -= p[i]) > 0) i++; out[rows[i].id]++ }
    return out
  }
  const quota = p.map((x) => x * total)
  quota.forEach((q, i) => { out[rows[i].id] = Math.floor(q) })
  const rest = quota.map((q, i) => ({ i, r: q - Math.floor(q) })).sort((a, b) => b.r - a.r || a.i - b.i)
  for (let n = total - sum(Object.values(out)), k = 0; n > 0; n--, k++) out[rows[rest[k].i].id]++
  return out
}
