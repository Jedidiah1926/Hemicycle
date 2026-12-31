import { useRef, useState } from 'react'
import { panel } from './panel'
type Slot = { id: string; name: string; savedAt?: string }
type Actions = {
  t: (key: string, args?: Record<string, string>) => string
  rename: (id: string, name: string) => boolean
}
type Active = Actions & { current: string | null; dirty: boolean }
type Card = Active & {
  slot?: Slot
  available: boolean
  full: boolean
  auto: boolean
  usage: string
  revert: () => void
  save: () => void
}
type List = Actions & {
  slots: Slot[]
  current: string | null
  favorites: Set<string>
  query: string
  available: boolean
  ago: (date?: string) => string
  open: (id: string) => void
  favorite: (id: string) => void
  remove: (id: string) => void
}
type Tabs = Active & {
  slots: Slot[]
  select: (id: string) => void
  close: (id: string) => void
}

function Editor({
  slot,
  rename,
  done,
}: {
  slot: Slot
  rename: Actions['rename']
  done: () => void
}) {
  const finished = useRef(false)
  function finish(value?: string) {
    if (finished.current) return
    finished.current = true
    done()
    if (value !== undefined) rename(slot.id, value)
  }
  return (
    <input
      className="save-rename-input"
      type="text"
      maxLength={40}
      defaultValue={slot.name}
      autoFocus
      onFocus={(e) => e.target.select()}
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      onBlur={(e) => finish(e.currentTarget.value)}
      onKeyDown={(e) => {
        e.stopPropagation()
        if (e.nativeEvent.isComposing) return
        if (e.key === 'Enter' || e.key === 'Escape') {
          e.preventDefault()
          finish(e.key === 'Enter' ? e.currentTarget.value : undefined)
        }
      }}
    />
  )
}
function Current({
  slot,
  available,
  dirty,
  full,
  auto,
  usage,
  t,
  rename,
  revert,
  save,
}: Card) {
  const [editing, edit] = useState(false)
  if (!slot)
    return (
      <div style={{ color: '#666', fontSize: '0.8rem' }}>
        {t(available ? 'sim.saveList.2' : 'sim.saveList.1')}
      </div>
    )
  const when = slot.savedAt
    ? new Date(slot.savedAt).toLocaleString(document.documentElement.lang || 'ko')
    : t('sim.saveList.3')
  return (
    <>
      <div
        style={{
          color: '#666',
          fontSize: '0.72rem',
          letterSpacing: 1,
          marginBottom: 2,
        }}
      >
        {t('sim.saveList.6')}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div
            className="save-current-name"
            style={{
              color: 'var(--tno-neon)',
              fontSize: '1.05rem',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {editing ? (
              <Editor slot={slot} rename={rename} done={() => edit(false)} />
            ) : (
              slot.name
            )}
          </div>
          <div style={{ color: '#666', fontSize: '0.72rem' }}>
            {t('sim.saveList.7')} {when}
            {(full || dirty) && (
              <>
                {' '}
                ·{' '}
                <span style={{ color: full ? '#ff6666' : 'var(--tno-gold)' }}>
                  {t(full ? 'sim.saveList.4' : 'sim.saveList.5')}
                </span>
              </>
            )}
          </div>
          <div style={{ color: '#555', fontSize: '0.7rem' }}>{usage}</div>
        </div>
        {dirty && !auto && (
          <button
            data-ic=""
            className="dup-btn"
            title={t('sim.saveList.8')}
            onClick={revert}
          >
            ↺
          </button>
        )}
        <button
          data-ic=""
          className="dup-btn"
          title={t('sim.saveList.9')}
          onClick={() => edit(true)}
        >
          ✎
        </button>
        <button
          className="add-btn"
          style={{
            width: 'auto',
            marginTop: 0,
            padding: '6px 12px',
            whiteSpace: 'nowrap',
          }}
          onClick={save}
          title="Ctrl+S"
        >
          {t('sim.saveList.10')}
        </button>
      </div>
    </>
  )
}
export const card = panel((props: Card) => (
  <Current key={props.slot?.id} {...props} />
))
function Row({ slot, model }: { slot: Slot; model: List }) {
  const [editing, edit] = useState(false)
  const { current, favorites, t, ago, rename, open, favorite, remove } = model
  const cur = slot.id === current,
    fav = favorites.has(slot.id),
    tip = t(fav ? 'sim.saveList.13' : 'sim.saveList.14')
  return (
    <div className={'sl-row' + (cur ? ' on' : '')}>
      <div
        className="sl-open"
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            open(slot.id)
          }
        }}
        onClick={() => open(slot.id)}
        title={t('sim.saveList.15')}
      >
        <span className="sl-text">
          <span className="sl-name">
            <b className="save-slot-name" data-slot-id={slot.id}>
              {editing ? (
                <Editor slot={slot} rename={rename} done={() => edit(false)} />
              ) : (
                slot.name
              )}
            </b>
            {cur && <span className="sl-tag">{t('sim.saveList.16')}</span>}
          </span>
          <span className="sl-meta">
            <span>
              {t('saveSelect.savedAgo', { t: ago(slot.savedAt) || '-' })}
            </span>
          </span>
        </span>
      </div>
      <div className="sl-tools">
        <button
          type="button"
          data-ic=""
          className={'sl-tool sl-fav' + (fav ? ' on' : '')}
          onClick={() => favorite(slot.id)}
          title={tip}
          aria-label={tip}
          aria-pressed={fav}
        >
          {fav ? '★' : '☆'}
        </button>
        <button
          type="button"
          data-ic=""
          className="sl-tool"
          title={t('sim.saveList.9')}
          onClick={() => edit(true)}
        >
          ✎
        </button>
        <button
          type="button"
          data-ic=""
          className="sl-tool sl-del"
          title={t('common.delete')}
          onClick={() => remove(slot.id)}
        >
          ✕
        </button>
      </div>
    </div>
  )
}
export const list = panel((props: List) => {
  const { available, slots, favorites, query, t } = props
  if (!available) return null
  const shown = slots
    .filter((s) =>
      String(s.name || '')
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
    )
    .sort(
      (a, b) =>
        Number(favorites.has(b.id)) - Number(favorites.has(a.id)) ||
        Date.parse(b.savedAt || '1970') - Date.parse(a.savedAt || '1970'),
    )
  return shown.length ? (
    shown.map((slot) => <Row key={slot.id} slot={slot} model={props} />)
  ) : (
    <div style={{ color: '#444', fontSize: '0.78rem', padding: '6px 0' }}>
      {t(slots.length ? 'sim.bill.56' : 'sim.saveList.12')}
    </div>
  )
})
function Tab({ slot, model }: { slot: Slot; model: Tabs }) {
  const [editing, edit] = useState(false)
  const { current, dirty, t, select, close, rename } = model
  const active = current === slot.id
  return (
    <div
      className={
        'save-tab' +
        (active ? ' active' : '') +
        (active && dirty ? ' dirty' : '')
      }
      data-slot-id={slot.id}
      onClick={() => select(slot.id)}
      onDoubleClick={() => edit(true)}
      title={t('sim.tabBar.renameTip', { name: slot.name })}
    >
      <span className="save-tab-name">
        {editing ? (
          <Editor slot={slot} rename={rename} done={() => edit(false)} />
        ) : (
          slot.name
        )}
      </span>
      <span
        data-ic=""
        className="save-tab-close"
        role="button"
        title={t('sim.tabBar.1')}
        onClick={(e) => {
          e.stopPropagation()
          close(slot.id)
        }}
      >
        ✕
      </span>
    </div>
  )
}
export const tabs = panel((props: Tabs) => (
  <>
    {props.slots.map((slot) => (
      <Tab key={slot.id} slot={slot} model={props} />
    ))}
  </>
))

