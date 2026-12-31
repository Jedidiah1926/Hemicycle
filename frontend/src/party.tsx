import {
  commit,
  mount,
  Field,
  PartyBase,
  PartySeats,
  PartyCoalition,
  type Base,
  type Option,
} from './editors'
import { Fragment, type ReactNode, useRef } from 'react'

type Upload = (el: HTMLInputElement) => void
type Person = {
  label: string
  name: string
  photo?: string
  placeholder: string
  change: (name: string) => void
  upload: Upload
  remove: () => void
  seat?: { id: string; pick: string; paste: (value: string) => void }
}
type Logo = {
  color: string
  photo?: string
  bg?: string
  upload: Upload
  remove: () => void
  set: (mode: string) => void
}
type Translate = (key: string, args?: Record<string, string>) => string
function Leader({ person: p, t }: { person: Person; t: Translate }) {
  const ref = useRef<HTMLSelectElement>(null)
  return (
    <>
      <div className="pf-sub">{p.label}</div>
      <div className="pf-person dyn-row">
        <div
          className="leader-photo-box dyn-photo"
          title={t('sim.contentPresident.1')}
        >
          {p.photo ? (
            <img src={p.photo} alt={p.label} />
          ) : (
            <div className="photo-ph">👤</div>
          )}
          <input
            type="file"
            accept="image/*"
            aria-label={p.label}
            onChange={(e) => p.upload(e.currentTarget)}
          />
        </div>
        <div className="pf-person-body dyn-ref">
          <input
            type="text"
            data-party-field={
              p.seat?.id.startsWith('leaderSeat')
                ? 'leaderName'
                : p.seat
                  ? 'floorName'
                  : 'factionLeader'
            }
            defaultValue={p.name}
            aria-label={p.label}
            placeholder={p.placeholder}
            ref={commit<HTMLInputElement>((el) => p.change(el.value))}
          />
          {p.seat && (
            <div className="pf-pair">
              <select
                id={p.seat.id}
                data-seat-pick={p.seat.pick}
                ref={ref}
                aria-label={t('sim.party.38')}
              >
                <option value="">{t('sim.party.38')}</option>
              </select>
              <button
                type="button"
                className="pf-btn"
                onClick={() => p.seat?.paste(ref.current?.value || '')}
              >
                {t('sim.leader.3')}
              </button>
            </div>
          )}
          {p.photo && (
            <button type="button" className="pf-btn" onClick={p.remove}>
              {t('sim.contentPresident.6')}
            </button>
          )}
        </div>
      </div>
    </>
  )
}
function LogoEditor({
  logo: l,
  t,
  faction = false,
}: {
  logo: Logo
  t: Translate
  faction?: boolean
}) {
  const mode = l.bg === 'white' || l.bg === 'none' ? l.bg : 'party'
  const title = t(faction ? 'sim.party.31' : 'sim.party.32')
  return (
    <div className="pf-person">
      <div className="leader-photo-box pf-logo" title={title}>
        {l.photo ? (
          <img
            src={l.photo}
            alt={t('sim.contentParty.3')}
            style={{
              objectFit: 'contain',
              background:
                mode === 'white'
                  ? '#fefefe'
                  : mode === 'none'
                    ? 'transparent'
                    : l.color,
              padding: 4,
              boxSizing: 'border-box',
            }}
          />
        ) : (
          <div className="pf-logo-ph" style={{ color: l.color }}>
            ⚑
          </div>
        )}
        <input
          type="file"
          data-party-field={faction ? 'factionLogo' : 'logo'}
          accept="image/*"
          aria-label={title}
          onChange={(e) => l.upload(e.currentTarget)}
        />
      </div>
      <div className="pf-person-body">
        {l.photo ? (
          <>
            <div
              className="system-radio-group logo-bg-toggle"
              title={t('sim.party.26')}
            >
              {['party', 'white', 'none'].map((k, i) => (
                <button
                  type="button"
                  key={k}
                  className={'system-radio-btn' + (mode === k ? ' active' : '')}
                  onClick={() => l.set(k)}
                >
                  {t('sim.party.' + (28 + i))}
                </button>
              ))}
            </div>
            <button type="button" className="pf-btn" onClick={l.remove}>
              {t('sim.contentAssembly.7')}
            </button>
          </>
        ) : (
          <span className="pf-dim">{t('sim.party.33')}</span>
        )}
      </div>
    </div>
  )
}
type People = { t: Translate; leaders: Person[]; hint: string; logo: Logo }
function PeopleEditor({ model: m, view }: { model: People; view?: string }) {
  return (
    <>
      {view !== 'logo' && (
        <>
          {m.leaders.map((p) => (
            <Leader key={p.seat?.id} person={p} t={m.t} />
          ))}
          <div className="pf-dim">{m.hint}</div>
        </>
      )}
      {view !== 'leader' && (
        <>
          <div className="pf-sub">{m.t('sim.contentParty.3')}</div>
          <LogoEditor logo={m.logo} t={m.t} />
        </>
      )}
    </>
  )
}

