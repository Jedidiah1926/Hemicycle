// The right-hand side of Nation › Technology: graph, list, spread, population
// and comparison. Nothing here changes the game; clicks are handed back.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { panel } from './panel'
import * as E from './core/eras'
import * as T from './core/technology'

type Id = string
export interface TechProps {
  content: E.Content
  state: E.State
  /** Changes on every draw. The engine updates the state in place. */
  stamp: number
  view: string
  country: Id
  tech: Id
  /** Steps to the chosen technology. */
  route: Id[]
  /** Months until technologies on the list are finished. */
  due: Map<Id, number>
  regions: T.Region[]
  pick: (id: Id) => void
  t: (key: string, values?: Record<string, unknown>) => string
  name: (section: string, id: Id) => string
  metric: (id: string) => string
  countryName: (id: Id) => string
  date: (months: number) => string
}
const pct = (v: number) => `${Math.round(100 * v)}%`
type Props = TechProps
type View = { sx: number; sy: number; zoom: number; w: number; h: number }
type Mount = { setZoom: (v: number, p?: { x: number; y: number }) => void; zoomBy: (v: number) => void; fit: () => void; destroy: () => void }
declare global { interface Window { HemiTreeViewport?: { mount: (wrap: HTMLElement, tree: HTMLElement, o: Record<string, unknown>) => Mount } } }

const stages: T.Stage[] = ['open', 'queued', 'pilot', 'market', 'spreading', 'general', 'fading', 'shut']
const toneOf = (s: T.Stage) => (s === 'shut' ? 'shut' : s === 'open' || s === 'queued' ? 'open' : 'known')
type Filter = { text: string; field: string; era: string; stage: string }
const none: Filter = { text: '', field: '', era: '', stage: '' }
const fits = (p: Props, r: E.Reading, t: E.TechEntry, f: Filter) => {
  if (f.field && t.field !== f.field) return false
  if (f.era && t.era !== f.era) return false
  if (f.stage) { const s = T.stageOf(p.content, r, t); if (f.stage === 'known' ? !r.techs.has(t.id) : f.stage === 'open' ? s !== 'open' && s !== 'queued' : f.stage !== s) return false }
  const q = f.text.trim().toLowerCase()
  return !q || p.name('techs', t.id).toLowerCase().includes(q) || t.id.includes(q)
}
/** Filters stay as they were when the graph and the list are switched. */
let kept: Filter = none
function Filters({ p, f, set, n, of, next }: { p: Props; f: Filter; set: (f: Filter) => void; n: number; of: number; next?: () => void }) {
  const change = (k: keyof Filter) => (e: { target: { value: string } }) => set({ ...f, [k]: e.target.value })
  return (
    <div className="tech-tools" role="search">
      <input className="nw-in tech-find" type="search" value={f.text} placeholder={p.t('search')} aria-label={p.t('search')} onChange={change('text')} onKeyDown={(e) => { if (e.key === 'Enter' && next) { e.preventDefault(); next() } }} />
      <select className="nw-in" value={f.field} aria-label={p.t('field')} onChange={change('field')}><option value="">{p.t('allFields')}</option>{E.techFields.map((x) => <option key={x} value={x}>{p.t('f_' + x)}</option>)}</select>
      <select className="nw-in" value={f.era} aria-label={p.t('era')} onChange={change('era')}><option value="">{p.t('allEras')}</option>{[...p.content.eras.keys()].map((x) => <option key={x} value={x}>{p.name('eras', x)}</option>)}</select>
      <select className="nw-in" value={f.stage} aria-label={p.t('stage')} onChange={change('stage')}><option value="">{p.t('allStages')}</option><option value="known">{p.t('st_known')}</option>{stages.map((x) => <option key={x} value={x}>{p.t('st_' + x)}</option>)}</select>
      <span className="tech-count">{p.t('shownN', { n, of })}</span>
      <button type="button" className="nw-btn" disabled={f === none || Object.values(f).every((v) => !v)} onClick={() => set(none)}>{p.t('clear')}</button>
    </div>
  )
}
const useFilter = (): [Filter, (f: Filter) => void] => { const [f, set] = useState(kept); return [f, (x) => { kept = x; set(x) }] }
const visible = (p: Props, r: E.Reading) => (t: E.TechEntry) => p.state.alternate || t.kind !== 'fictional' || r.techs.has(t.id)
const status = (p: Props, r: E.Reading, t: E.TechEntry, s: T.Stage) => {
  const done = r.c.progress[t.id] ?? 0, due = p.due.get(t.id)
  return s === 'open' || s === 'queued' ? `${p.t('st_' + s)} ${pct(done)}${due ? ` · ${p.date(due)}` : ''}` : s === 'shut' ? p.t('st_shut') : s === 'pilot' ? `${p.t('st_pilot')} ${pct(r.c.pilot[t.id] ?? 0)}` : s === 'fading' ? p.t('st_fading') : `${p.t('st_' + s)} ${pct(T.share(r, t.id))}`
}

