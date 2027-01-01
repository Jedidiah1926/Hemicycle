// Data formats of the era framework. Everything that differs between periods is
// content: the engine never looks at a year, a country name or a particular id.
export type Id = string
/** One text, or texts by language code ("ko" is accepted for "kr"). */
export type Names = string | Record<string, string>

// ----- state variables -----
/** Each runs from 0 to 100. `tau` is the time constant in years. */
export const metrics = {
  admin: 8, central: 10, transport: 10, comms: 6, literacy: 20, schooling: 15, urban: 20, mobility: 15,
  industry: 12, commerce: 8, capital: 10, media: 5, automation: 8, surveillance: 5, information: 6,
  labor: 5, inequality: 15, legitimacy: 2, unrest: 0.5,
} as const
export type Metric = keyof typeof metrics
export const metricIds = Object.keys(metrics) as Metric[]
export type Metrics = Record<Metric, number>

export const policyIds = ['research', 'education', 'transport', 'administration', 'industry', 'welfare', 'control'] as const
export type Policy = (typeof policyIds)[number]

// ----- conditions and weighted terms -----
type Compare = { gte?: number; lte?: number }
export type Condition =
  | { all: Condition[] } | { any: Condition[] } | { not: Condition }
  | { tech: Id } | { institution: Id } | { government: Id } | { era: Id } | { economy: Id } | { path: Id }
  | ({ metric: Metric } & Compare) | ({ power: Id } & Compare) | ({ group: Id } & Compare)

/** 'evidence' needs a reference; 'design' is an assumption made for the game. */
export type Basis = 'evidence' | 'design'
/**
 * One product of factors times a weight. Sources: `metric.<id>` (50 is 0, a full
 * step is 50 points), `power.<id>` (share of a power source, 0 to 1), `tech.<id>`,
 * `institution.<id>`, `government.<id>`, `path.<id>` (strength, 0 to 1),
 * `group.<id>` (stance, -1 to 1), `policy.<id>` (delivered effort, 0 to 1).
 * A trailing + keeps only the excess over neutral, a trailing - only the shortfall.
 */
export type Term = { on: string[]; w: number; basis?: Basis; ref?: string }
export type Effects = Partial<Record<Metric, number>>

