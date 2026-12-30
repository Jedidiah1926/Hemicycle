import { panel } from './panel'
import { Boundary, rootOptions } from './recovery'
import { create } from 'zustand'
import { useState } from 'react'
import type { ReactNode, CSSProperties } from 'react'
import { createRoot } from 'react-dom/client'
import { createPortal, flushSync } from 'react-dom'

type Id = string | number
export type Option = { id: Id; name: string }
type T = (key: string, args?: Record<string, string>) => string
// Keep a single commit per edit, including Tab navigation and IME input.
export function commit<
  E extends HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement,
>(save: (el: E) => void) {
  return (node: E | null) => {
    if (!node) return
    const change = () => save(node)
    node.addEventListener('change', change)
    return () => node.removeEventListener('change', change)
  }
}
export function mount(host: HTMLElement, content: ReactNode) {
  const root = createRoot(host, rootOptions)
  flushSync(() => root.render(<Boundary host={host}>{content}</Boundary>))
  return () => root.unmount()
}
export type Base = {
  t: T
  label: T
  index: number
  name: string
  abbr: string
  color: string
  description: string
  status: string
  founded: string
  custom: boolean
  mode: string
  parent: Id
  ideology: Id
  parents: Option[]
  subs: Option[]
  chambers: { key: string; name: string; active: boolean }[]
  update: (key: string, value: string | number) => void
  pick: (el: HTMLInputElement) => void
  hex: (el: HTMLInputElement) => void
  statusChange: (status: string) => void
  participate: (key: string, on: boolean) => void
  all?: (value: boolean) => void
  photo: (mode: string) => void
  duplicate: () => void
  remove: () => void
}
export function Field({
  title,
  children,
  top,
}: {
  title: string
  children: ReactNode
  top?: boolean
}) {
  return (
    <div className={'pf-field' + (top ? ' top' : '')}>
      <span className="pf-label">{title}</span>
      <div className="pf-ctl">{children}</div>
    </div>
  )
}
function options(items: Option[]) {
  return items.map((o) => (
    <option key={o.id} value={o.id}>
      {o.name}
    </option>
  ))
}
export function PartyBase(p: Base) {
  const { t, label, update } = p,
    disabled = p.status === 'dissolved'
  const ideology = (e: React.ChangeEvent<HTMLSelectElement>) =>
    update('ideologyId', Number(e.target.value))
  return (
    <>
      <Field title={label('name')}>
        <input
          type="text"
          data-party-field="name"
          data-party-index={p.index}
          defaultValue={p.name}
          disabled={disabled}
          placeholder={t('sim.fraud.33')}
          ref={commit<HTMLInputElement>((el) => update('name', el.value))}
        />
      </Field>
      <Field title={label('abbr')}>
        <input
          type="text"
          data-party-field="abbr"
          defaultValue={p.abbr}
          disabled={disabled}
          title={t('sim.fraud.31')}
          ref={commit<HTMLInputElement>((el) => update('abbr', el.value))}
        />
        <div className="color-input-group">
          <input
            type="text"
            className="hex-input"
            aria-label={t('common.a11y.colorCode', { name: p.name })}
            defaultValue={p.color}
            ref={commit(p.hex)}
          />
          <input
            type="color"
            aria-label={t('common.a11y.color', { name: p.name })}
            defaultValue={p.color}
            onInput={(e) => p.pick(e.currentTarget)}
          />
        </div>
      </Field>
      <Field title={label('ideology')}>
        <div className="ideo-pair" style={{ display: 'flex', gap: 5 }}>
          <select
            title={t('sim.main.26')}
            style={{ flex: 1, minWidth: 0 }}
            defaultValue={p.parent}
            onChange={ideology}
          >
            {options(p.parents)}
          </select>
          <select
            title={t('sim.auto.16')}
            style={{ flex: 1, minWidth: 0 }}
            defaultValue={p.ideology}
            disabled={!p.subs.length}
            onChange={ideology}
          >
            <option value={p.parent}>{t('sim.auto.17')}</option>
            {options(p.subs)}
          </select>
        </div>
      </Field>
      <Field title={label('status')}>
        <select
          data-party-status=""
          defaultValue={p.status}
          onChange={(e) => p.statusChange(e.target.value)}
        >
          {[
            ['active', 'sim.fraud.34'],
            ['banned', 'sim.vote.32'],
            ['dissolved', 'sim.export.3'],
          ].map(([id, key]) => (
            <option key={id} value={id}>
              {t(key)}
            </option>
          ))}
        </select>
      </Field>
      <Field title={t('sim.fraud.36')}>
        <input
          type={p.custom ? 'text' : 'date'}
          data-hemi-date=""
          defaultValue={p.founded}
          placeholder="YYYY-MM-DD"
          title={t('sim.fraud.35')}
          ref={commit<HTMLInputElement>((el) => update('founded', el.value))}
        />
      </Field>
      {p.chambers.length > 1 && (
        <Field title={label('chambers')} top>
          <div className="pf-checks">
            {p.all && (
              <label>
                <input
                  type="checkbox"
                  id={'partyChamberAll_' + p.index}
                  defaultChecked={p.chambers.every((c) => c.active)}
                  onChange={(e) => p.all?.(e.target.checked)}
                />{' '}
                {t('sim.contentVote.21')}
              </label>
            )}
            {p.chambers.map((c) => (
              <label key={c.key}>
                <input
                  type="checkbox"
                  defaultChecked={c.active}
                  onChange={(e) => p.participate(c.key, e.target.checked)}
                />{' '}
                {c.name}
              </label>
            ))}
          </div>
        </Field>
      )}
      <Field title={t('sim.fraud.37')}>
        <div className="system-radio-group">
          {[
            ['leader', t('sim.fraud.38')],
            ['logo', t('sim.fraud.39')],
            ['none', label('hide')],
          ].map(([k, v]) => (
            <button
              type="button"
              key={k}
              className={'system-radio-btn' + (p.mode === k ? ' active' : '')}
              onClick={() => p.photo(k)}
            >
              {v}
            </button>
          ))}
        </div>
      </Field>
      <Field title={label('desc')} top>
        <textarea
          placeholder={t('sim.fraud.40')}
          defaultValue={p.description}
          ref={commit<HTMLTextAreaElement>((el) =>
            update('description', el.value),
          )}
        />
      </Field>
      <div className="pf-acts">
        <button type="button" className="pf-btn" onClick={p.duplicate}>
          {label('dup')}
        </button>
        <button type="button" className="pf-btn danger" onClick={p.remove}>
          {label('del')}
        </button>
      </div>
    </>
  )
}

