import { Fragment } from 'react'
import { panel } from './panel'

type HelpCard = {
  title: string
  path: string
  description: string
  disabled: boolean
  open?: () => void
  inner?: [string, string][]
}
export const helpPage = panel(
  ({
    intro,
    cards,
    label,
  }: {
    intro: string
    cards: HelpCard[]
    label: string
  }) => (
    <>
      <p className="help-intro">{intro}</p>
      {cards.map((c, i) => (
        <div key={i} className={'help-card' + (c.disabled ? ' is-hidden' : '')}>
          <div className="help-card-head">
            <span className="help-card-path">{c.path} ›</span>
            <span className="help-card-title">{c.title}</span>
            <button
              type="button"
              className="help-open"
              style={{ display: c.open ? undefined : 'none' }}
              disabled={c.disabled}
              onClick={c.open}
            >
              {label}
            </button>
          </div>
          <p className="help-desc">{c.description}</p>
          {!!c.inner?.length && (
            <dl className="help-inner">
              {c.inner.map(([name, text], j) => (
                <Fragment key={j}>
                  <dt>{name}</dt>
                  <dd style={{ whiteSpace: 'pre-line' }}>{text}</dd>
                </Fragment>
              ))}
            </dl>
          )}
        </div>
      ))}
    </>
  ),
)
type Search = {
  items: { path: string; note?: string; locked?: boolean }[]
  selected: number
  empty: string
  pick?: (i: number) => void
}
export const searchResults = panel(
  ({ items, selected, empty, pick }: Search) => (
    <>
      {!items.length && empty && <div className="mn-search-empty">{empty}</div>}
      {items.map(({ path, note, locked }, i) => (
        <button
          type="button"
          key={i}
          data-i={i}
          className={
            'mn-search-item' +
            (i === selected ? ' sel' : '') +
            (locked ? ' locked' : '')
          }
          role={pick ? 'option' : undefined}
          aria-selected={pick ? i === selected : undefined}
          onMouseDown={
            pick
              ? (e) => {
                  e.preventDefault()
                  pick(i)
                }
              : undefined
          }
        >
          <span className="mn-search-path">{path}</span>
          {note && <span className="mn-search-match">{note}</span>}
        </button>
      ))}
    </>
  ),
)
export const languages = panel(
  ({
    items,
    cur,
  }: {
    items: { name: string; code: string; note: string }[]
    cur: string
  }) => (
    <>
      {items.map((l) => (
        <button
          type="button"
          key={l.code}
          className={'set-choice' + (l.code === cur ? ' active' : '')}
          role="radio"
          aria-checked={l.code === cur}
          data-lang={l.code}
        >
          <span className="font-dot" />
          <span className="set-name" translate="no">
            {l.name}
          </span>
          {l.note && <span className="font-note">{l.note}</span>}
        </button>
      ))}
    </>
  ),
)
export const lessonProgress = panel(
  ({ count, index }: { count: number; index: number }) => (
    <>
      {Array.from({ length: count }, (_, i) => (
        <span
          key={i}
          className={i < index ? 'past' : i === index ? 'now' : ''}
        />
      ))}
    </>
  ),
)
type Steps = {
  steps: [string, string, number | null, string?][]
  cur: string
  title: string
  go: (group: string, tab: string) => void
}
export const lawSteps = panel(({ steps, cur, title, go }: Steps) => (
  <>
    {steps.map(([tab, label, n, main], i) => (
      <Fragment key={tab}>
        {i > 0 && <span className="lp-arrow">›</span>}
        <button
          type="button"
          className={'lp-step' + (cur === tab ? ' active' : '')}
          title={main === 'cabinet' ? title : undefined}
          onClick={() => go(main || 'law', tab)}
        >
          {label}
          {n != null && (
            <>
              {' '}
              <b>{n}</b>
            </>
          )}
        </button>
      </Fragment>
    ))}
  </>
))
type News = {
  view: string
  items: [string, string][]
  label: string
  choose: (view: string) => void
  download: () => void
}
export const newsToolbar = panel(
  ({ view, items, label, choose, download }: News) => (
    <>
      <div className="nw-seg">
        {items.map(([id, name]) => (
          <button
            key={id}
            type="button"
            data-view={id}
            className={view === id ? 'on' : ''}
            onClick={() => choose(id)}
          >
            {name}
          </button>
        ))}
      </div>
      <span className="nw-grow" />
      <button type="button" className="nw-btn" data-png="" onClick={download}>
        📷 <span>{label}</span>
      </button>
    </>
  ),
)
type Frame = {
  title: string
  closeLabel: string
  close: () => void
  wide: boolean
}
export const dialogFrame = panel(
  ({ title, closeLabel, wide, close }: Frame) => (
    <div
      className={'settings-frame-box' + (wide ? ' wide' : '')}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="settings-frame-head">
        <span>{title}</span>
        <button
          data-ic=""
          type="button"
          className="settings-frame-close"
          title={closeLabel}
          aria-label={closeLabel}
          onClick={close}
        >
          ✕
        </button>
      </div>
      <iframe
        className="settings-frame"
        aria-label={title}
        allow="fullscreen"
      />
    </div>
  ),
)

function Chevron() {
  return (
    <svg
      data-px="chevron-up"
      className="mn-chev"
      viewBox="0 0 12 12"
      width="12"
      height="12"
      aria-hidden="true"
    >
      <path
        d="M3 7.5 6 4.5 9 7.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}
function SidebarLabel({
  folder = false,
  count = false,
}: {
  folder?: boolean
  count?: boolean
}) {
  return (
    <>
      <span className="mn-dot" aria-hidden="true" />
      <span className="mn-text" />
      {count && <span className="mn-n" hidden />}
      {folder && (
        <span className="mn-fold">
          <Chevron />
        </span>
      )}
    </>
  )
}
export const sidebarFolder = panel(({ label }: { label: string }) => (
  <>
    <span className="mn-dot" aria-hidden="true" />
    <span className="mn-text">{label}</span>
    <span className="mn-fold">
      <Chevron />
    </span>
  </>
))
export const sidebarGroup = panel(
  ({
    items,
    toggle,
    activate,
  }: {
    items: { id: string; folder: boolean }[]
    toggle: () => void
    activate: (index: number, fold: boolean) => void
  }) => (
    <>
      <button
        type="button"
        className="mn-group-head"
        data-tip-when="collapsed"
        onClick={toggle}
      >
        <span className="mn-icon" />
        <span className="mn-label" />
        <Chevron />
      </button>
      <div className="mn-items">
        {items.map(({ id, folder }, i) => (
          <button
            type="button"
            key={id || i}
            className="mn-item"
            data-tip-when="collapsed"
            onClick={(e) =>
              activate(i, !!(e.target as Element).closest('.mn-fold'))
            }
          >
            <SidebarLabel folder={folder} count={folder} />
          </button>
        ))}
      </div>
    </>
  ),
)
export const sidebarViews = panel(
  ({ ids, select }: { ids: string[]; select: (index: number) => void }) => (
    <>
      {ids.map((id, i) => (
        <button
          type="button"
          key={id}
          data-side-view={id}
          className="mn-item mn-subitem"
          data-tip-when="collapsed"
          onClick={() => select(i)}
        >
          <SidebarLabel count />
        </button>
      ))}
    </>
  ),
)