// ----- content entries -----
export type Entry = {
  id: Id
  name?: Names
  text?: Names
  requires?: Condition
  /** DLC content this entry belongs to. Without access the entry is left out. */
  content?: Id
  /** Takes the place of an entry with the same id from an earlier pack. */
  replace?: boolean
}
export type CalendarEntry = Entry & {
  /** Same shape as the save's calendar setting. null or absent keeps the real calendar. */
  config?: { months: { name?: string; days: number }[]; leap?: { every: number; month: number; days: number } | null; hours?: number; minutes?: number; week?: number } | null
  /** Year names before and after the epoch. The year before 1 is 0 internally and shown as 1. */
  before?: Names
  after?: Names
  /** Reign or era names. Year 1 of each is `from`. */
  reigns?: { name: Names; from: number }[]
}
export const steps = ['day', 'week', 'month', 'season', 'year'] as const
export type Step = (typeof steps)[number]
export const concepts = ['party', 'member', 'assembly', 'election', 'media', 'leader'] as const
export type Concept = (typeof concepts)[number]
export type EraEntry = Entry & {
  calendar?: Id
  step?: Step
  /** How well a country's present state fits this period. */
  fit?: Term[]
  terms?: Partial<Record<Concept, Names>>
  /** Exact replacements for interface texts, by language key. */
  labels?: Record<string, Names>
  /** Screens that stay closed in this period whatever else is true. */
  deny?: Id[]
}
export type ActorEntry = Entry & { base?: Term[]; cohesion?: number }
export const selections = ['hereditary', 'acclamation', 'appointment', 'lot', 'property', 'estates', 'universal', 'shares', 'algorithm'] as const
export type Selection = (typeof selections)[number]
export type BodyEntry = Entry & { actor?: Id; /** What one of its members is called. */ member?: Names; selection: Selection; term?: number; seats?: number; lawmaking?: 'binding' | 'consent' | 'advisory' }
export const systems = ['presidential', 'semi', 'parliamentary', 'monarchy', 'collective'] as const
export type GovernmentEntry = Entry & {
  /** Which of the existing government screens it uses. */
  system?: (typeof systems)[number]
  body?: Id
  head?: Selection
  institutions?: Id[]
  effects?: Effects
  fit?: Term[]
}
export const slots = ['status', 'property', 'labor', 'tax', 'money', 'education', 'medicine', 'welfare', 'faith', 'bureau', 'army', 'press', 'law', 'finance', 'franchise', 'other'] as const
export type Slot = (typeof slots)[number]
export type InstitutionEntry = Entry & {
  /** One institution per slot, except `other`. */
  slot: Slot
  effects?: Effects
  cost?: number
  /** How well it suits the present state. Governments acting on their own weigh this. */
  fit?: Term[]
  /** Months needed to put it in place. */
  months?: number
}
export type EconomyEntry = Entry & { fit?: Term[]; growth?: number; sectors?: { agri: number; manuf: number; services: number; information?: number } }
export const origins = ['agri', 'resources', 'manuf', 'tech', 'services'] as const
export type GoodEntry = Entry & {
  final?: number; elasticity?: number; bulk?: number; tradable?: number; storable?: boolean; loss?: number
  strategic?: boolean; essential?: boolean; specific?: number; source?: (typeof origins)[number]
}
export type MethodEntry = Entry & {
  good: Id
  inputs?: Record<Id, number>
  /** Workers per unit of output and output per unit of effort; 1 is present-day practice. */
  labor?: number
  output?: number
  power?: Id
}
export type PowerEntry = Entry & { fit?: Term[]; fictional?: boolean }
export type ClassEntry = Entry & { share?: Term[]; likes?: Id[]; dislikes?: Id[] }
export type GroupEntry = Entry & { influence?: Term[]; stance?: Term[]; likes?: Id[]; dislikes?: Id[] }
// ----- technology -----
export const techFields = ['agriculture', 'industry', 'energy', 'transport', 'construction', 'medicine', 'education', 'administration', 'finance', 'communication', 'military', 'seaair', 'space', 'computing', 'environment', 'future'] as const
export type TechField = (typeof techFields)[number]
/** Who mainly puts a technology to use. It decides where it spreads first. */
export const techSectors = ['agri', 'manuf', 'services', 'state'] as const
export type TechSector = (typeof techSectors)[number]
/** What a technology does to distance, terrain and resources. Strengths are in log units and add up. Read by the map engine. */
export const terrainKeys = ['road', 'rail', 'tunnel', 'cold', 'air', 'information', 'water', 'energy'] as const
export type TerrainKey = (typeof terrainKeys)[number]
/** Slow effects on the population: lifespan, births, demand for labour, ability to organise, pollution. */
export const societyKeys = ['life', 'births', 'jobs', 'voice', 'pollution'] as const
export type SocietyKey = (typeof societyKeys)[number]
export type Impact = { metric: Metric; terms: Term[] }
export type Standard = { id: Id; name?: Names }
export type TechEntry = Entry & {
  era?: Id
  /** 'fictional' technologies need a world that allows alternate history. 'projected' ones are a guess at the future and carry no evidence. */
  kind?: 'historical' | 'projected' | 'fictional'
  field?: TechField
  nature?: 'basic' | 'applied'
  sector?: TechSector
  /** How fast it spreads once on the market; 1 is usual. */
  diffusion?: number
  /** Institutions and conditions that help or hinder its spread. */
  adopt?: Term[]
  /** Technologies whose own spread limits how far this one can go. */
  carriers?: Id[]
  /** Older technologies this one pushes out of use. */
  replaces?: Id[]
  /** Chance of setbacks, 0 to 1. */
  risk?: number
  terrain?: Partial<Record<TerrainKey, number>>
  society?: Partial<Record<SocietyKey, number>>
  /** Effects that depend on the country, added in proportion to use. */
  impacts?: Impact[]
  /** Disputes that flare up while it spreads. */
  rivalries?: Rivalry[]
  /** Competing versions. A country settles on one, and gains when others chose the same. */
  standards?: Standard[]
  /** A later addition to the list. A country that knows any of these, or started in a later period, is taken to know it already. */
  assumed?: Id[]
  /** Studies behind the direction of its effects. */
  sources?: Id[]
  /** Years of work at research capacity 1. */
  cost?: number
  speed?: Term[]
  effects?: Effects
  power?: Id
}
export type Rivalry = { id: Id; name?: Names; a: Id; b: Id; driver?: Term[] }
export type PathEntry = Entry & {
  kind: 'historical' | 'fictional'
  score: Term[]
  effects?: Effects
  rivalries?: Rivalry[]
  terms?: EraEntry['terms']
}
export type FeatureEntry = Entry
export type UnitEntry = Entry & {
  branch: 'land' | 'sea' | 'air'; men?: number; gear?: number; attack?: number; defense?: number; speed?: number; supply?: number
  fuel?: Record<Id, number>; arms?: Id; range?: number; terrain?: Record<Id, number>; fictional?: boolean
}
export type CountryStart = { era?: Id; government?: Id; institutions?: Id[]; techs?: Id[]; metrics?: Partial<Metrics>; power?: Record<Id, number> }
export type StartEntry = Entry & CountryStart & {
  date?: { year: number; month?: number; day?: number }
  alternate?: boolean
  /** Used by a scenario: begin with this state without asking. */
  auto?: boolean
  /** Other countries by id, name or "*". */
  countries?: Record<string, CountryStart>
  /** What a party of the scenario stands for. */
  actor?: Id
}
export type Reference = { id: Id; entry: string; journal: string; pages: string; doi?: string; url?: string }

