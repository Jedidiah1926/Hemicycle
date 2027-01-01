# 권력집단 관계망 — 설계와 검증

권력집단 사이의 방향 있는 관계, NPC끼리의 동맹과 배신, 유착의 비용을 더했다. 기존 권력집단 · 협상 · 숙청 · 체제 계산은 그대로 두고, 집단 사이의 고정된 우호 · 적대 짝만 관계 행렬로 바꾼다.
화면은 국가 › 권력 구조 › 권력 관계망, 계산은 `frontend/src/core/power-network/`, 연결은 [통합 문서](../design/POWER_NETWORK_INTEGRATION.md)에 있다.

## 1. 계산

집단 i가 j에게 품은 값 R[i][j]를 0~100으로 둔다. R[i][j]와 R[j][i]는 따로 움직인다.

- **저장하는 7개**: 신뢰, 공포, 적대감, 유착, 정보 공유, 협력의 기억, 배신의 기억
- **나라의 상태에서 매번 읽는 6개**: 이해관계 일치, 이념 거리, 경제적 의존, 인사 의존, 경쟁, 교섭력

`dR/dt = (R*(X) − R) / τ`, `R* = 100·σ(Σ 항)`. 공포는 `100·(1 − e^(−x))`. σ 때문에 어떤 입력에서도 0~100을 벗어나지 않는다.
하루씩 진행하든 한 달을 건너뛰든 같은 날짜를 같은 순서로 계산한다. 난수는 게임의 시드 난수만 쓴다.

| 값 | 오를 때 τ(개월) | 내릴 때 τ |
| --- | --- | --- |
| 신뢰 | 14 | 5 |
| 공포 | 2 | 8 |
| 적대감 | 5 | 10 |
| 유착 | 12 | 8 |
| 정보 공유 | 3 | 3 |
| 협력의 기억 | 12 | 24 |
| 배신의 기억 | 12 | 48 |

- **이해관계**: `I_i′ S I_j` 꼴의 이차형식. 나쁘게 채워지는 이해일수록 무겁다.
- **이념 거리**: 경제 · 질서 · 전통 · 개방 네 축의 가중 거리. 축의 무게는 실업, 긴장, 대외 의존에 따라 달라지고, 강경파가 강하면 그 집단이 중심에서 멀어진다.
- **삼자 관계**: 친구의 친구와 적의 적은 `tanh(3·Σ s_ik·s_kj)`로 더한다.
- **체제**: 이름으로 나누지 않는다. 사법 독립, 언론 자유, 계엄, 긴장, 권력의 개인화, 시장 비중, 지방 자치, 통치 기반의 비중을 읽는다. 나라 이름과 ID는 쓰지 않는다.

집단마다 한 달에 한 번 판단한다: 지도자 지지 철회와 복귀, 보복, 배신, 이탈, 중립, 화해, 공식 동맹, 비공식 협력, 정책별 협력, 공동의 적 연합, 세력 견제. 지지 철회에는 먼저 떠난 집단의 비중이 들어가 연쇄가 생긴다. 법이 강한 나라의 법원 · 군 · 경찰 · 정보기관 · 관료는 공식 동맹에 거의 나서지 않는다.

**핵심 지지 집단**은 통치 기반의 비중을 표로 보는 가중 투표의 Shapley–Shubik 지수로 잰다.

## 2. 유착

신뢰가 높다고 유착은 아니다. 공권력을 쥔 쪽과 대가를 줄 수 있는 쪽 사이의 규칙 밖 거래만 센다. 35 아래는 정상 협력, 35~55는 주의, 55부터 불법 유착이다.

- **단기**: 서로 신뢰와 정보 공유가 늘고, 지도자와의 유착은 충성도를 최대 5 올린다.
- **장기**: 연간 GDP의 최대 0.8%가 국가채무로 새고, 관련 기관과 감사기관의 부패도가 한 달에 최대 1.5 오르고, 공직 인재가 준다.
- **드러남**: 내부 고발이 나온 뒤 감시가 강하면 폭로되고 연결된 유착으로 번진다. 약하면 묻히고 은폐가 쌓여 정보가 나빠진다.

