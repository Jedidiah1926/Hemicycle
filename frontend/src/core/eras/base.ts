// Built-in content: a general sketch of six periods plus three alternate paths.
// Names are in lang/ under era.b.<section>.<id>. Every size here is a design
// value unless a term says otherwise; none of it describes a real country.
import { defaultGoods, defaultInputs } from '../international/goods'
import type { ActorEntry, BodyEntry, ClassEntry, Condition, EconomyEntry, Effects, EraEntry, FeatureEntry, GoodEntry, GovernmentEntry, GroupEntry, Id, InstitutionEntry, MethodEntry, Metric, Metrics, Pack, PathEntry, PowerEntry, StartEntry, TechEntry, Term, UnitEntry } from './types'
import { metricIds } from './types'
import { network, technologySources } from '../technology/catalog'

/** 'a b|c i:law m:urban>30 p:steam>0.2 !d' → a and (b or c) and the institution and both readings and not d. */
function need(text: string): Condition | undefined {
  const one = (t: string): Condition => {
    if (t[0] === '!') return { not: one(t.slice(1)) }
    const m = /^([mp]):([\w-]+)([<>])([\d.]+)$/.exec(t)
    if (m) return { [m[1] === 'm' ? 'metric' : 'power']: m[2], [m[3] === '>' ? 'gte' : 'lte']: Number(m[4]) } as Condition
    return t.startsWith('i:') ? { institution: t.slice(2) } : t.startsWith('g:') ? { government: t.slice(2) } : { tech: t }
  }
  const all = text.split(' ').filter(Boolean).map((g) => (g.includes('|') ? { any: g.split('|').map(one) } : one(g)))
  return !all.length ? undefined : all.length === 1 ? all[0] : { all }
}
const when = (text?: string) => { const requires = need(text ?? ''); return requires ? { requires } : {} }
/** 'metric.urban 0.5, power.steam tech.railways 1, -2' → terms. A number alone is a constant. */
const terms = (text: string): Term[] => text.split(',').map((t) => t.trim().split(/\s+/)).map((p) => ({ on: p.slice(0, -1), w: Number(p.at(-1)) }))
const fit = (text?: string) => (text ? { fit: terms(text) } : {})
/** 'literacy .6 comms .5' → effects. */
const fx = (text = ''): { effects?: Effects } => {
  const p = text.split(' ').filter(Boolean), effects: Effects = {}
  for (let i = 0; i < p.length; i += 2) effects[p[i] as Metric] = Number(p[i + 1])
  return p.length ? { effects } : {}
}
const ids = (t = '') => t.split(' ').filter(Boolean)
const levels = (...v: number[]) => Object.fromEntries(metricIds.map((k, i) => [k, v[i]])) as Metrics

// ----- technologies -----
const tech = (era: Id, kind: TechEntry['kind'], rows: [Id, number, string?, string?, Partial<TechEntry>?][]): TechEntry[] =>
  rows.map(([id, cost, requires, effects, more]) => ({ id, era, kind, cost, ...when(requires), ...fx(effects), ...more }))
