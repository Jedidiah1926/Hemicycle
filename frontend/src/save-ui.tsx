import { useRef, useState, type ComponentType } from 'react'
import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { createStore, useStore } from 'zustand'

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

// Keep one store per mount. Legacy callers measure the DOM as soon as rendering returns.
function panel<P extends object>(View: ComponentType<P>) {
  const mounts = new WeakMap<HTMLElement, (props: P) => void>()
  return (node: HTMLElement, props: P) => {
    let update = mounts.get(node)
    if (!update) {
      const store = createStore<P>(() => props)
      function Panel() {
        const state = useStore(store)
        return <View {...state} />
      }
      const root = createRoot(node)
      update = (next) => flushSync(() => store.setState(next, true))
      mounts.set(node, update)
      flushSync(() => root.render(<Panel />))
    } else update(props)
  }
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
    ? new Date(slot.savedAt).toLocaleString('ko-KR')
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