type Member = {
  node: HTMLElement
  t: T
  district?: { key: string; name: string; toggle: () => void }
  seat?: number
  name: string
  photo?: string
  vacant: boolean
  color: string
  parties: Option[]
  party: Id
  factions: Option[]
  faction?: Id
  change: (field: string, value: string | null) => void
  independent?: {
    parent: Id
    ideology: Id
    parents: Option[]
    subs: Option[]
    status: string
    coalitions: Option[]
    coalition: string
    join: (value: string) => void
    choose: (id: number | null) => void
  }
  transfer?: (party: string) => void
  upload: (input: HTMLInputElement) => void
  remove: () => void
  leader?: () => void
  cabinet: () => ReactNode
}
const select: CSSProperties = {
  width: '100%',
  background: '#000',
  border: '1px solid #333',
  fontFamily: 'inherit',
  fontSize: '0.85rem',
  padding: 4,
}
const button: CSSProperties = {
  background: 'transparent',
  border: '1px solid #333',
  color: '#777',
  fontFamily: 'inherit',
  fontSize: '0.75rem',
  padding: '2px 8px',
  cursor: 'pointer',
  textAlign: 'left',
}
function IndependentFields({
  info,
  disabled,
  t,
  status,
}: {
  info: NonNullable<Member['independent']>
  disabled: boolean
  t: T
  status: (v: string) => void
}) {
  const style = { ...select, color: '#aaa', flex: 1, minWidth: 0 }
  const choose = (e: React.ChangeEvent<HTMLSelectElement>) =>
    info.choose(e.target.value ? Number(e.target.value) : null)
  return (
    <>
      <div className="ideo-pair" style={{ display: 'flex', gap: 5 }}>
        <select
          disabled={disabled}
          title={t('sim.main.26')}
          style={style}
          defaultValue={info.parent}
          onChange={choose}
        >
          <option value="">{t('sim.auto.15')}</option>
          {options(info.parents)}
        </select>
        <select
          disabled={disabled || !info.subs.length}
          title={t('sim.auto.16')}
          style={style}
          defaultValue={info.ideology}
          onChange={choose}
        >
          <option value={info.parent}>{t('sim.auto.17')}</option>
          {options(info.subs)}
        </select>
      </div>
      <select
        disabled={disabled}
        defaultValue={info.status}
        onChange={(e) => status(e.target.value)}
        style={{ ...select, color: '#aaa' }}
      >
        <option value="active">{t('sim.fraud.34')}</option>
        <option value="banned">{t('sim.vote.32')}</option>
      </select>
      {info.coalitions.length ? (
        <select
          disabled={disabled}
          defaultValue={info.coalition}
          onChange={(e) => info.join(e.target.value)}
          style={{ ...select, color: 'var(--tno-gold)' }}
        >
          <option value="">{t('sim.indep.5')}</option>
          {options(info.coalitions)}
        </select>
      ) : (
        <div style={{ color: '#666', fontSize: '0.78rem' }}>
          {t('sim.indep.4')}
        </div>
      )}
    </>
  )
}
// An appointment can move a post between members. Refresh only visible
// cabinet pickers without rebuilding cards or losing an unrelated text edit.
const useCabinetRevision = create<number>(() => 0)
export function refreshMemberCabinets() {
  useCabinetRevision.setState((n) => n + 1)
}
function MemberCabinet({ render }: { render: Member['cabinet'] }) {
  const revision = useCabinetRevision()
  return (
    <div key={revision} style={{ display: 'contents' }}>
      {render()}
    </div>
  )
}

