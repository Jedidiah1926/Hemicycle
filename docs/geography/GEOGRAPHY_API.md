# 공간 데이터 엔진 API

모든 기능이 같은 지도를 보게 하는 공통 엔진입니다. 기본 단위는 세계지도의 도형 하나, 곧 **프로빈스**입니다.

- 자료 형식: [DATA_SCHEMA.md](DATA_SCHEMA.md)
- 다른 기능에서 쓰는 법: [INTEGRATION_GUIDE.md](INTEGRATION_GUIDE.md)
- 검증 결과: [../qa/GEOGRAPHY.md](../qa/GEOGRAPHY.md)

| 층 | 파일 | 하는 일 |
|---|---|---|
| 엔진 | `frontend/src/core/geography/` | 읽기, 명령, 통계, 경로, 역사, 저장 형식. DOM도 전역 변수도 쓰지 않습니다 |
| 다리 | `frontend/shared/geography-bridge.ts` → `js/geography-bridge.js` | 게임의 원본(지도, 경제권, 전쟁, 선거구)과 엔진을 잇습니다. 전역 `window.HemiGeography` |
| 화면 | `frontend/screens/features/geography.jsx` | 세계 › 지리. 엔진에 명령만 보냅니다 |

타입은 모두 `frontend/src/core/geography/types.ts`에 있습니다. TypeScript에서는 `import type { Atlas, Command } from '../geography'`, 전역 스크립트에서는 `type Atlas = import('../src/core/geography').Atlas`로 가져옵니다.

## 시작하기

```js
const G = window.HemiGeography, a = G.atlas // 지도가 없으면 null
a.owner('p12')                    // 법적 영유국 ID, 없으면 ''
a.value('p12', 'population')      // { value: 120000, origin: 'record' } 또는 null
G.edit({ do: 'occupy', keys: ['p12'], to: 'fra' })
G.subscribe((e) => { if (e.changes.some((c) => c.facet === 'owner')) redraw() })
```

`G.atlas`는 부를 때마다 다른 기능이 바꾼 값을 먼저 받아들입니다. 오래 들고 있지 말고 쓸 때마다 읽으세요. 지도를 새로 불러오면 다른 객체가 됩니다.

## 읽기 — `G.atlas`

### 프로빈스

| 함수 | 결과 |
|---|---|
| `keys()` · `size` · `has(key)` | 지금 있는 프로빈스 |
| `resolve(key)` | 합쳐져 없어진 ID면 이어받은 ID, 모르는 ID면 `null` |
| `name(key, lang?)` | 그 언어의 이름. 없으면 지도의 이름, 그것도 없으면 ID |
| `record(key)` | 엔진에 적힌 값만. 칸이 없으면 자료가 없는 것입니다 |
| `value(key, field)` | `{ value, origin }` 또는 `null`. 경제권 · 지역구 자료까지 본 최종 값입니다. `origin`은 `record` 적힌 값, `external` 다른 기능의 값, `derived` 어림한 값 |
| `kind(key)` · `coast(key)` · `area(key)` · `density(key)` | 땅과 바다, 해안, km² 넓이, 명/km² |
| `idColor(key)` · `byColor('#rrggbb')` | 식별색과 그 반대 |
| `shape(key)` · `shapes()` · `inside(key, x, y)` | 도형 |

### 소유와 소속

| 함수 | 결과 |
|---|---|
| `owner(key)` | 법적 영유국 |
| `control(key)` · `occupier(key)` | 따로 적힌 실효 지배국, 군사 점령국. 없으면 `''` |
| `controller(key)` | 실제로 쥔 나라. 점령국, 실효 지배국, 영유국 차례 |
| `claims(key)` · `shared(key)` | 영유권 주장국 목록, 공동 관리 `[나라, 몫][]` |
| `capital(country)` | 수도 프로빈스 |
| `place(key)` | `{ country, units, key }`. `units`는 위에서 아래 차례이고 비어 있을 수 있습니다 |
| `unit(id)` · `units(level?)` · `children(id)` · `lineage(id)` · `unitKeys(id)` | 행정구역. `unitKeys`는 하위 구역까지 셉니다 |
| `layer(id)` · `layers()` · `zones(key, layer)` | 겹치는 구획. `zones`는 `[구역, 몫][]` |
| `facet(facet, key)` · `members(facet, value)` · `groups(facet)` | 위의 것을 한 가지 방법으로 읽습니다. 색인이 있어 빠릅니다 |

