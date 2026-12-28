import { Fragment, type CSSProperties } from 'react'
import { panel } from './panel'
import { editor } from './assembly'
import { commit } from './editors'
type T = (key: string, args?: Record<string, number>) => string
type Poll = {
  id: string
  color: string
  name: string
  prob: number
  err: number
  list: number
  dark: boolean
  independent: boolean
  banned: boolean
  factions?: { name: string; color: string; share: number }[]
}
type Bar = { chamber: string; title: string; rows: Poll[] }
const swing = '__swing__'
const layer: CSSProperties = {
  position: 'absolute',
  top: 0,
  bottom: 0,
  pointerEvents: 'none',
}
const flex: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 6,
  flexWrap: 'wrap',
}
function percent(n: number) {
  return n > 0 ? Number(n.toFixed(n < 0.1 ? 2 : 1)) + '%' : ''
}
function Legend({ row: r }: { row: Poll }) {
  return (
    <span style={{ ...flex, gap: 3 }}>
      <i style={{ background: r.color, width: 9, height: 9 }} />
      {r.name}{' '}
      <b className="elec-legend-pct" data-id={r.id}>
        {percent(r.prob)}
      </b>
      {!!r.factions?.length && (
        <span className="elec-legend-split" data-id={r.id}>
          (
          {r.factions
            .map((f) => f.name + ' ' + (r.prob * f.share).toFixed(1) + '%')
            .join(' · ')}
          )
        </span>
      )}
    </span>
  )
}
function PollBar({ chamber, title, rows }: Bar) {
  const total = rows.reduce((n, r) => n + r.prob, 0) || 1
  const tiny = rows.filter((r) => r.prob > 0 && r.prob / total < 0.01)
  const minimum = Math.min(
    1,
    100 / Math.max(1, rows.filter((r) => r.prob > 0).length),
  )
  const rest = total - tiny.reduce((n, r) => n + r.prob, 0)
  let cursor = 0
  return (
    <div
      className="elec-prob-bar"
      data-chamber={chamber}
      style={{ marginBottom: 14 }}
    >
      <small>▌ {title}</small>
      <div
        style={{
          position: 'relative',
          height: 22,
          background: '#111',
          border: '1px solid #333',
        }}
      >
        {rows.map((r) => {
          const pct = tiny.includes(r)
            ? minimum
            : r.prob > 0
              ? (r.prob / rest) * (100 - tiny.length * minimum)
              : 0
          const pos = cursor
          cursor += pct
          const half = (r.err / total) * 50,
            right = Math.max(0, 100 - cursor)
          const widths = [
            Math.min(pos, half + Math.max(0, half - right)),
            Math.min(right, half + Math.max(0, half - pos)),
          ]
          const segment = { ...layer, left: pos + '%', width: pct + '%' }
          return (
            <Fragment key={r.id}>
              {widths.map((w, i) => (
                <div
                  key={i}
                  data-id={r.id}
                  className={'elec-seg-err-' + (i ? 'r' : 'l')}
                  style={{
                    ...layer,
                    left: (i ? cursor : pos - w) + '%',
                    width: w + '%',
                    background:
                      'repeating-linear-gradient(45deg,' +
                      r.color +
                      '99 0 2.5px, transparent 2.5px 5px)',
                    zIndex: 2,
                  }}
                />
              ))}
              <div
                className="elec-seg"
                data-id={r.id}
                style={{
                  ...segment,
                  display: 'flex',
                  background:
                    r.id === swing
                      ? 'repeating-linear-gradient(45deg,#333 0 3px,#444 3px 6px)'
                      : r.color,
                  borderRight: pct ? '1px solid #101218' : 'none',
                  boxSizing: 'border-box',
                  zIndex: 1,
                }}
              >
                {r.factions?.map((f, i) => (
                  <span
                    key={i}
                    title={f.name + ' ' + (r.prob * f.share).toFixed(1) + '%'}
                    style={{ width: 100 * f.share + '%', background: f.color }}
                  />
                ))}
              </div>
              <div
                className="elec-seg-lbl"
                data-id={r.id}
                style={{
                  ...segment,
                  zIndex: 3,
                  display: 'grid',
                  placeItems: 'center',
                  fontSize: '.7rem',
                  fontWeight: 'bold',
                  overflow: 'hidden',
                  color: r.dark ? '#fff' : '#000',
                  textShadow: r.dark ? '0 0 3px black' : 'none',
                  opacity: pct > 4 ? 1 : 0,
                }}
              >
                {r.prob.toFixed(1)}%
              </div>
            </Fragment>
          )
        })}
      </div>
      <div style={{ ...flex, marginTop: 5, fontSize: '.8rem' }}>
        {rows.map((r) => (
          <Legend key={r.id} row={r} />
        ))}
      </div>
    </div>
  )
}
export const pollBars = panel(({ bars }: { bars: Bar[] }) => (
  <>
    {bars.map((bar) => (
      <PollBar key={bar.chamber} {...bar} />
    ))}
  </>
))
type EditorProps = {
  t: T
  revision: number
  bar: Bar
  listOn: boolean
  includeInd: boolean
  hasInd: boolean
  toggle: (v: boolean) => void
  include: (v: boolean) => void
  set: (field: 'prob' | 'list' | 'err', id: string, value: number) => void
}
export const pollEditor = panel(
  ({
    bar,
    t,
    listOn,
    includeInd,
    hasInd,
    toggle,
    include,
    set,
    revision,
  }: EditorProps) => {
    const grid = {
      display: 'grid',
      gridTemplateColumns: listOn
        ? 'minmax(0,1fr) 60px 60px 50px'
        : 'minmax(0,1fr) 75px 60px',
      alignItems: 'center',
      gap: 6,
      marginBottom: 7,
    }
    function input(r: Poll, field: 'prob' | 'list' | 'err') {
      return (
        <input
          type="number"
          className={'elec-' + field}
          style={{
            width: '100%',
            minWidth: 0,
            boxSizing: 'border-box',
            textAlign: 'center',
          }}
          data-id={r.id}
          defaultValue={r[field]}
          min={0}
          max={field === 'err' ? 50 : 100}
          placeholder="0"
          disabled={r.banned && field !== 'list'}
          title={
            field === 'list'
              ? t('sim.district.90')
              : r.banned
                ? t('sim.district.93')
                : undefined
          }
          onInput={(e) =>
            set(field, r.id, parseFloat(e.currentTarget.value) || 0)
          }
        />
      )
    }
    return (
      <Fragment key={revision}>
        <PollBar {...bar} />
        <label style={flex}>
          <input
            type="checkbox"
            defaultChecked={listOn}
            ref={commit<HTMLInputElement>((el) => toggle(el.checked))}
          />
          {t('sim.district.88')}
        </label>
        {listOn && <small>{t('sim.district.89')}</small>}
        <div style={{ ...grid, fontSize: '.8rem', textAlign: 'center' }}>
          <span>{t('sim.fraud.33')}</span>
          <span>{t('sim.district.46')}</span>
          {listOn && <span>{t('sim.district.91')}</span>}
          <span>{t('sim.district.92')}</span>
        </div>
        {[...bar.rows]
          .sort((a, b) => Number(a.independent) - Number(b.independent))
          .map((r) => (
            <Fragment key={r.id}>
              <div style={{ ...grid, opacity: r.banned ? 0.45 : 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                  <span
                    style={{
                      width: 9,
                      height: 9,
                      background: r.color,
                      flexShrink: 0,
                    }}
                  />
                  <span
                    style={{
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                    title={r.name}
                  >
                    {r.name}
                  </span>
                  {r.banned && (
                    <span className="party-status-badge status-banned">
                      {t('sim.vote.32')}
                    </span>
                  )}
                </div>
                {input(r, 'prob')}
                {listOn && (r.id === swing ? <span /> : input(r, 'list'))}
                {input(r, 'err')}
              </div>
              {!!r.factions?.length && (
                <div className="elec-faction-split" data-id={r.id}>
                  <span>{t('sim.district.65')}</span>
                  {r.factions.map((f, i) => (
                    <span key={i}>
                      <i
                        style={{
                          display: 'inline-block',
                          width: 7,
                          height: 7,
                          background: f.color,
                        }}
                      />{' '}
                      {f.name} <b>{(r.prob * f.share).toFixed(1)}%</b>
                    </span>
                  ))}
                </div>
              )}
            </Fragment>
          ))}
        {hasInd && (
          <label className="elec-swing-ind" title={t('sim.district.94')}>
            <input
              type="checkbox"
              defaultChecked={includeInd}
              ref={commit<HTMLInputElement>((el) => include(el.checked))}
            />
            {t('sim.district.95')}
          </label>
        )}
      </Fragment>
    )
  },
)
type System = {
  listScope: string
  compensationPct: number
  threshold: number
  thresholdSeats: number
  capTotal: boolean
}
export const electionSettings = editor(
  ({
    t,
    sys,
    name,
    rate,
    change,
  }: {
    t: T
    sys: System
    name: string
    rate: string
    change: (key: keyof System, v: string | number | boolean) => void
  }) => {
    const text = (n: number) => t('sim.district.' + n)
    function number(
      field: 'compensationPct' | 'threshold' | 'thresholdSeats',
      max: number,
    ) {
      return (
        <input
          type="number"
          style={{ width: 65 }}
          min={0}
          max={max}
          step={field === 'threshold' ? 0.1 : 1}
          defaultValue={Number(sys[field]) || 0}
          title={field === 'thresholdSeats' ? text(79) : undefined}
          ref={commit<HTMLInputElement>((el) =>
            change(
              field,
              Math.max(
                0,
                Math.min(
                  max,
                  (field === 'thresholdSeats'
                    ? parseInt(el.value)
                    : parseFloat(el.value)) || 0,
                ),
              ),
            ),
          )}
        />
      )
    }
    const regional = sys.listScope === 'regional'
    return (
      <div
        style={{
          display: 'grid',
          gap: 8,
          padding: 8,
          marginBottom: 10,
          border: '1px solid #444',
          fontSize: '.85rem',
        }}
      >
        <div>
          {text(71)}
          {name}) — <b>{rate}</b>
        </div>
        <div style={flex}>
          {['national', 'regional'].map((v, i) => (
            <button
              type="button"
              key={v}
              className={
                'sub-tab-btn-3' + (sys.listScope === v ? ' active' : '')
              }
              style={{ flex: 1 }}
              onClick={() => change('listScope', v)}
            >
              {text(72 + i)}
            </button>
          ))}
        </div>
        <div style={flex}>
          {text(74)}
          {number('compensationPct', 100)}
          {[0, 100].map((v, i) => (
            <button key={v} onClick={() => change('compensationPct', v)}>
              {text(75 + i)}
            </button>
          ))}
        </div>
        <div style={flex}>
          {text(77)}
          {number('threshold', 50)}
          {text(78)}
          {number('thresholdSeats', 99)}
          {text(80)}
          <button onClick={() => change('threshold', 5)}>5%</button>
          <button onClick={() => change('threshold', 0)}>
            {t('sim.contentVote.16')}
          </button>
        </div>
        <label title={t('sim.district.capTotalTip')}>
          <input
            type="checkbox"
            defaultChecked={sys.capTotal}
            ref={commit<HTMLInputElement>((el) =>
              change('capTotal', el.checked),
            )}
          />{' '}
          {t('sim.district.capTotal')}
        </label>
        <small>
          {text(81)}
          {sys.threshold > 0 && (
            <>
              {' '}
              {text(82)} <b>{sys.threshold}%</b>
              {sys.thresholdSeats > 0 &&
                t('sim.district.83', { thresholdSeats: sys.thresholdSeats })}
            </>
          )}
        </small>
        <small>
          {t('sim.district.mixHint')}
          {regional && (
            <>
              {' '}
              {text(84)} <b>{text(85)}</b> {text(86)}
            </>
          )}
        </small>
      </div>
    )
  },
)
