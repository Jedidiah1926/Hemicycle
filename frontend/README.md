# 선거·입법 모듈 개발

Node 22.12 이상에서 이 폴더로 이동해 `npm ci`로 설치한다.

- `npm run dev`로 React 검증 화면을 연다. 슬라이더 상태는 Zustand에만 보관하며 게임 저장 파일에 접근하지 않는다.
- `npm test`로 배분 규칙을 검사한다. 유효 가중치가 전부 0이면 비례 의석을 배분하지 않는다. 동률은 입력 순서로 처리한다.
- `npm run build`로 타입 검사 후 브라우저와 Electron이 공통으로 읽는 `../js/election-core.js`와 `../js/game-ui.js`를 생성한다. 원본과 생성물을 함께 커밋한다.
- 루트에서 `node --test tests/*.test.cjs`로 기존 테스트를 실행한다.

게임은 수정된 js/game/election-method.js에서 선거 설정과 권역별 데이터를 읽어 HemiElection에 전달한다. src/election.ts는 DOM이나 저장소에 접근하지 않는다.

## 기존 세이브 확인

`npm run dev` 화면에서 .json 또는 .hemi를 선택하면 브라우저에서 의회별 정원과 배정 의석을 비교한다. 기존 게임의 저장소를 수정하지 않는다. 무소속과 지역구 기록은 원과 지역구 키로 연결하고 비례 명부의 공석은 제외한다. 확인할 수 없는 정당과 개정안 원본은 경고 목록에서 확인한다. 확정된 표결은 당시 정족수를 표시하고 기록이 없는 수치는 비워 둔다.

- src/core/legislation.ts에서 발의, 위원회·국무회의·본회의 집계, 원별 가결 기준과 법안 상태를 결정한다. 기존 규칙에 따라 만장일치 외에는 기준 비율을 초과해야 한다.
- src/core/legacy.ts에서 게임과 검사기가 법안 복원 기본값을 공유한다.
- src/core/parliament.ts의 readParliament는 읽기 전용 분석 모델을 만든다. snapshot()은 확장 필드를 포함한 입력 데이터의 독립 사본을 반환한다. 분석 모델의 변경을 저장 파일에 쓰지 않는다.

`src/core/parliament.ts`는 한 세이브 안에서 국가·정당·의원·법안 ID를 종류별로 구분한다. 숫자 1과 문자열 "1"이 같은 종류에 동시에 있으면 명부 연결이 모호하므로 읽기를 중단한다. 기존 parliament 및 구형 data 형식을 지원한다. 저장 형식 변환과 본편 쓰기 경로는 아직 기존 엔진에서 관리한다.

## 1.8 국가별 정치 효과 검증

`npm run build:lab`으로 독립 HTML을 만든다. [연구 근거와 CSV 입력 방법](../docs/EVIDENCE-1.8.md)을 참고한다.

## 정식판 저장 화면

`src/save-ui.tsx`는 현재 저장 카드, 슬롯 목록, 열린 탭 목록을 렌더링한다. 각 React 루트는 Zustand로 화면 데이터를 받고 이름 편집 중인 값은 해당 컴포넌트에서 유지한다. `js/game/save-dialog.js`가 번역과 슬롯 작업을 전달한다. 저장 파일과 게임 상태의 소유권은 기존 세션에 있다. `vite.ui.mjs`에서 React를 함께 번들링하므로 정식판은 외부 CDN 없이 실행된다.

저장소 루트에서 HTTP 서버와 Chromium을 준비한 뒤 `STUDIO_TEST_URL=http://127.0.0.1:8000 CHROMIUM_PATH=/usr/bin/chromium node tests/react-save.browser.cjs`로 확인한다. Playwright가 필요하다.

## 의회 설정과 의원 필터

`src/game-ui.ts`는 저장 화면과 `src/chamber-ui.tsx`를 같은 번들로 내보낸다. 각 화면은 `src/panel.tsx`를 통해 기존 컨테이너에 한 번 마운트된다. 정당·계파 의석은 입력이 확정될 때 게임 편집 함수를 거친 후 실제 값으로 동기화한다. 의원 필터 선택은 기존 `viewState.memberFilterState`에 유지한다.

`tests/react-chamber.browser.cjs`는 대한민국 프리셋의 의석 상한과 지역구·비례대표 필터를 검사한다. 직접 편집 제한은 `tests/play-locks.browser.cjs`에서 검증한다.

## 정당 파일과 의원 카드

`src/editors.tsx`는 정당 파일의 기본 정보와 소속·무소속 의원을 편집한다. 의원 목록은 기존 페이저가 한 번에 40명씩 공급하고 React는 페이지마다 하나의 루트에서 포털로 각 카드를 채운다. 목록을 비우기 전에 루트를 해제한다. 내각 임명과 드래그는 기존 게임 코드가 관리한다. `tests/member-transfer.browser.cjs`에서 이적·실행 취소·무소속 이름 편집·목록 위치 복원을 함께 검증한다.

## 정당 목록과 편집 화면

`src/party.tsx`의 `partyCards`, `partyList`, `partyFile`이 각각 카드 보기, 한 줄 목록, 정당 파일을 그린다. `js/party-file.js`는 현재 화면을 바꾸기 전에 이전 React 루트를 해제한다. 화면을 다시 그릴 때 정당 파일은 열린 묶음만, 카드 보기는 펼친 카드의 편집기만 생성한다.

두 보기에서 당수·원내대표·로고·파벌 입력과 기본 정보 편집기를 공유한다. 게임 상태 변경은 기존 편집 함수를 통하고, 의원 선택 목록은 포커스를 받을 때 채운다. 튜토리얼은 `data-party-field`, `data-party-card`, `data-add-faction`, `data-sort-parties`로 대상을 찾는다.

`tests/party-file.browser.cjs`와 `tests/party-cards.browser.cjs`에서 화면 전환과 편집을 검증한다. 저장 복원, 튜토리얼, 입력 잠금은 각각 `save-path`, `tutorial`, `play-locks` 브라우저 테스트에서 확인한다.
