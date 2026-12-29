import { panel } from './panel'
type T = (key: string, args?: Record<string, string | number>) => string
type Lesson = {
  id: string
  title: string
  group: string
  folder: string
  no: number
  summary: string
  avail: boolean
  locked: string
  done: boolean
}
type Catalog = {
  lessons: Lesson[]
  folders: { id: string; title: string }[]
  recommended: string[]
  next: string | null
  open: string | null
  basicOpen: boolean
  t: T
  start: (id: string) => void
  toggle: (id: string) => void
}
function Tutorial({
  lessons,
  folders,
  recommended,
  next,
  open,
  basicOpen,
  t,
  start,
  toggle,
}: Catalog) {
  const available = lessons.filter((l) => l.avail)
  const basic = lessons.filter((l) => l.group === 'basic'),
    detail = lessons.filter((l) => l.group === 'detail')
  const current = available.find((l) => l.id === next)
  const done = available.filter((l) => l.done).length
  const rec = basic.every((l) => l.done || !l.avail)
    ? recommended.flatMap((id) => lessons.filter((l) => l.id === id))
    : []
  const progress = t('tut.ui.21', { size: done, avail: available.length })
  const count = (list: Lesson[]) => {
    const active = list.filter((l) => l.avail)
    return active.length
      ? active.filter((l) => l.done).length + '/' + active.length
      : '🔒'
  }
  const lesson = (l: Lesson) => (
    <button
      type="button"
      key={l.id}
      data-lesson={l.id}
      disabled={!l.avail}
      onClick={() => start(l.id)}
      className={
        'save-select-item preset-card tut-card' +
        (l.done ? ' tut-card-done' : '') +
        (l.id === next ? ' tut-card-next' : '')
      }
    >
      <span className="preset-card-top">
        <span className="tut-card-no">{l.avail ? '#' + l.no : '🔒'}</span>
        <span className="save-select-item-name">{l.title}</span>
        {l.avail && !l.done && (
          <span
            className="tut-pending"
            role="img"
            aria-label={t('saveSelect.tut.pending')}
          />
        )}
      </span>
      {l.summary && (
        <span className="preset-card-desc">
          {l.avail ? l.summary : t('tut.ui.32', { locked: l.locked })}
        </span>
      )}
    </button>
  )
  function folder(
    id: string,
    title: string,
    list: Lesson[],
    expanded: boolean,
  ) {
    return (
      <div className={'tut-folder' + (expanded ? ' open' : '')} key={id}>
        <button
          type="button"
          className="tut-folder-head"
          data-folder={id}
          aria-expanded={expanded}
          onClick={() => toggle(id)}
        >
          <FolderIcon />
          <span className="tut-lesson-main">
            <span className="tut-lesson-title">{title}</span>
          </span>
          <span className="tut-folder-count">{count(list)}</span>
          <span className="tut-folder-mark" aria-hidden="true">
            ›
          </span>
        </button>
        {expanded && <div className="tut-folder-body">{list.map(lesson)}</div>}
      </div>
    )
  }
  const header = (key: string, n: string) => (
    <>
      <span className="save-select-col-title">
        {t('saveSelect.tut.' + key)}
      </span>
      {n && <span className="tut-col-count">{n}</span>}
      <span className="settings-label">
        {t('saveSelect.tut.' + key + 'Note')}
      </span>
    </>
  )
  if (!lessons.length)
    return (
      <div className="save-select-empty">{t('saveSelect.tut.loadFailed')}</div>
    )
  return (
    <>
      <div id="tutHero" className="tut-hero">
        <div className="tut-hero-main">
          <div className="tut-hero-text">
            <b>
              {!current
                ? t('tut.ui.22')
                : done
                  ? progress
                  : t('saveSelect.tut.first')}
            </b>
          </div>
          <div
            className="tut-menu-bar"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={available.length}
            aria-valuenow={done}
            aria-label={progress}
          >
            <span
              style={{
                width:
                  Math.round((done / Math.max(1, available.length)) * 100) +
                  '%',
              }}
            />
          </div>
        </div>
        {current && (
          <button
            className="tut-hero-go"
            type="button"
            onClick={() => start(current.id)}
          >
            <span className="tut-hero-go-label">
              {t(done ? 'tut.ui.31' : 'saveSelect.tut.start')}
            </span>
            <span className="tut-hero-go-title">
              #{current.no} {current.title}
            </span>
            <span aria-hidden="true">›</span>
          </button>
        )}
      </div>
      <div className="save-select-columns">
        <section className="save-select-col">
          <div className="tut-col-head" id="tutBasicHead">
            {rec.length ? header('rec', '') : header('basic', count(basic))}
          </div>
          <div className="save-select-list" id="tutBasicList">
            {rec.length ? (
              <>
                {rec.map(lesson)}
                {folder('basic', t('saveSelect.tut.again'), basic, basicOpen)}
              </>
            ) : (
              basic.map(lesson)
            )}
          </div>
        </section>
        <section className="save-select-col">
          <div className="tut-col-head" id="tutDetailHead">
            {header('detail', count(detail))}
          </div>
          <div className="save-select-list" id="tutDetailList">
            {folders.map((f) =>
              folder(
                f.id,
                f.title,
                detail.filter((l) => l.folder === f.id),
                open === f.id,
              ),
            )}
          </div>
        </section>
      </div>
    </>
  )
}
export const tutorialMenu = panel(Tutorial)
type Theme = {
  id?: string
  mode?: string
  mod?: string
  look: string
  active: boolean
  label: string
  note?: string
}
export const themeCards = panel(({ items }: { items: Theme[] }) => (
  <>
    {items.map((c) => (
      <button
        type="button"
        key={c.id || c.mod}
        className={'theme-card' + (c.active ? ' active' : '')}
        id={c.id}
        data-look={c.look}
        data-mode={c.mode}
        data-mod={c.mod}
        role="radio"
        aria-checked={c.active}
      >
        <span className="theme-mini" aria-hidden="true">
          <i className="tm-side">
            <b />
            <b />
            <b />
          </i>
          <i className="tm-main">
            <svg viewBox="0 0 60 32">
              <path
                className="tm-a"
                d="M4 30a26 26 0 0 1 17-24.4l4 11A14.5 14.5 0 0 0 15.5 30z"
              />
              <path
                className="tm-b"
                d="M23 4.9a26 26 0 0 1 33 25.1H44.500A14.5 14.5 0 0 0 27 15.800z"
              />
            </svg>
            <b />
            <b />
          </i>
        </span>
        <span className="theme-card-name">{c.label}</span>
        {c.note && <span className="theme-card-note">{c.note}</span>}
      </button>
    ))}
  </>
))
type Font = {
  id: string
  title: string
  css: string
  note: string
  del?: boolean
}
export const fontList = panel(
  ({
    items,
    selected,
    system,
    t,
  }: {
    items: Font[]
    selected: string
    system?: boolean
    t: T
  }) => (
    <>
      {!items.length && (
        <div className="mn-search-empty">{t('settings.searchEmpty')}</div>
      )}
      {items.map((f) => {
        const active = f.id === selected
        const font = (el: HTMLSpanElement | null) => {
          el?.style.setProperty('font-family', f.css, 'important')
        }
        const content = (
          <>
            <span className="font-name" ref={font}>
              {f.title}
            </span>
            <span className="font-note" ref={system ? font : undefined}>
              {f.note}
            </span>
          </>
        )
        return system ? (
          <button
            type="button"
            key={f.id}
            className="font-pick"
            data-sys={f.id}
            aria-current={active || undefined}
          >
            {content}
          </button>
        ) : (
          <div key={f.id} className={'font-row' + (active ? ' active' : '')}>
            <button
              type="button"
              className="font-pick"
              role="radio"
              aria-checked={active}
              data-font={f.id}
            >
              <span className="font-dot" />
              {content}
            </button>
            {f.del && (
              <button
                type="button"
                className="font-del"
                data-ic=""
                data-del={f.id}
                title={t('common.delete')}
                aria-label={t('common.delete')}
              >
                🗑
              </button>
            )}
          </div>
        )
      })}
    </>
  ),
)

