// The built-in technology network: what each technology belongs to, what it
// changes and what it competes with. Names are in lang/ under era.b.techs.<id>.
// Every size is a design value. Where studies exist for the direction of an
// effect they are named in `src`; their estimates are not used as such.
//
// One line per technology, parts separated by |
//   id | field | cost | requires | effects on the state | more
// `more` is a list separated by ; :
//   basic          basic research               st:state      who uses it first
//   te:road .3     terrain and resources        so:life .1    population
//   ca:a b         spread limited by            rp:a b        replaces
//   as:a b         taken as known with these    sd:a,b        competing standards
//   ad:terms       institutions and its spread  risk:.5       setbacks    pw:power source
//   im:metric source source w @ref, …           effects that depend on the country
//   ri:id a b terms                             dispute while it spreads
//   src:a b        studies behind the directions
import type { Effects, Id, Impact, Metric, Rivalry, SocietyKey, TechEntry, TechField, TechSector, Term, TerrainKey } from '../eras/types'

const words = (t = '') => t.split(/\s+/).filter(Boolean)
const terms = (t: string): Term[] => t.split(',').map((x) => words(x)).filter((p) => p.length).map((p) => ({ on: p.slice(0, -1), w: Number(p.at(-1)) }))
const table = <K extends string>(t: string) => Object.fromEntries(t.split(',').map((x) => words(x)).map(([k, v]) => [k, Number(v)])) as Partial<Record<K, number>>
const sectorOf: Record<TechField, TechSector> = {
  agriculture: 'agri', industry: 'manuf', energy: 'manuf', transport: 'services', construction: 'services', medicine: 'services', education: 'services', administration: 'state',
  finance: 'services', communication: 'services', military: 'state', seaair: 'services', space: 'state', computing: 'services', environment: 'state', future: 'manuf',
}
function more(field: TechField, text = ''): Partial<TechEntry> {
  const out: Partial<TechEntry> = { field, sector: sectorOf[field] }
  for (const part of text.split(';').filter(Boolean)) {
    const at = part.indexOf(':'), k = at < 0 ? part : part.slice(0, at), v = part.slice(at + 1)
    if (k === 'basic') out.nature = 'basic'
    else if (k === 'st') out.sector = v as TechSector
    else if (k === 'te') out.terrain = table<TerrainKey>(v)
    else if (k === 'so') out.society = table<SocietyKey>(v)
    else if (k === 'ca') out.carriers = words(v)
    else if (k === 'rp') out.replaces = words(v)
    else if (k === 'as') out.assumed = words(v)
    else if (k === 'sd') out.standards = v.split(',').map((id) => ({ id }))
    else if (k === 'ad') out.adopt = terms(v)
    else if (k === 'risk') out.risk = Number(v)
    else if (k === 'pw') out.power = v
    else if (k === 'src') out.sources = words(v)
    else if (k === 'ri') {
      const [id, a, b, ...rest] = words(v)
      ;(out.rivalries ??= []).push({ id, a, b, driver: terms(rest.join(' ')) } satisfies Rivalry)
    } else if (k === 'im') out.impacts = v.split(',').map((x): Impact => {
      const p = words(x), ref = p.find((w) => w[0] === '@')?.slice(1), rest = p.filter((w) => w[0] !== '@')
      return { metric: rest[0] as Metric, terms: [{ on: rest.slice(1, -1), w: Number(rest.at(-1)), ...(ref ? { basis: 'evidence' as const, ref } : {}) }] }
    })
    else throw Error(`technology catalog: ${part}`)
  }
  return out
}
const effects = (t = ''): { effects?: Effects } => { const p = words(t); return p.length ? { effects: Object.fromEntries(p.flatMap((k, i) => (i % 2 ? [] : [[k, Number(p[i + 1])]]))) } : {} }
const requires = (t = '') => {
  const all = words(t).map((g) => (g.includes('|') ? { any: g.split('|').map((tech) => ({ tech })) } : { tech: g }))
  return !all.length ? {} : { requires: all.length === 1 ? all[0] : { all } }
}
const lines = (t: string) => t.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => l.split('|'))

