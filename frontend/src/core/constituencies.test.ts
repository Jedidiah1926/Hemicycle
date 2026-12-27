import {expect,test} from 'vitest'
import {fillVacancies,shares,splitSeats} from './constituencies'
import {emptyRoster} from './roster'
import {combine,nominate,nomineeSupport,splitAssign,transfer} from './unions'

const members=[{id:0},{id:'b'}]
const union={method:'primary',transfer:70,mix:50}
const support=()=>10

test('district quotas use relative strength, with equal fallback',()=>{
  const keys=['N','S','E']
  expect(splitAssign(members,keys,[1,2],(k,id)=>k==='E'&&id===0?10:1))
    .toEqual({N:'b',S:'b',E:0})
  expect(splitAssign(members,keys,[0,0],()=>0)).toEqual({N:0,S:0,E:'b'})
})
test('only district races redistribute non-transferred votes',()=>{
  const group={union,members,method:{kind:'top' as const},assignment:()=>({})}
  const scores={0:50,b:20,c:30}
  const d=combine(scores,'district',{chamber:'house'},[group],support)
  expect(d.scores).toEqual({0:64,b:0,c:36})
  expect([...d.withdrawn]).toEqual(['b'])
  expect(combine(scores,'pres',{chamber:'house'},[group],support).scores.c).toBe(30)
  expect(nomineeSupport(0,{0:{prob:50},b:{prob:20}},members,0.7)).toBe(64)
})
test('primary bonus caps at full transfer and tied primary preserves order',()=>{
  const method={kind:'primary' as const}
  expect(transfer({...union,transfer:99},method)).toBe(1)
  const result=nominate(union,members,'house',method,support,'today',()=>0.5)
  expect(result?.nominee).toBe(0)
  expect(result?.primaryResult.scores).toEqual({0:50,b:50})
})
test('registered selectors and explicit nominees override the leader',()=>{
  const group={union:{...union,nominee:'b'},members,method:{kind:'pick' as const,pick:()=>members[1]},assignment:()=>({})}
  for(const scope of ['pres','district'] as const)
    expect(combine({0:90,b:10},scope,{chamber:'third'},[group],support).withdrawn.has('0')).toBe(true)
})
test('overlapping home districts normalize and preserve the party seat budget',()=>{
  const fs=members.map(m=>({...m,homeDistricts:['A']}))
  const parts=shares(fs,{A:80,B:20},20,[5,5])
  expect(splitSeats(fs,9,parts)).toEqual({0:5,b:4})
})
test('missing local support falls back to prior faction and core seats',()=>{
  const parts=shares(members,{},10,[2,3])
  expect(splitSeats(members,20,parts)).toEqual({0:4,b:6})
  expect(splitSeats(members,5,shares(members,{},0,[]))).toEqual({0:0,b:0})
})
test('multi-seat by-election fills only current vacancies once, preserving incumbents',()=>{
  const party={id:0,name:'A',seatsHouse:2}
  const s:Parameters<typeof fillVacancies>[0]={...emptyRoster(),parties:[party]}
  const incumbent={partyId:0,name:'Lee'}
  s.districtMembers.house={A:incumbent,'A#2':{partyId:null,vacant:true},B:{partyId:null,vacant:true}}
  const requests=['A','A#2','A#2','B'].map(key=>({key,base:key[0]}))
  const results=[{key:'A',partyId:0},{key:'A',partyId:0}]
  expect(fillVacancies(s,'house',requests,results)).toHaveLength(1)
  expect(fillVacancies(s,'house',requests,results)).toHaveLength(0)
  expect(s.districtMembers.house.A).toBe(incumbent)
  expect(s.districtMembers.house.B.vacant).toBe(true)
  expect(party.seatsHouse).toBe(3)
})
