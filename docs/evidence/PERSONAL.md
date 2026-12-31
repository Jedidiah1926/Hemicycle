# 개인 독재 체제: 연동 설계와 근거 (초안)

상태: 설계 단계다. 아래 식은 아직 게임에 들어가지 않았다. 여섯 체제가 함께 쓸 계산 구조가 준비되면 그 구조로 옮긴다.

## 현재 연결 상태 (main 155e13b)

미국 프리셋에서 `powerModel`만 `personal`로 바꾸고 전후를 비교했다.

| 항목 | 결과 |
|---|---|
| 들어가는 길 | 국가 → 연결 → 통치 기반의 목록에서 직접 고르는 방법뿐이다. 전체 연동과 정치 분야의 "최대" 단계가 켜져 있어야 하며 기본값은 둘 다 켜짐이다. 게임 안의 사건으로는 들어가지 않는다. |
| 바뀌는 것 | 측근 집단 참여, 의존도(측근 40 · 정보기관 30 · 군 20 · 집권당 10), 승계 경쟁, 통치력(61.3 → 58.8), 쿠데타 보정(−3 → −2) |
| 바뀌지 않는 것 | 권한 지수(55, 민간 정부 값), 정보 정확도, 행정력, 강제력. `HemiKit.regime()`은 빈 값, 부정선거의 정권 상태는 `normal` |
| 일반 정부로 취급하는 곳 | 예산안(`economy.jsx`의 `regimeBypass`), 지방정부 직할, 시위 위험도, 법원 표결, 민주주의 지수(`foreign.jsx`에서 `civil` 72), 연표, 부정선거 발각과 처분 |
| 풀리는 조건 | 군정 수립, 정권 붕괴, 쿠데타 승계 때 `auto`로 돌아간다. 측근의 정상 승계 때는 유지된다. |

원인은 두 가지다. `power-model.ts`의 `Structure.regime`에 `personal`이 없고, 기능마다 군정 · 당-국가 · 전제군주정을 각자 검사한다.

### 필요한 최소 연결

1. 현재 체제를 돌려주는 공통 함수가 `powerModel === 'personal'`을 `personal`로 알린다. 저장 형식은 그대로여서 예전 세이브도 읽힌다.
2. 위 표의 기능들이 그 함수를 읽는다.
3. 게임 안에서 들어가는 길을 만든다. 후보는 친위 쿠데타 성공 뒤 집권자가 측근과 정보기관으로 권력을 옮기는 것이다. 지금의 목록 선택도 남긴다.

## 상태 벡터와 변화율

x = (성장률, 언론 자유, 정보 정확도, 사법 독립, 측근, 정보기관, 군, 사회 긴장, 지지율). 성장률은 %, 나머지는 0~100이다. p는 권력 집중도(0~1)다.

    위협 h = 0.40·(군 이반) + 0.35·(측근 이반) + 0.25·(50을 넘은 긴장)      각 항 0~1
    진압력 f = (0.6·정보기관 + 0.4·군) / 100
    정보 공백 b = 1 − 정보 정확도/100
    성장 격차 g = 성장률 − 추세

| 상태 | 향하는 값 T(x, p) | 월 조정 속도 |
|---|---|---:|
| 성장률 | 추세 + 충격 − p(0.5 + b) | 0.08 |
| 언론 자유 | 65 − p(20 + 20·자원 의존 + 45h) | 0.10 |
| 정보 정확도 | 0.45·언론 + 0.30·사법 + 0.25(100 − 60ph) | 0.15 |
| 사법 독립 | 60 − p(30 + 20h) | 0.05 |
| 측근 | 62 + 6g − 50ph(0.4 + b) | 0.08 |
| 정보기관 | 50 + p(15 + 35h) + 2g | 0.08 |
| 군 | 58 + 4g − 0.35p·max(0, 정보기관 − 55) − 0.2·max(0, 긴장 − 40) | 0.06 |
| 지지율 | 50 + 6g + p(12b − 3.5·max(0, −g)) − 0.3·max(0, 긴장 − 40) | 0.12 |

사회 긴장은 S = 긴장/100일 때 다음과 같다. 진압력이 0.5보다 크면 p가 긴장을 낮추고, 작으면 같은 진압이 긴장을 키운다.

    dS = 4·tanh(−0.12g + 0.5·max(0, 45 − 지지율)/50 − 0.2S + 3p·S(1−S)(0.5 − f) − 0.1(1−p)S)   점/월

기존 연동과 겹치지 않도록 게임에는 F(x; p) − F(x; 0)만 더한다.

## 계산 확인

식만 따로 돌린 결과다. 게임 실행 결과가 아니다. 긴장 60, 자원 의존 0.2, 추세 2%, p = 1에서 비교했다.

| 상황 | 첫 달 긴장 변화 | 12개월 뒤 긴장 | 120개월 뒤 긴장 |
|---|---:|---:|---:|
| 정보기관 80 · 군 75 · 지지율 50 | −1.24 | 49.0 | 34.5 |
| 정보기관 20 · 군 20 · 지지율 38 | +0.66 | 62.7 | 54.5 |

