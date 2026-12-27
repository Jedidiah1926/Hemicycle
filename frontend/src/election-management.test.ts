import {test,expect} from 'vitest'
import {allocateLists,applyChamberSeats,districtWinners,electionRounds,excludedParties,
  finalizeSeats,listWeights} from './election'
import {createGame} from './core/game'

const weights=[{id:0,w:97},{id:1,w:3}]
const districts=[{key:'A',partyId:1},{key:'B',partyId:1}]
const ballot=[40,35,25].map((w,id)=>({id,w,err:0}))

test('national cutoff includes exact equality and district exemptions',()=>{
  expect([...excludedParties({threshold:3},weights,[])]).toEqual([])
  expect([...excludedParties({threshold:4,thresholdSeats:2},weights,districts)]).toEqual([])
  expect([...excludedParties({threshold:4,thresholdSeats:3},weights,districts)]).toEqual([1])
})
test('national cutoff applies to regional string IDs and unassigned districts',()=>{
  const local=[{id:'0',w:1},{id:'1',w:80}]
  const regions=[{id:'a',keys:['A'],weights:local},{id:'__unassigned__',keys:['B'],weights:local}]
  expect(allocateLists({threshold:4},weights,districts,5,7,regions)).toEqual({0:5,1:0})
})
test('noise cannot elect excluded or unsupported candidates',()=>{
  expect(districtWinners([],1,()=>0)).toEqual([])
  expect(districtWinners([{id:1,w:2},{id:2,w:0}],2,()=>-5,()=>0.9)).toEqual([1,1])
  expect(districtWinners(weights,100,()=>0).filter(x=>x===1)).toHaveLength(3)
})
test('swing excludes inactive parties and independents by default',()=>{
  const polls={0:{prob:20},1:{prob:0},2:{prob:60},__swing__:{prob:20}}
  const parties=[0,1,2].map(id=>({id,runs:id!==2,independent:id===1}))
  const out=listWeights(parties,polls,polls,{0:30},()=>0.5)
  expect(out.map(p=>p.w)).toEqual([50,0,0])
})
test('seat cap drops list seats before invalidating district wins',()=>{
  const input=weights.map(p=>({...p,origProb:p.w}))
  const result=finalizeSeats(input,districts,{1:3},1,()=>0)
  expect(result.districtResults).toHaveLength(1)
  expect(result.droppedDistrictKeys).toEqual(['B'])
  expect(result.listSeatMap[1]).toBe(0)
  expect(districts).toHaveLength(2)
})
test('reserved seats count before faction splits',()=>{
  const p={id:1,name:'p',seatsHouse:4,factionElection:'split',factions:[{id:1,name:'f',seatsHouse:2}]}
  applyChamberSeats([p],'house',[{id:1,n:6}],{1:2},(_,ch,n,prev,f)=>{
    expect([ch,n,prev,f]).toEqual(['house',8,4,[2]])
    return {1:4}
  })
  expect(p.factions[0].seatsHouse).toBe(4)
})
test('runoff uses two finalists only and stops at exactly half',()=>{
  const draws=[0,0,0,0,0.99]
  const r=electionRounds('runoff',ballot,[],()=>draws.shift()!)
  expect(r.round2?.map(p=>p.partyId)).toEqual([1,0])
  expect(r.winnerPartyId).toBe(1)
  expect(electionRounds('runoff',ballot.map(p=>({...p,w:p.id?25:50})),[]).round2).toBeNull()
})
test('electors ignore noncandidates and preserve ballot order for ties',()=>{
  const r=electionRounds('electoral',ballot,[1,0,99])
  expect(r.winnerPartyId).toBe(0)
  expect(r.round1.map(v=>v.pct)).toEqual([50,50,0])
})
test('replay uses recorded winner without another random draw and rejects missing parties',()=>{
  const a=createGame(),b=createGame()
  const result={...electionRounds('plurality',ballot,[]),mode:'plurality',title:'Vote',chamber:'house',year:2026,gameDate:''} as const
  b.commands.replay(a.send({type:'election.finish',office:'pm',result}))
  const apply={type:'election.apply',office:'pm',id:'1',date:'now',name:'Lee',photo:''} as const
  expect(()=>a.send(apply)).toThrow('unknown-winner')
  for(const game of [a,b]) game.simState.parties.push({id:0,name:'A'})
  b.commands.replay(a.send(apply))
  expect(b.simState).toEqual(a.simState)
  expect(b.simState.pm?.partyId).toBe(0)
  expect(()=>a.send(apply)).toThrow('duplicate-record')
})