`facet`은 `owner` `control` `occupier` `claims` `shared` `admin` `parent` `zone/<구획 ID>`입니다.

### 위치 찾기

| 함수 | 결과 |
|---|---|
| `borders(key)` | `Map<이웃, 맞닿은 길이>` |
| `pick(x, y)` · `within([x1, y1, x2, y2])` · `nearest(x, y, n, accept?)` | 점, 상자, 가까운 곳. 공간 색인을 씁니다 |
| `search(글자, 개수?)` | 이름과 ID |
| `topology.site(key)` | 중심점 `x` `y`, 넓이와 상자 `geo.area` `geo.box`, 둘레 `outer` |

### 통계 — `HemiElection.geography`

| 함수 | 결과 |
|---|---|
| `stats(atlas, keys)` | 인구, 넓이, 생산, 밀도, 도시화율 등. 합은 `{ value, known, missing, partial }`로 모르는 곳의 수를 함께 줍니다 |
| `statsBy(atlas, facet)` | 나라별, 행정구역별, 구역별 통계. 걸친 프로빈스는 몫만큼 셉니다 |
| `crosswalk(atlas, from, to, 'population' \| 'area')` | 두 구획이 겹치는 비율표 |
| `transferValues(walk.rows, 값)` | 비율표로 값을 옮깁니다. 예: 선거구 득표를 주별로. 옮길 곳이 없는 몫은 `rest` |
| `pickColor(쓰는 색들)` | 이미 쓰는 색과 가장 먼 표시색 |

### 이동 — `G.network`

| 함수 | 결과 |
|---|---|
| `route(from, to, { mode, pass })` | 가장 빠른 길 `{ steps, days, length, km }`. `mode`는 `any` `land` `sea`, `pass(key)`가 `false`인 곳은 지나지 않습니다. 길이 없으면 `null`. 배로 닿은 단계는 `sea: true` |
| `reach(from[], { days })` | 걸리는 날 `Map` |
| `components(keys)` | 땅으로 이어진 덩어리 |
| `territory(country, 'owner' \| 'controller')` | 본토 `main`, 섬 `island`, 월경지 `exclave`와 단절 여부 `linked`, 둘러싼 나라 `within` |
| `neighbours(country, by?)` | 맞닿은 나라와 국경 길이. 다리로만 이어진 나라는 `G.crossings()` |
| `access(key)` | 행정 접근성 0–100. 적힌 값이 없으면 수도와 지방 중심지까지의 이동 시간으로 어림합니다 |
| `links(key)` | 바로 갈 수 있는 곳 `{ land, sea }` |

걸리는 날과 접근성은 **게임 설계값**입니다. 실제 교통 통계가 아닙니다.

### 지난 날의 지도

`atlas.at(day)`는 그날이 끝났을 때의 읽기 전용 지도입니다. `facet` `controller` `shape` `record` `keys` `changed`가 있습니다. `atlas.history()`는 기록 목록입니다. `day`는 `HemiCalendar.dayOfKey()`의 날 번호입니다.

## 쓰기 — `G.edit(명령 | 명령[], meta?)`

공간 데이터를 고치는 길은 이것 하나입니다. 여러 명령은 **한 묶음**으로 처리합니다. 하나라도 틀리면 아무것도 바뀌지 않습니다.

