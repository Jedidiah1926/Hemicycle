import { useState } from 'react'
import { panel } from './panel'

type Level = 'error' | 'warning' | 'check'
type Item = { path: string; message: string; level: Level; where: string }
type Props = {
  t: (key: string, values?: Record<string, string | number>) => string
  /** null이면 닫힌 상태 */
  items: Item[] | null
  title: string
  /** 오류가 하나도 없을 때 덧붙일 글 */
  note: string
  go: (path: string) => void
  close: () => void
}
const LEVELS: [Level, string][] = [
  ['error', 'maker.campaignEditor.98'],
  ['warning', 'maker.campaignEditor.99'],
  ['check', 'maker.campaignEditor.100'],
]
const SEARCH_FROM = 8

/** 메이커의 점검 결과: 오류 → 경고 → 확인 필요 순서. 누르면 그 자리로 간다 */
export const issueList = panel(({ t, items, title, note, go, close }: Props) => {
  const [query, setQuery] = useState('')
  if (!items) return null
  const count = (level: Level) => items.filter((i) => i.level === level).length
  const summary = LEVELS.filter(([l]) => count(l))
    .map(([l, key]) => t('maker.campaignEditor.102', { v: t(key), count: count(l) }))
    .join(' · ')
  const q = items.length >= SEARCH_FROM ? query.trim().toLowerCase() : ''
  const shown = LEVELS.flatMap(([l]) => items.filter((i) => i.level === l)).filter(
    (i) => !q || `${i.where} ${i.message} ${i.path}`.toLowerCase().includes(q),
  )
  return (
    <div className="cpe-issues">
      <div className="scn-row">
        <b>
          {!items.length
            ? t('maker.campaignEditor.101')
            : count('error')
              ? `${title} · ${summary}`
              : t('maker.campaignEditor.103', { count: summary })}
        </b>
        <span className="scn-grow" />
        {items.length >= SEARCH_FROM && (
          <input
            type="search"
            className="scn-in"
            data-issue-search=""
            value={query}
            placeholder={t('maker.content.searchIssues')}
            aria-label={t('maker.content.searchIssues')}
            onChange={(e) => setQuery(e.currentTarget.value)}
          />
        )}
        <button
          data-ic=""
          type="button"
          className="scn-x"
          data-close-issues=""
          aria-label={t('maker.campaignEditor.105')}
          onClick={close}
        >
          ✕
        </button>
      </div>
      {shown.map((i, n) => (
        <button
          key={n}
          type="button"
          className={'cpe-issue cpe-issue-' + i.level}
          data-issue={i.path}
          onClick={() => go(i.path)}
        >
          <span className="cpe-issue-level">
            {t(LEVELS.find(([l]) => l === i.level)?.[1] ?? LEVELS[1][1])}
          </span>
          <span className="cpe-issue-text">
            {i.where && (
              <>
                <b>{i.where}</b>
                {': '}
              </>
            )}
            {i.message}
          </span>
          <code>{i.path}</code>
        </button>
      ))}
      {q && !shown.length && <p className="scn-dim">{t('common.noResults')}</p>}
      {!count('error') && <p className="scn-dim">{note}</p>}
    </div>
  )
})
