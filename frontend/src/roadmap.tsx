import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { history, releaseNotes, type Legacy, type Entry } from './release-notes'

type Props = {
  target: string
  shipping: boolean
  english: boolean
  archive: Legacy[]
  exit: () => void
}
const views = ['plan', 'updates', 'archive'] as const
type View = (typeof views)[number]
function view(): View {
  return views.find((v) => location.hash === '#' + v) || 'plan'
}

function Assembly() {
  return (
    <svg
      className="assembly"
      aria-hidden="true"
      viewBox="0 0 430 212"
      fill="none"
    >
      <g stroke="currentColor" opacity=".21">
        <path d="M2 184h426M215 0v212" strokeDasharray="3 5" />
        {[61, 177, 191].map((r) => (
          <circle key={r} cx="215" cy="184" r={r} />
        ))}
      </g>
      {Array.from({ length: 7 }, (_, j) =>
        Array.from({ length: 7 }, (_, sector) =>
          Array.from({ length: j + 4 }, (_, i) => {
            const a = -87 + sector * 25 + (i * 21) / (j + 3)
            return (
              <rect
                key={i}
                x="211.8"
                y={110 - j * 15}
                width="6.4"
                height="9.5"
                rx="1.6"
                transform={'rotate(' + a + ' 215 184)'}
                fill={
                  sector === 3 ? '#f3c681' : sector < 3 ? '#58e1cc' : '#8eb1fb'
                }
                opacity={0.5 + (0.48 * ((i + j + sector) % 5)) / 4}
              />
            )
          }),
        ),
      )}
      <g fill="currentColor">
        <rect x="188" y="153" width="54" height="6" rx="2" />
        <rect x="194" y="163" width="42" height="15" rx="2" opacity=".45" />
      </g>
    </svg>
  )
}
function text(line: string) {
  const match = line.match(
    /^(.*?)<a [^>]*href="(https:\/\/jedidiah1926\.github\.io\/hemicycleweb\/old2?\.html)"[^>]*>(.*?)<\/a>(.*)$/,
  )
  return match ? (
    <>
      {match[1]}
      <a href={match[2]} target="_blank" rel="noopener noreferrer">
        {match[3]}
      </a>
      {match[4]}
    </>
  ) : (
    line
  )
}
function Details({
  item,
  close,
  label,
}: {
  item: Entry
  close: () => void
  label: string
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      id="rdDetailLayer"
      aria-labelledby="entryTitle"
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === dialog.current) close()
      }}
    >
      <article>
        <header>
          <span className="eyebrow">
            {item.stage}　 /　{item.id}
          </span>
          <button type="button" aria-label={label} onClick={close}>
            ×
          </button>
        </header>
        <h2 id="entryTitle">{item.title}</h2>
        {item.date && <time>{item.date}</time>}
        {item.lines.map((line, i) =>
          line.startsWith('-') ? (
            <p key={i}>{text(line.replace(/^-\s*/, ''))}</p>
          ) : (
            <h3 key={i}>{text(line)}</h3>
          ),
        )}
      </article>
    </dialog>
  )
}
export function roadmap(node: HTMLElement, props: Props) {
  const { target, shipping, english, archive, exit } = props
  const l = (ko: string, en: string) => (english ? en : ko)
  const { plans, updates } = releaseNotes(english, target)
  if (shipping) {
    const launch = plans.pop()!
    launch.stage = l('출시', 'Released')
    launch.title = 'Hemicycle ' + target
    launch.summary =
      target === '1.0'
        ? l('첫 정식 설치판', 'First official installer')
        : l('현재 설치된 버전', 'Installed version')
    launch.lines = updates.map((item) => '- ' + item.summary)
    plans.unshift(launch)
    plans.forEach((entry, i) => {
      entry.id = String(i + 1).padStart(2, '0')
    })
  }
  const past = history(archive, l('출시 전', 'Pre-launch'))
  const tabs = {
    plan: l('로드맵', 'Roadmap'),
    updates: l('업데이트 내역', 'Update history'),
    archive: l('출시 전 기록', 'Archive'),
  }
  function Hub() {
    const [active, change] = useState(view)
    const [selected, select] = useState<Entry | null>(null)
    const [query, search] = useState('')
    const [filter, choose] = useState('')
    const input = useRef<HTMLInputElement>(null)
    const plan = active === 'plan',
      legacy = active === 'archive'
    const source = plan ? plans : legacy ? past : updates
    const group = (e: Entry) =>
      legacy ? e.id.split('.').slice(0, 2).join('.') : e.stage
    const visible = source.filter(
      (e) =>
        (!filter || group(e) === filter) &&
        [e.id, e.title, e.summary, e.date, ...e.lines]
          .join(' ')
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
    )
    useEffect(() => {
      const navigate = () => {
        change(view())
        search('')
        choose('')
        select(null)
        window.scrollTo(0, 0)
      }
      window.addEventListener('hashchange', navigate)
      return () => window.removeEventListener('hashchange', navigate)
    }, [])
    useEffect(() => {
      const key = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          e.preventDefault()
          if (selected) select(null)
          else if (query) search('')
          else exit()
        } else if (
          !selected &&
          !plan &&
          (e.ctrlKey || e.metaKey) &&
          e.key.toLowerCase() === 'f'
        ) {
          e.preventDefault()
          input.current?.focus()
        }
      }
      document.addEventListener('keydown', key, true)
      return () => document.removeEventListener('keydown', key, true)
    }, [selected, query, plan])
    return (
      <>
        <nav aria-label={l('개발 소식', 'Development')}>
          <a href="index.html" className="rd-alone">
            {l('← 메인으로', '← Home')}
          </a>
          {views.map((v) => (
            <a
              key={v}
              href={'#' + v}
              aria-current={active === v ? 'page' : undefined}
            >
              {tabs[v]}
            </a>
          ))}
        </nav>
        {plan ? (
          <section className="launch">
            <div>
              <span className="eyebrow">HEMICYCLE　 /　 ROADMAP</span>
              <h1>
                {l('정식 출시', 'Release')} <em>{target}</em>
              </h1>
              <p>
                {shipping
                  ? l(
                      '정식판의 주요 기능과 앞으로의 계획입니다.',
                      'Release features and upcoming plans.',
                    )
                  : l(
                      '의회 운영부터 국가 간 협력까지, 출시를 앞두고 준비하는 기능을 확인하세요.',
                      'Follow the path from managing parliament to playing together on Steam.',
                    )}
              </p>
            </div>
            <Assembly />
          </section>
        ) : (
          <header className="intro">
            <span className="eyebrow">
              {legacy
                ? 'HEMICYCLE　 /　 ARCHIVE'
                : shipping
                  ? 'HEMICYCLE　 /　 RELEASE'
                  : 'HEMICYCLE　 /　 DEVELOPMENT'}
            </span>
            <h1>{tabs[active]}</h1>
            <p>
              {legacy
                ? l(
                    '정식 출시 이전의 개발 번호입니다. 본편과 시나리오 기록을 원래 번호로 보존했습니다.',
                    'Original pre-launch game and scenario numbers. Historical notes are in Korean.',
                  )
                : shipping
                  ? l(
                      '정식판 ' + target + '에 반영한 변경점입니다.',
                      'Changes in release ' + target + '.',
                    )
                  : l(
                      '정식판 ' +
                        target +
                        '을 준비하며 개발 빌드에 반영한 변경점입니다.',
                      'Changes in the development build ahead of ' +
                        target +
                        '.',
                    )}
            </p>
          </header>
        )}
        {!plan && (
          <div className="filters">
            <label>
              <svg
                width="18"
                height="18"
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
              >
                <circle cx="8" cy="8" r="6" />
                <path d="M12 12l6 6" />
              </svg>
              <input
                ref={input}
                value={query}
                type="search"
                aria-label={l('검색', 'Search')}
                placeholder={
                  legacy
                    ? l('버전 또는 기능 검색', 'Find version or feature')
                    : l('변경 사항 검색', 'Search changes')
                }
                onChange={(e) => search(e.target.value)}
              />
            </label>
            <select
              aria-label={l('분류', 'Filter')}
              value={filter}
              onChange={(e) => choose(e.target.value)}
            >
              <option value="">
                {legacy
                  ? l('모든 버전', 'All versions')
                  : l('모든 유형', 'All types')}
              </option>
              {[...new Set(source.map(group))].map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>
          </div>
        )}
        <div className="sectionHead">
          <h2>
            {plan
              ? l('개발 단계', 'Milestones')
              : legacy
                ? l('개발 기록', 'Build history')
                : l('최근 변경 사항', 'Recent changes')}
          </h2>
          <small aria-live="polite">
            {plan
              ? l(
                  '일정은 개발 상황에 따라 달라질 수 있습니다.',
                  'Plans may change during development.',
                )
              : visible.length + ' / ' + source.length}
          </small>
        </div>
        <section className={plan ? 'entries path' : 'entries'}>
          {visible.map((item) => (
            <button
              type="button"
              className={
                'entry rd-card has-detail' +
                (item === plans[0] ? ' current' : '')
              }
              key={item.id}
              onClick={() => select(item)}
            >
              <span className="mark">
                {plan ? item.id : legacy ? item.id : item.stage}
              </span>
              <span className="copy">
                <strong>{item.title}</strong>
                <span>{item.summary}</span>
              </span>
              {plan ? (
                <span className="stage">{item.stage}</span>
              ) : legacy ? (
                <time>{item.date}</time>
              ) : null}
              <span className="arrow" aria-hidden="true">
                →
              </span>
            </button>
          ))}
          {!visible.length && (
            <div className="empty">
              <p>{l('일치하는 기록이 없습니다.', 'No matching entries.')}</p>
              <button
                onClick={() => {
                  search('')
                  choose('')
                  input.current?.focus()
                }}
              >
                {l('검색 조건 초기화', 'Clear filters')}
              </button>
            </div>
          )}
        </section>
        {selected && (
          <Details
            item={selected}
            close={() => select(null)}
            label={l('닫기', 'Close')}
          />
        )}
      </>
    )
  }
  createRoot(node).render(<Hub />)
}
