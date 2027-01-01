# 0.70.0 경제·정치·사회 연동 검증

> 이전 버전의 검증 기록입니다. 0.73.0부터 국명별 계산을 폐지했습니다. [현재 모형과 검증 결과](STATE.md)

저장소 최상위에서 `python tools/calibrate.py --check-engine`을 실행한다. 표준 Python과 Node.js로 계산하며 네트워크 연결이 필요 없다. 게임에 포함한 연산과 분석식이 130개 국가·연도 조합에서 일치하는지 검사한다. 빌드 변경 시 frontend에서 npm run build를 먼저 실행한다.

## 자료

- [panel.csv](panel.csv)는 한국·미국·영국·독일·일본의 1999–2024년 자료다. 실질 GDP 성장률, 소비자물가 상승률, ILO 모형 실업률은 [World Development Indicators](https://databank.worldbank.org/source/world-development-indicators)의 2026-12-16 갱신본이다. 단위는 %다. [World Happiness Report의 생활 만족도](https://ourworldindata.org/grapher/happiness-cantril-ladder)는 0–10점이며 결측치는 비워 뒀다. 관측·발표 기간이 겹칠 수 있다.
- 갱신 시 [GDP](https://api.worldbank.org/v2/en/indicator/NY.GDP.MKTP.KD.ZG?downloadformat=csv), [CPI](https://api.worldbank.org/v2/en/indicator/FP.CPI.TOTL.ZG?downloadformat=csv), [실업](https://api.worldbank.org/v2/en/indicator/SL.UEM.TOTL.ZS?downloadformat=csv) ZIP을 지표 코드 이름으로, [생활 만족도 CSV](https://ourworldindata.org/grapher/happiness-cantril-ladder.csv)를 hap으로 저장하고 `python tools/calibrate.py --refresh 자료폴더`를 실행한다. 최신판으로 갱신하면 과거 수치도 달라질 수 있다.
- [elections.csv](elections.csv)는 집권당 또는 총리 소속 정당의 직전·당해 선거 전국 득표율을 수기로 정리한 비교표다. 개표 원본이나 정당별 지지율 조사 자료와 구별한다. 국가별로 다음 기준을 적용했다. 반올림과 정당 계보 분류에 따른 오차가 있다.

| 국가 | 비교 대상 | 결과 확인처 |
|---|---|---|
| 한국 | 대선, 정당 변경 시 전임 당선자 계열 후보. 2017·2025년은 탄핵 전 집권당 기준 | [중앙선거관리위원회](https://info.nec.go.kr/) |
| 미국 | 대선 전국 득표율 | [FEC](https://www.fec.gov/introduction-campaign-finance/election-results-and-voting-information/) |
| 영국 | 하원 총선 전국 득표율 | [House of Commons Library](https://commonslibrary.parliament.uk/research-briefings/cbp-7529/), 2024년은 [CBP-10009](https://commonslibrary.parliament.uk/research-briefings/cbp-10009/) |
| 독일 | 연방의회 제2표, CDU와 CSU 합산 | [연방선거관리관](https://www.bundeswahlleiterin.de/bundestagswahlen.html) |
| 일본 | 중의원 비례대표 전국 합산 | [총무성](https://www.soumu.go.jp/senkyo/senkyo_s/data/shugiin/) |

## 정치 경로

> 이 절의 계수는 0.73.0까지의 값이다. 현재 계수는 [국가 간 자료](empirical/README.md)로 다시 정했다. 현재 식을 이 절의 평가 자료 9건에 적용하면 오차가 7.380%p로 이전 식(7.057)보다 크고 훈련 평균(7.515)보다 작다. `tools/calibrate.py`가 두 식을 함께 출력한다.

대상은 전체 연동의 경제 → 집권당 지지율 경로다. 선거 전년도 지표를 12개월 유지할 때 보통 강도에서 생기는 지지율 변화와 실제 집권당 득표율 변화를 연결했다. 선거 전년도 이후의 경제 수치는 투입하지 않았다. 비교 기준은 1999–2018년 국가별 중앙값으로 고정했다. 훈련 초반 시점에서 이 기준은 미래 자료도 포함하므로 과거 당시의 예측을 복원한 결과로 해석할 수 없다.

2020년 전 25건에서 평균 오차를 보정한 후 월별 포화 함수 **앞**에 곱하는 계수를 0부터 2까지 0.05씩 비교했다. 훈련 오차가 가장 낮은 값은 상한인 2였다. 성장 둔화의 비대칭, 물가 완충폭 2%p, 월별 상한 0.45%p와 효과 감쇠는 설계값이다. 평가용 절편을 게임에 누적하지 않는다.

| 2020–2025년 별도 평가 9건 | 득표율 변화 RMSE (%p) |
|---|---:|
| 훈련 평균만 사용 | 7.515 |
| 기존 공통 기준 | 7.150 |
| 국가별 기준만 변경 | 7.185 |
| 국가별 기준 및 계수 적용 | 6.977 |

한국 2건의 오차는 평균 모형 7.82에서 7.24로 줄었지만 일본 2건은 4.67에서 5.24로 커졌다. 영국은 1건에 불과하다. 한국 탄핵 후 선거 두 건을 훈련·평가에서 제외하고 같은 계수를 사용하면 국가별 기준의 오차는 7.71에서 7.50으로 바뀐다. 성장·물가·실업 항을 각각 하나씩 제외한 평가 오차는 7.35, 7.08, 6.93이다. 실업 항의 독립적인 예측 개선은 확인되지 않았다. 평가 자료에 맞춰 항목을 재선택하지 않았다.

게임에서는 국가명 또는 해당 ISO 3자 코드가 일치하면 같은 기준을 사용한다. 국명을 변경하면 공통값으로 돌아갈 수 있다. 과거 한국 시나리오에도 현대 기준이 적용된다. 국가별로 독립 추정한 인과계수는 아니다. 정권 교체, 후보 특성, 제도 차이와 지역별 투표 양상은 이 비교에서 통제하지 않았다.

## 사회 경로

경제 → 시민 불만 경로에서 소비 심리를 중립으로 두고 물가·실업으로 생기는 불만의 부호를 뒤집어 생활 만족도 연간 변화와 비교했다. 연속 두 해 모두 응답이 있는 55건 중 2020년 전 30건에서 기울기를 추정했다. 공통 기준 −0.552, 국가별 기준 −0.288로 모두 예상 방향과 달랐다. 방향을 제한하면 두 모형 모두 기울기가 0이고, 이후 25건의 평균 모형 오차는 0.100점이다. 생활 만족도는 시위나 분노의 직접 측정치가 아니므로 이 결과로 시민 불만 계수를 교체하지 않았다.

게임 크레딧에 APA 7판으로 수록한 Di Tella 등은 물가·실업과 주관적 안녕의 관계, Lee와 Glasure 및 Kang은 한국 경제투표의 분석 단위에 참고했다. Jung과 Green 및 Vavreck은 기존 선거 참여 연구 도구의 참고문헌이다. 논문의 수치를 월별 게임 계수로 옮기지 않았다. 다른 연동 경로의 포화·부호 테스트는 수학적 동작 검사이며 실증 검증 범위에 포함하지 않는다.
