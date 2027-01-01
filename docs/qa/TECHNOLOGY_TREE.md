# 기술 발전과 테크트리: 검증과 변경 내역

구조와 연동 규격은 [TECHNOLOGY_INTEGRATION.md](../design/TECHNOLOGY_INTEGRATION.md), 자료 형식은 [ERA_GUIDE.md](../ERA_GUIDE.md)에 있습니다.

## 실증 연구와 게임 설계값

연구는 영향의 **방향**만 뒷받침합니다. 모든 크기, 속도, 확률은 게임을 위해 정한 값이며 연구의 추정치를 옮긴 것이 아닙니다. 게임 안에서도 기술마다 그렇게 적습니다.

| 기술 · 구조 | 연구 | 적용 범위 |
|---|---|---|
| 인쇄술: 도시와 상업, 종교적 참여 | Dittmar (2011), Rubin (2014) | 15–16세기 유럽 도시 |
| 섬유 기계와 탈곡기: 소요 | Caprettini & Voth (2020) | 1830년대 잉글랜드 |
| 철도: 시장 통합 | Donaldson (2018) | 식민지 인도 |
| 상하수도: 사망률 | Cutler & Miller (2005) | 20세기 초 미국 도시 |
| 로봇: 일자리 | Acemoglu & Restrepo (2020) | 1990–2007년 미국 |
| 이동전화: 정치적 결집 | Manacorda & Tesei (2020) | 아프리카, 경기 침체기 |
| 인터넷: 정부 신뢰. 정보 통제가 약한 곳에서 더 큼 | Guriev 외 (2021) | 3G 보급기 여러 나라 |
| 보급의 S자 곡선 | Griliches (1957) | 미국 교잡 옥수수 |
| 보급 시차 | Comin & Hobijn (2010) | 여러 나라의 15개 기술 |
| 표준의 고착 | Arthur (1989) | 이론 모형 |
| 인재 유출이 꼭 손해만은 아님 | Docquier & Rapoport (2012) | 문헌 검토 |
| 고급 인력과 산업화 | Squicciarini & Voigtländer (2015) | 18세기 프랑스 |

DOI는 Crossref에서 확인했습니다. Griliches (1957)의 끝 쪽(522)만은 Crossref에 시작 쪽밖에 없어 따로 확인하지 못했습니다.

철도와 중앙 행정, 석유와 에너지 안보, 미래와 가상 기술의 영향은 연구에 기대지 않은 설계값입니다.

## 시험 결과

| 검사 | 결과 |
|---|---|
| 타입 검사 `tsc --noEmit`, `npm run build` | 통과 |
| `vitest run` (기술 32개 포함) | 559개 통과 |
| `npm test` (규칙과 저장소 검사) | 133개 통과 |
| 번역 키 검사 `tools/i18n-check.js` | 문제없음 |
| 브라우저 테스트 `run-tests.cjs full` | 111개 통과, `technology.browser.cjs` 1개 실패 |
| 위에서 실패한 테스트를 고친 뒤 네 묶음(조작, 대량, 테마, 해상도) 다시 실행 | 통과 |

전체 실행에서 실패한 까닭은 시험이 게임마다 다른 씨앗으로 시작했기 때문입니다. 60개월 안에 기록할 일이 없는 씨앗이 있었습니다. 씨앗을 정해 두고 조건은 그대로 두었습니다. 테마 묶음은 그림판이 그려지기를 기다리도록 고쳤습니다. 전체 실행 뒤에 바뀐 게임 코드는 F-1의 값을 읽는 `technology.jsx`뿐이며, 그 뒤에는 기술 테스트와 단위 테스트만 다시 실행했습니다.

F-1 브랜치와 임시로 합친 사본에서 기술, 지리, 출시 점검 테스트가 모두 통과했고, 실제 공간 엔진에 적은 도시화와 기반시설이 지역별 보급에 들어오는 것을 확인했습니다. 그 사본은 올리지 않았습니다.

**실행하지 않은 검사**: Windows에서 묶은 Electron 앱, 실제 Steam과 Microsoft Store의 DLC 소유 확인.

### 장기 진행

사람의 개입 없이 미래에 이를 때까지의 해입니다. 대체역사를 켠 나라 하나이며 씨앗 11과 12입니다.

