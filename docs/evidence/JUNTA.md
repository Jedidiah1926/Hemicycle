# 군정 체제 연동 설계

상태: 설계. 아래 '민정 이양' 행의 오류만 고쳤고 나머지는 아직 게임 코드에 반영하지 않았다. 여섯 체제가 함께 쓰는 공통 계산 구조가 정해지면 이 표를 그 형식으로 옮긴다.

표의 **근거**는 논문이 보고한 방향 또는 크기이고, **가정**은 게임을 위해 정한 값이다. 연간 · 국가 단위 추정치를 월간 게임 지표로 옮긴 환산은 모두 가정이다.

## 지금 끊긴 곳

155e13b를 미국 프리셋으로 띄워 군정을 세우고 61일을 넘긴 뒤 민정에 이양하며 확인했다.

|기능|확인한 것|
|---|---|
|언론|언론 자유가 70에서 변하지 않는다. `media.jsx`는 체제를 읽지 않는다.|
|재정|국방 지출이 1.4%에서 변하지 않는다. 군이 예산을 요구하는 경로가 없다.|
|민정 이양 (고침)|이양 기록을 새 쿠데타로 세어 소비 심리가 다시 8 떨어진다. `links.jsx`의 `scan`이 `HemiCoup.log`의 길이만 비교하기 때문이다. 같은 코드에서 실패한 쿠데타도 성공과 같은 충격(심리 −8, 사법 독립 −12, 시위 분노 +15)을 준다(코드로 확인). 이제 이양은 세지 않고, 실패하면 사법 독립은 그대로다. 심리와 분노의 실패 충격은 아직 성공과 같다.|
|경제 → 정치|집권 정당이 0개가 되어 `purse`(경제 투표), `heads` · `coat`(지방 평가), `fed`(퇴진 시위)의 대상이 사라진다(코드로 확인).|
|권력집단|의존도의 `ruling` 10은 집권 정당이 없어 늘 중립값 50으로 계산된다(코드로 확인).|
|권한|군정은 계엄과 함께 시작하므로 `authority`는 늘 95다. 군정 고유값 90은 계엄을 풀어야 쓰인다.|
|정당 · 연정 · 선거운동 · 정치인|`party-politics`, `compact`, `campaigning`, `politicians`는 체제를 읽지 않는다.|
|외교|민주성 18과 계엄의 안정 −10은 전달된다. 쿠데타 자체에 대한 원조 · 제재 반응은 없다.|

## 문헌

|경로|보고된 결과|모형에서 쓰는 것|
|---|---|---|
|성장|민주정을 무너뜨린 쿠데타는 10년간 1인당 GDP를 연 약 1.3% 낮춘다. 독재정에서는 추정이 부정확하고 0과 구별하기 어렵다. 투자 비중은 민주정에서 추가로 −0.084(p=0.030) (Meyersson, 2016, 미출간 원고)|이전 체제의 민주성 `d`가 성장 손실을 정한다|
|언론|성공한 쿠데타가 민주정을 겨냥하면 검열 지수 −0.75, 편향 −0.55, 괴롭힘 −0.53(지수 표준편차 약 1.6). 독재정을 겨냥하거나 실패하면 유의한 변화 없음. 전년도 값의 계수 0.85~0.90 (Bjørnskov 등, 2022)|`d`와 성공 여부로 크기를 정한다|
|사법|성공한 쿠데타, 특히 군부 쿠데타 뒤 제도가 나빠진다 (Bennett 등, 2021)|방향만|
|국방비|성공한 쿠데타가 실패보다 국방비를 더 늘리고, 국방비 비중이 낮을수록 쿠데타가 잦다 (Leon, 2014). 군의 정치 개입 1점당 국방 부담 +7.8~29%(도구변수 추정) (Bove와 Nisticò, 2014)|목표 지출 증가와, 못 채웠을 때의 군 불만|
|존속|군정의 붕괴 위험은 연 약 13%이고, 강압 없는 이행이 강압에 의한 이행보다 많다 (Geddes, Wright 등, 2014). 약 62%가 민주화한다 (Geddes, Frantz 등, 2014)|이양 압력의 기준|
|집단지도 · 1인 지배|불안정과 민주화 경향은 집단지도 군정에서만 나타나고, 1인 군정에는 없다 (Kim과 Kroeger, 2018)|합의성 `c`가 이양과 분열의 부호를 바꾼다|
|탄압|군정은 다른 독재 유형보다 시민 자유 제한이 약하지만, 일당제보다 신체적 폭력이 많다 (Davenport, 2007)|언론 · 집회 제한과 강경 진압을 따로 계산한다|
|시위|비폭력 시위는 쿠데타 가능성을 약 75%, 폭력 시위는 약 13% 높인다. 수도 인근 시위는 약 250% (Johnson과 Thyne, 2018)|시위 → 군 이탈을 시위 형태로 나눈다|
|대외|냉전 뒤 원조국들은 평균적으로 원조를 줄였다 (Masaki, 2016). 부정적 반응은 쿠데타 정권의 존속을 줄인다 (Thyne 등, 2018). 1991년 뒤에는 대부분 경쟁 선거로 이어졌고 서방 원조 의존국이 먼저였다 (Marinov와 Goemans, 2014)|원조 의존도와 외부 압력이 이양 압력을 올린다|

