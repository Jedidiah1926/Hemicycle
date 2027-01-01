# 시대 자료 만들기

시대, 정부, 제도, 재화, 기술, 발전 경로를 JSON 자료로 더합니다. 코드는 필요 없습니다.

- **메이커**: 메인 화면 › 메이커 › 시대 자료 (`era.html`). 칸을 채우면 점검과 시험 진행까지 한 화면에서 됩니다.
- **모드**: `script.json`의 `era` 칸에 적습니다. 불러오기, 의존성, 켜고 끄기는 [스크립트 모드](MODDING.md)와 같습니다.
- **시나리오**: 시나리오 메이커 › 심화 › 시대 자료에서 넣으면 `.hemicmp`에 함께 저장됩니다.
- 예제: [`example-era-mod`](example-era-mod/). 모드로 바로 불러올 수 있습니다.

게임에서는 국가 › 역사와 시대 › **시대와 체제**에서 켭니다. 켜지 않으면 기존 게임과 똑같이 진행됩니다.

## 뼈대

```json
{
  "format": "hemicycle-script@1",
  "id": "my.world",
  "name": "나의 세계",
  "era": {
    "format": "hemicycle-era@1",
    "techs": [],
    "starts": []
  }
}
```

- `"base": false`를 적으면 기본 자료를 쓰지 않습니다. 처음부터 끝까지 직접 만든 세계에 씁니다.
- 기본 자료와 같은 `id`를 다시 쓰려면 그 항목에 `"replace": true`를 적습니다. 적지 않으면 오류입니다.
- 이름은 문자열 하나 또는 `{ "kr": "갑문", "en": "River locks" }`입니다.
- id에는 영문 소문자, 숫자, `-`를 권합니다.

### 모든 항목에 있는 칸

| 칸 | 뜻 |
|---|---|
| `id` | 종류 안에서 겹치지 않는 이름. 필수 |
| `name`, `text` | 화면에 나오는 이름과 설명 |
| `requires` | 쓸 수 있는 조건 (아래 "조건") |
| `content` | 이 항목이 속한 DLC 콘텐츠 id. 쓸 수 없으면 항목이 빠짐 |
| `replace` | 앞선 자료의 같은 id를 바꿈 |

## 종류

| 열쇠 | 내용 | 주요 칸 |
|---|---|---|
| `eras` | 시대. 연도가 아니라 `fit` 점수로 정해지므로 같은 해에도 나라마다 다름 | `calendar`, `step`(day, week, month, season, year), `fit`, `terms`, `labels`, `deny` |
| `calendars` | 달력, 연호, 기원전 표기 | `config`(달 이름과 날 수 1–99, 윤일, 하루 시간), `before`, `after`(연도 앞 글자), `reigns`(`name`, `from`) |
| `governments` | 정부 형태 | `system`(기존 정부 화면 가운데 어느 것을 쓸지), `body`, `head`, `institutions`, `effects` |
| `bodies` | 의회 자리에 들어가는 회의체 | `actor`, `member`, `selection`, `seats`, `term`, `lawmaking` |
| `actors` | 정당 자리에 들어가는 세력 (가문, 부족, 파벌, 교단, 길드, 기업 등) | `base`, `cohesion` |
| `institutions` | 신분, 재산, 노동, 세금, 화폐, 교육, 의료, 복지, 신앙, 관료, 군대, 언론, 법, 금융, 참정권 | `slot`(필수. 분야마다 하나, `other`는 여럿), `effects`, `fit`, `cost`(GDP %), `months` |
| `classes`, `groups` | 계층과 권력집단 | `share` 또는 `influence`·`stance`, `likes`, `dislikes` |
| `economies` | 경제 형태 | `fit`, `growth`(연 %), `sectors` |
| `goods` | 재화 | `final`(소비 비중), `elasticity`, `bulk`, `tradable`, `storable`, `strategic`, `essential`, `source` |
| `methods` | 생산 방식. 쓸 수 있는 것 가운데 가장 나은 방법이 쓰임 | `good`(필수), `inputs`, `labor`, `output`, `power` |
| `powers` | 동력원 | `fit`, `fictional` |
| `techs` | 기술. 정해진 순서는 없고 선행 조건만 있음 | `kind`(historical, projected, fictional), `field`, `cost`(연구량), `speed`, `effects`, `power`. 보급과 표준은 아래 "기술" |
| `paths` | 발전 경로 (기계 공업, 스팀펑크 등) | `kind`(필수), `score`(필수), `effects`, `rivalries` |
| `features` | 게임 메뉴와 이슈가 열리는 조건. `issue-<이슈 id>`로 이슈를 막음 | `requires` |
| `units` | 병종. 전쟁 시스템에 넘김 | `branch`(필수), `men`, `gear`, `attack`, `defense`, `speed`, `supply`, `fuel`, `arms` |
| `starts` | 시작 상태 | `date`, `era`, `government`, `institutions`, `techs`, `metrics`, `power`, `countries`, `alternate`, `auto` |
| `references` | 문헌 | `entry`, `journal`, `pages`, `doi` 또는 `url` |