const quick = (t: string) => ({ speed: terms(t) })
const techs: TechEntry[] = [
  ...tech('ancient', 'historical', [
    ['writing', 8, '', 'admin .5 literacy .5 comms .3'],
    ['irrigation', 6, '', 'commerce .2 urban .3 central .2'],
    ['bronze', 6, '', 'industry .2'],
    ['ironworking', 8, 'bronze', 'industry .3'],
    ['roads', 8, '', 'transport .5 central .3'],
    ['sailing', 7, '', 'transport .3 commerce .3'],
    ['masonry', 6, '', 'urban .3'],
    ['minting', 6, 'bronze', 'commerce .4'],
    ['alphabet', 8, 'writing', 'literacy .4'],
    ['philosophy', 9, 'writing', 'schooling .4'],
    ['siegecraft', 8, 'masonry ironworking', 'central .1'],
  ]),
  ...tech('medieval', 'historical', [
    ['heavy-plough', 10, 'ironworking', 'commerce .2 urban .1'],
    ['watermill', 9, 'masonry', 'industry .3 automation .1', { power: 'water' }],
    ['windmill', 9, 'watermill', 'industry .2', { power: 'water' }],
    ['stirrup', 7, 'ironworking', 'central -.1'],
    ['paper', 10, 'writing', 'admin .2 literacy .2 comms .2'],
    ['universities', 12, 'philosophy paper|alphabet', 'schooling .5', quick('metric.urban .6')],
    ['compass', 9, 'sailing', 'transport .1 commerce .2'],
    ['clockwork', 11, 'ironworking watermill', 'automation .2', quick('metric.urban .5')],
    ['guildcraft', 8, 'ironworking', 'commerce .2 labor .1'],
  ]),
  ...tech('early', 'historical', [
    ['printing', 12, 'paper alphabet|writing', 'literacy .6 comms .4 media .6', quick('metric.urban .8, metric.commerce .4')],
    ['gunpowder', 11, 'ironworking', 'central .4'],
    ['ocean-ships', 12, 'compass', 'transport .3 commerce .5', quick('metric.commerce .8')],
    ['double-entry', 9, 'paper minting', 'commerce .3 admin .2', quick('metric.commerce .8')],
    ['banking', 10, 'double-entry', 'commerce .3 capital .3'],
    ['joint-stock', 10, 'banking ocean-ships', 'capital .5 commerce .3'],
    ['scientific-method', 14, 'universities printing', 'schooling .5', quick('metric.schooling 1')],
    ['postal-service', 9, 'roads paper', 'comms .5 admin .2'],
    ['census', 10, 'paper printing', 'admin .5 surveillance .1', quick('metric.admin .8')],
  ]),
  ...tech('modern', 'historical', [
    ['steam-engine', 14, 'scientific-method clockwork', 'industry .6 transport .1', { power: 'steam', speed: [{ on: ['metric.schooling'], w: 1, basis: 'evidence', ref: 'squicciarini2015' }, { on: ['metric.industry'], w: 0.5 }] }],
    ['textile-machines', 11, 'clockwork guildcraft', 'industry .5 automation .3 inequality .1', quick('metric.industry .5, metric.commerce .6')],
    ['coke-iron', 10, 'ironworking scientific-method', 'industry .3', { power: 'steam' }],
    ['railways', 13, 'steam-engine coke-iron', 'transport 1 urban .4 central .3 commerce .3', { power: 'steam' }],
    ['telegraph', 11, 'scientific-method', 'comms .9 admin .2 media .3'],
    ['steelmaking', 12, 'coke-iron', 'industry .4 capital .2', { power: 'steam' }],
    ['vaccination', 11, 'scientific-method', 'urban .2'],
    ['sanitation', 11, 'masonry census', 'urban .4'],
    ['mass-schooling', 12, 'printing census', 'literacy .8 schooling .4', quick('metric.admin .6, metric.literacy .6')],
    ['rotary-press', 10, 'printing steam-engine', 'media .7 literacy .2', { power: 'steam' }],
    ['chemistry', 13, 'scientific-method', 'industry .2', quick('metric.schooling .8')],
    ['rifling', 10, 'gunpowder coke-iron', 'central .1'],
  ]),
  ...tech('contemporary', 'historical', [
    ['electricity', 14, 'scientific-method telegraph|chemistry', 'industry .4 comms .3 urban .3', { power: 'electricity' }],
    ['combustion-engine', 13, 'steelmaking chemistry', 'transport .6 industry .3', { power: 'combustion' }],
    ['oil-refining', 11, 'chemistry steelmaking', 'industry .2 capital .3', { power: 'combustion' }],
    ['telephone', 10, 'telegraph electricity', 'comms .5', { power: 'electricity' }],
    ['radio', 11, 'telegraph electricity', 'media .8 comms .3', { power: 'electricity' }],
    ['assembly-line', 12, 'steelmaking electricity|combustion-engine', 'industry .6 automation .4 labor .4 capital .3'],
    ['aviation', 13, 'combustion-engine', 'transport .4', { power: 'combustion' }],
    ['antibiotics', 13, 'chemistry vaccination', 'urban .1'],
    ['synthetic-fertilizer', 12, 'chemistry electricity', 'urban .3 industry .1'],
    ['armour', 11, 'combustion-engine rifling', '', { power: 'combustion' }],
    ['survey-sampling', 11, 'census mass-schooling', 'admin .1 information .1'],
    ['television', 12, 'radio', 'media .6', { power: 'electricity' }],
    ['nuclear-fission', 18, 'electricity chemistry', 'industry .1', { power: 'electricity' }],
    ['computer', 15, 'electricity radio', 'admin .4 automation .4', { power: 'compute' }],
    ['container-shipping', 10, 'combustion-engine computer|steelmaking', 'commerce .5 transport .2'],
    ['jet-engine', 13, 'aviation', 'transport .3', { power: 'combustion' }],
    ['microchip', 15, 'computer', 'automation .5 comms .2', { power: 'compute' }],
    ['satellites', 15, 'jet-engine computer', 'comms .3 surveillance .2', { power: 'compute' }],
    ['internet', 14, 'microchip telephone', 'comms .8 media .5 commerce .3 information .2', { power: 'compute' }],
    ['robotics', 14, 'microchip assembly-line', 'automation .6 industry .2', { power: 'compute' }],
    ['machine-learning', 16, 'internet', 'automation .5 surveillance .3 information .4', { power: 'compute' }],
    ['solar-grid', 14, 'electricity microchip', 'industry .1', { power: 'electricity' }],
  ]),
  ...tech('future', 'fictional', [
    ['general-automation', 22, 'machine-learning robotics', 'automation 1 labor -.5 inequality .2', { power: 'compute' }],
    ['fusion', 26, 'nuclear-fission machine-learning', 'industry .4', { power: 'electricity' }],
    ['gene-medicine', 20, 'antibiotics machine-learning', 'inequality .1'],
    ['orbital-industry', 24, 'satellites robotics', 'industry .3 capital .2'],
    ['digital-ledger', 16, 'internet', 'commerce .2 surveillance .2', { power: 'compute' }],
    ['autonomous-weapons', 18, 'machine-learning armour', 'surveillance .2', { power: 'compute' }],
  ]),
  // Steam carried further than it was. The path-specific steps only open once steam is widespread.
  ...tech('modern', 'fictional', [
    ['precision-steam', 12, 'steam-engine steelmaking p:steam>0.3', 'industry .5 transport .2', { power: 'steam' }],
    ['pneumatic-network', 13, 'precision-steam', 'comms .5 urban .3', { power: 'steam' }],
    ['mechanical-computing', 16, 'precision-steam clockwork census', 'admin .5 automation .5', { power: 'steam' }],
    ['steam-carriage', 12, 'precision-steam', 'transport .6', { power: 'steam' }],
    ['airship-fleet', 14, 'precision-steam chemistry', 'transport .5 central .2', { power: 'steam' }],
  ]),
  ...tech('contemporary', 'fictional', [
    ['heavy-diesel', 13, 'combustion-engine assembly-line p:combustion>0.3', 'industry .6 transport .3 capital .2', { power: 'combustion' }],
    ['synthetic-fuel', 13, 'heavy-diesel oil-refining', 'industry .2 central .2', { power: 'combustion' }],
    ['mass-loudspeakers', 11, 'radio heavy-diesel', 'media .6 central .3 information .4', { power: 'combustion' }],
    ['land-battleship', 15, 'heavy-diesel armour', 'central .1', { power: 'combustion' }],
    ['private-networks', 14, 'internet m:capital>65', 'information .7 capital .4', { power: 'compute' }],
    ['predictive-policing', 14, 'machine-learning private-networks', 'surveillance .8 unrest -.2', { power: 'compute' }],
    ['neural-link', 20, 'machine-learning private-networks', 'comms .3 information .4 inequality .3', { power: 'compute' }],
    ['synthetic-staff', 18, 'robotics private-networks', 'automation .8 labor -.5 inequality .3', { power: 'compute' }],
  ]),
]
const powers: PowerEntry[] = [
  { id: 'muscle', ...fit('.5, metric.industry -1.4') },
  { id: 'water', ...when('watermill|windmill'), ...fit('.5, metric.industry -.6') },
  { id: 'steam', ...when('steam-engine'), ...fit('.7, metric.industry .4, tech.railways .3, tech.electricity -.4, tech.combustion-engine -.4, tech.precision-steam .6, tech.steam-carriage .5, tech.mechanical-computing .4, tech.airship-fleet .3') },
  { id: 'combustion', ...when('combustion-engine'), ...fit('.9, metric.transport .4, tech.oil-refining .3, tech.heavy-diesel .6, tech.synthetic-fuel .4') },
  { id: 'electricity', ...when('electricity'), ...fit('1, metric.industry .4, metric.urban .4, tech.microchip .2, tech.solar-grid .2, tech.fusion .5') },
  { id: 'compute', ...when('computer'), ...fit('.6, metric.automation .5, metric.comms .4, tech.internet .4, tech.machine-learning .3, tech.general-automation .5') },
]

// ----- institutions: id, requires, effects, more -----
const inst = (slot: InstitutionEntry['slot'], rows: [Id, string?, string?, number?, number?][]): InstitutionEntry[] =>
  rows.map(([id, requires, effects, cost, months]) => ({ id, slot, ...when(requires), ...fx(effects), ...(cost ? { cost } : {}), months: months ?? 24 }))