- 충격이 없고 p = 1이면 120개월 뒤 성장률은 추세보다 1.0%p 낮고, 언론 자유 41, 정보 정확도 52, 긴장 27이다. 한쪽 끝으로 치닫지 않는다.
- 자원 의존이 0.9면 언론 자유는 27까지 내려간다.
- 남은 문제: −4%p 충격이 10년 이어지면 p = 0에서도 긴장이 100에 도달한다. 구현할 때 추세가 충격을 따라 내려가게 하거나 g의 범위를 제한해야 한다.

## 논문과 계수의 관계

| 경로 | 근거 | 그대로 쓴 것과 가정 |
|---|---|---|
| 집중 → 성장 | Blattman 등 (2025): 제도화된 독재 대비 −0.99%p(표준오차 0.34), 민간투자 감소 | 정보 정확도 50에서 약 −1%p가 되게 맞췄다. 다른 개인화 지표에서는 유의하지 않은 추정도 있다. 심사 전 논문이다. 정보에 따른 가감은 가정이다. |
| 집중 → 억압 | Frantz 등 (2020): 개인화가 억압을 늘림 | 방향만 썼다. |
| 치안 조직 개인화 → 봉기 | Chin 등 (2023): 1표준편차당 대규모 봉기 시작 위험 약 1.4% 감소(%p인지 상대 비율인지는 원표 확인 필요), 봉기 때 억압 증가 | 방향만 썼다. 진압력 0.5에서 부호가 바뀌는 것은 가정이다. |
| 자원 → 언론 | Egorov 등 (2009): 석유가 많을수록 언론이 덜 자유롭고 비민주 국가에서 강함 | 방향만 썼다. 20점은 가정이다. |
| 위협 → 측근의 능력 · 정보 | Egorov와 Sonin (2011): 약한 독재자일수록 능력보다 충성을 고름 | 이론 모형이다. 계수는 모두 가정이다. |
| 정보기관 강화 → 군 | De Bruin (2018): 견제 조직은 쿠데타 성공을 줄이지만 시도는 줄이지 않고, 새 조직을 만든 다음 해에는 시도가 늘어남 | 시도와 성공을 따로 보정하는 근거다. 군 충성도 하락 폭은 가정이다. |
| 정보 공백 → 지지율 | Guriev와 Treisman (2019): 정보 조작으로 유능하다는 인상을 유지 | 방향만 썼다. 침체 때 효과가 뒤집히는 것은 가정이다. |
| 붕괴 방식 | Geddes 등 (2014): 개인 독재 퇴진의 80% 이상이 강제적, 퇴진 지도자의 69%가 망명 · 투옥 · 사망 | 승계 위기의 결과 비중에 쓸 후보다. |
| 대외 분쟁 | Weeks (2012): 개인 독재에는 지도자를 견제할 장치가 없음 | 외교 연동의 방향으로만 쓸 후보다. |

조정 속도, 상호작용 계수, 위협의 가중치는 모두 게임 설계 가정이다. 논문은 초록이나 공개 본문으로 확인했고 저자의 추정을 재현하지 않았다.

## 참고문헌 (APA 7판)

구현할 때 실제로 쓴 것만 게임 크레딧에 옮긴다.

- Blattman, C., Gehlbach, S., & Yu, Z. (2025). *The personalist penalty: Varieties of autocracy and economic growth* (NBER Working Paper No. 34093). National Bureau of Economic Research. https://www.nber.org/papers/w34093
- Chin, J., Song, W., & Wright, J. (2023). Personalization of power and mass uprisings in dictatorships. *British Journal of Political Science, 53*(1), 25–44. https://doi.org/10.1017/S0007123422000114
- De Bruin, E. (2018). Preventing coups d'état: How counterbalancing works. *Journal of Conflict Resolution, 62*(7), 1433–1458. https://doi.org/10.1177/0022002717692652
- Egorov, G., Guriev, S., & Sonin, K. (2009). Why resource-poor dictators allow freer media: A theory and evidence from panel data. *American Political Science Review, 103*(4), 645–668. https://doi.org/10.1017/S0003055409990219
- Egorov, G., & Sonin, K. (2011). Dictators and their viziers: Endogenizing the loyalty–competence trade-off. *Journal of the European Economic Association, 9*(5), 903–930. https://doi.org/10.1111/j.1542-4774.2011.01033.x
- Frantz, E., Kendall-Taylor, A., Wright, J., & Xu, X. (2020). Personalization of power and repression in dictatorships. *The Journal of Politics, 82*(1), 372–377. https://doi.org/10.1086/706049
- Geddes, B., Wright, J., & Frantz, E. (2014). Autocratic breakdown and regime transitions: A new data set. *Perspectives on Politics, 12*(2), 313–331. https://doi.org/10.1017/S1537592714000851
- Guriev, S., & Treisman, D. (2019). Informational autocrats. *Journal of Economic Perspectives, 33*(4), 100–127. https://doi.org/10.1257/jep.33.4.100
- Weeks, J. L. (2012). Strongmen and straw men: Authoritarian regimes and the initiation of international conflict. *American Political Science Review, 106*(2), 326–347. https://doi.org/10.1017/S0003055412000111
