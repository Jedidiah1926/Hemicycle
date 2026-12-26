# 선거 모듈 개발

Node 22.12 이상에서 이 폴더로 이동해 `npm ci`로 설치한다.

- `npm run dev`로 React 검증 화면을 연다. 슬라이더 상태는 Zustand에만 보관하며 게임 저장 파일에 접근하지 않는다.
- `npm test`로 배분 규칙을 검사한다. 유효 가중치가 전부 0이면 비례 의석을 배분하지 않는다. 동률은 입력 순서로 처리한다.
- `npm run build`로 타입 검사 후 브라우저와 Electron이 공통으로 읽는 `../js/election-core.js`를 생성한다. 원본과 생성물을 함께 커밋한다.
- 루트에서 `node --test tests/*.test.cjs`로 기존 테스트를 실행한다. main.html을 수정하면 루트에서 `npm run build:teaser`로 미리보기도 갱신한다.

게임은 기존 main.js에서 선거 설정과 권역별 데이터를 읽어 HemiElection에 전달한다. src/election.ts는 DOM이나 저장소에 접근하지 않는다.