const institutions: InstitutionEntry[] = [
  ...inst('status', [['kinship', '', 'mobility -.1'], ['citizen-slave', '', 'inequality .4 mobility -.2'], ['estates', '', 'inequality .4 mobility -.5'], ['legal-equality', 'printing', 'mobility .5 inequality -.2 legitimacy .1', 0, 60], ['credit-rank', 'private-networks', 'surveillance .5 mobility -.4 inequality .4']]),
  ...inst('property', [['communal-land', '', 'inequality -.3'], ['fiefs', '', 'central -.5 inequality .3'], ['freehold', 'writing', 'commerce .2'], ['private-capital', 'joint-stock', 'capital .4 commerce .3 inequality .2'], ['state-ownership', 'mass-schooling steelmaking', 'capital -.6 central .5 commerce -.4 inequality -.3', 0, 60], ['data-property', 'private-networks', 'information .5 capital .4']]),
  ...inst('labor', [['household-labor'], ['slavery', '', 'inequality .5 mobility -.4 unrest .2'], ['serfdom', '', 'inequality .3 mobility -.5'], ['guild-labor', 'guildcraft', 'labor .2 commerce .1'], ['wage-labor', 'double-entry', 'mobility .3 commerce .2 labor .2'], ['labor-code', 'mass-schooling i:legal-equality', 'labor .6 inequality -.3 unrest -.2', 0.3], ['platform-work', 'internet', 'labor -.5 automation .2 inequality .3'], ['managed-automation', 'general-automation', 'automation .5 labor -.3']]),
  ...inst('tax', [['tribute-tax', '', 'central -.1'], ['land-tax', 'writing', 'admin .2 central .1'], ['feudal-dues', '', 'central -.3'], ['tax-farming', 'minting', 'admin -.2 inequality .2'], ['excise', 'census', 'admin .2'], ['income-tax', 'mass-schooling census', 'admin .3 inequality -.3', 0, 36], ['data-levy', 'digital-ledger', 'admin .2 information -.2']]),
  ...inst('money', [['barter', '', 'commerce -.2'], ['coinage', 'minting', 'commerce .2'], ['bank-notes', 'banking printing', 'commerce .3 capital .1'], ['metal-standard', 'banking census', 'commerce .2'], ['fiat-money', 'census telegraph i:central-bank', 'commerce .2 central .1'], ['digital-money', 'digital-ledger', 'surveillance .3 commerce .2'], ['company-scrip', 'private-networks', 'capital .4 central -.4']]),
  ...inst('education', [['oral-teaching'], ['temple-schools', 'writing', 'schooling .2'], ['private-tutors', 'philosophy', 'schooling .2 inequality .1'], ['chartered-universities', 'universities', 'schooling .3'], ['compulsory-school', 'mass-schooling', 'literacy .8 schooling .5 mobility .3', 1.5, 48], ['corporate-academies', 'private-networks', 'schooling .3 inequality .4 capital .2']]),
  ...inst('medicine', [['folk-medicine'], ['charity-hospitals', 'writing', 'legitimacy .1'], ['public-health', 'vaccination|sanitation', 'urban .2 legitimacy .1', 0.5], ['universal-care', 'antibiotics', 'inequality -.3 legitimacy .2', 3, 48], ['contract-clinics', 'private-networks', 'inequality .3 capital .2']]),
  ...inst('welfare', [['kin-care'], ['alms', '', 'unrest -.1'], ['poor-relief', 'census|printing', 'unrest -.2 mobility -.1', 0.5], ['social-insurance', 'mass-schooling census', 'inequality -.4 unrest -.3 legitimacy .2', 4, 48], ['basic-income', 'machine-learning', 'inequality -.5 unrest -.3', 7, 48]]),
  ...inst('faith', [['ancestral-rites'], ['civic-cult', '', 'legitimacy .2'], ['church-authority', 'writing', 'legitimacy .3 information .3 mobility -.1'], ['toleration', 'printing', 'mobility .1 commerce .1'], ['secular-state', 'mass-schooling', 'mobility .2']]),
  ...inst('bureau', [['household-officials'], ['annual-magistrates', 'writing', 'admin .2 mobility .1'], ['vassal-rule', '', 'central -.4'], ['examination-service', 'paper', 'admin .4 central .3 mobility .2'], ['sold-offices', 'double-entry', 'admin .1 inequality .2'], ['merit-service', 'mass-schooling|scientific-method', 'admin .5 mobility .2', 0.5, 36], ['algorithmic-offices', 'machine-learning', 'admin .4 surveillance .4 information .3']]),
  ...inst('army', [['tribal-levy'], ['citizen-militia', '', 'labor .1'], ['knight-service', 'stirrup', 'central -.3'], ['mercenaries', 'minting', 'unrest .1', 0.3], ['standing-army', 'gunpowder', 'central .3', 0.8], ['conscription', 'census gunpowder', 'central .3 unrest .1'], ['professional-force', 'mass-schooling', 'admin .1', 0.8], ['private-security', 'private-networks', 'capital .2 central -.4']]),
  ...inst('press', [['rumour'], ['heralds', 'writing', 'comms .1 information .2'], ['licensed-print', 'printing', 'media .2 information .3'], ['free-press', 'printing', 'media .3 information -.4 legitimacy .1'], ['state-broadcast', 'radio', 'media .3 information .6 central .2'], ['open-network', 'internet', 'media .3 information -.2'], ['platform-feeds', 'private-networks', 'information .7 surveillance .2']]),
  ...inst('law', [['custom'], ['written-law', 'writing', 'admin .2 legitimacy .1'], ['religious-law', 'writing', 'legitimacy .2 mobility -.1'], ['royal-edicts', 'writing', 'central .2'], ['constitution', 'printing', 'legitimacy .3 mobility .2', 0, 48], ['rights-charter', 'mass-schooling i:legal-equality', 'legitimacy .2 surveillance -.4', 0, 36], ['contract-law', 'private-networks', 'central -.4 capital .4']]),
  ...inst('finance', [['moneylenders'], ['merchant-banks', 'banking', 'capital .2 commerce .2'], ['central-bank', 'banking census', 'commerce .2 central .1'], ['house-banks', 'private-networks', 'capital .4 central -.2']]),
  ...inst('franchise', [['no-franchise'], ['citizen-franchise', '', 'legitimacy .2 inequality -.1'], ['property-franchise', 'printing', 'legitimacy .1'], ['universal-franchise', 'mass-schooling i:legal-equality', 'legitimacy .3 inequality -.2 labor .2', 0, 48], ['stake-franchise', 'private-networks', 'inequality .3 capital .3']]),
  ...inst('other', [['trade-unions', 'i:wage-labor|i:labor-code|i:platform-work m:labor>30', 'labor .5 inequality -.2', 0, 12], ['factory-acts', 'textile-machines census', 'labor .2 unrest -.2', 0.1, 18], ['patent-office', 'scientific-method printing', 'schooling .2 capital .1', 0, 12], ['surveillance-act', 'telephone', 'surveillance .5 legitimacy -.1', 0.3, 12], ['antitrust', 'steelmaking i:constitution|i:rights-charter', 'capital -.6 information -.2', 0.1, 24]]),
]
// How well an arrangement still suits the present state, for governments that act on their own.
for (const [id, fit] of Object.entries({
  'church-authority': 'metric.literacy -1, metric.mobility -.8', 'religious-law': 'metric.literacy -1, metric.mobility -.8', 'temple-schools': 'metric.schooling -.7', 'private-tutors': 'metric.schooling -.5', 'compulsory-school': 'metric.industry .4, metric.urban .3',
  'charity-hospitals': 'metric.urban -.6, metric.admin -.3', 'folk-medicine': 'metric.schooling -.6', 'public-health': 'metric.urban .3', alms: 'metric.urban -.5, metric.admin -.3', 'kin-care': 'metric.urban -.6', 'poor-relief': 'metric.industry -.3', 'social-insurance': 'metric.industry .4',
  'land-tax': 'metric.industry -.7', 'tribute-tax': 'metric.admin -.6', 'feudal-dues': 'metric.central -.5', 'tax-farming': 'metric.admin -.6', 'income-tax': 'metric.admin .4, metric.industry .2', barter: 'metric.commerce -.7', coinage: 'metric.commerce -.5', 'bank-notes': 'metric.comms -.6', 'metal-standard': 'metric.comms -.3',
  'guild-labor': 'metric.industry -.8', serfdom: 'metric.commerce -.5, metric.industry -.5', slavery: 'metric.industry -.5, metric.mobility -.5', 'household-officials': 'metric.admin -.7', 'annual-magistrates': 'metric.admin -.4', 'examination-service': 'metric.industry -.4', rumour: 'metric.comms -.7', heralds: 'metric.media -.6, metric.literacy -.4',
  custom: 'metric.admin -.6', 'royal-edicts': 'metric.mobility -.5', moneylenders: 'metric.commerce -.6', 'tribal-levy': 'metric.central -.6', 'knight-service': 'metric.central -.6', 'standing-army': 'metric.industry -.3', 'communal-land': 'metric.commerce -.6', fiefs: 'metric.central -.6', estates: 'metric.mobility -1, metric.literacy -1', 'legal-equality': 'metric.mobility .6, metric.literacy .6', 'citizen-slave': 'metric.mobility -.6',
  'no-franchise': 'metric.literacy -1, metric.urban -.6', 'property-franchise': 'metric.commerce .3', 'citizen-franchise': 'metric.urban .3', 'universal-franchise': 'metric.literacy .7, metric.urban .5', 'rights-charter': 'metric.literacy .3', 'free-press': 'metric.literacy .3',
})) institutions.find((i) => i.id === id)!.fit = terms(fit)
const actors: ActorEntry[] = [['clan', 75], ['house', 65], ['faction', 40], ['order', 80], ['estate', 55], ['clique', 50], ['party', 70], ['company', 85], ['community', 30]].map(([id, cohesion]) => ({ id: String(id), cohesion: Number(cohesion) }))
const body = (id: Id, actor: Id, selection: BodyEntry['selection'], term: number, lawmaking: BodyEntry['lawmaking']): BodyEntry => ({ id, actor, selection, term, lawmaking })
const bodies: BodyEntry[] = [
  body('tribal-meeting', 'clan', 'acclamation', 0, 'consent'), body('popular-assembly', 'faction', 'lot', 1, 'binding'), body('senate', 'faction', 'appointment', 0, 'consent'),
  body('noble-council', 'house', 'hereditary', 0, 'consent'), body('estates-general', 'estate', 'estates', 0, 'consent'), body('synod', 'order', 'appointment', 0, 'binding'),
  body('court-council', 'clique', 'appointment', 0, 'advisory'), body('propertied-parliament', 'party', 'property', 7, 'binding'), body('elected-parliament', 'party', 'universal', 4, 'binding'),
  body('party-congress', 'party', 'appointment', 5, 'consent'), body('shareholder-board', 'company', 'shares', 1, 'binding'), body('network-assembly', 'community', 'algorithm', 1, 'binding'),
]
const gov = (id: Id, system: GovernmentEntry['system'], bodyId: Id, head: GovernmentEntry['head'], requires: string, set: string, effects = ''): GovernmentEntry =>
  ({ id, system, body: bodyId, head, ...when(requires), institutions: ids(set), ...fx(effects) })
