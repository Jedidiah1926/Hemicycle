import { useState } from 'react'
import { panel } from './panel'
type T = (key: string, args?: Record<string, number | string>) => string
type Badge = { kind: string; label: string; title?: string }
type Vote = {
  chamber: string
  label: string
  result: string
  date?: string
  yea: number
  nay: number
  abs: number
  total: number
  threshold: number
  required: number
  limit: string
}
type Route = 'parliament' | 'council'
type Info = {
  kind: string
  id: string
  title: string
  tags?: string[]
  articles: { title: string; text: string }[]
  version: number
  committeeId?: string
}
type Stage = {
  text: string
  steps: { key: string; state: string; label: string; note: string }[]
}
type Card = {
  bill: Info
  stage?: Stage | null
  badges: Badge[][]
  history: Vote[]
  amendments: string[]
  active: boolean
  threshold: string
  route: Route
  block?: string
  locked: boolean
  review: boolean
  overall: string
  remove: () => void
  select: () => void
  choose: (r: Route) => void
  assign: (id: string) => void
  amend: () => void
  sign: () => void
  veto: () => void
  event?: Vote
}
type List = {
  t: T
  mode: 'pending' | 'archive' | 'event' | 'sign'
  cards: Card[]
  committees: { id: string; name: string }[]
  suspended: boolean
  review: () => void
  empty: string
  holder: string
  recent?: { title: string; vetoed: boolean }[]
  committee?: boolean
}
export function BillSteps({ steps }: Pick<Stage, 'steps'>) {
  return (
    <ol className="pguide-steps">
      {steps.map((s) => (
        <li
          key={s.key}
          className={s.state}
          aria-current={s.state === 'now' ? 'step' : undefined}
          title={s.note}
        >
          <b>
            {s.state === 'done' && '✓ '}
            {s.label}
          </b>
        </li>
      ))}
    </ol>
  )
}
type Context = { model: List; c: Card }
function Results({ v, t }: { v: Vote; t: T }) {
  if (v.result === 'skip')
    return (
      <div className="vote-verdict verdict-pending" style={{ margin: '6px 0' }}>
        ⊘ {v.label} {t('sim.bill.37')}
      </div>
    )
  const total = v.total || 1,
    counts = [v.yea, v.nay, v.abs, Math.max(0, total - v.yea - v.nay - v.abs)]
  const keys = ['yea', 'nay', 'abs', 'none'],
    left = Math.min((v.threshold ?? 0.5) * 100, 100).toFixed(1) + '%'
  return (
    <div className="vote-result-wrap" style={{ marginTop: 8, padding: 8 }}>
      <div className="vote-result-title">
        [ {v.label}{' '}
        {t(v.chamber === 'committee' ? 'sim.bill.44' : 'sim.mainContentLaw.4')}{' '}
        {t('sim.bill.45')}
        {v.date && ' · ' + v.date}
      </div>
      <div className="vote-bar-outer">
        {keys.map((k, i) => (
          <div
            key={k}
            className={'vote-bar-' + k}
            style={{ width: ((counts[i] / total) * 100).toFixed(1) + '%' }}
          />
        ))}
        <div
          style={{
            position: 'absolute',
            left,
            top: 0,
            bottom: 0,
            width: 2,
            background: 'var(--tno-gold)',
            boxShadow: '0 0 5px var(--tno-gold)',
          }}
        />
        <div
          style={{
            position: 'absolute',
            left,
            top: -18,
            transform: 'translateX(-50%)',
            fontSize: '0.72rem',
            color: 'var(--tno-gold)',
            whiteSpace: 'nowrap',
          }}
        >
          {v.limit} ({v.required}
          {t('sim.bill.46')}
        </div>
      </div>
      <div className="vote-counts">
        {keys.map((k, i) => (
          <span key={k} className={'vc-' + k}>
            {t('sim.contentVote.' + (23 + i))} <b>{counts[i]}</b>
          </span>
        ))}
      </div>
      <div
        className={
          'vote-verdict ' +
          (v.result === 'pass' ? 'verdict-pass' : 'verdict-fail')
        }
      >
        {t(v.result === 'pass' ? 'sim.bill.47' : 'sim.bill.48')}
      </div>
    </div>
  )
}
function Routing({ model, c }: Context) {
  const { t, committees } = model
  function route(r: Route, label: string, color: string) {
    const on = r === c.route,
      disabled = r === 'parliament' && model.suspended
    return (
      <button
        type="button"
        className={'bill-route-btn' + (on ? ' on' : '')}
        key={r}
        aria-pressed={on}
        style={{
          borderColor: on ? color : '#333',
          color: on ? color : '#555',
          background: on
            ? 'color-mix(in srgb, ' + color + ' 15%, transparent)'
            : 'transparent',
          boxShadow: on
            ? '0 0 6px color-mix(in srgb, ' + color + ' 40%, transparent)'
            : undefined,
          opacity: disabled ? 0.4 : 1,
          cursor: disabled ? 'not-allowed' : undefined,
        }}
        disabled={disabled}
        title={disabled ? t('sim.bill.57') : undefined}
        onClick={() => c.choose(r)}
      >
        {on ? '✔ ' : ''}
        {label}
      </button>
    )
  }
  return (
    <div className="bill-route-grid">
      <span className="bill-route-label">{t('sim.bill.62')}</span>
      <div className="bill-route-val">
        <span className="bill-route-seg">
          {route('parliament', t('sim.contentDate.12'), 'var(--tno-gold)')}
          {route('council', t('sim.mainContentCabinet.6'), 'var(--tno-alert)')}
        </span>
      </div>
      {c.route === 'parliament' && committees.length > 0 && (
        <>
          <span className="bill-route-label">{t('sim.bill.58')}</span>
          <div className="bill-route-val">
            <select
              className="bill-committee-select"
              disabled={c.locked}
              value={c.bill.committeeId || ''}
              onChange={(e) => c.assign(e.currentTarget.value)}
            >
              <option value="">{t('sim.bill.59')}</option>
              {committees.map((cm) => (
                <option key={cm.id} value={cm.id}>
                  {cm.name}
                </option>
              ))}
            </select>
            {c.review && (
              <button
                className="bill-select-btn"
                style={{ marginLeft: 0 }}
                onClick={model.review}
              >
                {t('sim.bill.60')}
              </button>
            )}
          </div>
        </>
      )}
    </div>
  )
}
function Actions({ model, c }: Context) {
  const { t, mode } = model
  if (mode === 'sign')
    return (
      <>
        <button className="bill-amend-btn" onClick={c.sign}>
          ✍ {model.holder} {t('sim.mainContentCabinet.5')}
        </button>
        <button className="bill-remove-btn" onClick={c.veto}>
          {t('sim.legis.92')}
        </button>
      </>
    )
  return (
    <>
      {mode === 'pending' && !c.active && (
        <button
          className="bill-select-btn"
          disabled={!!c.block}
          title={c.block || undefined}
          onClick={c.select}
        >
          {t(c.block ? 'sim.bill.64' : 'sim.bill.65')}
        </button>
      )}
      {mode === 'archive' && c.overall === 'awaiting_veto' && (
        <button
          className="bill-amend-btn"
          onClick={c.amend}
          title={t('sim.bill.68')}
        >
          {t('sim.bill.69')}
        </button>
      )}
      {mode === 'archive' && c.overall === 'passed' && (
        <button className="bill-amend-btn" onClick={c.amend}>
          {t(c.bill.kind === 'constitution' ? 'sim.bill.70' : 'sim.bill.71')}
        </button>
      )}
      <button className="bill-remove-btn" onClick={c.remove}>
        {t('common.delete')}
      </button>
    </>
  )
}
function BillCard({ model, c }: Context) {
  const { t, mode } = model,
    b = c.bill,
    arts = b.articles
  const [open, setOpen] = useState(false)
  const history =
    mode !== 'event' && (mode !== 'pending' || c.history.length > 0)
  const color =
    mode === 'pending'
      ? undefined
      : mode === 'sign' || (!c.event && c.overall === 'awaiting_veto')
        ? 'var(--tno-gold)'
        : (c.event ? c.event.result === 'pass' : c.overall === 'passed')
          ? 'var(--vote-yea)'
          : 'var(--vote-nay)'
  return (
    <div
      className={'bill-card' + (c.active ? ' selected' : '')}
      style={{ borderLeftColor: color }}
    >
      <div className="bill-card-title">
        {c.active && (
          <span style={{ color: 'var(--tno-neon)', fontSize: '0.8rem' }}>
            {t('sim.bill.61')}{' '}
          </span>
        )}
        {b.title}
        {(mode === 'sign' || mode === 'event') && b.version > 1 && (
          <span className="bill-version-badge">
            {t('sim.bill.38', { v: b.version })}
          </span>
        )}
      </div>
      {!c.event && arts.length > 0 && (
        <div className="bill-card-body art-card-body">
          <ol className="art-list">
            {arts.slice(0, 3).map((a, i) => (
              <li key={i}>
                <span className="art-head">
                  {t('sim.legis.4', { v: i + 1 })}
                </span>
                {a.title && (
                  <span className="art-head" translate="no">
                    ({a.title})
                  </span>
                )}{' '}
                <span className="art-body" translate="no">
                  {a.text}
                </span>
              </li>
            ))}
          </ol>
          {arts.length > 3 && (
            <div className="art-more">
              {t('sim.legis.2', { count: arts.length - 3 })}
            </div>
          )}
        </div>
      )}
      <div style={{ marginTop: 4 }}>
        {b.tags?.map((tag, i) => (
          <span key={i} className="tag-badge" style={{ cursor: 'default' }}>
            # {tag}
          </span>
        ))}
      </div>
      {mode === 'pending' && <Routing model={model} c={c} />}
      {c.stage && (
        <div className="bill-stage">
          <BillSteps steps={c.stage.steps} />
          <div className="pguide-text">{c.stage.text}</div>
        </div>
      )}
      {c.event && <Results v={c.event} t={t} />}
      <div className="bill-card-footer">
        {c.badges.map((row, i) => (
          <div
            key={i}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              width: '100%',
            }}
          >
            {row.map((badge, j) => (
              <span
                key={j}
                className={badge.kind}
                style={
                  !badge.kind
                    ? { color: '#666', fontSize: '0.75rem' }
                    : undefined
                }
                title={badge.title}
              >
                {badge.label}
              </span>
            ))}
          </div>
        ))}
        {(mode === 'archive' || mode === 'pending') && (
          <span style={{ color: '#555', fontSize: '0.75rem', marginLeft: 4 }}>
            [{c.threshold}]
          </span>
        )}
        {history && (
          <span
            className="bill-history-toggle"
            role="button"
            tabIndex={0}
            aria-expanded={open}
            onClick={() => setOpen(!open)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                setOpen(!open)
              }
            }}
          >
            {t('sim.bill.63')}
          </span>
        )}
        {!c.event && (
          <div
            style={{
              display: 'flex',
              gap: 5,
              marginLeft: mode === 'archive' ? undefined : 'auto',
            }}
          >
            <Actions c={c} model={model} />
          </div>
        )}
      </div>
      {history && (
        <div
          className={'bill-history' + (open ? ' open' : '')}
          id={'billHistory-' + b.id}
        >
          {c.history.length ? (
            c.history.map((v, i) => <Results key={i} v={v} t={t} />)
          ) : (
            <div style={{ color: '#444' }}>{t('sim.bill.49')}</div>
          )}
          {!!c.amendments.length && (
            <div
              style={{
                marginTop: 6,
                paddingTop: 6,
                borderTop: '1px dotted #1a1a1a',
              }}
            >
              <div style={{ color: '#666' }}>
                {t('sim.bill.50')}
                {c.amendments.length}
                {t('sim.bill.51')}
              </div>
              {c.amendments.map((a, i) => (
                <div key={i} className="bill-history-entry">
                  {a}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
export const billList = panel((model: List) => {
  const { cards, mode, t, holder, recent } = model
  const pass = cards.filter((c) => c.event?.result === 'pass').length
  return (
    <>
      {mode === 'sign' && (
        <>
          <div className="cm-note">
            {holder ? (
              <>
                {t('sim.legis.89')} <b>{holder}</b>
                {t('sim.legis.90')}
              </>
            ) : (
              t('sim.legis.91')
            )}
          </div>
          <div className="lb-section-title">
            {t('sim.legis.96')} <span className="lb-count">{cards.length}</span>
          </div>
        </>
      )}
      {!cards.length && (
        <div
          style={{
            color: '#444',
            textAlign: 'center',
            padding: 16,
            border: '1px dashed #222',
          }}
        >
          {model.empty}
        </div>
      )}
      {mode === 'event' && cards.length > 0 && (
        <div className="ab-summary">
          {t(model.committee ? 'sim.bill.44' : 'sim.mainContentLaw.4')}{' '}
          {cards.length}
          {t('sim.legis.88')}{' '}
          <span className="y">
            {t('sim.core.73')} {pass}
          </span>{' '}
          ·{' '}
          <span className="n">
            {t('sim.core.74')} {cards.length - pass}
          </span>
        </div>
      )}
      {cards.map((c, i) => (
        <BillCard
          key={mode + ':' + c.bill.id + (c.event ? ':' + i : '')}
          c={c}
          model={model}
        />
      ))}
      {!!recent?.length && (
        <>
          <div className="lb-section-title">{t('sim.legis.93')}</div>
          {recent.map((b, i) => (
            <div key={i} className={'sign-done ' + (b.vetoed ? 'n' : 'y')}>
              {t(b.vetoed ? 'sim.legis.94' : 'sim.legis.95')} · {b.title}
            </div>
          ))}
        </>
      )}
    </>
  )
})
type Bodies = {
  bodies: { key: string; committee: boolean; label: string; n: number }[]
  active: string
  toggle: (key: string) => void
}
export const bodyFilter = panel(({ bodies, active, toggle }: Bodies) => (
  <>
    {bodies.map((b) => (
      <button
        type="button"
        key={b.key}
        className={
          'tag-badge' +
          (active === b.key ? ' active' : '') +
          (b.committee ? ' ab-cm' : '')
        }
        aria-pressed={active === b.key}
        data-body={b.key}
        onClick={() => toggle(b.key)}
      >
        {b.committee ? '⚖ ' : ''}
        {b.label}
        <span style={{ opacity: 0.7, marginLeft: 5 }}>{b.n}</span>
      </button>
    ))}
  </>
))
