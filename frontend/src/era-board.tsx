import { useState, type ReactNode } from 'react'
import { panel } from './panel'
import * as E from './core/eras'
import { TechGraph, type TechProps } from './tech-board'

type Id = string
interface Props {
  content: E.Content
  state: E.State
  /** Changes on every draw. The engine updates the state in place. */
  stamp: number
  view: string
  country: Id
  /** What the government was told at the time. */
  shown: (metric: E.Metric, value: number, month: number) => number
  /** The technology graph, drawn by its own module. */
  tree: TechProps | null
  t: (key: string, values?: Record<string, unknown>) => string
  name: (section: string, id: Id) => string
  date: (month: number) => string
}
const INK = ['var(--era-1)', 'var(--era-2)', 'var(--era-3)']
function Bars({ rows, unit = '%' }: { rows: { key: string; label: string; value: number; mark?: string }[]; unit?: string }) {
  return (
    <div className="era-bars">{rows.map((r) => (
      <div key={r.key} title={`${r.label} ${Math.round(r.value)}${unit}`}>
        <span>{r.label}{r.mark ? ` · ${r.mark}` : ''}</span><i><b style={{ width: `${Math.max(0, Math.min(100, r.value))}%` }} /></i><em>{Math.round(r.value)}{unit}</em>
      </div>
    ))}</div>
  )
}
function Trend({ p }: { p: Props }) {
  const [picked, setPicked] = useState<E.Metric[]>(['industry', 'legitimacy', 'unrest']), [at, setAt] = useState<number | null>(null)
  const h = p.state.history, W = 640, H = 220, L = 34, B = 24, R = 12, T = 10
  if (h.length < 2) return <div className="nw-empty">{p.t('noTrend')}</div>
  const x = (i: number) => L + ((W - L - R) * i) / (h.length - 1), y = (v: number) => T + (H - T - B) * (1 - v / 100)
  const val = (row: E.State['history'][number], k: E.Metric) => p.shown(k, row.x[E.metricIds.indexOf(k)], row.m)
  const hover = at === null || at >= h.length ? h.length - 1 : at
  return (
    <>
      <div className="nw-row">{picked.map((k, i) => (
        <label key={i} className="era-pick"><i style={{ background: INK[i] }} />
          <select className="nw-in" aria-label={p.t('trendPick', { n: i + 1 })} value={k} onChange={(e) => setPicked(picked.map((v, j) => (j === i ? (e.target.value as E.Metric) : v)))}>
            {E.metricIds.map((m) => <option key={m} value={m} disabled={picked.includes(m) && m !== k}>{p.t('m_' + m)}</option>)}
          </select><b>{Math.round(val(h[hover], k))}</b></label>
      ))}<span className="nw-dim">{p.date(h[hover].m)}</span></div>
      <svg className="era-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={p.t('trendT')}
        onPointerMove={(e) => { const b = e.currentTarget.getBoundingClientRect(); setAt(Math.max(0, Math.min(h.length - 1, Math.round((((e.clientX - b.left) / b.width) * W - L) / (W - L - R) * (h.length - 1))))) }} onPointerLeave={() => setAt(null)}>
        {[0, 25, 50, 75, 100].map((v) => <g key={v}><line x1={L} x2={W - R} y1={y(v)} y2={y(v)} className="grid" /><text x={L - 6} y={y(v) + 4} textAnchor="end">{v}</text></g>)}
        <text x={L} y={H - 6}>{p.date(h[0].m)}</text><text x={W - R} y={H - 6} textAnchor="end">{p.date(h[h.length - 1].m)}</text>
        {picked.map((k, i) => <polyline key={i} points={h.map((r, j) => `${x(j)},${y(val(r, k))}`).join(' ')} fill="none" stroke={INK[i]} strokeWidth={2} strokeLinejoin="round" />)}
        {at !== null && at < h.length && <><line x1={x(at)} x2={x(at)} y1={T} y2={H - B} className="cross" />{picked.map((k, i) => <circle key={i} cx={x(at)} cy={y(val(h[at], k))} r={4} fill={INK[i]} className="ring" />)}</>}
      </svg>
      <div className="nw-dim">{p.t('trendHint')}</div>
    </>
  )
}
function Overview({ p }: { p: Props }) {
  const c = p.state.countries[p.country], r = E.read(c)
  const classes = Object.entries(E.classShares(p.content, r)).sort((a, b) => b[1] - a[1])
  return (
    <>
      <h3>{p.t('trendT')}</h3><Trend p={p} />
      <h3>{p.t('powerT')}</h3><Bars rows={Object.entries(c.power).filter(([, v]) => v > 0.005).sort((a, b) => b[1] - a[1]).map(([id, v]) => ({ key: id, label: p.name('powers', id), value: 100 * v }))} />
      <h3>{p.t('classT')}</h3><Bars rows={classes.map(([id, v]) => ({ key: id, label: p.name('classes', id), value: 100 * v }))} />
    </>
  )
}
function Order({ p }: { p: Props }) {
  const c = p.state.countries[p.country], rows = Object.entries(c.groups).sort((a, b) => b[1].influence - a[1].influence)
  return <><h3>{p.t('groupT')}</h3><div className="nw-dim">{p.t('groupHint')}</div>
    <Bars rows={rows.map(([id, g]) => ({ key: id, label: p.name('groups', id), value: 100 * g.influence, mark: p.t(g.stance > 0.15 ? 'for' : g.stance < -0.15 ? 'against' : 'neutral') }))} /></>
}
function Paths({ p }: { p: Props }) {
  const c = p.state.countries[p.country]
  return <>{[...p.content.paths.values()].filter((x) => p.state.alternate || x.kind !== 'fictional').map((x) => {
    const z = c.paths[x.id]?.z ?? 0
    return <div key={x.id}><h3>{p.name('paths', x.id)} <small className="nw-dim">{p.t(x.kind)}</small></h3><Bars rows={[{ key: 'z', label: p.t('strength'), value: 100 * z }]} />
      <div className="era-why">{E.reasons(E.read(c), x.score).slice(0, 6).map((y, i) => <span key={i}>{y.value > 0 ? '▲' : '▼'} {y.on.map((s) => { const [k, ...rest] = s.replace(/[+-]$/, '').split('.'), id = rest.join('.'); return k === 'metric' ? p.t('m_' + id) : k === 'policy' ? p.t('p_' + id) : k ? p.name(E.sourceSections[k], id) : '' }).join(' × ') || p.t('basisLine')} {(y.value > 0 ? '+' : '') + y.value.toFixed(1)}</span>)}</div></div>
  })}</>
}
const boards: Record<string, (x: { p: Props }) => ReactNode> = { overview: Overview, order: Order, tech: ({ p }) => (p.tree ? <TechGraph p={p.tree} /> : null), paths: Paths }
export const eraBoard = panel((p: Props) => {
  const Board = boards[p.view] ?? Overview
  return <div className="era-board" data-era={p.view}><Board p={p} /></div>
})