const governments: GovernmentEntry[] = [
  gov('tribal-council', 'collective', 'tribal-meeting', 'acclamation', '', 'no-franchise', 'central -.3 legitimacy .1'),
  gov('citizen-assembly', 'collective', 'popular-assembly', 'lot', 'writing', 'citizen-franchise', 'legitimacy .2'),
  gov('senatorial-republic', 'presidential', 'senate', 'acclamation', 'writing', 'citizen-franchise annual-magistrates', 'admin .1'),
  gov('noble-rule', 'collective', 'noble-council', 'hereditary', '', 'no-franchise', 'inequality .2 central -.2'),
  gov('feudal-monarchy', 'monarchy', 'noble-council', 'hereditary', 'ironworking', 'no-franchise vassal-rule', 'central -.3'),
  gov('estates-monarchy', 'monarchy', 'estates-general', 'hereditary', 'writing guildcraft', 'no-franchise', 'legitimacy .1'),
  gov('clerical-rule', 'collective', 'synod', 'appointment', 'writing', 'no-franchise church-authority', 'legitimacy .2 information .2'),
  gov('bureaucratic-empire', 'monarchy', 'court-council', 'hereditary', 'paper', 'no-franchise examination-service', 'admin .2 central .4'),
  gov('royal-absolutism', 'monarchy', 'court-council', 'hereditary', 'gunpowder', 'no-franchise royal-edicts', 'central .4'),
  gov('constitutional-monarchy', 'monarchy', 'propertied-parliament', 'hereditary', 'printing', 'property-franchise constitution', 'legitimacy .2'),
  gov('party-republic', 'parliamentary', 'propertied-parliament', 'property', 'printing', 'property-franchise constitution', 'mobility .1'),
  gov('parliamentary-democracy', 'parliamentary', 'elected-parliament', 'universal', 'mass-schooling i:legal-equality', 'universal-franchise constitution', 'legitimacy .2'),
  gov('presidential-democracy', 'presidential', 'elected-parliament', 'universal', 'mass-schooling i:legal-equality', 'universal-franchise constitution', 'legitimacy .2'),
  gov('one-party-state', 'presidential', 'party-congress', 'acclamation', 'mass-schooling rotary-press|radio', 'no-franchise', 'central .5 information .4'),
  gov('company-state', 'collective', 'shareholder-board', 'shares', 'private-networks m:capital>70', 'stake-franchise contract-law', 'capital .4 central -.2 inequality .2'),
  gov('network-democracy', 'collective', 'network-assembly', 'algorithm', 'digital-ledger', 'universal-franchise', 'information -.2 admin .1'),
]

