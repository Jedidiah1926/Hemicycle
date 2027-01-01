# 선거제도 심화 · 선거구 정치

선거 › 선거구 · 선거법 폴더의 두 화면(선거구 획정, 선거법 · 선거관리)과 그 계산을 설명합니다. 다른 프로젝트와의 연결은 [ELECTORAL_INTEGRATION_API.md](../design/ELECTORAL_INTEGRATION_API.md)에 있습니다.

## 1. 구성

| 자리 | 내용 |
| --- | --- |
| `frontend/src/core/electoral/` | 계산 전부(TypeScript). `HemiElection.electoral`로 읽는다 |
| `frontend/screens/features/districting.jsx` | 선거구 획정 화면 · 지도 편집 · 절차 · 월간 진행. 세이브 칸 `pvDistricting` |
| `frontend/screens/features/electionlaw.jsx` | 위반 사건 · 피선거권 · 선거관리기관. 세이브 칸 `pvElectionlaw` |
| `js/game/districts.js` · `district-election.js` · `by-election.js` · `election-run.js` | 개표가 묶인 선거구를 읽는 자리 |
| `tests/electoral-system.browser.cjs`, `frontend/src/core/electoral/electoral.test.ts` | 검증 |

이미 있던 것은 다시 만들지 않았다. 기관 부패도 · 예산 · 감사는 `links`의 `integrity` · `commission`, 투표 절차에 대한 불안은 선거 기록의 `perception`, 재검표와 선거 소송은 선거 기록의 `review`, 재판부 표결은 `HemiElection.judiciary`, 보궐선거 공식은 `HemiElection.constituencies.fillVacancies`를 그대로 쓴다.

## 2. 선거구 획정

- **단위와 선거구.** 지도의 도형 하나가 가장 작은 단위다. 선거구는 단위를 묶은 것이며 대표 단위의 키를 이름표로 쓴다. 지도 원본(`simState.districtSvgMaps`)은 바꾸지 않는다. 확정하면 `simState.districtSeatCounts`에서 대표 단위가 의석을, 나머지가 0을 가진다.
- **만드는 방법.** 의석만 다시 나누기(경계 유지), 경계 조금 고치기(편차가 큰 곳만), 처음부터 다시 그리기, 직접 편집(고르기 · 단위 옮기기 · 나누기 · 합치기 · 의석 · 이름).
- **자동 획정.** 무작위 신장 트리를 잘라 둘로 나누기를 되풀이한다(DeFord et al., 2021의 ReCom에서 가져온 생각). 이 방법의 표본이 특정 분포를 따른다고 주장하지 않는다.
- **기준.** 선거구당 의석 범위, 허용 편차(기본 10%), 행정구역 경계, 땅이 이어질 것, 섬 예외. 10%와 10년 주기는 Venice Commission(2002)의 권고를 기본값으로 삼았다. 같은 문서는 특별한 사정이 없으면 15%를 넘지 말라고 한다.
- **선거제도.** 선거구당 의석이 1이면 소선거구, 2 이상이면 중대선거구로, 비례 의석이 따로 있으면 혼합형으로 계산한다. 지역구가 없는 순수 비례제에서는 화면이 까닭을 알리고 지표를 계산하지 않는다.
- **인구.** 지도에 적은 인구는 그대로 두고 배율만 따로 움직인다. 인구조사 값(획정에 쓰는 값)과 지금 추정치(실제)를 나눈다. 인구를 적지 않은 지역은 원래 의석에 비례한다고 어림하고 화면에 그 수를 적는다.
- **주체.** 독립위원회 · 의회 · 정부. 정하지 않으면 선관위 독립성, 법원 독립성, 경쟁 선거가 막힌 체제인지로 정한다.
- **절차.** 의견 수렴 30일 → (의회 승인) → 이의 제기 30일 → 재판 60일 → 확정. 확정한 안은 다음 총선부터 쓴다. 위헌이면 그 안을 버리고, 이미 선거를 치렀으면 다음 총선은 원래 선거구로 돌아간다.
- **스스로 움직임.** 기한이 됐고 편차가 허용 폭을 넘거나, 편차가 허용 폭의 두 배를 넘고 마지막 획정 때보다 뚜렷이 커지면 시작한다. 상원 · 3원은 지역을 대표해 일부러 다르게 짜는 일이 많으므로 규칙에서 켰을 때만 저절로 한다.