## 3. 같은 원인을 두 번 세지 않는 방법

| 원인 | 반영하는 곳 | 반영하지 않는 곳 |
| --- | --- | --- |
| 집단 사이 우호 · 적대 | 조직력 ±25, 입장 | 기존 고정 짝은 같은 비율로 빠진다 |
| 집단의 만족도 | 기존 만족도 | 관계망의 충성도 변화 |
| 유착 | 기관 부패도, 국가채무 | 행정력(부패도를 통해서만), 국고 부패도 |
| 숙청의 인재 손실 | 행정력에 기존 지연 비용과 관계망 손실 가운데 큰 쪽 하나 | 둘의 합 |
| 숙청의 조직력 · 지도자 교체 | 기존 숙청 | 관계망에는 기억 · 공포만 |
| 협상이 깨진 집단의 내부 정리 | 기억과 작은 공포 | 지도자가 명령한 숙청과 구별 |
| 체제 고유 효과 | 기존 벡터장 | 관계망은 그 결과(만족도 · 언론 · 사법)만 읽는다 |

관계망의 비중은 `1 − e^(−t/90일)`로 커진다. 그래서 예전 세이브를 열어도 첫날 통제력이 튀지 않는다.

정보 정확도는 행정력 계산에도 들어간다. 숙청은 인재와 정보 두 갈래로 행정력에 닿지만, 둘은 다른 손실이라 그대로 두었다.

## 4. 화면과 복잡도

| 단계 | 보이는 것 |
| --- | --- |
| 최소 | 지지 기반, 관계도, 변화 기록. 결과는 모두 그대로 일어난다 |
| 중간 | 원인 설명, 특혜 · 동맹 제안 · 중재 · 유착 수사 |
| 최대 | 모든 항목, 이간, 숙청 |

개입은 30일에 한 번이다. 관계도는 고른 집단의 강한 관계를 8개까지만 그리고, 집단의 자리는 바뀌지 않는다. 관계는 선의 모양과 글로도 구분한다.
**실제 / 정부 보고**를 바꾸어 볼 수 있다. 보고에서는 공포가 큰 집단이 충성하는 척하고, 몰래 맺은 협력과 드러나지 않은 유착이 빠진다.

## 5. 근거의 구분

- **실증 계수**: 없다. 논문의 추정치를 게임 수치로 옮겨 쓴 곳이 없다.
- **문헌 기반**: 영향의 방향과 함수 모양. 아래 표에 적었다.
- **설계값**: 모든 계수, 시정수, 임계값 35 · 55, 상한. 여러 체제를 장기 재생하며 정했다.

| 적용 | 문헌 | 연구 대상과 한계 |
| --- | --- | --- |
| 배신 기억이 협력 기억보다 크고 오래간다 | Baumeister et al. (2001); Axelrod & Hamilton (1981) | 개인 심리와 반복 게임. 조직에 그대로 적용된다는 증거는 아니다 |
| 친구의 친구, 적의 적 | Cartwright & Harary (1956) | 이론 모형 |
| 세력 견제와 위협 | Walt (1985) | 국가 사이의 동맹. 국내 집단에는 유추로 썼다 |
| 연쇄 지지 철회 | Granovetter (1978); Kuran (1991) | 임계 모형과 1989년 동유럽 사례 |
| 지도자가 엘리트 협력에 기댄다 | Acemoglu et al. (2008); Boix & Svolik (2013) | 이론 중심. 독재 체제 |
| 공포가 보고를 왜곡한다 | Wintrobe (1990); Kuran (1991) | 이론과 사례 |
| 숙청의 기회와 위험 | Sudduth (2017) | 독재 체제의 엘리트 숙청. 인재 손실의 크기를 주지 않는다 |
| 정실 인사의 행정 비용 | Xu (2018) | 대영제국 식민지 총독 |
| 정경유착, 언론 포획 | Faccio (2006); Besley & Prat (2006) | 여러 나라의 상장기업; 이론과 국가 비교 |
| 감사와 폭로 | Ferraz & Finan (2008); Dyck et al. (2010) | 브라질 시장 선거; 미국 대기업 |
| 협력과 부패의 구분 | Thompson (2018); Hicken (2011) | 개념 정리와 개관 |
| 핵심 지지 집단 | Shapley & Shubik (1954) | 투표 지수. 연합이 똑같이 잘 생긴다고 가정한다 |

