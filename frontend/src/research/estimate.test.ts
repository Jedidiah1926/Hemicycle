import { it, expect } from 'vitest'
import { estimate, parse } from './estimate'
import us from './us.csv?raw'
import gb from './gb.csv?raw'
it('미국 85개 케이블망을 40개 층으로 분석한다', () => {
  const rows = parse(us)
  expect(rows.length).toBe(85)
  const r = estimate(rows, 'trial')
  expect(r.units).toBe(40)
  expect(r.effect).toBeCloseTo(3.171495, 5)
  expect(r.se).toBeCloseTo(1.419938, 5)
})
it('영국 응답자 비율 차이는 인과 추정치와 구분한다', () => {
  const r = estimate(parse(gb), 'survey')
  expect(r.sample).toBe(918)
  expect(r.se).toBeNull()
  expect(r.effect).toBeCloseTo(100 * (397 / 624 - 63 / 294))
})
it('경계 양쪽 기울기와 집단 크기가 달라도 점프를 복원한다', () => {
  const rows = Array.from({ length: 100 }, (_, i) => {
    const block = i - 50,
      group = Number(block >= 0)
    return {
      block,
      group,
      events: (50 + group * 4 + block * (group ? -0.5 : 0.5)) * 2 * (i + 1),
      total: 200 * (i + 1),
    }
  })
  for (const w of [15, 30, 45])
    expect(estimate(rows, 'cutoff', w).effect).toBeCloseTo(4, 8)
  expect(() => estimate(rows.concat(rows), 'cutoff')).toThrow()
  expect(() => estimate(rows.slice(45), 'cutoff')).toThrow()
})
it('빈 값, 잘못된 분모, 불완전한 층을 거부한다', () => {
  const h = 'block,group,events,total\n'
  for (const line of ['1,0,,7', '2,1,7,6', '1,2,1,1', '3,1,0,0'])
    expect(() => parse(h + line)).toThrow()
  expect(() => estimate(parse(h + '1,1,1,2\n2,0,1,2'), 'trial')).toThrow()
})
