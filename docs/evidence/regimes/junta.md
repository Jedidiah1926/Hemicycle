# 군정

계수는 [junta.ts](../../../frontend/src/core/regimes/junta.ts), 식은 [공통 문서](README.md)에 있다. 모든 계수의 크기는 설계값이고, 논문은 방향만 뒷받침한다. 예외로 성장은 완전한 민주정을 무너뜨렸을 때 연 −1.3%p가 되도록 Meyersson의 추정에 맞췄다.

## 상황에 따라 달라지는 것

|경로|조건|결과|
|---|---|---|
|체제 → 성장 · 언론|무너뜨린 체제의 민주성(정변 직전의 언론 자유 × 의석 분산)|독재정을 무너뜨리면 0, 민주정이면 최대|
|계엄 → 긴장 · 시위|행정력|50을 넘으면 누르고, 밑돌면 키운다|
|경기 침체 · 긴장 → 지휘부 분열|1인 지배 정도|집단지도일수록 크게 갈라지고 이양 압력으로 이어진다|
|국방 지출 → 군 충성 · 군부 만족|군의 요구(기본값보다 GDP 0.36%p 많게, 충성이 낮으면 더)|못 채우면 깎이고 넘기면 오른다|
|지휘관 충성도 격차|표준편차 25면 1|분열을 키운다|
|관제 선거 허용|켬|야당 불만과 이양 압력을 낮춘다|
|정변 → 민주국의 신뢰|민주주의 지수가 떨어진 폭 × 상대국의 민주성|독재국은 반응하지 않는다|

고유 상태는 1인 지배(τ 24개월), 지휘부 분열(6개월), 이양 압력(9개월)이다. 이양 압력은 군부의 만족을 깎아 기존의 요구 · 협상 · 승계로 이어지며, 정권을 저절로 바꾸지 않는다.

## 끊겨 있던 것과 고친 것

155e13b를 미국 프리셋으로 띄워 군정을 세우고 61일을 넘겼을 때 언론 자유(70)와 국방 지출(1.4%)은 변하지 않았다. 이제 언론 · 사법 · 성장 · 소비 심리 · 긴장 · 권력집단이 군정의 상태를 읽는다. 국방 예산은 플레이어가 정하는 값이라 저절로 올리지 않고 군의 불만으로 보여 준다.

- 민정 이양 기록을 새 쿠데타로 세어 소비 심리와 사법 독립을 다시 깎던 오류를 고쳤다.
- 실패한 쿠데타는 사법 독립을 깎지 않고, 심리 · 시위 분노의 충격은 절반이다(설계값).
- 기존의 시위 → 군 충성 흐름(`unrest`)은 군정에서 이 모형이 대신한다.

## 문헌

|경로|보고된 결과|모형에서 쓰는 것|
|---|---|---|
|성장|민주정을 무너뜨린 쿠데타는 10년간 1인당 GDP를 연 약 1.3% 낮춘다. 독재정에서는 추정이 부정확하고 0과 구별하기 어렵다. 투자 비중은 민주정에서 추가로 −0.084(p=0.030) (Meyersson, 2016, 미출간 원고)|이전 체제의 민주성 `d`가 성장 손실을 정한다|
|성장|민주화는 1인당 GDP를 장기적으로 약 20% 높인다 (Acemoglu 등, 2019)|방향. 크기는 위 연 1.3%에 맞춘다|
|언론|성공한 쿠데타가 민주정을 겨냥하면 검열 지수 −0.75, 편향 −0.55, 괴롭힘 −0.53(지수 표준편차 약 1.6). 독재정을 겨냥하거나 실패하면 유의한 변화 없음. 전년도 값의 계수 0.85~0.90 (Bjørnskov 등, 2022)|`d`와 성공 여부로 크기를 정한다|
|사법|성공한 쿠데타, 특히 군부 쿠데타 뒤 제도가 나빠진다 (Bennett 등, 2021)|방향만|
|국방비|성공한 쿠데타가 실패보다 국방비를 더 늘리고, 국방비 비중이 낮을수록 쿠데타가 잦다 (Leon, 2014). 군의 정치 개입 1점당 국방 부담 +7.8~29%(도구변수 추정) (Bove와 Nisticò, 2014)|목표 지출 증가와, 못 채웠을 때의 군 불만|
|존속|군정의 붕괴 위험은 연 약 13%이고, 강압 없는 이행이 강압에 의한 이행보다 많다 (Geddes, Wright 등, 2014). 약 62%가 민주화한다 (Geddes, Frantz 등, 2014)|참고값. 이양 확률로 쓰지 않는다|
|집단지도 · 1인 지배|불안정과 민주화 경향은 집단지도 군정에서만 나타나고, 1인 군정에는 없다 (Kim과 Kroeger, 2018)|합의성 `c`가 이양과 분열의 부호를 바꾼다|
|탄압|군정은 다른 독재 유형보다 시민 자유 제한이 약하지만, 일당제보다 신체적 폭력이 많다 (Davenport, 2007)|계수로 쓰지 않았다. 해석할 때만 참고한다|
|군의 몫|대규모 저항을 누를 수 있는 것이 군뿐이면 군이 더 큰 자율성과 발언권을 얻는다 (Svolik, 2013)|계엄 중의 긴장이 군부 만족을 올린다|
|시위|비폭력 시위는 쿠데타 가능성을 약 75%, 폭력 시위는 약 13% 높인다. 수도 인근 시위는 약 250% (Johnson과 Thyne, 2018)|시위가 군 충성을 깎는 방향만. 폭력 · 비폭력은 구분하지 않는다|
|대외|냉전 뒤 원조국들은 평균적으로 원조를 줄였다 (Masaki, 2016). 부정적 반응은 쿠데타 정권의 존속을 줄인다 (Thyne 등, 2018). 1991년 뒤에는 대부분 경쟁 선거로 이어졌고 서방 원조 의존국이 먼저였다 (Marinov와 Goemans, 2014)|받는 제재가 이양 압력을 올리고, 정변이 민주국의 신뢰를 깎는다. 원조 금액은 게임에 없다|

