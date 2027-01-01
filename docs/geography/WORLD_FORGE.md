# 세계 메이커와 세계 제작 엔진

프로젝트 F-2. GIS 자료, 색 지도, 고도 자료로 세계를 만들고 `.hemimap`과 플레이할 수 있는 시나리오로 내보냅니다. 저장 형식은 [공간 데이터 형식](DATA_SCHEMA.md)(F-1)을 그대로 쓰고, 공간 자료는 F-1의 `edit` 명령으로만 적습니다.

## 쓰는 곳

| 곳 | 할 수 있는 일 |
|---|---|
| 제작 › **세계 메이커** (`world.html`) | 열한 단계 전체 |
| **맵 메이커 › GIS · RGB** | 새 형식 가져오기, 고도와 표 얹기. "세계 메이커에서 열기"로 오갈 수 있습니다 |
| **시나리오 메이커 › 시작 나라 › 세계 넣기** | 만든 세계나 `.hemimap` · `.hemiworld` 파일을 시작으로 추가 |
| 게임 **세계 › 지도 › 지도 불러오기** | 새 형식 가져오기, 고도와 표 얹기 |

## 파일 형식과 쓰임

| 형식 | 쓰임 | 비고 |
|---|---|---|
| GeoJSON, TopoJSON | 프로빈스 도형과 속성 | `crs`, 구멍, 여러 조각, 경도 180도를 처리합니다 |
| SHP + DBF + PRJ + CPG, ZIP | 프로빈스 도형과 속성 | 여러 파일을 한꺼번에 고릅니다 |
| GeoTIFF | 실제 고도 | 압축 없음, LZW, Deflate, PackBits. 좌표로 제자리에 놓습니다 |
| 16비트 PNG | 고도 | 단위가 없어 가장 어두운 곳과 밝은 곳의 고도를 정합니다 |
| PNG, BMP, 무손실 WebP | 정확한 색 식별 지도 | 색 하나가 프로빈스 하나 |
| JPEG, 손실 WebP | 육지와 바다 밑그림 | 손실 압축이라고 알리고, 식별 지도로 쓰면 비슷한 색을 모읍니다 |
| SVG | 프로빈스 도형 | 도형만 꺼냅니다. 스크립트와 바깥 주소는 읽지 않습니다 |
| CSV, TSV | 색상표와 속성 | 식별색이나 키가 같은 프로빈스에 값을 넣습니다 |
| `.hemimap` | 게임 지도 | 예전 지도도 열립니다 |
| `.hemiworld` | 작업 파일 | 격자까지 그대로 담습니다 |

읽는 좌표계는 WGS 84 계열 경위도, 웹 메르카토르, UTM, 그리고 PRJ에 적힌 메르카토르 · 횡축 메르카토르 · 람베르트 정각원추 · 알베르스 등적원추입니다. 모르는 좌표계는 이름을 알리고 멈춥니다.

한도: 한 변 16,384칸, 모두 1,600만 칸, 프로빈스 10,000개.

## 지키는 규칙

- **불러온 값은 생성이 바꾸지 않습니다.** 고도는 칸마다 `real`(1이면 불러왔거나 직접 고친 값)을 적고, 프로빈스 값은 자동으로 만든 것만 `made`에 적습니다. 생성기는 `real`이 0인 칸과 `made`에 있는 값만 다시 씁니다.
- **시드가 같으면 결과가 같습니다.** 단계마다 시드에서 갈라진 난수를 씁니다. Worker와 본문에서 돌려도 같습니다.
- **식별색과 표시색은 다릅니다.** `province.rgb`는 식별색이고, 지형색은 `palette`, 국가색은 `country.color`입니다.
- **실패하거나 취소하면 지도는 그대로입니다.** 모든 작업은 새 세계를 돌려주고, 끝난 뒤에만 바꿔 끼웁니다.

## 구조

| 파일 | 맡은 일 |
|---|---|
| `frontend/src/core/worldforge/` | 계산 전부. 화면과 게임을 모릅니다. `js/world-forge.js`로 만듭니다 |
| `frontend/src/world-maker-engine.ts` | Worker 실행, 진행률, 취소. Worker를 못 만들면 본문에서 돕니다 |
| `frontend/src/world-maker.tsx`, `world-canvas.tsx` | 화면 |
| `frontend/screens/world-maker.jsx` | 저장, 파일, 다른 메이커로 넘기기 |
| `frontend/shared/map-import.ts` | 맵 메이커, 시나리오 메이커, 게임이 함께 쓰는 `gather` · `worldMap` · `start` |