## 3. 대표성 지표

| 지표 | 계산 | 쓰는 선거 |
| --- | --- | --- |
| 표의 등가성 | ½Σ\|의석 몫 − 인구 몫\| (Samuels & Snyder, 2001) | 지역구가 있는 모든 선거 |
| 가장 무거운 표와 가벼운 표의 비 · 최대 편차 | 의석당 인구의 최대 ÷ 최소, 평균과의 차이 | 지역구가 있는 모든 선거 |
| 사표율 | 그 선거구에서 의석을 하나도 얻지 못한 표의 몫 | 혼합형에서는 주의 |
| 득표율과 의석률의 괴리 | √(½Σ(vᵢ − sᵢ)²) (Gallagher, 1991) | 모든 제도. 소선거구제에서는 원래 크다 |
| 유효 정당 수 | 1/Σp² (Laakso & Taagepera, 1979) | 모든 제도 |
| 효율성 격차 | (B의 버린 표 − A의 버린 표) / 전체 표 (McGhee, 2014; Stephanopoulos & McGhee, 2015) | **양당제 소선거구만** |
| 중앙값 − 평균 | (McDonald & Best, 2015) | **양당제 소선거구만** |
| 정파적 편향 | 모든 선거구를 고르게 흔들어 50:50으로 맞췄을 때의 의석 몫 − ½ (Gelman & King, 1994; Katz et al., 2020) | **양당제 소선거구만** |
| 조밀성 | 4πA/P² (Polsby & Popper) | 늘 주의. 해안선과 지도 정밀도에 크게 좌우된다 |
| 중립안과의 차이 | 같은 기준으로 그린 안 8~12개에서 집권 세력이 얻은 의석 몫과의 차이 | 지역구가 있는 모든 선거 |

양당제 지표는 모든 선거구가 1인 선거구이고, 상위 두 정당이 85% 이상이며, 유효 정당 수가 2.6 이하일 때만 계산한다. 이 문턱은 설계값이다. 선거구가 7개보다 적거나 두 당의 차이가 커서 경쟁적이지 않으면 "주의해서 읽기"로 표시한다.

**부당성 점수(0~100, 설계값)** = 인구(최대 40) + 정파(최대 50) + 형태(최대 10). 정파 부분은 중립안들의 흩어짐을 벗어난 만큼만 센다. 지지층이 도시에 몰려 생기는 쏠림은 중립안에도 나타나므로 게리맨더링으로 세지 않는다(Chen & Rodden, 2013).

**여파.** `u = max(0, 점수 − 12)/88`, `보임 = 0.25 + 0.75 × 언론 자유`. 지지율 −6u·보임, 선관위 신뢰 −14u, 선관위 독립성 −5u, 긴장 +14u·보임, 국제 평가 −4u. 쓰이는 동안에는 다달이 불만과 개혁 요구가 아래 식으로 움직인다.

```
불만'  = 불만 + 6·tanh(max(0, 점수 − 15)/30)·(1 − 불만/100) − (0.05 + 0.04·자유)·불만
요구'  = 요구 + 5·자유·logistic((불만 − 40)/6)·(1 − 요구/100) − 0.05·요구
```

불만이 50을 넘으면 시위가, 요구가 50을 넘으면 독립위원회 요구가 나온다. 최소 단계에서는 정부가 법원과 언론의 힘에 따라 스스로 답한다.

## 4. 선거법 위반과 피선거권

의혹 → 수사 → 기소 → 재판 → 상소 → 확정. 자리와 권리를 바꾸는 코드는 확정판결(`sanction`, `punish`) 한 곳뿐이다. 의혹은 30일 안에 단서가 모자라면 근거 없음으로 끝난다.