Leon, Masaki, Thyne 등, Acemoglu 등, Svolik, Marinov와 Goemans, Bennett 등, Kim과 Kroeger는 초록만 확인했다. Johnson과 Thyne의 수치는 연구를 요약한 War Prevention Initiative (2016)에서 읽었다. Meyersson의 국방비 계수(0.264, p=0.075)는 단위를 확인하지 못해 쓰지 않는다.

## 한계

- 군정에는 집권 정당이 없어 여당 결속, 여권 단체장, 경제투표는 받는 곳이 없다. 경제는 국정 지지율, 군 충성, 권력집단으로 이어진다.
- 연간 · 국가 단위 추정치를 월간 지표로 옮긴 환산과 정착 기간은 검증되지 않았다. 실제 군정의 통계와 비교한 적이 없다.
- 민주성은 언론 자유와 의석 분산만으로 근사한다. 군정 중이던 옛 세이브는 정변 직전 값이 없어 처음 여는 날의 상태를 쓴다.
- 언론 자유의 누적 변화는 공통 구조의 상한 때문에 약 7점에서 멈춘다. 논문의 검열 지수 변화를 0~100으로 옮기면 약 12점이다.
- 실제 원조 삭감과 군정의 신체적 폭력은 계산하지 않는다.

## 참고문헌

- Acemoglu, D., Naidu, S., Restrepo, P., & Robinson, J. A. (2019). Democracy does cause growth. *Journal of Political Economy, 127*(1), 47–100. https://doi.org/10.1086/700936
- Bennett, D. L., Bjørnskov, C., & Gohmann, S. F. (2021). Coups, regime transitions, and institutional consequences. *Journal of Comparative Economics, 49*(2), 627–643. https://doi.org/10.1016/j.jce.2020.05.008
- Bjørnskov, C., Freytag, A., & Gutmann, J. (2022). Coups and the dynamics of media freedom. *Economic Modelling, 116*, 106025. https://doi.org/10.1016/j.econmod.2022.106025
- Bove, V., & Nisticò, R. (2014). Military in politics and budgetary allocations. *Journal of Comparative Economics, 42*(4), 1065–1078. https://doi.org/10.1016/j.jce.2014.02.002
- Davenport, C. (2007). State repression and the tyrannical peace. *Journal of Peace Research, 44*(4), 485–504. https://doi.org/10.1177/0022343307078940
- Geddes, B., Frantz, E., & Wright, J. G. (2014). Military rule. *Annual Review of Political Science, 17*(1), 147–162. https://doi.org/10.1146/annurev-polisci-032211-213418
- Geddes, B., Wright, J., & Frantz, E. (2014). Autocratic breakdown and regime transitions: A new data set. *Perspectives on Politics, 12*(2), 313–331. https://doi.org/10.1017/S1537592714000851
- Johnson, J., & Thyne, C. L. (2018). Squeaky wheels and troop loyalty: How domestic protests influence coups d'état, 1951–2005. *Journal of Conflict Resolution, 62*(3), 597–625. https://doi.org/10.1177/0022002716654742
- Kim, N. K., & Kroeger, A. M. (2018). Regime and leader instability under two forms of military rule. *Comparative Political Studies, 51*(1), 3–37. https://doi.org/10.1177/0010414016688009
- Leon, G. (2014). Loyalty for sale? Military spending and coups d'etat. *Public Choice, 159*(3–4), 363–383. https://doi.org/10.1007/s11127-013-0124-4
- Marinov, N., & Goemans, H. (2014). Coups and democracy. *British Journal of Political Science, 44*(4), 799–825. https://doi.org/10.1017/S0007123413000264
- Masaki, T. (2016). Coups d'état and foreign aid. *World Development, 79*, 51–68. https://doi.org/10.1016/j.worlddev.2015.11.004
- Meyersson, E. (2016, April 5). *Political man on horseback: Coups and development* [Unpublished manuscript]. Stockholm Institute for Transition Economics, Stockholm School of Economics. https://www.hhs.se/contentassets/5f04e6ceade84bf882ec6bf118022f7c/meyersson_coups_development.pdf
- Svolik, M. W. (2013). Contracting on violence: The moral hazard in authoritarian repression and military intervention in politics. *Journal of Conflict Resolution, 57*(5), 765–794. https://doi.org/10.1177/0022002712449327
- Thyne, C., Powell, J., Parrott, S., & VanMeter, E. (2018). Even generals need friends: How domestic and international reactions to coups influence regime survival. *Journal of Conflict Resolution, 62*(7), 1406–1432. https://doi.org/10.1177/0022002716685611
- War Prevention Initiative. (2016, April 4). How domestic protests influence coups. *Peace Science Digest, 1*(5). https://warpreventioninitiative.org/domestic-protests-influence-coups/
