# 구조 점검 (React 전환 · 정적 분석 · 파일 분리 · TypeScript)

수정 전은 `821691f`(0.73.0), 수정 후는 `claude/architecture-stability`입니다. 숫자는 `git grep`과 `wc`로 센 값입니다.

## 1. React 전환 (01)

수정 전의 화면은 JSX로 쓰여 있었지만, 글자를 HTML로 이스케이프한 뒤 도우미가 다시 풀거나(`HemiGameUI.content` · `label`), 속성과 style을 글자로 만들어 파서로 되돌리는(`props` · `fields` · `style`) 우회가 남아 있었습니다.

| `frontend/screens`에서 센 것 | 수정 전 | 수정 후 |
|---|---|---|
| `HemiGameUI.content · label · props · fields · style · bindControl` 호출 | 4,233 | 0 |
| `esc()` 호출 | 976 | 0 |
| `innerHTML` 대입 · `insertAdjacentHTML` · `dangerouslySetInnerHTML` (`js/` 포함) | 0 | 0 |
| HTML 해석 라이브러리(`entities`) | 사용 | 제거 |
| `js/game-ui.js` | 441.8KB (gzip 143KB) | 420.4KB (gzip 125.1KB) |

`game-ui.js`는 전환 직후 408.4KB였고, 그 뒤 오류 격리와 메이커 검사 목록이 더해져 420.4KB가 되었습니다.

### 전환이 화면을 바꾸지 않았는지

- 독일 프리셋 · 한국어로 화면 153개를 연 DOM을 전환 전 · 후로 견주었습니다. 자동저장 시각과 무작위 ID를 빼면 의도한 수정 하나만 달랐습니다. 역사 · 위키 제목에 `&gt;`가 글자 그대로 보이던 오류가 사라졌습니다.
- 두 쪽 모두 페이지 오류와 콘솔 오류가 0건이었습니다.
- 전환하면서 연정 합의문 내보내기 오류도 찾아 고쳤습니다. `<html>`을 화면 안에 그려 현재 화면의 언어 · 테마 속성이 지워지고 문서의 첫 부분만 저장됐습니다.

### 남긴 예외

| 남긴 것 | 위치 | 이유 |
|---|---|---|
| `inlineHandler` | `screen-props.tsx` | 다른 코드가 `onclick` 글자를 읽어 복제하는 탭 단추에만 씁니다 |
| `nativeNodes` · `firstNode` | 같은 파일 | 기존 DOM이 가진 자리에 노드를 끼우거나 SVG를 파일로 저장할 때 필요합니다 |
| `attributes()` | 같은 파일 | 세이브에 든 지도 도형의 속성을 그릴 때 씁니다. 허용한 도형 · 속성만 통과합니다 |
| `DOMParser` 6곳 | economy 2, focusview, history/export, loadbar, map-validation | SVG 파일 읽기, 제작자가 쓴 초점 화면 틀, 앞 화면 읽기입니다. 화면을 그리는 우회가 아닙니다 |
| `surface()`가 그릴 때마다 하위 화면을 새로 붙이는 동작 | `surface.tsx` | 화면 코드가 그린 직후 DOM을 직접 다루는 곳이 많아, 바꾸려면 화면마다 상태를 옮겨야 합니다 |

### React root · 이벤트 리스너

- 본편의 root는 `surface.tsx`, `panel.tsx`, `editors.tsx`, `roadmap.tsx`, `screen-props.tsx`에서만 만듭니다. 같은 자리에 두 번 만드는 것은 `WeakMap`으로 막습니다.
- 반복 조작에서 리스너와 노드가 계속 늘어나는 곳은 없었습니다. 숫자는 [MEMORY_REPORT.md](MEMORY_REPORT.md)에 있습니다.

## 2. 정적 분석 (A-01)

ESLint로 찾은 뒤 저장소 전체에서 참조가 없는지 확인하고 지웠습니다.

| 항목 | 조치 |
|---|---|
| 참조가 없는 전역 함수 · 변수 21개 | 제거 |
| 쓰지 않는 지역 변수 약 32개, 닿지 않는 코드 | 제거 |
| 같은 객체 안의 중복 기본값 | 제거. 실제로 쓰이던 뒤쪽 값을 남겼습니다 |
| 빈 `catch` | 대부분 저장소를 못 쓰는 환경을 위한 것이라 남겼습니다 |

