import { commit } from './editors'
import { panel } from './panel'

type T = (key: string, args?: Record<string, number | string>) => string
type Group = { id: number; name: string }
type Ideology = Group & { subs?: Group[]; disabled?: boolean }
const line = { display: 'flex', gap: 5, alignItems: 'center' }
const fill = { flex: 1, minWidth: 0 }
type IdeologyProps = {
  t: T
  items: Ideology[]
  ind: number
  change: (index: number, name: string) => void
  rename: (id: number, sub: number, name: string) => void
  remove: (index: number) => void
  add: (id: number) => void
  drop: (id: number, sub: number) => void
  enable: (on: boolean) => void
}
function Ideologies({
  t,
  items,
  ind,
  change,
  rename,
  remove,
  add,
  drop,
  enable,
}: IdeologyProps) {
  return (
    <>
      {items.map((ide, i) => (
        <div
          key={ide.id}
          className="drag-card-ideology"
          style={{ ...line, flexWrap: 'wrap', marginBottom: 5 }}
        >
          <span className="drag-handle" title={t('sim.party.1')}>
            ⋮⋮
          </span>
          <input
            type="text"
            style={{
              ...fill,
              opacity: ide.id === ind && ide.disabled ? 0.45 : 1,
            }}
            defaultValue={ide.name}
            aria-label={t('common.a11y.ideology')}
            ref={commit<HTMLInputElement>((el) => change(i, el.value))}
          />
          {ide.id === ind ? (
            <label className="ind-toggle" style={line} title={t('sim.party.2')}>
              <input
                type="checkbox"
                defaultChecked={!ide.disabled}
                ref={commit<HTMLInputElement>((el) => enable(el.checked))}
              />
              {t('sim.party.3')}
            </label>
          ) : (
            <>
              <button
                type="button"
                className="dup-btn"
                title={t('sim.party.4')}
                onClick={() => add(ide.id)}
              >
                {t('sim.party.5')}
              </button>
              <button
                type="button"
                data-ic=""
                className="remove-btn"
                onClick={() => remove(i)}
              >
                ✕
              </button>
            </>
          )}
          {!!ide.subs?.length && (
            <div
              id={'subIdeoList_' + ide.id}
              style={{ width: '100%', display: 'grid', gap: 5 }}
            >
              {ide.subs.map((sub) => (
                <div
                  className="drag-card-subideo"
                  key={sub.id}
                  style={{ ...line, paddingLeft: 22 }}
                >
                  └
                  <span
                    className="drag-handle subideo-drag-handle"
                    title={t('sim.party.1')}
                  >
                    ⋮⋮
                  </span>
                  <input
                    type="text"
                    style={fill}
                    defaultValue={sub.name}
                    ref={commit<HTMLInputElement>((el) =>
                      rename(ide.id, sub.id, el.value),
                    )}
                  />
                  <button
                    type="button"
                    className="remove-btn"
                    data-ic=""
                    onClick={() => drop(ide.id, sub.id)}
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      ))}
    </>
  )
}
type Party = Group & {
  color: string
  isRuling?: boolean
  factions?: (Group & { color: string; usePartyColor?: boolean })[]
}
type Coalition = {
  id: string
  name: string
  color: string
  members: (string | number)[]
  externalSupporters: (string | number)[]
  externalSupportLabel?: string
  isRuling: boolean
  leadPartyId?: number
  _membersCollapsed?: boolean
  _extCollapsed?: boolean
}
type CoalitionProps = {
  t: T
  items: { coal: Coalition; parties: Party[] }[]
  single: Party[]
  independent: (key: string) => string
  toggle: (id: string, part: string) => void
  change: (id: string, field: string, value: string | null) => void
  color: (el: HTMLInputElement, id: string, picker: boolean) => void
  remove: (id: string) => void
  rule: (type: string, id: number | string) => void
  assign: (id: string, member: string, on: boolean, external: boolean) => void
}
function Dot({ color }: { color: string }) {
  return (
    <span
      style={{
        display: 'inline-block',
        background: color,
        width: 9,
        height: 9,
        flexShrink: 0,
      }}
    />
  )
}
function Coalitions(p: CoalitionProps) {
  const { t } = p
  return (
    <>
      {p.items.map(({ coal: c, parties }, i) => {
        const id = String(c.id),
          members = parties.filter((x) => c.members.includes(x.id))
        const external = c.externalSupportLabel ?? t('sim.auto.23')
        function section(ext: boolean) {
          const list = ext ? c.externalSupporters : c.members
          const inds = list.filter(
            (v): v is string => typeof v === 'string' && v.startsWith('ind__'),
          )
          const collapsed = ext
            ? (c._extCollapsed ?? true)
            : !!c._membersCollapsed
          const choices = parties.filter(
            (x) => !ext || !c.members.includes(x.id),
          )
          const option = (
            key: number | string,
            name: string,
            color: string,
            faction = false,
          ) => {
            const input =
              'c' + i + '_' + (ext ? 'ext' : faction ? 'f' : 'p') + key
            return (
              <div
                key={input}
                style={{
                  ...line,
                  borderBottom: '1px solid #222',
                  padding: faction ? '3px 0 3px 16px' : '3px 0',
                }}
              >
                <Dot color={color} />
                <label
                  style={{
                    ...fill,
                    margin: 0,
                    fontSize: faction ? '.82rem' : '.9rem',
                  }}
                  htmlFor={input}
                >
                  {name}
                </label>
                <input
                  id={input}
                  type="checkbox"
                  value={key}
                  defaultChecked={list.includes(key)}
                  ref={commit<HTMLInputElement>((el) =>
                    p.assign(id, String(key), el.checked, ext),
                  )}
                />
              </div>
            )
          }
          return (
            <>
              <button
                type="button"
                className="pf-btn"
                style={{ marginTop: 10 }}
                aria-expanded={!collapsed}
                onClick={() => p.toggle(id, ext ? 'ext' : 'members')}
              >
                {collapsed ? '▶' : '▼'}{' '}
                {ext
                  ? external + ' (' + list.length + ')'
                  : t('sim.party.23') + (members.length + inds.length) + ')'}
              </button>
              <div style={{ display: collapsed ? 'none' : 'block' }}>
                {ext && (
                  <label style={line}>
                    {t('sim.party.14')}
                    <input
                      type="text"
                      style={fill}
                      defaultValue={external}
                      title={t('sim.party.15')}
                      ref={commit<HTMLInputElement>((el) =>
                        p.change(
                          id,
                          'externalSupportLabel',
                          el.value.trim() || t('sim.auto.23'),
                        ),
                      )}
                    />
                  </label>
                )}
                <div className="coalition-members">
                  {choices.map((x) => [
                    option(x.id, x.name, x.color),
                    ...(ext
                      ? []
                      : (x.factions || []).map((f) =>
                          option(
                            x.id + '__' + f.id,
                            x.name + ' — ' + f.name,
                            f.usePartyColor ? x.color : f.color,
                            true,
                          ),
                        )),
                  ])}
                  {inds.map((k) => (
                    <div key={k} style={line}>
                      <Dot color="#999" />
                      <span style={fill}>{p.independent(k)}</span>
                      <small title={t('sim.party.12')}>{t('sim.core.4')}</small>
                    </div>
                  ))}
                  {ext && !choices.length && !inds.length && (
                    <small>{t('sim.party.16')}</small>
                  )}
                </div>
              </div>
            </>
          )
        }
        return (
          <div
            className={
              'card-item drag-card-coalition' + (c.isRuling ? ' is-ruling' : '')
            }
            key={id}
            style={{ borderLeftColor: c.color }}
          >
            <div style={line}>
              <span className="drag-handle" title={t('sim.party.1')}>
                ⋮⋮
              </span>
              <input
                type="text"
                defaultValue={c.name}
                style={fill}
                aria-label={t('common.a11y.coalition')}
                ref={commit<HTMLInputElement>((el) =>
                  p.change(id, 'name', el.value),
                )}
              />
              <div className="color-input-group">
                <input
                  className="hex-input"
                  type="text"
                  aria-label={t('common.a11y.colorCode', { name: c.name })}
                  defaultValue={c.color}
                  ref={commit<HTMLInputElement>((el) => p.color(el, id, false))}
                />
                <input
                  type="color"
                  aria-label={t('common.a11y.color', { name: c.name })}
                  defaultValue={c.color}
                  onInput={(e) => p.color(e.currentTarget, id, true)}
                />
              </div>
              <button
                type="button"
                className="remove-btn"
                data-ic=""
                onClick={() => p.remove(id)}
              >
                ✕
              </button>
            </div>
            <div style={{ ...line, marginTop: 6 }}>
              {members.length ? (
                <select
                  style={fill}
                  aria-label={t('common.a11y.leadParty')}
                  defaultValue={c.leadPartyId ?? ''}
                  ref={commit<HTMLSelectElement>((el) =>
                    p.change(id, 'leadPartyId', el.value || null),
                  )}
                >
                  <option value="">{t('sim.party.19')}</option>
                  {members.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.name}
                    </option>
                  ))}
                </select>
              ) : (
                <small style={fill}>{t('sim.party.20')}</small>
              )}
              <button
                type="button"
                className={'ruling-selector' + (c.isRuling ? ' active' : '')}
                onClick={() => p.rule('coalition', id)}
              >
                {t(c.isRuling ? 'sim.party.21' : 'sim.party.22')}
              </button>
            </div>
            {section(false)}
            {c.isRuling ? (
              section(true)
            ) : (
              <div title={t('sim.party.17')}>{t('sim.party.18')}</div>
            )}
          </div>
        )
      })}
      <div
        style={{ marginTop: 20, borderTop: '1px dashed #444', paddingTop: 8 }}
      >
        {t('sim.party.24')}
      </div>
      {p.single.map((x) => (
        <button
          type="button"
          key={x.id}
          className={'ruling-selector' + (x.isRuling ? ' active' : '')}
          onClick={() => p.rule('party', x.id)}
        >
          <Dot color={x.color} /> {x.name}
        </button>
      ))}
    </>
  )
}

// A game redraw can replace the save with one sharing the same IDs.
// Remount uncontrolled fields on that redraw, never on individual keystrokes.
export function editor<P extends object>(View: React.ComponentType<P>) {
  const render = panel(
    ({ model, revision }: { model: P; revision: number }) => (
      <View key={revision} {...model} />
    ),
  )
  let revision = 0
  return (host: HTMLElement, model: P) =>
    render(host, { model, revision: ++revision })
}
export const ideologies = editor(Ideologies)
export const coalitions = editor(Coalitions)
type Article = { title: string; text: string }
export const articleEditor = editor(
  ({
    t,
    articles,
    action,
  }: {
    t: T
    articles: Article[]
    action: (i: number, op: string) => void
  }) => (
    <>
      {articles.map((a, i) => (
        <div key={i} className="art-row" data-idx={i}>
          <div className="art-row-head">
            <span className="art-no">{t('sim.legis.4', { v: i + 1 })}</span>
            <input
              type="text"
              className="art-title"
              placeholder={t('sim.legis.6')}
              defaultValue={a.title}
              maxLength={60}
            />
            {['up', 'down', 'remove'].map((op, n) => {
              const disabled =
                (n === 0 && i === 0) || (n === 1 && i === articles.length - 1)
              return (
                <button
                  key={op}
                  data-ic=""
                  type="button"
                  className={n === 2 ? 'remove-btn' : 'order-btn'}
                  title={t('sim.legis.' + (7 + n))}
                  onClick={() => action(i, op)}
                  disabled={disabled}
                  style={{ opacity: disabled ? 0.55 : 1 }}
                >
                  {['▲', '▼', '✕'][n]}
                </button>
              )
            })}
          </div>
          <textarea
            className="art-text"
            rows={2}
            placeholder={t('sim.legis.10')}
            defaultValue={a.text}
          />
        </div>
      ))}
      <button
        type="button"
        className="art-add"
        onClick={() => action(-1, 'add')}
      >
        {t('sim.legis.11')}
      </button>
    </>
  ),
)
export const activeBill = panel(
  ({ t, title, articles }: { t: T; title?: string; articles: Article[] }) =>
    title === undefined ? (
      <span style={{ color: '#888', fontSize: '.9rem' }}>
        {t('sim.contentVote.2')}
      </span>
    ) : (
      <>
        <div
          style={{
            color: 'var(--tno-gold)',
            fontSize: '1rem',
            marginBottom: 3,
          }}
        >
          {title}
        </div>
        {articles.length > 0 && (
          <div className="bill-card-body art-card-body">
            <ol className="art-list">
              {articles.slice(0, 2).map((a, i) => (
                <li key={i}>
                  <span className="art-head">
                    {t('sim.legis.4', { v: i + 1 })}
                  </span>
                  {a.title && (
                    <span className="art-head" translate="no">
                      ({a.title})
                    </span>
                  )}{' '}
                  <span className="art-body" translate="no">
                    {a.text}
                  </span>
                </li>
              ))}
            </ol>
            {articles.length > 2 && (
              <div className="art-more">
                {t('sim.legis.2', { count: articles.length - 2 })}
              </div>
            )}
          </div>
        )}
      </>
    ),
)

type Bulk = {
  pid: string
  fid?: string
  name: string
  color: string
  banned: boolean
  dominant: string
  hasChildren?: boolean
}
export const voteGroups = panel(
  ({
    t,
    rows,
    apply,
  }: {
    t: T
    rows: Bulk[]
    apply: (row: Bulk, vote: string) => void
  }) =>
    rows.length ? (
      <>
        {rows.map((r) => (
          <div
            key={JSON.stringify([r.pid, r.fid])}
            className="bulk-party-row"
            data-pid={r.pid}
            data-fid={r.fid}
            style={
              r.fid
                ? { paddingLeft: 18, background: '#080a0e', borderTop: 'none' }
                : r.hasChildren
                  ? { borderBottom: 'none', paddingBottom: 2 }
                  : undefined
            }
          >
            <div
              className="bulk-party-dot"
              style={{
                background: r.color,
                width: r.fid ? 7 : undefined,
                height: r.fid ? 7 : undefined,
              }}
            />
            <span
              className="bulk-party-name"
              style={r.fid ? { color: '#888', fontSize: '.82rem' } : undefined}
            >
              {r.name}
            </span>
            {r.banned ? (
              <div className="bulk-vote-banned" title={t('sim.vote.31')}>
                {t('sim.vote.32')}
              </div>
            ) : (
              ['yea', 'nay', 'abs'].map((v, i) => (
                <button
                  type="button"
                  key={v}
                  className={
                    'bulk-vote-btn ' +
                    v +
                    (r.dominant === v ? ' active-' + v : '')
                  }
                  onClick={() => apply(r, v)}
                >
                  {t('sim.vote.' + (33 + i))}
                </button>
              ))
            )}
            <button
              data-ic=""
              type="button"
              className="bulk-vote-btn clr"
              onClick={() => apply(r, 'none')}
            >
              ✕
            </button>
          </div>
        ))}
      </>
    ) : (
      <div style={{ textAlign: 'center', padding: 12 }}>{t('sim.vote.30')}</div>
    ),
)

type Threshold = {
  key: string
  name: string
  ids: { numer: string; denom: string; preview: string }
  numer?: number
  denom?: number
}
export const thresholdEditor = editor(
  ({
    t,
    rows,
    same,
    sameId,
  }: {
    t: T
    rows: Threshold[]
    same: boolean
    sameId: string
  }) => (
    <>
      {rows.length > 1 && (
        <label className="thr-same">
          <input type="checkbox" id={sameId} defaultChecked={same} />{' '}
          {t('sim.bill.5')}
        </label>
      )}
      {rows.map((r) => (
        <div className="thr-row" data-ch={r.key} key={r.key}>
          <span className="thr-ch">{r.name}</span>
          <input
            type="number"
            id={r.ids.numer}
            min={1}
            placeholder={t('sim.contentCouncil.4')}
            defaultValue={r.numer ?? ''}
          />
          <span className="thr-slash">/</span>
          <input
            type="number"
            id={r.ids.denom}
            min={1}
            placeholder={t('sim.contentCouncil.5')}
            defaultValue={r.denom ?? ''}
          />
          <span className="thr-preview" id={r.ids.preview} />
        </div>
      ))}
    </>
  ),
)

type Office = {
  id: string
  position: string
  name: string
  photo?: string
  partyId?: number
  parties: Group[]
  color: string
  linked: boolean
}
type OfficeProps = {
  t: T
  deputy: boolean
  items: Office[]
  update: (id: string, key: string, value: string | null) => void
  upload: (input: HTMLInputElement, id: string) => void
  link: (id: string, value: string) => void
  unlink: (id: string) => void
  removePhoto: (id: string) => void
  remove: (id: string) => void
}
export const offices = editor((p: OfficeProps) => (
  <>
    {p.items.map((m) => {
      const id = String(m.id)
      const president = (n: number) => p.t('sim.contentPresident.' + n)
      return (
        <div
          key={id}
          className={
            'card-item ' +
            (p.deputy ? 'drag-card-deputypm' : 'drag-card-cabinetmember')
          }
          data-cm-id={p.deputy ? undefined : id}
          data-dpm-id={p.deputy ? id : undefined}
          style={{ borderLeftColor: m.color, marginBottom: 8 }}
        >
          <div
            className="dyn-row"
            style={{ display: 'flex', gap: 10, alignItems: 'stretch' }}
          >
            <span className="drag-handle" style={{ alignSelf: 'center' }}>
              ⋮⋮
            </span>
            <div
              className="leader-photo-box dyn-photo"
              data-ratio="0.8"
              style={{ width: 52, height: 65, flexShrink: 0 }}
            >
              {m.photo ? (
                <img src={m.photo} alt="" />
              ) : (
                <div className="photo-ph">👤</div>
              )}
              <input
                type="file"
                accept="image/*"
                onChange={(e) => p.upload(e.currentTarget, id)}
              />
            </div>
            <div
              className="dyn-ref"
              style={{
                display: 'flex',
                flexDirection: 'column',
                ...fill,
                gap: 6,
              }}
            >
              {(['name', 'position'] as const).map((key) => (
                <input
                  type="text"
                  key={key}
                  defaultValue={m[key] || ''}
                  placeholder={p.t(
                    key === 'name'
                      ? 'sim.contentDate.11'
                      : p.deputy
                        ? 'sim.core.19'
                        : 'sim.core.40',
                  )}
                  ref={commit<HTMLInputElement>((el) =>
                    p.update(id, key, el.value),
                  )}
                />
              ))}
              <div style={line}>
                <Dot color={m.color} />
                <select
                  disabled={m.linked}
                  defaultValue={m.partyId ?? ''}
                  style={fill}
                  ref={commit<HTMLSelectElement>((el) =>
                    p.update(id, 'partyId', el.value || null),
                  )}
                >
                  <option value="">{p.t('sim.core.4')}</option>
                  {m.parties.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.name}
                    </option>
                  ))}
                </select>
              </div>
              {m.linked ? (
                <div>
                  {president(5)}{' '}
                  <button type="button" onClick={() => p.unlink(id)}>
                    {president(4)}
                  </button>
                </div>
              ) : (
                <select
                  data-member-picker="*"
                  data-office-link=""
                  ref={commit<HTMLSelectElement>((el) => p.link(id, el.value))}
                >
                  <option value="">{p.t('sim.core.6')}</option>
                </select>
              )}
              <div style={{ ...line, justifyContent: 'space-between' }}>
                {m.photo ? (
                  <button type="button" onClick={() => p.removePhoto(id)}>
                    {president(6)}
                  </button>
                ) : (
                  <span />
                )}
                <button type="button" onClick={() => p.remove(id)}>
                  {p.t('common.delete')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )
    })}
  </>
))

