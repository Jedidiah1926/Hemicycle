import { saveReport } from './recovery'
import { panel } from './panel'
export const crumbs = panel(
  ({ group, title }: { group: string; title: string }) => (
    <>
      <span className="mn-crumb">{group}</span>
      <span className="mn-crumb-sep">›</span>
      <h2 className="mn-crumb-current">{title}</h2>
    </>
  ),
)
type Override = {
  own: boolean
  badge: string
  resetLabel: string
  reset: () => void
}
function OverrideBadge(p: Override) {
  return p.own ? (
    <>
      <span className="set-badge">{p.badge}</span>
      <button type="button" className="set-reset" onClick={p.reset}>
        {p.resetLabel}
      </button>
    </>
  ) : null
}
export const overrideBadge = panel(OverrideBadge)
type Link = Override & {
  id: string
  name: string
  hint: string
  enabled: boolean
  toggle: () => void
}
type Depth = Override & {
  field: string
  name: string
  hint: string
  value: string
  choices: { id: string; label: string }[]
  select: (level: string) => void
}
export const playLinks = panel(
  ({
    items,
    depths,
    note,
    heading,
  }: {
    items: Link[]
    depths: Depth[]
    note: string
    heading: string
  }) => (
    <>
      <div className="set-card" id="simulationDepth">
        {depths.map((d) => (
          <div className="set-row" key={d.field}>
            <div className="set-text">
              <div className="set-name">
                {d.name}
                <OverrideBadge {...d} />
              </div>
              <div className="set-desc">{d.hint}</div>
            </div>
            <div className="set-ctl">
              <div className="set-seg" role="group" aria-label={d.name}>
                {d.choices.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    data-depth={d.field}
                    data-level={c.id}
                    className={d.value === c.id ? 'active' : ''}
                    aria-pressed={d.value === c.id}
                    onClick={() => d.select(c.id)}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ))}
      </div>
      <p className="set-desc">{note}</p>
      <h3 className="set-card-title" style={{ marginTop: 24 }}>
        {heading}
      </h3>
      <div className="set-card">
        {items.map((item) => (
          <div className="set-row" key={item.id}>
            <div className="set-text">
              <div className="set-name">
                {item.name}
                <OverrideBadge {...item} />
              </div>
              <div className="set-desc">{item.hint}</div>
            </div>
            <div className="set-ctl">
              <button
                type="button"
                className="set-switch"
                id={'link_' + item.id}
                role="switch"
                aria-label={item.name}
                aria-checked={item.enabled}
                onClick={item.toggle}
              >
                <i />
              </button>
            </div>
          </div>
        ))}
      </div>
    </>
  ),
)
export const choices = panel(
  ({
    items,
  }: {
    items: { value: string | number; label: string; disabled?: boolean }[]
  }) => (
    <>
      {items.map((o) => (
        <option key={o.value} value={o.value} disabled={o.disabled}>
          {o.label}
        </option>
      ))}
    </>
  ),
)

type SettingsShell = {
  actions: Record<string, (field: HTMLElement) => void>
  submit: React.FormEventHandler<HTMLFormElement>
}
type SwitchItem = {
  id: string
  name: string
  note: string
  desc?: string
  on: boolean
  locked?: boolean
  problems: string[]
}
/** 이름 · 설명 · 켜고 끄는 스위치가 있는 목록. 켜지지 못한 이유를 아래에 적는다. */
export const switchList = panel(
  ({
    items,
    empty,
    change,
    apply,
  }: {
    items: SwitchItem[]
    empty: string
    change: (id: string, on: boolean) => void
    apply?: { note: string; label: string; run: () => void }
  }) => (
    <>
      <div className="set-card">
        {items.map((m) => (
          <div className="set-row" key={m.id} data-id={m.id}>
            <div className="set-text">
              <div className="set-name">{m.name}</div>
              <div className="set-desc">{m.note}</div>
              {m.desc && <div className="set-desc">{m.desc}</div>}
              {m.problems.map((text) => (
                <div className="set-desc is-error" key={text}>
                  {text}
                </div>
              ))}
            </div>
            <div className="set-ctl">
              <button
                type="button"
                className="set-switch"
                role="switch"
                aria-label={m.name}
                aria-checked={m.on}
                disabled={m.locked}
                onClick={() => change(m.id, !m.on)}
              >
                <i />
              </button>
            </div>
          </div>
        ))}
        {!items.length && (
          <div className="set-row">
            <div className="set-desc">{empty}</div>
          </div>
        )}
      </div>
      {apply && (
        <div className="set-actions" role="status">
          <span className="set-desc">{apply.note}</span>
          <button
            type="button"
            className="set-btn primary"
            onClick={apply.run}
          >
            {apply.label}
          </button>
        </div>
      )}
    </>
  ),
)
/** 읽지 못했거나 일부만 쓴 모드 파일. where: 어느 파일, text: 까닭과 할 일 */
export const problemList = panel(
  ({
    title,
    hint,
    items,
  }: {
    title: string
    hint: string
    items: { text: string; error: boolean }[]
  }) =>
    items.length ? (
      <>
        <h3 className="set-card-title">{title}</h3>
        <div className="set-card">
          <div className="set-row">
            <div className="set-text">
              <div className="set-desc">{hint}</div>
              {items.map((x, i) => (
                <div
                  className={'set-desc compat-problem' + (x.error ? ' is-error' : '')}
                  key={i}
                >
                  {x.text}
                </div>
              ))}
            </div>
          </div>
        </div>
      </>
    ) : null,
)
export const settingsShell = panel(({ actions, submit }: SettingsShell) => {
  // Range previews use input, persistence follows the native change event.
  const commit = (key: string) => (field: HTMLElement | null) => {
    if (!field) return
    const apply = () => actions[key](field)
    field.addEventListener('change', apply)
    return () => field.removeEventListener('change', apply)
  }
  return (
    <>
      <nav
        className="side-nav"
        id="settingsNav"
        data-i18n-aria-label="settings.nav"
        aria-label="설정 분류"
      >
        <div className="mn-panel">
          <div className="mn-search">
            <svg
              data-px="search"
              className="mn-search-icon"
              viewBox="0 0 16 16"
              width="14"
              height="14"
              aria-hidden="true"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
            >
              <circle cx="7" cy="7" r="4.5" />
              <path d="m10.5 10.5 3 3" />
            </svg>
            <input
              type="search"
              id="settingsSearch"
              autoComplete="off"
              spellCheck="false"
              data-i18n-placeholder="settings.search"
              placeholder="설정 찾기"
              data-i18n-aria-label="settings.search"
              aria-label="설정 찾기"
            />
            <div
              className="mn-search-results"
              id="settingsSearchResults"
              hidden
            ></div>
          </div>
          <div className="mn-groups">
            <section className="mn-group" data-tone="info">
              <button type="button" className="mn-group-head">
                <span className="mn-icon" aria-hidden="true">
                  🖥
                </span>
                <span className="mn-label" data-i18n="settings.group.look">
                  화면
                </span>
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
              </button>
              <div className="mn-items">
                <button type="button" className="mn-item" data-section="theme">
                  <span className="mn-text" data-i18n="settings.theme">
                    테마
                  </span>
                </button>
                <button type="button" className="mn-item" data-section="font">
                  <span className="mn-text" data-i18n="settings.font">
                    폰트
                  </span>
                </button>
                <button
                  type="button"
                  className="mn-item"
                  data-section="display"
                >
                  <span className="mn-text" data-i18n="settings.window">
                    창 · 해상도
                  </span>
                </button>
              </div>
            </section>
            <section className="mn-group" data-tone="purple">
              <button type="button" className="mn-group-head">
                <span className="mn-icon" aria-hidden="true">
                  🎬
                </span>
                <span className="mn-label" data-i18n="settings.group.play">
                  게임
                </span>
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
              </button>
              <div className="mn-items">
                <button type="button" className="mn-item" data-section="play">
                  <span className="mn-text" data-i18n="settings.play">
                    진행 · 연출
                  </span>
                </button>
                <button type="button" className="mn-item" data-section="save">
                  <span className="mn-text" data-i18n="settings.save">
                    저장
                  </span>
                </button>
              </div>
            </section>
            <section className="mn-group" data-tone="gold">
              <button type="button" className="mn-group-head">
                <span className="mn-icon" aria-hidden="true">
                  ⚙
                </span>
                <span className="mn-label" data-i18n="settings.group.system">
                  시스템
                </span>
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
              </button>
              <div className="mn-items">
                <button type="button" className="mn-item" data-section="lang">
                  <span className="mn-text" data-i18n="settings.lang">
                    언어
                  </span>
                </button>
                <button
                  type="button"
                  className="mn-item"
                  data-section="mods"
                  id="navMods"
                  hidden
                >
                  <span className="mn-text" data-i18n="settings.mods">
                    모드
                  </span>
                </button>
                <button
                  type="button"
                  className="mn-item"
                  data-section="dlc"
                  id="navDlc"
                  hidden
                >
                  <span className="mn-text" data-i18n="settings.dlc">
                    DLC
                  </span>
                </button>
                <button
                  type="button"
                  className="mn-item"
                  data-section="update"
                  id="navUpdate"
                  hidden
                >
                  <span className="mn-text" data-i18n="settings.update">
                    업데이트
                  </span>
                </button>
                <button type="button" className="mn-item" data-section="dev">
                  <span className="mn-text" data-i18n="settings.dev">
                    개발자 · 디버그
                  </span>
                </button>
              </div>
            </section>
          </div>
          <a href="index.html" className="set-back" data-i18n="settings.back">
            ← 메인으로
          </a>
        </div>
      </nav>
      <main className="set-main">
        <div className="set-crumbs" id="setCrumbs"></div>
        <div className="set-panel" id="setPanel">
          <section className="set-section" data-section="theme">
            <div
              className="theme-cards"
              id="themeCards"
              role="radiogroup"
              data-i18n-aria-label="settings.theme.mode"
              aria-label="테마 고르기"
            ></div>
            <div className="set-block" id="themeModGroup" hidden>
              <h3 className="set-card-title" data-i18n="settings.theme.mods">
                모드 테마
              </h3>
              <div
                className="theme-cards"
                id="themeModList"
                role="radiogroup"
              ></div>
            </div>
            <div className="set-block" id="themeNeonGroup">
              <h3
                className="set-card-title"
                data-i18n="settings.theme.neonOnly"
              >
                네온 테마
              </h3>
              <div className="set-card">
                <div className="set-row">
                  <div className="set-text">
                    <div className="set-name" data-i18n="settings.theme.color">
                      강조 색
                    </div>
                    <div
                      className="set-desc"
                      data-i18n="settings.theme.colorHint"
                    >
                      테두리 · 글자 · 마우스 커서의 색입니다
                    </div>
                  </div>
                  <div className="set-ctl">
                    <input
                      type="color"
                      id="themeColorInput"
                      ref={commit('onThemeColorChange')}
                      data-i18n-aria-label="settings.theme.color"
                      aria-label="강조 색"
                    />
                    <input
                      type="text"
                      className="set-input set-hex"
                      id="themeColorHexInput"
                      maxLength={7}
                      placeholder="#00ffff"
                      spellCheck="false"
                      ref={commit('onThemeColorHexChange')}
                      data-i18n-aria-label="settings.theme.color"
                      aria-label="강조 색"
                    />
                    <button
                      type="button"
                      className="set-btn"
                      id="themeColorResetBtn"
                      onClick={(e) =>
                        actions['onThemeColorReset'](e.currentTarget)
                      }
                      data-i18n="settings.theme.colorReset"
                    >
                      기본값
                    </button>
                  </div>
                </div>
                <div className="set-row">
                  <div className="set-text">
                    <div
                      className="set-name"
                      data-i18n="settings.display.tooltip"
                    >
                      말풍선 색
                    </div>
                    <div
                      className="set-desc"
                      data-i18n="settings.display.tipHint"
                    >
                      회색 버튼 · 글자에 마우스를 올렸을 때 뜨는 말풍선입니다.
                      색이 있는 버튼의 말풍선은 그 버튼 색을 따릅니다
                    </div>
                  </div>
                  <div className="set-ctl">
                    <div className="set-seg" role="group">
                      <button
                        type="button"
                        id="tipGrayNeon"
                        onClick={(e) =>
                          actions['selectTipGray-neon'](e.currentTarget)
                        }
                        data-i18n="settings.display.tipNeon"
                      >
                        강조 색
                      </button>
                      <button
                        type="button"
                        id="tipGrayGray"
                        onClick={(e) =>
                          actions['selectTipGray-gray'](e.currentTarget)
                        }
                        data-i18n="settings.display.tipGray"
                      >
                        회색
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
            <div className="set-block">
              <div className="set-card">
                <div className="set-row">
                  <div className="set-text">
                    <div
                      className="set-name"
                      data-i18n="settings.theme.template"
                    >
                      테마 만들기
                    </div>
                    <div
                      className="set-desc"
                      data-i18n="settings.theme.templateHint"
                    >
                      지금 테마의 색이 채워진 파일을 받아 이름과 색을 바꾼 뒤,
                      새 폴더에 담아 모드 폴더에 넣으면 "모드 테마"에 나타납니다
                    </div>
                  </div>
                  <div className="set-ctl">
                    <button
                      type="button"
                      className="set-btn"
                      onClick={(e) =>
                        actions['downloadThemeTemplate'](e.currentTarget)
                      }
                      data-i18n="settings.theme.templateBtn"
                    >
                      템플릿 받기
                    </button>
                    <button
                      type="button"
                      className="set-btn"
                      data-desktop=""
                      onClick={(e) => actions['openMods'](e.currentTarget)}
                      data-i18n="home.lang.modsFolder"
                    >
                      모드 폴더 열기
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </section>

          <section className="set-section" data-section="font">
            <div className="font-top">
              <div className="set-seg" role="group">
                <button
                  type="button"
                  id="fontForModern"
                  onClick={(e) =>
                    actions['pickFontFamily-modern'](e.currentTarget)
                  }
                  data-i18n="settings.font.modern"
                >
                  라이트 · 다크
                </button>
                <button
                  type="button"
                  id="fontForNeon"
                  onClick={(e) =>
                    actions['pickFontFamily-neon'](e.currentTarget)
                  }
                  data-i18n="settings.font.neon"
                >
                  네온
                </button>
              </div>
              <div className="set-desc" data-i18n="settings.font.desc">
                라이트 · 다크와 네온의 폰트를 따로 고릅니다
              </div>
            </div>
            <div className="font-preview" id="fontPreview" aria-hidden="true">
              <b id="fontPreviewName"></b>
              <p data-i18n="settings.font.sample">
                제22대 국회 재적 300석, 과반 151석
              </p>
              <small>Hemicycle ABCabc 0123456789</small>
            </div>
            <div className="set-block" id="fontAdjustGroup">
              <div className="set-card">
                <div className="set-row">
                  <div className="set-text">
                    <div className="set-name" data-i18n="settings.font.size">
                      글자 크기
                    </div>
                    <div
                      className="set-desc"
                      data-i18n="settings.font.sizeHint"
                    >
                      화면의 글자를 키우거나 줄입니다. 폰트를 바꾸면 그 폰트의
                      기본 크기로 돌아갑니다
                    </div>
                  </div>
                  <div className="set-ctl">
                    <input
                      type="range"
                      id="fontAdjust"
                      min="80"
                      max="130"
                      step="1"
                      onInput={(e) =>
                        actions['previewFontAdjust'](e.currentTarget)
                      }
                      ref={commit('commitFontAdjust')}
                      data-i18n-aria-label="settings.font.size"
                      aria-label="글자 크기"
                    />
                    <output className="set-num" id="fontAdjustNum">
                      100%
                    </output>
                    <button
                      type="button"
                      className="set-btn"
                      id="fontAdjustReset"
                      onClick={(e) =>
                        actions['resetFontAdjust'](e.currentTarget)
                      }
                      data-i18n="settings.font.sizeReset"
                    >
                      기본 크기
                    </button>
                  </div>
                </div>
              </div>
            </div>
            <div className="set-block">
              <h3 className="set-card-title" data-i18n="settings.font.list">
                폰트 고르기
              </h3>
              <div
                className="set-card font-list"
                id="fontList"
                role="radiogroup"
              ></div>
            </div>
            <div className="set-block">
              <h3 className="set-card-title" data-i18n="settings.font.add">
                폰트 더하기
              </h3>
              <div className="set-card">
                <div className="set-row">
                  <div className="set-text">
                    <div className="set-name" data-i18n="settings.font.file">
                      폰트 파일 넣기
                    </div>
                    <div
                      className="set-desc"
                      id="fontFileMsg"
                      data-i18n="settings.font.fileHint"
                    >
                      .ttf · .otf · .woff · .woff2 — 굵기별 파일은 한꺼번에
                      고르면 하나로 묶입니다
                    </div>
                  </div>
                  <div className="set-ctl">
                    <button
                      type="button"
                      className="set-btn"
                      id="fontImportBtn"
                      onClick={(e) => actions['importFont'](e.currentTarget)}
                      data-i18n="settings.font.fileBtn"
                    >
                      파일 고르기…
                    </button>
                  </div>
                </div>
                <div className="set-row">
                  <div className="set-text">
                    <div className="set-name" data-i18n="settings.font.system">
                      PC에 깔린 폰트
                    </div>
                    <div
                      className="set-desc"
                      id="fontSystemMsg"
                      data-i18n="settings.font.systemHint"
                    >
                      이 컴퓨터에 설치된 폰트를 그대로 씁니다
                    </div>
                  </div>
                  <div className="set-ctl">
                    <button
                      type="button"
                      className="set-btn"
                      id="fontSystemBtn"
                      onClick={(e) =>
                        actions['showSystemFonts'](e.currentTarget)
                      }
                      data-i18n="settings.font.systemBtn"
                    >
                      목록에서 고르기…
                    </button>
                  </div>
                </div>
                <div className="font-system" id="fontSystemBox" hidden>
                  <input
                    type="search"
                    className="set-input"
                    id="fontSystemSearch"
                    data-i18n-placeholder="settings.font.search"
                    placeholder="폰트 이름 찾기"
                    onInput={(e) =>
                      actions['renderSystemFonts'](e.currentTarget)
                    }
                  />
                  <div className="font-list" id="fontSystemList"></div>
                </div>
                <div className="set-row">
                  <div className="set-text">
                    <div
                      className="set-name"
                      data-i18n="settings.font.workshop"
                    >
                      창작마당 폰트
                    </div>
                    <div
                      className="set-desc"
                      data-i18n="settings.font.workshopHint"
                    >
                      구독한 폰트는 위 목록에 바로 나옵니다. 직접 넣은 폰트의
                      폴더는 그대로 창작마당에 올릴 수 있습니다 (다시 배포해도
                      되는 폰트만)
                    </div>
                  </div>
                  <div className="set-ctl">
                    <button
                      type="button"
                      className="set-btn"
                      data-desktop=""
                      onClick={(e) => actions['openMods'](e.currentTarget)}
                      data-i18n="home.lang.modsFolder"
                    >
                      모드 폴더 열기
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </section>

          <section className="set-section" data-section="display">
            <div className="set-block">
              <div className="set-card">
                <div className="set-row">
                  <div className="set-text">
                    <div
                      className="set-name"
                      data-i18n="settings.display.window"
                    >
                      창 표시
                    </div>
                    <div
                      className="set-desc"
                      id="displayModeHint"
                      data-i18n="settings.display.f11"
                    >
                      F11 키로 전체 화면과 창 모드를 오갈 수 있습니다
                    </div>
                  </div>
                  <div className="set-ctl">
                    <div className="set-seg" role="group">
                      <button
                        type="button"
                        id="displayModeBtnWindowed"
                        onClick={(e) =>
                          actions['selectDisplayMode-windowed'](e.currentTarget)
                        }
                        data-i18n="settings.display.windowed"
                      >
                        창 모드
                      </button>
                      <button
                        type="button"
                        id="displayModeBtnFullscreen"
                        onClick={(e) =>
                          actions['selectDisplayMode-fullscreen'](
                            e.currentTarget,
                          )
                        }
                        data-i18n="settings.display.fullscreen"
                      >
                        전체 화면
                      </button>
                      <button
                        type="button"
                        id="displayModeBtnBorderless"
                        onClick={(e) =>
                          actions['selectDisplayMode-borderless'](
                            e.currentTarget,
                          )
                        }
                        data-i18n="settings.display.borderless"
                      >
                        테두리 없음
                      </button>
                    </div>
                  </div>
                </div>
                <div className="set-row">
                  <div className="set-text">
                    <div
                      className="set-name"
                      data-i18n="settings.display.resolution"
                    >
                      해상도
                    </div>
                    <div className="set-desc" id="resolutionHint"></div>
                  </div>
                  <div className="set-ctl">
                    <select
                      id="resolutionSelect"
                      className="set-input"
                      ref={commit('selectResolution')}
                      data-i18n-aria-label="settings.display.resolution"
                      aria-label="해상도"
                    ></select>
                  </div>
                </div>
                <div className="set-row" id="zoomRow" hidden>
                  <div className="set-text">
                    <div className="set-name" data-i18n="settings.display.zoom">
                      화면 배율
                    </div>
                    <div
                      className="set-desc"
                      data-i18n="settings.display.zoomHint"
                    >
                      글자와 버튼을 모두 키우거나 줄입니다 (Ctrl + · Ctrl − ·
                      Ctrl 0)
                    </div>
                  </div>
                  <div className="set-ctl">
                    <div className="set-step">
                      <button
                        data-ic=""
                        type="button"
                        onClick={(e) => actions['stepZoom--1'](e.currentTarget)}
                        data-i18n-aria-label="settings.display.zoomOut"
                        aria-label="작게"
                      >
                        ➖
                      </button>
                      <output id="zoomValue">100%</output>
                      <button
                        data-ic=""
                        type="button"
                        onClick={(e) => actions['stepZoom-1'](e.currentTarget)}
                        data-i18n-aria-label="settings.display.zoomIn"
                        aria-label="크게"
                      >
                        ➕
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>

          <section className="set-section" data-section="play">
            <div className="set-block" id="playScopeBlock" hidden>
              <div
                className="set-seg"
                id="playScope"
                role="group"
                data-i18n-aria-label="settings.scope"
                aria-label="어디에 쓸지"
              >
                <button
                  type="button"
                  id="playScopeGame"
                  onClick={(e) => actions['setPlayScope-game'](e.currentTarget)}
                  data-i18n="settings.scope.game"
                >
                  이 게임
                </button>
                <button
                  type="button"
                  id="playScopeBase"
                  onClick={(e) => actions['setPlayScope-base'](e.currentTarget)}
                  data-i18n="settings.scope.base"
                >
                  모든 게임의 기본값
                </button>
              </div>
              <div className="set-scope-hint" id="playScopeHint"></div>
            </div>
            <div className="set-block">
              <h3 className="set-card-title" data-i18n="settings.play.time">
                진행
              </h3>
              <div className="set-card">
                <div className="set-row">
                  <div className="set-text">
                    <div className="set-name">
                      <span data-i18n="settings.etc.timeMode">진행 방식</span>
                      <span data-own="time"></span>
                    </div>
                    <div
                      className="set-desc"
                      data-i18n="settings.etc.timeModeHint"
                    >
                      턴제는 날짜 줄의 버튼으로 날짜를 넘기고, 실시간은 진행 ·
                      일시정지(Space)와 1~5단계 속도로 흐릅니다. 시나리오는
                      제작자가 정한 방식을 따릅니다
                    </div>
                  </div>
                  <div className="set-ctl">
                    <div className="set-seg" id="timeModeGroup" role="group">
                      <button
                        type="button"
                        id="timeModeTurnBtn"
                        onClick={(e) =>
                          actions['pickPlay-time-turn'](e.currentTarget)
                        }
                        data-i18n="settings.etc.turn"
                      >
                        턴제
                      </button>
                      <button
                        type="button"
                        id="timeModeRealtimeBtn"
                        onClick={(e) =>
                          actions['pickPlay-time-realtime'](e.currentTarget)
                        }
                        data-i18n="settings.etc.realtime"
                      >
                        실시간
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="set-block" id="menuModeBlock" hidden>
              <h3 className="set-card-title" data-i18n="settings.play.menu">
                메뉴
              </h3>
              <div className="set-card">
                <div className="set-row">
                  <div className="set-text">
                    <div className="set-name" data-i18n="sim.sidenav.mode">
                      메뉴 보기
                    </div>
                    <div
                      className="set-desc"
                      data-i18n="settings.play.menuHint"
                    >
                      간단은 자주 쓰는 화면만 보입니다. 숨긴 기능도 그대로
                      작동하고 기능 검색으로 열 수 있습니다
                    </div>
                  </div>
                  <div className="set-ctl">
                    <div className="set-seg" role="group">
                      <button
                        type="button"
                        id="menuModeSimple"
                        onClick={(e) =>
                          actions['pickMenuMode-simple'](e.currentTarget)
                        }
                        data-i18n="sim.sidenav.modeSimple"
                      >
                        간단
                      </button>
                      <button
                        type="button"
                        id="menuModeFull"
                        onClick={(e) =>
                          actions['pickMenuMode-full'](e.currentTarget)
                        }
                        data-i18n="sim.sidenav.modeFull"
                      >
                        전체
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
            <div className="set-block">
              <h3 className="set-card-title" data-i18n="settings.play.show">
                연출 · 표시
              </h3>
              <div className="set-card">
                <div className="set-row">
                  <div className="set-text">
                    <div className="set-name">
                      <span data-i18n="settings.display.vote">표결 연출</span>
                      <span data-own="vote"></span>
                    </div>
                    <div
                      className="set-desc"
                      data-i18n="settings.display.voteHint"
                    >
                      한 명씩 투표: 예정 표를 정해 두고 "표결 시작"을 누르면
                      의원들이 차례로 투표합니다. 바로 표시: 좌석에 찬성 · 반대
                      · 기권을 바로 찍습니다
                    </div>
                  </div>
                  <div className="set-ctl">
                    <div className="set-seg" role="group">
                      <button
                        type="button"
                        id="voteStyleNew"
                        onClick={(e) =>
                          actions['pickPlay-vote-new'](e.currentTarget)
                        }
                        data-i18n="settings.display.voteNew"
                      >
                        한 명씩 투표
                      </button>
                      <button
                        type="button"
                        id="voteStyleClassic"
                        onClick={(e) =>
                          actions['pickPlay-vote-classic'](e.currentTarget)
                        }
                        data-i18n="settings.display.voteClassic"
                      >
                        바로 표시
                      </button>
                    </div>
                  </div>
                </div>
                <div className="set-row">
                  <div className="set-text">
                    <div className="set-name">
                      <span data-i18n="settings.display.count">개표 연출</span>
                      <span data-own="count"></span>
                    </div>
                    <div
                      className="set-desc"
                      data-i18n="settings.display.countHint"
                    >
                      개표하는 동안 반원의 의석이 켜지는 순서입니다 (선거 ›
                      설정에서도 바꿀 수 있습니다)
                    </div>
                  </div>
                  <div className="set-ctl">
                    <div className="set-seg" role="group">
                      <button
                        type="button"
                        id="seatFillSeq"
                        onClick={(e) =>
                          actions['pickPlay-count-seq'](e.currentTarget)
                        }
                        data-i18n="settings.display.countSeq"
                      >
                        왼쪽부터
                      </button>
                      <button
                        type="button"
                        id="seatFillRandom"
                        onClick={(e) =>
                          actions['pickPlay-count-random'](e.currentTarget)
                        }
                        data-i18n="settings.display.countRandom"
                      >
                        무작위
                      </button>
                    </div>
                  </div>
                </div>
                <div className="set-row" data-base-only>
                  <div className="set-text">
                    <div className="set-name" data-i18n="settings.display.exec">
                      실행 버튼 보이기
                    </div>
                    <div
                      className="set-desc"
                      data-i18n="settings.display.execHint"
                    >
                      편집 패널 아래의 "PROTOCOL EXECUTE" 버튼입니다. 의석
                      화면은 저절로 다시 그려지고, 입력 칸 밖에서 Enter를 눌러도
                      다시 그립니다
                    </div>
                  </div>
                  <div className="set-ctl">
                    <button
                      type="button"
                      className="set-switch"
                      id="execSwitch"
                      role="switch"
                      aria-checked="false"
                      onClick={(e) =>
                        actions['selectExecButton'](e.currentTarget)
                      }
                    >
                      <i></i>
                    </button>
                  </div>
                </div>
                <div className="set-row" data-base-only>
                  <div className="set-text">
                    <div className="set-name" data-i18n="settings.display.snow">
                      연말의 눈
                    </div>
                    <div
                      className="set-desc"
                      data-i18n="settings.display.snowHint"
                    >
                      12월 24일부터 1월 1일까지 메인 화면에 눈이 내립니다
                    </div>
                  </div>
                  <div className="set-ctl">
                    <button
                      type="button"
                      className="set-switch"
                      id="snowSwitch"
                      role="switch"
                      aria-checked="false"
                      onClick={(e) => actions['selectSnow'](e.currentTarget)}
                    >
                      <i></i>
                    </button>
                  </div>
                </div>
              </div>
            </div>
            <div className="set-block" id="linkPrefGroup">
              <h3 className="set-card-title" data-i18n="depth.title">
                분야별 시뮬레이션 복잡도
              </h3>
              <div id="linkPrefList"></div>
            </div>
          </section>

          <section className="set-section" data-section="save">
            <div className="set-block">
              <div className="set-card">
                <div className="set-row">
                  <div className="set-text">
                    <div className="set-name" data-i18n="settings.save.auto">
                      자동 저장
                    </div>
                    <div
                      className="set-desc"
                      data-i18n="settings.save.autoHint"
                    >
                      열어 둔 세이브를 정한 간격마다 저장합니다
                    </div>
                  </div>
                  <div className="set-ctl">
                    <button
                      type="button"
                      className="set-switch"
                      id="autosaveSwitch"
                      role="switch"
                      aria-checked="false"
                      onClick={(e) =>
                        actions['toggleAutosaveSetting'](e.currentTarget)
                      }
                    >
                      <i></i>
                    </button>
                  </div>
                </div>
                <div className="set-row" id="autosaveIntervalRow">
                  <div className="set-text">
                    <div
                      className="set-name"
                      data-i18n="settings.save.interval"
                    >
                      저장 간격
                    </div>
                  </div>
                  <div className="set-ctl">
                    <select
                      id="autosaveInterval"
                      className="set-input"
                      ref={commit('selectAutosaveInterval')}
                      data-i18n-aria-label="settings.save.interval"
                      aria-label="저장 간격"
                    ></select>
                  </div>
                </div>
              </div>
            </div>
            <div className="set-block" id="saveDirGroup" hidden>
              <h3 className="set-card-title" data-i18n="settings.etc.saveDir">
                저장 위치
              </h3>
              <div className="set-card">
                <div
                  className="save-dir-path"
                  id="saveDirPath"
                  translate="no"
                ></div>
                <div className="set-actions">
                  <button
                    type="button"
                    className="set-btn"
                    onClick={(e) => actions['openSaveDir'](e.currentTarget)}
                    data-i18n="settings.etc.openFolder"
                  >
                    폴더 열기
                  </button>
                  <button
                    type="button"
                    className="set-btn"
                    onClick={(e) => actions['chooseSaveDir'](e.currentTarget)}
                    data-i18n="settings.etc.chooseFolder"
                  >
                    위치 바꾸기…
                  </button>
                  <button
                    type="button"
                    className="set-btn"
                    id="saveDirResetBtn"
                    onClick={(e) => actions['resetSaveDir'](e.currentTarget)}
                    data-i18n="settings.etc.resetFolder"
                  >
                    기본 위치로
                  </button>
                </div>
                <div className="set-desc set-msg" id="saveDirMsg"></div>
                <div className="set-desc" data-i18n="settings.etc.saveDirHint">
                  세이브마다 폴더 하나로 저장되고, 사진 · 로고(assets)와
                  시나리오 · 스크립트(scenario · scripts)는 그 안에 원래 파일로
                  들어갑니다. 파일을 바꾸면 다음에 열 때 게임에 보입니다. 공유할
                  때는 폴더째 보내고, 받은 폴더나 .hemi 파일을 여기에 넣으면
                  다음에 시작 화면을 열 때 세이브로 보입니다. 게임에서 지운
                  세이브는 휴지통으로 갑니다. 위치를 바꾸면 지금 세이브도 새
                  폴더로 옮겨집니다 (Program Files처럼 관리자 권한이 필요한
                  폴더는 쓸 수 없습니다) 메이커에서 만든 시나리오와 챌린지는 이
                  위치의 "메이커" 폴더에 있습니다.
                </div>
              </div>
            </div>
          </section>

          <section className="set-section" data-section="lang">
            <div
              className="set-card set-choices"
              id="langList"
              role="radiogroup"
              data-i18n-aria-label="settings.lang"
              aria-label="언어"
            ></div>
            <div className="set-block">
              <div className="set-card">
                <div className="set-row">
                  <div className="set-text">
                    <div className="set-name" data-i18n="settings.lang.pack">
                      언어 팩 더하기
                    </div>
                    <div
                      className="set-desc"
                      data-i18n="settings.lang.packHint"
                    >
                      창작마당에서 구독한 언어 팩은 목록에 바로 나옵니다. 번역
                      템플릿은 메인 화면의 🌐에서 받습니다
                    </div>
                  </div>
                  <div className="set-ctl">
                    <button
                      type="button"
                      className="set-btn"
                      onClick={(e) => actions['loadLanguage'](e.currentTarget)}
                      data-i18n="settings.lang.packBtn"
                    >
                      파일 불러오기…
                    </button>
                    <button
                      type="button"
                      className="set-btn"
                      data-desktop=""
                      onClick={(e) => actions['openMods'](e.currentTarget)}
                      data-i18n="home.lang.modsFolder"
                    >
                      모드 폴더 열기
                    </button>
                    <input
                      type="file"
                      id="langPackInput"
                      accept=".json,application/json"
                      hidden
                      ref={commit('importSettingsLangPack')}
                    />
                  </div>
                </div>
              </div>
            </div>
          </section>

          <section className="set-section" data-section="mods">
            <div className="set-block" id="modItems"></div>
            <div className="set-block" id="modProblems"></div>
            <div className="set-block">
              <div className="set-card">
                <div className="set-row">
                  <div className="set-text">
                    <div className="set-name" data-i18n="settings.mods.folder">
                      모드 폴더
                    </div>
                    <div className="set-desc" data-i18n="settings.mods.hint">
                      스크립트 모드는 게임 화면의 국가 › 결정 › 모드에서 켜고
                      끕니다
                    </div>
                  </div>
                  <div className="set-ctl">
                    <button
                      type="button"
                      className="set-btn"
                      onClick={(e) => actions['openMods'](e.currentTarget)}
                      data-i18n="home.lang.modsFolder"
                    >
                      모드 폴더 열기
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </section>

          <section className="set-section" data-section="dlc">
            <div className="set-block" id="dlcItems"></div>
          </section>

          <section className="set-section" data-section="update">
            <div className="set-block">
              <div className="set-card">
                <div className="update-head">
                  <div className="set-name" id="updateVersion"></div>
                  <div className="set-desc" id="updateStatus"></div>
                </div>
                <div className="update-bar" id="updateBarWrap" hidden>
                  <div className="update-bar-fill" id="updateBar"></div>
                </div>
                <div className="set-actions">
                  <button
                    type="button"
                    className="set-btn primary"
                    id="updateInstallBtn"
                    hidden
                    onClick={(e) =>
                      actions['installUpdateNow'](e.currentTarget)
                    }
                    data-i18n="settings.etc.installUpdate"
                  >
                    지금 다시 시작해 설치
                  </button>
                  <button
                    type="button"
                    className="set-btn"
                    id="updateCheckBtn"
                    onClick={(e) => actions['checkUpdateNow'](e.currentTarget)}
                    data-i18n="settings.etc.checkUpdate"
                  >
                    업데이트 확인
                  </button>
                  <button
                    type="button"
                    className="set-btn"
                    onClick={(e) => actions['openReleases'](e.currentTarget)}
                    data-i18n="settings.etc.releases"
                  >
                    릴리스 페이지
                  </button>
                </div>
                <div className="set-desc" data-i18n="settings.etc.updateHint">
                  새 버전이 나오면 반드시 업데이트해야 합니다. 설치판은 자동으로
                  받아 저장한 뒤 다시 시작해 설치하고, 업데이트 전까지는 앱을 쓸
                  수 없습니다
                </div>
              </div>
            </div>
          </section>

          <section className="set-section" data-section="dev">
            <div className="set-block" id="devModeGroup">
              <h3 className="set-card-title" data-i18n="settings.etc.dev">
                개발자 모드
              </h3>
              <div className="set-card">
                <div
                  className="set-desc dev-locked-note"
                  id="devLockedNote"
                  hidden
                ></div>
                <form className="set-row" id="devCodeForm" onSubmit={submit}>
                  <div className="set-text">
                    <div className="set-name" data-i18n="settings.etc.devCode">
                      개발자 코드
                    </div>
                  </div>
                  <div className="set-ctl">
                    <input
                      type="password"
                      id="devCodeInput"
                      className="set-input"
                      data-i18n-aria-label="settings.etc.devCode"
                      aria-label="개발자 코드"
                      autoComplete="off"
                      autoCapitalize="off"
                      spellCheck="false"
                    />
                    <button
                      type="submit"
                      className="set-btn"
                      data-i18n="common.ok"
                    >
                      확인
                    </button>
                  </div>
                </form>
                <div className="set-desc" id="devCodeMsg"></div>
                <div id="devOnBox" hidden>
                  <button
                    type="button"
                    className="set-btn"
                    onClick={(e) => actions['turnOffDevMode'](e.currentTarget)}
                    data-i18n="settings.etc.devOff"
                  >
                    개발자 모드 끄기
                  </button>
                </div>
              </div>
            </div>
            <div className="set-block" id="faultReportGroup">
              <h3 className="set-card-title" data-i18n="fault.title">
                오류 기록
              </h3>
              <div className="set-card">
                <div className="set-row">
                  <div className="set-text">
                    <div className="set-name" data-i18n="fault.report">
                      오류 기록 저장
                    </div>
                    <div className="set-desc" data-i18n="fault.reportHint">
                      이번에 켠 뒤 생긴 오류를 파일로 저장합니다. 이
                      컴퓨터에만 저장되고 어디로도 보내지 않습니다. 세이브와
                      나라 이름, 사진, 폴더 위치, 키는 넣지 않습니다.
                    </div>
                  </div>
                  <div className="set-ctl">
                    <button
                      type="button"
                      className="set-btn"
                      id="faultReportBtn"
                      onClick={saveReport}
                      data-i18n="fault.save.button"
                    >
                      파일로 저장
                    </button>
                  </div>
                </div>
              </div>
            </div>
            <div className="set-block" id="debugModeGroup">
              <h3 className="set-card-title" data-i18n="settings.etc.debug">
                디버그
              </h3>
              <div className="set-card">
                <div className="set-row">
                  <div className="set-text">
                    <div
                      className="set-name"
                      data-i18n="settings.etc.hiddenGov"
                    >
                      숨겨진 정부 형태 보이기
                    </div>
                    <div
                      className="set-desc"
                      data-i18n="settings.etc.hiddenGovHint"
                    >
                      쿠데타 · 혁명 · 왕정복고로만 들어가던 정부 형태(군정 ·
                      당-국가 체제 · 전제군주정)를 내각 › 정부 형태 · 권한에서
                      바로 고를 수 있습니다
                    </div>
                  </div>
                  <div className="set-ctl">
                    <button
                      type="button"
                      className="set-switch"
                      id="debugHiddenGovSwitch"
                      role="switch"
                      aria-checked="false"
                      onClick={(e) =>
                        actions['selectDebugHiddenGov'](e.currentTarget)
                      }
                    >
                      <i></i>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </section>
        </div>
      </main>
    </>
  )
})
