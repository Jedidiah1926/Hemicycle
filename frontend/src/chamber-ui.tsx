import { useCallback, type CSSProperties } from 'react'
import { panel } from './panel'

type Id = string | number
type T = (key: string) => string
type Group = { id: Id; name: string; color: string; seats: number }
type Party = Group & {
  index: number
  max: number
  ruling: boolean
  status: string
  ideology: string
  photo: string
  background: string
  factions: Group[]
}
type Chamber = {
  t: T
  type: string
  label: string
  seatKey: string
  parties: Party[]
  fill: (node: HTMLDivElement) => void
  drag: (node: HTMLSpanElement) => void
  logo: (id: Id) => void
  commit: (id: Id, value: number, faction?: Id) => number
}
const row: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 6,
  minWidth: 0,
}
const clip: CSSProperties = {
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
}
function Dot({ color, size }: { color: string; size: number }) {
  return (
    <span
      style={{
        width: size,
        height: size,
        background: color,
        borderRadius: '50%',
        flexShrink: 0,
      }}
    />
  )
}
// A native change commits once per edit. Read back the game value after caps and play locks.
function Seats({ model, p, f }: { model: Chamber; p: Party; f?: Group }) {
  const value = (f || p).seats
  const disabled = p.status === 'dissolved'
  return (
    <input
      type="number"
      min={0}
      max={f ? undefined : p.max}
      disabled={disabled}
      data-party-index={f ? undefined : p.index}
      data-faction-id={f?.id}
      aria-label={(f || p).name + ' ' + model.label}
      defaultValue={value}
      style={{
        width: f ? 55 : 65,
        fontSize: f ? '0.8rem' : undefined,
        ...(disabled ? { opacity: 0.5, cursor: 'not-allowed' } : {}),
      }}
      ref={(node) => {
        if (!node) return
        if (node !== document.activeElement) node.value = String(value)
        const change = () => {
          node.value = String(
            model.commit(p.id, parseInt(node.value) || 0, f?.id),
          )
        }
        node.addEventListener('change', change)
        return () => node.removeEventListener('change', change)
      }}
    />
  )
}
function PartyCard({ model, p }: { model: Chamber; p: Party }) {
  const { t, type } = model
  const handle = useCallback(
    (node: HTMLSpanElement | null) => {
      if (node) model.drag(node)
    },
    [type],
  )
  const sum = p.factions.reduce((s, f) => s + f.seats, 0),
    ok = sum === p.seats
  return (
    <div
      className={
        'card-item drag-card-partylist-' + type + (p.ruling ? ' is-ruling' : '')
      }
      data-pid={p.id}
      style={{ borderLeftColor: p.color }}
    >
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'auto auto 1fr',
          gridTemplateRows: 'auto auto',
          columnGap: 8,
          rowGap: 3,
          alignItems: 'center',
        }}
      >
        <span className="drag-handle" style={{ gridRow: '1/3' }} ref={handle}>
          ⋮⋮
        </span>
        <div
          className="leader-photo-box"
          title={t('sim.party.8')}
          onClick={() => model.logo(p.id)}
          style={{ gridRow: '1/3', width: 45, height: 45, flexShrink: 0 }}
        >
          {p.photo ? (
            <img
              src={p.photo}
              alt={t('sim.contentParty.3')}
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'contain',
                display: 'block',
                background: p.background,
                padding: 3,
                boxSizing: 'border-box',
              }}
            />
          ) : (
            <div
              style={{
                ...row,
                width: '100%',
                height: '100%',
                background: p.color + '22',
                justifyContent: 'center',
                fontSize: '1.2rem',
                color: p.color + '88',
              }}
            >
              ⚑
            </div>
          )}
        </div>
        <div style={{ ...row, justifyContent: 'space-between' }}>
          <span style={row}>
            <Dot size={9} color={p.color} />
            <span style={{ ...clip, fontSize: '1rem' }}>{p.name}</span>
          </span>
          {(p.status === 'dissolved' || p.status === 'banned') && (
            <span className={'party-status-badge status-' + p.status}>
              {t(p.status === 'dissolved' ? 'sim.export.3' : 'sim.vote.32')}
            </span>
          )}
        </div>
        <div style={{ ...row, justifyContent: 'space-between' }}>
          <span
            style={{ ...clip, color: '#666', fontSize: '0.8rem', minWidth: 0 }}
          >
            {p.ideology}
          </span>
          <label
            style={{
              ...row,
              gap: 5,
              flexShrink: 0,
              color: '#555',
              fontSize: '0.75rem',
              whiteSpace: 'nowrap',
            }}
          >
            {model.label}
            <Seats model={model} p={p} />
          </label>
        </div>
      </div>
      {p.factions.length > 0 && (
        <div
          style={{
            marginTop: 6,
            borderTop: '1px solid #1a1d22',
            paddingTop: 5,
          }}
        >
          {p.factions.map((f) => (
            <div
              key={f.id}
              style={{
                ...row,
                padding: '3px 0',
                borderBottom: '1px solid #111',
              }}
            >
              <Dot color={f.color} size={6} />
              <span
                style={{ ...clip, flex: 1, fontSize: '0.8rem', color: '#888' }}
              >
                {f.name}
              </span>
              <Seats model={model} p={p} f={f} />
            </div>
          ))}
          <div
            data-faction-sum=""
            data-party-id={p.id}
            data-seat-key={model.seatKey}
            style={{
              textAlign: 'right',
              fontSize: '0.75rem',
              marginTop: 3,
              color: ok ? '#00cc66' : '#cc3333',
            }}
          >
            {t('sim.party.10')} {sum}/{p.seats}
            {t('sim.party.11')} {ok ? '✓' : '✗'}
          </div>
        </div>
      )}
    </div>
  )
}
export const chamber = panel((model: Chamber) =>
  model.parties.length ? (
    <>
      <div
        data-seat-sum={model.type}
        ref={(node) => {
          if (node) model.fill(node)
        }}
      />
      {model.parties.map((p) => (
        <PartyCard key={p.id} p={p} model={model} />
      ))}
    </>
  ) : (
    <div style={{ textAlign: 'center', color: '#555', padding: 20 }}>
      {model.t('sim.party.7')}
    </div>
  ),
)

