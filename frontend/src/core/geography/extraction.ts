import type { ProvinceRecord } from './types'

export const minerals = ['coal', 'oil', 'gas', 'iron', 'metals', 'rare']
export type Deposit = {
  key: string
  good: string
  actual: number
  known: number
  report: number
  stage: 'idle' | 'survey' | 'build' | 'mine'
  progress: number
  license: string
  raw: number
  refined: number
  processed: number
}
export type Context = {
  capacity: number
  graft: number
  history: number
  policy: string
  year: number
  tech: (id: string) => number
}
const limit = (n: number) => Math.min(1, Math.max(0, n))
export function terrainImpact(r: ProvinceRecord, c: Context) {
  const t = r.terrain,
    river = !!r.rivers?.length,
    coast = !!r.coast
  const rugged = t === 'mountain' || (r.elevation ?? 0) > 2000,
    dry = t === 'desert'
  const barrier = rugged ? 0.75 : dry || t === 'ice' ? 0.6 : t === 'forest' || t === 'wetland' || t === 'hills' ? 0.35 : 0
  const works = limit(
    ((r.infra ?? 40) / 100) * 0.4 + c.capacity * 0.25 + c.tech('railways') * 0.2 + (c.policy === 'transport' ? 0.25 : 0),
  )
  const logistics = 1 + barrier * (1 - works) - 0.09 * Number(river) - 0.08 * Number(coast)
  const risk = limit(
    (0.01 + (river ? 0.11 : 0) + (coast ? 0.05 : 0) + (dry || t === 'wetland' ? 0.08 : 0)) *
      (1 - 0.5 * works) *
      (c.policy === 'resilience' ? 0.45 : 1),
  )
  const admin = limit((r.access ?? 65) / 200 + c.capacity * 0.45 + works * 0.22 - 0.2 * (logistics - 1))
  const tension = limit(
    (1 - admin) * 0.45 + 0.12 * Math.min(3, c.history) + 0.2 * c.graft - (c.policy === 'share' ? 0.15 : 0),
  )
  const production = (1 + (t === 'farmland' || t === 'plains' ? 0.07 : 0) + (river ? 0.06 : 0) - (dry ? 0.2 : 0)) / logistics
  return { logistics, risk, admin, tension, production }
}
export function priceIndex(g: string, c: Context) {
  const steam = c.tech('steam-engine'),
    electric = c.tech('electricity')
  if (g === 'coal') return (0.35 + 0.65 * Math.max(steam, Number(c.year >= 1800))) * (1 - 0.45 * electric)
  if (g === 'rare') return 0.1 + 0.9 * electric
  if (g === 'oil' || g === 'gas') return (c.year < 1860 ? 0.12 : 1) * (1 - 0.3 * c.tech('nuclear-fission'))
  return 0.65 + 0.35 * Math.max(steam, electric)
}
export function deposit(key: string, good: string, actual: number, known = 0, report = known): Deposit {
  if (
    !minerals.includes(good) ||
    ![actual, known, report].every((n) => Number.isFinite(n) && n >= 0 && n <= 1e12) ||
    known > actual
  )
    throw Error('quantity')
  return { key, good, actual, known, report, stage: 'idle', progress: 0, license: '', raw: 0, refined: 0, processed: 0 }
}
export function importDeposits(text: string, has: (key: string) => boolean) {
  const [header, ...lines] = text.trim().split(/\r?\n/)
  if (header !== 'province,good,actual,known,reported' || !lines.length || lines.length > 50000) throw Error('csv')
  const seen = new Set<string>()
  return lines.map((line, i) => {
    const fields = line.split(',').map((s) => s.trim()),
      [k, g, a, b, r] = fields
    const id = k + '\0' + g
    if (fields.length !== 5 || fields.some((s) => !s) || !has(k) || seen.has(id)) throw Error(String(i + 2))
    seen.add(id)
    return deposit(k, g, Number(a), Number(b), Number(r))
  })
}
export function extract(d: Deposit, c: Context, land: ReturnType<typeof terrainImpact>, disaster: boolean) {
  d.raw = d.refined = d.processed = 0
  if (!d.actual || disaster || d.stage === 'idle') return
  if (d.stage === 'survey') {
    d.known = Math.min(d.actual, d.known + d.actual * (0.08 + 0.18 * land.admin))
    d.report = d.known * (1 + 0.35 * c.graft)
    if (d.known === d.actual) d.stage = 'idle'
    return
  }
  if (d.stage === 'build') {
    d.progress = limit(d.progress + 0.12 + 0.12 * land.admin)
    if (d.progress === 1) d.stage = 'mine'
    return
  }
  if (d.stage !== 'mine') return
  d.raw = Math.min(d.known, d.actual, (0.6 + c.capacity) * land.production * priceIndex(d.good, c))
  d.actual -= d.raw
  d.known -= d.raw
  d.report = d.known * (1 + 0.35 * c.graft)
  d.refined = d.raw * (0.55 + 0.25 * c.tech('electricity'))
  d.processed = d.refined * (0.4 + 0.4 * c.capacity)
  if (!d.known) d.stage = 'idle'
}
