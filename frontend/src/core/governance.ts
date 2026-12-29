import { powerGroups, type GroupContext } from './power-groups'
import { clamp } from './simulation-math'

export type Inputs = GroupContext & {
  regime: 'junta' | 'party' | 'absolute' | 'civil'
  martial: boolean
  approval: number
  military?: number
  cohesion?: number
  local?: number
  tension?: number
  freedom?: number
  censorship?: boolean
  independence?: number
  uncertain?: boolean
}
const score = (v = 50) => (Number.isFinite(v) ? clamp(v) : 50)

// Internal 1.8 balance hypotheses. These are indices, not estimated probabilities.
export function governance(x: Inputs) {
  const military = score(x.military),
    party = score(x.cohesion)
  const local = score(x.local),
    tension = score(x.tension)
  const freedom = score(x.freedom),
    courts = score(x.independence)
  const approval = score(x.approval)
  const authority = x.martial
    ? 95
    : { civil: 55, party: 85, junta: 90, absolute: 95 }[x.regime]
  const loyalty = {
    junta: 0.65 * military + 0.2 * party + 0.15 * local,
    party: 0.2 * military + 0.65 * party + 0.15 * local,
    absolute: 0.4 * military + 0.25 * party + 0.35 * local,
    civil: 0.15 * military + 0.45 * party + 0.4 * local,
  }[x.regime]
  const legitimacy = 0.7 * approval + 0.3 * (100 - tension)
  const information = clamp(
    0.7 * freedom + 0.3 * courts - (x.censorship ? 20 : 0),
  )
  const administration =
    0.45 * local + 0.35 * information + 0.2 * (100 - tension)
  const coercion = 0.7 * military + 0.3 * administration
  const groups = powerGroups(x)
  const control = clamp(
    0.45 * loyalty +
      0.3 * administration +
      0.25 * legitimacy +
      groups.groupImpact,
  )
  const delivery = 0.45 * control + 0.35 * coercion + 0.2 * administration
  // A legal order alone never guarantees implementation. Keep a floor for resistance.
  const crowdFactor = x.martial ? 1 - (0.75 * delivery) / 100 : 1
  const error = x.uncertain ? Math.round((100 - information) * 0.2) : 0
  return {
    ...groups,
    authority,
    control,
    legitimacy,
    coercion,
    administration,
    loyalty,
    information,
    crowdFactor,
    error,
    reportedApproval: Math.round(
      clamp(approval + (error * (100 - approval)) / 100),
    ),
    coupModifier: Math.round(clamp((50 - control) * 0.24, -12, 12)),
  }
}
