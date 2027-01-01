# 전쟁 · 대전략 통합 문서

전쟁 모듈이 다른 시스템과 만나는 자리를 정리했습니다. 계산은 `frontend/src/core/warfare/`, 화면과 연결은 `frontend/screens/features/war.jsx`에 있습니다.

## 데이터가 오가는 곳

| 상대 | 읽는 것 | 쓰는 것 |
|---|---|---|
| 외교 (`core/international`) | 나라 상태, 관계, 조약, `warView` | 관계 변화, `peace` 조약, `World.strain`(생산 · 운송 · 군 주문), `World.engaged`(교전 중인 상대와 조약의 값) |
| 국제무역 | 품목 재고, 생산 | 식량 · 연료 · 무기를 나라의 재고에서 뺀다. 따로 둔 재고는 없다 |
| 경제 | 국방 지출 | `HemiWar.cost(dt)`를 의무 지출 `war` 또는 수입 `_war`로 더한다. 영토가 바뀌면 GDP를 그 몫만큼 바꾼다 |
| 세계지도 | 구역 모양, 영토 | 강화 조약이 발효하면 `applyOwners`로 영토를 바꾼다. 점령은 지도의 영토를 바꾸지 않는다 |
| 의회 | 의석, 여당, 이념 순서 | 개전 · 긴급 개전 승인 · 동원 법안 |
| 시민사회 | | `civil.api.start`로 반전 시위 |
| 군부 | 장교와 충성도, 군정 여부 | 개전 명령의 충성도 비용 |
| 언론 · 여론 | 언론 자유, 검열 | 외교 기록에 `how: 'war:…'`로 적는다. 기존 `foreign:event` 연결이 여론 · 군 · 시민 · 기업에 전한다 |

`strain`과 `engaged`는 매주 다시 계산하므로 세이브에 넣지 않습니다.

## 프로젝트 D (시대 확장)

```ts
HemiWar.useCatalog({
  id: 'era:1914',
  catalog: () => ({ version: 1, units: [/* UnitType */], terrains: [/* Terrain */] }),
  access: (country) => ['rifle', 'railway'],   // UnitType.requires와 비교. null이면 제한 없음
  modifiers: (country) => ({ attack: 1, defense: 1, speed: 1, supply: 1, organization: 1 }),
})
HemiWar.useCatalog(null)   // 기본 부대로 돌아가기
```

- 시작할 때 `window.HemiEra?.military?.()`를 한 번 읽습니다. 함수가 없으면 기본 부대를 씁니다.
- 기술 수준이 바뀌면 같은 `id`로 다시 부르면 됩니다.
- 이미 만든 부대는 목록에서 빠져도 계속 쓸 수 있습니다.
- 잘못된 숫자는 기본값으로 바꾸고, 육상 부대가 없는 목록은 쓰지 않습니다.
- 이름은 `pv.war.u_<id>` 번역 키, `name`, `id` 순으로 찾습니다.

## 프로젝트 B (권력집단)

지금은 군부 장교의 평균 충성도만 읽습니다. 군부 · 군수 기업 · 정당 사이의 관계가 들어오면 `war.jsx`의 `stances`와 `env().home`에서 값을 바꿔 읽으면 됩니다. 전쟁이 군부에 주는 영향은 `HemiWar.state.forces[home]`의 `influence`와 `loyalty`에 있습니다.

PR 21과는 `sidenav.jsx`, `credits.jsx`, `tests/release.browser.cjs`와 생성 파일이 겹칩니다. 목록에 항목을 더한 곳이라 양쪽을 모두 남기고 `npm run build`로 다시 만들면 됩니다.

## 프로젝트 A (선거)

영토가 바뀌어도 선거구와 유권자 수는 바꾸지 않습니다. 선거구를 다시 나눠야 하면 `hemi-world-map-changed` 이벤트의 `source: 'war'`를 들으면 됩니다.

## 지도 지형 편집 (PR 22)

`worldMap.extra.provinceGeography`에 지형과 고도가 있으면 전쟁 계산이 읽습니다. 전쟁 화면의 구역 편집에서 정한 지형이 먼저입니다. 습지는 `marsh`, 농지는 `plains`, 얼음은 `hills`로 봅니다. 지형이 없으면 고도 1,500 m부터 산악, 500 m부터 구릉입니다. `water`와 `ocean`은 아직 통행 제한으로 쓰지 않습니다.

## 세이브

- `pvWar`에 저장합니다. 켠 적이 없으면 칸이 없습니다.
- 구역 정보(`shape.province`)는 지도와 함께 저장합니다. 없는 값은 모양에서 짐작합니다.
- 지도를 바꾸면 없어진 구역의 부대를 본국으로 옮기고, 점령 기록을 지웁니다.

## 통합 담당자가 할 일

버전 번호, 공통 업데이트 로그, 개발 체크리스트는 바꾸지 않았습니다. 로드맵도 웹 저장소가 원본이라 그대로 두었습니다.