function MemberBody(m: Member) {
  const { district: d, vacant: v, t } = m
  return (
    <>
      <div
        className="leader-photo-box dyn-photo"
        data-ratio="0.8"
        style={{ width: 52, height: 65, flexShrink: 0, opacity: v ? 0.5 : 1 }}
      >
        {m.photo ? (
          <img src={m.photo} alt="" />
        ) : (
          <div className="photo-ph">👤</div>
        )}
        <input
          type="file"
          accept="image/*"
          disabled={v}
          onChange={(e) => m.upload(e.currentTarget)}
        />
      </div>
      <div
        className="dyn-ref"
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          gap: 6,
          minWidth: 0,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span
            style={{ color: '#555', fontSize: '0.75rem', flexShrink: 0 }}
            title={t(m.independent ? 'sim.indep.7' : 'sim.member.6')}
          >
            #{m.seat ?? '—'}
          </span>
          <span
            style={{
              width: 9,
              height: 9,
              background: m.color,
              borderRadius: '50%',
              flexShrink: 0,
            }}
          />
          {d ? (
            <span
              title={d.key}
              style={{
                color: '#ccc',
                fontSize: '0.9rem',
                flex: 1,
                minWidth: 0,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {d.name}
            </span>
          ) : (
            <span style={{ color: '#888', fontSize: '0.8rem' }}>
              {t('sim.contentElecGeneral.5')}
            </span>
          )}
          {m.independent?.status === 'banned' && (
            <span className="party-status-badge status-banned">
              {t('sim.vote.32')}
            </span>
          )}
          {v && (
            <span style={{ color: '#cc3333', fontSize: '0.75rem' }}>
              {t('sim.member.5')}
            </span>
          )}
        </div>
        <input
          type="text"
          defaultValue={m.name}
          placeholder={t('sim.indep.8')}
          disabled={v}
          style={{
            ...select,
            boxSizing: 'border-box',
            borderColor: '#2a2a2a',
            color: '#e0e0e0',
            fontSize: '0.9rem',
            padding: '5px 8px',
          }}
          ref={commit<HTMLInputElement>((el) => m.change('name', el.value))}
        />
        {m.independent ? (
          <IndependentFields
            info={m.independent}
            disabled={v}
            t={t}
            status={(value) => m.change('status', value)}
          />
        ) : (
          <>
            {' '}
            <select
              disabled={v}
              defaultValue={m.party}
              onChange={(e) => m.transfer?.(e.target.value)}
              style={{ ...select, color: 'var(--tno-gold)' }}
            >
              {options(m.parties)}
            </select>
            {m.factions.length > 0 && (
              <select
                disabled={v}
                defaultValue={m.faction || ''}
                onChange={(e) => m.change('factionId', e.target.value || null)}
                style={{ ...select, color: '#aaa' }}
              >
                <option value="">{t('sim.member.7')}</option>
                {options(m.factions)}
              </select>
            )}
          </>
        )}
        {!v && m.photo && (
          <button style={button} onClick={m.remove}>
            {t('sim.contentPresident.6')}
          </button>
        )}
        {!v && m.leader && (
          <button
            style={{ ...button, borderColor: '#443300', color: '#c9a227' }}
            onClick={m.leader}
          >
            {t('sim.indep.9')}
          </button>
        )}
        <MemberCabinet render={m.cabinet} />
        {d && (
          <button
            style={{
              ...button,
              textAlign: 'center',
              borderColor: v ? '#00cc66' : '#663333',
              color: v ? '#00cc66' : '#cc6666',
              fontSize: '0.8rem',
              padding: 5,
            }}
            onClick={d.toggle}
          >
            {t(v ? 'sim.member.3' : 'sim.member.4')}
          </button>
        )}
      </div>
    </>
  )
}
// Each page shares a root. Existing independent cards keep their own drag handlers.
export function memberPage(cards: Member[]) {
  return mount(
    document.createElement('div'),
    cards.map((m, i) => createPortal(<MemberBody {...m} />, m.node, String(i))),
  )
}

type PartyChamber = {
  key: string
  name: string
  availability: string
  seats: number
  maximum: number
  support: number
  disabled: boolean
  supportDisabled: boolean
}

export function PartySeats(props: {
  seatsLabel: string
  supportLabel: string
  rows: PartyChamber[]
  setSeats: (key: string, value: string) => void
  setSupport: (key: string, value: number) => void
}) {
  return (
    <div className="pf-table">
      <span />
      <span>{props.seatsLabel}</span>
      <span>{props.supportLabel}</span>
      {props.rows.map((row) => [
        <span key={row.key + '-name'} className="pf-label">
          {row.name}
          <small>{row.availability}</small>
        </span>,
        <input
          key={row.key + '-seats'}
          data-party-field="seats"
          type="number"
          min={0}
          max={row.maximum}
          defaultValue={row.seats}
          aria-label={row.name + ' ' + props.seatsLabel}
          disabled={row.disabled}
          ref={commit<HTMLInputElement>((el) =>
            props.setSeats(row.key, el.value),
          )}
        />,
        <input
          key={row.key + '-support'}
          data-party-field="support"
          type="number"
          min={0}
          max={100}
          step={0.1}
          defaultValue={row.support}
          aria-label={row.name + ' ' + props.supportLabel}
          disabled={row.supportDisabled}
          ref={commit<HTMLInputElement>((el) =>
            props.setSupport(row.key, parseFloat(el.value) || 0),
          )}
        />,
      ])}
    </div>
  )
}

export function PartyCoalition(props: {
  label: string
  openLabel: string
  value: string
  options: Option[]
  disabled: boolean
  change: (value: string) => void
  open: () => void
}) {
  return (
    <>
      <select
        data-party-coalition=""
        aria-label={props.label}
        disabled={props.disabled}
        defaultValue={props.value}
        ref={commit<HTMLSelectElement>((el) => props.change(el.value))}
      >
        {props.options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.name}
          </option>
        ))}
      </select>
      <div className="pf-acts">
        <button type="button" className="pf-btn" onClick={props.open}>
          {props.openLabel}
        </button>
      </div>
    </>
  )
}