서지와 DOI는 Crossref에서 확인했다. 본문 전체가 아니라 서지와 초록 수준에서 확인했으므로 표의 내용은 방향만 뒷받침한다.

## 6. 참고문헌

- Acemoglu, D., Egorov, G., & Sonin, K. (2008). Coalition formation in non-democracies. *The Review of Economic Studies, 75*(4), 987–1009. https://doi.org/10.1111/j.1467-937X.2008.00503.x
- Axelrod, R., & Hamilton, W. D. (1981). The evolution of cooperation. *Science, 211*(4489), 1390–1396. https://doi.org/10.1126/science.7466396
- Baumeister, R. F., Bratslavsky, E., Finkenauer, C., & Vohs, K. D. (2001). Bad is stronger than good. *Review of General Psychology, 5*(4), 323–370. https://doi.org/10.1037/1089-2680.5.4.323
- Besley, T., & Prat, A. (2006). Handcuffs for the grabbing hand? Media capture and government accountability. *American Economic Review, 96*(3), 720–736. https://doi.org/10.1257/aer.96.3.720
- Boix, C., & Svolik, M. W. (2013). The foundations of limited authoritarian government: Institutions, commitment, and power-sharing in dictatorships. *The Journal of Politics, 75*(2), 300–316. https://doi.org/10.1017/S0022381613000029
- Cartwright, D., & Harary, F. (1956). Structural balance: A generalization of Heider’s theory. *Psychological Review, 63*(5), 277–293. https://doi.org/10.1037/h0046049
- Dyck, A., Morse, A., & Zingales, L. (2010). Who blows the whistle on corporate fraud? *The Journal of Finance, 65*(6), 2213–2253. https://doi.org/10.1111/j.1540-6261.2010.01614.x
- Faccio, M. (2006). Politically connected firms. *American Economic Review, 96*(1), 369–386. https://doi.org/10.1257/000282806776157704
- Ferraz, C., & Finan, F. (2008). Exposing corrupt politicians: The effects of Brazil’s publicly released audits on electoral outcomes. *The Quarterly Journal of Economics, 123*(2), 703–745. https://doi.org/10.1162/qjec.2008.123.2.703
- Granovetter, M. (1978). Threshold models of collective behavior. *American Journal of Sociology, 83*(6), 1420–1443. https://doi.org/10.1086/226707
- Hicken, A. (2011). Clientelism. *Annual Review of Political Science, 14*, 289–310. https://doi.org/10.1146/annurev.polisci.031908.220508
- Kuran, T. (1991). Now out of never: The element of surprise in the East European revolution of 1989. *World Politics, 44*(1), 7–48. https://doi.org/10.2307/2010422
- Shapley, L. S., & Shubik, M. (1954). A method for evaluating the distribution of power in a committee system. *American Political Science Review, 48*(3), 787–792. https://doi.org/10.2307/1951053
- Sudduth, J. K. (2017). Strategic logic of elite purges in dictatorships. *Comparative Political Studies, 50*(13), 1768–1801. https://doi.org/10.1177/0010414016688004
- Thompson, D. F. (2018). Theories of institutional corruption. *Annual Review of Political Science, 21*, 495–513. https://doi.org/10.1146/annurev-polisci-120117-110316
- Walt, S. M. (1985). Alliance formation and the balance of world power. *International Security, 9*(4), 3–43. https://doi.org/10.2307/2538540
- Wintrobe, R. (1990). The tinpot and the totalitarian: An economic theory of dictatorship. *American Political Science Review, 84*(3), 849–872. https://doi.org/10.2307/1962769
- Xu, G. (2018). The costs of patronage: Evidence from the British Empire. *American Economic Review, 108*(11), 3170–3198. https://doi.org/10.1257/aer.20171339

게임의 크레딧에도 같은 목록이 나온다 (`references.ts`).

## 7. 30년 재생

