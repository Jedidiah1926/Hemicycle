# 전쟁 엔진 연결 인터페이스

전쟁 엔진이 현재 외교 상태를 읽는 읽기 전용 인터페이스입니다. 이 인터페이스를 쓰는 전쟁 모듈은 [전쟁 · 대전략 통합 문서](GRAND_STRATEGY_INTEGRATION.md)에서 설명합니다.

```ts
import { warView, type WarView } from './core/international'
const view: WarView = warView(world)   // 화면 쪽: HemiForeign.war()
```

| 함수 | 돌려주는 값 |
|---|---|
| `allies(id)` · `hostile(id)` · `neutral(id)` | 나라 ID 목록 |
| `transit(mover, owner)` | 영토를 지날 수 있는가 (조약, 기지, 기구, 종속 관계) |
| `defends(id, attacked)` · `joins(id, attacker)` | 방어 또는 공격 참전 의무와 근거. 없으면 `null` |
| `obligations(attacked, attacker)` | 방어 의무가 있는 나라 전체 |
| `bases(id)` | 쓸 수 있는 해외 기지와 근거 조약 |
| `arms(id)` · `armsCapacity(id)` | 군수품 수출입과 공급국, 생산 능력과 부족한 투입재 |
| `reserves(id, good?)` · `fuel(id)` | 전략 물자와 연료의 재고, 개월 수 |
| `suppliers(id, good)` | 품목별 공급국 |
| `militaryAutonomy(id)` | 군사 권한 0–100 |
| `sanctions(id)` | 받고 있는 제재 |

`Duty.basis`는 `treaty`, `organization`, `dependency` 가운데 하나이고 `ref`는 근거의 ID입니다. 의무는 자동 참전이 아닙니다. 참전할지는 전쟁 엔진과 각국의 정치가 정해야 합니다. 이 함수들은 세계를 바꾸지 않습니다. 테스트로 확인합니다.

연료는 시작 품목의 ID(`oil`, `gas`, `coal`)로 찾습니다. 시나리오가 이 품목을 지우면 `fuel`은 빈 목록을 돌려줍니다. 수량은 가치 지수이므로 전쟁 엔진은 개월 수나 비율로 써야 합니다.

세계지도에서 손으로 영토를 바꾸는 편집 기능은 이 인터페이스를 쓰지 않습니다.
