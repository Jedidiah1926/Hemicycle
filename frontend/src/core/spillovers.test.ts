import { expect, it } from 'vitest'
import { revolutionTarget } from './fiscal'
import {
  economicVote,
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
  expect(-economicVote(0, 4, 6)).toBeGreaterThan(economicVote(4, 4, 6))
  expect(economicVote(0, 8, 10)).toBeLessThan(economicVote(0, 4, 6))
  expect(monthly('purse', -1000, 1)).toBe(-0.45)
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