type HomeActions = {
  desktop: boolean
  start: () => void
  tutorial: () => void
  settings: () => void
  quit: () => void
  roadmap: () => void
  language: (event: MouseEvent) => void
  importPack: (input: HTMLInputElement) => void
}
export const homeMenu = panel((m: HomeActions) => (
  <>
    <a
      href="#"
      className="home-menu-item home-menu-primary"
      onClick={(e) => {
        e.preventDefault()
        m.start()
      }}
    >
      <span className="home-menu-icon" aria-hidden="true">
        <svg data-px="play" viewBox="0 0 24 24" width="22" height="22">
          <path d="M8 5.5v13l10.5-6.5z" fill="currentColor" />
        </svg>
      </span>
      <span className="home-menu-text">
        <span className="home-menu-label" data-i18n="home.menu.start">
          시작하기
        </span>
        <span className="home-menu-desc" data-i18n="home.menu.startDesc">
          새 게임 · 이어하기 · 시나리오
        </span>
      </span>
      <span className="home-menu-chev" aria-hidden="true">
        ›
      </span>
    </a>

    <div className="home-menu-row">
      <button
        type="button"
        className="home-menu-item"
        id="homeTutorialBtn"
        onClick={m.tutorial}
      >
        <span className="home-menu-icon" aria-hidden="true">
          <svg
            data-px="cap"
            viewBox="0 0 24 24"
            width="22"
            height="22"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M2.5 9 12 4.500 21.500 9 12 13.500z" />
            <path d="M6.500 11v5c1.500 1.500 3.400 2.200 5.500 2.200s4-.7 5.500-2.200v-5M21.500 9v5.500" />
          </svg>
        </span>
        <span className="home-menu-text">
          <span className="home-menu-label" data-i18n="home.menu.tutorial">
            튜토리얼
          </span>
          <span className="home-menu-desc" data-i18n="home.menu.tutorialDesc">
            처음이라면 여기부터
          </span>
        </span>
        <span className="home-menu-chev" aria-hidden="true">
          ›
        </span>
      </button>
      <a
        href="maker.html"
        className="home-lang-btn home-side-btn"
        id="homeMakerHub"
        data-i18n-title="home.menu.makerDesc"
        title="맵 · 시나리오 · 챌린지 제작물 만들기와 관리"
      >
        <svg
          data-px="grid"
          viewBox="0 0 24 24"
          width="22"
          height="22"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z" />
        </svg>
        <span className="home-lang-code" data-i18n="home.menu.maker">
          만들기
        </span>
      </a>
    </div>
    <div className="home-menu-row">
      <button
        type="button"
        className="home-menu-item"
        id="homeSettingsBtn"
        onClick={m.settings}
      >
        <span className="home-menu-icon" aria-hidden="true">
          <svg
            data-px="gear"
            viewBox="0 0 24 24"
            width="22"
            height="22"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
          </svg>
        </span>
        <span className="home-menu-text">
          <span className="home-menu-label" data-i18n="home.menu.settings">
            설정
          </span>
          <span className="home-menu-desc" data-i18n="home.menu.settingsDesc">
            화면 · 테마
          </span>
        </span>
        <span className="home-menu-chev" aria-hidden="true">
          ›
        </span>
      </button>

      <button
        type="button"
        className="home-lang-btn"
        id="homeLangBtn"
        onClick={(e) => m.language(e.nativeEvent)}
        data-i18n-title="home.lang"
        title="언어"
        aria-haspopup="true"
        aria-expanded="false"
      >
        <svg
          data-px="globe"
          viewBox="0 0 24 24"
          width="22"
          height="22"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="9" />
          <path d="M3 12h18M12 3c2.6 2.6 3.9 5.6 3.9 9s-1.3 6.4-3.9 9c-2.6-2.6-3.9-5.6-3.9-9S9.4 5.6 12 3z" />
        </svg>
        <span className="home-lang-code" id="homeLangCode"></span>
      </button>
      <div
        className="home-lang-menu"
        id="homeLangMenu"
        style={{ display: 'none' }}
        role="menu"
      ></div>
      <input
        type="file"
        id="langPackFileInput"
        accept=".json,application/json"
        style={{
          position: 'absolute',
          width: 1,
          height: 1,
          opacity: 0,
          overflow: 'hidden',
        }}
        onChange={(e) => m.importPack(e.currentTarget)}
      />
    </div>

    <div className="home-menu-row" id="homeLastRow">
      <button
        type="button"
        className="home-menu-item"
        id="homeQuitBtn"
        onClick={m.quit}
        hidden={!m.desktop}
      >
        <span className="home-menu-icon" aria-hidden="true">
          <svg
            data-px="power"
            viewBox="0 0 24 24"
            width="22"
            height="22"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M12 3.500v8" />
            <path d="M7.200 6.300a7.500 7.500 0 1 0 9.600 0" />
          </svg>
        </span>
        <span className="home-menu-text">
          <span className="home-menu-label" data-i18n="home.menu.quit">
            종료
          </span>
          <span className="home-menu-desc" data-i18n="home.menu.quitDesc">
            게임 끝내기
          </span>
        </span>
        <span className="home-menu-chev" aria-hidden="true">
          ›
        </span>
      </button>
      <button
        type="button"
        className="home-lang-btn home-side-btn"
        id="homeRoadmapSide"
        onClick={m.roadmap}
        data-i18n-title="home.menu.roadmapDesc"
        title="앞으로의 계획과 바뀐 점"
        hidden={!m.desktop}
      >
        <svg
          data-px="flag"
          viewBox="0 0 24 24"
          width="22"
          height="22"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M5 21V4" />
          <path d="M5 4.500h13l-2.500 4 2.500 4H5" />
        </svg>
        <span className="home-lang-code" data-i18n="home.menu.roadmap">
          로드맵
        </span>
      </button>
      <button
        type="button"
        className="home-menu-item"
        id="homeRoadmapBtn"
        hidden={m.desktop}
        onClick={m.roadmap}
      >
        <span className="home-menu-icon" aria-hidden="true">
          <svg
            data-px="flag"
            viewBox="0 0 24 24"
            width="22"
            height="22"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M5 21V4" />
            <path d="M5 4.500h13l-2.500 4 2.500 4H5" />
          </svg>
        </span>
        <span className="home-menu-text">
          <span className="home-menu-label" data-i18n="home.menu.roadmap">
            로드맵
          </span>
          <span className="home-menu-desc" data-i18n="home.menu.roadmapDesc">
            앞으로의 계획과 바뀐 점
          </span>
        </span>
        <span className="home-menu-chev" aria-hidden="true">
          ›
        </span>
      </button>
    </div>
  </>
))