칸의 전체 목록과 범위는 `frontend/src/core/eras/schema.ts` 한 곳에 있습니다. 메이커의 칸과 점검이 모두 이 표를 읽습니다.

## 기술 (`techs`)

적지 않은 칸은 보통 값으로 움직입니다. 예전에 만든 자료도 고치지 않고 그대로 쓸 수 있습니다.

| 칸 | 뜻 |
|---|---|
| `kind` | `historical` 역사, `projected` 미래 예상, `fictional` 가상. 가상은 대체역사를 허용한 세계에서만 연구됨. 미래 예상과 가상에는 실증 근거를 적을 수 없음 |
| `field` | 16개 분야 가운데 하나. 테크트리의 줄이 됨 |
| `nature` | `basic`이면 대학과 기초 연구 비중의 영향을 받음 |
| `cost`, `risk` | 연구량(기본 10)과 차질 위험(0–1, 기본 0.3) |
| `requires` | `all`은 모두, `any`는 하나면 됨. 지표나 제도도 적을 수 있음 |
| `sector` | 먼저 쓰는 곳. `agri`, `manuf`, `services`, `state` |
| `diffusion`, `adopt`, `carriers` | 퍼지는 빠르기, 보급을 돕거나 막는 것, 그 보급률을 넘지 못하게 하는 기술 |
| `replaces` | 이 기술이 퍼질수록 쓰이지 않게 되는 기술 |
| `standards` | 경쟁 표준의 목록. `id`와 `name` |
| `impacts` | 나라의 상태에 따라 달라지는 영향. `metric`과 `terms` |
| `society` | `life`, `births`, `jobs`, `voice`, `pollution` |
| `terrain` | `road`, `rail`, `tunnel`, `cold`, `air`, `information`, `water`, `energy` |
| `rivalries` | 퍼지는 동안 생기는 다툼. 경로의 `rivalries`와 같은 꼴 |
| `assumed` | 예전 세이브와 시작 상태를 채울 때, 이 가운데 하나를 알면 함께 아는 것으로 봄 |
| `sources` | 영향의 방향을 뒷받침하는 `references`의 id |

```json
{
  "id": "river-steamers", "name": { "kr": "하천 기선", "en": "River steamers" },
  "era": "modern", "field": "transport", "cost": 9,
  "requires": { "all": [{ "tech": "steam-engine" }, { "any": [{ "tech": "canals" }, { "tech": "compass" }] }] },
  "effects": { "commerce": 0.2 }, "terrain": { "road": 0.2 }, "carriers": ["coal-mining"]
}
```

## 지표

모두 0–100이며 50이 중간입니다.

`admin` 행정력 · `central` 중앙집권 · `transport` 교통 · `comms` 통신 · `literacy` 문해율 · `schooling` 고등 교육 · `urban` 도시화 · `mobility` 사회 이동성 · `industry` 산업화 · `commerce` 상업 · `capital` 기업 집중 · `media` 대중매체 · `automation` 자동화 · `surveillance` 감시 · `information` 정보 통제 · `labor` 노동 조직 · `inequality` 불평등 · `legitimacy` 정당성 · `unrest` 소요

시작 상태에 적지 않은 지표는 50으로 시작합니다. 고대나 중세라면 `automation`이나 `industry`도 낮게 적어야 합니다.

