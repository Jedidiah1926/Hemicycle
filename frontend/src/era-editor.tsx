// The era maker's form (era.html). Every field comes from the table in
// core/eras/schema.ts, so a field added there appears here by itself.
import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import type * as Eras from './core/eras'
import type { Condition, Content, Names, Pack, Section, Term } from './core/eras/types'
import type { Field } from './core/eras/schema'
import { createRoot, type Root } from 'react-dom/client'

type T = (key: string, vars?: Record<string, string | number>) => string
type Row = Record<string, unknown>
type NamesApi = ReturnType<typeof Eras.namer>
type Props = { pack: Pack; t: T; lang: string; E: typeof Eras; names: NamesApi; has: (key: string) => boolean; dlc: string[]; onChange: (pack: Pack) => void; parse: (text: string) => unknown }
type Ctx = Omit<Props, 'onChange' | 'pack' | 'parse'> & { content: Content }
type Set = (value: unknown) => void

const isRow = (v: unknown): v is Row => !!v && typeof v === 'object' && !Array.isArray(v)
const row = (v: unknown): Row => (isRow(v) ? v : {})
const list = <X,>(v: unknown): X[] => (Array.isArray(v) ? v : [])
const without = (o: Row, k: string) => Object.fromEntries(Object.entries(o).filter(([x]) => x !== k))
const put = (o: Row, k: string, v: unknown) => (v === undefined ? without(o, k) : { ...o, [k]: v })
const some = (o: Row) => (Object.keys(o).length ? o : undefined)
const swap = <X,>(a: X[], i: number, v: X | undefined) => (v === undefined ? a.filter((_, n) => n !== i) : a.map((x, n) => (n === i ? v : x)))