// ----- society -----
const share = (id: Id, requires: string, share: string, likes = '', dislikes = ''): ClassEntry => ({ id, ...when(requires), share: terms(share), likes: ids(likes), dislikes: ids(dislikes) })
const classes: ClassEntry[] = [
  share('kinsfolk', 'm:urban<25', '.6, metric.central -1.5', 'communal-land kinship', 'slavery land-tax'),
  share('citizens', 'i:citizen-slave|i:citizen-franchise m:industry<40', '.4, metric.urban .8', 'citizen-franchise written-law', 'no-franchise'),
  share('slaves', 'i:slavery', '.2, metric.inequality 1', '', 'slavery citizen-slave'),
  share('peasants', 'm:industry<70', '1.2, metric.industry -2, metric.urban -1.5', 'freehold legal-equality', 'feudal-dues serfdom tax-farming'),
  share('serfs', 'i:serfdom', '1.1, metric.urban -1', '', 'serfdom feudal-dues fiefs'),
  share('nobles', 'i:estates|i:fiefs|i:citizen-slave', '-1.6, metric.inequality .5', 'estates fiefs serfdom', 'legal-equality income-tax universal-franchise'),
  share('clergy', 'i:church-authority|i:civic-cult|i:religious-law', '-1.8', 'church-authority temple-schools', 'secular-state'),
  share('artisans', 'm:automation<50', '-.3, metric.commerce .6, metric.automation -1', 'guild-labor', 'platform-work'),
  share('burghers', 'minting m:industry<60', '-.8, metric.commerce 1.2', 'freehold bank-notes property-franchise legal-equality', 'estates fiefs'),
  share('owners', 'joint-stock', '-1.6, metric.capital .8', 'private-capital property-franchise', 'state-ownership income-tax trade-unions'),
  share('workers', 'textile-machines|steam-engine', '.3, metric.industry 1.6, metric.automation -.8', 'labor-code trade-unions universal-franchise social-insurance legal-equality', 'platform-work property-franchise estates citizen-slave no-franchise'),
  share('salaried', 'mass-schooling', '.2, metric.schooling 1.2, metric.urban .8', 'merit-service compulsory-school rights-charter legal-equality', 'estates stake-franchise citizen-slave slavery church-authority'),
  share('contractors', 'internet', '-.6, metric.automation 1.4, metric.labor -.8', 'basic-income labor-code', 'platform-work credit-rank'),
  share('executives', 'private-networks', '-1.8, metric.capital .8', 'contract-law data-property stake-franchise', 'antitrust data-levy'),
]
const group = (id: Id, requires: string, influence: string, stance: string, likes = '', dislikes = ''): GroupEntry => ({ id, ...when(requires), influence: terms(influence), stance: terms(stance), likes: ids(likes), dislikes: ids(dislikes) })
const groups: GroupEntry[] = [
  group('elders', 'm:urban<30', '.4, metric.central -1.2, metric.literacy -.6', 'metric.legitimacy .5', 'communal-land custom', 'written-law'),
  group('aristocrats', '', '.3, metric.industry -1.3, metric.inequality .8, institution.estates .6, institution.fiefs .5', 'metric.inequality .5, metric.mobility -.6', 'estates fiefs serfdom no-franchise', 'legal-equality universal-franchise income-tax'),
  group('clerics', '', '-.1, metric.literacy -.5, institution.church-authority 1', 'metric.legitimacy .4', 'church-authority religious-law temple-schools', 'secular-state toleration'),
  group('merchants', 'sailing|minting', '-.3, metric.commerce 1.2, metric.industry -.4', 'metric.commerce .6, metric.unrest -.6', 'coinage bank-notes property-franchise legal-equality', 'barter state-ownership estates'),
  group('officials', 'writing', '-.1, metric.admin 1, metric.central .5', 'metric.central .6, metric.unrest -.4', 'merit-service examination-service', 'sold-offices contract-law'),
  group('commanders', '', '.1, metric.unrest .8, metric.central .2', 'metric.legitimacy .4', 'standing-army conscription', 'private-security'),
  group('industrialists', 'steam-engine|textile-machines', '-.2, metric.industry 1, metric.capital .8', 'metric.commerce .5, metric.labor -.7', 'private-capital property-franchise legal-equality', 'labor-code state-ownership antitrust estates fiefs'),
  group('unions', 'i:wage-labor|i:labor-code|i:platform-work m:industry>25', '-.5, metric.labor 1.4', 'metric.inequality -.9, metric.automation -.3', 'labor-code trade-unions universal-franchise social-insurance', 'platform-work property-franchise'),
  group('engineers', 'scientific-method', '-.7, metric.schooling .8, metric.industry .6, tech.mechanical-computing .6', 'metric.schooling .6, metric.mobility .5', 'patent-office merit-service compulsory-school legal-equality', 'estates sold-offices church-authority'),
  group('publishers', 'printing', '-.8, metric.media 1.1', 'metric.information -.6', 'free-press open-network toleration', 'licensed-print state-broadcast church-authority'),
  group('conglomerates', 'steelmaking', '-1, metric.capital 1.8, metric.information .8', 'metric.capital .6, metric.central -.4', 'contract-law data-property private-security platform-feeds', 'antitrust state-ownership data-levy'),
  group('net-activists', 'internet', '-1, metric.comms .7, metric.information .5', 'metric.surveillance -.9, metric.information -.6', 'open-network rights-charter', 'surveillance-act platform-feeds credit-rank'),
]

