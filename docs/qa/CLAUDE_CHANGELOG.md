# 구조 개편 · 안정성 작업 변경 내역 (초안)

버전 번호와 업데이트 로그는 바꾸지 않았습니다. 업데이트 로그에 옮길 때 쓸 초안입니다. 기준은 `821691f`(0.73.0), 가지는 `claude/architecture-stability`입니다.

## 플레이어가 느끼는 변화

### 저장
- 세이브를 덮어쓰기 전에 자동으로 백업합니다. 보관 개수는 저장 창에서 끄기 · 1 · 3 · 5 · 10 가운데 고릅니다(기본 3).
- 세이브를 열지 못하면 백업에서 되살릴 수 있습니다. 되살린 것은 늘 새 세이브로 만듭니다.
- 불러오다 오류가 나면 불러오기 전 상태로 돌아갑니다. 읽지 못하는 기록은 지우지 않고 따로 보관합니다.
- 자동저장이 실패하면 알립니다.

### 실행 취소와 무작위
- 다른 세이브로 옮긴 뒤 실행 취소를 누르면 앞 세이브의 내용이 섞이던 오류를 고쳤습니다.
- 무작위의 위치도 세이브에 담습니다. **다시 불러오거나 실행 취소한 뒤 같은 행동을 하면 이제 같은 결과가 나옵니다.** 이전에는 결과가 달라질 수 있었습니다.

### 설정 창 · 성능
- 메인 메뉴와 게임이 한가할 때 설정 창을 미리 읽어 두어 누를 때 덜 멈춥니다.
- 게임 안에서 설정 창을 여닫을 때 세이브 전체를 다시 만들지 않습니다.
- 정당이 많은 게임의 계산이 빨라졌습니다.

### 화면 · 조작
- Esc 한 번에 창 하나만 닫히고, Tab은 맨 위 창 안에서만 움직이며, 창을 닫으면 누르던 자리로 돌아갑니다.
- 한글을 조합하는 중의 Enter · Esc가 창을 닫거나 항목을 더하지 않습니다.
- 마우스 휠이 숫자 칸의 값을 바꾸지 않습니다.
- 영어 화면에 남아 있던 한국어, 네온 · 라이트 테마에서 읽기 어렵던 글자색을 고쳤습니다.
- 대통령 · 총리 선거 개표 뒤 선거인단 상세가 나오지 않던 오류를 고쳤습니다. 선거 계산은 그대로입니다.
- 역사 · 위키 제목에 `&gt;`가 글자로 보이던 오류, 연정 합의문을 내보내면 일부만 저장되던 오류를 고쳤습니다.
- 튜토리얼과 도움말을 지금 화면에 맞췄습니다.

### 메이커
- 시나리오 · 챌린지 · 스튜디오에서 오류 목록을 보고 그 항목으로 바로 갈 수 있고, 저장하지 않은 내용이 있으면 알려 줍니다.
- 깨진 파일은 몇째 줄 · 칸이 잘못됐는지, 더 새 버전의 파일인지 알려 줍니다.
- 지도 파일에 든 모르는 자료가 저장할 때 사라지지 않습니다.
- 지도 파일의 도형에 숨긴 스크립트가 실행될 수 있던 문제를 막았습니다.

### 오류가 났을 때
- 화면 하나가 실패해도 나머지 게임은 계속 돕니다. 실패한 자리에 다시 시도와 오류 기록 저장 단추가 나옵니다.
- 오류 기록은 누를 때만 이 컴퓨터에 저장되고 어디로도 보내지 않습니다.

## 개발 쪽 변화

- 화면 코드의 HTML 글자 우회를 없앴습니다. `HemiGameUI.content · label · props · fields · style · bindControl`과 `esc()`는 더 쓸 수 없습니다.
- 공용 스크립트 12개의 원본이 `frontend/shared/*.ts`가 되었습니다. 이제 `js/`의 같은 이름 파일은 생성물이라 직접 고치지 않습니다.
- `history.jsx`를 역할별 파일 넷으로 나눴습니다.
- 세이브 형식 번호 `meta.schema: 1`이 생겼습니다. 번호가 없는 세이브는 0으로 읽습니다.

## 다른 작업과 겹치는 파일

| 가지 | 충돌하는 파일 (이 가지와 병합을 시험한 결과) |
|---|---|
| PR #2 `claude/mod-framework` | `frontend/package.json`, `frontend/screens/scriptmods.jsx`와 생성물 |
| PR #3 `claude/dlc-framework` | `frontend/package.json`, `frontend/screens/scriptmods.jsx`, `lang/kr.js`, `lang/en.js`와 생성물 |
| PR #4 `claude/release-readiness` | `README.md` |
| PR #5 `claude/international-relations` | `frontend/screens/credits.jsx`, `frontend/screens/economy.jsx`, `frontend/src/game-ui.ts`, `frontend/src/runtime.ts`와 생성물 |

생성물(`js/`에서 맨 위에 `Generated from`이 있는 파일, `js/game-ui.js`, `js/election-core.js`)은 손으로 합치지 말고 원본을 합친 뒤 `cd frontend && npm run build`로 다시 만듭니다.

## 자세한 문서

[구조](ARCHITECTURE_AUDIT.md) · [성능](PERFORMANCE_REPORT.md) · [메모리](MEMORY_REPORT.md) · [설정 창](SETTINGS_PERFORMANCE.md) · [언어와 테마](I18N_THEME_REPORT.md) · [세이브](SAVE_COMPATIBILITY.md) · [재현성](REPRODUCIBILITY.md) · [제작 콘텐츠](CONTENT_COMPATIBILITY.md) · [접근성과 튜토리얼](ACCESSIBILITY_TUTORIAL.md) · [오류 복구](ERROR_RECOVERY.md)
