// The fields of every section. Validation, the maker's forms and the guide all
// read this table, so a new field is added in one place.
import { concepts, metricIds, origins, selections, slots, societyKeys, steps, systems, techFields, techSectors, terrainKeys, type Section } from './types'

export type Field =
  | { k: string; t: 'names' | 'bool' | 'cond' | 'terms' | 'effects' | 'terminology' | 'labels' | 'config' | 'reigns' | 'rivalries' | 'date' | 'metrics' | 'countries' | 'content' | 'impacts' | 'standards' | 'sources'; must?: boolean }
  | { k: string; t: 'num'; min: number; max: number; def?: number; must?: boolean }
  | { k: string; t: 'pick'; of: readonly string[]; must?: boolean }
  | { k: string; t: 'ref' | 'refs' | 'map'; to: Section; max?: number; must?: boolean }

const num = (k: string, min: number, max: number, def?: number): Field => ({ k, t: 'num', min, max, def })
const pick = (k: string, of: readonly string[], must = false): Field => ({ k, t: 'pick', of, must })
const ref = (k: string, to: Section, must = false): Field => ({ k, t: 'ref', to, must })
const refs = (k: string, to: Section): Field => ({ k, t: 'refs', to })
const f = (k: string, t: 'bool' | 'cond' | 'terms' | 'effects' | 'terminology' | 'labels' | 'config' | 'reigns' | 'rivalries' | 'date' | 'metrics' | 'countries' | 'names' | 'content' | 'impacts' | 'standards' | 'sources', must = false): Field => ({ k, t, must })
const start: Field[] = [ref('era', 'eras'), ref('government', 'governments'), refs('institutions', 'institutions'), refs('techs', 'techs'), f('metrics', 'metrics'), { k: 'power', t: 'map', to: 'powers', max: 1000 }]

/** Fields every entry has. */
export const common: Field[] = [f('name', 'names'), f('text', 'names'), f('requires', 'cond'), f('content', 'content'), f('replace', 'bool')]
export const countryFields = start
export const fields: Record<Section, Field[]> = {
  calendars: [f('config', 'config'), f('before', 'names'), f('after', 'names'), f('reigns', 'reigns')],
  eras: [ref('calendar', 'calendars'), pick('step', steps), f('fit', 'terms'), f('terms', 'terminology'), f('labels', 'labels'), refs('deny', 'features')],
  actors: [f('base', 'terms'), num('cohesion', 0, 100, 50)],
  bodies: [ref('actor', 'actors'), f('member', 'names'), pick('selection', selections, true), num('term', 0, 100, 4), num('seats', 0, 5000, 0), pick('lawmaking', ['binding', 'consent', 'advisory'])],
  governments: [pick('system', systems), ref('body', 'bodies'), pick('head', selections), refs('institutions', 'institutions'), f('effects', 'effects'), f('fit', 'terms')],
  institutions: [pick('slot', slots, true), f('effects', 'effects'), f('fit', 'terms'), num('cost', -5, 15, 0), num('months', 1, 240, 24)],
  economies: [f('fit', 'terms'), num('growth', -5, 8, 0), f('sectors', 'metrics')],
  goods: [pick('source', origins), num('final', 0, 1000, 1), num('elasticity', 0, 4, 0.5), num('bulk', 0, 4, 1), num('tradable', 0, 1, 0.9), num('loss', 0, 1, 0.002), num('specific', 0, 1, 0.5), f('storable', 'bool'), f('strategic', 'bool'), f('essential', 'bool')],
  methods: [ref('good', 'goods', true), { k: 'inputs', t: 'map', to: 'goods', max: 0.95 }, num('labor', 0, 50, 1), num('output', 0.001, 50, 1), ref('power', 'powers')],
  powers: [f('fit', 'terms'), f('fictional', 'bool')],
  classes: [f('share', 'terms'), refs('likes', 'institutions'), refs('dislikes', 'institutions')],
  groups: [f('influence', 'terms'), f('stance', 'terms'), refs('likes', 'institutions'), refs('dislikes', 'institutions')],
  techs: [
    ref('era', 'eras'), pick('field', techFields), pick('kind', ['historical', 'projected', 'fictional']), pick('nature', ['basic', 'applied']), num('cost', 0.1, 500, 10), num('risk', 0, 1, 0.3), f('speed', 'terms'), f('effects', 'effects'), f('impacts', 'impacts'), f('society', 'effects'), f('terrain', 'effects'), ref('power', 'powers'),
    pick('sector', techSectors), num('diffusion', 0.1, 5, 1), f('adopt', 'terms'), refs('carriers', 'techs'), refs('replaces', 'techs'), f('standards', 'standards'), f('rivalries', 'rivalries'), refs('assumed', 'techs'), f('sources', 'sources'),
  ],
  paths: [pick('kind', ['historical', 'fictional'], true), f('score', 'terms', true), f('effects', 'effects'), f('rivalries', 'rivalries'), f('terms', 'terminology')],
  features: [],
  units: [pick('branch', ['land', 'sea', 'air'], true), num('men', 0, 10, 1), num('gear', 0, 50, 1), num('attack', 0, 100, 1), num('defense', 0, 100, 1), num('speed', 0, 50, 1), num('supply', 0, 50, 1), { k: 'fuel', t: 'map', to: 'goods', max: 100 }, ref('arms', 'goods'), num('range', 0, 50, 0), f('fictional', 'bool')],
  starts: [f('date', 'date'), f('auto', 'bool'), f('alternate', 'bool'), ...start, ref('actor', 'actors'), f('countries', 'countries')],
}
/** Sources a term may name besides metrics and policies. */
export const sourceSections: Record<string, Section> = { power: 'powers', tech: 'techs', institution: 'institutions', government: 'governments', path: 'paths', group: 'groups' }
/** Condition key → where its id must exist. */
export const conditionSections: Record<string, Section> = { tech: 'techs', institution: 'institutions', government: 'governments', era: 'eras', economy: 'economies', path: 'paths', power: 'powers', group: 'groups' }
export const conceptIds = concepts
export const sectorIds = ['agri', 'manuf', 'services', 'information'] as const
export const mapKeys = (k: string): readonly string[] => (k === 'sectors' ? sectorIds : k === 'terrain' ? terrainKeys : k === 'society' ? societyKeys : metricIds)