const added: [string, string][] = [
  ['ancient historical', `
    crop-selection|agriculture|6||urban .1|so:life .1;te:cold .1
    animal-husbandry|agriculture|5||transport .1|te:road .1
    pottery|industry|5||industry .1
    weaving|industry|5||commerce .1
    charcoal|energy|5||industry .1|so:pollution .1
    herbal-medicine|medicine|6|||so:life .1
    geometry|education|7|writing|schooling .1|basic
    astronomy|education|7|writing|schooling .1|basic
    libraries|education|8|alphabet|schooling .2
    record-offices|administration|7|writing|admin .2|st:state
    standard-weights|finance|6|writing|commerce .2|st:state
    aqueducts|construction|8|masonry irrigation|urban .2|so:life .1;te:water .3;st:state
    concrete|construction|8|masonry||te:tunnel .1
    harbours|seaair|7|sailing masonry|commerce .1|te:air .1
    mounted-warfare|military|6|animal-husbandry||st:state
  `],
  ['medieval historical', `
    crop-rotation|agriculture|9|heavy-plough|urban .1|so:life .1
    horse-collar|transport|8|animal-husbandry ironworking|transport .1|te:road .2
    spinning-wheel|industry|8|weaving|industry .1
    glassmaking|industry|8|charcoal pottery
    water-hammer|industry|9|watermill ironworking|industry .1 automation .1
    distillation|industry|8|glassmaking||basic
    arch-bridges|construction|9|geometry masonry|transport .1|te:road .1,tunnel .1
    canals|transport|10|irrigation geometry|transport .2 commerce .1|te:road .2;st:state
    algebra|education|9|geometry|schooling .1 commerce .1|basic
    hospitals|medicine|9|herbal-medicine||so:life .1
    bills-of-exchange|finance|9|minting writing|commerce .2
    chanceries|administration|9|record-offices paper|admin .1 central .1|st:state
    lateen-rig|seaair|8|sailing|transport .1|te:air .1
    plate-armour|military|8|ironworking||st:state
    relay-stations|communication|7|roads|comms .1 admin .1|te:information .2;st:state
    block-printing|communication|9|paper|literacy .1 media .1|te:information .1;so:voice .1
  `],
  ['early historical', `
    crop-exchange|agriculture|10|ocean-ships|urban .1|so:life .2
    selective-breeding|agriculture|10|crop-rotation
    workshop-division|industry|9|guildcraft double-entry|industry .1 capital .1
    coal-mining|energy|9|charcoal|industry .1|so:pollution .2;te:energy .1
    deep-mining|industry|10|coal-mining water-hammer|industry .1|te:tunnel .2
    optics|education|10|glassmaking algebra||basic
    mechanics|education|12|scientific-method algebra|schooling .1|basic
    anatomy|medicine|10|universities printing||basic;so:life .1
    star-forts|military|10|gunpowder masonry|central .1|st:state
    sea-navigation|seaair|11|ocean-ships clockwork astronomy|transport .1|te:air .2
    newspapers|communication|9|printing postal-service|media .3 comms .1|te:information .2;so:voice .2;ad:institution.free-press .6, institution.licensed-print -.5;im:legitimacy metric.information+ -.2
    stock-exchange|finance|10|joint-stock|commerce .1 capital .1
    insurance|finance|10|double-entry ocean-ships algebra|commerce .1
    public-accounts|administration|10|double-entry census|admin .2|st:state
    turnpikes|transport|9|roads arch-bridges|transport .2|te:road .4;st:state
    managed-forestry|environment|10|census||so:pollution -.1;st:state
    land-reclamation|construction|9|windmill||te:water .1
  `],
  ['modern historical', `
    thermodynamics|education|12|mechanics steam-engine|schooling .1|basic
    farm-machinery|agriculture|11|coke-iron selective-breeding|industry .1|so:jobs -.3;ri:threshing aristocrats unions -.4, metric.inequality 1.2;src:caprettini2020
    refrigeration|agriculture|12|thermodynamics steelmaking|commerce .1|te:cold 1;so:life .2;as:television;ca:railways
    blasting-tunnels|construction|11|chemistry deep-mining|transport .1|te:tunnel .9;st:state
    steel-structures|construction|11|steelmaking mechanics|urban .2|te:road .1,tunnel .2
    gas-lighting|energy|10|coal-mining chemistry|urban .1|so:pollution .1
    steamships|seaair|11|steam-engine coke-iron sea-navigation|commerce .3 transport .1|te:air .4;ca:steam-engine
    germ-theory|medicine|12|optics chemistry||basic;so:life .4
    anaesthesia|medicine|11|chemistry anatomy||so:life .1
    official-statistics|administration|11|census public-accounts|admin .2 surveillance .1|st:state
    public-debt|finance|11|stock-exchange public-accounts|central .1 capital .1|st:state
    railway-staff|military|11|railways telegraph|central .1|st:state
    photography|communication|10|chemistry optics|media .1|so:voice .1
    machine-tools|industry|12|steam-engine mechanics|industry .3
    urban-transit|transport|11|railways steel-structures|urban .2|te:rail .2;st:state
    nature-protection|environment|11|managed-forestry mass-schooling||so:pollution -.2;st:state
  `],
  ['contemporary historical', `
    quantum-physics|education|14|thermodynamics electricity|schooling .1|basic;as:nuclear-fission microchip
    genetics|education|13|germ-theory selective-breeding||basic;as:internet
    molecular-biology|education|13|genetics quantum-physics||basic;as:internet
    mass-university|education|12|mass-schooling|schooling .3 mobility .2|st:state;as:internet
    online-learning|education|11|internet mass-university|schooling .1|ca:internet
    high-yield-crops|agriculture|12|genetics synthetic-fertilizer|urban .1|so:life .2,pollution .1;as:internet
    engineered-crops|agriculture|13|molecular-biology high-yield-crops||ad:institution.rights-charter -.3
    precision-farming|agriculture|12|satellite-navigation robotics|automation .1|so:jobs -.1,pollution -.1
    plastics|industry|11|oil-refining|industry .1|so:pollution .3;as:television
    flexible-production|industry|11|assembly-line computer|industry .1 automation .1|as:robotics
    additive-manufacturing|industry|12|microchip plastics
    motorways|transport|12|combustion-engine assembly-line|transport .2 urban -.1|te:road .9,energy -.2;so:pollution .3;st:state;ca:combustion-engine;as:television
    high-speed-rail|transport|12|electricity railways steel-structures|transport .1|te:rail .6;st:state;as:internet
    electric-vehicles|transport|12|large-batteries power-grid||te:energy .3;so:pollution -.3;rp:combustion-engine;ca:power-grid
    high-rise-concrete|construction|11|steel-structures|urban .2|te:tunnel .3;as:television
    power-grid|energy|12|electricity|industry .1|te:energy .1;st:state;as:television
    large-dams|energy|12|electricity high-rise-concrete||te:water .4,energy .3;st:state;as:television
    gas-power|energy|11|power-grid oil-refining||te:energy -.1;as:internet
    large-batteries|energy|13|plastics microchip||te:energy .2
    mass-immunisation|medicine|11|antibiotics vaccination||so:life .3;st:state;as:television
    contraception|medicine|11|antibiotics|mobility .2|so:births -.6;ad:institution.church-authority -.8;as:internet
    medical-imaging|medicine|12|electricity quantum-physics||so:life .2;as:internet
    telemedicine|medicine|11|smartphones medical-imaging||so:life .1;te:information .1
    planning-science|administration|11|computer|admin .2|st:state;as:internet
    electronic-government|administration|12|internet planning-science|admin .2 surveillance .1|st:state;ca:internet
    electronic-payments|finance|11|computer public-debt|commerce .2 surveillance .1|as:internet;sd:card,network
    financial-engineering|finance|11|computer stock-exchange|capital .2 inequality .1|as:internet;im:unrest metric.commerce- .3
    mobile-phones|communication|12|microchip radio|comms .3|te:information .6;so:voice .3;as:internet;sd:gsm,cdma;rp:telephone;im:unrest metric.commerce- .5 @manacorda2020;src:manacorda2020
    smartphones|communication|12|mobile-phones internet|media .2 information .2|te:information .3;so:voice .3;as:machine-learning;im:unrest metric.inequality+ .2
    radar|military|11|radio|surveillance .1|st:state;as:internet
    ballistic-missiles|military|12|rocketry|central .1|st:state;as:internet
    guided-weapons|military|12|microchip radar||st:state;as:internet
    drone-warfare|military|12|guided-weapons machine-learning||st:state
    air-transport|seaair|11|jet-engine radar|transport .1 commerce .1|te:air .9,energy -.1;so:pollution .1;as:internet
    bulk-carriers|seaair|10|steelmaking combustion-engine|commerce .1|te:energy .1;as:television;rp:steamships
    rocketry|space|13|aviation chemistry||st:state;as:satellites;risk:.6
    human-spaceflight|space|14|rocketry computer||st:state;risk:.7;as:internet
    space-stations|space|15|human-spaceflight satellites||st:state;risk:.5;as:internet
    satellite-navigation|space|12|satellites|transport .1|te:road .1,information .2;as:internet;ca:satellites
    operating-systems|computing|11|computer|automation .1|as:internet;sd:open,closed
    databases|computing|11|operating-systems|admin .1 surveillance .1|as:internet
    cloud-computing|computing|12|internet databases|capital .2|ca:internet;as:machine-learning
    encryption|computing|12|internet|information -.1|as:machine-learning
    language-models|computing|15|machine-learning cloud-computing|automation .3 information .1|ca:internet;so:jobs -.3;ri:ai-work conglomerates unions -.6, metric.inequality 1, metric.automation .6
    pollution-control|environment|11|oil-refining official-statistics||so:pollution -.5,life .1;st:state;as:internet
    climate-science|environment|12|satellites||basic;as:internet
    desalination|environment|13|power-grid plastics||te:water 1.3,energy -.1;st:state;ca:power-grid;as:internet
  `],
  ['contemporary fictional', `
    diesel-electric-works|industry|14|heavy-diesel computer|automation .3 capital .2|pw:combustion
  `],
  ['future projected', `
    quantum-computing|computing|20|quantum-physics machine-learning|automation .1|risk:.6;pw:compute
    closed-farms|agriculture|18|solar-grid precision-farming|urban .1|te:cold .3,water .3
    cultured-food|agriculture|18|molecular-biology machine-learning||te:cold .2;so:pollution -.2;ad:institution.church-authority -.3
    vacuum-trains|transport|20|high-speed-rail superconductors|transport .1|te:rail .5;st:state;risk:.5
    self-healing-structures|construction|18|additive-manufacturing machine-learning||te:tunnel .5
    longevity|medicine|24|gene-medicine|inequality .3|so:life .8,births -.1;ri:long-life clerics engineers -.4, metric.inequality 1;risk:.5
    machine-tutors|education|16|language-models online-learning|schooling .2 literacy .1
    machine-administration|administration|18|language-models electronic-government|admin .3 information .2|st:state;ad:institution.rights-charter -.3
    programmable-money|finance|16|digital-ledger electronic-payments|surveillance .2 commerce .1|sd:public,private
    quantum-network|communication|20|quantum-computing satellites|comms .2|te:information .3
    energy-weapons|military|20|superconductors guided-weapons||st:state
    suborbital-travel|seaair|20|human-spaceflight machine-learning|transport .1|te:air .5;risk:.6
    lunar-base|space|24|space-stations orbital-industry||st:state;risk:.6
    asteroid-mining|space|26|lunar-base|capital .3|te:energy .1;risk:.6
    superconductors|energy|22|quantum-computing||te:energy .3;risk:.6;pw:electricity
    space-solar|energy|24|orbital-industry solar-grid||te:energy .7;risk:.5;pw:electricity
    carbon-capture|environment|18|pollution-control climate-science||so:pollution -.5
    climate-engineering|environment|22|climate-science orbital-industry|unrest .1|so:pollution -.3;ri:climate-control officials net-activists -.3, metric.surveillance .8;risk:.6
    closed-ecology|future|24|closed-farms lunar-base||te:water .4
    molecular-assembly|future|26|quantum-computing gene-medicine|industry .3 automation .2|so:jobs -.3;risk:.7
    world-simulation|future|24|quantum-computing machine-administration|admin .2|basic;st:state
  `],
]
/** Technologies already in the era content: id | field | further requirements (one of a,b) | more. */
const known = `
  writing|communication||te:information .2
  irrigation|agriculture||te:water .3;so:life .1
  bronze|industry
  ironworking|industry
  roads|transport||te:road .3;st:state
  sailing|seaair||te:air .2
  masonry|construction
  minting|finance
  alphabet|education
  philosophy|education||basic
  siegecraft|military||st:state
  heavy-plough|agriculture
  watermill|energy
  windmill|energy
  stirrup|military||st:state
  paper|communication||te:information .2
  universities|education
  compass|seaair||te:air .1
  clockwork|industry
  guildcraft|industry
  printing|communication||te:information .4;so:voice .3;ad:institution.free-press .5, institution.licensed-print -.3, institution.church-authority -.5;ri:press-faith publishers clerics -.4, metric.information 1, institution.church-authority .6;src:dittmar2011 rubin2014
  gunpowder|military||st:state
  ocean-ships|seaair||te:air .3;rp:lateen-rig
  double-entry|finance
  banking|finance
  joint-stock|finance
  scientific-method|education||basic
  postal-service|communication||te:information .3;st:state;rp:relay-stations
  census|administration||st:state
  steam-engine|energy|deep-mining,mechanics|so:pollution .2,jobs .1;rp:watermill windmill
  textile-machines|industry||so:jobs -.3;ri:machine-breaking industrialists unions -.3, metric.inequality 1.2;rp:spinning-wheel;src:caprettini2020
  coke-iron|industry|coal-mining|so:pollution .2
  railways|transport||te:rail 1.4,tunnel .1;st:state;ri:rail-rights industrialists aristocrats -.4, metric.inequality .8;ca:coke-iron;im:central metric.admin+ .3,commerce @donaldson2018 .1;src:donaldson2018;rp:turnpikes canals;sd:broad,standard,narrow
  telegraph|communication||te:information .7;st:state;rp:postal-service
  steelmaking|industry
  vaccination|medicine|anatomy,herbal-medicine|so:life .4;st:state
  sanitation|construction||te:water .3;so:life .7;st:state;src:cutler2005
  mass-schooling|education||so:voice .2;st:state
  rotary-press|communication||so:voice .1
  chemistry|education||basic
  rifling|military||st:state
  electricity|energy||sd:direct,alternating
  combustion-engine|transport||te:road .2,energy -.4;so:pollution .2;rp:steam-engine
  oil-refining|energy||te:energy -.5;so:pollution .2;im:capital metric.capital+ .2
  telephone|communication||te:information .4;rp:telegraph;ca:electricity
  radio|communication||te:information .3;so:voice .1;ca:electricity
  assembly-line|industry|machine-tools|so:jobs .1;ca:electricity
  aviation|seaair||te:air 1
  antibiotics|medicine|germ-theory|so:life .7
  synthetic-fertilizer|agriculture||so:life .2,pollution .2
  armour|military||st:state
  survey-sampling|administration
  television|communication||te:information .2;ca:electricity;sd:analogue-a,analogue-b
  nuclear-fission|energy|quantum-physics|te:energy .6;st:state;risk:.5;ri:nuclear-siting officials net-activists -.5, metric.surveillance .6
  computer|computing|quantum-physics
  container-shipping|seaair||sd:short-box,long-box;rp:steamships
  jet-engine|seaair||te:air .3;rp:aviation
  microchip|computing
  satellites|space|rocketry|te:information .2;st:state;risk:.5
  internet|communication|operating-systems|te:information .9;so:voice .4;ca:telephone;ad:metric.information+ -.6;ri:net-shutdown officials net-activists -.5, metric.surveillance 1;im:legitimacy metric.information- -.4 @guriev2021,legitimacy metric.information- institution.state-broadcast -.3 @guriev2021;src:guriev2021;sd:open-net,walled-net
  robotics|industry||so:jobs -.5;ri:robot-strike conglomerates unions -.4, metric.inequality 1;src:acemoglu2020
  machine-learning|computing|databases|so:jobs -.1;ad:institution.rights-charter -.2
  solar-grid|energy|power-grid|te:energy .6;so:pollution -.3;rp:gas-power
  general-automation|future||so:jobs -.9;risk:.6
  fusion|energy||te:energy 1.4;so:pollution -.3;risk:.7;ca:power-grid
  gene-medicine|medicine|molecular-biology|so:life .5;ri:gene-ethics clerics engineers -.4, metric.inequality .8
  orbital-industry|space|space-stations|risk:.6
  digital-ledger|finance
  autonomous-weapons|military|drone-warfare|st:state
  precision-steam|energy||so:pollution .1
  pneumatic-network|communication||te:information .5
  mechanical-computing|computing
  steam-carriage|transport||te:road .5
  airship-fleet|seaair||te:air .9
  heavy-diesel|energy||te:road .3,energy -.3;so:pollution .2
  synthetic-fuel|energy||te:energy .5;so:pollution .3
  mass-loudspeakers|communication||te:information .2;so:voice -.2
  land-battleship|military||st:state
  private-networks|communication||so:voice -.1
  predictive-policing|administration||so:voice -.3;st:state
  neural-link|future||risk:.6;ri:mind-access conglomerates net-activists -.4, metric.information 1
  synthetic-staff|industry||so:jobs -.9;ri:staff-replacement conglomerates unions -.4, metric.inequality 1
`
const notes = new Map(lines(known).map(([id, field, need, rest]) => [id, { need, more: more(field as TechField, rest) }]))

