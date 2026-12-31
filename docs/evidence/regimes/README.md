# 체제 벡터장

특수 체제마다 다른 계산기를 두지 않는다. 계산은 `frontend/src/core/regime-field.ts` 하나이고, 체제는 `frontend/src/core/regimes/<체제>.ts`에 계수와 제도만 적는다.

## 식

현재 상태를 0이 중립인 무차원 벡터 x로 바꾼다. 받는 곳 k마다

    F_k(x) = tanh( Σ w · x_a · x_b · … )

를 구한다. 항은 상태의 곱이므로 한 상태가 다른 상태의 효과 크기와 방향을 바꾼다. `x+`는 중립을 넘은 만큼, `x-`는 모자란 만큼만 쓴다.

|받는 곳 (`to`)|값|적용|
|---|---|---|
|`approval` `freedom` `army` `cohesion` `courts` `local`|월 최대 1.2 · 2 · 2 · 2 · 1.5 · 1.5점|du/dt = F − 0.288u. 하루 단위로 적분한다. 지속되면 월 변화의 약 3.5배에서 멈추고, 체제가 끝나면 같은 빠르기로 풀린다|
|`growth` `inflation` `unemployment` `confidence` `mood`|최대 ±2.5%p/년 · 6%p · 4%p · 15점 · 12점|경제 계산의 그 턴 값. 예측은 사본의 상태로 다시 계산한다|
|`tension`|최대 25점|사회 긴장이 그 아래로 가라앉지 않는 바닥|
|`gain.fiscal` `gain.monetary` `gain.press` `gain.protest` `gain.vote`|0.5~2배|재정승수 · 금리 효과 · 기사 영향 · 시위 발생 · 경제투표|
|`group.<집단>`|최대 ±25점|권력집단 만족도. 통치력 · 협상 · 승계로 이어진다|
|`state.<이름>`|−1~1|체제 고유 상태. dz/dt = (F − z)/τ|

상한 · 감쇠 0.75/월 · 정착 기간 반년은 게임 설계값이다. 연동 세기 설정을 함께 곱한다. 자료가 없는 상태는 중립으로 본다.

읽을 수 있는 상태(`on`)는 같은 파일의 `scales`와 `Source`에 있다. `origin.<상태>`는 체제가 선 순간의 값이다. 정변이 값을 바꾸기 전의 상태가 필요하면 사건 처리 직전에 `HemiKit.mods.links.api.rememberOrigin()`을 부른다. 체제 화면에만 있는 값(왕위 계승 상태 등)은 `inputs`에 이름을 적고 `(window.HemiRegimeInputs ??= {}).<체제> = () => ({ 이름: 값 })`로 넘기면 `own.<이름>`이 된다. 0을 중립, 1을 큰 한 단계로 맞춰 넘긴다. 화면 이름은 `sim.field.own.<이름>`이다. 곱으로 쓸 수 없는 식(움직이는 문턱 등)은 `derive`가 돌려준 값을 `in.<이름>`으로 읽는다.

## 체제를 채우는 방법

1. `frontend/src/core/regimes/<체제>.ts`의 `terms`와 `references`를 채운다. 논문이 방향을 뒷받침하면 `basis: 'evidence'`와 `ref`, 아니면 `'design'`. 계수의 크기는 어느 쪽이든 설계값이다.
2. 제도가 다르면 `institutions`를 고친다. 예산 표결 · 법치 · 지방 자치 · 재판 · 민주주의 지수를 읽는 기능이 함께 바뀐다. 상황에 따라 다르면 함수로 적는다.
3. 권력 구조 모델을 고른 것만으로 그 체제로 볼 때는 `byModel: true`. 개인 독재와 신정은 지금 꺼져 있어, 모델만 골라 둔 기존 세이브의 제도는 바뀌지 않는다.
4. 고유 상태는 `states`에 적고 이름을 `lang/kr.js` · `lang/en.js`의 `sim.field.state.<이름>`에 넣는다.
5. `links.jsx`의 기존 월별 흐름을 대신하면 그 id를 `replaces`에 적는다. 같은 경로를 두 번 계산하지 않는다.
6. 근거와 한계는 이 폴더의 `<체제>.md`에, 고유 테스트는 `core/regimes/<체제>.test.ts`에 적는다. 이름 · 근거 · 발산 검사는 `regime-field.test.ts`가 모든 체제에 대해 한다.

논문은 `references`에서 게임 크레딧으로 자동으로 들어간다. 연결 화면의 "체제의 상호작용"도 계수에서 자동으로 그린다.

체제를 물을 때는 `HemiRegime.id()`, 절차가 살아 있는지는 `HemiRegime.rules()`를 쓴다.
