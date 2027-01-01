// Official alternate-history content for technology. It is creative content, kept
// apart from the engine and from what players write. Every entry carries the same
// content id, and DLC access decides whether it is used. Until the catalogue of
// the game lists that id, the content does not appear anywhere, not even as
// locked, because nobody has decided which expansion it belongs to.
import type { Condition, Effects, Id, Names, Pack, StartEntry, TechEntry } from '../eras/types'

export const ALTERNATE: Id = 'technology-alternate-history'
const n = (kr: string, en: string): Names => ({ kr, en })
const need = (t: string): Condition => ({ all: t.split(' ').map((g) => (g.includes('/') ? { any: g.split('/').map((tech) => ({ tech })) } : { tech: g })) })
const tech = (id: Id, era: Id, name: Names, cost: number, requires: string, effects: Effects, more: Partial<TechEntry>): TechEntry =>
  ({ id, era, kind: 'fictional', name, cost, requires: need(requires), effects, content: ALTERNATE, ...more })

const techs: TechEntry[] = [
  tech('alt-steam-districts', 'modern', n('구역 증기 공급망', 'District steam grid'), 11, 'precision-steam sanitation', { urban: 0.2 }, { field: 'energy', sector: 'state', power: 'steam', terrain: { energy: 0.2 }, society: { pollution: 0.2 }, carriers: ['precision-steam'] }),
  tech('alt-brass-automata', 'modern', n('황동 자동인형', 'Brass automata'), 13, 'mechanical-computing machine-tools', { automation: 0.3 }, { field: 'industry', power: 'steam', society: { jobs: -0.3 }, rivalries: [{ id: 'alt-automata', name: n('자동인형 반대 운동', 'Movement against automata'), a: 'industrialists', b: 'unions', driver: [{ on: [], w: -0.4 }, { on: ['metric.inequality'], w: 1 }] }] }),
  tech('alt-walking-engines', 'modern', n('보행 기관', 'Walking engines'), 12, 'steam-carriage precision-steam', { transport: 0.1 }, { field: 'transport', power: 'steam', terrain: { road: 0.2, tunnel: 0.4 }, risk: 0.5 }),
  tech('alt-sky-harbours', 'modern', n('공중 항구', 'Sky harbours'), 14, 'airship-fleet steelmaking', { commerce: 0.2 }, { field: 'seaair', sector: 'services', terrain: { air: 0.5 }, carriers: ['airship-fleet'] }),
  tech('alt-difference-state', 'modern', n('계산 기관 행정', 'Engine-run administration'), 15, 'mechanical-computing official-statistics', { admin: 0.3, information: 0.2 }, { field: 'administration', sector: 'state', carriers: ['mechanical-computing'] }),
  tech('alt-diesel-arcology', 'contemporary', n('디젤 탑상도시', 'Diesel tower city'), 16, 'heavy-diesel steel-structures', { urban: 0.3, central: 0.1 }, { field: 'construction', sector: 'state', power: 'combustion', terrain: { energy: -0.2 }, society: { pollution: 0.2 } }),
  tech('alt-rail-fortress', 'contemporary', n('초광궤 종단철도', 'Giant-gauge trunk line'), 15, 'heavy-diesel railways', { central: 0.2, transport: 0.2 }, { field: 'transport', sector: 'state', power: 'combustion', terrain: { rail: 0.5 }, carriers: ['railways'] }),
  tech('alt-stratoliners', 'contemporary', n('성층권 여객선', 'Stratosphere liners'), 15, 'aviation heavy-diesel', { mobility: 0.2 }, { field: 'seaair', power: 'combustion', terrain: { air: 0.5 }, risk: 0.5 }),
  tech('alt-wire-theatre', 'contemporary', n('유선 극장망', 'Wired theatre network'), 12, 'mass-loudspeakers telephone', { media: 0.3, information: 0.2 }, { field: 'communication', sector: 'state', terrain: { information: 0.2 }, society: { voice: -0.1 }, adopt: [{ on: ['institution.free-press'], w: -0.3 }] }),
  tech('alt-street-clinics', 'contemporary', n('거리 개조 시술소', 'Street augmentation clinics'), 15, 'private-networks antibiotics', { inequality: 0.2 }, { field: 'medicine', society: { life: 0.1 }, risk: 0.5 }),
  tech('alt-corporate-passports', 'contemporary', n('기업 시민증', 'Corporate passports'), 13, 'private-networks', { capital: 0.3, central: -0.2 }, { field: 'administration', sector: 'services', adopt: [{ on: ['institution.antitrust'], w: -0.5 }], rivalries: [{ id: 'alt-passports', name: n('기업 시민권 분쟁', 'Dispute over corporate citizenship'), a: 'conglomerates', b: 'officials', driver: [{ on: [], w: -0.4 }, { on: ['metric.capital'], w: 1 }] }] }),
  tech('alt-memory-market', 'future', n('기억 거래소', 'Memory exchange'), 20, 'neural-link digital-ledger', { capital: 0.2, information: 0.3 }, { field: 'future', power: 'compute', risk: 0.6 }),
  tech('alt-diesel-minds', 'contemporary', n('디젤 전산 기관', 'Diesel computing plant'), 16, 'diesel-electric-works internet', { automation: 0.3, central: 0.2 }, { field: 'computing', sector: 'state', power: 'combustion', terrain: { energy: -0.2 }, society: { pollution: 0.2 } }),
  tech('alt-steam-networks', 'contemporary', n('증기 정보망', 'Steam information network'), 14, 'pneumatic-network mechanical-computing telephone', { comms: 0.3 }, { field: 'communication', sector: 'state', power: 'steam', terrain: { information: 0.5 }, replaces: ['pneumatic-network'] }),
]
/** Starts that set period, technology, power, towns and order apart from each other. */
const starts: StartEntry[] = [
  {
    id: 'alt-engine-republic', content: ALTERNATE, era: 'modern', alternate: true, government: 'presidential-democracy', name: n('기관의 공화국', 'Republic of engines'),
    text: n('증기 기관이 계산과 행정까지 맡은 공화국입니다. 동력은 19세기에 머물렀지만 제도는 더 앞서 있습니다.', 'A republic where steam engines also do the sums and the paperwork. Its power is that of the nineteenth century, but its institutions are ahead of that.'),
    techs: 'alphabet railways telegraph steelmaking vaccination sanitation mass-schooling rotary-press chemistry rifling textile-machines joint-stock postal-service irrigation heavy-plough windmill stirrup siegecraft machine-tools thermodynamics steamships gas-lighting official-statistics public-debt precision-steam mechanical-computing pneumatic-network'.split(' '),
    institutions: 'legal-equality private-capital labor-code income-tax metal-standard compulsory-school public-health poor-relief secular-state merit-service conscription free-press central-bank trade-unions patent-office'.split(' '),
    metrics: { admin: 62, central: 55, transport: 54, comms: 52, literacy: 76, schooling: 55, urban: 50, industry: 58, commerce: 56, capital: 42, automation: 30, surveillance: 25, labor: 48, inequality: 48, legitimacy: 58 }, power: { steam: 0.9, muscle: 0.1 },
  },
  {
    id: 'alt-diesel-net', content: ALTERNATE, era: 'contemporary', alternate: true, government: 'presidential-democracy', name: n('디젤과 전산망', 'Diesel and the net'),
    text: n('무거운 디젤 산업과 기업이 쥔 전산망이 함께 자란 나라입니다. 두 길은 서로를 밀어내지 않습니다.', 'A country where heavy diesel industry and networks owned by companies have grown side by side. Neither path pushes the other out.'),
    techs: 'alphabet internet robotics satellites container-shipping antibiotics synthetic-fertilizer armour survey-sampling television oil-refining railways rotary-press sanitation textile-machines joint-stock postal-service irrigation heavy-plough windmill stirrup siegecraft heavy-diesel synthetic-fuel mass-loudspeakers private-networks diesel-electric-works machine-learning'.split(' '),
    institutions: 'legal-equality private-capital wage-labor income-tax fiat-money compulsory-school universal-care secular-state merit-service professional-force open-network central-bank patent-office'.split(' '),
    metrics: { admin: 62, central: 62, transport: 76, comms: 82, literacy: 90, schooling: 70, urban: 82, industry: 72, commerce: 66, capital: 86, media: 80, automation: 62, surveillance: 68, information: 80, labor: 40, inequality: 66, legitimacy: 48, unrest: 36 }, power: { combustion: 0.7, compute: 0.3 },
  },
]
export const alternate: Pack = { format: 'hemicycle-era@1', techs, starts }
/** Puts the official content between the built-in content and mods, if the game's catalogue lists it. Access is checked entry by entry when the packs are joined. */
export function withAlternate<T extends { id: Id; pack: unknown }>(sources: T[], listed: (content: Id) => boolean): (T | { id: Id; pack: unknown })[] {
  const at = sources.findIndex((s) => s.id === 'base')
  return at < 0 || !listed(ALTERNATE) ? sources : [...sources.slice(0, at + 1), { id: ALTERNATE, pack: alternate }, ...sources.slice(at + 1)]
}