- 법률 설정: 당선 무효 벌금 기준(평균 소득 며칠치), 벌금형 · 징역형 뒤 출마 제한, 공직 제한, 심급, 공소시효, 정당 책임, 사면권, 일반 형사 유죄의 적용, 재보궐까지의 날수.
- 같은 증거라도 기관이 독립적이지 않으면 여당은 기소 · 유죄의 문턱이 오르고 야당은 내린다. 독립성이 낮은 나라에서는 야당에 대한 조작된 증거도 생길 수 있다.
- 당선 무효는 지역구면 빈자리와 재보궐선거로, 비례대표면 같은 명부의 사람 교체로 이어진다.
- 사면은 공직 제한만 풀고, 출마 자격은 복권해야 돌아온다. 둘 다 지지율 · 법원 독립성 · 선관위 신뢰를 잃는다.
- 대선 · 총리 선거 · 지역구 후보 등록에서 제한 중인 사람을 뺀다. 기간이 끝나면 저절로 풀린다.

## 5. 선거관리기관

선거 기록마다 **실제 부정**(명부 조작 확인 · 조사 중), **행정 오류**(투표용지 부족 · 개표 불일치), **대중의 의심**(절차에 대한 불안 0~40)을 따로 적는다. 사전투표 · 우편투표 · 개표기를 쓴다는 사실은 의심에만 들어간다. 시험이 이 구분을 지킨다.

결과를 믿는 정도 = 0.55·신뢰 + 0.25·독립성 + 0.2·역량 − 의심 − (오류 + 부정)·(0.5 + 0.5·언론 자유). 위원 임명 방식은 시정수 24개월로 실질 독립성을 목표값까지 끌어당긴다.

## 6. 복잡도

| 단계 | 내용 |
| --- | --- |
| 최소 | 정부 · 의회 · 법원이 스스로 진행한다. 선거구, 재판, 재보궐의 결과는 그대로 일어난다 |
| 중간 | 표결 · 소송 · 사면을 직접 고른다 |
| 최대 | 그리는 목적(특정 정당에 유리하게), 인구 이동 속도, 의혹 고발, 부패도 확인까지 |

## 7. 연구를 게임 수치로 옮긴 방법

**실증값 그대로 쓴 것은 공식(지표의 정의)과 Venice Commission의 10% · 15% · 10년뿐이다.** 정치적 효과의 크기는 모두 게임 설계값이며, 아래 연구에서는 방향만 가져왔다.

| 연구 | 대상과 한계 | 적용 |
| --- | --- | --- |
| Samuels & Snyder (2001) | 78개국 의회. 상원은 하원보다 불균등한 일이 많다 | 등가성 공식, 상원을 저절로 다시 그리지 않음 |
| Ong et al. (2017) | 국가 간 비교. 불균등과 민주주의의 관계가 직선이 아니다. 인과로 읽지 않는다 | 체제에 따라 그리는 주체와 이익 추구가 달라짐 |
| Chen & Rodden (2013) | 미국. 지지층의 지리만으로도 쏠림이 생긴다 | 중립안과 견준 만큼만 정파적 왜곡으로 셈 |
| Carson et al. (2014) | 미국 하원 1972~2012년. 위원회 · 법원이 그린 구역의 경쟁이 더 컸다 | 독립위원회의 이익 추구가 가장 작음 |
| van Ham & Garnett (2019) | 여러 나라의 선거관리기관. 법으로 정한 독립성과 실제가 다를 수 있다 | 임명 방식이 실질 독립성을 천천히 끌어당김 |
| Birch (2008) | 여러 나라 설문. 기관 독립성과 선거 신뢰의 관계는 측정 방법에 따라 다르다 | 독립성의 몫(0.25)을 신뢰(0.55)보다 작게 둠 |
| Kerr & Lührmann (2017) | 47개국 설문. 언론이 자유로울수록 조작된 선거의 신뢰가 낮다 | 드러난 문제의 영향에 언론 자유를 곱함 |
| Rød (2019) | 경쟁적 권위주의 체제의 선거 뒤 시위. 다른 체제로 넓히지 않는다 | 왜곡 → 불만 → 시위의 순서와 문턱 |

## 8. 시험 결과