/** The six technologies of the future may appear in any world. They are guesses, not alternate history. */
const future = (t: TechEntry): TechEntry['kind'] => (t.era === 'future' ? 'projected' : t.kind)
function annotate(t: TechEntry): TechEntry {
  const note = notes.get(t.id)
  if (!note) return t
  const out: TechEntry = { ...t, ...note.more, kind: future(t) }
  if (note.need) {
    const extra = note.need.includes(',') ? { any: note.need.split(',').map((tech) => ({ tech })) } : { tech: note.need }
    out.requires = !t.requires ? extra : 'all' in t.requires ? { all: [...t.requires.all, extra] } : { all: [t.requires, extra] }
  }
  return out
}
/** Number of this edition of the list. Saves keep it, so that later additions can be told apart. */
export const LISTED = 1
/** The era content's technologies with their places in the network, followed by the rest of it. */
export const network = (techs: TechEntry[]): TechEntry[] => [
  ...techs.map(annotate),
  ...added.flatMap(([head, rows]) => {
    const [era, kind] = head.split(' ') as [Id, TechEntry['kind']]
    return lines(rows).map(([id, field, cost, need, fx, rest]): TechEntry => {
      const m = more(field as TechField, rest)
      return { id, era, kind, cost: Number(cost), ...requires(need), ...effects(fx), ...(kind === 'historical' ? { assumed: [] } : {}), ...m }
    })
  }),
]
export const technologySources = [
  { id: 'cutler2005', entry: 'Cutler, D., & Miller, G. (2005). The role of public health improvements in health advances: The twentieth-century United States.', journal: 'Demography, 42', pages: '(1), 1–22.', doi: '10.1353/dem.2005.0002' },
  { id: 'dittmar2011', entry: 'Dittmar, J. E. (2011). Information technology and economic change: The impact of the printing press.', journal: 'The Quarterly Journal of Economics, 126', pages: '(3), 1133–1172.', doi: '10.1093/qje/qjr035' },
  { id: 'docquier2012', entry: 'Docquier, F., & Rapoport, H. (2012). Globalization, brain drain, and development.', journal: 'Journal of Economic Literature, 50', pages: '(3), 681–730.', doi: '10.1257/jel.50.3.681' },
  { id: 'donaldson2018', entry: 'Donaldson, D. (2018). Railroads of the Raj: Estimating the impact of transportation infrastructure.', journal: 'American Economic Review, 108', pages: '(4–5), 899–934.', doi: '10.1257/aer.20101199' },
  { id: 'griliches1957', entry: 'Griliches, Z. (1957). Hybrid corn: An exploration in the economics of technological change.', journal: 'Econometrica, 25', pages: '(4), 501–522.', doi: '10.2307/1905380' },
  { id: 'guriev2021', entry: 'Guriev, S., Melnikov, N., & Zhuravskaya, E. (2021). 3G internet and confidence in government.', journal: 'The Quarterly Journal of Economics, 136', pages: '(4), 2533–2613.', doi: '10.1093/qje/qjaa040' },
  { id: 'manacorda2020', entry: 'Manacorda, M., & Tesei, A. (2020). Liberation technology: Mobile phones and political mobilization in Africa.', journal: 'Econometrica, 88', pages: '(2), 533–567.', doi: '10.3982/ECTA14392' },
  { id: 'rubin2014', entry: 'Rubin, J. (2014). Printing and Protestants: An empirical test of the role of printing in the Reformation.', journal: 'The Review of Economics and Statistics, 96', pages: '(2), 270–286.', doi: '10.1162/REST_a_00368' },
]
