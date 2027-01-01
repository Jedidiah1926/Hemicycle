export type Id = string

// null marks an unknown value. Calculations impute it; saves keep the null.
export interface Profile {
  democracy: number | null
  stability: number | null
  approval: number | null
  /** Seat share supporting the government, in percent. */
  legislature: number | null
  /** Left -100, right 100. */
  ideology: number | null
  /** Relative economic size. An index, not a currency amount. */
  gdp: number
  percapita: number | null
  population: number | null
  manuf: number | null
  agri: number | null
  resources: number | null
  openness: number | null
  military: number | null
  participation: number | null
  infra: number | null
  currency: number | null
  /** Position on a normalized world plane (0–1). */
  x: number | null
  y: number | null
}
export type Trait = Exclude<keyof Profile, 'gdp'>
export type Step = 'executive' | 'legislature' | 'super' | 'referendum' | 'head'

export interface Country {
  id: Id
  /** Grouping key supplied by the scenario. Never a country identifier. */
  bloc: string
  profile: Profile
  neighbors: Id[]
  ratify: Step[] | null
  /** Optional multipliers on the capacity implied by the profile. */
  capacity: Record<Id, number>
  /** Strategic reserve target in months of demand. */
  reserve: Record<Id, number>
  tariff: number
  auto: boolean
  /** Levels that support and stability return to after a shock. */
  rest: { approval: number; stability: number }
  /** Traits drawn from the seed because the scenario gave no value. */
  estimated: Trait[]
}

export interface Relation {
  trust: number
  affinity: number
  threat: number
  tension: number
  influence: number
  credit: number
  recognized: boolean
  embassy: boolean
  severed: boolean
  manual: '' | 'ally' | 'hostile' | 'war' | 'neutral'
  events: { month: number; kind: string; by: Id }[]
}

export const clauseIds = [
  'nonaggression', 'defense', 'offense', 'tariff', 'free', 'customs', 'union',
  'currency', 'invest', 'supply', 'base', 'transit', 'tech', 'border', 'peace',
] as const
export type Clause = (typeof clauseIds)[number]
export type Stage =
  | 'negotiating' | 'agreed' | 'ratifying' | 'force'
  | 'rejected' | 'breached' | 'terminated' | 'expired'
export interface Treaty {
  id: Id
  kind: string
  name: string
  proposer: Id
  parties: Id[]
  clauses: Clause[]
  supply: { from: Id; to: Id; good: Id; share: number } | null
  /** Duration in months. 0 means indefinite. */
  term: number
  renewable: boolean
  stage: Stage
  rounds: number
  opened: number
  signed: Record<Id, boolean>
  ratified: Record<Id, { steps: Step[]; done: Step[]; result: '' | 'pass' | 'fail' }>
  since: number | null
  until: number | null
  /** State at signature. Later change raises the chance of a breach. */
  origin: Record<Id, { democracy: number; might: number }>
  breach: { by: Id; month: number } | null
  history: { month: number; kind: string; by: Id; detail?: string }[]
}

export const rightIds = [
  'internal', 'diplomacy', 'military', 'economy', 'currency', 'treaty',
  'election', 'head', 'government', 'territory',
] as const
export type Right = (typeof rightIds)[number]
export interface Dependency {
  id: Id
  lord: Id
  subject: Id
  kind: string
  label: string
  /** 100 is fully held by the subject, 0 by the overlord. */
  rights: Record<Right, number>
  garrison: boolean
  /** Percent of the subject's output per year. Negative values are subsidies. */
  tribute: number
  supply: { good: Id; share: number } | null
  war: boolean
  loyal: number
  independence: number
  demand: '' | 'autonomy' | 'independence'
  since: number
  source: 'game' | 'ranking'
}