type Choice = {
  id: Id
  name: string
  color?: string
  sub?: boolean
  checked: boolean
}
type Filters = {
  t: T
  parties: Choice[]
  ideologies: Choice[]
  clear: () => void
  toggle: (kind: 'parties' | 'ideologies', id: string, checked: boolean) => void
}
const heading = { color: '#888', fontSize: '0.78rem', letterSpacing: 1 }
export const memberFilters = panel(
  ({ t, parties, ideologies, clear, toggle }: Filters) => {
    function choices(kind: 'parties' | 'ideologies', items: Choice[]) {
      return (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 4,
            maxHeight: 140,
            overflowY: 'auto',
            scrollbarGutter: 'stable',
            marginBottom: kind === 'parties' ? 10 : 0,
          }}
        >
          {items.length ? (
            items.map((i) => (
              <label
                key={i.id}
                style={{
                  ...row,
                  fontSize: '0.83rem',
                  color: '#ccc',
                  cursor: 'pointer',
                  paddingLeft: i.sub ? 16 : 0,
                }}
              >
                <input
                  type="checkbox"
                  checked={i.checked}
                  onChange={(e) => toggle(kind, String(i.id), e.target.checked)}
                />
                {i.color && <Dot size={8} color={i.color} />}
                {i.sub ? '└ ' : ''}
                {i.name}
              </label>
            ))
          ) : (
            <div style={{ color: '#444', fontSize: '0.78rem' }}>
              {t(kind === 'parties' ? 'sim.indep.2' : 'sim.indep.3')}
            </div>
          )}
        </div>
      )
    }
    return (
      <>
        <div
          style={{ ...row, justifyContent: 'space-between', marginBottom: 6 }}
        >
          <span style={heading}>{t('sim.mainContentSetup.2')}</span>
          <button
            type="button"
            onClick={clear}
            style={{
              color: '#888',
              fontSize: '0.72rem',
              cursor: 'pointer',
              textDecoration: 'underline',
              border: 0,
              background: 'none',
            }}
          >
            {t('sim.contentTable.2')}
          </button>
        </div>
        {choices('parties', parties)}
        <div style={{ ...heading, marginBottom: 6 }}>{t('sim.main.26')}</div>
        {choices('ideologies', ideologies)}
      </>
    )
  },
)
