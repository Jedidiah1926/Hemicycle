import { Fragment } from 'react'
import { renderView } from './surface'
type T = (key: string, args?: Record<string, string>) => string
type Host = HTMLElement
export function emptyNotice(host: Host, text: string, map = false) {
  renderView(
    host,
    <div
      style={{
        textAlign: 'center',
        ...(map
          ? { color: '#444', fontSize: '0.85rem', padding: '30px 10px' }
          : { color: '#555', padding: 20 }),
      }}
    >
      {text}
    </div>,
  )
}
export function regionCanvas(host: Host) {
  renderView(
    host,
    <canvas
      id="regionHexCanvas"
      style={{
        width: '100%',
        display: 'block',
        background: '#0a0c10',
        border: '1px solid #222',
        cursor: 'crosshair',
      }}
    />,
  )
}
export function tipLabels(host: Host) {
  renderView(
    host,
    <>
      <span className="hemi-tip-title" />
      <span className="hemi-tip-sub" />
    </>,
  )
}
export function confidenceOptions(
  host: Host,
  label: string,
  eligible: { id: string | number; name: string }[],
) {
  renderView(
    host,
    <>
      <option value="">{label}</option>
      {eligible.map((p) => (
        <option key={p.id} value={p.id}>
          {p.name}
        </option>
      ))}
    </>,
  )
}
export function zoomButtons(host: Host, t: T) {
  renderView(
    host,
    <>
      <button
        data-ic=""
        type="button"
        data-z="in"
        aria-label={t('sim.union.53')}
      >
        ➕
      </button>
      <span className="map-zoom-level">100%</span>
      <button
        data-ic=""
        type="button"
        data-z="out"
        aria-label={t('sim.union.54')}
      >
        ➖
      </button>
      <button
        data-ic=""
        type="button"
        data-z="reset"
        aria-label={t('sim.union.55')}
      >
        ⟲
      </button>
    </>,
  )
}
export function chamberSeats(
  host: Host,
  t: T,
  color: string,
  name: string,
  dist: number,
  reg: number,
  prop: number,
) {
  const unit = t('sim.party.11')
  renderView(
    host,
    <>
      <span style={{ color }}>{name}</span> {t('sim.contentTerritory.1')}{' '}
      <b>{dist}</b>
      {unit}
      {reg ? (
        <>
          {' '}
          {t('sim.district.121')} <b>{reg}</b>
          {unit}
        </>
      ) : null}{' '}
      {t('sim.district.122')} <b>{prop}</b>
      {unit}
    </>,
  )
}
export function emptyWorkspace(host: Host, t: T, full: boolean) {
  renderView(
    host,
    <div className="empty-ws-box">
      <div className="empty-ws-title">
        {full ? t('sim.emptyWs.fullTitle') : t('sim.emptyWs.title')}
      </div>
      <p>{full ? t('sim.emptyWs.fullText') : t('sim.emptyWs.text')}</p>
      <div className="empty-ws-btns">
        <button type="button" className="empty-ws-btn" data-ws="saves">
          {full ? t('sim.emptyWs.clean') : t('sim.emptyWs.open')}
        </button>
        <button type="button" className="empty-ws-btn" data-ws="home">
          {t('sim.emptyWs.home')}
        </button>
      </div>
    </div>,
  )
}
export function storyStarts(
  host: Host,
  t: T,
  starts: { name: string; id: string; desc?: string }[],
) {
  renderView(
    host,
    <section className="story-start-dialog">
      <h2>{t('stories.chooseStart.title')}</h2>
      {starts.map((s, i) => (
        <button key={i} type="button" data-start={i}>
          <b>{s.name || s.id}</b>
          <span>{s.desc}</span>
        </button>
      ))}
      <button type="button" data-cancel="">
        {t('common.cancel')}
      </button>
    </section>,
  )
}
type Story = { title: string; data?: { description?: string; author?: string } }
export function storyCards(
  host: Host,
  t: T,
  rows: Story[],
  kind: string,
  count: number,
) {
  renderView(
    host,
    rows.length ? (
      rows.map((it, i) => (
        <article key={i} className="story-library-card">
          <div>
            <b>{it.title || t('stories.untitled')}</b>
            <p>{it.data?.description || t('stories.noDescription')}</p>
            <small>
              {it.data?.author || t('stories.noAuthor')} ·{' '}
              {t('stories.kind.' + kind)}
            </small>
          </div>
          <div className="story-actions">
            <button type="button" data-play={i}>
              {t('stories.play')}
            </button>
            <button type="button" data-edit={i}>
              {t('common.edit')}
            </button>
            <button
              type="button"
              data-delete={i}
              aria-label={t('stories.deleteLabel', { title: it.title })}
            >
              {t('common.delete')}
            </button>
          </div>
        </article>
      ))
    ) : (
      <div className="save-select-empty">
        {t(count ? 'common.noResults' : 'stories.empty.' + kind)}
      </div>
    ),
  )
}
type OfficialStory = Story & {
  level: number
  won: boolean
  meta: string
}
// 공식 챌린지 — 고치거나 지울 수 없어 플레이 단추만 있다
export function officialCards(host: Host, t: T, rows: OfficialStory[]) {
  renderView(
    host,
    rows.length ? (
      rows.map((it, i) => (
        <article key={i} className="story-library-card och-card">
          <div>
            <b>{it.title}</b>
            {it.won ? <span className="och-won">✔ {t('och.won')}</span> : null}
            <p>{it.data?.description}</p>
            <small>{it.meta}</small>
          </div>
          <div className="story-actions">
            <button type="button" data-play={i}>
              {t('stories.play')}
            </button>
          </div>
        </article>
      ))
    ) : (
      <div className="save-select-empty">{t('common.noResults')}</div>
    ),
  )
}
type Article = {
  source?: string
  title?: string
  subtitle?: string
  image?: string
  body?: string
}
export function campaignPaper(
  host: Host,
  t: T,
  a: Article,
  o: { preview?: boolean; date?: string },
  fill: (s: string) => string,
) {
  renderView(
    host,
    <article
      className="ca-paper"
      role="dialog"
      aria-modal="true"
      aria-labelledby="caHeadline"
    >
      <header className="ca-masthead">
        <span>{fill(a.source || t('sim.campaignArticles.1'))}</span>
        <button
          data-ic=""
          type="button"
          className="ca-close"
          aria-label={t('sim.campaignArticles.2')}
        >
          ✕
        </button>
      </header>
      <div className="ca-meta">
        <span>
          {t('sim.campaign.41')}
          {o.preview ? ' ' + t('sim.campaignArticles.3') : ''}
        </span>
        <time>{o.date}</time>
      </div>
      <h1 id="caHeadline">{fill(a.title || t('sim.campaignArticles.4'))}</h1>
      {a.subtitle ? <p className="ca-subtitle">{fill(a.subtitle)}</p> : null}
      {a.image ? <img className="ca-image" src={a.image} alt="" /> : null}
      <div className="ca-body">
        {fill(a.body || '')
          .split(/\n{2,}/)
          .map((p, i) => (
            <p key={i}>
              {p.split('\n').map((line, j) => (
                <Fragment key={j}>
                  {j > 0 && <br />}
                  {line}
                </Fragment>
              ))}
            </p>
          ))}
      </div>
      <footer>
        <button type="button" className="ca-confirm">
          {t('common.ok')}
        </button>
      </footer>
    </article>,
  )
}
const settingLabel = {
  color: '#888',
  fontSize: '0.8rem',
  marginBottom: 6,
  display: 'block',
}
export function devSettings(host: Host, t: T) {
  renderView(
    host,
    <>
      <label style={settingLabel}>{t('sim.devmode.1')}</label>
      <div className="system-radio-group" style={{ flexDirection: 'column' }} />
    </>,
  )
}
export function podiumSettings(
  host: Host,
  t: T,
  modes: [string, string][],
  mode: string,
  anim: boolean,
) {
  const selected = !anim && mode === 'occupy' ? 'anim' : mode
  renderView(
    host,
    <>
      <label style={settingLabel}>{t('sim.podium.5')}</label>
      <div className="system-radio-group" style={{ marginBottom: 6 }}>
        {modes.map(([k, label]) => (
          <button
            key={k}
            type="button"
            className={'system-radio-btn ' + (selected === k ? 'active' : '')}
            data-podium={k}
          >
            {label}
          </button>
        ))}
      </div>
      <div style={{ color: '#666', fontSize: '0.72rem' }}>
        {anim ? t('sim.podium.6') : t('sim.podium.7')}
      </div>
    </>,
  )
}
export function campaignClock(
  host: Host,
  t: T,
  world: boolean,
  c: { mode: string; speed: number; paused: boolean },
  busy: boolean,
) {
  const what = world ? t('sim.campaignTime.8') : t('sim.campaignTime.9')
  const turn = c.mode === 'turn'
  const action = turn ? t('sim.campaignTime.12') :
    t(c.paused ? 'sim.campaignTime.14' : 'sim.campaignTime.15').replace(/^[▶Ⅱ]\s*/, '')
  const speedLabel = t('sim.campaignTime.speedOf', { what })
  renderView(
    host,
    <>
      <span className="cp-time-label">
        {what} · {turn ? t('sim.campaignTime.10') : t('sim.campaignTime.11')}
      </span>
      <strong className="cp-time-date" />
      <span className="cp-time-controls">
        {turn ? (
          <>
            <button
              type="button"
              className="cp-time-button"
              data-campaign-next-turn=""
              aria-label={action}
              title={action}
              disabled={busy}
            >
              <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" d="M2 1v14l10-7zM12 1h2v14h-2z"/></svg>
            </button>
            <span className="cp-time-note">{t('sim.campaignTime.13')}</span>
          </>
        ) : (
          <>
            <button
              type="button"
              className="cp-time-button"
              data-campaign-toggle=""
              aria-label={action}
              title={action}
            >
              <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
                <path fill="currentColor" d={c.paused ? 'M3 1v14l11-7z' : 'M3 1h4v14H3zM9 1h4v14H9z'} />
              </svg>
            </button>
            <span className="cp-speeds" role="group" aria-label={speedLabel}>
              {[1, 2, 3, 4, 5].map(n => (
                <button key={n} type="button" className="cp-time-button"
                  data-campaign-speed={n} aria-pressed={n === c.speed}
                  aria-label={speedLabel + ' ' + n}>{n}</button>
              ))}
            </span>
            <span className="cp-time-note" />
          </>
        )}
      </span>
    </>,
  )
}