export type MemberStatus = 'full' | 'associate' | 'observer' | 'suspended'
export interface Organization {
  id: Id
  kind: string
  name: string
  purpose: string
  charter: string
  members: Record<Id, { status: MemberStatus; since: number; weight: number }>
  chair: Id
  permanent: Id[]
  rotating: Id[]
  veto: boolean
  weight: 'equal' | 'population' | 'economy' | 'dues' | 'custom'
  pass: 'simple' | 'super' | 'unanimous' | 'double'
  threshold: number
  /** Population share for a double majority, percent. */
  people: number
  dues: number
  budget: number
  policies: Clause[]
  /** Council motions are decided by permanent and rotating members. */
  council: boolean
  join: { democracy: number; trust: number }
  resolutions: Resolution[]
}
export type Vote = 'yea' | 'nay' | 'abs'
export interface Resolution {
  id: Id
  kind: 'statement' | 'sanction' | 'lift' | 'admit' | 'suspend' | 'restore' | 'expel' | 'policy' | 'budget' | 'chair'
  title: string
  proposer: Id
  target: Id
  value: string
  measures: Measure[]
  month: number
  votes: Record<Id, Vote>
  result: Tally | null
}
export interface Tally {
  yea: number; nay: number; abs: number; total: number
  required: number
  countYea: number
  peopleYea: number
  vetoed: Id[]
  pass: boolean
}

export const measureIds = [
  'import', 'export', 'embargo', 'arms', 'finance', 'freeze', 'invest',
  'tech', 'shipping', 'tariff', 'diplomatic',
] as const
export interface Measure {
  type: (typeof measureIds)[number]
  good?: Id
  /** 0–100, where 100 is a complete prohibition. */
  level: number
}
export interface Sanction {
  id: Id
  target: Id
  senders: Id[]
  measures: Measure[]
  since: number
  until: number | null
  reason: string
  org: Id
}

export interface Good {
  id: Id
  name: string
  /** Share of final demand. Normalized when used. */
  final: number
  elasticity: number
  /** Multiplies the distance elasticity. */
  bulk: number
  tradable: number
  storable: boolean
  loss: number
  strategic: boolean
  essential: boolean
  /** How much of the output stops when this input is missing, 0–1. */
  specific: number
  source: 'agri' | 'resources' | 'manuf' | 'tech' | 'services'
}
export type Matrix = Record<Id, Record<Id, number>>
export interface Cell {
  cap: number
  stock: number
  price: number
  orders: number
}
export interface Report {
  start: number; made: number; imports: number; used: number; exports: number
  loss: number; end: number
  need: number; unmet: number; planned: number; buy: number
}
export interface Market {
  cells: Record<Id, Record<Id, Cell>>
  reports: Record<Id, Record<Id, Report>>
  /** flows[buyer][good] = [supplier, quantity][] with foreign suppliers only. */
  flows: Record<Id, Record<Id, [Id, number][]>>
  base: Record<Id, { output: number; prices: number; gdp: number; exports: number; imports: number }>
  /** Relative price level. It falls while imports exceed exports. */
  level: Record<Id, number>
}

export interface Impact {
  approval: number
  army: number
  business: number
  civic: number
  opposition: number
}
export interface WorldEvent {
  month: number
  kind: string
  how: string
  actor: Id
  target: Id
  ref?: Id
  detail?: string
  impact?: Partial<Impact>
  /** Country whose politics carries the impact. Defaults to the actor. */
  bearer?: Id
}
export interface World {
  version: 1
  seed: number
  draws: number
  serial: number
  month: number
  home: Id
  countries: Record<Id, Country>
  relations: Record<string, Relation>
  treaties: Treaty[]
  dependencies: Dependency[]
  organizations: Organization[]
  sanctions: Sanction[]
  goods: Good[]
  inputs: Matrix
  market: Market
  log: WorldEvent[]
  /** Last scenario values read, used to detect edits made on other screens. */
  synced: Record<Id, { score: number; relation: string; bloc: string }>
  /** Wartime limits set by the war engine every week. Derived, never restored. */
  strain?: Record<Id, Strain>
  /** How much one side of a running war wants peace, by 'self>enemy'.
   *  Derived like strain. Without it peace has its general value. */
  engaged?: Record<string, number>
}
export interface Strain {
  /** Multipliers on usable capacity: every good, then single goods. */
  load: number
  goods: Record<Id, number>
  /** Monthly orders of the armed forces, added to civilian orders. */
  demand: Record<Id, number>
  /** Multipliers on civilian demand under rationing. */
  ration: Record<Id, number>
  /** Share of overseas trade that still gets through, 0–1. */
  shipping: number
}