type Faction = {
  id: string
  name: string
  abbr: string
  color: string
  shared: boolean
  open: boolean
  parent: number
  ideology: number
  subs: Option[]
  leader: Person
  logo: Logo
  seats: number[]
  home: string[]
  update: (key: string, value: string | number | boolean) => void
  pick: Upload
  hex: Upload
  seat: (key: string, value: number) => void
  district: (id: string, value: boolean) => void
  duplicate: () => void
  split: () => void
  remove: () => void
}
type Factions = {
  t: Translate
  label: Translate
  id: string
  listId: string
  disabled: boolean
  parents: Option[]
  rows: Faction[]
  districts: { id: string; name: string }[]
  chambers: { key: string; name: string; ok: boolean; summary: string }[]
  modes: {
    key: string
    active: boolean
    index: number
    change: (active: boolean) => void
  }[]
  add: () => void
}
function FactionBody({
  m,
  f,
  card,
}: {
  m: Factions
  f: Faction
  card: boolean
}) {
  const { label, t } = m
  const select = commit<HTMLSelectElement>((el) =>
    f.update('ideologyId', Number(el.value)),
  )
  return (
    <div className="pf-fac-body">
      <Field title={label('name')}>
        <input
          type="text"
          defaultValue={f.name}
          placeholder={t('sim.faction.10')}
          ref={commit<HTMLInputElement>((el) => f.update('name', el.value))}
        />
      </Field>
      <Field title={label('abbr')}>
        <input
          type="text"
          defaultValue={f.abbr}
          title={t('sim.faction.8')}
          ref={commit<HTMLInputElement>((el) =>
            f.update('abbr', el.value.trim()),
          )}
        />
        {!f.shared && (
          <div className="color-input-group">
            <input
              type="text"
              className="hex-input"
              aria-label={t('common.a11y.colorCode', { name: f.name })}
              defaultValue={f.color}
              ref={commit<HTMLInputElement>(f.hex)}
            />
            <input
              type="color"
              aria-label={t('common.a11y.color', { name: f.name })}
              defaultValue={f.color}
              onInput={(e) => f.pick(e.currentTarget)}
            />
          </div>
        )}
      </Field>
      <Field title="">
        <label className="pf-check">
          <input
            type="checkbox"
            defaultChecked={f.shared}
            onChange={(e) => f.update('usePartyColor', e.target.checked)}
          />{' '}
          {t('sim.faction.11')}
        </label>
      </Field>
      <Field title={label('ideology')}>
        <div className="ideo-pair" style={{ display: 'flex', gap: 5 }}>
          {[
            m.parents,
            [{ id: f.parent, name: t('sim.auto.17') }, ...f.subs],
          ].map((options, i) => (
            <select
              key={i}
              style={{ flex: 1, minWidth: 0 }}
              title={t(i ? 'sim.auto.16' : 'sim.main.26')}
              disabled={!!i && !f.subs.length}
              defaultValue={i ? f.ideology : f.parent}
              ref={select}
            >
              {options.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          ))}
        </div>
      </Field>
      {m.chambers.map((ch, i) => (
        <Field
          key={ch.key}
          title={m.chambers.length > 1 ? ch.name : label('seats')}
        >
          <input
            type="number"
            min={0}
            defaultValue={f.seats[i]}
            disabled={m.disabled}
            aria-label={ch.name + ' ' + label('seats')}
            ref={commit<HTMLInputElement>((el) =>
              f.seat(ch.key, parseInt(el.value) || 0),
            )}
          />
        </Field>
      ))}
      {m.districts.length > 0 && (
        <details className="faction-home">
          <summary>
            {t('sim.faction.4')}{' '}
            {m.districts
              .filter((d) => f.home.includes(d.id))
              .map((d) => d.name)
              .join(', ') || t('sim.faction.5')}
          </summary>
          <div
            style={{
              maxHeight: 140,
              overflow: 'auto',
              display: 'flex',
              flexWrap: 'wrap',
              gap: 8,
            }}
          >
            {m.districts.map((d) => (
              <label key={d.id}>
                <input
                  type="checkbox"
                  defaultChecked={f.home.includes(d.id)}
                  onChange={(e) => f.district(d.id, e.target.checked)}
                />
                {d.name}
              </label>
            ))}
          </div>
        </details>
      )}
      {!card && (
        <>
          <Leader person={f.leader} t={t} />
          <div className="pf-sub">{t('sim.contentParty.3')}</div>
          <LogoEditor logo={f.logo} t={t} faction />
        </>
      )}
      <div className="pf-acts">
        <button type="button" className="pf-btn" onClick={f.duplicate}>
          {t('sim.faction.9')}
        </button>
        <button type="button" className="pf-btn" onClick={f.split}>
          {t('sim.faction.12')}
        </button>
        <button type="button" className="pf-btn danger" onClick={f.remove}>
          {label('facDel')}
        </button>
      </div>
    </div>
  )
}
function FactionList({ m, card = false }: { m: Factions; card?: boolean }) {
  const text = (n: number) => m.t('sim.faction.' + n)
  return (
    <>
      {m.rows.length > 0 &&
        m.modes.map((v) => (
          <Field title={text(v.index)} key={v.key} top>
            <div className={v.key}>
              <div className="system-radio-group">
                {[true, false].map((on, i) => (
                  <button
                    type="button"
                    key={i}
                    className={
                      'system-radio-btn' + (v.active === on ? ' active' : '')
                    }
                    onClick={() => v.change(on)}
                  >
                    {text(v.index + 1 + i)}
                  </button>
                ))}
              </div>
              <div className="pf-dim">{text(v.index + (v.active ? 3 : 4))}</div>
            </div>
          </Field>
        ))}
      <div id={m.listId} className="pf-facs">
        {m.rows.map((f) => (
          <div
            key={f.id}
            className={
              'pf-fac drag-card-faction ' +
              (card ? 'faction-card open' : f.open ? 'open' : '')
            }
          >
            <div className="pf-fac-head">
              <span
                className="drag-handle faction-drag-handle"
                title={m.t('sim.party.1')}
              >
                ⋮⋮
              </span>
              {card ? (
                <span>{f.name}</span>
              ) : (
                <button
                  type="button"
                  data-pf-faction={f.id}
                  aria-expanded={f.open}
                >
                  <i className="pf-dot" style={{ background: f.color }} />
                  <span className="pf-name">{f.name}</span>
                  {m.chambers.map((ch, i) => (
                    <span key={ch.key} className="pf-num" title={ch.name}>
                      {f.seats[i]}
                    </span>
                  ))}
                  <Chevron />
                </button>
              )}
            </div>
            {(card || f.open) && <FactionBody m={m} f={f} card={card} />}
          </div>
        ))}
      </div>
      {m.rows.length > 0 &&
        m.chambers.map((ch) => (
          <div key={ch.key} className="pf-sum">
            {m.chambers.length > 1 && <span>{ch.name}</span>}
            <span
              data-faction-sum=""
              data-party-id={m.id}
              data-seat-key={ch.key}
              style={{ color: ch.ok ? '#00cc66' : '#cc3333' }}
            >
              {ch.summary}
            </span>
          </div>
        ))}
      <div className="pf-acts">
        <button
          type="button"
          data-add-faction=""
          className="pf-btn"
          onClick={m.add}
        >
          {text(14)}
        </button>
      </div>
    </>
  )
}

type Card = {
  id: string
  base: Base
  factions: Factions
  people?: People
  collapsed: boolean
  ruling: boolean
  toggle: () => void
}
type Cards = {
  view: string
  active: Card[]
  gone: Card[]
  group: string
  expanded: boolean
  toggle: () => void
  sort: () => void
  manual: boolean
  t: Translate
}
export function partyCards(host: HTMLElement, m: Cards) {
  const info = m.view === 'info'
  const card = (c: Card) => {
    const b = c.base,
      gone = b.status === 'dissolved'
    return (
      <div
        key={c.id}
        className={
          'card-item ' +
          (info ? (gone ? 'party-dissolved' : 'drag-card-party') : '') +
          (c.ruling ? ' is-ruling' : '')
        }
        data-party-card={c.id}
        style={{ borderLeftColor: b.color }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {info && !gone && (
            <span className="drag-handle" title={m.t('sim.party.1')}>
              ⋮⋮
            </span>
          )}
          {info ? (
            <button
              type="button"
              className="pf-btn"
              data-party-toggle=""
              aria-expanded={!c.collapsed}
              onClick={c.toggle}
            >
              {c.collapsed ? '▶' : '▼'}{' '}
              <span className={gone ? 'party-dissolved-name' : ''}>
                {b.name}
              </span>
            </button>
          ) : (
            <strong>{b.name}</strong>
          )}
          {info && c.collapsed && (
            <select
              data-party-status=""
              aria-label={b.label('status')}
              defaultValue={b.status}
              onChange={(e) => b.statusChange(e.target.value)}
            >
              {['active', 'banned', 'dissolved'].map((k, i) => (
                <option key={k} value={k}>
                  {m.t(['sim.fraud.34', 'sim.vote.32', 'sim.export.3'][i])}
                </option>
              ))}
            </select>
          )}
        </div>
        {info ? (
          <div id={'partyBody_' + c.id} className="pf-sec-body">
            {!c.collapsed && <PartyBase {...b} />}
            {!c.collapsed && <FactionList m={c.factions} card />}
          </div>
        ) : (
          c.people && (
            <div className="pf-sec-body">
              <PeopleEditor model={c.people} view={m.view} />
              {c.factions.rows.map((f) => (
                <div
                  key={f.id}
                  style={{ borderLeft: '3px solid ' + f.color, paddingLeft: 8 }}
                >
                  <strong>{f.name}</strong>
                  {m.view === 'leader' ? (
                    <Leader person={f.leader} t={m.t} />
                  ) : (
                    <LogoEditor logo={f.logo} t={m.t} faction />
                  )}
                </div>
              ))}
            </div>
          )
        )}
      </div>
    )
  }
  return mount(
    host,
    <>
      {info && (
        <div className="pf-acts">
          <span>{m.t(m.manual ? 'sim.fraud.28' : 'sim.fraud.29')}</span>
          <button
            className="pf-btn"
            type="button"
            data-sort-parties=""
            onClick={m.sort}
          >
            {m.t('sim.fraud.30')}
          </button>
        </div>
      )}
      {m.active.map(card)}
      {info && m.group && (
        <>
          <button
            type="button"
            className="pf-btn"
            id="dissolvedPartyToggle"
            aria-expanded={m.expanded}
            onClick={m.toggle}
          >
            {m.expanded ? '▼' : '▶'} {m.group}
          </button>
          <div id="dissolvedPartyList">{m.gone.map(card)}</div>
        </>
      )}
    </>,
  )
}

type PartyIdentity = {
  id: string
  name: string
  color: string
  government: boolean
  badge: string
  tooltip?: string
  status: string
  statusLabel: string
}
function Badges({ p }: { p: PartyIdentity }) {
  return (
    <>
      {p.badge && (
        <span
          className={'pf-badge' + (p.government ? ' gov' : '')}
          title={p.tooltip}
        >
          {p.badge}
        </span>
      )}
      {p.statusLabel && (
        <span className={'party-status-badge status-' + p.status}>
          {p.statusLabel}
        </span>
      )}
    </>
  )
}
function Chevron() {
  return (
    <svg
      data-px="chevron-up"
      className="pf-chev"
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
type Row = PartyIdentity & { share: number; values: (string | number)[] }
type ListModel = {
  t: Translate
  label: Translate
  drag: boolean
  manual: boolean
  ordered: boolean
  sort: () => void
  header: string[]
  empty: string
  rows: Row[]
  groups: {
    key: string
    title: string
    hint?: string
    open: boolean
    rows: Row[]
  }[]
}
export function partyList(host: HTMLElement, m: ListModel) {
  const row = (p: Row) => (
    <div
      key={p.id}
      className={
        'pf-row ' + (p.status === 'dissolved' ? 'pf-gone' : 'drag-card-party')
      }
      style={{ borderInlineStart: '4px solid ' + p.color }}
      data-pf-open={p.id}
      role="button"
      tabIndex={0}
    >
      {m.drag && p.status !== 'dissolved' && (
        <span className="drag-handle" title={m.t('sim.party.1')}>
          ⋮⋮
        </span>
      )}

      <span className="pf-name" title={p.name}>
        {p.name}
      </span>
      <Badges p={p} />
      {p.values.map((n, i) => (
        <span key={i} className="pf-num">
          {n}
          {i === p.values.length - 1 && (
            <Meter share={p.share} color={p.color} />
          )}
        </span>
      ))}
      <span className="pf-go" aria-hidden="true">
        ›
      </span>
    </div>
  )
  return mount(
    host,
    <>
      {m.ordered && (
        <div className="pf-order">
          <span>{m.t(m.manual ? 'sim.fraud.28' : 'sim.fraud.29')}</span>
          <button type="button" className="pf-btn" onClick={m.sort}>
            {m.t('sim.fraud.30')}
          </button>
          <small>{m.label('orderHint')}</small>
        </div>
      )}
      {m.empty && <div className="pf-empty">{m.empty}</div>}
      {m.rows.length > 0 && (
        <div className="pf-row pf-head" aria-hidden="true">
          <span className="pf-name">{m.label('party')}</span>
          {m.header.map((n, i) => (
            <span key={i} className="pf-num" title={n}>
              {n}
            </span>
          ))}
          <span className="pf-go" />
        </div>
      )}
      {m.rows.map(row)}
      {m.groups.map((g) => (
        <Fragment key={g.key}>
          <button
            type="button"
            className={'pf-group' + (g.open ? ' open' : '')}
            data-pf-group={g.key}
            aria-expanded={g.open}
            title={g.hint}
          >
            <Chevron />
            <span>{g.title}</span>
          </button>
          {g.open && g.rows.map(row)}
        </Fragment>
      ))}
    </>,
  )
}
function Meter({ share, color }: { share: number; color: string }) {
  return (
    <span className="pf-meter" aria-hidden="true">
      <i
        style={{
          width: Math.max(0, Math.min(100, share)) + '%',
          backgroundColor: color,
        }}
      />
    </span>
  )
}
type FileModel = {
  logo?: string
  background?: string
  ideology: string
  leader: string
  leaderLabel: string
  metrics: { label: string; value: string; share: number }[]
  p: PartyIdentity
  label: Translate
  at: number
  count: number
  sections: { key: string; title: string; summary: string; open: boolean }[]
  base?: Base
  people?: People
  factions?: Factions
  seats?: Parameters<typeof PartySeats>[0]
  coal?: Parameters<typeof PartyCoalition>[0]
  politics: () => void
}
export function partyFile(host: HTMLElement, m: FileModel) {
  const { p, label } = m
  const content: Record<string, ReactNode> = {
    base: m.base && <PartyBase {...m.base} />,
    people: m.people && <PeopleEditor model={m.people} />,
    seats: m.seats && <PartySeats {...m.seats} />,
    coal: m.coal && <PartyCoalition {...m.coal} />,
    factions: m.factions && <FactionList m={m.factions} />,
    politics: (
      <>
        <div className="pf-dim">{label('polHint')}</div>
        <div className="pf-acts">
          <button type="button" className="pf-btn" onClick={m.politics}>
            {label('polOpen')}
          </button>
        </div>
      </>
    ),
  }
  return mount(
    host,
    <>
      <div className="pf-file-head">
        <button type="button" className="pf-back" data-pf-home="">
          ‹ {label('back')}
        </button>
        <span className="pf-nav">
          <button
            type="button"
            data-pf-step="-1"
            aria-label={label('prev')}
            title={label('prev')}
            disabled={m.at <= 0}
          >
            ‹
          </button>
          <span>
            {m.at + 1} / {m.count}
          </span>
          <button
            type="button"
            data-pf-step="1"
            aria-label={label('next')}
            title={label('next')}
            disabled={m.at >= m.count - 1}
          >
            ›
          </button>
        </span>
      </div>
      <div className="pf-profile" style={{ borderInlineStartColor: p.color }}>
        <div className="pf-profile-line">
          {m.logo && (
            <button
              type="button"
              data-pf-jump="people"
              className="pf-emblem"
              aria-label={label('people')}
              style={{
                backgroundColor:
                  m.background === 'white'
                    ? '#fefefe'
                    : m.background === 'none'
                      ? 'transparent'
                      : p.color,
              }}
            >
              <img src={m.logo} alt="" />
            </button>
          )}
          <button
            type="button"
            className="pf-identity"
            data-pf-jump="base"
            title={label('base')}
          >
            <b className="pf-title" title={p.name}>
              {p.name}
            </b>
            {m.ideology && <small>{m.ideology}</small>}
          </button>
          <Badges p={p} />
        </div>
        <button type="button" className="pf-chief" data-pf-jump="people">
          <small>{m.leaderLabel}</small>
          <span>{m.leader}</span>
          <span aria-hidden="true">›</span>
        </button>
        {m.metrics.length > 0 && (
          <div className="pf-metrics">
            {m.metrics.map((metric, i) => (
              <button
                key={i}
                type="button"
                data-pf-jump="seats"
                title={metric.label}
              >
                <small>{metric.label}</small>
                <strong>{metric.value}</strong>
                <Meter share={metric.share} color={p.color} />
              </button>
            ))}
          </div>
        )}
      </div>
      {m.sections.map((s) => (
        <section
          key={s.key}
          className={'pf-sec' + (s.open ? ' open' : '')}
          data-pf-sec={s.key}
        >
          <button type="button" className="pf-sec-head" aria-expanded={s.open}>
            <Chevron />
            <span>{s.title}</span>
            <em>{s.summary}</em>
          </button>
          {s.open && <div className="pf-sec-body">{content[s.key]}</div>}
        </section>
      ))}
    </>,
  )
}
