import type { Id } from '../international/types'
export type { Id } from '../international/types'

// ----- content supplied by an era or a mod -----
export type Branch = 'land' | 'sea' | 'air'
/** Multipliers use 1 as the reference formation of the catalog. */
export interface UnitType {
  id: string
  name?: string
  branch: Branch
  men: number
  gear: number
  attack: number
  defense: number
  speed: number
  supply: number
  /** Goods burned in operation, by good ID. Missing goods cost nothing. */
  fuel: Record<Id, number>
  /** Good that equips the formation. */
  arms?: Id
  /** Air formations: reach in average provinces. */
  range?: number
  terrain?: Record<string, number>
  /** Opaque to this module. The provider filters through access(). */
  requires?: string[]
}
export interface Terrain {
  id: string
  name?: string
  /** Movement time, defender bonus, room for formations and supply capacity. */
  move: number
  defense: number
  width: number
  supply: number
}
export interface Catalog { version: 1; units: UnitType[]; terrains?: Terrain[] }
export interface Modifiers { attack?: number; defense?: number; speed?: number; supply?: number; organization?: number }
export interface Provider {
  id: string
  catalog(): Catalog
  access?(country: Id): string[] | null
  modifiers?(country: Id): Modifiers
}

// ----- map -----
export interface Shape { key: string; tag: string; attrs: Record<string, string>; province?: unknown }
/** What a map file or the province editor may state. Everything is optional. */
export interface ProvinceData {
  terrain?: string
  infra?: number
  port?: number
  /** 0 none, 1 city, 2 major city, 3 capital. */
  city?: number
  coast?: boolean
  people?: number
  /** Extra or removed connections, by province key. */
  land?: string[]
  sea?: string[]
  cut?: string[]
}
export interface Province {
  key: string
  i: number
  x: number
  y: number
  size: number
  people: number
  terrain: string
  infra: number
  port: number
  city: number
  coast: boolean
  land: number[]
  sea: number[]
}
export interface Graph {
  sign: string
  list: Province[]
  at: Map<string, number>
  /** Median distance between neighbours. Travel time is measured in it. */
  step: number
  /** Number of provinces whose terrain or infrastructure is a default. */
  assumed: number
}

// ----- state -----
export type Depth = 'auto' | 'guided' | 'full'
export interface Unit {
  id: Id
  owner: Id
  type: string
  name: string
  at: string
  /** At sea off the coast of `at`. */
  sea: boolean
  men: number
  full: number
  /** Share of the full equipment set. */
  gear: number
  training: number
  morale: number
  org: number
  supply: number
  /** Entrenchment, 0–1. */
  dug: number
  /** '~key' sails along the coast, '^key' flies, 'key' marches. */
  path: string[]
  progress: number
  auto: boolean
  front: Id
  commander: Id
  orders: 'hold' | 'move' | 'attack' | 'retreat' | 'patrol'
}
export interface Commander { id: Id; owner: Id; name: string; skill: number; loyalty: number; ambition: number; source: string }
export type Conversion = 'civil' | 'partial' | 'total'
export type Posture = 'defend' | 'balance' | 'attack'
export type Rule = 'lenient' | 'military' | 'exploit'
export interface Force {
  id: Id
  /** Persons behind one point of the population index. */
  people: number
  /** Trained men waiting for a formation, and reservists not yet called. */
  pool: number
  reserve: number
  /** Value of arms per man at the reference gear. */
  kit: number
  level: number
  target: number
  economy: Conversion
  ration: number
  posture: Posture
  rule: Rule
  rebuild: number
  /** Supply priority given to the front, 0–100. The rest stays with civilians. */
  convoy: number
  support: number
  exhaustion: number
  legitimacy: number
  rally: number
  loyalty: number
  influence: number
  graft: number
  dead: number
  wounded: number
  captured: number
  /** Deaths of the running and of the previous month. */
  month: number
  last: number
  /** Losses kept from the public. */
  hidden: number
  /** Annual military cost and budget, percent of output. */
  cost: number
  budget: number
  debt: number
  /** One-off cost not yet handed to the national budget, percent of output. */
  due: number
  refugees: number
  hosted: number
  food: number
  fuel: number
  arms: number
  /** Goods ordered per month, smoothed. */
  orders: Record<Id, number>
  audited: number
  disarmed: number
}
export type Cause = 'claim' | 'attack' | 'treaty' | 'incident' | 'rights' | 'ally' | 'none'
export type Goal = 'territory' | 'punish' | 'regime' | 'defense'
export interface Terms {
  /** Province key to new owner. */
  cede: Record<string, Id>
  payer: Id
  percent: number
  months: number
  regime: Id
  disarm: Id
  subject: Id
}
export interface War {
  id: Id
  start: number
  month: number
  a: Id[]
  b: Id[]
  cause: Cause
  goal: Goal
  legitimacy: number
  status: 'active' | 'truce' | 'ended'
  until: number
  /** −100 (side b wins) to 100 (side a wins). */
  score: number
  history: [number, number][]
  offer: { by: 'a' | 'b'; terms: Terms; day: number } | null
  /** Peace treaty waiting for ratification. */
  deal: { treaty: Id; terms: Terms; day: number } | null
  result: '' | 'a' | 'b' | 'white'
  end: number
  /** Emergency war that still needs a vote before this day. */
  vote: number
}
export interface Front {
  id: Id
  a: Id
  b: Id
  /** Provinces on each side of the line. */
  cells: [string[], string[]]
  plan: Record<Id, { mode: '' | 'attack' | 'hold' | 'withdraw'; weight: number }>
}
export interface Battle {
  id: Id
  war: Id
  at: string
  from: string[]
  side: 'a' | 'b'
  start: number
  progress: number
  /** Slow random drift. One draw never decides a battle. */
  drift: number
  losses: [number, number]
  ratio: number
}
export interface WarEvent { day: number; kind: string; a: Id; b: Id; at?: string; n?: number; ref?: Id; detail?: string }
export interface Payment { from: Id; to: Id; percent: number; until: number }
export interface Theatre {
  version: 1
  seed: number
  draws: number
  serial: number
  day: number
  home: Id
  people: number
  control: Record<string, Id>
  damage: Record<string, number>
  unrest: Record<string, number>
  claims: Record<string, Id[]>
  depots: string[]
  grants: string[]
  units: Unit[]
  commanders: Commander[]
  forces: Record<Id, Force>
  wars: War[]
  fronts: Front[]
  battles: Battle[]
  calls: { war: Id; by: Id; side: 'a' | 'b'; until: number }[]
  payments: Payment[]
  /** Wars in which parliament has forbidden the home country to attack. */
  barred: Id[]
  log: WarEvent[]
}
