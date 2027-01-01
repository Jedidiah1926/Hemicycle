import { resolveModel } from './power-model'
import { externalSources, type Country } from './international-relations'
import { readPolitics, politicalEffects, type Politics } from './group-politics'
import { clamp } from './simulation-math'
import type { Inputs } from './governance'
import type { NetworkEffect } from './power-network/effects'

// ID, scope, priority and secondary indicators, political link, baseline influence.
export const profiles = [
  ['ruling', 'base', 'cohesion', 'approval', 'bureau', 85],
  ['opposition', 'base', 'speech', 'independence', 'press', 65],
  ['army', 'base', 'military', 'order', 'police', 90],
  ['police', 'base', 'order', 'local', 'army', 70],
  ['intel', 'base', '-speech', 'emergency', 'police', 60],
  ['bureau', 'base', 'independence', 'local', 'court', 75],
  ['court', 'base', 'independence', '-emergency', 'bureau', 70],
  ['business', 'base', 'growth', 'prices', 'capital', 75],
  ['labor', 'base', 'jobs', 'prices', 'citizens', 65],
  ['religion', 'base', 'speech', 'order', 'local', 45],
  ['press', 'base', 'speech', 'independence', 'court', 65],
  ['local', 'base', 'local', '-emergency', 'bureau', 70],
  ['citizens', 'base', 'jobs', 'order', 'labor', 90],
  ['royal', 'conditional', 'crown', 'military', 'army', 65],
  ['ethnic', 'conditional', 'local', 'speech', 'local', 55],
  ['militia', 'conditional', '-military', 'local', 'local', 60],
  ['crime', 'conditional', '-independence', '-order', 'insiders', 40],
  ['insiders', 'conditional', 'emergency', '-independence', 'intel', 65],
  ['academia', 'conditional', 'speech', '-emergency', 'press', 40],
  ['civic', 'conditional', 'speech', 'local', 'citizens', 50],
  ['underground', 'conditional', '-emergency', 'speech', 'opposition', 50],
  ['suzerain', 'external', 'dependence', 'cohesion', 'ruling', 85],
  ['ally', 'external', 'cooperation', 'military', 'army', 60],
  ['enemy', 'external', 'concession', '-military', 'opposition', 65],
  ['org', 'external', 'independence', 'speech', 'court', 50],
  ['capital', 'external', 'growth', 'independence', 'business', 65],
] as const

export type Id = (typeof profiles)[number][0]
type Traits = Partial<
  Record<
    | 'influence'
    | 'loyalty'
    | 'organization'
    | 'autonomy'
    | 'legitimacy'
    | 'priority'
    | 'secondary',
    number
  >
>
export type GroupContext = {
  leaders?: Record<string,{bias:number}>
  politics?: Partial<Record<Id, Politics>>
  countries?: Country[]
  /** Satisfaction added by the regime's vector field, in points. */
  regimeShift?: Partial<Record<Id, number>>
  /** Relations between the groups. Without it the fixed pairs below apply. */
  network?: NetworkEffect
  monarchy?: boolean
  growth?: number
  inflation?: number
  unemployment?: number
  active?: Partial<Record<Id, boolean>>
  traits?: Partial<Record<Id, Traits>>
}
const index = (value?: number, fallback = 50) =>
  typeof value === 'number' && Number.isFinite(value) ? clamp(value) : fallback
const scale = (n: number | undefined, base: number, slope: number) =>
  typeof n === 'number' ? index(50 + (n - base) * slope) : 50