// ----- the graph -----
let camera: { zoom: number; left: number; top: number } | null = null
export function TechGraph({ p }: { p: Props }) {
  const r = E.read(p.state.countries[p.country]), show = visible(p, r)
  const extra = [...r.techs].filter((id) => p.content.techs.get(id)?.kind === 'fictional').length
  // Places depend on the list of technologies and on nothing that happens in the game.
  const map = useMemo(() => T.layout(p.content, show), [p.content, p.state.alternate, p.state.alternate ? 0 : extra])
  const wrap = useRef<HTMLDivElement>(null), tree = useRef<HTMLDivElement>(null), view = useRef<Mount | null>(null)
  const [at, setAt] = useState<View>({ sx: camera?.left ?? 0, sy: camera?.top ?? 0, zoom: camera?.zoom ?? 0.9, w: 1000, h: 600 }), [f, filter] = useFilter(), turn = useRef(0)
  const centre = (id: Id) => {
    const a = map.places.get(id), w = wrap.current
    if (!a || !w || !view.current) return
    const z = camera?.zoom ?? 1
    if (z < 0.55) view.current.setZoom(0.9)
    const now = z < 0.55 ? 0.9 : z
    w.scrollLeft = (a.x + T.CARD.w / 2) * now - w.clientWidth / 2
    w.scrollTop = (a.y + T.CARD.h / 2) * now - w.clientHeight / 2
  }
  useEffect(() => {
    const w = wrap.current!, first = !camera
    const change = (v: { zoom: number; left: number; top: number }) => { camera = v; setAt({ sx: v.left, sy: v.top, zoom: v.zoom, w: w.clientWidth, h: w.clientHeight }) }
    view.current = window.HemiTreeViewport?.mount(w, tree.current!, { zoom: camera?.zoom ?? 0.9, left: camera?.left, top: camera?.top, onChange: change }) ?? null
    const scroll = () => change({ zoom: camera?.zoom ?? 0.9, left: w.scrollLeft, top: w.scrollTop })
    w.addEventListener('scroll', scroll, { passive: true })
    const size = new ResizeObserver(scroll)
    size.observe(w)
    // The first look is at what can be worked on now.
    if (first) { const go = p.tech || p.state.countries[p.country].focus || T.open(p.content, r, p.state.alternate)[0]?.id; if (go) centre(go) }
    return () => { view.current?.destroy(); w.removeEventListener('scroll', scroll); size.disconnect() }
  }, [map])
  const list = [...map.places.values()], hits = list.filter((a) => fits(p, r, p.content.techs.get(a.id)!, f)), narrowed = Object.values(f).some(Boolean)
  useEffect(() => { turn.current = 0; if (narrowed && hits.length && !hits.some((a) => inView(a, at, 0))) centre(hits[0].id) }, [f])
  const next = () => { if (hits.length) { centre(hits[turn.current % hits.length].id); turn.current++ } }
  const chosen = p.content.techs.get(p.tech), before = T.needs(chosen?.requires), after = T.followers(p.content).get(p.tech) ?? []
  const near = new Set([...before.map((n) => n.id), ...after]), way = new Set(p.route), match = new Set(hits.map((a) => a.id))
  // Lines are drawn for the chosen technology and the way to it only. All of them at once could not be read.
  const wires: { k: string; d: string; kind: string }[] = []
  const line = (from: Id, to: Id, kind: string) => { const a = map.places.get(from), b = map.places.get(to); if (a && b) wires.push({ k: `${kind}${from}>${to}`, kind, d: T.wire(a, b).map(([x, y], i) => `${i ? 'L' : 'M'}${x},${y}`).join('') }) }
  for (const id of p.route) if (id !== p.tech) for (const n of T.needs(p.content.techs.get(id)?.requires)) if (way.has(n.id)) line(n.id, id, 'way')
  if (chosen) { for (const n of before) line(n.id, chosen.id, n.optional ? 'before or' : 'before'); for (const id of after) line(chosen.id, id, 'after') }
  const far = at.zoom < 0.5
  return (
    <>
      <Filters p={p} f={f} set={filter} n={hits.length} of={list.length} next={next} />
      <div className="tech-tools">
        <button type="button" className="nw-btn" aria-label={p.t('zoomOut')} title={p.t('zoomOut')} onClick={() => view.current?.zoomBy(-0.15)}>−</button>
        <span className="tech-zoom">{pct(at.zoom)}</span>
        <button type="button" className="nw-btn" aria-label={p.t('zoomIn')} title={p.t('zoomIn')} onClick={() => view.current?.zoomBy(0.15)}>+</button>
        <button type="button" className="nw-btn" onClick={() => view.current?.fit()}>{p.t('fit')}</button>
        <button type="button" className="nw-btn" disabled={!chosen} onClick={() => centre(p.tech)}>{p.t('toChosen')}</button>
        {narrowed ? <button type="button" className="nw-btn" disabled={!hits.length} onClick={next}>{p.t('nextHit')}</button> : null}
        <span className="tech-key"><i className="before" />{p.t('k_before')}<i className="or" />{p.t('k_or')}<i className="after" />{p.t('k_after')}<i className="way" />{p.t('k_way')}</span>
      </div>
      <div className="tech-frame">
        <div className="tech-corner" />
        <div className="tech-eras" aria-hidden="true">{map.bands.map((b) => { const left = Math.max(0, b.x * at.zoom - at.sx), right = (b.x + b.w) * at.zoom - at.sx; return right > left ? <span key={b.era} style={{ left, width: right - left }}>{p.name('eras', b.era)}</span> : null })}</div>
        <div className="tech-fields" aria-hidden="true">{map.lanes.map((l) => { const top = Math.max(0, l.y * at.zoom - at.sy), end = (l.y + l.h) * at.zoom - at.sy; return end - top > 12 ? <span key={l.field} style={{ top, height: end - top }}>{p.t('f_' + l.field)}</span> : null })}</div>
        <div className="tech-map era-tree" ref={wrap} role="group" tabIndex={0} aria-label={p.t('graphT')}>
          <div><div ref={tree} className={far ? 'far' : ''} style={{ width: map.width, height: map.height }}>
            {map.lanes.map((l) => <div key={l.field} className="tech-lane" style={{ top: l.y, height: l.h, width: map.width }} />)}
            <svg width={map.width} height={map.height} aria-hidden="true">{wires.map((w) => <path key={w.k} d={w.d} className={w.kind} />)}</svg>
            {list.filter((a) => inView(a, at, 200) || a.id === p.tech).map((a) => {
              const t = p.content.techs.get(a.id)!, s = T.stageOf(p.content, r, t), name = p.name('techs', a.id), sub = status(p, r, t, s), part = r.techs.has(a.id) ? T.share(r, a.id) : r.c.progress[a.id] ?? 0
              return (
                <button key={a.id} type="button" data-node="" data-tech={a.id} aria-pressed={a.id === p.tech} title={`${name} — ${sub}`}
                  className={`era-tech tech-node ${toneOf(s)}${s === 'fading' ? ' fading' : ''}${near.has(a.id) ? ' near' : ''}${way.has(a.id) ? ' way' : ''}${narrowed && !match.has(a.id) ? ' off' : ''}`}
                  style={{ left: a.x, top: a.y, width: T.CARD.w, height: T.CARD.h }} onClick={() => p.pick(a.id)}>
                  <span>{name}</span><small>{sub}</small><i style={{ width: pct(part) }} />
                </button>
              )
            })}
          </div></div>
        </div>
      </div>
      <div className="nw-dim">{p.t('graphHint')}</div>
    </>
  )
}
const inView = (a: T.Place, v: View, margin: number) => (a.x + T.CARD.w) * v.zoom > v.sx - margin && a.x * v.zoom < v.sx + v.w + margin && (a.y + T.CARD.h) * v.zoom > v.sy - margin && a.y * v.zoom < v.sy + v.h + margin