// ----- economy -----
const econ = (id: Id, requires: string, f: string, growth: number, agri: number, manuf: number, services: number): EconomyEntry => ({ id, ...when(requires), fit: terms(f), growth, sectors: { agri, manuf, services } })
const economies: EconomyEntry[] = [
  econ('subsistence', '', '0, metric.commerce -1.2, metric.urban -.8, metric.central -.8', 0, 80, 5, 15),
  econ('agrarian', 'irrigation|heavy-plough', '1.2, metric.industry -1.2, metric.commerce -.4, metric.central .3', 0.1, 70, 8, 22),
  econ('feudal-economy', '', '.3, metric.industry -1, institution.fiefs 1, institution.serfdom .8, institution.feudal-dues .5', 0.1, 75, 7, 18),
  econ('commercial', 'minting', '.8, metric.commerce 2, metric.industry -1', 0.3, 50, 15, 35),
  econ('industrial', 'steam-engine|textile-machines', '1.5, metric.industry 1.6, power.steam .8, tech.assembly-line -.5', 1, 25, 40, 35),
  econ('mass-production', 'assembly-line', '1.9, metric.industry 1.6, metric.labor .5, power.combustion .6, metric.automation -.4', 1.8, 10, 42, 48),
  econ('service-economy', 'computer|television', '2, metric.urban .8, metric.schooling .6, metric.automation .2', 1.6, 3, 25, 72),
  econ('automated-economy', 'robotics machine-learning', '1.5, metric.automation 2.2, power.compute .8', 1.8, 2, 22, 76),
  econ('abundance', 'general-automation fusion', '2.4, metric.automation 1.6, metric.inequality -1', 2.5, 1, 15, 84),
]
const gate: Record<Id, string> = {
  coal: 'coke-iron|steam-engine', oil: 'oil-refining', gas: 'oil-refining', iron: 'ironworking', steel: 'steelmaking', metals: 'bronze', rare: 'microchip', power: 'electricity', chemicals: 'chemistry',
  fertilizer: 'synthetic-fertilizer', machinery: 'steam-engine|textile-machines', vehicles: 'combustion-engine|steam-carriage', chips: 'microchip', electronics: 'radio|telephone', medicine: 'vaccination', consumer: 'guildcraft', arms: 'bronze',
}
const old = { elasticity: 0.5, loss: 0.01 }
const goods: GoodEntry[] = [
  ...defaultGoods.map(({ name: _, ...g }) => ({ ...g, ...when(gate[g.id]) })),
  { id: 'timber', final: 2, source: 'agri', bulk: 1.3, tradable: 0.5, strategic: true, ...old, ...when('!steelmaking') },
  { id: 'horses', final: 1, source: 'agri', bulk: 0.8, tradable: 0.6, strategic: true, ...old, ...when('!combustion-engine') },
  { id: 'salt', final: 1, source: 'resources', bulk: 1.1, tradable: 0.7, essential: true, ...old, ...when('!chemistry') },
  { id: 'cloth', final: 5, source: 'manuf', bulk: 0.6, tradable: 0.8, ...old, ...when('!assembly-line') },
  { id: 'luxuries', final: 2, source: 'agri', bulk: 0.3, tradable: 1, elasticity: 1.4, loss: 0.01, ...when('sailing !assembly-line') },
  { id: 'data', final: 4, source: 'tech', bulk: 0.1, tradable: 0.9, strategic: true, specific: 0.8, elasticity: 0.5, loss: 0, ...when('private-networks') },
]
const now = defaultInputs
const way = (id: Id, good: Id, output: number, labor: number, requires = '', inputs: Record<Id, number> = {}, power?: Id): MethodEntry => ({ id, good, output, labor, ...when(requires), inputs, ...(power ? { power } : {}) })
const methods: MethodEntry[] = [
  way('hand-farming', 'crops', 0.1, 14), way('ox-farming', 'crops', 0.16, 9, 'heavy-plough|irrigation', { horses: 0.03 }), way('steam-farming', 'crops', 0.35, 4.5, 'precision-steam', { machinery: 0.06, coal: 0.05 }, 'steam'), way('engine-farming', 'crops', 0.6, 2.2, 'combustion-engine', { machinery: 0.05, oil: 0.05 }, 'combustion'), way('chemical-farming', 'crops', 1, 1, 'synthetic-fertilizer combustion-engine', now.crops),
  way('home-cooking', 'food', 0.15, 8, '', { crops: 0.5 }), way('mill-bread', 'food', 0.25, 5, 'watermill|windmill', { crops: 0.45 }), way('canning', 'food', 0.6, 2.2, 'chemistry steam-engine', { crops: 0.4, metals: 0.03 }), way('food-industry', 'food', 1, 1, 'electricity assembly-line', now.food),
  way('hand-weaving', 'cloth', 0.3, 5), way('powered-looms', 'cloth', 1, 1, 'textile-machines', { machinery: 0.04 }),
  way('felling', 'timber', 1, 1), way('breeding', 'horses', 1, 1, '', { crops: 0.2 }), way('salt-pans', 'salt', 1, 1), way('plantations', 'luxuries', 1, 1, 'sailing'),
  way('pit-mining', 'coal', 0.5, 2.5, 'coke-iron|steam-engine', { timber: 0.03 }), way('machine-mining', 'coal', 1, 1, 'electricity', now.coal),
  way('bloomery', 'iron', 0.25, 5, 'ironworking', { timber: 0.3 }), way('blast-furnace', 'iron', 1, 1, 'coke-iron', now.iron), way('bessemer', 'steel', 1, 1, 'steelmaking', now.steel), way('smelting', 'metals', 0.3, 4, 'bronze', { timber: 0.2 }), way('electrolysis', 'metals', 1, 1, 'electricity', now.metals),
  way('drilling', 'oil', 1, 1, 'oil-refining', now.oil), way('coal-liquids', 'oil', 0.7, 1.6, 'synthetic-fuel', { coal: 0.5, machinery: 0.05 }), way('gas-wells', 'gas', 1, 1, 'oil-refining', now.gas), way('rare-mining', 'rare', 1, 1, 'microchip', now.rare),
  way('steam-dynamos', 'power', 0.6, 1.8, 'electricity', { coal: 0.35, machinery: 0.03 }, 'steam'), way('mixed-grid', 'power', 1, 1, 'electricity oil-refining', now.power), way('fusion-grid', 'power', 2.2, 0.3, 'fusion', { machinery: 0.06 }),
  way('batch-chemistry', 'chemicals', 0.4, 2.5, 'chemistry', { coal: 0.25 }), way('petrochemistry', 'chemicals', 1, 1, 'oil-refining', now.chemicals), way('ammonia', 'fertilizer', 1, 1, 'synthetic-fertilizer', now.fertilizer),
  way('workshop-machines', 'machinery', 0.35, 3.5, 'steam-engine|textile-machines', { iron: 0.25, timber: 0.05 }), way('precision-machines', 'machinery', 0.7, 1.8, 'precision-steam', { steel: 0.2, coal: 0.05 }, 'steam'), way('machine-tools', 'machinery', 1, 1, 'electricity steelmaking', now.machinery),
  way('carriage-works', 'vehicles', 0.45, 2.6, 'steam-carriage', { steel: 0.2, machinery: 0.1, coal: 0.05 }, 'steam'), way('car-assembly', 'vehicles', 1, 1, 'combustion-engine assembly-line', now.vehicles), way('craft-cars', 'vehicles', 0.4, 3, 'combustion-engine', { steel: 0.16, machinery: 0.08 }),
  way('chip-fabs', 'chips', 1, 1, 'microchip', now.chips), way('valve-works', 'electronics', 0.4, 2.5, 'radio|telephone', { metals: 0.1, machinery: 0.05 }), way('circuit-works', 'electronics', 1, 1, 'microchip', now.electronics),
  way('apothecaries', 'medicine', 0.3, 3, 'vaccination'), way('pharma', 'medicine', 1, 1, 'antibiotics', now.medicine), way('gene-clinics', 'medicine', 1.6, 0.7, 'gene-medicine', { chemicals: 0.15, data: 0.05 }),
  way('craft-goods', 'consumer', 0.15, 7, 'guildcraft', { metals: 0.06, timber: 0.06 }), way('factory-goods', 'consumer', 0.4, 2.8, 'steam-engine', { iron: 0.08, coal: 0.06 }, 'steam'), way('mass-goods', 'consumer', 0.8, 1.3, 'assembly-line', now.consumer), way('globalised-goods', 'consumer', 1, 1, 'assembly-line container-shipping', now.consumer), way('robot-goods', 'consumer', 1.5, 0.3, 'general-automation|synthetic-staff', { chips: 0.06, power: 0.05 }, 'compute'),
  way('smithies', 'arms', 0.2, 5, 'bronze', { metals: 0.15, timber: 0.05 }), way('arsenals', 'arms', 0.5, 2.5, 'coke-iron gunpowder', { iron: 0.2 }), way('arms-industry', 'arms', 1, 1, 'assembly-line', now.arms),
  way('personal-service', 'services', 0.25, 4), way('clerks', 'services', 0.45, 2.4, 'postal-service printing'), way('offices', 'services', 0.7, 1.5, 'telephone'), way('engine-offices', 'services', 0.65, 1.5, 'mechanical-computing', { machinery: 0.03 }, 'steam'), way('networked-services', 'services', 1, 1, 'computer', now.services), way('agent-services', 'services', 1.5, 0.35, 'general-automation|synthetic-staff', { power: 0.04, chips: 0.02 }, 'compute'),
  way('data-harvest', 'data', 1, 1, 'private-networks', { power: 0.1, electronics: 0.05 }),
]

