import { useState } from 'react'
import { economicVote, monthly, standingEffect } from '../core/spillovers'

export function EconomicCheck() {
  const [growth, setGrowth] = useState(0)
  const [inflation, setInflation] = useState(5)
  const [unemployment, setUnemployment] = useState(7)
  const [months, setMonths] = useState(3)
  const base = standingEffect(
    0,
    monthly('purse', economicVote(2, 4, 6), 1),
    months,
  )
  const scenario = standingEffect(
    0,
    monthly('purse', economicVote(growth, inflation, unemployment), 1),
    months,
  )
  return (
    <details>
      <summary>게임 경제 연동 모의실험</summary>
      <p>
        기준은 성장률 2%, 물가 상승률 4%, 실업률 6%다. 선거운동 중 보통 강도에서
        경제가 여당 지지율에 미치는 경로만 계산한다.
      </p>
      {(
        [
          ['성장률', growth, setGrowth, -10, 10],
          ['물가 상승률', inflation, setInflation, -3, 20],
          ['실업률', unemployment, setUnemployment, 0, 25],
          ['유지 기간', months, setMonths, 1, 12],
        ] as const
      ).map(([label, value, set, min, max]) => (
        <label key={label}>
          {label} {value}
          {label === '유지 기간' ? '개월' : '%'}
          <input
            type="range"
            min={min}
            max={max}
            step={label === '유지 기간' ? 1 : 0.5}
            value={value}
            onChange={(e) => set(e.target.valueAsNumber)}
          />
        </label>
      ))}
      <output>
        기준 대비 게임 내 여당 지지율 변화 {(scenario - base).toFixed(2)}%p
      </output>
      <p>
        초기 누적 효과와 반올림을 제외한 모형값이다. 실제 경기 지표와 유권자의
        경제 평가는 서로 다른 변수이므로 설문 응답 차이에 직접 맞추지 않는다.
      </p>
    </details>
  )
}