type Filters = {
  options: { key: string; label: string }[]
  active: string | null
  toggle: (key: string) => void
}
export const billFilters = panel(({ options, active, toggle }: Filters) => (
  <>
    {options.map(({ key, label }) => (
      <span
        role="button"
        tabIndex={0}
        aria-pressed={active === key}
        className={active === key ? 'tag-badge active' : 'tag-badge'}
        key={key}
        onClick={() => toggle(key)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            toggle(key)
          }
        }}
      >
        {label}
      </span>
    ))}
  </>
))

type SelectItems = {
  empty: string
  items: { id: string | number; label: string; disabled?: boolean }[]
}
const options = panel(({ empty, items }: SelectItems) => (
  <>
    <option value="">{empty}</option>
    {items.map((item) => (
      <option key={item.id} value={item.id} disabled={item.disabled}>
        {item.label}
      </option>
    ))}
  </>
))
export function selectOptions(
  node: HTMLSelectElement,
  model: SelectItems & { selected?: string | number | null },
) {
  options(node, model)
  node.value = String(model.selected ?? '')
  if (node.selectedIndex < 0) node.selectedIndex = 0
}
export const voteHeading = panel(({ text }: { text: string }) => (
  <>
    <span className="tno-prompt">{'> '}</span>
    {text}
  </>
))