아래는 이 브랜치에서 실제로 돌린 결과다.

| 검사 | 결과 |
| --- | --- |
| `npm run build` (TypeScript 검사 포함) | 통과 |
| `frontend` 단위 시험 | 417개 통과 (새 시험 31개 포함) |
| 저장소 단위 시험 `npm test` | 128개 통과 |
| `i18n-check --strict` · 화면 틀 · 고지 · 글꼴 · 자산 목록 | 통과 |
| 브라우저 시험 `run-tests.cjs full` 105개 | 102개 통과. 실패한 3개는 따로 다시 돌려 통과 |
| Electron 시험 · 배포판 | 돌리지 않음. GitHub 검사에서 확인 |

다시 돌려 통과한 3개는 이렇게 본다. 세 파일 모두 main에서도 통과한다.

- `minister-report`: 불황 뒤 성장률이 −3%보다 낮은지 본다. 시작 씨앗이 매번 달라 main에서도 −7.3~−3.5%로 흩어져 가끔 문턱을 넘는다. 이 브랜치의 값은 −10.7~−5.6%였다(각 14회).
- `roadmap`: 단추를 누른 직후 바뀐 목록을 기다리지 않고 읽는다. 이번 작업은 로드맵을 고치지 않았다.
- `studio`: 제작 화면에서 게임으로 넘어가기를 60초 안에 마치지 못했다. 여러 시험이 함께 돌 때 한 번 일어났고 원인은 확인하지 못했다.

권력집단 관계망 브랜치(PR 21)와 임시로 합쳐 빌드한 상태에서 아래 사건 8종이 모두 전달되고, 440일을 진행해도 수가 깨지지 않는 것을 확인했다. 그 합친 코드는 저장소에 남기지 않았다.

### 같은 유권자, 다른 제도

`electoral.test.ts`는 유권자 분포를 고정하고 한 가지만 바꿔 되풀이한다.

- **선거구만 바꿈**: 한 정당에 유리하게 다듬은 지도는 모든 기준을 지키면서도 중립안들이 주지 않는 의석을 낸다. 부당성 점수가 이를 잡아낸다.
- **제도만 바꿈**: 6개 정당, 선거구당 1석 → 중간 → 큰 규모로 갈수록 사표율과 갤러거 지수가 함께 줄어든다.
- **긴 시간**: 불만 · 요구 100년, 인구 배율 200년에도 범위를 벗어나거나 끝에 붙지 않는다. 브라우저에서는 튜토리얼 나라를 30년 진행해 모든 수가 유한한지 본다.

## 9. 알려진 한계

- 지도의 도형 하나는 더 나눌 수 없다. 미국처럼 주가 도형 하나인 지도에서는 주 안의 경계를 그릴 수 없고 의석만 옮길 수 있다.
- 도형 하나가 의석 하나인 지도(일본 등)에서 의석 수를 그대로 두면 경계를 바꿀 여지가 거의 없다.
- 지난 선거의 결과 지도는 지금의 선거구로 그린다. 득표와 당선 기록은 바뀌지 않는다.
- 혼합형의 권역 명부는 전국 명부로 어림해 견준다. 실제 선거는 게임의 원래 공식대로 계산한다.
- 재보궐선거는 남은 임기를 따지지 않는다.
- 인구가 적히지 않은 지역은 의석으로 어림하므로 그 지역의 편차는 뜻이 없다. 화면에 그 수를 적는다.
- 중립안은 8~12개라 정밀한 통계 검정이 아니다.

## 10. 확인하지 못한 것

- Gelman & King (1994)의 끝 쪽, Polsby & Popper (1991)의 법학지 서지, Stephanopoulos & McGhee (2015)의 끝 쪽은 원문으로 확인하지 못해 게임 크레딧에 싣지 않았다.
- 효과의 크기를 실제 나라 자료로 맞추지 않았다.
- 모바일 화면은 개발 범위가 아니라 확인하지 않았다.

## 11. 참고문헌 (APA 7)

게임 크레딧에도 같은 목록이 나온다(`references.ts`). 서지는 Crossref에서 확인했고, Venice Commission 문서는 원문 주소를 적었다.

