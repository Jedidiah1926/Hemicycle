import type { CSSProperties } from 'react'
import { PerceptionRecord } from './voting-procedure'
import type { Perception } from './core/voting-procedure'
import { panel } from './panel'
type Chip = { name: string; color: string; n?: number | string }
type Card = {
  perception?: Perception
  id: string
  kind: string
  label: string
  color: string
  title: string
  meta: string
  lines?: { office?: string; count?: string; chips: Chip[] }[]
  detail?: string[]
  toggle?: () => void
  total?: string
  winner?: string
  verdict?: string
  passed?: boolean
  summary?: string
  load?: () => void
  show?: () => void
  remove: () => void
}
type Records = { cards: Card[]; empty: string; t: (key: string) => string }
export const recordKinds = panel(
  ({
    items,
    active,
    toggle,
  }: {
    items: { key: string; label: string; count: number }[]
    active: string | null
    toggle: (key: string) => void
  }) => (
    <>
      {items.map((k) => (
        <button
          type="button"
          key={k.key}
          aria-pressed={active === k.key}
          className={'tag-badge ' + (active === k.key ? 'active' : '')}
          onClick={() => toggle(k.key)}
        >
          {k.label}
          <span style={{ opacity: 0.7, marginLeft: 5 }}>{k.count}</span>
        </button>
      ))}
    </>
  ),
)
function Action({
  onClick,
  label,
  mode,
}: {
  onClick: () => void
  label: string
  mode: 'load' | 'show' | 'delete'
}) {
  const neon = mode === 'load',
    main = mode !== 'delete'
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        flex: main ? 1 : undefined,
        background: 'transparent',
        border:
          '1px solid ' + (neon ? 'var(--tno-neon)' : main ? '#888' : '#333'),
        color: neon ? 'var(--tno-neon)' : main ? '#aaa' : '#555',
        padding: main ? 5 : '5px 10px',
        fontFamily: 'inherit',
        fontSize: '0.85rem',
        cursor: 'pointer',
      }}
    >
      {label}
    </button>
  )
}
export const electionRecords = panel(({ cards, empty, t }: Records) => (
  <>
    {!cards.length && (
      <div
        style={{
          color: '#333',
          textAlign: 'center',
          padding: 16,
          border: '1px dashed #222',
          fontSize: '0.85rem',
        }}
      >
        {empty}
      </div>
    )}
    {cards.map((c) => (
      <div
        key={c.kind + ':' + c.id}
        className="elec-record-card"
        style={{ '--k': c.color } as CSSProperties}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 8,
            marginBottom: 6,
          }}
        >
          <span
            style={{ color: 'var(--tno-gold)', fontSize: '1rem', minWidth: 0 }}
          >
            <span className="elec-record-kind">{c.label}</span>
            {c.title !== c.label && c.title}
          </span>
          <span
            style={{ color: '#555', fontSize: '0.85rem', whiteSpace: 'nowrap' }}
          >
            {c.meta}
          </span>
        </div>
        {Number.isFinite(c.perception?.score) && c.perception && <PerceptionRecord report={c.perception} t={t} />}
        {c.lines?.map((l, i) => (
          <div key={i} style={{ marginBottom: 4, fontSize: '0.8rem' }}>
            {l.office && (
              <span style={{ color: '#777', marginRight: 6 }}>
                {l.office} <span>{l.count}</span>
              </span>
            )}
            {l.chips.map((p, j) => (
              <span
                key={j}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 3,
                  marginRight: 6,
                  fontSize: '0.8rem',
                  color: '#aaa',
                }}
              >
                <span
                  style={{
                    width: 8,
                    height: 8,
                    background: p.color,
                    borderRadius: '50%',
                    display: 'inline-block',
                  }}
                />
                {p.name} {p.n}
              </span>
            ))}
            {c.winner}
          </div>
        ))}
        {c.detail && (
          <>
            <div style={{ marginBottom: 8 }}>
              <span className="elec-record-toggle" onClick={c.toggle}>
                {c.total}
              </span>
            </div>
            <div className="elec-record-detail" id={'elecRecordDetail-' + c.id}>
              {c.detail.length
                ? c.detail.map((row, i) => (
                    <div className="bill-history-entry" key={i}>
                      {row}
                    </div>
                  ))
                : t('sim.district.111')}
            </div>
          </>
        )}
        {c.verdict && (
          <div style={{ marginBottom: 8, fontSize: '0.85rem' }}>
            <b
              style={{
                color: c.passed
                  ? 'var(--pv-yes, #3fbf7f)'
                  : 'var(--pv-no, #e05555)',
              }}
            >
              {c.verdict}
            </b>
            <span style={{ color: '#888', marginLeft: 6 }}>{c.summary}</span>
          </div>
        )}
        <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
          {c.load && (
            <Action
              mode="load"
              label={t('sim.district.113')}
              onClick={c.load}
            />
          )}
          {c.show && (
            <Action
              mode="show"
              label={t('sim.district.114')}
              onClick={c.show}
            />
          )}
          <Action mode="delete" label={t('common.delete')} onClick={c.remove} />
        </div>
      </div>
    ))}
  </>
))