type Summary = Slot & {
  nation: string
  tag?: string
  flag: string
  day: string
  time: string
  ago: string
  seats: { x: number; width: number; color: string }[]
  fav: boolean
}
type Resume = {
  slots: Summary[]
  query: string
  t: Actions['t']
  open: (id: string) => void
  favorite: (id: string) => void
  rename: (id: string) => void
  remove: (e: React.MouseEvent, id: string) => void
}
export const resumeList = panel(
  ({ slots, query, t, open, favorite, rename, remove }: Resume) => {
    const row = (s: Summary, hero = false) => {
      const fav = t(s.fav ? 'saveSelect.fav.remove' : 'saveSelect.fav.add')
      return (
        <div
          key={s.id}
          className={'sl-row' + (hero ? ' sl-hero' : '')}
          data-save={s.id}
        >
          <button
            type="button"
            className="save-card-main sl-open"
            onClick={() => open(s.id)}
          >
            <span className="sl-flag" aria-hidden="true">
              {s.flag.startsWith('data:image/') ? (
                <img src={s.flag} alt="" decoding="async" draggable={false} />
              ) : (
                Array.from((s.nation || s.name || '').trim())[0] || '?'
              )}
            </span>
            <span className="sl-text">
              {hero && <small>{t('saveSelect.last')}</small>}
              <span className="sl-name">
                <b translate="no">{s.name}</b>
                {s.tag && <span className="sl-tag">{s.tag}</span>}
              </span>
              <span className="sl-meta">
                {s.nation && !s.name.includes(s.nation) && (
                  <span translate="no">{s.nation}</span>
                )}
                {s.day && <span>{t('saveSelect.gameDate', { d: s.day })}</span>}
                <time dateTime={s.savedAt} title={s.time}>
                  {t('saveSelect.savedAgo', { t: s.ago })}
                </time>
              </span>
            </span>
            <svg
              className="sl-seats"
              viewBox="0 0 100 4"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              {s.seats.map((p, i) => (
                <rect
                  key={i}
                  x={p.x}
                  width={p.width}
                  height="4"
                  fill={p.color}
                />
              ))}
            </svg>
            {hero && (
              <span className="sl-go">
                {t('saveSelect.resume')} <span aria-hidden="true">›</span>
              </span>
            )}
          </button>
          <div className="sl-tools">
            <button
              type="button"
              data-ic=""
              className={'sl-tool sl-fav' + (s.fav ? ' on' : '')}
              onClick={() => favorite(s.id)}
              title={fav}
              aria-label={fav}
              aria-pressed={s.fav}
            >
              {s.fav ? '★' : '☆'}
            </button>
            <button
              type="button"
              data-ic=""
              className="sl-tool"
              onClick={() => rename(s.id)}
              title={t('saveSelect.rename')}
              aria-label={t('saveSelect.rename')}
            >
              <svg
                data-px="pencil"
                viewBox="0 0 24 24"
                width="16"
                height="16"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M4 20l1-4L16.500 4.500a2 2 0 0 1 3 3L8 19z" />
                <path d="M14.500 6.500l3 3" />
              </svg>
            </button>
            <button
              type="button"
              data-ic=""
              className="sl-tool sl-del"
              onClick={(e) => remove(e, s.id)}
              title={t('saveSelect.deleteTip')}
              aria-label={t('common.delete')}
            >
              <svg
                data-px="trash"
                viewBox="0 0 20 20"
                width="16"
                height="16"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M3.5 5.5h13M8 5.5V4a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v1.5M5.5 5.5l.7 10.6a1 1 0 0 0 1 .9h5.6a1 1 0 0 0 1-.9l.7-10.6M8.5 8.5v5.5M11.5 8.5v5.5" />
              </svg>
            </button>
          </div>
        </div>
      )
    }
    if (!slots.length)
      return (
        <div className="save-select-empty sl-empty">
          {t('saveSelect.empty.first')}
        </div>
      )
    if (query) {
      const found = slots.filter((s) =>
        (s.name + ' ' + s.nation).toLowerCase().includes(query),
      )
      return found.length ? (
        <>{found.map((s) => row(s))}</>
      ) : (
        <div className="save-select-empty sl-empty">
          {t('common.noResults')}
        </div>
      )
    }
    const rest = slots.slice(1),
      favs = rest.filter((s) => s.fav)
    const group = (title: string, list: Summary[]) =>
      list.length ? (
        <>
          <h3 className="sl-title">{title}</h3>
          {list.map((s) => row(s))}
        </>
      ) : null
    return (
      <>
        {row(slots[0], true)}
        {group(t('saveSelect.favorites'), favs)}
        {group(
          t(favs.length ? 'saveSelect.others' : 'saveSelect.saves'),
          rest.filter((s) => !s.fav),
        )}
      </>
    )
  },
)

type Pick = {
  items: {
    title: string
    note?: string
    badge?: string
    badgeLabel?: string
    lock?: string
    choose?: () => void
  }[]
  empty: string
}
export const pickSave = panel(({ items, empty }: Pick) =>
  items.length ? (
    <>
      {items.map(({ title, note, badge, badgeLabel, lock, choose }, i) => (
        <div
          key={i}
          className={
            'save-tab-preset-item' + (lock ? ' save-tab-preset-soon' : '')
          }
          title={lock}
          onClick={choose}
        >
          {title}
          {badgeLabel && (
            <>
              {' '}
              <span className={'save-tab-preset-badge ' + badge}>
                {badgeLabel}
              </span>
            </>
          )}
          {note && (
            <>
              {' '}
              <span className="save-tab-preset-date">{note}</span>
            </>
          )}
        </div>
      ))}
    </>
  ) : (
    <div className="save-tab-preset-empty">{empty}</div>
  ),
)
