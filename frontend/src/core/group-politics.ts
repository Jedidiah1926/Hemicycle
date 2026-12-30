import { clamp } from './simulation-math'

export type Outcome =
  'deal' | 'partial' | 'walkout' | 'strike' | 'purge' | 'revolt'
export type Politics = {
  hard: number
  waiting: number
  counter: boolean
  remaining: number
  result?: Outcome
}
type Actor = {
  id: string
  active: boolean
  satisfaction: number
  loyalty: number
  organization: number
  autonomy: number
}
const duration = {
  deal: 90,
  partial: 45,
  walkout: 60,
  strike: 30,
  purge: 90,
  revolt: 90,
}
const days = (v: number, max: number) =>
  Number.isFinite(v) ? Math.trunc(clamp(v, 0, max)) : 0
export function readPolitics(s?: Politics): Politics {
  const result =
    s?.result && Object.hasOwn(duration, s.result) ? s.result : undefined
  const remaining = result ? days(s!.remaining, duration[result]) : 0
  const waiting = remaining ? 0 : days(s?.waiting ?? 0, 14)
  return {
    hard: Number.isFinite(s?.hard) ? clamp(s!.hard, 5, 95) : 40,
    waiting,
    counter: !!waiting && s?.counter === true,
    remaining,
    result: remaining ? result : undefined,
  }
}

// A settlement buys cooperation at the cost of a stronger independent bloc.
export function politicalEffects(s: Politics) {
  const win = s.result === 'deal' ? 1 : s.result === 'partial' ? 0.5 : 0
  const exit = s.result === 'walkout',
    revolt = s.result === 'revolt',
    purge = s.result === 'purge'
  return {
    relief: 30 * win,
    loyalty:
      (40 - s.hard) * 0.4 +
      12 * win -
      (exit || revolt ? 45 : s.result === 'strike' ? 15 : 0),
    autonomy: 15 * win,
    organization: purge ? -35 : 0,
    control: win
      ? win === 1
        ? -0.8
        : -0.2
      : exit
        ? -2
        : revolt
          ? -5
          : purge
            ? -2
            : s.result === 'strike'
              ? -1
              : 0,
  }
}
export function consequence(id: string): Outcome {
  if (['labor', 'bureau', 'academia'].includes(id)) return 'strike'
  if (['army', 'militia', 'underground'].includes(id)) return 'revolt'
  if (['intel', 'ruling', 'insiders', 'royal'].includes(id)) return 'purge'
  return 'walkout'
}
function finish(a: Actor, s: Politics, accepted?: 'deal' | 'partial') {
  const result = accepted ?? (s.hard >= 50 ? consequence(a.id) : 'walkout')
  const shift = result === 'purge' ? -40 : accepted ? -15 : 15
  return {
    ...s,
    hard: clamp(s.hard + shift, 5, 95),
    waiting: 0,
    counter: false,
    result,
    remaining: duration[result],
  }
}
export function negotiate(a: Actor, saved: Politics, choice: string) {
  const s = readPolitics(saved)
  if (!a.active || !s.waiting) return
  if (choice === 'accept') return finish(a, s, 'deal')
  if (choice === 'reject') return finish(a, s)
  if (choice !== 'offer' || s.counter) return
  if (s.hard < 50) return finish(a, s, 'partial')
  return { ...s, counter: true, waiting: Math.min(s.waiting, 7) }
}
export function advanceGroup(
  a: Actor,
  saved: Politics | undefined,
  elapsed: number,
) {
  const s = readPolitics(saved)
  const n = days(elapsed, 366)
  if (!a.active || !n) return s
  // Competing blocs gain ground through grievances and the ability to mobilize.
  const target = clamp(
    40 +
      (50 - a.satisfaction) * 0.8 +
      (50 - a.loyalty) * 0.4 +
      (a.organization + a.autonomy - 100) * 0.15,
    5,
    95,
  )
  s.hard += (target - s.hard) * (1 - Math.exp(-n / 21))
  if (s.remaining) {
    s.remaining = Math.max(0, s.remaining - n)
    if (!s.remaining) s.result = undefined
    else return s
  }
  if (s.waiting) {
    if (a.satisfaction >= 60) return { ...s, waiting: 0, counter: false }
    if (n >= s.waiting) return finish(a, s)
    s.waiting -= n
  } else if (a.satisfaction < 40 && s.hard >= 45) {
    // A newly issued demand always gets a playable response window, even on a time skip.
    s.waiting = 14
  }
  return s
}

// Delegation uses the same terms, costs and cooldowns as a player response.
export function delegatedGroup(a: Actor, saved: Politics, elapsed: number) {
  const respond = (s: Politics) => {
    if (!s.waiting) return s
    const choice = s.counter || s.hard >= 50 ? 'accept' : 'offer'
    return negotiate(a, s, choice) ?? s
  }
  if (!a.active || elapsed <= 0) return readPolitics(saved)
  if (saved.waiting) return respond(saved)
  return respond(advanceGroup(a, saved, elapsed))
}
