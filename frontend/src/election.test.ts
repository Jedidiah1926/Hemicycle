import { expect, test } from 'vitest'
import { computeListSeats, largestRemainderAlloc } from './election'

const parties = (a: number, b: number) => [{ id: 'a', w: a }, { id: 'b', w: b }]
test.each([20, 50])('limits overhang when A wins 70 districts with %i%%', a => {
  expect(computeListSeats(parties(a, 100-a), {a:70}, 30, 100, 100)).toEqual({a:0,b:30})
})
test('no eligible votes leave the pool vacant', () => {
  expect(computeListSeats(parties(0,0), {}, 30, 100)).toEqual({a:0,b:0})
  expect(computeListSeats([], {}, 30, 100)).toEqual({})
})
test('ties preserve regional input order', () => {
  expect(largestRemainderAlloc(parties(1,1), 3)).toEqual({a:2,b:1})
})
test.each([[0,15],[50,10],[100,5]])('compensation %i%%', (rate, seats) => {
  expect(computeListSeats(parties(50,50), {a:45,b:25}, 30, 100, rate)).toEqual({a:seats,b:30-seats})
})
test('nonnegative integer allocations exhaust the pool and exclude zero weights', () => {
  for (let a=0; a<=100; a+=5) for (let wins=0; wins<=70; wins+=5) {
    for (const rate of [0,25,50,75,100]) {
      const result = computeListSeats([...parties(a,100-a),{id:3,w:0}], {a:wins,b:70-wins},30,100,rate)
      expect(result[3]).toBe(0)
      expect(result.a + result.b).toBe(30)
      expect(Object.values(result).every(n => Number.isInteger(n) && n>=0)).toBe(true)
    }
  }
})

import { recountMandates } from './election'

test('recount restores original votes, reapplies thresholds, and ignores legacy winner flags', () => {
  const record = {
    parties: [{id:'a',seats:3},{id:'b',seats:0}],
    districtResults: [{partyId:'a',originalWinner:'a'}],
    review: {lists:{a:2,b:0},returns:{
      sys:{threshold:5,compensationPct:0}, budget:null, pool:2,total:3,groups:[],
      weights:parties(4,96),
      districts:[{key:'one',votes:parties(49,51),declared:['a']}]
    }}
  }
  const result=recountMandates(record)
  expect(result.changes.map(x=>x.seats)).toEqual([0,3])
  expect(result.altered).toBe(1)
  expect(result.listChanges).toBe(4)
  expect(recountMandates(JSON.parse(JSON.stringify(record)))).toEqual(result)
  expect(recountMandates({...record,review:{lists:record.review.lists}}).mismatch).toBe(false)
})

test('retains regional allocation, multi-seat ties and the statutory cap',()=>{
  const result=recountMandates({
    parties:[{id:'a',seats:1},{id:'b',seats:1}],
    districtResults:[],
    review:{lists:{a:0,b:0},returns:{
      districts:[{key:'k',votes:parties(10,10),declared:['b','a']}],
      sys:{compensationPct:0}, weights:parties(90,10), pool:1,total:3,budget:2,
      groups:[{id:'r',keys:['k'],weights:parties(10,90)}]
    }}
  })
  expect(result.mismatch).toBe(false)
})
