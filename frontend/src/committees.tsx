import { useRef, useState } from 'react'
import { panel } from './panel'
import { commit } from './editors'
type T = (key: string, args?: Record<string, number>) => string
type Choice = 'yea' | 'nay' | 'abs'
const choices: Choice[] = ['yea', 'nay', 'abs']
type Counts = Record<Choice, number>
type Progress = { counts: Counts; final?: boolean }
type Party = { id: string; name: string; color: string }
type Seat = {
  pid: string
  name: string
  color: string
  side: string
  v: Choice
}
type Bill = {
  id: string
  title: string
  kind: string
  articles: { title?: string; text: string }[]
  seats: Seat[]
  layout: { pts: { x: number; y: number }[]; r: number; bottom: number }
  counts: Counts
  required: number
  groups: (Party & { counts: Counts; n: number })[]
  vote: (indexes: number[], vote: Choice) => void
  confirm: (report: (state: Progress | null) => void) => void
}
type Committee = {
  id: string
  name: string
  chamber: string
  size: number
  tags: string
  chair: string
  total: number
  done: number
  members: (Party & { n: number })[]
  manual?: (Party & { seats: number; n: number })[]
  bills: Bill[]
  update: (field: string, value: string) => void
  remove: () => void
  manualMode: (on: boolean) => void
  setCount: (id: string, count: string) => void
}
type Props = {
  items: Committee[]
  mode: Choice
  setMode: (choice: Choice) => void
  t: T
  colors: Record<Choice, string>
  chambers: { value: string; label: string }[]
  defaults: () => void
  add: () => void
  presetCount: number
}
type Controls = Pick<Props, 'mode' | 'setMode' | 't' | 'colors'>
function Review({
  bill: b,
  mode,
  setMode,
  t,
  colors,
}: Controls & { bill: Bill }) {
  const [live, report] = useState<Progress | null>(null)
  const [marked, mark] = useState(new Set<number>())
  const drag = useRef<{
    pointer: number
    vote: Choice
    indexes: Set<number>
  } | null>(null)
  const counts = live?.counts ?? b.counts
  const { r, bottom, pts } = b.layout
  const height = Math.ceil(bottom + 44),
    ring = Math.max(1.4, r * 0.3)
  const pass = counts.yea >= b.required
  function paint(svg: SVGSVGElement, el: Element | null) {
    const stroke = drag.current
    if (!stroke || !el || !svg.contains(el) || !el.matches('.cm-seat')) return
    const index = Number(el.getAttribute('data-i'))
    if (!stroke.indexes.has(index)) {
      stroke.indexes.add(index)
      mark(new Set(stroke.indexes))
    }
  }
  function end(e: React.PointerEvent<SVGSVGElement>) {
    const stroke = drag.current
    if (!stroke || stroke.pointer !== e.pointerId) return
    drag.current = null
    mark(new Set())
    if (stroke.indexes.size) b.vote([...stroke.indexes], stroke.vote)
  }
  const caption = (choice: Choice) =>
    t('sim.contentVote.' + (23 + choices.indexOf(choice)))
  return (
    <div className="cm-bill">
      <div className="cm-bill-title">
        {b.title}{' '}
        {b.kind && <span className="bill-version-badge">{b.kind}</span>}
      </div>
      {b.articles.length > 0 && (
        <div className="bill-card-body art-card-body">
          <ol className="art-list">
            {b.articles.slice(0, 2).map((a, i) => (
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
          {b.articles.length > 2 && (
            <div className="art-more">
              {t('sim.legis.2', { count: b.articles.length - 2 })}
            </div>
          )}
        </div>
      )}
      <div
        className={'cm-vote' + (live ? ' cm-voting' : '')}
        id={'cmVote-' + b.id}
      >
        {b.seats.length > 0 && (
          <>
            <div
              className="cm-vote-modes"
              role="group"
              aria-label={t('sim.legis.18')}
            >
              {choices.map((v, i) => (
                <button
                  type="button"
                  key={v}
                  className={'cm-mode cm-mode-' + v + (mode === v ? ' on' : '')}
                  data-mode={v}
                  disabled={!!live}
                  aria-pressed={mode === v}
                  onClick={() => setMode(v)}
                >
                  {t('sim.contentVote.' + (8 + 2 * i))}
                </button>
              ))}
              <span className="cm-vote-hint">{t('sim.legis.19')}</span>
            </div>
            <svg
              className="cm-hemi"
              viewBox={'0 0 320 ' + height}
              role="img"
              aria-label={t('sim.legis.ariaSeats', counts)}
              onPointerDown={(e) => {
                if (
                  live ||
                  drag.current ||
                  !(e.target as Element).matches('.cm-seat')
                )
                  return
                e.preventDefault()
                e.currentTarget.setPointerCapture(e.pointerId)
                drag.current = {
                  pointer: e.pointerId,
                  vote: mode,
                  indexes: new Set(),
                }
                paint(e.currentTarget, e.target as Element)
              }}
              onPointerMove={(e) => {
                if (drag.current?.pointer === e.pointerId)
                  paint(
                    e.currentTarget,
                    document.elementFromPoint(e.clientX, e.clientY),
                  )
              }}
              onPointerUp={end}
              onPointerCancel={end}
              onLostPointerCapture={end}
            >
              {b.seats.map((x, i) => (
                <circle
                  key={i}
                  className={'cm-seat' + (x.side === 'C' ? ' cm-chair' : '')}
                  data-i={i}
                  cx={pts[i].x.toFixed(1)}
                  cy={pts[i].y.toFixed(1)}
                  r={(r - ring / 2).toFixed(1)}
                  fill={x.color}
                  stroke={
                    colors[marked.has(i) ? (drag.current?.vote ?? x.v) : x.v]
                  }
                  strokeWidth={ring.toFixed(1)}
                >
                  <title>
                    {x.side === 'C' ? t('sim.legis.17') + ' ' : ''}
                    {x.name} — {caption(x.v)}
                  </title>
                </circle>
              ))}
              {b.seats[0].side === 'C' && (
                <text x={160} y={pts[0].y + r + 11} className="cm-chair-label">
                  {t('sim.legis.22')}
                </text>
              )}
              <text x={160} y={bottom + 22} className="cm-hemi-num">
                {counts.yea} : {counts.nay}
              </text>
              <text
                x={160}
                y={height - 4}
                className={
                  'cm-hemi-sub' +
                  (live && !live.final ? '' : pass ? ' pass' : ' fail')
                }
              >
                {live ? (
                  live.final ? (
                    <>
                      {t(pass ? 'sim.legis.28' : 'sim.core.74')} ·{' '}
                      {t('sim.bill.7')} {b.required}
                    </>
                  ) : (
                    t('sim.legis.27')
                  )
                ) : (
                  <>
                    {t(pass ? 'sim.legis.23' : 'sim.legis.24')}{' '}
                    {t('sim.legis.25')} {b.required}
                  </>
                )}
              </text>
            </svg>
            <div className="cm-tally">
              {choices.map((v, i) => (
                <span key={v} className={['y', 'n', 'a'][i]}>
                  {caption(v)} {counts[v]}
                </span>
              ))}
            </div>
            <div className="cm-stances">
              {b.groups.map((p) => {
                const all = choices.find((v) => p.counts[v] === p.n)
                return (
                  <div key={p.id} className="cm-stance-row">
                    <i style={{ background: p.color }} />
                    <span>
                      {p.name}{' '}
                      <em>
                        {p.n}
                        {t('sim.legis.26')}
                        {!all &&
                          ' · ' + choices.map((v) => p.counts[v]).join('/')}
                      </em>
                    </span>
                    <span className="cm-seg">
                      {choices.map((v) => (
                        <button
                          type="button"
                          key={v}
                          className={
                            'cm-pv cm-pv-' + v + (all === v ? ' on' : '')
                          }
                          disabled={!!live}
                          aria-pressed={all === v}
                          data-pid={p.id}
                          data-v={v}
                          onClick={() =>
                            b.vote(
                              b.seats.flatMap((s, i) =>
                                String(s.pid) === p.id ? [i] : [],
                              ),
                              v,
                            )
                          }
                        >
                          {caption(v)}
                        </button>
                      ))}
                    </span>
                  </div>
                )
              })}
            </div>
          </>
        )}
      </div>
      <button className="add-btn cm-confirm" onClick={() => b.confirm(report)}>
        {live
          ? t('sim.vote.21')
          : t('sim.legis.51', { total: b.seats.length, need: b.required })}
      </button>
    </div>
  )
}
function Committees(p: Props) {
  const { t, items, chambers } = p
  const add = (
    <button className="add-btn" onClick={() => p.add()}>
      {t('sim.legis.49')}
    </button>
  )
  if (!items.length)
    return (
      <div className="cm-empty">
        {t('sim.legis.46')}
        <div className="cm-empty-btns">
          <button className="add-btn" onClick={() => p.defaults()}>
            {t('sim.legis.47', { count: p.presetCount })}
          </button>
          {add}
        </div>
      </div>
    )
  return (
    <>
      {items.map((c) => (
        <div key={c.id} className="vote-panel cm-card">
          <div className="cm-head">
            <input
              type="text"
              className="cm-name"
              aria-label={t('common.a11y.committee')}
              defaultValue={c.name}
              key={c.name}
              ref={commit((el) => c.update('name', el.value))}
            />
            <button
              data-ic=""
              className="remove-btn"
              title={t('sim.legis.55')}
              onClick={c.remove}
            >
              ✕
            </button>
          </div>
          <div className="cm-fields">
            {chambers.length > 1 && (
              <label>
                {t('sim.legis.56')}{' '}
                <select
                  value={c.chamber}
                  onChange={(e) => c.update('chamber', e.target.value)}
                >
                  {chambers.map((x) => (
                    <option key={x.value} value={x.value}>
                      {x.label}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label>
              {t('sim.legis.57')}{' '}
              <select
                value={c.manual ? 'manual' : 'auto'}
                onChange={(e) => c.manualMode(e.target.value === 'manual')}
              >
                <option value="auto">{t('sim.legis.58')}</option>
                <option value="manual">{t('sim.legis.59')}</option>
              </select>
            </label>
            <label>
              {t('sim.legis.60')}{' '}
              {c.manual ? (
                <b className="cm-total">{c.total}</b>
              ) : (
                <input
                  type="number"
                  min="1"
                  max="999"
                  key={c.size}
                  defaultValue={c.size}
                  ref={commit((el) => c.update('size', el.value))}
                />
              )}
            </label>
            <label>
              {t('sim.legis.22')}{' '}
              <select
                value={c.chair}
                onChange={(e) => c.update('chairPartyId', e.target.value)}
              >
                {c.members.length ? (
                  c.members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))
                ) : (
                  <option value="">-</option>
                )}
              </select>
            </label>
            <label className="cm-tags">
              {t('sim.legis.61')}{' '}
              <input
                type="text"
                key={c.tags}
                defaultValue={c.tags}
                placeholder={t('sim.legis.62')}
                ref={commit((el) => c.update('tags', el.value))}
              />
            </label>
          </div>
          {!!c.manual?.length && (
            <div className="cm-manual">
              {c.manual.map((m) => (
                <label
                  key={m.id}
                  title={m.name + ' ' + t('sim.district.109') + ' ' + m.seats}
                >
                  <i style={{ background: m.color }} />
                  <span>{m.name}</span>
                  <input
                    type="number"
                    min="0"
                    max="999"
                    key={m.n}
                    defaultValue={m.n}
                    ref={commit((el) => c.setCount(String(m.id), el.value))}
                  />
                </label>
              ))}
              <div className="cm-note">{t('sim.legis.45')}</div>
            </div>
          )}
          {c.members.length ? (
            <>
              <div className="cm-bar">
                {c.members.map((m) => (
                  <span
                    key={m.id}
                    style={{ flex: m.n, background: m.color }}
                    title={
                      m.name + ' ' + t('sim.common.people', { count: m.n })
                    }
                  />
                ))}
              </div>
              <div className="cm-legend">
                {c.members.map((m) => (
                  <span key={m.id}>
                    <i style={{ background: m.color }} />
                    {m.name} {m.n}
                  </span>
                ))}
              </div>
            </>
          ) : (
            <div className="cm-note">{t('sim.legis.50')}</div>
          )}
          <div className="cm-sub">
            {t('sim.legis.63', { reviewing: c.bills.length, done: c.done })}
          </div>
          {c.bills.length ? (
            c.bills.map((b) => (
              <Review
                key={b.id}
                bill={b}
                t={t}
                colors={p.colors}
                mode={p.mode}
                setMode={p.setMode}
              />
            ))
          ) : (
            <div className="cm-note">{t('sim.legis.54')}</div>
          )}
        </div>
      ))}
      {add}
    </>
  )
}
export const committees = panel(Committees)
