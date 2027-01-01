// Checks a pack and joins packs into one set of content. Nothing here throws:
// a broken entry is left out with a reason, and everything else keeps working.
import { common, conceptIds, conditionSections, countryFields, fields, mapKeys, sourceSections, type Field } from './schema'
import { FORMAT, metricIds, policyIds, sections, type Condition, type Content, type Entry, type Id, type Impact, type Issue, type Pack, type Section, type Sections, type Term } from './types'

type Row = Record<string, unknown>
/** Invented or still to come, so nothing about it can have been measured. */
const unmeasured = (row: Row) => row.kind === 'fictional' || row.kind === 'projected' || row.fictional === true
const ID = /^[a-z0-9][a-z0-9_.-]{0,63}$/i
export const validId = (id: unknown): id is Id => typeof id === 'string' && ID.test(id) && !(id in Object.prototype)
const isRow = (v: unknown): v is Row => !!v && typeof v === 'object' && !Array.isArray(v)
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const own = (o: object, k: string) => Object.hasOwn(o, k)
export const LIMIT = { entries: 500, terms: 40, depth: 8, names: 400 }

type Has = (section: Section, id: Id) => boolean
type Report = (path: string, code: string, values?: Issue['values'], level?: Issue['level']) => void

function names(v: unknown, path: string, no: Report) {
  const ok = (s: unknown) => typeof s === 'string' && s.length <= LIMIT.names
  if (ok(v) || (isRow(v) && Object.keys(v).length <= 30 && Object.values(v).every(ok))) return
  no(path, 'text')
}
function condition(v: unknown, path: string, has: Has, no: Report, depth = 0): void {
  if (!isRow(v) || depth > LIMIT.depth) return no(path, 'condition')
  const key = ['all', 'any', 'not', 'metric', ...Object.keys(conditionSections)].find((k) => own(v, k))
  if (!key) return no(path, 'condition')
  const extra = Object.keys(v).find((k) => k !== key && !(['metric', 'power', 'group'].includes(key) && (k === 'gte' || k === 'lte')))
  if (extra) no(`${path}.${extra}`, 'unknownField', { field: extra })
  if (key === 'all' || key === 'any') {
    const list = v[key]
    if (!Array.isArray(list) || !list.length) return no(path, 'condition')
    return list.forEach((c, i) => condition(c, `${path}.${key}.${i}`, has, no, depth + 1))
  }
  if (key === 'not') return condition(v.not, `${path}.not`, has, no, depth + 1)
  if (key === 'metric') { if (!metricIds.includes(v.metric as never)) no(path, 'metric', { id: String(v.metric) }) }
  else if (!has(conditionSections[key], v[key] as Id)) no(path, 'missing', { section: conditionSections[key], id: String(v[key]) })
  if (['metric', 'power', 'group'].includes(key)) {
    if (!finite(v.gte) && !finite(v.lte)) no(path, 'compare')
    for (const k of ['gte', 'lte']) if (v[k] !== undefined && !finite(v[k])) no(`${path}.${k}`, 'number', { min: 0, max: 100 })
  }
}
function terms(v: unknown, path: string, has: Has, no: Report, refs: Set<Id>, fictional: boolean) {
  if (!Array.isArray(v) || v.length > LIMIT.terms) return no(path, 'terms')
  v.forEach((t: unknown, i) => {
    const at = `${path}.${i}`
    if (!isRow(t) || !Array.isArray(t.on) || t.on.length > 4 || !finite(t.w) || Math.abs(t.w) > 20) return no(at, 'term')
    for (const s of t.on) {
      const [kind, ...rest] = String(s).replace(/[+-]$/, '').split('.')
      const id = rest.join('.')
      if (kind === 'metric' ? !metricIds.includes(id as never) : kind === 'policy' ? !policyIds.includes(id as never) : !own(sourceSections, kind)) no(at, 'source', { id: String(s) })
      else if (own(sourceSections, kind) && !has(sourceSections[kind], id)) no(at, 'missing', { section: sourceSections[kind], id })
    }
    if (t.basis !== undefined && t.basis !== 'evidence' && t.basis !== 'design') no(at, 'basis')
    // Invented worlds have no measurements, so their numbers may not claim any.
    if (t.basis === 'evidence' && fictional) no(at, 'fictionalEvidence')
    else if (t.basis === 'evidence' && !refs.has(String(t.ref))) no(at, 'reference', { id: String(t.ref ?? '') })
  })
}
function range(v: unknown, path: string, min: number, max: number, no: Report) {
  if (!finite(v) || v < min || v > max) no(path, 'number', { min, max })
}
function field(row: Row, f: Field, path: string, has: Has, no: Report, refs: Set<Id>) {
  const v = row[f.k], at = `${path}.${f.k}`
  if (v === undefined || v === null) return f.must ? no(at, 'required', { field: f.k }) : undefined
  const ref = (section: Section, id: unknown, where = at) => { if (!validId(id) || !has(section, id)) no(where, 'missing', { section, id: String(id) }) }
  switch (f.t) {
    case 'names': return names(v, at, no)
    case 'bool': return typeof v === 'boolean' ? undefined : no(at, 'bool')
    case 'num': return range(v, at, f.min, f.max, no)
    case 'pick': return f.of.includes(v as string) ? undefined : no(at, 'choice', { value: String(v), of: f.of.join(', ') })
    case 'content': return validId(v) ? undefined : no(at, 'id', { id: String(v) })
    case 'ref': return ref(f.to, v)
    case 'refs':
      if (!Array.isArray(v) || v.length > LIMIT.entries) return no(at, 'list')
      return v.forEach((id, i) => ref(f.to, id, `${at}.${i}`))
    case 'map':
      if (!isRow(v)) return no(at, 'map')
      return Object.entries(v).forEach(([id, n]) => { ref(f.to, id, `${at}.${id}`); range(n, `${at}.${id}`, 0, f.max ?? 1, no) })
    case 'cond': return condition(v, at, has, no)
    case 'terms': return terms(v, at, has, no, refs, unmeasured(row))
    case 'effects': case 'metrics':
      if (!isRow(v)) return no(at, 'map')
      return Object.entries(v).forEach(([k, n]) => {
        if (!mapKeys(f.k).includes(k)) no(`${at}.${k}`, 'metric', { id: k })
        else range(n, `${at}.${k}`, f.t === 'effects' ? -3 : 0, f.t === 'effects' ? 3 : 100, no)
      })
    case 'terminology':
      if (!isRow(v)) return no(at, 'map')
      return Object.entries(v).forEach(([k, n]) => (conceptIds.includes(k as never) ? names(n, `${at}.${k}`, no) : no(`${at}.${k}`, 'unknownField', { field: k })))
    case 'labels':
      if (!isRow(v) || Object.keys(v).length > 1000) return no(at, 'map')
      return Object.entries(v).forEach(([k, n]) => names(n, `${at}.${k}`, no))
    case 'config': {
      const months = isRow(v) ? v.months : null
      if (!Array.isArray(months) || !months.length || months.length > 99 || months.some((m) => !isRow(m) || !finite(m.days) || m.days < 1 || m.days > 99)) return no(at, 'calendar')
      return
    }
    case 'reigns':
      if (!Array.isArray(v) || v.length > 200) return no(at, 'list')
      return v.forEach((r, i) => { if (!isRow(r) || !Number.isInteger(r.from)) no(`${at}.${i}`, 'reign'); else names(r.name, `${at}.${i}.name`, no) })
    case 'rivalries':
      if (!Array.isArray(v) || v.length > 20) return no(at, 'list')
      return v.forEach((r: unknown, i) => {
        if (!isRow(r) || !validId(r.id) || r.a === r.b) return no(`${at}.${i}`, 'rivalry')
        ref('groups', r.a, `${at}.${i}.a`); ref('groups', r.b, `${at}.${i}.b`)
        if (r.driver !== undefined) terms(r.driver, `${at}.${i}.driver`, has, no, refs, unmeasured(row))
      })
    case 'impacts':
      if (!Array.isArray(v) || v.length > 20) return no(at, 'list')
      return v.forEach((r: unknown, i) => {
        if (!isRow(r) || !metricIds.includes(r.metric as never)) return no(`${at}.${i}`, 'metric', { id: String(isRow(r) ? r.metric : '') })
        terms(r.terms, `${at}.${i}.terms`, has, no, refs, unmeasured(row))
      })
    case 'standards':
      if (!Array.isArray(v) || v.length > 8 || new Set(v.map((r) => (isRow(r) ? r.id : ''))).size < v.length) return no(at, 'list')
      return v.forEach((r: unknown, i) => { if (!isRow(r) || !validId(r.id)) no(`${at}.${i}`, 'id', { id: String(isRow(r) ? r.id : '') }); else if (r.name !== undefined) names(r.name, `${at}.${i}.name`, no) })
    case 'sources':
      if (!Array.isArray(v) || v.length > 20) return no(at, 'list')
      if (v.length && unmeasured(row)) return no(at, 'fictionalEvidence')
      return v.forEach((id, i) => { if (!refs.has(String(id))) no(`${at}.${i}`, 'reference', { id: String(id) }) })
    case 'date': return isRow(v) && Number.isInteger(v.year) && Math.abs(v.year as number) <= 99999 ? undefined : no(at, 'date')
    case 'countries':
      if (!isRow(v) || Object.keys(v).length > LIMIT.entries) return no(at, 'map')
      return Object.entries(v).forEach(([k, c]) => (isRow(c) ? countryFields.forEach((x) => field(c, x, `${at}.${k}`, has, no, refs)) : no(`${at}.${k}`, 'map')))
  }
}

