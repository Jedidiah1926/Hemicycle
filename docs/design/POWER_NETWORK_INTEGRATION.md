# 권력 관계망 연결 안내

권력집단 관계망(`frontend/src/core/power-network/` · `frontend/screens/features/network.jsx`)을 다른 기능에서 읽거나 사건을 넘기는 방법이다. 공통 창구는 `window.HemiPowerNetwork` 하나다. 이 파일이 없거나 전체 연동이 꺼져 있으면 아래 함수는 `null` · `[]` · `false`를 돌려준다.

## 읽기

| 이름 | 돌려주는 값 |
| --- | --- |
| `tie(from, to)` | `{trust, fear, hostility, collusion, sharing}` 각 0~100. 방향이 있다. 모르는 ID, 같은 집단, 연동 꺼짐이면 `null` |
| `pacts()` | 지금의 협력 목록 사본 `{id, kind, members, age, left, target?}`. kind: `formal` `informal` `issue` `front` `balance` |
| `support()` | 통치 기반 `{rows:[{id, weight, backing, support, pivot, vital}], behind, margin, needed}` |
| `groupOf` | 기관 ID → 집단 ID |
| `revision` | 관계망이 바뀔 때마다 오르는 수. 캐시 판단용 |

ID는 `power-groups.ts`의 집단 ID와 `leader`(정부 수반), 그리고 기관 ID다. 기관은 이렇게 읽는다: `cabinet`→`leader`, `assembly`→`ruling`, `prosecution` · `court`→`court`, `election` · `audit` · `treasury` · `statistics`→`bureau`, 나머지는 같은 이름.

`collusion`은 집단 사이의 유착이다. 기관의 부패도(`links.D.integrity`)와 다른 값이므로 한 계산에서 둘을 더하지 않는다.

## 사건 넘기기

`event({kind, actor, target, weight})` — weight는 0~1. 기억 · 신뢰 · 적대 · 공포만 바꾼다. 지지율이나 부패도는 사건을 낸 기능이 그대로 맡는다. 반영했으면 `true`.

| kind | 반영 |
| --- | --- |
| `plan-enacted` | 야당 → actor(없으면 집권당) 배신 기억 · 적대 상승 |
| `plan-struck` | actor → 사법부 적대, 야당 → 사법부 신뢰 |
| `charge` · `conviction` · `acquittal` | target → actor(없으면 사법부) |
| `pardon` | target → 지도자 협력 기억, 사법부 → 지도자 배신 기억 |
| `commission-capture` · `commission-whistle` | 관료 ↔ 지도자 유착, 또는 신뢰 하락 |

## 스레드별 연결

- **A 선거제도** — `window.HemiElectoral.bridge.listen(fn)`이 있으면 날짜가 흐를 때 한 번 등록해 위 사건을 듣는다. 없으면 아무 일도 하지 않는다. A는 `tie()`로 선관위 · 법원과 지도자의 관계를 읽는다. 양쪽이 함께 들어간 상태는 아직 시험하지 못했다.
- **C 전쟁** — 군부의 명령 이행이나 군수 비리에는 `tie('army','leader')`, `tie('army','business')`를 읽는다. 전쟁의 승패를 넘길 `kind`는 아직 없다. 필요하면 `engine.ts`의 `outside`에 더한다.
- **D 시대 확장** — 집단을 새로 더하면 `power-groups.ts`의 `profiles`에 넣는다. 관계망은 그 목록을 그대로 쓰지만 `structure.ts`의 `beliefs` · `fields`에 그 집단의 줄이 있어야 한다(`Record<NodeId>` 형이라 빠지면 타입 검사가 실패한다). 관계도의 자리는 `profiles` 순서로 정해지므로 끝에 더한다.

## 공통 파일에서 바뀐 곳

`links.jsx`(관계망을 통치 계산에 넘기는 입력 1곳, 사건 통지 2곳, 공개 함수 5개), `power-groups.ts` · `governance.ts`(선택 입력 `network`), `sidenav.jsx` · `tutorial.jsx` · `credits.jsx` · `help.js` · `main.html` · `lang/*.js`(등록과 문구).
버전 번호, 업데이트 로그, 개발 체크리스트는 바꾸지 않았다.
