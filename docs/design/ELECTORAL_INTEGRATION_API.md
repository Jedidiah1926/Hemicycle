# 선거제도 심화 — 다른 프로젝트와의 연결

상대 기능이 없어도 오류 없이 기본값으로 움직인다. 모든 연결은 전역 객체를 그때그때 확인해 읽는다.

## 내보내는 것 — `window.HemiElectoral`

| 이름 | 내용 |
| --- | --- |
| `anchor(ch, key)` | 단위가 속한 선거구의 대표 키. 나뉘지 않았으면 그대로 |
| `name(ch, key)` | 묶인 선거구의 이름. 없으면 `''` |
| `group(ch, key)` | 여러 단위를 묶은 선거구면 `[단위 키, 유권자 몫][]`, 아니면 `null` |
| `land` | 영토가 바뀌었지만 아직 선거구에 반영하지 않은 구역의 수 |
| `plan(ch)` | 지금 쓰는 묶음의 사본 `{ of }` 또는 `null` |
| `prepare(ch)` | 총선 직전에 `election-run.js`가 부른다. 확정된 안을 적용하고 후보 등록을 심사한다 |
| `bridge.list()` | 선관위 · 경찰 · 검찰 · 법원의 `{ id, independence, capacity, trust }` (0~100) |
| `bridge.listen(fn)` | 사건을 받는다. 받는 쪽의 오류는 이쪽을 멈추지 않는다 |

사건은 `{ kind, actor, target, weight(0~1), key(날짜 번호) }`이다.

| kind | 언제 |
| --- | --- |
| `plan-enacted` / `plan-struck` | 획정안 확정 / 위헌 |
| `charge` / `acquittal` / `conviction` | 기소 / 무죄 확정 / 유죄 확정 |
| `pardon` | 사면 · 복권 |
| `commission-capture` | 선관위 독립성이 35 아래로 떨어짐 |
| `commission-whistle` | 숨은 위반이 내부고발로 드러남 |

`actor` · `target`은 `election` · `police` · `prosecution` · `court` · `cabinet` · `assembly` 가운데 하나다.

## 프로젝트 B — 권력집단 관계

- 읽는 값은 `window.HemiPowerNetwork?.tie('police', 'cabinet')?.fear` 하나다. 40을 넘는 만큼 정부 쪽 사건의 수사를 늦춘다. 없거나 `null`이면 0이다.
- B의 유착은 기관 부패도(`integrity.level`)를 천천히 올린다. 부패도는 이미 이쪽 계산에 들어 있으므로 **유착을 따로 곱하지 않는다**. 두 번 세면 같은 원인이 제곱된다.
- B의 집단 이름과는 `cabinet`↔`leader`, `assembly`↔`ruling`, `police`↔`police`, `prosecution` · `court`↔`court`, `election`↔`bureau`로 맞춘다. 검찰과 법원은 B에서 같은 집단이라 이쪽의 독립성 값을 쓴다.

### PR 21과 합칠 때

충돌하는 곳은 `credits.jsx`, `main.html`, `tests/release.browser.cjs`와 생성 파일(`js/credits.js`, `js/election-core.js`)이다. 앞의 셋은 양쪽 줄을 모두 남긴다. `credits.jsx`에서 `electoral.references`는 이미 배열 꼴이라 `.map`을 거치지 않는다. 생성 파일은 고르지 말고 `frontend`에서 `npm run build`로 다시 만든다.

## 프로젝트 C — 전쟁 · 대전략

- 지도 원본과 도형 키를 바꾸지 않는다. 선거구는 키를 묶은 표일 뿐이다.
- 잃은 땅과 속국은 이미 있는 `isDistrictUnrecovered` · `isDistrictVassal`로 묶음에서 뺀다.
- `HemiWorldMap.applyOwners(바뀜, 'war' | 'script')`가 내는 `hemi-world-map-changed`의 `detail.from`(구역 → 옛 주인)을 듣고 잃은 땅과 얻은 땅을 `pvDistricting.land`에 적는다. `'manual'`은 적지 않는다. 선거구와 의석은 사람이 정리할 때(최소 단계는 다음 날) 바뀐다.
- 정리하면 `HemiUnrecovered.mark(지역구들, 종류 이름)` · `free(지역구들)`로 미수복 지역에 넣거나 뺀 뒤, 까닭이 `territory`인 획정안을 만든다. 두 지도는 합치지 않고 직접 이은 것 → 같은 키 → 같은 이름의 차례로만 잇는다(`core/electoral/land.ts`).
- 점령만 된 땅은 아직 우리 영토이므로 선거구를 바꾸지 않는다.
- 도형을 더하거나 지우면 다음 계산에서 새 단위는 저마다 한 선거구가 되고 없어진 단위는 묶음에서 빠진다.

## 프로젝트 D — 시대 확장

- 시대에 따라 달라질 값은 모두 `pvDistricting.rule`(주체 · 의석 범위 · 편차 · 주기)과 `pvElectionlaw.law`(형벌 · 심급 · 임명)에 있다. 시대 설정이 이 값을 채우면 된다.
- 선거권 범위는 `HemiVoters.electorate`가 정하며 이쪽은 그 값을 읽는다.

## 세이브

`pvDistricting`, `pvElectionlaw` 두 칸만 더한다. 처음 상태와 같으면 적지 않는다. 칸이 없는 옛 세이브는 지금 선거구를 그대로 쓰고, 깨진 값은 읽을 때 기본값으로 고친다.
