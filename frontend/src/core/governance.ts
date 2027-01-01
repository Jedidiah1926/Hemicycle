import { maintenance } from './transition'
import { institutionalEffects, type Integrity } from './integrity'
import { politicalCosts, type Intervention } from './political-costs'
import { dependencies, resolveModel, type Structure } from './power-model'
import { powerGroups, type GroupContext } from './power-groups'
import { clamp } from './simulation-math'

export type Inputs = GroupContext &
  Structure & {
    foodIndex?: number
    integrity?: Integrity
    electionPenalty?: number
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
    : { civil: 55, council: 60, personal: 90, theocracy: 85, party: 85, junta: 90, absolute: 95 }[x.regime]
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
  const losses = institutionalEffects(x.integrity)
  const costs = politicalCosts(x.costs)
  const loyalty = clamp(
    costs.loyalty +
      pillars.reduce((sum, p) => sum + (p.weight * p.backing) / 100, 0),
  )
  const legitimacy = clamp(
    0.7 * approval +
      0.3 * (100 - tension) -
      costs.legitimacy -
      losses.legitimacy - clamp(x.electionPenalty??0,0,20),
  )
  const information = clamp(
    0.7 * freedom + 0.3 * courts - (x.censorship ? 20 : 0) - losses.information -
      (x.network?.information ?? 0),
  )
  const administration = clamp(
    0.45 * local +
      0.35 * information +
      0.2 * (100 - tension) -
      // A purge drives out the able: the delayed cost and the lost talent are one damage seen twice.
      Math.max(costs.administration, x.network?.talent ?? 0) -
      losses.administration,
  )
  const coercion = clamp(
    0.7 * military + 0.3 * administration + costs.coercion - losses.coercion,
  )
  const upkeep = maintenance(model,pillars)
  const control = clamp(
    0.45 * loyalty +
      0.3 * administration +
      0.25 * legitimacy +
      groups.groupImpact - upkeep.deficit * 0.25,
  )
  // Only the part of the governing coalition with autonomous capacity to
  // mobilize contributes to the additional internal challenge.
  const elitePressure = pillars.reduce((acc, { id, weight, backing }) => {
    const actor = groups.groups.find(g => g.id === id)
    if (!actor?.active || !['army','intel','insiders','ruling','royal'].includes(id)) return acc
    return acc + weight/100 * Math.max(0,50-backing) *
      actor.organization/100 * actor.autonomy/100
  }, 0)
  const delivery = 0.45 * control + 0.35 * coercion + 0.2 * administration
  // A legal order alone never guarantees implementation. Keep a floor for resistance.
  const crowdFactor = x.martial ? 1 - (0.75 * delivery) / 100 : 1
  const error = x.uncertain ? Math.round((100 - information) * 0.2) : 0
  const reports = [
    { id: 'cabinet', actual: approval, bias: losses.bias, unit: '%' },
    { id: 'army', actual: x.military, bias: losses.military, unit: '' },
    { id: 'statistics', actual: x.growth, bias: losses.growth, unit: '%' },
    { id: 'food', actual: x.foodIndex, bias: losses.growth, unit: '' },
  ]
    .filter((row) => Number.isFinite(row.actual))
    .map((row) => {
      const actual = row.actual!
      const verified = losses.verified(row.id === 'food' ? 'statistics' : row.id as keyof Integrity)
      const margin = x.uncertain && !verified ? error + row.bias : 0
      const reported =
        row.id === 'food'
          ? actual * (1 + margin / 100)
          : row.id === 'statistics'
          ? actual + margin / 10
          : clamp(actual + (margin * (100 - actual)) / 100)
      return { ...row, verified, actual, reported }
    })
  return {
    reports,
    ...groups,
    costs,
    model,
    pillars,
    maintenance:upkeep,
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
    reportedApproval: Math.round(reports[0].reported),
    elitePressure,
    coupModifier: Math.round(
      clamp((50 - control + elitePressure) * 0.24 + costs.succession * 0.2, -12, 12),
    ),
  }
}
