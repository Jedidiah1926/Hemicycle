# 시대 체계 연결 인터페이스

다른 프로젝트와 확장팩이 시대 체계(`window.HemiEra`, `frontend/src/core/eras/`)를 쓰는 방법입니다. 시대 체계가 꺼져 있으면 읽기 함수는 모두 `null`을 돌려줍니다. 부르는 쪽은 그때 평소대로 계산하면 됩니다.

```js
const army = window.HemiEra?.military?.() ?? null
```

## 읽기

| 함수 | 돌려주는 값 | 쓰는 곳 |
|---|---|---|
| `on()` · `revision` | 켜짐 여부 · 바뀔 때마다 커지는 수 | 모두 |
| `assembly()` | 지금 회의체와 구성 방식(`selection`), 자리 이름, 세력 이름 | A 선거제도 |
| `allowed(id)` · `gate(id)` | 기능을 쓸 수 있는가. `gate`는 자료에 없는 기능이면 `null` | A, 메뉴, 이슈 |
| `groups()` | 권력집단마다 `id`, `name`, `influence`(합 1), `stance`(−1–1), `favor` | B 권력집단 |
| `metrics(나라 id)` | 19개 지표. 생략하면 플레이어 나라 | B, C |
| `military()` | 병종 제공자 (아래) | C 전쟁 |
| `nameOf(종류, id)` | 지금 언어의 이름 | 모두 |

## A 선거제도

- 보통선거(`selection: "universal"`)가 아니면 선거 화면이 잠기고 의회 자리는 시대 체계의 `compose`가 채웁니다. 선거제도 계산은 건드리지 않습니다.
- 재산 · 신분에 따른 선거권을 A가 직접 계산하게 되면 `assembly().selection`을 읽어 맡고, 시대 쪽의 채우기를 그 방식에서만 끄면 됩니다.

## B 권력집단

- 시대 체계의 집단은 기존 권력집단과 따로 계산됩니다. 두 쪽을 합치지 않았습니다.
- 합칠 때는 B의 집단을 기준으로 삼고 `groups()`의 영향력을 초기값이나 보정으로 쓰는 쪽을 권합니다.
- **공통 파일 수정**: `frontend/screens/features/links.jsx`의 `applyPolitics`에서, 같은 집단의 파업이 이미 이어지고 있으면 하나 더 만들지 않게 했습니다. 지지율이 낮은 상태가 오래가면 끝나지 않는 파업이 반년마다 쌓여 성장률이 −40%까지 내려갔기 때문입니다. 시대 체계를 끈 게임에도 적용됩니다.

## C 전쟁

시대 체계는 병종 자료와 나라의 상태만 넘기고 전투는 계산하지 않습니다.

```ts
type Provider = {
  id: 'era'
  catalog(): { version: 1; units: UnitType[] }
  access(country: string): string[] | null      // 지금 만들 수 있는 병종. 모르는 나라는 null
  modifiers(country: string): { attack; defense; speed; supply; organization }  // 1이 중립, 0.5–1.6
}
```

- 시대 체계를 켜거나 끌 때 `window.HemiWar?.useCatalog(provider 또는 null)`를 부릅니다.
- 전쟁 쪽이 나중에 만들어지면 시작할 때 `window.HemiEra?.military?.()`를 한 번 읽습니다.
- `UnitType`의 수치는 현대 보병을 1로 둔 설계값입니다. `fuel`은 재화 id마다의 월 소비량입니다.
- 전쟁 모듈은 PR 23에 있고 아직 main에 없습니다. 그 엔진의 목록 읽기(`warfare/catalog.ts`)에 이 제공자를 넣어 병종과 수치가 그대로 전달되는 것까지 확인했습니다.
- PR 23과는 `credits.jsx`, `economy.jsx`, `fiscal.ts`, `runtime.ts`, `main.html`, `tests/release.browser.cjs`가 겹칩니다. 원본은 양쪽을 모두 남기고 생성 파일은 `npm run build`로 다시 만듭니다.

## 확장팩

모든 항목에 `content` 칸이 있습니다. DLC 목록에 등록된 콘텐츠 id를 적으면 `HemiDlc.available(id)`가 거짓일 때 그 항목이 빠집니다.

| 구분 | 등록 방법 |
|---|---|
| 모두에게 무료인 공통 시스템 | `content`를 적지 않거나 `free-update` |
| 얼리 액세스 뒤 무료 | `early-access`와 `freeFrom` |
| 확장팩 전용 | `exclusive` |
| 확장팩마다 켜고 끄기, Deluxe 소유권 | DLC 체계가 그대로 처리 |

예를 들어 Expansion 3은 다음처럼 더하면 됩니다.

1. `frontend/src/content/dlc/current.ts`에 확장팩과 콘텐츠를 등록한다.
2. 새 경로, 기술, 시작 상태를 `Pack`으로 만들고 전용 항목에만 `content`를 적는다.
3. `HemiContent`의 모드 경로로 넣거나 `frontend/src/core/eras/base.ts`에 더한다.

지금은 **아무 항목도 잠그지 않았습니다.** 스팀펑크, 디젤펑크, 사이버펑크 경로는 공통 시스템의 기본 자료로 들어 있습니다. 어느 부분을 확장팩 전용으로 할지는 출시를 정하는 사람이 결정합니다. 결정하면 해당 항목에 `content`만 적으면 됩니다.

콘텐츠가 잠겨도 세이브에 있는 id는 지우지 않습니다. 다시 쓸 수 있게 되면 이어집니다.

## 통합 담당자가 할 일

- 버전 번호, 공통 업데이트 로그, 개발 체크리스트는 바꾸지 않았습니다. 이 기능을 적어야 합니다.
- C의 브랜치를 합친 뒤 병종이 전쟁 화면에 나오는지 확인합니다.
- B의 브랜치와 `links.jsx`가 충돌하면 B의 코드를 살리고, 같은 집단의 파업이 겹치지 않는 조건만 옮깁니다.