export type Sections = {
  calendars: CalendarEntry; eras: EraEntry; actors: ActorEntry; bodies: BodyEntry; governments: GovernmentEntry; institutions: InstitutionEntry
  economies: EconomyEntry; goods: GoodEntry; methods: MethodEntry; powers: PowerEntry; classes: ClassEntry; groups: GroupEntry
  techs: TechEntry; paths: PathEntry; features: FeatureEntry; units: UnitEntry; starts: StartEntry
}
export type Section = keyof Sections
export const sections = ['eras', 'calendars', 'governments', 'bodies', 'actors', 'institutions', 'classes', 'groups', 'economies', 'goods', 'methods', 'powers', 'techs', 'paths', 'features', 'units', 'starts'] as const satisfies readonly Section[]
export const FORMAT = 'hemicycle-era@1'
/** What a mod (`era` in script.json) or a scenario (`era` in .hemicmp) supplies. */
export type Pack = { format?: string; id?: Id; /** false: the built-in content is not used at all. */ base?: boolean } & { [S in Section]?: Sections[S][] } & { references?: Reference[] }
export type Content = { [S in Section]: Map<Id, Sections[S]> } & { references: Map<Id, Reference>; origin: Map<string, Id> }

export type Issue = { path: string; code: string; level: 'error' | 'warning'; values?: Record<string, string | number> }

// ----- saved state -----
export type Reform = { id: Id; slot: Slot | 'government'; /** Months already spent. */ done: number; by: 'player' | 'auto' }
export const talentPolicies = ['none', 'keep', 'invite'] as const
export type TalentPolicy = (typeof talentPolicies)[number]
export const labIds = ['univ', 'inst', 'firm'] as const
export type Lab = (typeof labIds)[number]
/** How a country organises research. Absent parts of old saves are filled in on first use. */
export type Research = {
  /** In order of priority. May hold technologies that are not open yet. */
  queue: Id[]
  /** Emphasis on basic research, 0 to 100. */
  basic: number
  /** Openness to foreign methods, 0 to 100. */
  open: number
  /** Public money for universities, state institutes and firms, 0 to 100. */
  fund: Record<Lab, number>
  talentPolicy: TalentPolicy
  labs: Record<Lab, number> | null
  /** Stock of basic knowledge and of trained people, 0 to 100. */
  science: number
  talent: number
  /** Failures so far on a technology under way. Each one teaches something. */
  lessons: Record<Id, number>
  /** Technologies being taken over from another country. */
  licences: Record<Id, Id>
  support: Id[]
  restrain: Id[]
  /** Regions of the player's country where new technology is tried first. */
  hubs: string[]
  standard: Record<Id, Id>
  /** Share of old people in percent, and the labour demand last measured. */
  aging: number
  jobs: number | null
}
export type Country = {
  era: Id
  economy: Id
  government: Id
  institutions: Id[]
  techs: Id[]
  progress: Record<Id, number>
  /** Known technologies not in general use yet: how far the first product is, then the share of possible users. Absent means in full use. */
  pilot: Record<Id, number>
  adoption: Record<Id, number>
  research: Research
  metrics: Metrics
  /** Keeps the starting state at rest, so that only changes move a country. */
  offset: Metrics
  power: Record<Id, number>
  paths: Record<Id, { z: number; stage: 0 | 1 | 2 }>
  groups: Record<Id, { influence: number; stance: number; favor: number }>
  policies: Record<Policy, number>
  focus: Id
  reform: Reform | null
  /** Workers recently displaced by new methods, 0 to 1. Fades as they find other work. */
  displaced: number
  /** Workers needed per unit of output when last measured. */
  labor: number
}
export type State = {
  v: 1
  seed: number
  month: number
  home: Id
  alternate: boolean
  /** Keep the period fixed instead of following the country's development. */
  lock: boolean
  start: Id
  countries: Record<Id, Country>
  /** Productivity when the economy was last told about it. */
  passed: number
  /** Upkeep of the starting institutions, already part of the ordinary budget. */
  baseCost: number
  audit: number
  incidents: Incident[]
  log: Event[]
  history: { m: number; x: number[]; p: Record<Id, number> }[]
  /** Which additions to the built-in list this save already knows about. */
  listed?: number
  /** Share of old people at the start, percent. */
  elders?: number
}
export type Incident = { id: string; month: number; path: Id; rivalry: Id; a: Id; b: Id; heat: number }
export type Event = { month: number; country: Id; kind: string; ref: Id; value?: number }
