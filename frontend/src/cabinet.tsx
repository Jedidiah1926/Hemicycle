import { panel } from './panel'
type Vote = 'yea' | 'nay' | 'abs'
type Seat = {
  voteKey: string
  label: string
  name?: string
  photo?: string
  partyName: string
  partyColor: string
  vacant: boolean
  vote?: Vote
  voteColor?: string
}
type Cabinet = {
  rows: Seat[][]
  councilMode: boolean
  t: (key: string) => string
  cast: (key: string, vote: Vote) => void
}
const votes = [
  ['yea', 23, '#00ff88'],
  ['nay', 24, '#ff2244'],
  ['abs', 25, '#888888'],
] as const
const clipped = {
  whiteSpace: 'nowrap',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
} as const
function Member({
  seat: s,
  councilMode,
  t,
  cast,
}: Omit<Cabinet, 'rows'> & { seat: Seat }) {
  const c = s.partyColor,
    v = s.voteColor
  return (
    <div style={{ textAlign: 'center', width: 130 }}>
      <div
        style={{
          ...clipped,
          color: '#e0e0e0',
          fontSize: '0.85rem',
          marginBottom: 6,
        }}
        title={s.label}
      >
        {s.label}
      </div>
      <div
        className="leader-photo-box"
        style={{
          width: 70,
          height: 88,
          margin: '0 auto',
          pointerEvents: 'none',
          ...(v
            ? {
                boxShadow: '0 0 10px ' + v + ', 0 0 18px ' + v,
                border: '2px solid ' + v,
              }
            : s.vacant
              ? { opacity: 0.4 }
              : {}),
        }}
      >
        {s.photo ? (
          <img src={s.photo} alt="" />
        ) : (
          <div className="photo-ph">👤</div>
        )}
      </div>
      <div
        style={{ ...clipped, color: '#ccc', fontSize: '0.82rem', marginTop: 6 }}
        title={s.name || ''}
      >
        {s.vacant ? t('sim.core.41') : s.name || t('sim.core.43')}
      </div>
      <div
        style={{
          ...clipped,
          display: 'inline-block',
          marginTop: 4,
          padding: '1px 8px',
          border: '1px solid ' + c,
          color: c,
          fontSize: '0.7rem',
          maxWidth: '100%',
          boxSizing: 'border-box',
          ...(!s.vacant && {
            boxShadow: '0 0 6px ' + c,
            textShadow: '0 0 4px ' + c,
          }),
        }}
      >
        {s.partyName}
      </div>
      {councilMode &&
        (s.vacant ? (
          <div style={{ marginTop: 4, color: '#555', fontSize: '0.68rem' }}>
            {t('sim.core.42')}
          </div>
        ) : (
          <div
            style={{
              display: 'flex',
              gap: 2,
              marginTop: 4,
              justifyContent: 'center',
            }}
          >
            {votes.map(([key, n, color]) => (
              <button
                type="button"
                key={key}
                aria-pressed={s.vote === key}
                onClick={() => cast(s.voteKey, key)}
                style={{
                  flex: 1,
                  background: s.vote === key ? color : 'transparent',
                  color: s.vote === key ? '#000' : color,
                  border: '1px solid ' + color,
                  fontSize: '0.65rem',
                  padding: '2px 0',
                  cursor: 'pointer',
                  fontFamily: 'inherit',
                }}
              >
                {t('sim.contentVote.' + n)}
              </button>
            ))}
          </div>
        ))}
    </div>
  )
}
export const cabinetGrid = panel(({ rows, ...props }: Cabinet) => (
  <>
    {rows.map((row, i) => (
      <div
        key={i}
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: 22,
          marginTop: i ? 20 : 0,
        }}
      >
        {row.map((s) => (
          <Member key={s.voteKey} seat={s} {...props} />
        ))}
      </div>
    ))}
  </>
))