// ----- the list -----
const PAGE = 120
type Key = 'name' | 'field' | 'era' | 'stage' | 'part' | 'cost'
function List({ p }: { p: Props }) {
  const r = E.read(p.state.countries[p.country]), [f, filter] = useFilter(), [sort, order] = useState<[Key, 1 | -1]>(['stage', 1]), [most, more] = useState(PAGE)
  useEffect(() => more(PAGE), [f])
  const eras = [...p.content.eras.keys()], all = [...p.content.techs.values()].filter(visible(p, r))
  const rows = all.filter((t) => fits(p, r, t, f)).map((t) => { const s = T.stageOf(p.content, r, t); return { t, s, name: p.name('techs', t.id), part: r.techs.has(t.id) ? T.share(r, t.id) : r.c.progress[t.id] ?? 0 } })
  const value: Record<Key, (x: (typeof rows)[number]) => number | string> = { name: (x) => x.name, field: (x) => E.techFields.indexOf(x.t.field as E.TechField), era: (x) => eras.indexOf(x.t.era ?? ''), stage: (x) => stages.indexOf(x.s), part: (x) => x.part, cost: (x) => x.t.cost ?? 10 }
  rows.sort((a, b) => { const x = value[sort[0]](a), y = value[sort[0]](b); return (typeof x === 'string' ? x.localeCompare(y as string) : x - (y as number)) * sort[1] || a.name.localeCompare(b.name) })
  const head = (k: Key) => <th key={k} aria-sort={sort[0] === k ? (sort[1] > 0 ? 'ascending' : 'descending') : 'none'}><button type="button" className="tech-sort" onClick={() => order([k, sort[0] === k ? (-sort[1] as 1 | -1) : 1])}>{p.t('col_' + k)}<span aria-hidden="true">{sort[0] === k ? (sort[1] > 0 ? ' ▲' : ' ▼') : ''}</span></button></th>
  return (
    <>
      <Filters p={p} f={f} set={filter} n={rows.length} of={all.length} />
      <div className="pvk-scroll tech-list"><table className="pp-table"><thead><tr>{(['name', 'field', 'era', 'stage', 'part', 'cost'] as const).map(head)}</tr></thead>
        <tbody>{rows.slice(0, most).map(({ t, s, name, part }) => (
          <tr key={t.id} className={t.id === p.tech ? 'on' : ''}><td><button type="button" className="fx-link" data-tech={t.id} aria-pressed={t.id === p.tech} onClick={() => p.pick(t.id)}>{name}</button></td><td>{t.field ? p.t('f_' + t.field) : '—'}</td><td>{t.era ? p.name('eras', t.era) : '—'}</td>
            <td>{p.t('st_' + s)}{p.due.has(t.id) ? <small className="nw-dim"> {p.date(p.due.get(t.id)!)}</small> : null}</td><td>{pct(part)}</td><td>{t.cost ?? 10}</td></tr>
        ))}</tbody></table></div>
      {rows.length > most ? <button type="button" className="nw-btn" onClick={() => more(most + PAGE)}>{p.t('more', { n: Math.min(PAGE, rows.length - most) })}</button> : null}
      {rows.length ? null : <div className="nw-empty">{p.t('noHit')}</div>}
    </>
  )
}

