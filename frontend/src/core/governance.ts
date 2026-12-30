import { politicalCosts, type Intervention } from './political-costs'
import { dependencies, resolveModel, type Structure } from './power-model'
import { powerGroups, type GroupContext } from './power-groups'
import { clamp } from './simulation-math'

export type Inputs = GroupContext &
  Structure & {
    costs?: Intervention[]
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
  const military = score(x.military)
  const local = score(x.local),
    tension = score(x.tension)
  const freedom = score(x.freedom),
    courts = score(x.independence)
  const approval = score(x.approval)
  const authority = x.martial
    ? 95
    : { civil: 55, party: 85, junta: 90, absolute: 95 }[x.regime]
  const model = resolveModel(x)
  const groups = powerGroups(x)
  const pillars = Object.entries(dependencies[model]).map(([id, weight]) => {
    const actor = groups.groups.find((g) => g.id === id)
    // Legislative support is a seat share, not an additional political actor.
    const backing =
      id === 'legislature'
        ? score(x.legislature)
        : actor?.active
          ? 0.7 * actor.loyalty + 0.3 * actor.satisfaction
          : 50
    return { id, weight, backing }
  })
  const costs = politicalCosts(x.costs)
  const loyalty = clamp(
    costs.loyalty +
      pillars.reduce((sum, p) => sum + (p.weight * p.backing) / 100, 0),
  )
  const legitimacy = clamp(
    0.7 * approval + 0.3 * (100 - tension) - costs.legitimacy,
  )
  const information = clamp(
    0.7 * freedom + 0.3 * courts - (x.censorship ? 20 : 0),
  )
  const administration = clamp(
    0.45 * local +
      0.35 * information +
      0.2 * (100 - tension) -
      costs.administration,
  )
  const coercion = clamp(0.7 * military + 0.3 * administration + costs.coercion)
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
    costs,
    model,
    pillars,
    models: Object.keys(dependencies),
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
    coupModifier: Math.round(
      clamp((50 - control) * 0.24 + costs.succession * 0.2, -12, 12),
    ),
  }
}
