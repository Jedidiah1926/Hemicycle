import { panel } from './panel'
type T = (key: string, args?: Record<string, number | string>) => string
type Tags = {
  tags: string[]
  groups: { name: string; tags: string[] }[]
  others: string[]
  suggestion?: string | null
  t: T
  change: (tags: string[]) => void
  split: (s: string) => string[]
}
export const billTags = panel(
  ({ tags, groups, others, suggestion, t, change, split }: Tags) => {
    function commit(el: HTMLInputElement) {
      const add = split(el.value.replace(/[，、]/g, ','))
      if (add.length) {
        el.value = ''
        change(tags.concat(add))
      }
    }
    function option(tag: string, i: number) {
      const active = tags.includes(tag)
      return (
        <button
          type="button"
          key={i}
          className={'btp-opt' + (active ? ' on' : '')}
          data-add={tag}
          aria-pressed={active}
          onClick={() =>
            change(active ? tags.filter((x) => x !== tag) : tags.concat(tag))
          }
        >
          {active ? '✓' : '+'} {tag}
        </button>
      )
    }
    return (
      <>
        <div className="btp-row">
          {tags.map((tag, i) => (
            <span key={i} className="btp-chip">
              # {tag}
              <button
                data-ic=""
                type="button"
                data-del={tag}
                aria-label={t('sim.legis.35')}
                onClick={() => change(tags.filter((x) => x !== tag))}
              >
                ✕
              </button>
            </span>
          ))}
          <input
            type="text"
            className="btp-new"
            placeholder={t(tags.length ? 'sim.legis.36' : 'sim.legis.37')}
            aria-label={t('sim.legis.38')}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return
              if (e.key === 'Enter' || e.key === ',') {
                e.preventDefault()
                commit(e.currentTarget)
              } else if (
                e.key === 'Backspace' &&
                !e.currentTarget.value &&
                tags.length
              ) {
                e.preventDefault()
                change(tags.slice(0, -1))
              }
            }}
            onBlur={(e) => commit(e.currentTarget)}
          />
        </div>
        {groups.length ? (
          <div className="btp-sec">
            <div className="btp-h">
              {t('sim.legis.39')} <span>— {t('sim.legis.40')}</span>
            </div>
            {groups.map((g, i) => (
              <div className="btp-cm" key={i}>
                <span className="btp-cm-name">{g.name}</span>
                {g.tags.map(option)}
              </div>
            ))}
          </div>
        ) : (
          <div className="btp-hint">{t('sim.legis.41')}</div>
        )}
        {!!others.length && (
          <div className="btp-sec">
            <div className="btp-h">{t('sim.legis.42')}</div>
            <div className="btp-cm">{others.map(option)}</div>
          </div>
        )}
        {suggestion !== undefined && (
          <div className="btp-hint btp-route">
            →{' '}
            {suggestion ? (
              <>
                {t('sim.legis.43')}: <b>{suggestion}</b>
              </>
            ) : (
              t('sim.legis.44')
            )}
          </div>
        )}
      </>
    )
  },
)
type Article = { title: string; text: string }
function Articles({ items, t }: { items: Article[]; t: T }) {
  if (!items?.length) return <div className="cm-note">{t('sim.legis.66')}</div>
  return (
    <ol className="art-list">
      {items.map((a, i) => (
        <li key={i}>
          <span className="art-head">{t('sim.legis.4', { v: i + 1 })}</span>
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
  )
}
type Law = {
  id: string
  title: string
  version: number
  tags: string[]
  articles: Article[]
  meta: string
}
type Book = {
  t: T
  total: number
  entries: Law[]
  query: string
  search: (value: string) => void
  amend: (id: string) => void
}
export const lawBook = panel(
  ({ t, total, entries, query, search, amend }: Book) => (
    <>
      <div className="lb-section-title">
        {t('sim.legis.72')} <span className="lb-count">{total}</span>
      </div>
      <div className="bill-search-bar">
        <input
          type="text"
          placeholder={t('sim.legis.73')}
          value={query}
          onChange={(e) => search(e.target.value)}
        />
      </div>
      {!entries.length && (
        <div className="cm-note">
          {t(query.trim() ? 'common.noResults' : 'sim.legis.71')}
        </div>
      )}
      {entries.map((e) => (
        <div className="bill-card lb-law" key={e.id}>
          <div className="bill-card-title">
            {e.title}
            {e.version > 1 && (
              <>
                {' '}
                <span className="bill-version-badge">
                  {t('sim.bill.38', { v: e.version })}
                </span>
              </>
            )}
          </div>
          <Articles t={t} items={e.articles} />
          <div className="bill-card-footer">
            <span className="lb-meta">{e.meta}</span>
            {e.tags.map((tag, i) => (
              <span className="tag-badge" key={i} style={{ cursor: 'default' }}>
                # {tag}
              </span>
            ))}
            <button
              className="bill-amend-btn"
              style={{ marginLeft: 'auto' }}
              onClick={() => amend(e.id)}
            >
              {t('sim.bill.71')}
            </button>
          </div>
        </div>
      ))}
    </>
  ),
)
type Constitution = {
  t: T
  editing: boolean
  doc?: {
    title: string
    preamble: string
    articles: Article[]
    revisions?: { date?: string }[]
  }
  edit: (state: boolean) => void
  save: () => void
  amend: () => void
}
export const constitution = panel(
  ({ t, editing, doc, edit, save, amend }: Constitution) => {
    const title = doc?.title || t('sim.mainContentLaw.7')
    if (editing)
      return (
        <div className="vote-panel lb-cons" key="edit">
          <div className="vote-panel-title">
            <span className="tno-prompt">&gt; </span>
            {t(doc ? 'sim.legis.74' : 'sim.legis.75')}
          </div>
          <input
            type="text"
            id="consTitleInput"
            className="vote-bill-input"
            placeholder={t('sim.legis.76')}
            defaultValue={title}
            style={{ marginBottom: 6 }}
          />
          <textarea
            id="consPreambleInput"
            className="art-text"
            rows={2}
            placeholder={t('sim.legis.77')}
            defaultValue={doc?.preamble || ''}
          />
          <div id="consArticles" />
          <div className="lb-btns">
            <button className="add-btn" onClick={() => save()}>
              {t('sim.legis.78')}
            </button>
            <button className="add-btn" onClick={() => edit(false)}>
              {t('common.cancel')}
            </button>
          </div>
          <div className="cm-note">{t('sim.legis.79')}</div>
        </div>
      )
    if (!doc)
      return (
        <div className="vote-panel lb-cons cm-empty">
          {t('sim.legis.83')}
          <div className="cm-empty-btns">
            <button className="add-btn" onClick={() => edit(true)}>
              {t('sim.legis.84')}
            </button>
          </div>
        </div>
      )
    const revs = doc.revisions || []
    return (
      <div className="vote-panel lb-cons">
        <div className="lb-cons-head">
          <div className="lb-cons-title">{title}</div>
          <div className="lb-btns">
            <button className="bill-amend-btn" onClick={() => amend()}>
              {t('sim.bill.71')}
            </button>
            <button className="bill-select-btn" onClick={() => edit(true)}>
              {t('sim.legis.80')}
            </button>
          </div>
        </div>
        {doc.preamble && (
          <div className="lb-preamble" translate="no">
            {doc.preamble}
          </div>
        )}
        <Articles t={t} items={doc.articles} />
        <div className="lb-revs">
          {revs.length
            ? t('sim.legis.81', {
                revs: revs.length,
                date: revs
                  .map(
                    (r, i) =>
                      '#' + (i + 1) + (r.date ? ' (' + r.date + ')' : ''),
                  )
                  .join(' · '),
              })
            : t('sim.legis.82')}
        </div>
      </div>
    )
  },
)

export const amendmentNotice = panel(
  ({
    label,
    title,
    version,
  }: {
    label: string
    title: string
    version: string
  }) => (
    <>
      {label}
      <br />
      {title} {version}
    </>
  ),
)
