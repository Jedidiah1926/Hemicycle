# 공간 데이터 연결 안내

F-2, F-3, F-4와 프로젝트 E, 그리고 이미 있는 기능이 공간 엔진을 쓰는 법입니다. 함수 목록은 [GEOGRAPHY_API.md](GEOGRAPHY_API.md)에 있습니다.

## 지켜야 할 것

1. 지도 도형을 따로 재지 마세요. 이웃, 중심점, 넓이, 경로는 엔진에서 읽습니다.
2. 영유국은 `owner`, 실제로 쥔 나라는 `controller`입니다. 세금과 징집처럼 실제 지배가 필요한 계산은 `controller`를 씁니다.
3. 고칠 때는 `HemiGeography.edit`만 씁니다. `atlas.doc`에 직접 적지 않습니다.
4. 시뮬레이션이 고칠 때는 `source`를 적습니다. 적지 않으면 사람이 고친 것으로 봅니다.
5. `null`은 모르는 값입니다. 0으로 바꾸지 말고 계산에서 빼거나 "자료 없음"으로 보여 주세요.
6. 프로빈스 ID를 저장하는 기능은 분할과 병합을 따라가야 합니다(아래).
7. 지도가 없는 게임도 있습니다. `HemiGeography.atlas`가 `null`이면 예전처럼 작동해야 합니다.

## 원본이 어디인가

같은 값을 두 곳에서 따로 관리하지 않습니다. 원본이 아닌 쪽에서 고치면 원본에 적습니다.

| 값 | 원본 | 엔진에서 고치면 |
|---|---|---|
| 영유국 | `HemiWorldMap` | `applyOwners`로 적습니다 |
| 점령 | 전쟁이 켜져 있으면 `HemiWar`, 꺼져 있으면 엔진 | `HemiWar.hold`로 적습니다 |
| 권역 · 주, 지형, 고도 | 세계지도 | `applyProvinces`로 적습니다 |
| 경제권 배정 | 세계 › 경제권 | 거절합니다(`managed`) |
| 지역구와 이어진 땅의 인구 · 생산 · 산업 | 경제(지역구) | 거절합니다(`managed`) |
| 경제 자료가 있는 땅의 인구 · 생산 · 산업 · 기반시설 | `HemiEconZones` | 그 칸에도 적습니다 |
| 전쟁 화면이 도형에 적은 기반시설 · 항만 · 인구 · 해안 | 도형의 `province` | 그 칸에도 적습니다 |
| 선거구 | `HemiElectoral` | 거절합니다(`managed`) |
| 그 밖 | 엔진 | — |

## 지금 연결된 기능

| 기능 | 연결 |
|---|---|
| 선거구 획정 (A) | 다리와 해협으로 이어진 지역구를 이어진 땅으로 봅니다. 확정된 안은 `ext.electoral.house` 구획으로 보입니다. 획정은 행정구역과 작전구역을 바꾸지 않습니다 |
| 전쟁 (C) | 부대 이동과 보급이 엔진의 기반시설, 항만, 연결을 읽습니다. 점령과 강화 조약의 영토 이전이 역사에 남습니다. 땅을 나누거나 합치면 부대, 전투, 전선, 보급소가 따라갑니다 |
| 국제관계 · 무역 | 다리로 이어진 나라도 이웃이 됩니다. 이웃 관계는 외교와 무역 거리에 쓰입니다 |
| 경제권 · 기반시설 | 인구, 생산, 산업, 기반시설을 함께 씁니다. 경제권은 `ext.economic` 구획으로 보입니다 |
| 지방정부 · 지역별 득표 | `HemiGeography.district(key)`로 지역구를 찾습니다. 세계 › 지리는 이 길로 지역의 정당 지지를 보여 줍니다 |
| 인구 이동 | `migrate` 명령. 두 곳의 합이 같습니다. 이동량을 정하는 모형은 없습니다 |
| 시나리오 메이커 | 조건 `geo_hold`(지역 지배 비율), `geo_parts`(영토 조각 수), 효과 `geo_give`(양도 · 점령), `geo_free`(점령 끝) |
| 지도 메이커 | `.hemimap`에 공간 자료가 함께 들어갑니다. 예전 파일도 그대로 열립니다 |

세계 지도 위에 그리는 기능은 [지도 그리기 엔진](RENDERER.md)의 "다른 기능에서 쓰기"를 따르세요. 프로빈스가 400개를 넘으면 모든 프로빈스의 SVG 도형이 있지 않습니다.

## 자주 쓰는 연결

### 프로빈스마다 값을 가진 기능

값을 자기 세이브 칸에 `{ 프로빈스 ID: 값 }`으로 두고 분할과 병합을 따라갑니다.

