# 기술과 연구: 구조와 연동 규격

## 하나의 기술 체계

시대 엔진(`frontend/src/core/eras/`)의 `techs`와 나라별 상태를 그대로 쓰고 그 위에 연구와 보급을 얹었습니다. 기술 목록, 시작 상태, 모드 형식, 저장 칸(`pvEra`)은 하나뿐입니다.

| 파일 (`frontend/src/core/technology/`) | 맡은 일 |
|---|---|
| `catalog.ts` | 기본 기술 215개와 관계, 문헌 |
| `research.ts` | 연구 역량, 기관, 대기열, 차질, 인재, 비용 |
| `diffusion.ts` | 시제품, 보급 한계와 속도, 표준, 수명 · 일자리 · 오염 |
| `government.ts` | 자동일 때와 다른 나라의 선택 |
| `outlook.ts` | 경로, 완료 예정일, 분야별 수준, 지역별 보급, 시대 · 동력 · 도시 · 제도의 독립 표시 |
| `relations.ts` | 외교 관계에서 기술 교류의 폭 |
| `terrain.ts` | 지도 엔진(프로젝트 F)이 읽는 값 |
| `layout.ts` | 테크트리의 고정 자리와 선 |
| `alternate.ts` | 공식 대체역사 콘텐츠 |
| `use.ts` | 보급률, 노후화, 합계 |

화면은 `frontend/screens/features/technology.jsx`(왼쪽, 조작)와 `frontend/src/tech-board.tsx`(오른쪽 그림판)입니다.

## 한 달의 순서

1. 연구: 역량을 대기열과 관심에 나누고, 차질이 나면 진행 일부를 잃습니다. 차질은 다음 시도를 조금 쉽게 합니다.
2. 완성: 시제품(`pilot`)으로 들어갑니다. 이때 나라에 주는 영향은 0입니다.
3. 시장: 첫 제품이 실패할 수 있습니다. 성공하면 보급률 2%에서 시작합니다.
4. 보급(`adoption`): S자 곡선입니다. 비용, 기술 인력, 기반 시설, 함께 쓰는 기술, 제도 가운데 가장 모자란 것이 한계를 정합니다.
5. 일반화: 97%를 넘으면 칸을 지웁니다. **칸이 없는 기술은 널리 쓰이는 것**입니다. 예전 세이브가 그대로 읽히는 까닭입니다.

`tech.<id>` 작용, 생산 방식, 지표에 주는 영향은 모두 보급률에 비례합니다. 기술을 막 얻었다고 전국이 바뀌지 않습니다.

## 프로젝트 F: 지형 인터페이스