화면에는 줄인 그림만 그리고 계산은 원본 해상도로 합니다. 되돌리기는 바뀐 격자만 새로 가집니다.

엔진은 필요할 때만 읽습니다. 게임을 켤 때의 크기는 늘지 않습니다.

## `.hemimap`에 더하는 칸

`worldMap` 아래에 들어가고 세이브에서는 `worldMap.extra` 아래에 있습니다. 모르는 프로그램은 그대로 이어 담습니다. 없어도 지도는 열립니다.

### `relief` — 고도 격자

```json
{ "version": 1, "width": 512, "height": 256, "box": [0, 0, 2000, 1000], "source": "generated", "step": 10, "data": "…" }
```

- `box`는 지도 `viewBox` 좌표의 `[x, y, 너비, 높이]`입니다. 긴 쪽이 768칸을 넘지 않습니다.
- `source`는 불러온 칸이 절반 이상이면 `real`, 아니면 `generated`입니다. 둘이 섞였으면 `mask`에 불러온 칸을 1로 적습니다. 방식은 `data`와 같습니다.
- `data`는 base64입니다. 왼쪽 위부터 줄마다 앞 칸과의 차이를 zigzag varint로 적습니다. 차이가 0이면 이어지는 0의 수가 뒤따릅니다. 값에 `step`을 곱하면 미터이고, `-32768`은 모르는 곳입니다.
- `HemiWorldMapData.relief(worldMap)`이 `{ width, height, data: Int16Array, box, source }`를 돌려줍니다. 깨졌으면 `null`입니다.

### `rivers`, `cities`, `forge`

- `rivers`: `[{ id, name, names?, flow, basin?, made?, points }]`. `points`는 `[x0, y0, x1, y1, …]`로 상류에서 하류 차례이고 `flow`는 0~1입니다.
- `cities`: `[{ id, name, names?, x, y, province, population, capital?, made? }]`.
- `forge`: 시드, 격자 크기, 투영 범위, 자료 출처, 지형색, 자동 생성한 값의 목록. 다시 불러올 때 불러온 값과 만든 값을 구분합니다.

## `.hemiworld`

`format`은 `hemicycle-world@1`입니다. 격자는 deflate로 줄여 base64로 담습니다. 더 새로운 버전의 파일은 열지 않고 알립니다.

## 생성기 더하기 (Expansion)

고급 판타지 지형은 이 등록표에 생성기를 더하는 방식으로 분리합니다. 기본 게임에는 `requires`가 있는 생성기가 없습니다.

```js
HemiWorldMaker.extend((forge) => {
  forge.registerGenerator({
    id: 'fantasy.shattered', stage: 'relief', requires: '확장팩 ID',
    names: { kr: '부서진 대륙', en: 'Shattered continents' },
    run(world, options, report) { /* 새 세계를 돌려준다 */ return world },
  })
})
```

- `stage`는 `relief`, `climate`, `rivers`, `ground`, `provinces`, `admin`, `people` 가운데 하나입니다.
- 함수는 글자로 바뀌어 Worker로 갑니다. 바깥 변수를 쓰지 마세요.
- `requires`가 있으면 `HemiDlc.available(id)`가 참일 때만 목록에 나옵니다.
- `run`은 `world.real`이 1인 칸과 `made`에 없는 값을 바꾸지 않아야 합니다.

## 실증 값과 설계값

- 투영 계산은 공개된 식을 따릅니다. Snyder (1987), Šavrič et al. (2019). 단위 테스트에서 Snyder의 계산 예와 맞춥니다.
- 기온, 강수, 지형 경계, 인구 밀도(육지 1㎢에 평균 38명), 도시 크기, 자원량, 1인당 생산은 **게임 설계값**입니다. 특정 나라나 연구의 추정치가 아닙니다.
- 생성한 인구와 생산은 공식 자료로 표시되지 않습니다. 출처를 "공식 자료"로 골라도 만든 값은 `estimate`로 적습니다.

## 라이선스

게임에 외부 지리 자료를 넣지 않았습니다. 테스트 자료는 모두 `fixtures.ts`가 그 자리에서 만드는 합성 자료입니다. 사용자가 불러온 파일은 기기 안에서만 처리하고, 출처와 이용 조건을 지도 파일에 함께 적을 수 있습니다.
