import { expect, it } from 'vitest'
import { revolutionTarget } from './fiscal'
import { values } from './empirical'
import {
  economicVote, economicState, unemploymentResponse,
  eventWeight,
  hazard,
  monthly,
  standingEffect,
  transfers,
} from './spillovers'

it('혁명 유형별 혼합경제 목표를 구분하고 찬반선거는 제외한다', () => {
  expect(revolutionTarget('communist')).toBe(0.35)
  expect(revolutionTarget('democratic')).toBe(0.65)
  expect(revolutionTarget('yesno')).toBeNull()
})
it('성장 둔화와 고물가·실업의 손실을 반영하고 극단값을 제한한다', () => {
  expect(economicVote(2, 4, 6)).toBe(0)
  // Growth counts the same in both directions; a downturn costs more through the jobs it takes.
  expect(-economicVote(0, 4, 6)).toBeCloseTo(economicVote(4, 4, 6))
  expect(-economicVote(0, 4, 6.5)).toBeGreaterThan(economicVote(4, 4, 5.5))
  expect(economicVote(0, 8, 10)).toBeLessThan(economicVote(0, 4, 6))
  expect(monthly('purse', -1000, 1)).toBe(-values.economicVote.cap)
})
it('두 간접 국정 지지율 경로의 정상 강도 분기 기여를 제한한다', () => {
  const maximum = monthly('heads', 100, 1) + monthly('head', 100, 1)
  expect(standingEffect(0, maximum, 3)).toBeLessThan(1.35)
  expect(standingEffect(0, maximum, 120)).toBeCloseTo(1.8)
})
it('시간을 쪼개도 동일한 조건에서 같은 누적 효과와 발생 확률을 얻는다', () => {
  let effect = 0
  for (let i = 0; i < 90; i++) effect = standingEffect(effect, 0.32, 1 / 30)
  expect(effect).toBeCloseTo(standingEffect(0, 0.32, 3), 10)
  expect(standingEffect(effect, 0, 3)).toBeLessThan(effect)
  expect(Math.pow(1 - hazard(0.2, 1 / 30, 1.7), 90)).toBeCloseTo(
    1 - hazard(0.2, 3, 1.7),
    10,
  )
})
it('설정한 세기를 한 번만 적용하고 반복과 후속 사건은 감쇠한다', () => {
  expect(eventWeight(1.7, 0, 0)).toBe(1.7)
  expect(eventWeight(1, 1, 0)).toBeLessThan(1)
  expect(eventWeight(1, 0, 2)).toBeCloseTo(0.65 ** 2)
})
it('표 이동량의 양쪽 합은 반올림 후에도 일치한다', () => {
  const votes = transfers(
    { a: 0.1, b: -0.04, c: -0.04, d: -0.04 },
    { a: 30, b: 30, c: 20, d: 20 },
  )
  expect(votes.a).toBe(0.1)
  expect(
    Object.values(votes).reduce((v, x) => v + Math.round(x * 100), 0),
  ).toBe(0)
  expect(transfers({ a: 2, b: -2 }, { a: 99.9, b: 0.1 })).toEqual({
    a: 0.04,
    b: -0.04,
  })
  expect(transfers({ a: 0.01 }, { a: 30 })).toEqual({})
})

it('연동 강도 3단계와 월별 15개 경로의 포화, 방향, 중립값을 확인한다', () => {
  const limits = {
    pain: 3,
    jobs: 0.9,
    purse: values.economicVote.cap,
    heads: 0.15,
    coat: 0.4,
    slump: 1.5,
    rift: 1.8,
    org: 0.3,
    charm: 0.18,
    head: 0.3,
    mirror: 1.2,
    judge: 0.6,
    unrest: 1.5,
    camp: 0.1,
    shaky: 0.7,
  }
  for (const [id, limit] of Object.entries(limits))
    for (const k of [0.5, 1, 1.7]) {
      const flow = [-100, -3, -1, 0, 1, 3, 100].map((x) => monthly(id, x, k))
      expect(flow).toEqual([...flow].sort((a, b) => a - b))
      expect(flow[3]).toBe(0)
      expect(flow[0]).toBeCloseTo(-limit * k)
      expect(flow.at(-1)).toBeCloseTo(limit * k)
    }
})
it('지지율이 매우 낮거나 100%에 가까워도 반올림이 이탈·유입 한도를 넘지 않는다', () => {
  expect(transfers({ a: 1, b: -1 }, { a: 99.994, b: 10 })).toEqual({})
  expect(transfers({ a: 1, b: -1 }, { a: 50, b: 0.02 })).toEqual({})
})
it('경기 충격의 방향과 회복을 성장률, 물가, 실업률 조합별로 확인한다', () => {
  for (const g of [-5, 0, 2, 5])
    for (const i of [0, 4, 8, 12])
      for (const u of [3, 6, 10]) {
        const effect = (growth: number, infl: number, jobs: number) =>
          monthly('purse', economicVote(growth, infl, jobs), 1)
        const base = effect(g, i, u)
        expect(effect(g + 1, i, u)).toBeGreaterThan(base)
        expect(effect(g, i + 1, u)).toBeLessThanOrEqual(base)
        expect(effect(g, i, u + 1)).toBeLessThanOrEqual(base)
        expect(
          Math.abs(standingEffect(standingEffect(0, base, 12), 0, 12)),
        ).toBeLessThanOrEqual(0.04 * Math.abs(standingEffect(0, base, 12)))
      }
})

it('blends nearby states continuously and bounds out-of-range observations',()=>{
  expect(economicState({})).toEqual([2,2,6])
  expect(economicState({growth:1,infl:5,unemp:8})).toEqual([1,5,8])
  expect(economicState({growth:1,infl:5,unemp:8,trendGrowth:2})).toEqual([2,5,8])
  // Habituation applies to prices and jobs. Growth has no such reference in the election data.
  expect(economicVote(3,4,6,[3,2,6])).toBe(economicVote(3,4,6,[9,2,6]))
  expect(economicVote(2,4,8,[2,2,8])).toBe(0)
  expect(economicVote(2,4,8,[2,2,6])).toBeLessThan(0)
  expect(economicVote(2,9,6,[2,7,6])).toBe(0)
  const base=unemploymentResponse([2,2,6])
  expect(unemploymentResponse([2.0001,2,6])).toBeCloseTo(base,4)
  expect(unemploymentResponse([1,0,3])).not.toBeCloseTo(base,2)
  expect(unemploymentResponse([2,2,6,30,3,12])).not.toBeCloseTo(unemploymentResponse([2,2,6,8,20,3]),3)
  expect(unemploymentResponse([1,5000,3])).toBeLessThan(0)
  expect(monthly('purse', economicVote(-30, 40, 30), 1)).toBeGreaterThanOrEqual(-values.economicVote.cap)
})
