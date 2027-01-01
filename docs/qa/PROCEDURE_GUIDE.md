# 기다리는 절차 안내

플레이어의 조작을 기다리며 멈춘 일을 찾아 알려 줍니다. 절차를 건너뛰거나 대신 처리하지 않습니다.

## 구성

| 파일 | 역할 |
|---|---|
| `frontend/src/core/procedures.ts` | 판정. 상태를 읽기만 하는 순수 함수 (`HemiElection.procedures`) |
| `js/legis.js` `billStage(bill)` | 법안 하나의 단계와 안내 글. 법안 카드, 경제 화면, 안내 창이 함께 씀 |
| `frontend/screens/procedure-guide.jsx` | 날짜 줄의 "대기 절차" 단추, 창, 화면 안의 한 줄 안내 (`window.HemiProcedures`) |
| `css/procedure-guide.css` | 모양. 접두어 `pguide-` |

번역 키는 `pguide.`로 시작합니다. 세이브에 저장하는 값은 없습니다.

## 알리는 일

| 항목 | 조건 |
|---|---|
| 게임 날짜 | 연도가 비어 있음. 시나리오 시계를 쓰는 세이브는 제외 |
| 총선 결과 | 개표가 끝났지만 의회에 반영하지 않음. 소송 중이거나 무효면 그 이유를 표시 |
| 대선 · 총리 선거 결과 | 마지막 취임 기록, 지금 재임자와 모두 다름 |
| 의회 해산 | 해산된 채 반영을 기다리는 총선 결과가 없음 |
| 예산안 초안 | 법안 절차를 쓰는데 고친 초안을 내지 않음. 경제 복잡도 최소는 제외 |
| 법안 | 위원회, 각 원의 표결, 국무회의, 서명 가운데 멈춘 단계 |
| 상정할 곳이 잘못된 법안 | 의회가 열려 있는데 국무회의로 올렸거나, 계엄으로 의회가 멈췄는데 국회로 올림 |
| 간단 메뉴 | 숨긴 화면 수와 통째로 숨긴 묶음 이름. 대기 수에는 넣지 않음 |

## 다른 기능에서 항목을 더할 때

`collect()`에 `add(id, now, 제목, 설명, 이동, 단추 글, 단계)`를 한 줄 더합니다. `now`는 플레이어가 눌러야만 풀리는 일에만 씁니다.
전쟁의 강화 조약과 선거구 처리는 다른 작업의 범위라 넣지 않았습니다.

## 한계

- 대선 결과에는 반영 표시가 저장되지 않아 취임 기록과 견줍니다. 기록을 지우고 재임자도 직접 바꾸면 다시 알릴 수 있습니다.

## 업데이트 로그 초안

버전 번호와 공통 업데이트 로그는 통합 담당자가 정합니다.

### 한국어

- 날짜 줄에 **대기 절차** 단추가 생겼습니다. 멈춰 있는 일과 그 이유를 보고 해당 화면으로 바로 갈 수 있습니다.
- 개표가 끝나면 결과 화면에서 바로 의회에 반영할 수 있습니다.
- 법안 카드에 위원회, 각 원, 서명 가운데 지금 어느 단계인지 나옵니다.
- 날짜가 없으면 경제 화면에서 알려 줍니다.
- 간단 메뉴가 통째로 숨긴 묶음의 이름을 사이드바 아래에 표시합니다.
- 개표 결과를 반영하지 않고 저장한 게임을 다시 열면 "의회에 반영" 단추가 사라지던 문제를 고쳤습니다.
- 도움말의 간단 / 전체 메뉴 설명이 옛 위치를 가리키던 것을 고쳤습니다.

### English

- Added a **Pending** button to the date row. See what has stopped and why, and go straight to the right screen.
- After a count, you can apply the result to parliament from the results screen.
- Bill cards now show the current stage: committee, each chamber, or signing.
- The Economy screens tell you when the game date is missing.
- The sidebar now names the groups that the Simple menu hides completely.
- Fixed the "Apply to Parliament" button disappearing when you reopened a game saved before applying the results.
- Fixed the help text for the Simple / Full menu pointing to the old location.