function FolderIcon() {
  return (
    <svg
      data-px="folder"
      className="tut-folder-icon"
      viewBox="0 0 20 16"
      width="20"
      height="16"
      aria-hidden="true"
    >
      <path
        d="M1.5 3A1.5 1.5 0 0 1 3 1.5h4.2l1.8 2h8A1.5 1.5 0 0 1 18.5 5v8A1.5 1.5 0 0 1 17 14.5H3A1.5 1.5 0 0 1 1.5 13Z"
        fill="currentColor"
        fillOpacity=".18"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
    </svg>
  )
}
export const tour = panel(
  ({
    t,
    toc,
    skip,
    prev,
    next,
  }: {
    t: T
    toc: () => void
    skip: () => void
    prev: () => void
    next: () => void
  }) => (
    <>
      <div className="tut-catcher"></div>
      <div className="tut-spot"></div>
      <div className="tut-bubble" role="dialog" aria-live="polite">
        <div className="tut-step">
          <span className="tut-lesson"></span>
          <span className="tut-count"></span>
        </div>
        <div className="tut-progress"></div>
        <div className="tut-title"></div>
        <div className="tut-text"></div>
        <div className="tut-menu"></div>
        <div className="tut-task">
          <span className="tut-task-icon"></span>
          <span className="tut-task-text"></span>
        </div>
        <div className="tut-actions">
          <button type="button" className="tut-toc" onClick={toc}>
            {t('tut.ui.1')}
          </button>
          <button type="button" className="tut-skip" onClick={skip}>
            {t('tut.ui.2')}
          </button>
          <span className="tut-spacer"></span>
          <button type="button" className="tut-prev" onClick={prev}>
            {t('tut.ui.3')}
          </button>
          <button type="button" className="tut-next" onClick={next}>
            {t('tut.ui.4')}
          </button>
        </div>
      </div>
    </>
  ),
)
type Course = Omit<Lesson, 'id' | 'locked'> & { id: number }
type Courses =
  | { visible: false }
  | {
      visible: true
      pct: number
      t: T
      tab: string
      info: Record<string, string[]>
      folders: Catalog['folders']
      open: string | null
      next: number
      resume: boolean
      start: (id: number) => void
      lessons: Course[]
      toggle: Catalog['toggle']
      select: (tab: string) => void
    }
