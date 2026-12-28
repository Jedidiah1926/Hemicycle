import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  history,
  releaseNotes,
  type Historical,
  type Milestone,
  type Entry,
} from './release-notes'

type Props = {
  target: string
  shipping: boolean
  english: boolean
  archive: Historical[]
  exit: () => void
}
const views = ['plan', 'updates'] as const
type View = (typeof views)[number]
function view(): View {
  if (location.hash === '#archive') return 'updates'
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
  const plans = releaseNotes(english, shipping)
  const past = history(archive, l('출시 전', 'Pre-launch'))
  const tabs = {
    plan: l('로드맵', 'Roadmap'),
    updates: l('업데이트 로그', 'Update log'),
  }
  function Hub() {
    const [active, change] = useState(view)
    const [selected, select] = useState<Entry | null>(null)
    const [query, search] = useState('')
    const [filter, choose] = useState('')
    const input = useRef<HTMLInputElement>(null)
    const plan = active === 'plan'
    const term = query.trim().toLowerCase()
    const matches = (e: Entry) =>
      [e.id, e.title, e.summary, e.date, ...e.lines]
        .join(' ')
        .toLowerCase()
        .includes(term)
    const archiveMatch = (e: Milestone) =>
      matches(e) ||
      [e.original, e.build, e.era, ...(e.aliases || [])]
        .join(' ')
        .toLowerCase()
        .includes(term)
    const groups = past
      .filter((e) => !filter || e.era === filter)
      .map((e) => ({ ...e, patches: e.patches.filter(archiveMatch) }))
      .filter((e) => archiveMatch(e) || e.patches.length)
    const eras = [...new Set(groups.map((e) => e.era))]
    const filters = past.map((e) => e.era)
    const openRecord = (e: Milestone) =>
      select({
        ...e,
        stage: e.era,
        lines: [
          ...e.lines,
          l('이전 기록', 'Source'),
          ...[e.original, e.build, e.originalDate, ...(e.aliases || [])]
            .filter(Boolean)
            .map((x) => '- ' + x),
        ],
      })
    const record = (e: Milestone) => (
      <button
        type="button"
        className="entry"
        key={e.id}
        onClick={() => openRecord(e)}
      >
        <span className="mark">{e.id}</span>
        <span className="copy">
          <strong>{e.title}</strong>
          {e.title !== e.summary && <span>{e.summary}</span>}
        </span>
        <time>{e.date}</time>
        <span className="arrow" aria-hidden="true">
          →
        </span>
      </button>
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
            <span className="eyebrow">HEMICYCLE　 /　 0.x</span>
            <h1>{tabs.updates}</h1>
            <p>
              {l(
                '마이너 버전 아래에서 패치를 펼쳐 보세요. 예전 버전 번호와 기능명으로도 검색할 수 있습니다.',
                'Expand a milestone to see patches. Search by feature or original version. Historical notes are in Korean.',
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
                placeholder={l(
                  '버전 또는 기능 검색',
                  'Find version or feature',
                )}
                onChange={(e) => search(e.target.value)}
              />
            </label>
            <select
              aria-label={l('분류', 'Filter')}
              value={filter}
              onChange={(e) => choose(e.target.value)}
            >
              <option value="">{l('모든 개발 단계', 'All eras')}</option>
              {[...new Set(filters)].map((k) => (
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
              ? l('출시와 확장 계획', 'Release and expansion plans')
              : l('개발 단계별 기록', 'Development history')}
          </h2>
          <small aria-live="polite">
            {plan
              ? l(
                  '1.0 이후 버전과 확장팩 구성은 잠정안입니다.',
                  'Versions and expansion plans after 1.0 are provisional.',
                )
              : groups.length +
                ' / ' +
                past.length +
                ' · ' +
                groups.reduce((n, g) => n + g.patches.length, 0) +
                l('개 패치', ' patches')}
          </small>
        </div>
        <section className={plan ? 'entries path' : 'entries'}>
          {!plan
            ? eras.map((era) => (
                <section className="era" key={era}>
                  <h3>{era}</h3>
                  {groups
                    .filter((g) => g.era === era)
                    .map((g) => (
                      <div className="milestone" key={g.id}>
                        {record(g)}
                        {!!g.patches.length && (
                          <details key={term || 'all'} open={!!term}>
                            <summary>
                              {l('패치', 'Patches')} · {g.patches.length}
                            </summary>
                            {g.patches.map(record)}
                          </details>
                        )}
                      </div>
                    ))}
                </section>
              ))
            : plans.map((item) =>
                item.clue ? (
                  <article className="entry rd-card mystery" key={item.id}>
                    <span className="mark">{item.id}</span>
                    <div className="copy">
                      <svg
                        width="48"
                        height="36"
                        viewBox="0 0 16 12"
                        fill="currentColor"
                        shapeRendering="crispEdges"
                        aria-hidden="true"
                      >
                        <path d={item.clue} />
                      </svg>
                      <strong>{item.title}</strong>
                      <span>{item.summary}</span>
                    </div>
                    <span className="stage">{item.stage}</span>
                  </article>
                ) : (
                  <button
                    type="button"
                    className={
                      'entry rd-card has-detail' +
                      (item === plans[0] ? ' current' : ' deluxe')
                    }
                    key={item.id}
                    onClick={() => select(item)}
                  >
                    <span className="mark">{item.id}</span>
                    <span className="copy">
                      {item.expansion && <small>{item.expansion}</small>}
                      <strong>{item.title}</strong>
                      <span>{item.summary}</span>
                    </span>
                    <span className="stage">{item.stage}</span>
                    <span className="arrow" aria-hidden="true">
                      →
                    </span>
                  </button>
                ),
              )}
          {!plan && !groups.length && (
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