- Birch, S. (2008). Electoral institutions and popular confidence in electoral processes: A cross-national analysis. *Electoral Studies, 27*(2), 305–320. https://doi.org/10.1016/j.electstud.2008.01.005
- Carson, J. L., Crespin, M. H., & Williamson, R. D. (2014). Reevaluating the effects of redistricting on electoral competition, 1972–2012. *State Politics & Policy Quarterly, 14*(2), 165–177. https://doi.org/10.1177/1532440013520245
- Chen, J., & Rodden, J. (2013). Unintentional gerrymandering: Political geography and electoral bias in legislatures. *Quarterly Journal of Political Science, 8*(3), 239–269. https://doi.org/10.1561/100.00012033
- DeFord, D., Duchin, M., & Solomon, J. (2021). Recombination: A family of Markov chains for redistricting. *Harvard Data Science Review*. https://doi.org/10.1162/99608f92.eb30390f
- European Commission for Democracy through Law. (2002). *Code of good practice in electoral matters: Guidelines and explanatory report* (Opinion No. 190/2002, CDL-AD(2002)023rev2-cor). Council of Europe. https://www.coe.int/en/web/venice-commission/-/opinion-190
- Gallagher, M. (1991). Proportionality, disproportionality and electoral systems. *Electoral Studies, 10*(1), 33–51. https://doi.org/10.1016/0261-3794(91)90004-C
- Katz, J. N., King, G., & Rosenblatt, E. (2020). Theoretical foundations and empirical evaluations of partisan fairness in district-based democracies. *American Political Science Review, 114*(1), 164–178. https://doi.org/10.1017/S000305541900056X
- Kerr, N., & Lührmann, A. (2017). Public trust in manipulated elections: The role of election administration and media freedom. *Electoral Studies, 50*, 50–67. https://doi.org/10.1016/j.electstud.2017.08.003
- Laakso, M., & Taagepera, R. (1979). “Effective” number of parties: A measure with application to West Europe. *Comparative Political Studies, 12*(1), 3–27. https://doi.org/10.1177/001041407901200101
- McDonald, M. D., & Best, R. E. (2015). Unfair partisan gerrymanders in politics and law: A diagnostic applied to six cases. *Election Law Journal, 14*(4), 312–330. https://doi.org/10.1089/elj.2015.0358
- McGhee, E. (2014). Measuring partisan bias in single-member district electoral systems. *Legislative Studies Quarterly, 39*(1), 55–85. https://doi.org/10.1111/lsq.12033
- Ong, K.-M., Kasuya, Y., & Mori, K. (2017). Malapportionment and democracy: A curvilinear relationship. *Electoral Studies, 49*, 118–127. https://doi.org/10.1016/j.electstud.2017.06.004
- Rød, E. G. (2019). Fraud, grievances, and post-election protests in competitive authoritarian regimes. *Electoral Studies, 58*, 12–20. https://doi.org/10.1016/j.electstud.2019.01.003
- Samuels, D., & Snyder, R. (2001). The value of a vote: Malapportionment in comparative perspective. *British Journal of Political Science, 31*(4), 651–671. https://doi.org/10.1017/S0007123401000254
- van Ham, C., & Garnett, H. A. (2019). Building impartial electoral management? Institutional design, independence and electoral integrity. *International Political Science Review, 40*(3), 313–334. https://doi.org/10.1177/0192512119834573

크레딧에 싣지 않은 공식의 출처:

- Gelman, A., & King, G. (1994). A unified method of evaluating electoral systems and redistricting plans. *American Journal of Political Science, 38*(2). https://doi.org/10.2307/2111417
- Polsby, D. D., & Popper, R. D. The third criterion: Compactness as a procedural safeguard against partisan gerrymandering. https://doi.org/10.2139/ssrn.2936284
- Stephanopoulos, N. O., & McGhee, E. M. (2015). Partisan gerrymandering and the efficiency gap. *University of Chicago Law Review, 82*, 831. https://hls.harvard.edu/bibliography/partisan-gerrymandering-and-the-efficiency-gap