## 3. 큰 파일 분리 (A-02)

| 파일 | 이전 | 지금 |
|---|---|---|
| `history.jsx` | 4,930줄 | `history.jsx` 2,335줄, `history/wiki.jsx` 936줄, `history/world.jsx` 1,112줄, `history/export.jsx` 696줄 |

나누기 전 · 후에 위키 틀 · 국가 순위 · 세력 변화 도표를 SVG로 저장한 결과와 진영 화면이 글자까지 같았습니다. 화면 153개의 DOM도 같았습니다.

`economy.jsx`(8,325줄), `campaign-editor.jsx`, `studio.jsx`, `news.jsx`, `media.jsx`, `tutorial.jsx`는 나누지 않았습니다. `economy.jsx`는 국제관계 작업(PR #5)이 같은 때에 고치고 있어 지금 나누면 병합이 어렵습니다. 나머지는 이번에 하지 못했습니다.

## 4. TypeScript 이전 (A-03)

`frontend/shared/`에 옮겼습니다. `strict`로 검사하며 기존 `tsconfig`는 느슨하게 하지 않았습니다.

| 분야 | 파일 |
|---|---|
| 날짜 · 시간 | `calendar`, `campaign-clock` |
| 설정 · 테마 | `play-prefs`, `thememode`, `settings-window`, `modal-layers` |
| 저장 · 불러오기 · 파일 | `slotstore`, `save-card`, `savefile`, `storage-migrate`, `maker-store` |
| 지도 자료 | `world-map-data` |
| 자료 검증 (새 코드) | `src/core/save-guard`, `src/core/content-format`, `src/save-backups` |

빌드는 형식 표기만 지웁니다. 압축한 결과를 이전 파일과 견주어 5개는 글자까지 같고, 나머지는 형식을 맞추려고 넣은 작은 표현(괄호, `?.`, 기본값)만 다릅니다.

아직 JavaScript인 것은 `campaign-tools`(시나리오 검사), `maptrace`(지도 그림 추적), `map-projects`, `desktopsaves`, `segmented`와 `js/game/`의 게임 화면 코드입니다. 숫자 · 통화 표기는 화면마다 짧은 한 줄이라 따로 옮기지 않았습니다.

## 5. 배포 용량 (C-03)

| 폴더 | 수정 전 (gzip) | 수정 후 (gzip) |
|---|---|---|
| `js` | 7.11MB (1.94MB) | 7.03MB (1.93MB) |
| `css` | 562KB (86KB) | 568KB (87KB) |
| `lang` | 1.28MB (364KB) | 1.29MB (370KB) |
| `fonts` · `presets` · `icons` | 4.59 · 31.7 · 1.09MB | 같음 |

- 용량의 약 70%는 사진이 든 내장 프리셋입니다. 사진을 줄이는 것은 자료를 바꾸는 일이라 하지 않았습니다.
- 이름으로 참조되지 않는 파일 13개(글꼴)는 확인해 보니 설정 › 폰트와 아이콘 굵기 선택에서 이름을 조합해 읽습니다. 지울 파일은 없었습니다.
- `main.html`은 스크립트를 150개쯤 읽습니다. `js/game/` 뒤의 스크립트를 한 파일로 합친 사본을 `file://`로 열어 보면 load 중앙값이 589ms → 429ms였습니다(5회, 다른 테스트가 도는 중). 배포 과정을 바꾸는 일이고 한 파일의 오류가 나머지를 멈추게 할 수 있어 적용하지 않았습니다.

## 6. 남은 일

- 위에 적은 큰 화면 파일의 분리와 남은 JavaScript의 이전
- `surface()`의 하위 화면 다시 붙이기
- 모드 · DLC 가지(PR #2, #3)가 `scriptmods.jsx`에 새로 더한 코드 가운데 1곳이 없어진 도우미를 부릅니다. 합칠 때 바꾸지 않으면 모드 화면이 열리지 않습니다. 국제관계 가지(PR #5)가 새로 더한 코드에는 없습니다
