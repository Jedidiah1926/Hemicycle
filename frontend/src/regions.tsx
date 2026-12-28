import { panel } from './panel'
import { commit } from './editors'
import type { CSSProperties } from 'react'
type T = (key: string, args?: Record<string, number>) => string
type Row = { id: string; name: string; color: string }
type RegionList = {
  items: (Row & { count: number })[]
  active: string
  t: T
  select: (id: string) => void
  remove: (id: string) => void
  update: (id: string, field: 'name' | 'color', value: string) => void
}
const line = { display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }
const clipped = {
  minWidth: 0,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
} as const
export const regionList = panel(
  ({ items, active, t, select, remove, update }: RegionList) => (
    <>
      {!items.length && (
        <div
          style={{
            color: '#444',
            fontSize: '0.8rem',
            padding: 10,
            textAlign: 'center',
            border: '1px solid #222',
            background: '#0a0c10',
          }}
        >
          {t('sim.district.124')}
        </div>
      )}
      {items.map((r) => (
        <div
          className={'card-item' + (active === r.id ? ' region-active' : '')}
          key={r.id}
          style={
            {
              ...line,
              '--region-color': r.color,
              borderLeftColor: r.color,
              gap: 8,
              marginBottom: 6,
              padding: '6px 8px',
              cursor: 'pointer',
            } as CSSProperties
          }
          onClick={() => select(r.id)}
          title={t(active === r.id ? 'sim.district.125' : 'sim.district.126')}
        >
          <input
            type="color"
            key={'c' + r.color}
            defaultValue={r.color}
            onClick={(e) => e.stopPropagation()}
            ref={commit((el) => update(r.id, 'color', el.value))}
            style={{
              width: 28,
              height: 28,
              padding: 0,
              border: '1px solid #333',
              background: 'none',
              cursor: 'pointer',
              flexShrink: 0,
            }}
          />
          <input
            type="text"
            key={'n' + r.name}
            defaultValue={r.name}
            onClick={(e) => e.stopPropagation()}
            ref={commit((el) => update(r.id, 'name', el.value))}
            style={{
              flex: 1,
              minWidth: 0,
              background: '#000',
              border: '1px solid #2a2a2a',
              color: '#e0e0e0',
              fontFamily: 'inherit',
              fontSize: '0.9rem',
              padding: '5px 8px',
              boxSizing: 'border-box',
            }}
          />
          {active === r.id && (
            <span className="region-active-badge" style={{ flexShrink: 0 }}>
              {t('sim.district.127')}
            </span>
          )}
          <span style={{ color: '#666', fontSize: '0.75rem', flexShrink: 0 }}>
            {t('sim.district.128', { count: r.count })}
          </span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              remove(r.id)
            }}
            style={{
              background: 'transparent',
              border: '1px solid #333',
              color: '#a55',
              fontFamily: 'inherit',
              fontSize: '0.75rem',
              padding: '3px 8px',
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            {t('common.delete')}
          </button>
        </div>
      ))}
    </>
  ),
)
type Values = Row & {
  seats?: number
  used?: number
  parties: (Row & { value: number })[]
}
type Editor = {
  rows: Values[]
  t: T
  hidden?: boolean
  setSeats?: (id: string, v: string) => void
  change: (id: string, party: string, v: string) => void
}
const numStyle = {
  width: '100%',
  boxSizing: 'border-box',
  background: '#000',
  border: '1px solid var(--tno-border)',
  color: 'var(--tno-neon)',
  fontFamily: 'inherit',
  fontSize: '0.85rem',
  padding: 4,
  textAlign: 'center',
} as const
export const regionValues = panel(
  ({ rows, t, hidden, setSeats, change }: Editor) =>
    hidden ? null : (
      <>
        {!rows.length && (
          <div style={{ color: '#444', fontSize: '0.78rem' }}>
            {t('sim.union.46')}
          </div>
        )}
        {rows.map(({ id, color, name, used = 0, seats = 0, parties }) => (
          <div
            className={setSeats ? 'region-seat-block' : undefined}
            key={id}
            style={{
              marginBottom: 10,
              padding: 8,
              background: '#0a0c10',
              border: '1px solid #222',
            }}
          >
            <div style={{ ...line, marginBottom: 6 }}>
              <span
                style={{
                  width: 9,
                  height: 9,
                  background: color,
                  borderRadius: '50%',
                  flexShrink: 0,
                }}
              />
              <span
                style={{
                  ...clipped,
                  color: '#aaa',
                  fontSize: '0.85rem',
                  flex: 1,
                }}
              >
                {name}
              </span>
              {setSeats && (
                <>
                  <span style={{ color: '#666', fontSize: '0.75rem' }}>
                    {t('sim.party.9')}
                  </span>
                  <input
                    type="number"
                    min="0"
                    key={seats}
                    defaultValue={seats}
                    ref={commit((el) => setSeats(id, el.value))}
                    style={{ ...numStyle, width: 60 }}
                  />
                </>
              )}
            </div>
            {setSeats && (seats > 0 || used > 0) && (
              <div
                className="region-seat-used"
                style={{
                  fontSize: '0.72rem',
                  marginBottom: 5,
                  color:
                    used > seats
                      ? '#ff5566'
                      : used === seats
                        ? 'var(--vote-yea, #00ff88)'
                        : '#888',
                }}
              >
                {t('sim.union.47')} {used} / {seats}
                {t('sim.party.11')}
                {used > seats && ' ' + t('sim.union.48')}
              </div>
            )}
            {parties.map((p) => (
              <div
                key={p.id}
                style={{
                  display: 'grid',
                  gridTemplateColumns: setSeats ? '1fr 60px' : '1fr 75px',
                  gap: 6,
                  marginBottom: 4,
                  alignItems: 'center',
                }}
              >
                <div style={line}>
                  <span
                    style={{
                      width: 8,
                      height: 8,
                      background: p.color,
                      borderRadius: '50%',
                      flexShrink: 0,
                    }}
                  />
                  <span
                    style={{ ...clipped, fontSize: '0.82rem' }}
                    title={p.name}
                  >
                    {p.name}
                  </span>
                </div>
                <input
                  type="number"
                  aria-label={name + ' · ' + p.name}
                  key={p.value}
                  min="0"
                  max={setSeats ? undefined : 100}
                  defaultValue={p.value}
                  style={numStyle}
                  ref={commit((el) => change(id, String(p.id), el.value))}
                />
              </div>
            ))}
          </div>
        ))}
      </>
    ),
)