## 조건 (`requires`)

```json
{ "all": [
  { "tech": "steam-engine" },
  { "any": [{ "institution": "free-press" }, { "metric": "media", "gte": 40 }] },
  { "not": { "government": "one-party-state" } }
] }
```

- 한 가지: `tech`, `institution`, `government`, `era`, `economy`, `path`
- 수치: `metric`(0–100), `power`(0–1), `group`(0–1)에 `gte`와 `lte`

기술과 제도의 선행 조건이 서로를 물고 도는 순환은 오류로 나옵니다.

## 점수 (`fit`, `score`, `speed`, `share` 등)

```json
"score": [
  { "on": ["power.steam", "metric.industry+"], "w": 3 },
  { "on": ["tech.internet"], "w": -2 }
]
```

항마다 `on`의 값을 곱하고 `w`를 곱한 뒤 모두 더합니다. `on`은 네 개까지이고 여러 개를 적으면 상호작용항이 됩니다.

| 값 | 범위 |
|---|---|
| `metric.<id>` | 50이 0, 100이 1, 0이 −1 |
| `power.<id>`, `path.<id>`, `policy.<id>` | 0–1 |
| `tech.<id>` | 보급률 0–1. 시제품 단계면 0, 널리 쓰이면 1 |
| `institution.<id>`, `government.<id>` | 있으면 1, 없으면 0 |
| `group.<id>` | 태도 −1–1 |

끝에 `+`를 붙이면 중간을 넘는 만큼만, `-`를 붙이면 모자란 만큼만 셉니다.

`effects`는 지표가 향하는 높이를 로짓 단위로 옮깁니다. 0.3이면 50에서 약 57로, 90에서는 약 92로 향합니다. 보통 0.1–0.6을 씁니다.

## 근거 표시

- 항에 `"basis": "evidence", "ref": "<문헌 id>"`를 적으면 연구에 바탕을 둔 항으로 표시됩니다. 적지 않으면 설계값입니다.
- 문헌은 `references`에 있어야 하고 DOI나 주소가 필요합니다. 점검은 형식만 봅니다. 실제 논문인지는 만든 사람이 확인해야 합니다.
- 가상 기술, 가상 동력, 가상 경로에는 `evidence`를 쓸 수 없습니다. 오류로 막습니다.

## 대체역사

`kind: "fictional"`인 기술과 경로, `fictional: true`인 동력과 병종은 시작할 때 대체역사를 켠 세계(`alternate: true`)에서만 나옵니다. 경로는 고르는 것이 아니라 조건이 쌓여 떠오릅니다. 0.35에서 떠오르고 0.65에서 사회를 이끌며, 내려갈 때는 각각 0.22와 0.5 아래로 떨어져야 물러납니다.

경로의 `rivalries`는 권력집단 둘(`a`, `b`)과 다툼을 키우는 `driver`입니다. 두 집단의 영향력이 비슷할수록 자주 터집니다.

## 시나리오에서 바로 시작하기

시작 상태에 `"auto": true`를 적고 시나리오에 넣으면 게임을 열 때 그 상태로 시작합니다. 설치한 모드의 `auto`는 무시합니다. 모드가 진행 중인 다른 세이브를 바꾸지 않게 하기 위해서입니다.

나라마다 다르게 시작하려면 `countries`에 나라 id나 이름, 또는 나머지 전부를 뜻하는 `"*"`를 적습니다.

## 점검

| 나오는 오류 | 고치는 법 |
|---|---|
| 없는 id를 가리킴 | 이름을 확인하거나 그 항목을 먼저 만듦 |
| 서로를 물고 있음 | 선행 조건 하나를 지움 |
| 같은 id가 이미 있음 | 다른 id를 쓰거나 `replace`를 켬 |
| 모르는 칸 (경고) | 오타 확인. 경고는 게임에 넣는 것을 막지 않음 |

오류가 있는 항목은 빠지고 나머지는 그대로 쓰입니다. 쓰던 모드를 지우면 세이브에는 그 id가 남고 화면에 빠진 자료로 표시됩니다. 모드를 다시 넣으면 이어집니다.