// ----- prerequisites -----
type Node = string
const needed = (c: Condition, out: Node[] = []): Node[] => {
  if ('all' in c) c.all.forEach((x) => needed(x, out))
  else if ('any' in c) c.any.forEach((x) => needed(x, out))
  else if ('tech' in c) out.push('techs:' + c.tech)
  else if ('institution' in c) out.push('institutions:' + c.institution)
  return out
}
/** Entries that can never be reached. An alternative (`any`) is enough, so a loop counts only if no way around it exists. */
export function unreachable(content: Content) {
  const nodes = new Map<Node, Condition | undefined>()
  for (const s of ['techs', 'institutions'] as const) for (const e of content[s].values()) nodes.set(`${s}:${e.id}`, e.requires)
  const open = new Set<Node>()
  const met = (c?: Condition): boolean => {
    if (!c) return true
    if ('all' in c) return c.all.every(met)
    if ('any' in c) return c.any.some(met)
    if ('tech' in c) return open.has('techs:' + c.tech)
    if ('institution' in c) return open.has('institutions:' + c.institution)
    return true
  }
  for (let size = -1; size !== open.size; ) {
    size = open.size
    for (const [id, c] of nodes) if (!open.has(id) && met(c)) open.add(id)
  }
  const stuck = [...nodes.keys()].filter((n) => !open.has(n))
  return stuck.map((node) => {
    // Walk along unmet needs until one repeats. The repeated stretch is the loop.
    const path: Node[] = []
    for (let n: Node | undefined = node; n && !path.includes(n); n = needed(nodes.get(n)!).find((x) => !open.has(x) && nodes.has(x))) path.push(n)
    const next = needed(nodes.get(path.at(-1)!)!).find((x) => path.includes(x))
    const loop = next ? path.slice(path.indexOf(next)) : []
    return { node, loop, member: loop.includes(node) }
  })
}

