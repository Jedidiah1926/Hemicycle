import type { ReactNode } from 'react'
import { panel } from './panel'
import * as X from './core/international'
import type { Estimate } from './core/international/sanctions'

type Id = string
interface Props {
  world: X.World
  /** Changes on every draw. The engine updates the world in place. */
  stamp: number
  view: string
  mode: string
  at: Id
  home: Id
  good: Id
  treaty: Id
  org: Id
  motion: Id
  trial: { target: Id; rows: Estimate[] } | null
  t: (key: string, values?: Record<string, unknown>) => string
  name: (id: Id) => string
  goodName: (id: Id) => string
  color: (id: Id) => string
  orgName: (o: X.Organization) => string
  treatyName: (t: X.Treaty) => string
  setMode: (mode: string) => void
  pick: (id: Id) => void
  pickGood: (id: Id) => void
}
const one = (v: number) => (Math.abs(v) < 0.05 ? '0' : (Math.round(v * 10) / 10).toLocaleString())
const cut = (s: string, n = 14) => (s.length > n ? s.slice(0, n - 1) + '…' : s)
const signed = (v: number) => (v > 0.05 ? '+' : '') + one(v) + '%'

/** Fixed slots: the order of the country list decides the place, so choosing
 *  another country never moves a card. Big worlds show the closest states. */
