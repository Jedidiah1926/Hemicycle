import {it,expect} from 'vitest'
import {power} from './opinion'
import {resistance} from './mandate'
import {risk} from './unrest'

it('respects exposure and neutral defaults',()=>{
  const outlet={trust:50,influence:50,reach:30}
  expect(power(outlet)).toBeCloseTo(1)
  expect(power({...outlet,reach:0})).toBe(0)
  expect(power({...outlet,influence:0})).toBe(0)
  expect(power({...outlet,reach:60})).toBeGreaterThan(1)
})
it('distinguishes doubts from confirmed electoral incidents',()=>{
  const score=(trust:number,points:number,incident=false)=>
    resistance({trust,independence:90},points,incident,10)
  expect(score(30,30)-score(30,0)).toBeGreaterThan(score(90,30)-score(90,0))
  expect(score(90,0,true)-score(90,0)).toBe(20)
})
it('handles unknown population and diminishing mobilization effects',()=>{
  expect(Number.isFinite(risk(0,0,50,30,false))).toBe(true)
  const measure=(n:number)=>risk(n,100000,50,30,false)
  expect(measure(200)-measure(100)).toBeLessThan(measure(100)-measure(0))
  expect(measure(100)).toBeGreaterThan(measure(0))
})