```js
const r = G.edit([
  { do: 'unit.add', unit: { level: 'state', name: '갑주' }, keys: ['p1', 'p2'] },
  { do: 'claim', keys: ['p9'], by: 'fra', on: true },
], { source: 'treaty', note: '을 조약' })
if (!r.ok) console.warn(r.code, r.at) // 예: 'unknown-province' 'p9'
else r.created // 새로 생긴 ID
```

`meta`는 모두 선택입니다.

| 칸 | 뜻 |
|---|---|
| `source` | 누가 바꿨는가. 적지 않으면 사람이 화면에서 고친 것으로 보고 실행 취소에 넣습니다. **시뮬레이션은 반드시 적으세요** |
| `day` | 날 번호. 적지 않으면 게임의 오늘 |
| `note` · `kind` | 역사에 남길 설명과 종류 |
| `record` | `false`면 역사에 적지 않습니다 |

명령의 타입은 다음과 같습니다.

```ts
export type Command =
  | { do: 'transfer' | 'control' | 'occupy'; keys: Key[]; to: Id }
  | { do: 'claim'; keys: Key[]; by: Id; on: boolean }
  | { do: 'share'; keys: Key[]; parts: Share[] }
  | { do: 'country.merge'; from: Id; to: Id }
  | { do: 'country.capital'; country: Id; key: Key | null }
  | { do: 'assign'; keys: Key[]; unit: Id }
  | { do: 'unit.add'; unit: Omit<Unit, 'id'> & { id?: Id }; keys?: Key[] }
  | { do: 'unit.update'; id: Id; patch: Partial<Omit<Unit, 'id' | 'level'>> }
  | { do: 'unit.remove'; id: Id }
  | { do: 'unit.merge'; from: Id[]; to: Id }
  | { do: 'levels'; levels: Level[] }
  | { do: 'layer.add'; layer: Pick<Layer, 'id' | 'kind' | 'name'> & Partial<Layer> }
  | { do: 'layer.update'; id: Id; patch: Partial<Pick<Layer, 'name' | 'names' | 'basis' | 'mixed'>> }
  | { do: 'layer.remove'; id: Id }
  | { do: 'zone.add'; layer: Id; zone: Omit<Zone, 'id'> & { id?: Id }; keys?: Key[] }
  | { do: 'zone.update'; layer: Id; id: Id; patch: Partial<Omit<Zone, 'id'>> }
  | { do: 'zone.remove'; layer: Id; id: Id }
  | { do: 'zone.merge'; layer: Id; from: Id[]; to: Id }
  | { do: 'zone.assign'; layer: Id; keys: Key[]; zone: Id }
  | { do: 'zone.shares'; layer: Id; key: Key; parts: Share[] }
  | { do: 'record'; keys: Key[]; patch: { [K in Field]?: ProvinceRecord[K] | null } }
  /** 사람이 옮겨 간다. 두 곳의 인구 합은 그대로다 */
  | { do: 'migrate'; from: Key; to: Key; people: number }
  | { do: 'scale'; km: number | null }
  | { do: 'link.add'; link: Omit<Link, 'id' | 'open'> & { id?: Id; open?: boolean } }
  | { do: 'link.update'; id: Id; patch: Partial<Omit<Link, 'id'>> }
  | { do: 'link.remove'; id: Id }
  | { do: 'split'; key: Key; line: [Point, Point]; names?: string[]; weights?: number[] }
  | { do: 'merge'; keys: Key[]; into: Key; mix?: boolean }
```

알아 둘 것

- `transfer`는 법적 영유국만 바꿉니다. 새 영유국이 이미 점령하거나 지배하던 땅이면 그 점령이 끝납니다. 제3국의 점령은 그대로입니다. `occupy`와 `control`은 영유국을 건드리지 않습니다. `to: ''`는 해제입니다.
- `record`의 `null`은 "자료 없음"으로 되돌리고 `0`은 실제 값 0입니다.
- `split`과 `merge`는 한 묶음에 하나만 넣습니다. 넓은 조각이 원래 ID를 지킵니다.
- `merge`는 영유국과 지배국이 같아야 합니다. 구역이 다르면 `mixed-zone`으로 거절하고 `mix: true`면 몫이 큰 구역(나뉠 수 있는 구획이면 몫대로)에 넣습니다.

