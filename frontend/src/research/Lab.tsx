import { EconomicCheck } from './EconomicCheck'
import { useState } from 'react'
import { estimate, parse, type Method } from './estimate'
import us from './us.csv?raw'
import gb from './gb.csv?raw'
import './lab.css'

const methods = {
  cutoff: '경계 전후 비교 · 국소 선형 회귀',
  trial: '층화 무작위 실험 · 층별 평균 차이',
  survey: '관찰 자료 · 두 집단 비율 차이',
}
const studies = [
  {
    title: '한국 · 2020년 선거권 확대',
    method: 'cutoff',
    paper: 'Jung (2026)',
    url: 'https://doi.org/10.1177/14789299251393102',
    note: '생년월일에 따른 투표 자격이 2022년 대선 또는 2024년 총선 참여를 높였다는 명확한 증거는 없었다. 두 선거는 따로 분석한다. 논문 원자료 미포함.',
    outcome: '후속 선거 투표율',
    csv: '',
  },
  {
    title: '한국 · 2002년 대선',
    method: 'survey',
    paper: 'Lee & Glasure (2012)',
    url: 'https://doi.org/10.1017/S1468109912000138',
    note: '전국 경제에 대한 평가가 투표 선택과 관련됐다. 개인의 재정 상황은 설명력이 작았다. 논문 원자료 미포함.',
    outcome: '후보 선택 비율',
    csv: '',
  },
  {
    title: '한국 · 2007년 대선',
    method: 'survey',
    paper: 'Kang (2016)',
    url: 'https://doi.org/10.1017/jea.2016.19',
    note: '거주 지역의 단기 경제 변화와 투표 선택의 연관성을 다층 모형으로 연구했다. 아래 단순 집단 비교는 원 논문의 모형을 재현하지 않는다.',
    outcome: '후보 선택 비율',
    csv: '',
  },
  {
    title: '미국 · 2004년 대선',
    method: 'trial',
    paper: 'Green & Vavreck (2008)',
    url: 'https://doi.org/10.1093/pan/mpm025',
    note: '18~19세 등록 유권자의 투표 독려 광고 실험. 85개 케이블망을 40개 층으로 묶어 각 층의 처리군과 대조군 차이를 동일 가중 평균했다.',
    outcome: '청년 투표율',
    csv: us,
  },
  {
    title: '영국 · 1997–2001년 선거 패널',
    method: 'survey',
    paper: 'BEPS 자료 설명',
    url: 'https://vincentarelbundock.github.io/Rdatasets/doc/carData/BEPS.html',
    note: '전국 경제 평가 4~5점과 1~2점 응답자의 노동당 선택 비율을 비교한다. 중간 응답은 제외했다. 집단 구성과 역인과가 섞일 수 있다.',
    outcome: '노동당 선택 비율',
    csv: gb,
  },
  {
    title: '다른 국가 · 직접 입력',
    method: 'trial',
    paper: '',
    url: '',
    note: '동일한 국가·기간·대상·결과 변수로 두 자료를 구성한다.',
    outcome: '결과 비율',
    csv: '',
  },
] as const
const fmt = (v: number) => v.toFixed(2) + '%p'
function calculate(csv: string, m: Method, w: number) {
  if (!csv.trim()) return {}
  try {
    return { result: estimate(parse(csv), m, w) }
  } catch (e) {
    return { error: (e as Error).message }
  }
}
function Workspace({ study: s }: { study: (typeof studies)[number] }) {
  const [method, setMethod] = useState<Method>(s.method)
  const [width, setWidth] = useState(60)
  const [real, setReal] = useState<string>(s.csv)
  const [game, setGame] = useState('')
  const [context, setContext] = useState('')
  const a = calculate(real, method, width),
    b = calculate(game, method, width)
  const gap = a.result && b.result ? b.result.effect - a.result.effect : null
  const sensitivity =
    method === 'cutoff' && a.result
      ? [0.5, 1, 1.5].map((k) => {
          const w = Math.round(width * k)
          return {
            days: w,
            observed: calculate(real, method, w),
            simulation: calculate(game, method, w),
          }
        })
      : []
  const report = {
    study: s.title,
    reference: s.url,
    context,
    method,
    source: real === s.csv && real ? 'included' : 'custom',
    width: method === 'cutoff' ? width : null,
    observed: a.result,
    simulation: b.result,
    gap,
    sensitivity,
  }
  return (
    <>
      <h3>{s.outcome}</h3>
      <p>
        {s.note}{' '}
        {s.url && (
          <a href={s.url} target="_blank" rel="noreferrer">
            {s.paper} ↗
          </a>
        )}
      </p>
      {!s.url ? (
        <label>
          연구 설계
          <select
            value={method}
            onChange={(e) => {
              setMethod(e.target.value as Method)
              setGame('')
              setReal('')
            }}
          >
            {Object.entries(methods).map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <strong>{methods[method]}</strong>
      )}
      <p>
        {method === 'cutoff'
          ? 'block은 자격 기준일과의 거리(일). 자격이 있는 쪽은 0 이상, group은 1이다. 반대쪽은 음수와 0으로 입력한다. 같은 거리는 한 행으로 합산한다.'
          : method === 'trial'
            ? '한 행은 무작위 배정 단위 하나다. block은 층 번호, group은 실험군 1 또는 대조군 0이다. 모든 층에 두 집단이 필요하다.'
            : 'block은 행 번호, group은 비교 집단 1 또는 기준 집단 0이다. 가중치 없이 인원수로 합산한다.'}{' '}
        events는 해당 인원, total은 전체 인원이다.
      </p>
      {method === 'cutoff' && (
        <label>
          대역폭(일) · 절댓값이 이보다 작은 관측치만 포함
          <input
            type="number"
            min="11"
            max="3650"
            value={width || ''}
            onChange={(e) => setWidth(Number(e.target.value))}
          />
        </label>
      )}
      <label>
        국가·선거·대상·자료 출처·게임 버전
        <input
          value={context}
          onChange={(e) => setContext(e.target.value)}
          placeholder="분석 조건을 기록하세요"
        />
      </label>
      {(
        [
          ['관측 자료', real, setReal, a],
          ['게임 실행 결과', game, setGame, b],
        ] as const
      ).map(([label, value, set, r]) => (
        <div className="sample" key={label}>
          <label>
            {label} · CSV 붙여넣기
            <textarea
              spellCheck={false}
              value={value}
              placeholder="block,group,events,total"
              onChange={(e) => set(e.target.value)}
            />
          </label>
          {label === '관측 자료' && s.csv && (
            <button onClick={() => setReal(s.csv)}>공개 자료 복원</button>
          )}
          {r.error ? (
            <p role="alert">{r.error}</p>
          ) : r.result ? (
            <output>
              {method === 'survey' ? '관측 차이' : '추정 차이'}{' '}
              <b>{fmt(r.result.effect)}</b> ·{' '}
              {r.result.sample.toLocaleString('ko-KR')}명
              {r.result.se !== null && (
                <>
                  {' '}
                  · 표준오차 {fmt(r.result.se)} · 근사 95% 구간 [
                  {fmt(r.result.effect - 1.96 * r.result.se)},{' '}
                  {fmt(r.result.effect + 1.96 * r.result.se)}]
                </>
              )}
            </output>
          ) : (
            <p>자료 대기 중</p>
          )}
        </div>
      ))}
      {sensitivity.length > 0 && (
        <table>
          <thead>
            <tr>
              <th>대역폭</th>
              <th>관측</th>
              <th>게임</th>
            </tr>
          </thead>
          <tbody>
            {sensitivity.map((r) => (
              <tr key={r.days}>
                <td>{r.days}일</td>
                <td>
                  {r.observed.result
                    ? fmt(r.observed.result.effect)
                    : '산출 불가'}
                </td>
                <td>
                  {r.simulation.result ? fmt(r.simulation.result.effect) : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {gap !== null && (
        <output>
          게임 − 관측 <b>{fmt(gap)}</b>
        </output>
      )}
      <p>
        {method === 'survey'
          ? '관찰 자료만으로 인과관계를 판정할 수 없다.'
          : method === 'cutoff'
            ? '자격 경계의 국소 차이다. 다른 제도의 동시 변화, 표본 선택, 경계 조작, 대역폭 민감도를 별도로 점검해야 한다.'
            : '실제 무작위 배정, 층 간 독립성, 집단 간 간섭이 없는 조건에서만 배정 효과로 해석한다.'}{' '}
        게임과 수치가 가까워도 인과성이 입증되지는 않는다.
      </p>
      {a.result && !b.error && (
        <a
          download="hemicycle-evidence.json"
          href={
            'data:application/json;charset=utf-8,' +
            encodeURIComponent(JSON.stringify(report, null, 2))
          }
        >
          분석 요약 저장 ↓
        </a>
      )}
    </>
  )
}
export function Lab() {
  const [index, setIndex] = useState(0)
  return (
    <section className="lab">
      <h2>1.8 · 국가별 정치 효과 검증</h2>
      <p>
        자료는 이 화면에서만 계산하며 세이브와 게임 가중치는 바꾸지 않습니다.
        사례를 바꾸면 입력이 초기화됩니다.
      </p>
      <label>
        연구 사례
        <select
          value={index}
          onChange={(e) => setIndex(Number(e.target.value))}
        >
          {studies.map((s, i) => (
            <option key={s.title} value={i}>
              {s.title}
            </option>
          ))}
        </select>
      </label>
      <Workspace key={index} study={studies[index]} />
      <EconomicCheck key={'econ' + index} />
    </section>
  )
}