Leon, Masaki, Thyne 등, Marinov와 Goemans, Bennett 등, Kim과 Kroeger는 초록만 확인했다. Johnson과 Thyne의 수치는 연구를 요약한 2차 자료에서 읽었다. Meyersson의 국방비 계수(0.264, p=0.075)는 단위를 확인하지 못해 쓰지 않는다.

## 상태와 체제 변수

지표는 [−1, 1]로 맞춘다: `z = (값 − 50)/50`. 성장은 `tanh((성장 − 추세)/3)`이다.

|기호|뜻|읽는 곳|
|---|---|---|
|g|성장 편차|경제 `growth`, `trendGrowth`|
|p|물가 · 실업 고통|기존 `pain`|
|m|국방비 충족도 (지출 ÷ 군의 요구 − 1)|경제 `spend.army`|
|a|지휘부 평균 충성도|`HemiCoup.military`|
|u|지휘부 결속 (충성도의 표준편차가 클수록 낮음)|같음|
|f|언론 자유|언론 `press.freedom`|
|j|사법 독립|사법 `indep`|
|s|거리의 긴장과 시위|시민사회 `tension`, 진행 중인 시위|
|l|국정 지지율|`P.appr()`|
|w|외부 압력 (제재 · 원조 의존)|외교|

체제 변수는 상태가 아니라 군정이 선 때와 운영 방식에서 정한다.

- `d` ∈ [0,1]: 쿠데타 직전 민주성. 직전 정치 모형과 언론 자유로 계산해 군정 기록에 저장한다. 값이 없는 옛 세이브는 0.5.
- `c` ∈ [0,1]: 합의성. 의장 재임 기간이 길고 의장 혼자 자리를 겸할수록 0(1인 지배)에 가깝다.
- `e` ∈ {0,1}: 계엄. 군정과 따로 켜고 끌 수 있다.

## 벡터장

`dx/dt = r ⊙ (T(x; d, c, e) − x)`. 각 지표가 현재 상태가 정하는 목표 T로 다가가므로 목표가 움직이면 방향도 바뀐다. r은 월간 속도이고 T는 0~100으로 제한한다. 아래 수치는 모두 가정이다.

|지표|목표 T|월 r|
|---|---|---:|
|언론 자유|f₀ − 12d − 8e − 10·max(0,s)·(1 − c/2) + 6·c·max(0,l)|0.10|
|사법 독립|j₀ − 12·(0.5 + 0.5d) − 5e + 5c|0.06|
|국방비 요구|기준 × (1 + 0.20·(1 + 0.5·max(0,−a)))|0.08|
|군 충성|50 + 30m + 15u + 10g − 20·s비폭력 − 4·s폭력 − 10w|0.12|
|지휘부 결속|50 + 40c·(l + g)/2 − 25c·max(0,s) + 10(1 − c)|0.08|
|시민 분노|50 + 25p − 20l + 15d + 진압 되먹임|0.15|
|소비 심리|50 + 20g − 10s − 8d·e − 8w|0.15|
|외부 압력|40d + 25·(진압 강도) − 20·(이양 일정 공표)|0.05|

부호가 상황에 따라 바뀌는 세 곳:

1. **진압 되먹임** = 20·h·(1 − 2·κ). h는 진압 강도, κ는 실제 집행력(기존 `delivery`/100). 집행력이 0.5를 넘으면 진압이 시위를 누르고, 밑돌면 분노를 키운다.
2. **경제 부진**: 합의성이 높으면 지휘부가 갈라져 이양 쪽으로, 낮으면 언론 통제와 숙청 쪽으로 간다.
3. **국방비 증액**: 군 충성을 올리지만 다른 지출이나 부채로 메워지므로 p가 커지면 순효과가 줄거나 뒤집힌다.