실패 코드: `unknown-province` `unknown-country` `unknown-unit` `unknown-zone` `unknown-layer` `unknown-link` `unknown-entry` `bad-value` `bad-id` `duplicate` `bad-parent` `in-use` `managed`(다른 기능이 원본) `shares` `same` `no-cut` `mixed-owner` `mixed-zone` `apart` `chain` `empty`. 화면 글자는 `pv.geography.err_<코드의 -를 _로>`에 있습니다.

그 밖의 쓰기

| 함수 | 뜻 |
|---|---|
| `G.undo()` · `G.redo()` · `G.canUndo` · `G.canRedo` | 사람이 고친 것만, 같은 날짜 안에서 |
| `G.recall({ day, facet, keys, from, to, note })` | 지금 지도를 바꾸지 않고 지난 일을 적습니다. 그날의 상태와 맞지 않으면 `chain` |
| `G.forget(id)` | 적어 넣은 지난 일을 지웁니다 |

## 변경 이벤트

`G.subscribe(f)`는 해제 함수를 돌려줍니다. 같은 내용이 `window`의 `hemi-geography-changed` 이벤트로도 나갑니다. 실행 취소처럼 전체가 바뀐 때는 창 이벤트의 `detail`이 `null`입니다. 모두 다시 읽으세요.

```ts
interface GeoEvent {
  revision: number; source: string; day: number | null
  changes: { facet: Facet; key: Key; from: string; to: string }[]  // 묶음 전체의 순변화
  records: Key[]                                                     // 속성이 바뀐 곳
  structure: null | { removed, added, reshaped, successor, parent, share }
  definitions: ('units' | 'layers' | 'links' | 'levels' | 'scale' | 'capitals')[]
}
```

- `successor`: 합쳐져 없어진 ID → 이어받은 ID. `parent`: 새 ID → 나뉘기 전 ID. `share`: 나뉜 조각이 가진 인구와 생산의 몫
- 이벤트는 모든 원본에 적은 뒤에 나갑니다. 이벤트 안에서 `G.atlas`를 읽으면 바뀐 값입니다.
- 계산 결과를 담아 둘 때는 `atlas.version('owner', 'shapes', …)`을 열쇠로 쓰세요. 그 항목이 바뀐 때만 늘어납니다. 쓸 수 있는 이름은 facet, `shapes`, `records`, `units`, `layers`, `links`, `capitals`, `history`입니다.

## 그 밖의 `G` 함수

| 함수 | 쓰는 곳 |
|---|---|
| `district(key)` | 이 프로빈스와 이어진 우리나라 지역구 ID. 없으면 `''` |
| `bridges()` | 다리로 이어진 지역구 쌍 → 선거구 획정 |
| `crossings()` | 다리로 이어진 나라 쌍 → 국제관계의 이웃 |
| `terrain(key)` | 전쟁 지도에 더할 기반시설, 항만, 연결 |
| `day()` | 오늘의 날 번호, 날짜가 없으면 `null` |
| `touch('provinces' \| 'notes')` · `imported()` · `store()` | 지도와 전쟁 화면이 부르는 연결 함수. 새 기능은 쓰지 않습니다 |

## 게임 없이 쓰기

테스트와 도구는 엔진만 쓸 수 있습니다.

```ts
import { createAtlas, createNetwork } from './core/geography'
const atlas = createAtlas({ shapes, viewBox: [0, 0, 1000, 600], owners, saved })
const net = createNetwork(atlas)
```

`Input`의 나머지 칸: `names` 지도 이름, `country` 나라 ID 검사, `external` 다른 기능이 계산하는 속성, `fixed` · `managed` 엔진이 고칠 수 없는 속성과 소속, `elsewhere` 다른 칸에 저장되는 속성. `saved`는 `atlas.save()`의 결과입니다.
