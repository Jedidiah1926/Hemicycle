import { panel } from './panel'
type Member = {
  name: string
  color: string
  seats: string
  checked: boolean
  partial?: boolean
  change: (on: boolean) => void
}
export const mergeMembers = panel(
  ({ items }: { items: (Member & { key: string; faction: boolean })[] }) => (
    <>
      {items.map(
        ({ name, color, seats, checked, partial, change, key, faction }) => (
          <label
            key={key}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              cursor: 'pointer',
              ...(faction
                ? {
                    padding: '4px 8px 4px 30px',
                    border: '1px solid #1a1a1a',
                    borderTop: 'none',
                    margin: '-4px 0 4px',
                  }
                : {
                    padding: '6px 8px',
                    border: '1px solid #222',
                    marginBottom: 4,
                  }),
            }}
          >
            <input
              type="checkbox"
              checked={checked}
              data-partial={partial ? '1' : undefined}
              ref={(el) => {
                if (el) el.indeterminate = !!partial
              }}
              onChange={(e) => change(e.currentTarget.checked)}
            />
            <span
              style={{
                width: faction ? 8 : 10,
                height: faction ? 8 : 10,
                display: 'inline-block',
                flexShrink: 0,
                background: color,
              }}
            />
            <span
              style={{
                flex: 1,
                minWidth: 0,
                color: faction ? '#999' : '#ccc',
                fontSize: faction ? '0.85rem' : undefined,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {name}
            </span>
            <span
              style={{
                color: faction ? '#555' : '#666',
                fontSize: faction ? '0.72rem' : '0.75rem',
                whiteSpace: 'nowrap',
              }}
            >
              {seats}
            </span>
          </label>
        ),
      )}
    </>
  ),
)
export const mergePreview = panel(
  ({
    error,
    names,
    target,
    totals,
  }: {
    error?: string
    names: string
    target: string
    totals: string
  }) =>
    error ? (
      <span style={{ color: '#888' }}>{error}</span>
    ) : (
      <>
        <div style={{ color: '#aaa' }}>{names}</div>
        <div style={{ color: 'var(--tno-neon)', marginTop: 4 }}>
          → {target} : {totals}
        </div>
      </>
    ),
)
export const seatTotal = panel(
  ({
    label,
    sum,
    total,
    unit,
    message,
  }: {
    label: string
    sum: number
    total: number
    unit: string
    message: string
  }) => (
    <>
      <span>
        {label} <b>{sum}</b> / {total}
        {unit}
      </span>
      <span>{message}</span>
    </>
  ),
)