export const emptyContent = (): Content => ({ ...(Object.fromEntries(sections.map((s) => [s, new Map()])) as unknown as { [S in Section]: Map<Id, Sections[S]> }), references: new Map(), origin: new Map() })

export type Source = { id: Id; pack: unknown }
export type Merged = { content: Content; issues: Issue[]; /** Entries held back because their DLC content is not available. */ locked: { section: Section; id: Id; content: Id; name?: Entry['name'] }[] }

/** Joins packs in order. `available` answers whether DLC content may be used. */
export function mergePacks(sources: Source[], available: (content: Id) => boolean = () => false): Merged {
  const content = emptyContent(), issues: Issue[] = [], locked: Merged['locked'] = []
  const where = new Map<string, string>()
  const add = (path: string, code: string, values?: Issue['values'], level: Issue['level'] = 'error') => { issues.push({ path, code, level, ...(values ? { values } : {}) }) }
  for (const { id: origin, pack } of sources) {
    if (!isRow(pack)) { add(origin, 'pack'); continue }
    if (pack.format !== undefined && pack.format !== FORMAT) { add(origin, 'format', { format: String(pack.format) }); continue }
    for (const k of Object.keys(pack)) if (!['format', 'id', 'base', 'references', ...sections].includes(k)) add(`${origin}.${k}`, 'unknownField', { field: k }, 'warning')
    for (const r of Array.isArray(pack.references) ? pack.references : []) if (isRow(r) && validId(r.id) && typeof r.entry === 'string' && (typeof r.doi === 'string' || typeof r.url === 'string')) content.references.set(r.id, r as never)
      else add(`${origin}.references`, 'referenceShape')
    for (const s of sections) {
      const list = pack[s]
      if (list === undefined) continue
      if (!Array.isArray(list) || list.length > LIMIT.entries) { add(`${origin}.${s}`, 'list'); continue }
      list.forEach((e: unknown, i) => {
        const at = `${origin}.${s}.${i}`
        if (!isRow(e) || !validId(e.id)) return add(at, 'id', { id: String(isRow(e) ? e.id : '') })
        const key = `${s}:${e.id}`
        if (content[s].has(e.id) && e.replace !== true) return add(at, 'duplicate', { id: e.id, origin: content.origin.get(key) ?? '' })
        if (typeof e.content === 'string' && !available(e.content)) return void locked.push({ section: s, id: e.id, content: e.content, name: e.name as Entry['name'] })
        content[s].set(e.id, e as never)
        content.origin.set(key, origin)
        where.set(key, at)
      })
    }
  }
  // Dropping one entry can break another that points at it, so repeat until all that remain are sound.
  const refs = new Set(content.references.keys()), reported = new Set<string>()
  const gone = new Set(locked.map((l) => `${l.section}:${l.id}`))
  const has: Has = (s, id) => content[s].has(id)
  for (let again = true; again; ) {
    again = false
    for (const s of sections) for (const e of [...content[s].values()] as (Entry & Row)[]) {
      const key = `${s}:${e.id}`, path = where.get(key)!
      const found: Issue[] = []
      const no: Report = (p, code, values, level = 'error') => { found.push({ path: p, code, level, ...(values ? { values } : {}) }) }
      for (const f of [...common, ...fields[s]]) field(e, f, path, has, no, refs)
      const known = new Set(['id', ...[...common, ...fields[s]].map((f) => f.k)])
      for (const k of Object.keys(e)) if (!known.has(k)) no(`${path}.${k}`, 'unknownField', { field: k }, 'warning')
      // Pointing at content held back by a DLC is not the author's mistake.
      const held = found.some((x) => x.code === 'missing' && gone.has(`${x.values!.section}:${x.values!.id}`))
      for (const x of found) {
        const sig = x.path + x.code
        if (reported.has(sig) || (held && x.code === 'missing')) continue
        reported.add(sig)
        issues.push(x)
      }
      if (!found.some((x) => x.level === 'error')) continue
      content[s].delete(e.id)
      if (held) { gone.add(key); locked.push({ section: s, id: e.id, content: '', name: e.name }) }
      again = true
    }
    if (again) continue
    for (const { node, loop, member } of unreachable(content)) {
      const [s, id] = [node.slice(0, node.indexOf(':')) as Section, node.slice(node.indexOf(':') + 1)]
      add(where.get(node)!, member ? 'cycle' : 'unreachable', { id, loop: loop.map((n) => n.slice(n.indexOf(':') + 1)).join(' → ') })
      content[s].delete(id)
      again = true
    }
  }
  return { content, issues, locked }
}