```js
HemiGeography.subscribe((e) => {
  const s = e.structure
  if (!s) return
  // 나뉨: 합이 의미 있는 값은 몫대로 나눕니다. 비율은 그대로 복사합니다
  for (const [fresh, from] of Object.entries(s.parent)) {
    const all = D.jobs[from] || 0
    D.jobs[fresh] = all * s.share[fresh]
    D.jobs[from] = all - D.jobs[fresh]
  }
  // 합쳐짐
  for (const [gone, into] of Object.entries(s.successor)) {
    D.jobs[into] = (D.jobs[into] || 0) + (D.jobs[gone] || 0)
    delete D.jobs[gone]
  }
})
```

불러온 세이브에 오래된 ID가 있으면 `atlas.resolve(id)`로 옮깁니다.

지도를 통째로 바꾸거나 실행 취소한 때는 `subscribe`에 오지 않습니다. `window`의 `hemi-geography-changed`(`detail === null`)와 `hemi-world-map-changed`도 들으세요.

### 나라 · 권역 단위의 값

저장하지 말고 그때 셉니다.

```js
const a = HemiGeography.atlas, S = HemiElection.geography
const mine = S.stats(a, a.keys().filter((k) => a.controller(k) === id))
if (mine.population && !mine.population.missing) … // 모두 알 때만 나라의 합으로 씁니다
S.statsBy(a, 'admin').get(unitId)
```

### 두 구획 사이에서 값 옮기기

```js
const walk = S.crosswalk(a, 'zone/electoral1', 'admin', 'population')
const { to, rest } = S.transferValues(walk.rows, { z1: 51000, z2: 48000 }) // 선거구 득표 → 행정구역
```

인구 비율대로 나눈 **추정**입니다. 화면에 그렇게 적으세요. `walk.missing`은 인구를 몰라 빠진 곳입니다.

### 기술 · 기반시설 · 자원

```js
HemiGeography.edit({ do: 'record', keys, patch: { infra: 70, transport: { rail: 3 } } }, { source: 'tech' })
HemiGeography.edit({ do: 'link.add', link: { kind: 'tunnel', a, b, name } }, { source: 'tech' })
```

- `transport`와 `resources`는 통째로 바뀝니다. 일부만 바꿀 때는 `atlas.value()`로 읽은 값에 합치세요.
- 자원 ID는 국제 무역의 상품 ID를 쓰면 이름이 자동으로 나옵니다.
- 프로빈스마다 다른 값을 적을 때는 명령을 배열 하나로 모으세요. 이벤트와 저장이 한 번만 일어납니다.
- 결과 코드가 `managed`이면 그 땅은 지역구가 원본입니다. 경제 모듈을 통해 바꾸세요.

### 새 구획을 만드는 기능

기능이 원본을 갖는 구획(예: 자동으로 계산한 기후대)은 `atlas.syncLayer({ id: 'ext.<모듈>.<이름>', kind, name, zones, of })`로 올립니다. 저장되지 않고 사용자가 고칠 수 없으므로, 지도를 연 뒤와 값이 바뀔 때 다시 올립니다. 사용자가 고쳐도 되는 구획은 `layer.add` 명령으로 만듭니다.

### 지도에 그리기

`HemiWorldMap.attach(board, 'id')`로 지도에 층 하나를 더합니다. `board`는 `fill(key)` `label(key)` `mount()` `show(켜짐)` `pick()` `order()` `view()`를 가집니다. `geography.jsx`와 `war.jsx`가 예입니다. 고를 층의 단추는 `world-map.jsx`의 도구 줄에 `data-wm-layer="id"`로 더합니다.

## 구역 1만 개에서 쓰기

- 프로빈스마다 `route()`를 부르지 말고 `reach()`를 한 번 부르세요.
- 나라마다 `stats()`를 부르지 말고 `statsBy('owner')`를 한 번 부르세요.
- 결과는 `atlas.version(…)`을 열쇠로 담아 두세요.
- 처음 이웃을 잴 때만 시간이 걸립니다. 그 뒤의 분할과 병합은 바뀐 곳 둘레만 다시 잽니다.

## 충돌하기 쉬운 곳

- 번역 키 `pv.geography.*`, 시나리오 ID `geo_*`, CSS `gg-*`, DOM ID `contentGeography` · `subTabGeography`를 이 모듈이 씁니다.
- `sim.geo.*`는 PR #22의 키입니다. 읽기만 하고 바꾸지 않았습니다.
- `world-map.jsx`의 `attach(board)`는 인자 하나로 부르면 예전처럼 전쟁 층입니다.