export const courseList = panel((props: Courses) => {
  if (!props.visible) return null
  const {
    pct,
    t,
    tab,
    info,
    folders,
    open,
    next,
    resume,
    start,
    lessons,
    toggle,
    select,
  } = props
  const count = (list: Course[]) =>
    list.some((l) => l.avail)
      ? list.filter((l) => l.done).length +
        '/' +
        list.filter((l) => l.avail).length
      : '🔒'
  const group = (key: string) => lessons.filter((l) => l.group === key)
  const lesson = (l: Course) => (
    <button
      key={l.id}
      type="button"
      className={
        'tut-lesson-btn' +
        (!l.avail
          ? ' tut-lesson-locked'
          : l.done
            ? ' done'
            : l.id === next
              ? ' next'
              : '')
      }
      data-lesson={l.id}
      aria-disabled={!l.avail || undefined}
      title={!l.avail ? l.summary : undefined}
      onClick={l.avail ? () => start(l.id) : undefined}
    >
      <span className="tut-lesson-no">{l.avail ? '#' + l.no : '🔒'}</span>
      <span className="tut-lesson-main">
        <span className="tut-lesson-title">{l.title}</span>
        <span className="tut-lesson-sum">{l.summary}</span>
      </span>
      {!l.avail ? (
        <span className="tut-lesson-mark" />
      ) : (
        !l.done && (
          <span
            className="tut-pending"
            role="img"
            aria-label={t('saveSelect.tut.pending')}
          />
        )
      )}
    </button>
  )
  return (
    <>
      <div className="tut-menu-bar" aria-hidden="true">
        <span style={{ width: pct + '%' }} />
      </div>
      {resume && lessons[next] && (
        <button
          type="button"
          className="tut-continue"
          data-lesson={next}
          onClick={() => start(next)}
        >
          <span className="tut-continue-label">{t('tut.ui.31')}</span>
          <span className="tut-continue-title">
            #{lessons[next].no} {lessons[next].title}
          </span>
          <span className="tut-lesson-mark">›</span>
        </button>
      )}
      <div className="tut-tabs" role="tablist">
        {Object.keys(info).map((k) => (
          <button
            key={k}
            type="button"
            role="tab"
            className={'tut-tab' + (tab === k ? ' active' : '')}
            data-tab={k}
            aria-selected={tab === k}
            onClick={() => select(k)}
          >
            {info[k][0]}{' '}
            <span className="tut-tab-count">{count(group(k))}</span>
          </button>
        ))}
      </div>
      <div className="tut-tab-sub">{info[tab][1]}</div>
      {tab === 'basic' ? (
        <div className="tut-lesson-list tut-list-basic">
          {group(tab).map(lesson)}
        </div>
      ) : (
        <div className="tut-folders">
          {folders.map(({ id, title }) => {
            const list = group(tab).filter((l) => l.folder === id)
            return (
              <div
                key={id}
                className={'tut-folder' + (open === id ? ' open' : '')}
              >
                <button
                  type="button"
                  className="tut-folder-head"
                  data-folder={id}
                  aria-expanded={open === id}
                  onClick={() => toggle(id)}
                >
                  <FolderIcon />
                  <span className="tut-lesson-main">
                    <span className="tut-lesson-title">{title}</span>
                  </span>
                  <span className="tut-folder-count">{count(list)}</span>
                  <span className="tut-folder-mark" aria-hidden="true">
                    ›
                  </span>
                </button>
                {open === id && (
                  <div className="tut-lesson-list tut-list-detail">
                    {list.map(lesson)}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </>
  )
})

type Credit = { name: string; work?: string[] }
type Preset = {
  title: string
  description?: string
  date?: string
  credits?: Credit[]
  badge?: string
  comingSoon?: boolean
  demoLocked?: boolean
  source?: string
}
function Description({ description = '', credits }: Preset) {
  const matches = (Array.isArray(credits) ? credits : [])
    .flatMap((c, i) => {
      const pos = c?.name ? description.indexOf(c.name) : -1
      return pos < 0 ? [] : [{ pos, i, name: c.name }]
    })
    .sort((a, b) => a.pos - b.pos)
  let at = 0
  const pieces: React.ReactNode[] = []
  for (const { pos, i, name } of matches) {
    if (pos < at) continue
    pieces.push(
      description.slice(at, pos),
      <span
        className="preset-credit"
        tabIndex={0}
        data-preset-credit={i}
        key={i}
      >
        {name}
      </span>,
    )
    at = pos + name.length
  }
  return (
    <span className="preset-card-desc">
      {pieces}
      {description.slice(at)}
    </span>
  )
}
export const presetCredits = panel(({ name, work = [] }: Credit) => (
  <>
    <div className="preset-credit-tip-name">{name}</div>
    <ul>
      {work.map((w, i) => (
        <li key={i}>{w}</li>
      ))}
    </ul>
  </>
))
export const presetList = panel(
  ({
    items,
    start,
    t,
  }: {
    items: Preset[] | null
    start: (index: number) => void
    t: T
  }) =>
    !items?.length ? (
      <div className="save-select-empty">
        {t(items ? 'saveSelect.presets.empty' : 'common.loading')}
      </div>
    ) : (
      <>
        {items.map((p, i) => {
          const badge =
            p.badge === 'new' || p.badge === 'updated' ? p.badge : null
          return (
            <button
              key={i}
              type="button"
              className={
                'save-select-item preset-card' +
                (badge ? ' preset-card-' + badge : '') +
                (p.comingSoon ? ' preset-card-soon' : '')
              }
              disabled={p.comingSoon}
              onClick={() => start(i)}
            >
              <span className="preset-card-top">
                <span className="save-select-item-name">{p.title}</span>
                {badge && (
                  <span className={'preset-badge preset-badge-' + badge}>
                    {t(
                      badge === 'new'
                        ? 'saveSelect.badge.new'
                        : 'saveSelect.badge.updated',
                    )}
                  </span>
                )}
                {p.comingSoon && (
                  <span className="preset-badge preset-badge-soon">
                    {t(
                      p.demoLocked
                        ? 'saveSelect.badge.fullOnly'
                        : 'saveSelect.badge.soon',
                    )}
                  </span>
                )}
                {p.source && (
                  <span className="preset-badge preset-badge-soon">
                    {t(
                      p.source === 'workshop'
                        ? 'common.source.workshop'
                        : 'common.source.mods',
                    )}
                  </span>
                )}
              </span>
              {(p.description || p.date) && (
                <span className="preset-card-bottom">
                  {p.description && <Description {...p} />}
                  {p.date && <span className="preset-card-date">{p.date}</span>}
                </span>
              )}
            </button>
          )
        })}
      </>
    ),
)
type HomeLanguages = {
  items: {
    code: string
    name: string
    installed?: boolean
    external?: string
  }[]
  cur: string
  t: T
  pick: (id: string) => void
  remove: (event: React.MouseEvent, id: string) => void
  load: () => void
  download?: (code: string) => void
  join: () => void
  mods?: () => void
}
export const homeLanguages = panel(
  ({
    items,
    cur,
    t,
    pick,
    remove,
    load,
    download,
    join,
    mods,
  }: HomeLanguages) => (
    <>
      {items.map((l) => (
        <button
          type="button"
          key={l.code}
          className={'home-lang-item' + (l.code === cur ? ' active' : '')}
          role="menuitemradio"
          aria-checked={l.code === cur}
          onClick={() => pick(l.code)}
        >
          <span>{l.name}</span>
          {l.code === cur && <span className="home-lang-check">✓</span>}
          {l.installed && (
            <span
              data-ic=""
              className="home-lang-remove"
              role="button"
              title={t('home.lang.remove')}
              onClick={(e) => remove(e, l.code)}
            >
              ✕
            </span>
          )}
          {l.external && (
            <span className="home-lang-src">
              {t(
                l.external === 'workshop'
                  ? 'common.source.workshop'
                  : 'common.source.mods',
              )}
            </span>
          )}
        </button>
      ))}
      <div className="home-lang-tools">
        <button type="button" className="home-lang-more" onClick={load}>
          {t('home.lang.import')}
        </button>
        {download &&
          ['kr', 'en'].map((code) => (
            <button
              type="button"
              key={code}
              className="home-lang-more"
              data-official-block=""
              onClick={() => download(code)}
            >
              {t(
                code === 'kr' ? 'home.lang.templateKr' : 'home.lang.templateEn',
              )}
            </button>
          ))}
        <button type="button" className="home-lang-more" onClick={join}>
          {t('credits.joinMenu')}
        </button>
        {mods && (
          <button type="button" className="home-lang-more" onClick={mods}>
            {t('home.lang.modsFolder')}
          </button>
        )}
      </div>
    </>
  ),
)