function shown(p: Props, center: Id, ranked: Id[]) {
  const all = Object.keys(p.world.countries)
  if (all.length <= 16) return all
  const keep = new Set([center, p.home, ...ranked.slice(0, 14)])
  return all.filter((id) => keep.has(id))
}
interface Edge { id: Id; width: number; label: string; tone?: string; dash?: boolean }
function Ring({ p, center, ids, edges }: { p: Props; center: Id; ids: Id[]; edges: Edge[] }) {
  const w = 720, h = 500, rx = 282, ry = 205
  const place = Object.fromEntries(ids.map((id, i) => {
    const a = i / ids.length * Math.PI * 2 - Math.PI / 2
    return [id, [w / 2 + rx * Math.cos(a), h / 2 + ry * Math.sin(a)] as const]
  }))
  return (
    <svg className="fx-svg" viewBox={`0 0 ${w} ${h}`} role="group" aria-label={p.t('v_' + p.view)}>
      {edges.filter((e) => place[e.id] && e.id !== center).map((e) => {
        const [x, y] = place[center], [u, v] = place[e.id]
        return (
          <line key={e.id} data-edge={e.id} x1={x} y1={y} x2={u} y2={v} stroke={e.tone ?? 'currentColor'} strokeWidth={Math.max(1, e.width)}
            strokeDasharray={e.dash ? '5 5' : undefined} opacity={0.75}><title>{`${p.name(center)} – ${p.name(e.id)}: ${e.label}`}</title></line>
        )
      })}
      {ids.map((id) => {
        const [x, y] = place[id], edge = edges.find((e) => e.id === id)
        return (
          <g key={id} className={'fx-node' + (id === center ? ' on' : '')} data-node={id} transform={`translate(${x} ${y})`} role="button" tabIndex={0}
            aria-pressed={id === center} aria-label={p.name(id)} onClick={() => p.pick(id)}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); p.pick(id) } }}>
            <rect x={-62} y={-19} width={124} height={38} style={{ fill: 'var(--fx-card)' }} />
            <rect x={-62} y={-19} width={5} height={38} style={{ fill: p.color(id), stroke: 'none' }} />
            <text textAnchor="middle" y={edge && id !== center ? -2 : 4}>{cut(p.name(id))}</text>
            {edge && id !== center && <text className="dim" textAnchor="middle" y={12}>{edge.label}</text>}
          </g>
        )
      })}
    </svg>
  )
}
function Table({ heads, rows }: { heads: ReactNode[]; rows: ReactNode[][] }) {
  return (
    <div className="pvk-scroll"><table className="pp-table">
      <thead><tr>{heads.map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
      <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
    </table></div>
  )
}
/** Bars share one zero line so that signs can be compared. */
function Bars({ rows, unit = '%' }: { rows: { key: string; label: string; value: number }[]; unit?: string }) {
  const top = Math.max(unit ? 1 : 1e-9, ...rows.map((r) => Math.abs(r.value))), low = rows.some((r) => r.value < 0)
  const zero = low ? 50 : 0, size = low ? 50 : 100
  return (
    <div className="fx-bars">{rows.flatMap((r) => [
      <span key={r.key + 'l'}>{r.label}</span>,
      <i key={r.key + 'b'}><b style={{ left: (r.value < 0 ? zero - Math.abs(r.value) / top * size : zero) + '%', width: Math.abs(r.value) / top * size + '%', background: r.value < 0 ? '#e5484d' : '#3e8ecf' }} /></i>,
      <span key={r.key + 'v'}>{one(r.value)}{unit}</span>,
    ])}</div>
  )
}
const tone = (v: number) => (v > 25 ? '#3ecf8e' : v < -25 ? '#e5484d' : '#8a94a3')

function Relations({ p }: { p: Props }) {
  const w = p.world, ranked = X.salient(w, p.at, 30), ids = shown(p, p.at, ranked)
  const affinity = (a: Id, b: Id) => X.relation(w, a, b).affinity
  const picker = (
    <label className="pvk-f"><span>{p.t('display')}</span>
      <select className="nw-in" value={p.mode} data-board="mode" onChange={(e) => p.setMode(e.currentTarget.value)}>
        {['network', 'matrix', 'compare'].map((m) => <option key={m} value={m}>{p.t('mode_' + m)}</option>)}
      </select>
    </label>
  )
  if (p.mode === 'matrix') return (
    <>{picker}<h3>{p.t('matrixT')}</h3><div className="nw-dim">{p.t('matrixHint')}</div>
      <div className="fx-matrix"><table><thead><tr><th />{ids.map((b) => <th key={b} title={p.name(b)}>{cut(p.name(b), 6)}</th>)}</tr></thead>
        <tbody>{ids.map((a) => <tr key={a}><th>{cut(p.name(a), 12)}</th>{ids.map((b) => {
          const v = a === b ? null : affinity(a, b)
          return <td key={b} title={`${p.name(a)} → ${p.name(b)}`} style={v == null ? undefined : { background: v > 0 ? `rgba(62,207,142,${v / 130})` : `rgba(229,72,77,${-v / 130})` }}>{v == null ? '·' : Math.round(v)}</td>
        })}</tr>)}</tbody></table></div></>
  )
  if (p.mode === 'compare') {
    const a = w.countries[p.home], b = w.countries[p.at]
    const keys = ['democracy', 'stability', 'approval', 'legislature', 'ideology', 'percapita', 'manuf', 'agri', 'resources', 'openness', 'military', 'infra'] as const
    return (
      <>{picker}<h3>{p.name(p.home)} · {p.name(p.at)}</h3>
        <Table heads={[p.t('measure'), p.name(p.home), p.name(p.at)]} rows={[
          [p.t('p_gdp'), one(a.profile.gdp), one(b.profile.gdp)],
          ...keys.map((k) => [p.t('p_' + k), one(X.trait(a, k)), one(X.trait(b, k)) + (b.estimated.includes(k) ? ' *' : '')]),
          [p.t('might'), one(X.might(a)), one(X.might(b))],
        ]} />
        <div className="nw-dim">{p.t('similar', { n: Math.round(X.similarity(a, b)), m: Math.round(X.closeness(a, b)), d: Math.round(100 * X.complement(w, p.home, p.at)) })}</div>
        <h3>{p.t('whyT', { a: p.name(p.at) })}</h3>
        <Bars unit="" rows={X.response(w, 'summit', p.home, p.at).parts.map((x) => ({ key: x.key, label: p.t('w_' + x.key), value: x.value }))} />
        <div className="nw-dim">{p.t('whyHint')}</div></>
    )
  }
  return (
    <>{picker}<h3>{p.t('networkT', { a: p.name(p.at) })}</h3><div className="nw-dim">{p.t('networkHint')}</div>
      <Ring p={p} center={p.at} ids={ids} edges={ids.filter((id) => id !== p.at).map((id) => {
        const v = affinity(p.at, id), s = X.status(w, p.at, id)
        return { id, width: 1 + Math.abs(v) / 18, tone: tone(v), dash: !X.tied(w, p.at, id), label: s ? p.t('s_' + s) : (v > 0 ? '+' : '') + Math.round(v) }
      })} /></>
  )
}
const order = ['negotiating', 'agreed', 'ratifying', 'force']
function Treaties({ p }: { p: Props }) {
  const w = p.world, mine = w.treaties.filter((t) => t.parties.includes(p.home))
  const t = mine.find((x) => x.id === p.treaty) ?? mine[mine.length - 1]
  if (!t) return <div className="nw-empty">{p.t('noTreaty')}</div>
  const at = order.indexOf(t.stage)
  return (
    <><h3>{p.treatyName(t)}</h3>
      <div className="fx-steps">{order.map((s, i) => <span key={s} className={i <= at || (at < 0 && t.since != null) ? 'on' : ''}>{p.t('st_' + s)}</span>)}
        {at < 0 && <span className="on">{p.t('st_' + t.stage)}</span>}</div>
      <Table heads={[p.t('country'), p.t('willing'), p.t('support'), p.t('ratifyT')]} rows={t.parties.map((id) => {
        const s = X.domesticSupport(w, t, id), r = t.ratified[id]
        return [p.name(id), one(X.appraise(w, t, id).value), `${Math.round(s.legislature)}% / ${Math.round(s.people)}%`,
          (r?.steps ?? X.ruleFor(w, id, t.clauses)).map((k, i) => `${p.t('step_' + k)}${r && i < r.done.length ? ' ✓' : r?.result === 'fail' && i === r.done.length ? ' ✕' : ''}`).join(' → ')]
      })} />
      <h3>{p.t('valueT', { a: p.name(p.home) })}</h3>
      <Bars unit="" rows={X.appraise(w, t, p.home).parts.map((x) => ({ key: x.key, label: p.t((X.clauseIds as readonly string[]).includes(x.key) ? 'c_' + x.key : 'w_' + x.key), value: x.value }))} />
      <h3>{p.t('history')}</h3>
      {t.history.slice().reverse().map((e, i) => <div key={i} className="nw-dim">{p.t(w.month > e.month ? 'ago' : 'now', { n: w.month - e.month })} · {p.name(e.by)} · {p.t('h_' + e.kind)}</div>)}</>
  )
}
/** Members sit in a half circle, colored by vote like the national chamber. */
function Chamber({ p, o, votes }: { p: Props; o: X.Organization; votes: Record<Id, X.Vote> }) {
  const ids = X.voters(o), w = 640, rows = Math.max(1, Math.ceil(ids.length / 14))
  const total = ids.reduce((n, id) => n + X.voteWeight(p.world, o, id), 0) || 1
  const colors = { yea: '#3ecf8e', nay: '#e5484d', abs: '#d9a441' }
  return (
    <svg className="fx-svg" viewBox={`0 0 ${w} 330`} role="img" aria-label={p.t('agenda')}>
      {ids.map((id, i) => {
        const row = i % rows, n = Math.ceil((ids.length - row) / rows), k = Math.floor(i / rows)
        const a = Math.PI * (1 - (k + 0.5) / n), r = 250 - row * 62
        const share = X.voteWeight(p.world, o, id) / total, size = Math.max(9, Math.min(30, 13 + 46 * Math.sqrt(share)))
        const x = w / 2 + r * Math.cos(a), y = 292 - r * Math.sin(a), v = votes[id]
        return (
          <g key={id} data-seat={id}><title>{`${p.name(id)} · ${v ? p.t(v) : p.t('waiting')} · ${one(100 * share)}%`}</title>
            <circle cx={x} cy={y} r={size} style={{ fill: v ? colors[v] : 'transparent', stroke: o.permanent.includes(id) ? 'currentColor' : 'var(--pv-line)', strokeWidth: o.permanent.includes(id) ? 3 : 1.5 }} />
            {ids.length <= 28 && <text className="dim" textAnchor="middle" x={x} y={y + size + 13}>{cut(p.name(id), ids.length <= 12 ? 18 : 8)}</text>}
          </g>
        )
      })}
    </svg>
  )
}
function Organizations({ p }: { p: Props }) {
  const w = p.world, o = w.organizations.find((x) => x.id === p.org)
  if (!o) return <div className="nw-empty">{p.t('noOrg')}</div>
  const r = o.resolutions.find((x) => x.id === p.motion) ?? o.resolutions[0], v = r ? r.result ?? X.tally(w, o, r.votes) : null
  const payers = Object.keys(o.members).reduce((n, id) => n + (o.members[id].status === 'full' ? w.countries[id].profile.gdp : 0), 0) || 1
  return (
    <><h3>{p.orgName(o)}{r ? ' · ' + (r.title || p.t('m_' + r.kind)) + (r.target ? ' · ' + p.name(r.target) : '') : ''}</h3>
      <Chamber p={p} o={o} votes={r?.votes ?? {}} />
      <div className="nw-legend"><span className="nw-leg on"><i style={{ background: '#3ecf8e' }} />{p.t('yea')}</span><span className="nw-leg on"><i style={{ background: '#e5484d' }} />{p.t('nay')}</span><span className="nw-leg on"><i style={{ background: '#d9a441' }} />{p.t('abs')}</span></div>
      {v && <div className="nw-dim">{p.t('tally', { yea: one(v.yea), nay: one(v.nay), abs: one(v.abs), need: one(v.required), n: v.countYea, people: one(v.peopleYea) })}{v.vetoed.length ? ' · ' + p.t('vetoBy', { a: v.vetoed.map(p.name).join(', ') }) : ''}</div>}
      <Table heads={[p.t('country'), p.t('status'), p.t('weightT'), p.t('dues'), p.t('vote')]} rows={Object.keys(o.members).map((id) => [
        p.name(id) + (id === o.chair ? ` (${p.t('chair')})` : ''), p.t('ms_' + o.members[id].status), X.voters(o).includes(id) ? one(X.voteWeight(w, o, id)) : '—',
        o.members[id].status === 'full' ? one(100 * w.countries[id].profile.gdp / payers) + '%' : '—', r?.votes[id] ? p.t(r.votes[id]) : '—'])} /></>
  )
}
function Subjects({ p }: { p: Props }) {
  const w = p.world
  if (!w.dependencies.length) return <div className="nw-empty">{p.t('noLink')}</div>
  const subjects = new Set(w.dependencies.map((d) => d.subject)), roots = [...new Set(w.dependencies.map((d) => d.lord))].filter((id) => !subjects.has(id))
  const node = (id: Id, depth: number): ReactNode => (
    <li key={id}><button type="button" className="fx-link" onClick={() => p.pick(id)}>{p.name(id)}</button>
      {depth < 12 && w.dependencies.some((d) => d.lord === id) && <ul>{w.dependencies.filter((d) => d.lord === id).map((d) => node(d.subject, depth + 1))}</ul>}</li>
  )
  const mine = w.dependencies.filter((d) => [d.lord, d.subject].includes(p.home)), d = mine.find((x) => [x.lord, x.subject].includes(p.at)) ?? mine[0] ?? w.dependencies[0]
  return (
    <><h3>{p.t('treeT')}</h3><ul>{roots.map((id) => node(id, 0))}</ul>
      <h3>{p.name(d.lord)} → {p.name(d.subject)}</h3>
      <Bars unit="" rows={X.rightIds.map((k) => ({ key: k, label: p.t('r_' + k), value: d.rights[k] }))} />
      <h3>{p.t('pressureT')}</h3>
      <Bars unit="" rows={X.pressure(w, d).map((x) => ({ key: x.key, label: p.t('w_' + x.key), value: x.value }))} /></>
  )
}
function Trade({ p }: { p: Props }) {
  const w = p.world, rows: Record<Id, { in: number; out: number }> = {}
  const add = (id: Id, k: 'in' | 'out', q: number) => { (rows[id] ??= { in: 0, out: 0 })[k] += q }
  if (p.good) {
    for (const [id, q] of w.market.flows[p.at]?.[p.good] ?? []) add(id, 'in', q)
    for (const [to, goods] of Object.entries(w.market.flows)) if (to !== p.at) for (const [id, q] of goods[p.good] ?? []) if (id === p.at) add(to, 'out', q)
  } else for (const x of X.partners(w, p.at)) rows[x.id] = { in: x.imports, out: x.exports }
  const list = Object.entries(rows).map(([id, v]) => ({ id, ...v, all: v.in + v.out })).sort((a, b) => b.all - a.all)
  const total = list.reduce((n, x) => n + x.all, 0) || 1, c = X.conditions(w, p.at)
  return (
    <><h3>{p.t('flowT', { a: p.name(p.at), g: p.good ? p.goodName(p.good) : p.t('allGoods') })}</h3><div className="nw-dim">{p.t('flowHint')}</div>
      <Ring p={p} center={p.at} ids={shown(p, p.at, list.map((x) => x.id))} edges={list.map((x) => ({ id: x.id, width: 1 + 22 * x.all / total, label: one(100 * x.all / total) + '%', tone: x.out > x.in ? '#3ecf8e' : '#d9a441' }))} />
      <Table heads={[p.t('country'), p.t('exportsT'), p.t('importsT'), p.t('shareT')]} rows={list.slice(0, 16).map((x) => [p.name(x.id), one(100 * x.out / total) + '%', one(100 * x.in / total) + '%', one(100 * x.all / total) + '%'])} />
      <div className="nw-dim">{p.t('conditions', { o: signed(c.output), p: signed(c.prices), x: signed(c.exports), m: signed(c.imports) })}</div></>
  )
}
function Supply({ p }: { p: Props }) {
  const w = p.world, id = p.home, rows = w.market.reports[id] ?? {}
  const g = p.good || w.goods.map((x) => ({ id: x.id, v: X.supplyRisk(w, id, x.id)?.risk ?? 0 })).sort((a, b) => b.v - a.v)[0].id
  const r = X.supplyRisk(w, id, g), inputs = Object.entries(w.inputs[g] ?? {}).sort((a, b) => b[1] - a[1])
  const unit = 100 / (w.countries[id].profile.gdp / 12)
  const chip = (k: Id) => <button key={k} type="button" className="nw-btn" onClick={() => p.pickGood(k)}>{p.goodName(k)}{(X.supplyRisk(w, id, k)?.unmet ?? 0) > 2 ? ' ⚠' : ''}</button>
  return (
    <><h3>{p.t('chainT', { g: p.goodName(g) })}</h3>
      <div className="nw-row"><span className="nw-dim">{p.t('madeFrom')}</span>{inputs.length ? inputs.map(([k]) => chip(k)) : '—'}</div>
      <div className="nw-row"><span className="nw-dim">{p.t('usedIn')}</span>{r?.users.length ? r.users.map(chip) : '—'}</div>
      {r && <div className="nw-dim">{p.t('riskText', { s: r.suppliers, h: one(r.concentration * 100), n: r.spare, m: one(r.months) })}</div>}
      <h3>{p.t('accountT')}</h3><div className="nw-dim">{p.t('accountHint')}</div>
      <Table heads={['good', 'q_start', 'q_made', 'q_imports', 'q_used', 'q_exports', 'q_loss', 'q_end', 'q_price'].map((k) => p.t(k))} rows={w.goods.filter((x) => rows[x.id]).map((x) => {
        const v = rows[x.id]
        const f = (n: number) => (Math.round(n * unit * 100) / 100).toLocaleString()
        return [<button key="n" type="button" className="fx-link" onClick={() => p.pickGood(x.id)}>{p.goodName(x.id)}</button>, f(v.start), f(v.made), f(v.imports), f(v.used), f(v.exports), f(v.loss), f(v.end), v.buy.toFixed(2)]
      })} /></>
  )
}
function Sanctions({ p }: { p: Props }) {
  const w = p.world, t = p.trial
  const on = X.sanctionsOn(w, p.home)
  return (
    <>{t ? <><h3>{p.t('trialT', { a: p.name(t.target) })}</h3><div className="nw-dim">{p.t('trialHint')}</div>
      <Table heads={[p.t('country'), p.t('q_output'), p.t('q_prices'), p.t('q_trade'), p.t('exportsT'), p.t('replacedT'), p.t('shortT')]} rows={t.rows.map((r) => [
        p.name(r.id), signed(r.output), signed(r.prices), signed(r.trade), signed(r.exports), one(r.replaced) + '%', r.shortage.map((x) => `${p.goodName(x.good)} ${one(x.value)}%`).join(', ') || '—'])} />
      <h3>{p.t('q_exports')}</h3><Bars rows={t.rows.map((r) => ({ key: r.id, label: p.name(r.id), value: r.exports }))} /></> : <div className="nw-empty">{p.t('noTrial')}</div>}
      {on.length > 0 && (() => {
        const c = X.conditions(w, p.home), e = X.politicalEffect(w, p.home, c.hardship)
        return <><h3>{p.t('onUs')}</h3><Bars unit="" rows={[{ key: 'r', label: p.t('rally'), value: e.rally }, { key: 'h', label: p.t('hardship'), value: -e.hardship }, { key: 'n', label: p.t('net'), value: e.net }]} /></>
      })()}</>
  )
}
const boards: Record<string, (x: { p: Props }) => ReactNode> = {
  relations: Relations, treaties: Treaties, orgs: Organizations, subjects: Subjects, trade: Trade, supply: Supply, sanctions: Sanctions,
}
export const foreignBoard = panel((p: Props) => {
  const Board = boards[p.view] ?? Relations
  return <div className="fx-board" data-foreign={p.view}><Board p={p} /></div>
})
