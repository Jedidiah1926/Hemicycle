import { clamp, r1, sum } from './simulation-math'
type Values = Record<string, number>
interface Unit {
  budget: { tax: number; debt: number; spend: Values }
  head: { fav: number }
}
export function councilSize(pop: number) {
  const n = clamp(Math.round(Math.cbrt(pop) / 2.2), 15, 201)
  return n % 2 ? n : n + 1
}
export function elect(
  base: Values,
  head: { pid: string; fav: number },
  seats: number,
  noise: number,
  threshold: number,
  direct: boolean,
  allot: (votes: Values, seats: number) => Values,
  random: () => number,
) {
  const votes: Values = {}
  Object.entries(base).forEach(([pid, v]) => {
    const home = String(head.pid) === pid ? (head.fav - 50) * 0.12 : 0
    votes[pid] =
      v > 0
        ? Math.max(
            0,
            v + home + (random() - 0.5) * 2 * noise * Math.min(1, v / 10),
          )
        : 0
  })
  const all = sum(Object.values(votes)) || 1
  Object.keys(votes).forEach((k) => {
    votes[k] = (votes[k] / all) * 100
  })
  const pass = Object.fromEntries(
      Object.entries(votes).filter(([, v]) => v >= threshold),
    ),
    use = Object.keys(pass).length ? pass : votes
  const comp = allot(use, seats)
  const best = Object.entries(direct ? votes : comp).sort(
    (x, y) => y[1] - x[1],
  )[0]
  return { votes, comp, winner: best?.[0] }
}
export function tally(sides: { v: string; n: number }[]) {
  const count = (vote: string) =>
    sum(sides.filter((x) => x.v === vote).map((x) => x.n))
  const y = count('yes'),
    n = count('no')
  return { y, n, ok: y > n }
}
export function effect(u: Unit, o: { kind: string }, s: number) {
  let growth = 0
  const sp = u.budget.spend
  if (o.kind === 'welfare') {
    sp.welfare = r1(clamp(sp.welfare + 0.3 * s, 0, 20))
    u.head.fav = clamp(u.head.fav + 2 * s)
  }
  if (o.kind === 'business') {
    u.budget.tax = r1(clamp(u.budget.tax - 0.2 * s, 0, 30))
    growth = 0.02 * s
  }
  if (o.kind === 'environment') {
    sp.admin = r1(clamp(sp.admin + 0.1 * s, 0, 20))
    u.head.fav = clamp(u.head.fav + s)
  }
  if (o.kind === 'order') {
    sp.safety = r1(clamp(sp.safety + 0.2 * s, 0, 20))
  }
  if (o.kind === 'tax') {
    u.budget.tax = r1(clamp(u.budget.tax + 0.5 * s, 0, 30))
    u.head.fav = clamp(u.head.fav - 2 * s)
  }
  return growth
}
export function month(
  u: Unit,
  balance: number,
  months: number,
  m: number,
  random: () => number,
) {
  const b = u.budget
  b.debt = Math.max(
    0,
    Math.round(
      (b.debt - (balance / months) * m + ((b.debt * 0.02) / months) * m) * 100,
    ) / 100,
  )
  const want =
    50 +
    (b.spend.welfare - 1.8) * 5 +
    (b.spend.edu - 2.2) * 3 -
    (b.tax - 4) * 4 -
    Math.max(0, b.debt - 40) * 0.3
  u.head.fav = r1(
    clamp(
      u.head.fav +
        (want - u.head.fav) * Math.min(1, 0.06 * m) +
        (random() - 0.5) * 2,
    ),
  )
}

export function central(
  unit: { status: string; comp: Values; head: { fav: number } },
  action: 'suspend' | 'dissolve' | 'restore',
  federal: boolean,
) {
  unit.status = {
    suspend: 'suspended',
    dissolve: 'dissolved',
    restore: 'normal',
  }[action]
  if (action === 'restore') return 0
  if (action === 'dissolve') unit.comp = {}
  unit.head.fav = clamp(unit.head.fav + 6)
  return federal ? -3 : -1.5
}
