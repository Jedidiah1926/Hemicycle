# DLC 시스템 기반과 정식판 분리 (체크리스트 32 · 36 · 37)

기준: main `821691f` · 브랜치 `claude/dlc-framework` (`claude/mod-framework` 위에 쌓음)

지금 등록된 DLC는 없다. 현재 콘텐츠는 모두 기본 게임이며 소유권을 묻지 않는다.

## 구조

| 파일 (`frontend/src/content/dlc/`) | 책임 |
|---|---|
| `catalog.ts` | DLC, 콘텐츠, Deluxe Pack 형식과 검사 |
| `current.ts` | 실제로 등록된 목록 (비어 있음) |
| `access.ts` | 콘텐츠를 쓸 수 있는지와 그 이유 |
| `ownership.ts` | 소유권 확인 인터페이스, Steam · STOVE 어댑터, 시험용 공급자 |
| `runtime.ts` | 확인 기록, 켜고 끄기, 세이브 기록 |

`js/dlc-setup.js`가 게임에 연결한다. 실제 상점 SDK는 부르지 않는다. 어댑터는 SDK 클라이언트를 넘겨받는 형식이며, 상품 번호와 짝짓는 표도 비어 있다.

## 콘텐츠 구분

| `tier` | 쓸 수 있는 조건 |
|---|---|
| `base` · `free-update` | 항상. `since`가 있으면 그 게임 버전부터 |
| `free-dlc` | 라이브러리에 추가했을 때 |
| `early-access` | DLC 소유자는 `since`부터, 모두에게는 `freeFrom` 버전부터 |
| `exclusive` | DLC 소유자만 |

- 소유권(어떤 DLC를 샀는지)과 무료 전환(어떤 버전부터 무료인지)은 따로 저장하고 따로 판단한다.
- 무료 전환은 게임 버전으로 판단한다. PC 시계를 바꿔도 달라지지 않는다. `freeFrom`을 정하지 않으면 전환되지 않는다.
- 무료로 풀린 콘텐츠는 DLC를 끄거나 환불해도 쓸 수 있다.
- 콘텐츠 종류는 `system` · `era` · `scenario` · `theme` · `special`이다. 핵심 시스템은 `free-update`로 등록하면 된다.
- Deluxe Pack은 서로 다른 확장팩 3개를 담아야 검사를 통과한다.

## 상황별 동작

| 상황 | 동작 |
|---|---|
| 오프라인 · SDK 오류 · 3초 넘게 응답 없음 | 같은 상점에서 마지막으로 확인한 기록을 사용. 기록이 없으면 "확인하지 못함" |
| 환불 | 다음 온라인 확인에서 기록이 바뀜 |
| DLC 없이 세이브 열기 | 세이브는 열리고, 없는 콘텐츠와 이유를 알림. 기록은 지우지 않음 |
| DLC가 필요한 모드 | `requiresContent`에 적은 콘텐츠를 쓸 수 없으면 그 모드만 켜지지 않음. 모드는 소유권을 바꿀 수 없음 |

세이브 기록은 `contentUse.content`에 들어간다. DLC 콘텐츠를 쓰지 않으면 만들지 않으며, 테마는 기록하지 않는다.

## 정식판에서 정리한 체험판 · OBT 요소

[Hemicycle-demo](https://github.com/Jedidiah1926/Hemicycle-demo)(`e0ba4b6`)에 체험판 빌드 도구와 제한 코드가 이미 따로 있는 것을 확인하고, 이 저장소의 것을 지웠다.

- 빌드: `tools/build-demo.js`, `electron-builder.demo.js`, `steam-demo.yml`, `build:demo`, 여기서만 쓰던 `javascript-obfuscator`
- 제한: 프리셋 잠금, 파일 불러오기 금지, 맵 메이커 잠금, 지도 업로드 숨김, 개발자 모드 끄기
- 문구: 체험판 안내, 체험판용 튜토리얼 문구, 쓰지 않게 된 번역 키 14개씩

| 조사 항목 | 결과 |
|---|---|
| 600석 · 정당 수 제한 | 정식판 코드에 없음. 1,000석과 정당 20개 추가로 확인 |
| 네온 테마 강제 | 없음 |
| 저장 슬롯 20개 | 유지. 체험판(3개)과 다른 정식판의 일반 규칙 |
| `DATANET` 이름 | 유지. 예전 세이브와 앱 데이터 폴더를 옮기는 데 필요 |
| 업데이트의 `-obt` 버전 비교 | 유지. OBT 설치판의 업데이트에 필요 |
| 정당 화면의 "베타" | 유지. OBT가 아니라 그 화면의 상태를 설명 |
| `docs/OBT_RELEASE_NOTES.md` | 유지. 버전 정책이 보관하는 과거 기록 |

`tests/full-edition.test.cjs`가 체험판 분기가 다시 들어오는 것을 막는다.

Hemicycle-demo는 수정하지 않았다. 그쪽 `README.md`의 "기존 OBT 참고 자료"와 예전 `parliament` 저장소 링크는 정리할 필요가 있다.

## 검증

- 단위 테스트: `frontend/src/content/dlc/dlc.test.ts`
- 실제 게임 화면: `tests/dlc.browser.cjs`. 소유자와 비소유자의 세이브, 한국어·영어 안내, DLC를 쓰는 모드, 정식판 제한 없음
- 시험에 쓴 DLC와 상점은 모두 가상이다.

## 실제 연동 전에 할 일

- 상점 SDK 클라이언트를 Electron 메인 프로세스에 만들고 `js/dlc-setup.js`의 `provider`에 연결한다.
- 마지막 확인 기록은 지금 `localStorage`에 있어 사용자가 고칠 수 있다. 유료 콘텐츠를 등록하기 전에 메인 프로세스로 옮겨야 한다.
- 첫 DLC를 등록할 때 프리셋 목록, 테마 목록, 해당 시스템이 `HemiDlc.access(id)`를 보게 하고, 세이브가 쓰기 시작할 때 `HemiDlc.use(id)`를 불러야 한다. DLC 목록과 켜고 끄기 화면도 그때 만든다.