// ----- bars -----
type Bar = { key: string; label: string; value: number; mark?: number; note?: string; on?: () => void }
function Bars({ rows, markLabel }: { rows: Bar[]; markLabel?: string }) {
  return <div className={`tech-bars${rows.some((x) => x.note) ? '' : ' plain'}`}>{rows.map((x) => (
    <div key={x.key} title={`${x.label} ${pct(x.value)}${x.mark === undefined ? '' : ` · ${markLabel} ${pct(x.mark)}`}`}>
      {x.on ? <button type="button" className="fx-link" onClick={x.on}>{x.label}</button> : <span>{x.label}</span>}
      <i><b style={{ width: pct(Math.min(1, x.value)) }} />{x.mark === undefined ? null : <u style={{ left: pct(Math.min(1, x.mark)) }} />}</i><em>{pct(x.value)}</em>{x.note ? <small>{x.note}</small> : null}
    </div>
  ))}</div>
}
function Timeline({ p }: { p: Props }) {
  const c = p.state.countries[p.country], r = E.read(c), queue = c.research.queue.filter((id) => p.content.techs.has(id)).slice(0, 40), last = Math.max(1, ...queue.map((id) => p.due.get(id) ?? 0)), l = T.levels(p.content, r)
  return (
    <>
      <h3>{p.t('timelineT')}</h3>
      {queue.length ? <div className="tech-time">{queue.map((id) => { const m = p.due.get(id); return (
        <div key={id}><button type="button" className="fx-link" onClick={() => p.pick(id)}>{p.name('techs', id)}</button><i><b style={{ width: m ? pct(m / last) : '100%' }} className={m ? '' : 'late'} /></i><small>{m ? `${p.date(m)} · ${p.t('inMonths', { n: m })}` : p.t('late')}</small></div>) })}</div> : <div className="nw-empty">{p.t('noQueue')}</div>}
      <div className="nw-dim">{p.t('timelineHint')}</div>
      <h3>{p.t('levelsT')}</h3><Bars rows={E.techFields.map((k) => ({ key: k, label: p.t('f_' + k), value: l.fields[k] / 100 }))} />
    </>
  )
}
function Spread({ p }: { p: Props }) {
  const c = p.state.countries[p.country], r = E.read(c), t = p.content.techs.get(p.tech), going = Object.entries(c.adoption).filter(([id]) => p.content.techs.has(id)).sort((a, b) => b[1] - a[1])
  const local = t && r.techs.has(t.id) ? T.regional(p.regions, t, T.share(r, t.id), c.research.hubs) : {}
  return (
    <>
      <h3>{p.t('spreadT')}</h3>
      {going.length ? <Bars markLabel={p.t('ceiling')} rows={going.map(([id, v]) => { const x = p.content.techs.get(id)!, top = T.ceiling(r, x); return { key: id, label: p.name('techs', id), value: v, mark: top.value, note: v > top.value * 0.8 ? p.t('l_' + top.limit) : '', on: () => p.pick(id) } })} /> : <div className="nw-empty">{p.t('noSpread')}</div>}
      <div className="nw-dim">{p.t('spreadHint')}</div>
      {t && r.techs.has(t.id) ? <><h3>{p.t('regionsT', { a: p.name('techs', t.id) })}</h3>
        {p.regions.length > 1 ? <Bars rows={p.regions.map((x) => ({ key: x.id, label: (c.research.hubs.includes(x.id) ? '★ ' : '') + (x.name ?? x.id), value: local[x.id] ?? 0 })).sort((a, b) => b.value - a.value).slice(0, 60)} /> : <div className="nw-empty">{p.t('oneRegion')}</div>}
        <div className="nw-dim">{p.t('regionsHint')}</div></> : null}
    </>
  )
}
function Society({ p }: { p: Props }) {
  const r = E.read(p.state.countries[p.country]), a = T.profile(p.content, r), mine = T.regionPaths(p.content, r, p.state.alternate)
  const rows = useMemo(() => p.regions.slice(0, 40).map((x) => ({ x, paths: T.regionPaths(p.content, T.inRegion(p.content, r, p.regions, x.id), p.state.alternate).slice(0, 3) })), [p.stamp])
  return (
    <>
      <h3>{p.t('profileT')}</h3>
      <div className="pvk-stats">{[[p.t('era'), p.name('eras', a.era)], [p.t('level'), a.level.toFixed(1)], [p.t('power'), a.power[0] ? `${p.name('powers', a.power[0].id)} ${pct(a.power[0].share)}` : '—'], [p.t('town'), p.t('town_' + a.town)], [p.t('order'), p.name('governments', a.government)], [p.t('economy'), p.name('economies', a.economy)]].map(([k, v]) => <div key={k}><span>{k}</span><b>{v}</b></div>)}</div>
      <div className="nw-dim">{p.t('profileHint')}</div>
      <h3>{p.t('pathsT')}</h3>{mine.length ? <Bars rows={mine.map((x) => ({ key: x.id, label: p.name('paths', x.id), value: x.z }))} /> : <div className="nw-empty">{p.t('noPath')}</div>}
      {p.regions.length > 1 ? <><h3>{p.t('regionPathsT')}</h3><div className="pvk-scroll"><table className="pp-table"><thead><tr><th>{p.t('region')}</th><th>{p.t('pathsT')}</th></tr></thead><tbody>{rows.map(({ x, paths }) => <tr key={x.id}><td>{x.name ?? x.id}</td><td>{paths.map((q) => `${p.name('paths', q.id)} ${pct(q.z)}`).join(' · ') || '—'}</td></tr>)}</tbody></table></div><div className="nw-dim">{p.t('regionPathsHint')}</div></> : null}
    </>
  )
}
function World({ p }: { p: Props }) {
  const all = useMemo(() => Object.entries(p.state.countries).map(([id, c]) => ({ id, l: T.levels(p.content, E.read(c)) })), [p.stamp]), mine = all.find((x) => x.id === p.country)!, rest = all.filter((x) => x !== mine)
  if (!rest.length) return <div className="nw-empty">{p.t('alone')}</div>
  const mean = (k: E.TechField) => rest.reduce((n, x) => n + x.l.fields[k], 0) / rest.length
  return (
    <>
      <h3>{p.t('gapT')}</h3><Bars markLabel={p.t('average')} rows={E.techFields.map((k) => ({ key: k, label: p.t('f_' + k), value: mine.l.fields[k] / 100, mark: mean(k) / 100 }))} /><div className="nw-dim">{p.t('gapHint')}</div>
      <h3>{p.t('rankT')}</h3><Bars rows={[...all].sort((a, b) => b.l.all - a.l.all).slice(0, 60).map((x) => ({ key: x.id, label: (x === mine ? '★ ' : '') + p.countryName(x.id), value: x.l.all / 100 }))} />
    </>
  )
}
const boards: Record<string, (x: { p: Props }) => ReactNode> = { tree: TechGraph, list: List, spread: Spread, society: Society, world: World }
export const techBoard = panel((p: Props) => {
  const Board = boards[p.view] ?? Timeline
  return <div className="era-board tech-board" data-tech-view={p.view}><Board p={p} /></div>
})