type ScriptPages = {
  label: string
  searchLabel: string
  noResults: string
  /** 제목과 ID. 찾기는 둘 다 본다 */
  items: { name: string; id: string }[]
  start: number
  size: number
  /** index가 든 쪽을 연다. found면 그 항목으로 간다 */
  choose: (index: number, found?: boolean) => void
}
export const scriptPages = panel(
  ({
    label,
    searchLabel,
    noResults,
    items,
    start,
    size,
    choose,
  }: ScriptPages) => {
    const [query, setQuery] = useState('')
    const q = query.trim().toLowerCase()
    const found = q
      ? items
          .map((item, index) => ({ ...item, index }))
          .filter((i) => `${i.name} ${i.id}`.toLowerCase().includes(q))
      : []
    return (
      <>
        <div className="scn-row">
          <button
            type="button"
            className="scn-btn"
            disabled={!start}
            onClick={() => choose(start - size)}
          >
            ‹
          </button>
          <select
            className="scn-in"
            aria-label={label}
            value={start}
            onChange={(e) => choose(Number(e.currentTarget.value))}
          >
            {Array.from(
              { length: Math.ceil(items.length / size) },
              (_, i) => i * size,
            ).map((n) => (
              <option key={n} value={n}>
                {n + 1}–{Math.min(n + size, items.length)} / {items.length} ·{' '}
                {items[n].name}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="scn-btn"
            disabled={start + size >= items.length}
            onClick={() => choose(start + size)}
          >
            ›
          </button>
          <input
            type="search"
            className="scn-in"
            data-script-search=""
            value={query}
            placeholder={searchLabel}
            aria-label={searchLabel}
            onChange={(e) => setQuery(e.currentTarget.value)}
          />
        </div>
        {q && (
          <div className="scn-row" data-script-found="">
            {found.slice(0, 12).map((i) => (
              <button
                key={i.index}
                type="button"
                className="scn-btn"
                onClick={() => {
                  setQuery('')
                  choose(i.index, true)
                }}
              >
                {i.name}
              </button>
            ))}
            {!found.length && <span className="scn-dim">{noResults}</span>}
          </div>
        )}
      </>
    )
  },
)

type StudioBar = {
  t: (key: string) => string
  title: string
  status: string
  undo: boolean
  redo: boolean
  pending: boolean
  mode: string
  move: (direction: 'undo' | 'redo') => void
  validate: () => void
  discard: () => void
  setMode: (value: string) => void
}
export const studioBar = panel(
  ({
    t,
    title,
    status,
    undo,
    redo,
    pending,
    mode,
    move,
    validate,
    discard,
    setMode,
  }: StudioBar) => (
    <>
      <div>
        <span className="cpe-eyebrow">AUTHORING WORKSPACE</span>
        <b>{title || t('maker.campaignEditor.95')}</b>
      </div>
      <span className="scn-grow" />
      <span id="cpSaveStatus" role="status">
        {status}
      </span>
      <button
        data-ic=""
        type="button"
        className="scn-btn"
        data-history="undo"
        disabled={!undo}
        title={t('sim.worldMap.14')}
        onClick={() => move('undo')}
      >
        ↶
      </button>
      <button
        data-ic=""
        type="button"
        className="scn-btn"
        data-history="redo"
        disabled={!redo}
        title={t('sim.worldMap.15')}
        onClick={() => move('redo')}
      >
        ↷
      </button>
      <button
        type="button"
        className="scn-btn"
        id="cpValidate"
        onClick={validate}
      >
        {t('maker.campaignEditor.96')}
      </button>
      <div className="scn-seg cpe-mode" title={t('maker.campaignEditor.10')}>
        {['form', 'json'].map((value) => (
          <button
            key={value}
            type="button"
            data-mode={value}
            className={value === mode ? 'on' : ''}
            onClick={() => setMode(value)}
          >
            {t(
              value === 'form'
                ? 'maker.campaignEditor.11'
                : 'maker.campaignEditor.12',
            )}
          </button>
        ))}
      </div>
      <button
        type="button"
        className="scn-btn"
        id="cpDiscardDraft"
        hidden={!pending}
        onClick={discard}
      >
        {t('maker.campaignEditor.97')}
      </button>
    </>
  ),
)
type StudioTabs = {
  tabs: [string, string][]
  current: string
  counts: Record<string, number>
  choose: (key: string) => void
}
export const studioTabs = panel(
  ({ tabs, current, counts, choose }: StudioTabs) => (
    <>
      {tabs.map(([key, label]) => (
        <button
          key={key}
          type="button"
          className={'cpe-tab ' + (current === key ? 'on' : '')}
          data-tab={key}
          onClick={() => choose(key)}
        >
          {label}
          {counts[key] !== undefined && (
            <>
              {' '}
              <span className="scn-n">{counts[key]}</span>
            </>
          )}
        </button>
      ))}
    </>
  ),
)