시드 7, 월 단위. 신뢰 · 적대 · 유착은 모든 짝의 최소/중앙/최대다. 통제력은 관계망 없음 → 30년 뒤.

| 체제 상태 | 신뢰 | 적대 | 유착 | 통제력 | 마지막 5년의 사건 |
| --- | --- | --- | --- | --- | --- |
| 민주정 | 9/45/86 | 3/14/41 | 0/0/24 | 65.6 → 65.7 | 52 |
| 개인독재 | 3/37/88 | 3/18/80 | 0/4/94 | 52.1 → 51.6 | 41 |
| 군정 | 4/38/86 | 3/19/79 | 0/3/92 | 53.2 → 52.8 | 18 |
| 신정 | 9/40/86 | 3/17/60 | 0/2/81 | 56.1 → 55.8 | 25 |
| 절대왕정 | 8/39/84 | 4/18/63 | 0/2/87 | 59.5 → 59.3 | 36 |
| 일당제 | 3/38/88 | 3/18/79 | 0/4/76 | 54.2 → 53.8 | 21 |
| 평의회 | 9/43/91 | 3/15/46 | 0/1/47 | 61.5 → 61.7 | 32 |

같은 군부 숙청이 남기는 공포는 민주정 21.9, 개인독재 31.9였다. 2년 뒤 인재는 숙청하지 않았을 때보다 1.9~2.8, 행정력은 0.7~1.0 낮았다.

## 8. 검증

| 검사 | 결과 |
| --- | --- |
| `tsc --noEmit`, 프로덕션 빌드 | 통과 |
| 단위 테스트 (`frontend`, vitest) | 413개 통과. 관계망 27개 포함 |
| Node 테스트 | 128개 통과 |
| 번역 검사 `i18n-check --strict`, 화면 템플릿 검사 | 통과 |
| `tests/power-network.browser.cjs` | 통과. 접근, 관계도 자리 고정, 행렬, 2년 진행, 저장과 재불러오기, 관계망이 없던 세이브, 망가진 세이브, 개입 6가지, 숙청, 되돌리기, 복잡도, 영어, 세 테마 |
| 브라우저 회귀 `full` 105개 | 처음 100개 통과, 5개 실패. 아래처럼 고치거나 원인을 확인했다 |

실패 5개:

- `release` · `sidenav` · `tutorial-courses`: 새 화면과 폴더, 강의가 늘어 목록과 개수가 달라졌다. 새 항목을 기대 목록에 더했고 검사 조건은 그대로다.
- `i18n-theme`: 라이트 테마에서 배지의 명암비가 2.32였다. 배지를 바꿔 고쳤다.
- `economy-desk`: 불황 분기 수가 10을 넘어야 하는데 9가 나왔다(전체 실행에서 1번, 단독 3번 가운데 1번). 이 검사는 시작 상태가 매번 무작위다. 시작 상태만 바꿔 잰 값은 main이 12~50(18번), 이 브랜치가 16~62(18번)로 겹친다. 관계망 때문이라는 증거는 찾지 못했지만, main에서 같은 실패를 재현하지도 못했다. 검사는 고치지 않았다.

`long` 묶음(성능 · 메모리)은 실행하지 않았다.

## 9. 확인하지 못한 것

- 선거제도(A) 브랜치와 함께 실행한 상태. 약속한 창구만 만들었다.
- 사람이 오래 플레이했을 때의 재미와 난이도.
- 데스크톱 앱(Electron)에서의 실행. 화면 코드는 웹과 같다.

## 10. 알려진 한계

- 안정된 나라에서는 통제력 변화가 작다. 차이는 숙청, 유착, 지지 철회가 생길 때 나타난다.
- 정책별 협력이 잦다. 민주정에서 한 해 6건쯤이며, 지지 기반의 최근 변화에서는 빼고 변화 기록에만 남긴다.
- 기록은 최근 120건, 월별 관계는 12개월만 저장한다.
- 집단은 한 덩어리로 움직인다. 내부 파벌은 강경파 비율로만 들어간다.
- 지방 권력과 지역 토호, 외국 정부는 각각 하나의 집단으로 묶여 있다. 지역별 · 국가별 유착은 나누지 않는다.