// ----- periods, paths and screens -----
const marks = (w: number, list: string) => list.split(' ').map((t) => `tech.${t} ${w}`).join(', ')
const era = (id: Id, calendar: Id, step: EraEntry['step'], f: string): EraEntry => ({ id, calendar, step, fit: terms(f), terms: {} })
const eras: EraEntry[] = [
  era('ancient', 'common', 'season', '1'),
  era('medieval', 'common', 'season', `.2, ${marks(0.5, 'heavy-plough watermill stirrup universities compass')}`),
  era('early', 'common', 'season', `.2, ${marks(0.6, 'printing gunpowder ocean-ships scientific-method joint-stock double-entry')}`),
  era('modern', 'common', 'month', `.2, ${marks(0.75, 'steam-engine railways telegraph steelmaking mass-schooling textile-machines')}`),
  era('contemporary', 'common', 'month', `.2, ${marks(0.9, 'electricity combustion-engine radio antibiotics computer internet')}`),
  era('future', 'common', 'month', `.2, tech.machine-learning .6, ${marks(1.8, 'general-automation fusion gene-medicine digital-ledger')}`),
]
const paths: PathEntry[] = [
  { id: 'industrial-society', kind: 'historical', ...when('steam-engine|textile-machines'), score: terms('-1.5, metric.industry 2, metric.urban 1, metric.automation -.5'), effects: { urban: 0.2, labor: 0.2 }, rivalries: [{ id: 'capital-labor', a: 'industrialists', b: 'unions', driver: terms('-1, metric.inequality 1.6, metric.labor .8') }] },
  { id: 'information-society', kind: 'historical', ...when('internet'), score: terms('-1, metric.comms 1, metric.media .8, power.compute 1'), effects: { comms: 0.2 }, rivalries: [{ id: 'press-power', a: 'publishers', b: 'conglomerates', driver: terms('-1, metric.information 1.5') }] },
  { id: 'steampunk', kind: 'fictional', ...when('steam-engine steelmaking'), score: terms('-4.5, power.steam 3.6, metric.industry .8, tech.precision-steam .9, tech.mechanical-computing .9, tech.steam-carriage .5, tech.airship-fleet .5, tech.computer -2'), effects: { industry: 0.4, transport: 0.3, labor: 0.3, inequality: 0.2 },
    rivalries: [{ id: 'engineer-noble', a: 'engineers', b: 'aristocrats', driver: terms('-.6, metric.schooling .8, metric.mobility -.8, institution.estates .8') }, { id: 'mill-strike', a: 'industrialists', b: 'unions', driver: terms('-.6, metric.inequality 1.5, metric.labor .8') }] },
  { id: 'dieselpunk', kind: 'fictional', ...when('combustion-engine assembly-line'), score: terms('-4.2, power.combustion 3.6, metric.industry .8, metric.media .6, metric.capital .8, metric.central .6, tech.heavy-diesel .9, tech.synthetic-fuel .7, tech.mass-loudspeakers .7, tech.diesel-electric-works 1.6, tech.internet -2'), effects: { capital: 0.4, central: 0.4, media: 0.3, information: 0.3 },
    rivalries: [{ id: 'state-trust', a: 'officials', b: 'conglomerates', driver: terms('-.8, metric.capital 1.2, metric.central .8') }, { id: 'plant-strike', a: 'conglomerates', b: 'unions', driver: terms('-.8, metric.inequality 1.4, metric.labor .8') }] },
  { id: 'cyberpunk', kind: 'fictional', ...when('internet'), score: terms('-3.8, metric.capital 2, metric.information 1.8, metric.automation 1, metric.surveillance .8, power.compute 2, tech.private-networks .8, tech.synthetic-staff .6, institution.antitrust -.6, institution.rights-charter -.5'), effects: { inequality: 0.4, surveillance: 0.4, information: 0.4, central: -0.3 },
    rivalries: [{ id: 'state-company', a: 'officials', b: 'conglomerates', driver: terms('-.6, metric.capital 1.4, metric.central .6') }, { id: 'data-rights', a: 'net-activists', b: 'conglomerates', driver: terms('-.6, metric.information 1.2, metric.surveillance 1') }] },
]
const features: FeatureEntry[] = [
  ['elections', 'i:citizen-franchise|i:property-franchise|i:universal-franchise|i:stake-franchise'], ['campaigning', 'i:citizen-franchise|i:property-franchise|i:universal-franchise'], ['referendum', 'i:citizen-franchise|i:universal-franchise'],
  ['polls', 'survey-sampling'], ['press', 'printing'], ['constitution', 'i:constitution|i:rights-charter|i:contract-law'], ['courts', 'writing'],
  ['economic-zones', 'joint-stock'],
  // Issues that only make sense once something exists. The id is "issue-" and the id in js/features/issue-list.js.
  ['issue-prices', 'minting'], ['issue-layoffs', 'i:wage-labor|i:labor-code|i:managed-automation'], ['issue-fuel', 'oil-refining'], ['issue-minwage', 'i:labor-code|i:trade-unions|i:factory-acts'], ['issue-pension', 'i:social-insurance|i:basic-income'],
  ['issue-platform', 'internet'], ['issue-robots', 'robotics'], ['issue-broke', 'banking'], ['issue-clinic', 'vaccination'], ['issue-tuition', 'universities'], ['issue-births', 'antibiotics'], ['issue-textbook', 'mass-schooling'], ['issue-climate', 'satellites'],
  ['issue-power', 'electricity|steam-engine'], ['issue-press', 'printing'], ['issue-spying', 'printing'], ['issue-strike', 'i:wage-labor|i:labor-code|i:platform-work'], ['issue-ruling', 'i:constitution|i:rights-charter|i:contract-law'],
].map(([id, r]) => ({ id, ...when(r) }))
const unit = (id: Id, branch: UnitEntry['branch'], requires: string, [men, gear, attack, defense, speed, supply]: number[], more: Partial<UnitEntry> = {}): UnitEntry => ({ id, branch, ...when(requires), men, gear, attack, defense, speed, supply, arms: 'arms', ...more })
const units: UnitEntry[] = [
  unit('warband', 'land', '', [1, 0.05, 0.05, 0.05, 0.6, 0.3]), unit('spearmen', 'land', 'bronze', [1, 0.1, 0.08, 0.12, 0.5, 0.4]), unit('heavy-foot', 'land', 'ironworking', [1, 0.15, 0.14, 0.16, 0.5, 0.45]), unit('horsemen', 'land', '', [0.3, 0.2, 0.14, 0.06, 1, 0.7], { fuel: { horses: 0.05 } }),
  unit('galleys', 'sea', 'sailing', [0.6, 0.3, 0.1, 0.08, 0.5, 0.5]), unit('siege-train', 'land', 'siegecraft', [0.4, 0.4, 0.2, 0.05, 0.3, 0.6]), unit('knights', 'land', 'stirrup', [0.2, 0.4, 0.28, 0.15, 0.9, 0.9], { fuel: { horses: 0.08 } }),
  unit('musketeers', 'land', 'gunpowder', [1, 0.3, 0.3, 0.25, 0.5, 0.6]), unit('cannon', 'land', 'gunpowder', [0.3, 0.6, 0.45, 0.15, 0.35, 0.9]), unit('ships-of-line', 'sea', 'gunpowder ocean-ships', [0.5, 0.8, 0.3, 0.3, 0.6, 0.7]),
  unit('riflemen', 'land', 'rifling', [1, 0.5, 0.5, 0.55, 0.55, 0.75]), unit('ironclads', 'sea', 'steam-engine coke-iron', [0.4, 1.2, 0.6, 0.7, 0.8, 1], { fuel: { coal: 0.1 } }),
  unit('infantry', 'land', 'assembly-line rifling', [1, 1, 1, 1, 1, 1]), unit('armoured', 'land', 'armour', [0.5, 3, 2.4, 1.6, 1.8, 2.2], { fuel: { oil: 0.12 } }), unit('artillery', 'land', 'assembly-line steelmaking', [0.6, 1.8, 2, 0.6, 0.8, 1.6]),
  unit('fighters', 'air', 'aviation', [0.1, 3, 1.6, 1.6, 4, 2], { fuel: { oil: 0.15 }, range: 2 }), unit('destroyers', 'sea', 'combustion-engine radio', [0.3, 3, 1.6, 1.4, 1.4, 1.8], { fuel: { oil: 0.12 } }), unit('drones', 'air', 'machine-learning', [0.03, 1.5, 1.3, 0.5, 3, 0.8], { range: 1.5 }),
  unit('steam-armour', 'land', 'precision-steam rifling', [0.5, 2, 1.3, 1.4, 0.8, 2], { fuel: { coal: 0.15 }, fictional: true }), unit('airships', 'air', 'airship-fleet', [0.3, 2, 0.9, 0.5, 1.5, 1.6], { fuel: { coal: 0.1 }, range: 3, fictional: true }), unit('land-battleships', 'land', 'land-battleship', [0.8, 7, 4, 4, 0.7, 5], { fuel: { oil: 0.3 }, fictional: true }), unit('company-troops', 'land', 'neural-link', [0.3, 3, 2.2, 1.8, 1.4, 1.2], { fictional: true }),
]
const starts: StartEntry[] = [
  { id: 'ancient', era: 'ancient', government: 'senatorial-republic', techs: ids('writing irrigation ironworking roads sailing masonry minting alphabet philosophy siegecraft'), institutions: ids('citizen-slave freehold slavery tribute-tax coinage private-tutors folk-medicine kin-care civic-cult citizen-militia heralds written-law moneylenders'),
    metrics: levels(18, 20, 15, 8, 8, 5, 15, 15, 5, 22, 10, 3, 2, 5, 30, 5, 70, 55, 30), power: { muscle: 1 } },
  { id: 'medieval', era: 'medieval', government: 'feudal-monarchy', techs: ids('writing alphabet philosophy ironworking masonry heavy-plough windmill stirrup guildcraft sailing roads siegecraft minting irrigation'), institutions: ids('estates fiefs serfdom feudal-dues coinage temple-schools charity-hospitals alms church-authority knight-service heralds custom moneylenders'),
    metrics: levels(15, 12, 12, 8, 7, 6, 8, 10, 6, 18, 8, 3, 3, 4, 45, 10, 68, 55, 30), power: { muscle: 0.8, water: 0.2 } },
  { id: 'early', era: 'early', government: 'royal-absolutism', techs: ids('alphabet printing joint-stock gunpowder postal-service siegecraft heavy-plough windmill stirrup clockwork guildcraft irrigation'), institutions: ids('estates freehold wage-labor tax-farming coinage chartered-universities charity-hospitals alms church-authority sold-offices standing-army licensed-print merchant-banks'),
    metrics: levels(30, 38, 25, 18, 22, 15, 14, 20, 14, 40, 22, 12, 5, 12, 40, 15, 68, 50, 32), power: { muscle: 0.7, water: 0.3 } },
  { id: 'modern', era: 'modern', government: 'constitutional-monarchy', techs: ids('alphabet railways telegraph steelmaking vaccination sanitation mass-schooling rotary-press chemistry rifling textile-machines joint-stock postal-service irrigation heavy-plough windmill stirrup siegecraft machine-tools thermodynamics steamships gas-lighting official-statistics public-debt photography'), institutions: ids('legal-equality private-capital wage-labor excise metal-standard chartered-universities public-health poor-relief toleration merit-service conscription free-press central-bank patent-office'),
    metrics: levels(50, 55, 50, 45, 60, 40, 40, 32, 55, 60, 48, 40, 18, 25, 35, 40, 66, 52, 35), power: { muscle: 0.3, water: 0.1, steam: 0.6 } },
  { id: 'contemporary', era: 'contemporary', government: 'presidential-democracy', techs: ids('alphabet internet robotics satellites container-shipping antibiotics synthetic-fertilizer armour survey-sampling television nuclear-fission oil-refining railways rotary-press sanitation textile-machines joint-stock postal-service solar-grid machine-learning irrigation heavy-plough windmill stirrup siegecraft'), institutions: ids('legal-equality private-capital labor-code income-tax fiat-money compulsory-school universal-care social-insurance secular-state merit-service professional-force open-network central-bank trade-unions patent-office antitrust'),
    metrics: levels(78, 65, 80, 85, 95, 78, 80, 58, 55, 82, 60, 82, 48, 45, 50, 45, 45, 52, 30), power: { combustion: 0.35, electricity: 0.4, compute: 0.25 } },
  { id: 'future', era: 'future', government: 'network-democracy', alternate: true, techs: ids('alphabet general-automation fusion gene-medicine orbital-industry digital-ledger autonomous-weapons container-shipping synthetic-fertilizer survey-sampling television railways rotary-press sanitation textile-machines joint-stock postal-service solar-grid irrigation heavy-plough windmill stirrup siegecraft'), institutions: ids('legal-equality private-capital managed-automation data-levy digital-money compulsory-school universal-care basic-income secular-state algorithmic-offices professional-force open-network central-bank rights-charter'),
    metrics: levels(80, 62, 90, 95, 96, 88, 84, 55, 62, 88, 62, 88, 85, 55, 50, 30, 42, 56, 25), power: { electricity: 0.45, compute: 0.55 } },
]
export const base: Pack = {
  format: 'hemicycle-era@1', id: 'base',
  calendars: [{ id: 'common' }, { id: 'even', config: { months: Array.from({ length: 12 }, () => ({ days: 30 })), leap: null, hours: 24, minutes: 60, week: 6 } }],
  eras, actors, bodies, governments, institutions, economies, goods, methods, powers, classes, groups, techs: network(techs), paths, features, units, starts,
  references: [
    { id: 'acemoglu2020', entry: 'Acemoglu, D., & Restrepo, P. (2020). Robots and jobs: Evidence from US labor markets.', journal: 'Journal of Political Economy, 128', pages: '(6), 2188–2244.', doi: '10.1086/705716' },
    { id: 'arthur1989', entry: 'Arthur, W. B. (1989). Competing technologies, increasing returns, and lock-in by historical events.', journal: 'The Economic Journal, 99', pages: '(394), 116–131.', doi: '10.2307/2234208' },
    { id: 'caprettini2020', entry: 'Caprettini, B., & Voth, H.-J. (2020). Rage against the machines: Labor-saving technology and unrest in industrializing England.', journal: 'American Economic Review: Insights, 2', pages: '(3), 305–320.', doi: '10.1257/aeri.20190385' },
    { id: 'comin2010', entry: 'Comin, D., & Hobijn, B. (2010). An exploration of technology diffusion.', journal: 'American Economic Review, 100', pages: '(5), 2031–2059.', doi: '10.1257/aer.100.5.2031' },
    { id: 'squicciarini2015', entry: 'Squicciarini, M. P., & Voigtländer, N. (2015). Human capital and industrialization: Evidence from the Age of Enlightenment.', journal: 'The Quarterly Journal of Economics, 130', pages: '(4), 1825–1883.', doi: '10.1093/qje/qjv025' },
    ...technologySources,
  ],
}
