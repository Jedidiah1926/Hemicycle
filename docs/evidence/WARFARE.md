# 전쟁 모형의 근거

## 요약

- 전쟁 계산의 크기 값은 모두 게임 균형용 설계값이다. 자료로 추정하거나 검증한 계수는 없다.
- 논문은 효과의 **방향**이나 **식의 꼴**을 정할 때만 썼다.
- 이 모형으로 실제 전쟁의 결과를 예측할 수 없다.

## 논문을 쓴 곳

| 게임의 규칙 | 근거 | 가져온 것 | 연구 대상과 한계 | 게임 수치로 바꾼 방법 |
|---|---|---|---|---|
| 전쟁 지지의 `쌓인 전사자` 항 `−10 · d · w · log₁₀(1 + D/1.5)` | Mueller (1970) | 누적 손실의 로그에 따라 지지가 떨어진다는 꼴 | 미국 대통령 지지율, 1945–1968년. 한 나라의 사례다 | D는 인구 10만 명당 발표된 전사자. 계수 10과 1.5는 설계값 |
| 전쟁 지지의 `최근 전사자` 항 `−7 · d · w · log₁₀(1 + M)` | Gartner & Segura (1998) | 누적 손실과 별도로 최근 손실이 작용한다는 점 | 한국 전쟁과 베트남 전쟁의 미국 여론 | M은 이번 달 인구 10만 명당 발표된 전사자. 계수 7은 설계값 |
| 강화 조건의 비교 | Fearon (1995) | 전쟁에는 비용이 들어 양쪽이 모두 받아들일 조건이 있고, 사적 정보와 공약 문제가 합의를 막는다는 틀 | 이론 연구 | 조건의 값과 계속 싸울 때의 기대를 비교한다. 모든 점수는 설계값 |
| 패전국의 정권 위기 확률 | Bueno de Mesquita, Siverson & Woller (1992) | 전쟁 비용과 패배가 체제 교체 위험을 높인다는 방향 | 1816–1975년의 전쟁 참가국 | 로지스틱 함수의 계수는 설계값 |
| 난민 발생 | Davenport, Moore & Poe (2003) | 안전에 대한 위협이 이주를 늘린다는 방향 | 1964–1989년의 국가·연도 자료. 국내 위협이 중심이다 | 교전, 피해, 점령지 저항에 매달 비율을 곱한다. 비율은 설계값 |
| 전후 복구 | Davis & Weinstein (2002) | 파괴된 지역이 시간이 지나 원래 규모로 돌아간다는 방향 | 2차 세계대전 때 일본의 도시 인구 | 피해율이 0으로 돌아간다. 속도는 설계값이고 투자에 비례한다 |
| 교전국의 해상 교역 감소 | Glick & Taylor (2010) | 전쟁이 교역을 크게 줄인다는 방향 | 1870–1997년의 양자 교역 | 해군과 잠수함의 비율로 운송을 줄인다. 연구의 계수는 쓰지 않았다 |

`d`는 시민의 자유가 클수록 커지는 민감도(0.65–1.35), `w`는 정당성이 낮고 전황이 나쁠수록 커지는 값(0.55–1.7)이다. 같은 손실도 나라의 상태에 따라 다르게 작용하지만, 이 차이를 자료로 확인하지는 않았다.

## 설계값

| 분류 | 값 |
|---|---|
| 동원 단계별 병력 배수 | 1, 1.6, 2.6, 4 |
| 무기 생산 배수와 민간 생산 배수 | 부분 전환 1.7과 0.87, 전시 경제 2.6과 0.68 |
| 전시 유지비 배수 | 1.35 |
| 전투 손실, 조직력, 지형, 진지, 상륙 | `combat.ts`, `catalog.ts` |
| 보급이 거리에 따라 줄어드는 정도 | `supply.ts` |
| 정당성과 정당 태도의 점수 | `politics.ts`, `war.jsx`의 `stances` |
| 점령지 저항과 통치 방식 | `politics.ts` |

## 참고문헌

- Bueno de Mesquita, B., Siverson, R. M., & Woller, G. (1992). War and the fate of regimes: A comparative analysis. *American Political Science Review, 86*(3), 638–646. https://doi.org/10.2307/1964127
- Davenport, C., Moore, W. H., & Poe, S. C. (2003). Sometimes you just have to leave: Domestic threats and forced migration, 1964–1989. *International Interactions, 29*(1), 27–55. https://doi.org/10.1080/03050620304597
- Davis, D. R., & Weinstein, D. E. (2002). Bones, bombs, and break points: The geography of economic activity. *American Economic Review, 92*(5), 1269–1289. https://doi.org/10.1257/000282802762024502
- Fearon, J. D. (1995). Rationalist explanations for war. *International Organization, 49*(3), 379–414. https://doi.org/10.1017/S0020818300033324
- Gartner, S. S., & Segura, G. M. (1998). War, casualties, and public opinion. *Journal of Conflict Resolution, 42*(3), 278–300. https://doi.org/10.1177/0022002798042003004
- Glick, R., & Taylor, A. M. (2010). Collateral damage: Trade disruption and the economic impact of war. *The Review of Economics and Statistics, 92*(1), 102–127. https://doi.org/10.1162/rest.2009.12023
- Mueller, J. E. (1970). Presidential popularity from Truman to Johnson. *American Political Science Review, 64*(1), 18–34. https://doi.org/10.2307/1955610

서지 사항과 DOI는 Crossref에서 확인했다. 논문의 원문 수치를 다시 계산하지는 않았다. 게임의 크레딧은 `frontend/src/core/warfare/references.ts`에서 같은 목록을 읽는다.