| 시작 | 기술 수 | 미래까지 |
|---|---|---|
| 중세 | 31 → 206–207 | 493년, 500년 |
| 근세 | 56 → 201–202 | 271년, 265년 |
| 근대 | 96 → 203–207 | 141년, 139년 |
| 현대 | 164 → 197–200 | 30년, 28년 |

고대는 씨앗 5에서 404년이었습니다. 여러 번의 진행에서 디젤펑크와 사이버펑크가 함께 자리 잡았습니다. 생산의 누적 이득은 모든 진행에서 0.3을 넘지 않아 경제가 폭주하지 않았습니다.

### 성능

같은 컴퓨터에서 `main`(기술 82개)과 견준 한 달 계산 시간입니다.

| 나라 수 | main | 이 브랜치 (215개) | 상태 크기 |
|---|---|---|---|
| 1 | 1.0ms | 0.8ms | 7KB → 11KB |
| 10 | 3.4ms | 5.4ms | 40KB → 76KB |
| 60 | 15.5ms | 25.9ms | 222KB → 398KB |
| 200 | 49.8ms | 90.7ms | 737KB → 1.3MB |

자리 계산 2ms, 경로 찾기 1ms, 24단계 예정일 4ms입니다. 기술 695개에서 그래프는 화면에 보이는 것만(약 20–30개) 그리고, 고르기 22ms, 끌기 한 장면 15ms, 한 달 진행 8ms였습니다. 화면을 30번 오가도 그림판은 하나만 남습니다.

## 남은 제한

- 지도 엔진(프로젝트 F)과는 규격과 계산까지만 이었습니다. 지도에서의 이동과 물류는 F가 이 값을 읽어야 바뀝니다.
- 지역별 보급은 전국 보급률을 지역 조건으로 나눈 값입니다. 지역마다 따로 쌓이는 역사는 없습니다.
- 지역 도시화와 기반시설은 F-1(PR #29)이 들어와야 읽습니다. 그 전에는 지역 차이가 소득과 산업 비중에서만 나옵니다.
- 수명과 고령 인구는 기술 체계 안의 값입니다. 다른 화면의 인구 수는 바꾸지 않고, 고령화 비용만 예산에 더합니다.
- 기술의 실제 역사 연대는 재현하지 않습니다.
- 공식 대체역사 콘텐츠는 DLC 목록에 등록되기 전까지 게임에 나오지 않습니다.

## 업데이트 로그 초안

### 한국어

- **테크트리**: 기술이 82개에서 215개로 늘고 16개 분야로 나뉩니다. 확대하고 끌어 보며, 찾고 거르고, 고른 기술까지의 길과 완료 예정일을 볼 수 있습니다.
- **연구 대기열**: 먼저 할 연구를 정하면 모자란 선행 기술까지 함께 들어갑니다. 대학, 국가 연구소, 기업 지원과 기초 연구의 비중을 정할 수 있습니다.
- **보급**: 연구가 끝나도 바로 쓰이지 않습니다. 비용, 인력, 기반 시설, 제도에 따라 지역마다 다르게 퍼집니다.
- **표준과 교류**: 철도 궤간이나 통신 방식 같은 표준이 경쟁합니다. 조약과 신뢰는 기술 교류를 넓히고 제재는 막습니다.
- **사회 변화**: 자동화, 인쇄술, 인터넷, 의료가 일자리와 참여, 수명을 바꾸고 다툼을 낳습니다.
- 국가 › 시대와 체제를 켠 세이브에서 움직입니다. 켜지 않은 세이브는 그대로입니다.

### English

- **Technology tree**: 215 technologies instead of 82, in 16 fields. Zoom, drag, search and filter it, and see the way to any technology and when to expect it.
- **Research queue**: choose what comes first, and missing prerequisites are added for you. Fund universities, state institutes and companies, and set the share of basic research.
- **Adoption**: finished research is not in use at once. Cost, skills, infrastructure and rules decide how it spreads, region by region.
- **Standards and exchange**: railway gauges, phone systems and other standards compete. Treaties and trust widen the exchange of technology, and sanctions close it.
- **Social change**: automation, printing, the internet and medicine change jobs, participation and lifespans, and cause disputes.
- Works in saves with Nation › Eras and orders switched on. Other saves are unchanged.
