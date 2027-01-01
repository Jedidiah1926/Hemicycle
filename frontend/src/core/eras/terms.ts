// Names that fit the period. Only the interface's own words change; names typed
// by the player are never touched, because the text is rewritten before they go in.
import type { Concept, Content, Country, Id, Issue, Names, Section } from './types'

export type Words = Partial<Record<Concept, string>>
const PARTICLE = '은|는|이|가|을|를|의|과|와|에|에는|에서|에서는|에게|으로|로|도|만|별|별로|마다|까지|부터|이나|나|보다|끼리|들|들은|들이|들을|들의|들에게|들과|들로'
const korean: Partial<Record<Concept, string>> = { party: '정당', member: '의원', assembly: '의회', election: '선거', media: '언론', leader: '당대표' }
const tail = (s: string) => {
  const c = s.charCodeAt(s.length - 1) - 0xac00
  return c < 0 || c > 11171 ? 0 : c % 28
}
const pairs: [string, string][] = [['은', '는'], ['이', '가'], ['을', '를'], ['과', '와'], ['이나', '나']]
/** Fits a particle to the last syllable of a word. */
export function particle(word: string, p: string) {
  const end = tail(word)
  if (p === '으로' || p === '로') return end && end !== 8 ? '으로' : '로'
  const pair = pairs.find((x) => x.includes(p))
  return pair ? pair[end ? 0 : 1] : p
}
const rules: Partial<Record<Concept, [RegExp, (w: string, plural: boolean) => string]>> = {
  party: [/\b(an? )?(party|parties)\b/gi, (w, many) => (many ? plural(w) : w)],
  assembly: [/\b(an? )?(parliament|parliaments)\b/gi, (w, many) => (many ? plural(w) : w)],
  member: [/\b(an? )?(member of parliament|members of parliament)\b/gi, (w, many) => (many ? plural(w) : w)],
  election: [/\b(an? )?(election|elections)\b/gi, (w, many) => (many ? plural(w) : w)],
  media: [/\b(an? )?(media)\b/gi, (w) => w],
  leader: [/\b(an? )?(party leader|party leaders)\b/gi, (w, many) => (many ? plural(w) : w)],
}
export function plural(w: string) {
  // "house of nobles" takes its ending on the first noun.
  const cut = w.search(/ (of|by) /), head = cut < 0 ? w : w.slice(0, cut), rest = cut < 0 ? '' : w.slice(cut)
  if (/(people|media|news|heralds|sheets|estates|mouth)$/i.test(head)) return w
  return (/[^aeiou]y$/i.test(head) ? head.slice(0, -1) + 'ies' : /(s|x|ch|sh)$/i.test(head) ? head + 'es' : head + 's') + rest
}
const matchCase = (model: string, w: string) => (/^[A-Z]{2,}$/.test(model) ? w.toUpperCase() : /^[A-Z]/.test(model) ? w[0].toUpperCase() + w.slice(1) : w)
/** Builds the function that swaps words, or null when nothing differs from the ordinary names. */
export function rewriter(lang: string, words: Words, labels: Record<string, string> = {}) {
  const list = (Object.entries(words) as [Concept, string][]).filter(([, w]) => w)
  if (lang === 'kr') {
    const swaps = list.filter(([k, w]) => korean[k] && w !== korean[k]).map(([k, w]) => [new RegExp(`(?<![가-힣])${korean[k]}(${PARTICLE})?(?![가-힣])`, 'g'), w] as const)
    if (!swaps.length && !Object.keys(labels).length) return null
    return (text: string, key: string) => (Object.hasOwn(labels, key) ? labels[key] : swaps.reduce((t, [re, w]) => t.replace(re, (_, p?: string) => w + (p ? particle(w, p) : '')), text))
  }
  const normal: Words = { party: 'party', assembly: 'parliament', member: 'member', election: 'election', media: 'media', leader: 'party leader' }
  // Longer phrases first, so "party leader" is not taken for "party".
  const order: Concept[] = ['leader', 'member', 'party', 'assembly', 'election', 'media']
  const swaps = lang !== 'en' ? [] : order.filter((k) => words[k] && words[k]!.toLowerCase() !== normal[k]).map((k) => [rules[k]!, words[k]!] as const)
  if (!swaps.length && !Object.keys(labels).length) return null
  return (text: string, key: string) => (Object.hasOwn(labels, key) ? labels[key] : swaps.reduce((t, [[re, form], w]) => t.replace(re, (_, article: string | undefined, noun: string) => {
    const many = /(ies|ts|ns|rs|members of parliament)$/i.test(noun) && !/^media$/i.test(noun)
    const out = matchCase(article ? '' : noun, form(w, many))
    return article ? matchCase(article, /^[aeiou]/i.test(out) ? 'an ' : 'a ') + out : out
  }), text))
}
/** Which names apply: what the era says first, then what the form of government implies. */
export function wordsOf(content: Content, c: Country, names: { text: (v: unknown) => string; builtIn: (kind: 'actors' | 'bodies' | 'members' | 'selections' | 'media', id: string) => string }): Words {
  const g = content.governments.get(c.government), b = content.bodies.get(g?.body ?? ''), era = content.eras.get(c.era)
  // Our own names are common nouns and go inside sentences. Names from a pack keep their capitals.
  const own = (kind: Parameters<typeof names.builtIn>[0], id: string) => { const w = names.builtIn(kind, id); return w && w[0].toLowerCase() + w.slice(1) }
  const words: Words = {}
  if (b) {
    const actor = content.actors.get(b.actor ?? '')
    words.assembly = names.text(b.name) || own('bodies', b.id)
    words.member = names.text(b.member) || own('members', b.id)
    // An election by everyone is simply an election.
    if (b.selection !== 'universal') words.election = own('selections', b.selection)
    if (actor) words.party = names.text(actor.name) || own('actors', actor.id)
  }
  words.media = own('media', c.era)
  const lead = Object.entries(c.paths).filter(([, p]) => p.stage === 2).sort((a, b2) => b2[1].z - a[1].z)[0]?.[0]
  for (const source of [era?.terms, content.paths.get(lead ?? '')?.terms]) for (const [k, v] of Object.entries(source ?? {})) { const t = names.text(v); if (t) words[k as Concept] = t }
  return words
}
/** How a year is written: reign name first, then the years before and after the epoch. Year 0 is the year before 1. */
export function yearOf(content: Content, c: Country, y: number) {
  const cal = content.calendars.get(content.eras.get(c.era)?.calendar ?? '')
  const reign = [...(cal?.reigns ?? [])].filter((r) => r.from <= y).sort((a, b) => b.from - a.from)[0]
  return { calendar: cal, reign: reign ? { name: reign.name, year: y - reign.from + 1 } : null, before: y <= 0, year: y <= 0 ? 1 - y : y }
}
/** Names of entries: what the pack says, then the built-in translation, then the id. The game and the maker share it. */
export function namer(i: { lang: () => string; has: (key: string) => boolean; t: (key: string, vars?: Record<string, string | number>) => string }) {
  const say = (key: string) => (i.has(key) ? i.t(key) : '')
  const text = (v: unknown): string => {
    if (typeof v === 'string') return v
    const o = (v && typeof v === 'object' ? v : {}) as Record<string, string>, l = i.lang()
    return String(o[l] ?? (l === 'kr' ? o.ko : undefined) ?? o.en ?? o.kr ?? o.ko ?? Object.values(o)[0] ?? '')
  }
  const builtIn = (kind: string, id: Id) => say(`era.b.${kind}.${id}`)
  // Goods and issues that existed before eras keep their own translations.
  const older = (section: Section, id: Id) => (section === 'goods' ? say('pv.foreign.' + 'g_' + id) : section === 'features' && id.startsWith('issue-') ? say('pv.iss.' + id.slice(6)) : '')
  const entry = (content: Content, section: Section, id: Id) => content[section]?.get(id) as { name?: Names; text?: Names } | undefined
  return {
    text, builtIn,
    issue: (x: Issue) => i.t('era.' + 'issue.' + x.code, { id: '', field: '', min: '', max: '', value: '', of: '', loop: '', origin: '', format: '', ...x.values, section: x.values?.section ? i.t('era.' + 'sec.' + x.values.section) : '' }),
    name: (content: Content, section: Section, id: Id) => text(entry(content, section, id)?.name) || builtIn(section, id) || older(section, id) || id,
    describe: (content: Content, section: Section, id: Id) => text(entry(content, section, id)?.text) || builtIn(section, id + '_t'),
  }
}