이양 압력은 `1 − exp(−(0.13/12)·exp(1.2c·(−u) + 0.8w + 0.6·max(0,s) − 0.8·max(0,l)))`(월)이다. 모든 항이 0이면 연 약 12%로, 보고된 연 약 13%의 위험률에 해당한다. 조건을 넘으면 지휘부가 이양을 요구하는 사건을 띄우고, 플레이어의 결정 없이 정권을 바꾸지 않는다.

## 옮길 때 지킬 것

- 이미 있는 흐름(`pain`, `unrest`, `judge`)과 같은 경로를 두 번 계산하지 않는다. 군정에서는 한쪽만 적용한다.
- 쿠데타 직후 충격은 성공했을 때만, `d`로 조정해 준다. 이양과 실패는 쿠데타 성공으로 세지 않는다.
- 집권 정당이 없으면 경제 · 지방 평가는 정당이 아니라 국정 지지율과 군 충성으로 보낸다.
- 설정에서 끈 연동과 군사 복잡도(최소 · 중간 · 최대)를 따른다.
- 플레이어가 직접 정하는 예산 · 언론 자유는 덮어쓰지 않고 군의 요구와 압력으로 보여 준다. 위임했을 때만 움직인다.

## 검사 계획

- 같은 군정에 상태만 바꿔 진압, 경기 침체, 국방비 증액의 부호가 바뀌는지 확인한다.
- `d`=0에서 언론 추가 손실이 0인지, 하루씩 넘긴 결과와 한 번에 넘긴 결과가 같은지 확인한다.
- 극단값에서 10년을 돌려 모든 지표가 0~100에 머무는지 확인한다.
- 이양 · 실패 뒤 `army:coup`이 나오지 않는지, 옛 세이브가 열리는지 확인한다.

## 참고문헌

- Bennett, D. L., Bjørnskov, C., & Gohmann, S. F. (2021). Coups, regime transitions, and institutional consequences. *Journal of Comparative Economics, 49*(2), 627–643. https://doi.org/10.1016/j.jce.2020.05.008
- Bjørnskov, C., Freytag, A., & Gutmann, J. (2022). Coups and the dynamics of media freedom. *Economic Modelling, 116*, 106025. https://doi.org/10.1016/j.econmod.2022.106025
- Bove, V., & Nisticò, R. (2014). Military in politics and budgetary allocations. *Journal of Comparative Economics, 42*(4), 1065–1078. https://doi.org/10.1016/j.jce.2014.02.002
- Davenport, C. (2007). State repression and the tyrannical peace. *Journal of Peace Research, 44*(4), 485–504. https://doi.org/10.1177/0022343307078940
- Geddes, B., Frantz, E., & Wright, J. G. (2014). Military rule. *Annual Review of Political Science, 17*, 147–162. https://doi.org/10.1146/annurev-polisci-032211-213418
- Geddes, B., Wright, J., & Frantz, E. (2014). Autocratic breakdown and regime transitions: A new data set. *Perspectives on Politics, 12*(2), 313–331. https://doi.org/10.1017/S1537592714000851
- Johnson, J., & Thyne, C. L. (2018). Squeaky wheels and troop loyalty: How domestic protests influence coups d'état, 1951–2005. *Journal of Conflict Resolution, 62*(3), 597–625. https://doi.org/10.1177/0022002716654742
- Kim, N. K., & Kroeger, A. M. (2018). Regime and leader instability under two forms of military rule. *Comparative Political Studies, 51*(1), 3–37. https://doi.org/10.1177/0010414016688009
- Leon, G. (2014). Loyalty for sale? Military spending and coups d'etat. *Public Choice, 159*(3–4), 363–383. https://doi.org/10.1007/s11127-013-0124-4
- Marinov, N., & Goemans, H. (2014). Coups and democracy. *British Journal of Political Science, 44*(4), 799–825. https://doi.org/10.1017/S0007123413000264
- Masaki, T. (2016). Coups d'état and foreign aid. *World Development, 79*, 51–68. https://doi.org/10.1016/j.worlddev.2015.11.004
- Meyersson, E. (2016). *Political man on horseback: Coups and development* [Unpublished manuscript]. Stockholm School of Economics.
- Thyne, C., Powell, J., Parrott, S., & VanMeter, E. (2018). Even generals need friends: How domestic and international reactions to coups influence regime survival. *Journal of Conflict Resolution, 62*(7), 1406–1432. https://doi.org/10.1177/0022002716685611