/** Checks one pack against the content it will be used with. Only its own problems are returned. */
export function checkPack(pack: unknown, base: Source[] = [], available?: (content: Id) => boolean) {
  const own = isRow(pack) && pack.base === false ? [] : base
  const r = mergePacks([...own, { id: '', pack }], available)
  const issues = r.issues.filter((i) => i.path === '' || i.path.startsWith('.')).map((i) => ({ ...i, path: i.path.slice(1) }))
  const before = new Set(own.flatMap(({ pack: p }) => sections.flatMap((s) => (isRow(p) && Array.isArray(p[s]) ? p[s] : []).map((e: Row) => `${s}:${e?.id}`))))
  for (const s of sections) for (const [i, e] of (isRow(pack) && Array.isArray(pack[s]) ? pack[s] : []).entries())
    // A copy of an earlier entry keeps the name it already had.
    if (isRow(e) && !e.name && !before.has(`${s}:${e.id}`)) issues.push({ path: `${s}.${i}.name`, code: 'noName', level: 'warning' })
  return { issues, content: r.content, locked: r.locked }
}
/** Terms of a section entry that rest on research, for the credits and the guide. */
export const evidenceTerms = (content: Content) => sections.flatMap((s) => ([...content[s].values()] as (Entry & Row)[]).flatMap((e) =>
  fields[s].flatMap((f) => (f.t === 'terms' ? ((e[f.k] as Term[]) ?? []) : f.t === 'impacts' ? ((e[f.k] as Impact[]) ?? []).flatMap((x) => x.terms) : [])).filter((t) => t.basis === 'evidence').map((t) => ({ section: s, id: e.id, term: t }))))