`window.HemiTech.terrain`이 `TerrainProvider`입니다. F-1(공간 데이터 엔진, PR #29)의 `docs/geography/INTEGRATION_GUIDE.md`에 맞췄습니다. 지리 엔진의 도시화와 기반시설은 지역별 기술 보급에 반영됩니다. 반대 방향인 이동·물류 계산은 체크리스트 47번에서 다룹니다. `window.HemiGeography`가 없거나 `atlas`가 `null`이면 지도 없이 예전처럼 움직입니다.

```ts
interface TerrainProvider {
  id: 'era'
  version: 1
  country(id: string): TerrainTechnology | null   // 모르는 나라이거나 시대 체계가 꺼져 있으면 null
  region(id: string): TerrainTechnology | null    // 플레이어 나라의 권역(없으면 지역구) id
}
// 게임 안에서만: F-1의 프로빈스 ID. 우리 지역구와 이어진 땅은 권역의 값, 나머지는 영유국의 값
HemiTech.terrain.province(key: string): TerrainTechnology | null
```

| 칸 | 뜻 | 범위 |
|---|---|---|
| `roadCost` | 도로 이동 비용. 포장하지 않은 길이 1 | 0.2–1 |
| `railCost` | 철도 장거리 운송비. 철도가 없으면 1 | 0.15–1 |
| `tunnelAccess` | 산악 때문에 더 드는 비용을 터널과 다리가 없애는 정도 | 0–1 |
| `coldRange` | 신선 식품의 운송 거리 배수 | 1–10 |
| `airAccess` | 섬과 외딴곳의 불리함을 항공 · 해운이 메우는 정도 | 0–1 |
| `informationCost` | 정보 전달 비용 | 0.01–1 |
| `waterRelief` | 담수화와 수리 시설이 물 부족을 메우는 정도 | 0–1 |
| `energyDependence` | 연료에 기대는 정도 | 0–1 |

`null`이면 지도 엔진의 보통 값을 쓰면 됩니다. 계산 도움 함수는 `HemiElection.technology`의 `crossing`, `foodRange`, `remoteness`, `waterShortage`, `newsDelay`, `fuelImports`입니다. 도로 · 철도 · 터널은 그 칸에 실제로 놓였을 때만 값을 낮춥니다.

F-1에서 읽는 것은 `atlas.keys()`, `atlas.value(key, 'population' | 'urban' | 'infra')`, `atlas.owner(key)`, `atlas.version('records', 'shapes')`, `district(key)`입니다. 우리 지역구와 이어진 프로빈스의 도시화와 기반시설을 인구로 가중 평균해 지역별 보급에 씁니다. `null`은 0으로 치지 않고 뺍니다.

기술은 공간 데이터를 고치지 않습니다. 프로빈스의 도로, 철도, 터널은 실제로 지은 것이고, 기술은 그것이 얼마나 도움이 되는지만 정합니다. 그러니 `link.kind`가 `tunnel`이거나 `transport.rail`이 0보다 클 때 `crossing`의 `tunnel`, `rail`을 켜면 됩니다.

## 다른 시스템과의 연결

| 읽는 곳 | 읽는 값 |
|---|---|
| 경제 | 기술을 쓰는 만큼의 생산성, 일자리를 잃은 사람 (`HemiEra.economy`) |
| 예산 | 연구 · 도입 · 보급 · 초빙 · 시범 지역 비용과 고령화 비용 (`HemiEra.cost`) |
| 외교 | 기술 조약 · 신뢰가 교류를 넓히고 기술 제재 · 금수 · 단교가 막음. 막히면 도입 계약이 끝남 |
| 분쟁 | 기술이 반쯤 퍼졌을 때 가장 커지는 다툼. 기존 분쟁 화면에서 처리 |
| 설정 | 정치의 깊이. 자동은 보기만, 안내는 대기열과 큰 방향, 전체는 세부 수치 · 표준 · 계약 · 시범 지역 |
| 스크립트 | 조건 `tech_share`, `tech_level`, 효과 `tech_progress`, `tech_share` |

다른 화면에서 쓸 수 있는 것은 `HemiTech.levels()`, `society()`, `regional(id)`, `channel(나라)`, `queue.add(id)`입니다.

## 대체역사와 DLC

- 스팀펑크 · 디젤펑크 · 사이버펑크는 각자의 강도로 움직이며 서로 막지 않습니다. 시대, 기술 수준, 동력, 도시, 제도를 따로 표시합니다.
- 기본 엔진과 기존 가상 기술, 사용자가 만든 기술은 기본 게임에 있습니다.
- 공식 창작 콘텐츠(기술 14개, 시작 상태 2개)는 `alternate.ts`에 있고 모든 항목에 `technology-alternate-history` 콘텐츠 id가 붙어 있습니다.
- `frontend/src/content/dlc/current.ts`에 이 id가 없으면 **게임 어디에도 나타나지 않습니다**. 지금은 등록된 DLC가 없어 나타나지 않습니다. 등록하면 소유 여부를 기존 DLC 체계가 판단합니다.

## 저장

`pvEra.state.countries[*]`에 `pilot`, `adoption`, `research`가, `pvEra.state`에 `listed`, `elders`가 늘었습니다. `pvTech`에는 기술 기록만 있고, 쓰지 않으면 만들지 않습니다.

예전 세이브를 처음 진행할 때 새로 생긴 기술 가운데 이미 알았을 것(`assumed`)을 채우고, 지표가 움직이지 않도록 차이를 기준값에 넣습니다.
