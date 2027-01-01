# 공간 데이터 형식

## 어디에 저장되나

공간 데이터는 세이브와 지도 파일(`.hemimap`)의 **세계지도 안**에 들어갑니다. 새 세이브 칸은 없습니다.

| 자료 | 원본 | 세이브 위치 |
|---|---|---|
| 도형, 지도 이름 | 세계지도 | `worldMap.preset.district` |
| 법적 영유국 | 세계지도 | `worldMap.owners` |
| 권역 · 주 이름, 지형, 지형색, 고도 | 세계지도. 엔진과 양쪽에서 고칩니다 | `worldMap.extra.provinceGeography` |
| 경제권과 경제권 배정 | 세계 › 경제권 | 세계지도의 경제권 칸 |
| 구역 경제 자료 | 세계 › 경제권 | `zoneEconomy` |
| 전쟁 중의 점령 | 세계 › 전쟁 | `pvWar` |
| 선거구 | 투표 › 선거구 획정 | `pvDistricting` |
| **그 밖의 전부** | **공간 엔진** | **`worldMap.extra.geography`** (지도 파일에서는 `worldMap.geography`) |

엔진에서 아무것도 고치지 않았으면 `geography` 칸을 만들지 않습니다.

## `GeoDoc` (version 1)

`version`과 `serial` 말고는 모두 생략할 수 있습니다. 빈 칸은 저장하지 않습니다.

```json
{
  "version": 1,
  "serial": 12,
  "scale": 2.5,
  "levels": [{ "id": "region" }, { "id": "state" }, { "id": "county", "names": { "ko": "군", "en": "County" } }],
  "units": {
    "u1": { "id": "u1", "level": "region", "name": "북부" },
    "u2": { "id": "u2", "level": "state", "name": "갑주", "parent": "u1", "capital": "p3", "color": "#3a7ca5", "country": "aaa" }
  },
  "admin": { "p1": "u2", "p2": "u2", "p3": "u2" },
  "capitals": { "aaa": "p3" },
  "records": { "p1": { "names": { "ko": "가나", "en": "Gana" }, "population": 120000, "urban": 62.5, "source": { "kind": "test" } } },
  "control": { "p8": "bbb" },
  "occupier": { "p9": "bbb" },
  "claims": { "p9": ["aaa", "ccc"] },
  "shared": { "p7": [["aaa", 0.5], ["bbb", 0.5]] },
  "layers": {
    "electoral1": {
      "id": "electoral1", "kind": "electoral", "name": "하원 선거구", "mixed": true, "basis": "population",
      "zones": { "z1": { "id": "z1", "name": "제1구" }, "z2": { "id": "z2", "name": "제2구" } },
      "of": { "p1": "z1", "p2": [["z1", 0.7], ["z2", 0.3]] }
    }
  },
  "links": [{ "id": "l1", "kind": "bridge", "a": "p3", "b": "p11", "open": true, "name": "큰 다리" }],
  "retired": { "p5": "p4" },
  "history": [
    { "id": "h1", "day": 738886, "kind": "occupation", "source": "war", "changes": [{ "facet": "occupier", "from": "", "to": "bbb", "keys": ["p9"] }] }
  ]
}
```

위의 나라와 숫자는 설명용 가상 자료입니다.

### 행정 계층

- `levels`는 위에서 아래 차례이고 8개까지입니다. 기본은 `region`(권역), `state`(주)입니다.
- `admin`에는 프로빈스가 **바로** 속한 구역 하나만 적습니다. 상위 구역은 `parent`로 찾습니다.
- 단계를 건너뛸 수 있습니다. 주가 없는 나라는 프로빈스를 권역에 바로 넣고, 도시국가는 `admin`을 비웁니다.
- 행정구역은 영유국과 별개입니다. 점령지에 점령국의 행정구역을 둘 수 있습니다. `country`는 그 구역을 정한 나라이고 참고용입니다.

### 특수 지역

| 경우 | 적는 방법 |
|---|---|
| 해외 영토 · 자치 지역 · 국제 관리 · 비무장 · 조차지 | `records[].status`: `overseas` `autonomous` `international` `demilitarized` `leased` |
| 월경지 · 섬 | 적지 않습니다. `network.territory()`가 도형으로 판단합니다 |
| 분쟁 지역 | `claims` |
| 공동 관리 지역 | `shared`, 몫의 합은 1 이하 |
| 점령 지역 | `occupier`. 점령이 아닌 실효 지배는 `control` |
| 해양 구역 | `records[].kind`: `sea` `lake`, `waters`: `internal` `territorial` `eez` `high` |
| 무주지 | 영유국 없음 |

### 프로빈스 속성 — `records`

**칸이 없으면 자료가 없는 것이고 0은 실제 값입니다.** 읽을 때 범위를 벗어난 값은 고치지 않고 버립니다.

| 칸 | 형식 | 합칠 때 | 나눌 때 |
|---|---|---|---|
| `names` | `{ ko, en, … }` | 남는 곳의 이름 | 원래 ID만 |
| `rgb` | `#rrggbb` 식별색 | 남는 곳 | 원래 ID만 |
| `kind` `waters` `status` `terrain` `terrainColor` `climate` `soil` `cover` | 아래의 낱말, 색 | 넓은 쪽 | 그대로 |
| `elevation` `depth` | m, −12,000–12,000 · 0–12,000 | 넓이 가중 평균 | 그대로 |
| `rivers` | 이름 목록 | 합집합 | 그대로 |
| `coast` | 참 · 거짓 | 하나라도 해안이면 참 | 그대로 |
| `surface` | km² | 합 | 넓이대로 |
| `population` | 정수 | 합 | 넓이 또는 `weights`대로. 한 명도 사라지지 않습니다 |
| `urban` | % | 인구 가중 평균 | 그대로 |
| `output` | 게임의 생산 단위 | 합 | 인구와 같은 몫 |
| `industry` | `{ agri, manuf, service }` 합 1 | 생산 가중 평균 | 그대로 |
| `resources` | `{ 자원 ID: 양 }` | 자원마다 합 | 인구와 같은 몫 |
| `infra` · `access` | 0–100 | 넓이 · 인구 가중 평균 | 그대로 |
| `transport` | `{ road, rail, port, air }` 0–5 | 큰 값 | 그대로 |
| `source` | `{ kind, ref, year }` | 모두 같을 때만 | 그대로 |
| `partial` | 일부만 아는 칸의 이름 | 모르는 곳과 합치면 더해집니다 | 그대로 |

