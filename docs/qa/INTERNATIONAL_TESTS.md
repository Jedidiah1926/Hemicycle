# 국제관계 테스트 기록

2026-12-30, 브랜치 `claude/international-relations`, Node 22, Chromium(Playwright), CPU 4개인 클라우드 컨테이너에서 실행했습니다.

## 실행 방법

```sh
cd frontend && npm run build && npx vitest run
cd .. && python3 -m http.server 8000 &
STUDIO_TEST_URL=http://127.0.0.1:8000 CHROMIUM_PATH=크로미움경로 node tests/foreign.browser.cjs
```

`foreign.browser.cjs`는 `flow`, `look`, `look2`를 인수로 주면 나눠 돌릴 수 있습니다.

## 결과

| 검사 | 결과 |
|---|---|
| 타입 검사와 빌드 | 통과 |
| Vitest 35개 파일, 259개 | 통과. 이 가운데 52개가 국제관계 |
| `tests/*.test.cjs`, `i18n-check` | 통과 |
| 브라우저 검사 87개 파일 | 85개 통과, 2개 실패 |

실패한 두 파일은 작업 전 커밋에서도 실패합니다.

- `release.browser.cjs`: 시나리오의 `start_protest` 확인과 '쓰지 않은 미리보기' 확인. 새 본편 메뉴 때문에 생긴 세 번째 실패는 목록에 `foreign`을 더해 고쳤습니다.
- `tab-perf.browser.cjs`: `partyMemberPickerOptionsHtml(...).split is not a function`

`stability`의 참고문헌 개수 확인은 추가한 만큼(19 → 30) 고쳤습니다.

`world-time`, `party-politics`, `snow`, `studio`는 여러 검사를 한꺼번에 돌릴 때 실패했다가 따로 돌리면 통과했습니다. `world-time`은 작업 전 커밋에서도 같은 방식으로 8번 가운데 2번 실패했습니다. 나머지 셋의 원인은 더 조사하지 않았습니다.

## 요청한 필수 항목

| 항목 | 확인하는 곳 |
|---|---|
| 이름을 바꿔도 같은 결과 | `diplomacy.test`, `foreign.browser` |
| 상태가 같으면 같은 반응, 구조가 바뀌면 다른 반응 | `diplomacy.test` |
| 의회가 부결하면 발효하지 않음 | `treaties.test`, `foreign.browser` |
| 만료, 종료, 위반, 재동의 | `treaties.test` |
| 종속 관계 순환 방지, 독립 뒤 외교권 회복 | `dependency.test` |
| 기구 가입과 탈퇴, 거부권, 특별다수, 이중다수 | `organizations.test` |
| 제재가 양쪽에 비용을 줌, 상대 대체 | `trade.test` |
| 재고 보존, 세계 수출입 일치, 병목 전파 | `trade.test` |
| 경제 충격을 두 번 세지 않음 | `domestic.test`, `foreign.browser` |
| 복잡도를 바꿔도 자료 유지 | `foreign.browser` |
| 저장 뒤 같은 전개, 예전 세이브, 망가진 자료 | `world.test`, `foreign.browser` |
| 국가 삭제와 합병 | `world.test`, `foreign.browser` |
| 200개국, 50년 진행 | `world.test` |
| 한국어·영어 × 네온·다크·라이트 | `foreign.browser` |

## 성능

모든 나라가 스스로 결정하는 세계를 24개월 돌렸습니다. 엔진만 잰 값이고 화면 그리기는 들어 있지 않습니다.

| 나라 수 | 세계 만들기 | 한 달 중앙값 | 한 달 최대 | 저장 크기 |
|---:|---:|---:|---:|---:|
| 12 | 85ms | 3.5ms | 13.6ms | 130KB |
| 60 | 301ms | 27.9ms | 50.0ms | 584KB |
| 200 | 1,697ms | 236.6ms | 387.4ms | 1,525KB |

세계를 만드는 일은 한 번만 합니다. 200개국에서 1년을 한 번에 넘기면 3초쯤 걸리는 셈이라 체감될 수 있습니다.

## 확인하지 못한 것

- Electron 설치판에서 실행하지 않았습니다.
- 200개국 상태의 화면 그리기 시간은 재지 않았습니다.
- 사람이 오래 플레이하며 균형을 맞춘 적이 없습니다.