// Text and numbers are handed over when the field is left, so one visit is one undo step.
function Text({ value, set, label, place, area, code }: { value: string; set: (v: string) => void; label: string; place?: string; area?: boolean; code?: boolean }) {
  const [draft, edit] = useState(value)
  useEffect(() => edit(value), [value])
  const common = { className: `scn-in${code ? ' scn-code' : ''}`, value: draft, 'aria-label': label, placeholder: place, onBlur: () => draft !== value && set(draft) }
  return area ? <textarea {...common} rows={2} onChange={(e) => edit(e.target.value)} /> : <input {...common} onChange={(e) => edit(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && draft !== value && set(draft)} />
}
function Num({ value, set, label, min, max, place }: { value: unknown; set: (v: number | undefined) => void; label: string; min?: number; max?: number; place?: number }) {
  const shown = typeof value === 'number' ? String(value) : ''
  const [draft, edit] = useState(shown)
  useEffect(() => edit(shown), [shown])
  const done = () => { if (draft === shown) return; const n = Number(draft); set(draft.trim() === '' || !Number.isFinite(n) ? undefined : n) }
  return <input className="scn-in scn-num" type="number" step="any" min={min} max={max} placeholder={place === undefined ? '' : String(place)} value={draft} aria-label={label} onChange={(e) => edit(e.target.value)} onBlur={done} onKeyDown={(e) => e.key === 'Enter' && done()} />
}
function Pick({ value, set, label, of, blank }: { value: string; set: (v: string) => void; label: string; of: [string, string][]; blank?: string }) {
  const known = of.some(([id]) => id === value)
  return <select className="scn-in" value={value} aria-label={label} onChange={(e) => set(e.target.value)}>
    {blank !== undefined || !value ? <option value="">{blank ?? '—'}</option> : null}
    {value && !known ? <option value={value}>{value}</option> : null}
    {of.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
  </select>
}
const X = ({ t, run }: { t: T; run: () => void }) => <button type="button" className="scn-x" aria-label={t('common.delete')} title={t('common.delete')} onClick={run}>✕</button>
const Add = ({ text, run }: { text: string; run: () => void }) => <button type="button" className="scn-btn" onClick={run}>{text}</button>

const entries = (c: Ctx, s: Section): [string, string][] => [...c.content[s].keys()].map((id) => [id, c.names.name(c.content, s, id)] as [string, string]).sort((a, b) => a[1].localeCompare(b[1], c.lang === 'kr' ? 'ko' : c.lang))
const metricNames = (c: Ctx): [string, string][] => c.E.metricIds.map((m) => [m, c.t('era.m_' + m)])

function NamesField({ c, value, set, label, area }: { c: Ctx; value: unknown; set: Set; label: string; area?: boolean }) {
  const v: Row = typeof value === 'string' ? { [c.lang === 'kr' ? 'kr' : 'en']: value } : row(value)
  const codes = [...new Set(['kr', 'en', ...Object.keys(v).map((k) => (k === 'ko' ? 'kr' : k))])]
  return <div className="era-names">{codes.map((k) => <label key={k}><span className="scn-dim">{k.toUpperCase()}</span>
    <Text area={area} label={`${label} ${k.toUpperCase()}`} value={String(v[k] ?? (k === 'kr' ? v.ko : '') ?? '')} set={(s) => set(some(put(k === 'kr' ? without(v, 'ko') : v, k, s || undefined)) as Names | undefined)} /></label>)}</div>
}
function Refs({ c, value, set, label, to }: { c: Ctx; value: unknown; set: Set; label: string; to: Section }) {
  const ids = list<string>(value)
  return <div className="scn-row">{ids.map((id, i) => <span key={id + i} className="era-chip">{c.names.name(c.content, to, id)}<button type="button" aria-label={`${c.t('common.delete')} ${id}`} onClick={() => set(ids.length > 1 ? swap(ids, i, undefined) : undefined)}>✕</button></span>)}
    <Pick value="" blank={c.t('maker.era.add')} label={label} of={entries(c, to).filter(([id]) => !ids.includes(id))} set={(id) => id && set([...ids, id])} /></div>
}
function Table({ c, value, set, label, of, min, max, start = 1 }: { c: Ctx; value: unknown; set: Set; label: string; of: [string, string][]; min: number; max: number; start?: number }) {
  const v = row(value)
  return <div className="era-rows">{Object.entries(v).map(([k, n]) => <div key={k} className="scn-row"><span className="era-key">{of.find(([id]) => id === k)?.[1] ?? k}</span><Num label={`${label} ${k}`} value={n} min={min} max={max} set={(x) => set(some(put(v, k, x)))} /><X t={c.t} run={() => set(some(without(v, k)))} /></div>)}
    <Pick value="" blank={c.t('maker.era.add')} label={label} of={of.filter(([id]) => !(id in v))} set={(id) => id && set({ ...v, [id]: start })} /></div>
}

// ----- weighted factors -----
const kinds = ['metric', 'power', 'tech', 'institution', 'government', 'path', 'group', 'policy'] as const
function sourceIds(c: Ctx, kind: string): [string, string][] {
  if (kind === 'metric') return metricNames(c)
  if (kind === 'policy') return c.E.policyIds.map((p) => [p, c.t('era.p_' + p)])
  const s = c.E.sourceSections[kind]
  return s ? entries(c, s) : []
}
function Factor({ c, value, set }: { c: Ctx; value: string; set: (v: string | undefined) => void }) {
  const sign = /[+-]$/.exec(value)?.[0] ?? '', bare = sign ? value.slice(0, -1) : value, [kind, ...rest] = bare.split('.')
  return <span className="era-factor">
    <Pick label={c.t('maker.era.factorKind')} value={kind} of={kinds.map((k) => [k, c.t('maker.era.k_' + k)])} set={(k) => set(`${k}.${sourceIds(c, k)[0]?.[0] ?? ''}`)} />
    <Pick label={c.t('maker.era.factor')} value={rest.join('.')} of={sourceIds(c, kind)} set={(id) => set(`${kind}.${id}${sign}`)} />
    {kind === 'metric' || kind === 'group' ? <Pick label={c.t('maker.era.part')} value={sign || '='} of={[['=', c.t('maker.era.partAll')], ['+', c.t('maker.era.partOver')], ['-', c.t('maker.era.partUnder')]]} set={(s) => set(bare + (s === '=' ? '' : s))} /> : null}
    <X t={c.t} run={() => set(undefined)} />
  </span>
}
function Terms({ c, value, set, fictional }: { c: Ctx; value: unknown; set: Set; fictional: boolean }) {
  const all = list<Term>(value), refs = [...c.content.references.values()]
  const at = (i: number, v: Term | undefined) => set(all.length === 1 && !v ? undefined : swap(all, i, v))
  return <div className="era-rows">{all.map((x, i) => <div key={i} className="era-term">
    <div className="scn-row"><span className="scn-dim">{c.t('maker.era.weight')}</span><Num label={c.t('maker.era.weight')} min={-20} max={20} value={x.w} set={(w) => at(i, { ...x, w: w ?? 0 })} />
      {list<string>(x.on).length ? null : <span className="scn-dim">{c.t('era.basisLine')}</span>}
      {list<string>(x.on).map((s, n) => <Fragment key={n}>{n ? <b aria-hidden="true">×</b> : null}<Factor c={c} value={s} set={(v) => at(i, { ...x, on: swap(x.on, n, v) })} /></Fragment>)}
      {list<string>(x.on).length < 4 ? <Add text={c.t('maker.era.times')} run={() => at(i, { ...x, on: [...list<string>(x.on), 'metric.admin'] })} /> : null}
      <span className="scn-grow" /><X t={c.t} run={() => at(i, undefined)} /></div>
    {fictional ? null : <div className="scn-row"><span className="scn-dim">{c.t('maker.era.basis')}</span><Pick label={c.t('maker.era.basis')} value={x.basis ?? 'design'} of={[['design', c.t('maker.era.design')], ['evidence', c.t('maker.era.evidence')]]} set={(b) => { const { ref: _, basis: __, ...y } = x; at(i, b === 'evidence' ? { ...y, basis: 'evidence', ref: refs[0]?.id ?? '' } : y) }} />
      {x.basis === 'evidence' ? <Pick label={c.t('maker.era.reference')} value={x.ref ?? ''} of={refs.map((r) => [r.id, r.entry.slice(0, 80)])} set={(ref) => at(i, { ...x, ref })} /> : null}</div>}
  </div>)}<Add text={c.t('maker.era.addTerm')} run={() => set([...all, { on: ['metric.admin'], w: 1 }])} /></div>
}

// ----- conditions -----
const tests = ['tech', 'institution', 'government', 'era', 'economy', 'path', 'metric', 'power', 'group', 'all', 'any', 'not'] as const
function fresh(c: Ctx, k: string): Condition {
  const first = (s: Section) => c.content[s].keys().next().value ?? ''
  if (k === 'all' || k === 'any') return { [k]: [fresh(c, 'tech')] } as Condition
  if (k === 'not') return { not: fresh(c, 'institution') }
  if (k === 'metric') return { metric: 'industry', gte: 50 }
  const id = first(c.E.conditionSections[k])
  return (k === 'power' ? { power: id, gte: 30 } : k === 'group' ? { group: id, gte: 20 } : { [k]: id }) as Condition
}
function Cond({ c, value, set, top = false }: { c: Ctx; value: unknown; set: Set; top?: boolean }) {
  if (!isRow(value)) return <Pick label={c.t('maker.era.condition')} value="" blank={c.t('maker.era.always')} of={tests.map((k) => [k, c.t('maker.era.c_' + k)])} set={(k) => k && set(fresh(c, k))} />
  const v = value, kind = tests.find((k) => k in v) ?? 'tech', group = kind === 'all' || kind === 'any', kids = group ? list<Condition>(v[kind]) : []
  const compare = kind === 'metric' || kind === 'power' || kind === 'group'
  return <div className={`era-cond${top ? '' : ' in'}`}><div className="scn-row">
    <Pick label={c.t('maker.era.condition')} value={kind} of={tests.map((k) => [k, c.t('maker.era.c_' + k)])} set={(k) => set((k === 'all' || k === 'any') ? { [k]: group ? kids : [v] } : k === 'not' ? { not: v } : fresh(c, k))} />
    {group || kind === 'not' ? null : <Pick label={c.t('maker.era.factor')} value={String(v[kind] ?? '')} of={kind === 'metric' ? metricNames(c) : entries(c, c.E.conditionSections[kind])} set={(id) => set({ ...v, [kind]: id })} />}
    {compare ? <><span className="scn-dim">≥</span><Num label={c.t('maker.era.min')} value={v.gte} set={(n) => set(put(v, 'gte', n))} /><span className="scn-dim">≤</span><Num label={c.t('maker.era.max')} value={v.lte} set={(n) => set(put(v, 'lte', n))} /></> : null}
    <span className="scn-grow" /><X t={c.t} run={() => set(undefined)} /></div>
    {group ? <>{kids.map((k, i) => <Cond key={i} c={c} value={k} set={(x) => set(kids.length === 1 && x === undefined ? undefined : { [kind]: swap(kids, i, x as Condition | undefined) })} />)}<Add text={c.t('maker.era.addCondition')} run={() => set({ [kind]: [...kids, fresh(c, 'tech')] })} /></> : null}
    {kind === 'not' ? <Cond c={c} value={v.not} set={(x) => set(x === undefined ? undefined : { not: x })} /> : null}</div>
}

// ----- the rest -----
function Calendar({ c, value, set }: { c: Ctx; value: unknown; set: Set }) {
  if (!isRow(value)) return <Add text={c.t('maker.era.ownCalendar')} run={() => set({ months: Array.from({ length: 12 }, () => ({ days: 30 })), leap: null, hours: 24, minutes: 60, week: 7 })} />
  const v = value, months = list<Row>(v.months), leap = isRow(v.leap) ? v.leap : null
  return <div className="era-rows"><div className="era-months">{months.map((m, i) => <div key={i} className="scn-row"><span className="scn-dim">{i + 1}</span><Text label={`${c.t('maker.era.month')} ${i + 1}`} value={String(m.name ?? '')} set={(s) => set({ ...v, months: swap(months, i, put(m, 'name', s || undefined)) })} /><Num label={`${c.t('maker.era.days')} ${i + 1}`} min={1} max={99} value={m.days} set={(n) => set({ ...v, months: swap(months, i, { ...m, days: n ?? 30 }) })} />{months.length > 1 ? <X t={c.t} run={() => set({ ...v, months: swap(months, i, undefined) })} /> : null}</div>)}</div>
    <div className="scn-row"><Add text={c.t('maker.era.addMonth')} run={() => set({ ...v, months: [...months, { days: 30 }] })} />{(['hours', 'minutes', 'week'] as const).map((k) => <label key={k} className="scn-row"><span className="scn-dim">{c.t('maker.era.' + k)}</span><Num label={c.t('maker.era.' + k)} min={1} max={999} value={v[k]} set={(n) => set(put(v, k, n))} /></label>)}</div>
    <div className="scn-row"><label className="scn-check"><input type="checkbox" checked={!!leap} onChange={(e) => set({ ...v, leap: e.target.checked ? { every: 4, month: 1, days: 1 } : null })} />{c.t('maker.era.leap')}</label>{leap ? (['every', 'month', 'days'] as const).map((k) => <label key={k} className="scn-row"><span className="scn-dim">{c.t('maker.era.leap_' + k)}</span><Num label={c.t('maker.era.leap_' + k)} min={1} max={999} value={leap[k]} set={(n) => set({ ...v, leap: { ...leap, [k]: n ?? 1 } })} /></label>) : null}<span className="scn-grow" /><Add text={c.t('maker.era.realCalendar')} run={() => set(undefined)} /></div></div>
}
/** A list of small records, each with the fields given by `draw`. */
function Records({ c, value, set, blank, draw }: { c: Ctx; value: unknown; set: Set; blank: () => Row; draw: (r: Row, set: (r: Row) => void) => React.ReactNode }) {
  const all = list<Row>(value)
  return <div className="era-rows">{all.map((r, i) => <div key={i} className="era-term"><div className="scn-row"><span className="scn-dim">{i + 1}</span><span className="scn-grow" /><X t={c.t} run={() => set(all.length > 1 ? swap(all, i, undefined) : undefined)} /></div>{draw(r, (x) => set(swap(all, i, x)))}</div>)}<Add text={c.t('maker.era.add')} run={() => set([...all, blank()])} /></div>
}
/** A map whose keys the author writes. */
function Keyed({ c, value, set, draw, place, first }: { c: Ctx; value: unknown; set: Set; place: string; first: unknown; draw: (v: unknown, set: Set) => React.ReactNode }) {
  const v = row(value), [key, edit] = useState('')
  return <div className="era-rows">{Object.entries(v).map(([k, x]) => <div key={k} className="era-term"><div className="scn-row"><b>{k}</b><span className="scn-grow" /><X t={c.t} run={() => set(some(without(v, k)))} /></div>{draw(x, (y) => set({ ...v, [k]: y ?? first }))}</div>)}
    <div className="scn-row"><input className="scn-in" value={key} placeholder={place} aria-label={place} onChange={(e) => edit(e.target.value)} /><button type="button" className="scn-btn" disabled={!key.trim() || key.trim() in v} onClick={() => { set({ ...v, [key.trim()]: first }); edit('') }}>{c.t('maker.era.add')}</button></div></div>
}
function Input({ c, f, value, set, entry }: { c: Ctx; f: Field; value: unknown; set: Set; entry: Row }) {
  const label = c.t('maker.era.f_' + f.k), fictional = entry.kind === 'fictional' || entry.kind === 'projected' || entry.fictional === true
  const choice = (v: string) => c.t((f.k === 'slot' ? 'era.slot_' : f.k === 'lawmaking' ? 'era.law_' : f.k === 'selection' || f.k === 'head' ? 'era.b.selections.' : f.k === 'kind' ? 'era.' : f.k === 'field' ? 'tech.f_' : f.k === 'nature' || f.k === 'sector' ? `tech.${f.k}_` : f.k === 'source' ? 'maker.era.from_' : 'maker.era.o_') + v)
  switch (f.t) {
    case 'names': return <NamesField c={c} value={value} set={set} label={label} area={f.k === 'text'} />
    case 'bool': return <label className="scn-check"><input type="checkbox" checked={value === true} onChange={(e) => set(e.target.checked || undefined)} />{c.t('maker.era.on')}</label>
    case 'num': return <div className="scn-row"><Num label={label} min={f.min} max={f.max} place={f.def} value={value} set={set} /><span className="scn-dim">{f.min} – {f.max}</span></div>
    case 'pick': return <Pick label={label} value={String(value ?? '')} blank={f.must ? undefined : c.t('maker.era.unset')} of={f.of.map((v) => [v, choice(v)])} set={(v) => set(v || undefined)} />
    case 'ref': return <Pick label={label} value={String(value ?? '')} blank={f.must ? undefined : c.t('maker.era.unset')} of={entries(c, f.to)} set={(v) => set(v || undefined)} />
    case 'refs': return <Refs c={c} value={value} set={set} label={label} to={f.to} />
    case 'map': return <Table c={c} value={value} set={set} label={label} of={entries(c, f.to)} min={0} max={f.max ?? 1} start={f.max && f.max < 1 ? 0.1 : 1} />
    case 'effects': return <Table c={c} value={value} set={set} label={label} of={f.k === 'society' ? c.E.societyKeys.map((k) => [k, c.t('tech.s_' + k)]) : f.k === 'terrain' ? c.E.terrainKeys.map((k) => [k, c.t('tech.t_' + k)]) : metricNames(c)} min={-3} max={3} start={0.3} />
    case 'metrics': return <Table c={c} value={value} set={set} label={label} of={f.k === 'sectors' ? c.E.sectorIds.map((s) => [s, c.t('era.sec_' + s)]) : metricNames(c)} min={0} max={100} start={50} />
    case 'cond': return <Cond c={c} value={value} set={set} top />
    case 'terms': return <Terms c={c} value={value} set={set} fictional={fictional} />
    case 'content': return <><input className="scn-in" list="eraDlc" value={String(value ?? '')} aria-label={label} onChange={(e) => set(e.target.value || undefined)} /><datalist id="eraDlc">{c.dlc.map((id) => <option key={id} value={id} />)}</datalist></>
    case 'terminology': { const v = row(value); return <div className="era-rows">{c.E.concepts.map((k) => <div key={k}><span className="scn-lab">{c.t('maker.era.w_' + k)}</span><NamesField c={c} label={c.t('maker.era.w_' + k)} value={v[k]} set={(x) => set(some(put(v, k, x)))} /></div>)}</div> }
    case 'labels': return <Keyed c={c} value={value} set={set} place={c.t('maker.era.labelKey')} first="" draw={(x, s) => <NamesField c={c} label={label} value={x} set={s} />} />
    case 'config': return <Calendar c={c} value={value} set={set} />
    case 'reigns': return <Records c={c} value={value} set={set} blank={() => ({ name: '', from: 1 })} draw={(r, s) => <><NamesField c={c} label={label} value={r.name} set={(n) => s({ ...r, name: n ?? '' })} /><label className="scn-row"><span className="scn-dim">{c.t('maker.era.firstYear')}</span><Num label={c.t('maker.era.firstYear')} value={r.from} set={(n) => s({ ...r, from: n ?? 1 })} /></label></>} />
    case 'rivalries': return <Records c={c} value={value} set={set} blank={() => { const g = entries(c, 'groups'); return { id: 'rivalry-' + (list(value).length + 1), a: g[0]?.[0] ?? '', b: g[1]?.[0] ?? '' } }} draw={(r, s) => <><div className="scn-row"><Text label="id" value={String(r.id ?? '')} set={(id) => s({ ...r, id })} /><Pick label={c.t('maker.era.sideA')} value={String(r.a ?? '')} of={entries(c, 'groups')} set={(a) => s({ ...r, a })} /><span aria-hidden="true">↔</span><Pick label={c.t('maker.era.sideB')} value={String(r.b ?? '')} of={entries(c, 'groups')} set={(b) => s({ ...r, b })} /></div><NamesField c={c} label={c.t('maker.era.f_name')} value={r.name} set={(n) => s(put(r, 'name', n))} /><span className="scn-lab">{c.t('maker.era.driver')}</span><Terms c={c} value={r.driver} set={(d) => s(put(r, 'driver', d))} fictional={fictional} /></>} />
    case 'impacts': return <Records c={c} value={value} set={set} blank={() => ({ metric: 'legitimacy', terms: [{ on: ['metric.information'], w: 0.3 }] })} draw={(r, s) => <><Pick label={c.t('maker.era.k_metric')} value={String(r.metric ?? '')} of={metricNames(c)} set={(metric) => s({ ...r, metric })} /><Terms c={c} value={r.terms} set={(x) => s({ ...r, terms: x ?? [] })} fictional={fictional} /></>} />
    case 'standards': return <Records c={c} value={value} set={set} blank={() => ({ id: 'standard-' + (list(value).length + 1) })} draw={(r, s) => <><Text label="id" code value={String(r.id ?? '')} set={(id) => s({ ...r, id })} /><NamesField c={c} label={c.t('maker.era.f_name')} value={r.name} set={(n) => s(put(r, 'name', n))} /></>} />
    case 'sources': { const ids = list<string>(value), refs = [...c.content.references.values()]; return <div className="scn-row">{ids.map((id, i) => <span key={id} className="era-chip">{(c.content.references.get(id)?.entry ?? id).slice(0, 60)}<button type="button" aria-label={`${c.t('common.delete')} ${id}`} onClick={() => set(ids.length > 1 ? swap(ids, i, undefined) : undefined)}>✕</button></span>)}<Pick value="" blank={c.t('maker.era.add')} label={label} of={refs.filter((r) => !ids.includes(r.id)).map((r) => [r.id, r.entry.slice(0, 80)])} set={(id) => id && set([...ids, id])} /></div> }
    case 'date': { const v = row(value); return <div className="scn-row">{(['year', 'month', 'day'] as const).map((k) => <label key={k} className="scn-row"><span className="scn-dim">{c.t('maker.era.d_' + k)}</span><Num label={c.t('maker.era.d_' + k)} value={v[k]} set={(n) => set(k === 'year' && n === undefined ? undefined : put(v.year === undefined ? { ...v, year: 1 } : v, k, n))} /></label>)}</div> }
    case 'countries': return <Keyed c={c} value={value} set={set} place={c.t('maker.era.countryKey')} first={{}} draw={(x, s) => <>{c.E.countryFields.map((g) => <FieldRow key={g.k} c={c} f={g} entry={row(x)} set={(y) => s(put(row(x), g.k, y))} at="" />)}</>} />
  }
}
function FieldRow({ c, f, entry, set, at, problems = [] }: { c: Ctx; f: Field; entry: Row; set: Set; at: string; problems?: string[] }) {
  const help = 'maker.era.h_' + f.k
  return <div className={`era-field${problems.length ? ' bad' : ''}`} data-at={at || undefined}><span className="scn-lab">{c.t('maker.era.f_' + f.k)}{f.must ? ' *' : ''}</span><Input c={c} f={f} value={entry[f.k]} set={set} entry={entry} />
    {c.has(help) ? <span className="scn-dim">{c.t(help)}</span> : null}{problems.map((p, i) => <span key={i} className="scn-err">{p}</span>)}</div>
}

const REF = ['entry', 'journal', 'pages', 'doi', 'url'] as const
type Part = Section | 'references'
function Trial({ c, starts }: { c: Ctx; starts: [string, string][] }) {
  const [start, pick] = useState(''), [years, set] = useState(100), [alternate, alt] = useState(true)
  const [rows, show] = useState<string[][] | null>(null), id = starts.some(([x]) => x === start) ? start : (starts[0]?.[0] ?? '')
  const run = () => {
    const s = c.E.createState(c.content, c.content.starts.get(id)!, { seed: 7, home: 'a' })
    s.alternate = alternate
    const name = (sec: Section, x: string) => (x ? c.names.name(c.content, sec, x) : '—'), out: string[][] = [], step = Math.max(1, Math.round(years / 10))
    for (let y = 0; y <= years; y++) {
      const a = s.countries.a
      if (y % step === 0) out.push([String(y), name('eras', a.era), name('governments', a.government), name('economies', a.economy), String(a.techs.length), Object.entries(a.paths).filter(([, p]) => p.stage > 0).map(([p]) => name('paths', p)).join(', ') || '—', String(Math.round(a.metrics.unrest))])
      for (let m = 0; m < 12; m++) c.E.advance(c.content, s, { auto: () => true })
    }
    show(out)
  }
  return <div className="scn-card"><div className="scn-h">{c.t('maker.era.trial')}</div><p className="scn-dim">{c.t('maker.era.trialHint')}</p>
    {id ? <><div className="scn-row"><Pick label={c.t('era.startT')} value={id} of={starts} set={pick} /><Num label={c.t('maker.era.years')} min={10} max={300} value={years} set={(n) => set(Math.min(300, Math.max(10, Math.round(n ?? 100))))} /><span className="scn-dim">{c.t('maker.era.years')}</span><label className="scn-check"><input type="checkbox" checked={alternate} onChange={(e) => alt(e.target.checked)} />{c.t('era.alternate')}</label><button type="button" className="scn-btn scn-primary" onClick={run}>{c.t('maker.era.run')}</button></div>
      {rows ? <div className="era-scroll"><table className="era-table"><thead><tr>{[c.t('maker.era.year'), c.t('era.eraT'), c.t('era.govT'), c.t('era.economyT'), c.t('era.techN'), c.t('era.v_paths'), c.t('era.m_unrest')].map((h) => <th key={h}>{h}</th>)}</tr></thead><tbody>{rows.map((r) => <tr key={r[0]}>{r.map((x, i) => <td key={i}>{x}</td>)}</tr>)}</tbody></table></div> : null}</> : <p className="scn-dim">{c.t('era.noStart')}</p>}</div>
}

function Editor({ pack: first, t, lang, E, names, has, dlc, onChange, parse }: Props) {
  const [pack, hold] = useState(first), [part, open] = useState<Part>('eras'), [at, pick] = useState(0), [back, stack] = useState<Pack[]>([]), [ahead, redo] = useState<Pack[]>([])
  const [raw, show] = useState(false), [wrong, fail] = useState(''), form = useRef<HTMLDivElement>(null)
  const apply = (next: Pack) => { hold(next); onChange(next) }
  const change = (next: Pack) => { stack([...back.slice(-49), pack]); redo([]); apply(next) }
  const undo = () => { const last = back.at(-1); if (last) { stack(back.slice(0, -1)); redo([...ahead, pack]); apply(last) } }
  const again = () => { const last = ahead.at(-1); if (last) { redo(ahead.slice(0, -1)); stack([...back, pack]); apply(last) } }
  // What may be pointed at: the built-in content, and everything in the pack that is sound.
  const { content, issues } = useMemo(() => E.checkPack(pack, E.sourcesOf([]), (id) => dlc.includes(id)), [pack, E, dlc])
  const c: Ctx = { t, lang, E, names, has, dlc, content }
  const mine = list<Row>((pack as Row)[part]), entry = mine[at]
  const write = (rows: Row[]) => change(put(pack as Row, part, rows.length ? rows : undefined) as Pack)
  const edit = (k: string, v: unknown) => write(swap(mine, at, put(entry, k, v)))
  const nameOf = (s: Part, e: Row) => (s === 'references' ? String(e.entry ?? '').slice(0, 60) : names.text(e.name) || names.name(content, s, String(e.id ?? ''))) || t('maker.era.unnamed')
  const say = names.issue
  const fieldsOf = (s: Section): Field[] => [...E.common.slice(0, 2), ...E.fields[s], ...E.common.slice(2)]
  const fresh = () => {
    const taken = new Set([...mine.map((e) => e.id), ...(part === 'references' ? content.references.keys() : content[part].keys())])
    let n = 1
    const stem = part === 'references' ? 'source' : part.replace(/s$/, '')
    while (taken.has(`${stem}-${n}`)) n++
    const e: Row = { id: `${stem}-${n}` }
    if (part === 'references') Object.assign(e, { entry: '', journal: '', pages: '', doi: '' })
    else for (const f of E.fields[part]) if (f.must) e[f.k] = f.t === 'pick' ? f.of[0] : f.t === 'ref' ? (entries(c, f.to)[0]?.[0] ?? '') : f.t === 'terms' ? [{ on: [], w: -2 }] : undefined
    write([...mine, e]); pick(mine.length)
  }
  const borrow = (id: string) => { const e = part !== 'references' && content[part].get(id); if (e) { write([...mine, { ...structuredClone(e), replace: true } as Row]); pick(mine.length) } }
  const go = (path: string) => {
    const [s, i, k] = path.split('.')
    if (s !== 'references' && !(E.sections as readonly string[]).includes(s)) return
    open(s as Part); pick(Number(i) || 0); show(false)
    setTimeout(() => { const el = form.current?.querySelector<HTMLElement>(`[data-at="${k}"]`); el?.scrollIntoView({ block: 'center' }); el?.querySelector<HTMLElement>('input, select, textarea, button')?.focus({ preventScroll: true }) }, 30)
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'z' || (e.target as HTMLElement).matches?.('input:not([type=checkbox]), textarea')) return; e.preventDefault(); if (e.shiftKey) again(); else undo() }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  })
  const here = (i: number, k?: string) => issues.filter((x) => (k ? x.path === `${part}.${i}.${k}` || x.path.startsWith(`${part}.${i}.${k}.`) : x.path.startsWith(`${part}.${i}.`) || x.path === `${part}.${i}`))
  const errors = issues.filter((x) => x.level === 'error').length
  return <div className="era-editor">
    <nav className="scn-card era-side" aria-label={t('maker.era.parts')}>
      {[...E.sections, 'references' as const].map((s) => { const n = list((pack as Row)[s]).length, bad = issues.some((x) => x.level === 'error' && x.path.startsWith(s + '.')); return <button key={s} type="button" className={`era-part${s === part ? ' on' : ''}`} aria-current={s === part ? 'true' : undefined} onClick={() => { open(s); pick(0); show(false); fail('') }}>{t('era.sec.' + s)}<span className="scn-n">{bad ? '⚠ ' : ''}{n || ''}</span></button> })}
      <label className="scn-check"><input type="checkbox" checked={(pack as Row).base !== false} onChange={(e) => change(put(pack as Row, 'base', e.target.checked ? undefined : false) as Pack)} />{t('maker.era.useBase')}</label>
      <div className="scn-row"><button type="button" className="scn-btn" disabled={!back.length} onClick={undo}>{t('maker.era.undo')}</button><button type="button" className="scn-btn" disabled={!ahead.length} onClick={again}>{t('maker.era.redo')}</button></div>
    </nav>
    <section className="scn-card era-list"><div className="scn-h">{t('era.sec.' + part)}</div><p className="scn-dim">{t('maker.era.s_' + part)}</p>
      <div className="scn-row"><Add text={t('maker.era.new')} run={fresh} />{part === 'references' ? null : <Pick value="" blank={t('maker.era.copyBase')} label={t('maker.era.copyBase')} of={entries(c, part).filter(([id]) => !mine.some((e) => e.id === id))} set={borrow} />}</div>
      {mine.map((e, i) => <button key={i} type="button" className={`era-item${i === at ? ' on' : ''}`} aria-current={i === at ? 'true' : undefined} onClick={() => { pick(i); show(false); fail('') }}><span>{nameOf(part, e)}</span><small>{here(i).some((x) => x.level === 'error') ? '⚠ ' : ''}{String(e.id ?? '')}</small></button>)}
      {mine.length ? null : <p className="scn-dim">{t('maker.era.empty')}</p>}
    </section>
    <section className="era-form" ref={form}>{entry ? <div className="scn-card"><div className="scn-row"><div className="scn-h scn-grow">{nameOf(part, entry)}</div><Add text={t(raw ? 'maker.era.form' : 'maker.era.json')} run={() => { show(!raw); fail('') }} /><Add text={t('maker.era.duplicate')} run={() => { const { replace: _, ...e } = structuredClone(entry); let n = 2; while (mine.some((x) => x.id === `${e.id}-${n}`)) n++; write([...mine, { ...e, id: `${e.id}-${n}` }]); pick(mine.length) }} /><button type="button" className="scn-btn scn-danger" onClick={() => { write(swap(mine, at, undefined)); pick(Math.max(0, at - 1)) }}>{t('common.delete')}</button></div>
      {here(at).filter((x) => x.path === `${part}.${at}`).map((x, i) => <span key={i} className="scn-err">{say(x)}</span>)}
      {raw ? <><textarea key={part + at} className="scn-in scn-code" rows={24} aria-label={t('maker.era.json')} defaultValue={JSON.stringify(entry, null, 2)} onBlur={(e) => { if (e.target.value === JSON.stringify(entry, null, 2)) return; try { const v = parse(e.target.value); if (!isRow(v)) throw Error(t('maker.era.notEntry')); fail(''); write(swap(mine, at, v)) } catch (x) { fail((x as Error).message) } }} /><span className="scn-err" role="alert">{wrong}</span></>
        : <div key={part + at}><div className="era-field" data-at="id"><span className="scn-lab">id *</span><Text code label="id" value={String(entry.id ?? '')} set={(id) => edit('id', id.trim())} /><span className="scn-dim">{t('maker.era.idHint')}</span></div>
          {part === 'references' ? REF.map((k) => <div key={k} className="era-field" data-at={k}><span className="scn-lab">{t('maker.era.r_' + k)}</span><Text label={t('maker.era.r_' + k)} value={String(entry[k] ?? '')} set={(v) => edit(k, v || (k === 'doi' || k === 'url' ? undefined : ''))} /></div>)
            : fieldsOf(part).map((f) => <FieldRow key={f.k} c={c} f={f} entry={entry} at={f.k} set={(v) => edit(f.k, v)} problems={here(at, f.k).map(say)} />)}</div>}</div> : null}
      <Trial c={c} starts={entries(c, 'starts')} />
      <div className="scn-card" aria-live="polite"><div className="scn-h">{t('maker.era.check')} <span className="scn-n">{errors ? t('maker.era.errors', { n: errors }) : t('maker.era.fine')}</span></div>
        {issues.slice(0, 100).map((x, i) => <button key={i} type="button" className={`era-issue ${x.level}`} onClick={() => go(x.path)}><b>{x.level === 'error' ? t('maker.era.error') : t('maker.era.warning')}</b> {x.path ? <code>{x.path}</code> : null} {say(x)}</button>)}</div>
    </section></div>
}

const roots = new WeakMap<HTMLElement, { root: Root; n: number }>()
/** Draws the editor. Calling it again starts over with other content. */
export function eraEditor(host: HTMLElement, props: Props) {
  const it = roots.get(host) ?? { root: createRoot(host), n: 0 }
  roots.set(host, it)
  it.root.render(<Editor key={++it.n} {...props} />)
}