export function powerGroups(x: Inputs) {
  const model = resolveModel(x)
  const monarchy =
    !!x.monarchy ||
    x.regime === 'absolute' ||
    model === 'absolute' ||
    model === 'constitutional'
  const signals: Record<string, number> = {
    approval: index(x.approval),
    cohesion: index(x.cohesion),
    local: index(x.local),
    military: index(x.military),
    order: 100 - index(x.tension),
    independence: index(x.independence),
    speech: clamp(index(x.freedom) - (x.censorship ? 30 : 0)),
    emergency: x.martial ? 100 : 0,
    crown: monarchy ? 100 : 0,
    growth: scale(x.growth, 2, 8),
    jobs: scale(x.unemployment, 5, -6),
    prices: scale(x.inflation, 2, -6),
  }
  const read = (k: string) =>
    k.startsWith('-') ? 100 - index(signals[k.slice(1)]) : index(signals[k])
  const loyalties: Partial<Record<Id, number>> = {
    army: x.military,
    ruling: x.cohesion,
    local: x.local,
    citizens: x.approval,
    opposition: 30,
    underground: 15,
    enemy: 10,
    insiders: 80,
    ally: 65,
  }
  const external = externalSources(x.countries)
  const groups = profiles.map(
    ([id, category, primary, secondary, link, weight]) => {
      const fixed =
        category === 'base' ||
        (id === 'royal' && monarchy) ||
        (id === 'insiders' && model === 'personal')
      const sources = external[id] ?? []
      const active = fixed || sources.length > 0 || x.active?.[id] === true
      const t = x.traits?.[id] ?? {}
      const politics = readPolitics(x.politics?.[id])
      const effect = politicalEffects(politics)
      const satisfaction = clamp(
        effect.relief + (x.regimeShift?.[id] ?? 0) +
          Math.round(
            0.65 * index(t.priority, read(primary)) +
              0.35 * index(t.secondary, read(secondary)),
          ),
      )
      const loyalty = clamp(
        index(t.loyalty, index(loyalties[id])) + effect.loyalty + (x.leaders?.[id]?.bias ?? 0) +
          (x.network?.loyalty[id] ?? 0),
      )
      const organization = index(
        t.organization,
        id === 'citizens' ? 30 : Math.round(weight * 0.85),
      )
      const autonomy = index(
        t.autonomy,
        category === 'external'
          ? 95
          : id === 'court'
            ? index(x.independence)
            : 50,
      )
      const legitimacy = index(t.legitimacy, id === 'crime' ? 10 : 50)
      const influence = index(t.influence, weight)
      const stance = 0.7 * satisfaction + 0.3 * loyalty - 50
      return {
        id,
        category,
        fixed,
        sources,
        active,
        satisfaction,
        loyalty,
        politics,
        organization: clamp(organization + effect.organization - (x.network?.damage[id] ?? 0)),
        autonomy: clamp(autonomy + effect.autonomy),
        legitimacy,
        influence,
        link,
        stance,
      }
    },
  )
  // Resolve links from the same snapshot so cycles cannot amplify themselves.
  const positions = new Map(
    groups.filter((g) => g.active).map((g) => [g.id, g.stance]),
  )
  // Bilateral support and checks are resolved simultaneously, never recursively.
  const pairs = new Set(groups.map(g => [g.id,g.link].sort().join('/')))
  pairs.add('opposition/ruling')
  pairs.add('business/labor')
  // Once relations have formed they take the place of the fixed pairs instead of adding to them.
  const net = x.network, blend = net?.weight ?? 0
  let pressure = 0
  const actors = groups.map((g) => {
    const pull = (1 - blend) * (positions.get(g.link) ?? 0) +
      blend * (net?.ties[g.id] ?? []).reduce((n, [id, w]) => n + w * (positions.get(id) ?? 0), 0)
    const stance = g.stance + 0.15 * pull
    const position =
      stance >= 10 ? 'support' : stance <= -10 ? 'resist' : 'neutral'
    let allies: Id[] = [], rivals: Id[] = []
    let backing = 0
    for (const peer of groups) {
      if (!g.active || !peer.active || peer === g ||
          !pairs.has([g.id,peer.id].sort().join('/'))) continue
      const align = g.stance * peer.stance
      if (Math.min(Math.abs(g.stance), Math.abs(peer.stance)) < 10) continue
      const force = peer.influence * peer.organization / 500
      if (align > 0) { allies.push(peer.id); backing += force }
      else { rivals.push(peer.id); backing -= force }
    }
    if (g.active && net && blend >= 0.5) {
      allies = net.allies[g.id] ?? []
      rivals = net.rivals[g.id] ?? []
    }
    const support = (1 - blend) * clamp(backing, -25, 25) + blend * (net?.backing[g.id] ?? 0)
    const organization = clamp(g.organization + Math.round(support))
    const leverage =
      ((g.influence / 100) * (organization + g.legitimacy + g.autonomy)) / 300
    const impact = g.active
      ? (stance * leverage) / 20 + politicalEffects(g.politics).control
      : 0
    pressure += impact
    return { ...g, organization, allies, rivals, stance, position, impact }
  })
  return {
    groups: actors,
    signals,
    groupImpact: Math.round(clamp(pressure, -10, 10) * 10) / 10,
  }
}