낱말

- `terrain`: plains forest hills mountain plateau desert wetland farmland urban ice water ocean
- `climate`: tropical arid temperate continental polar
- `soil`: loam clay sand silt peat chalk rock permafrost
- `cover`: cropland forest grassland shrub wetland built bare snow water
- `source.kind`: `official` 공식 통계, `estimate` 추정, `fiction` 창작, `test` 시험용

기후, 토양, 피복은 모드와 시대 확장이 새 ID를 쓸 수 있습니다. 모르는 ID는 그대로 보이고 지워지지 않습니다.

**공식 자료를 넣을 때는 `source.ref`에 출처를 적습니다.** 시험 자료는 반드시 `test`로 적습니다. 이 저장소의 시험 지도는 `fixtures.ts`가 만든 가상 격자뿐입니다.

### 색

네 가지 색은 서로 다른 칸에 있고 대신 쓰지 않습니다.

| 색 | 자리 | 쓰는 곳 |
|---|---|---|
| 식별색 | `records[].rgb`. 없으면 ID에서 계산하고 겹치면 다른 색을 적습니다 | 데이터 확인, RGB 지도 |
| 국가색 | 세계지도의 국가색 | 정치 지도 |
| 지형색 | `terrainColor`, 없으면 지형의 기본색 | 지형 지도 |
| 정당색 | 정당 자료 | 선거 지도 |

새 행정구역과 구역의 색은 위 색과 먼 것을 골라 줍니다(`pickColor`).

### 겹치는 구획 — `layers`

- `kind`: electoral economic military culture language religion climate basin trade timezone custom
- `mixed`가 참이면 프로빈스 하나를 여러 구역에 나눌 수 있습니다. 몫의 합이 1보다 작으면 나머지는 어느 구역에도 들지 않습니다.
- `basis`는 몫을 곱하는 기준입니다(`population` 또는 `area`).
- 시간대 구역의 `value`는 협정 세계시와의 차이(분)입니다.
- ID가 `ext.`로 시작하는 구획은 다른 기능이 원본이고 저장하지 않습니다. 사용자 구획에는 이 머리말을 쓸 수 없습니다.

### 역사 — `history`

지도 전체를 복사하지 않습니다. 기록 하나는 `무엇이, 어디서, 무엇으로` 바뀌었는지만 담습니다. 지난 날의 지도는 지금 지도에서 기록을 거꾸로 따라가 만듭니다.

- `kind`: border cession return control occupation liberation claim admin zone district split merge unify secede
- 같은 변화를 겪은 프로빈스는 한 줄로 묶습니다.
- 분할과 병합만 `structure`에 바뀌기 전 도형과 속성을 그 프로빈스만큼 적습니다.
- 3,000개를 넘으면 오래된 것부터 하나로 줄입니다. 합친 날짜보다 앞선 중간 모습은 사라지지만 처음과 끝은 맞습니다.
- 인구 같은 속성의 지난 값은 적지 않습니다(분할 · 병합 직전 값은 예외).

## ID 규칙

- 프로빈스 ID는 지도 도형의 `key`입니다. 이름을 바꾸거나 주인이 바뀌어도 그대로입니다.
- 새로 나뉜 프로빈스는 `<원래 ID>.p<번호>`입니다.
- 합쳐져 없어진 ID는 `retired`에 남고 **다시 쓰지 않습니다**. 오래된 ID를 가진 기능은 `atlas.resolve(id)`로 옮깁니다.
- 행정구역, 구획, 구역, 연결의 ID는 영문, 숫자, `_` `.` `-`로 64자까지입니다.

## 옮기기 규칙

| 받은 자료 | 처리 |
|---|---|
| `geography` 칸이 없는 세이브 · 지도 | 그대로 엽니다. 예전 `region` · `state` 글자는 행정구역으로 읽습니다. 고치기 전에는 저장 내용이 바뀌지 않습니다 |
| `version`이 낮음 | `document.ts`의 `MIGRATIONS`를 한 단계씩 거칩니다 |
| `version`이 높음 | 읽기 전용으로 열고 원본을 그대로 다시 저장합니다 |
| 망가진 줄 | 그 줄만 버리고 나머지를 살립니다. `atlas.dropped`가 버린 수입니다 |
| 지도에 없는 프로빈스 | 다른 곳에 붙이지 않고 버립니다 |

형식을 바꿀 때의 규칙

1. 새 칸을 더하는 것만으로 충분하면 판을 올리지 않습니다. 모르는 칸은 예전 판에서 사라지므로 잃어도 되는 값일 때만 그렇게 합니다.
2. 칸의 뜻이나 모양이 바뀌면 `VERSION`을 올리고 `MIGRATIONS` 끝에 함수 하나를 더합니다. 이미 있는 함수는 고치지 않습니다.
3. 예전 판의 예를 `geography.test.ts`에 남깁니다.
