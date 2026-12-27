import {expect,test} from 'vitest'
import {createGame} from './game'
import {lift,release,suspended} from './emergency'
import * as court from './judiciary'
import * as opinion from './opinion'
import {expire,moveSupport} from './party-actions'

function setup() {
  const g=createGame(),s=g.simState
  s.parties.push({id:1,name:'A',inHouse:true,seatsHouse:2,seatsSenate:1,factions:[{id:'f',name:'F',seatsHouse:1}]})
  s.listMembers.house[1]=[{id:'m',name:'Kim',personId:'person',factionId:'f'}]
  s.districtMembers.house.X={partyId:1,name:'Lee'}
  s.districtMembers.senate.Y={partyId:1}
  s.pm={partyId:1,linkedSeat:{type:'list',memberId:'m',partyId:1,chamber:'house'}}
  s.partyPolitics={parties:{1:{leader:{terms:{}},floor:{terms:{}},members:100,dues:20,payRate:40,
    org:50,funds:50,cohesion:60,posts:[],tension:{},shares:{m:{},d:{}},
    dissents:[{id:'d',ch:'house',status:'pending',fid:'f',name:'Kim'}]}}}
  return g
}
test('discipline is replayable, expires on deadline and rejects duplicate sanctions',()=>{
  const a=setup(),b=setup()
  const discipline={type:'politics.change',party:1,action:{kind:'discipline',id:'d',what:'suspend',until:20270701}} as const
  b.commands.replay(a.send(discipline))
  expect(()=>a.send(discipline)).toThrow('invalid-sanction')
  expect(a.simState).toEqual(b.simState)
  const x=a.simState.partyPolitics!.parties[1]
  expect(x.cohesion).toBe(60.5)
  expect(x.tension['|f']).toBe(18)
  expire(x.dissents,20270701)
  expect(x.dissents[0].status).toBe('ended')
})
test('readmission restores a specific list member even with two identical names',()=>{
  const g=setup(),s=g.simState
  s.parties.push({id:'ind',name:'Independent',ideologyId:9999,seatsHouse:1})
  s.independents.push({id:'other',chamber:'house',name:'Kim',seatIndex:1,districtKey:null,ideologyId:null})
  g.send({type:'member.transfer',ref:{type:'list',chamber:'house',partyId:1,memberId:'m'},to:'ind'})
  g.send({type:'politics.change',party:1,action:{kind:'discipline',id:'d',what:'expel',memberId:'m'}})
  g.send({type:'politics.change',party:1,action:{kind:'discipline',id:'d',what:'back'}})
  expect(s.independents.map(m=>m.id)).toEqual(['other'])
  expect(s.listMembers.house[1][0]).toMatchObject({id:'m',personId:'person'})
  expect(s.pm?.linkedSeat).toMatchObject({type:'list',memberId:'m'})
})
test('new party receives members, funds, representative and cabinet affiliation on replay',()=>{
  const a=setup(),b=setup(),s=a.simState
  const destination=structuredClone(s.partyPolitics!.parties[1])
  b.commands.replay(a.send({type:'politics.change',party:1,action:{kind:'split',to:'B',found:{id:'B',name:'B'},
    mshare:40,fshare:20,destination,keep:true,factionIds:{},joinCoalition:false,
    picks:[{ch:'house',kind:'list',id:'m',eff:'f'}]}}))
  expect(b.simState).toEqual(s)
  expect(s.partyPolitics!.parties.B).toMatchObject({members:40,funds:10})
  expect(s.partyPolitics!.parties[1]).toMatchObject({members:60,funds:40})
  expect(s.pm?.linkedSeat).toMatchObject({memberId:'m',partyId:'B'})
  expect(s.parties.map(p=>p.seatsHouse)).toEqual([1,1])
  expect(s.listMembers.house.B[0].factionId).toBe('f')
})
test('support moves in both opinion formats',()=>{
  const polls={a:{prob:40,err:3}},raw={a:20,b:10}
  moveSupport({prob:{house:polls,senate:raw}},'a','b',.25)
  expect(polls).toEqual({a:{prob:30,err:3},b:{prob:10,err:3}})
  expect(raw).toEqual({a:15,b:15})
})
test('one chamber dissolves and only a matching election releases it',()=>{
  const g=setup(),s=g.simState,active=['house','senate'] as const
  g.send({type:'emergency.change',action:{kind:'split',enabled:true}})
  g.send({type:'emergency.change',action:{kind:'activate',key:'dissolutionHouse',active:true,chambers:[...active]}})
  expect(s.parties[0]).toMatchObject({seatsHouse:0,seatsSenate:1})
  expect(s.listMembers.house).toEqual({})
  expect(s.districtMembers.house.X.vacant).toBe(true)
  expect(s.districtMembers.senate.Y.vacant).toBeUndefined()
  expect(()=>g.send({type:'emergency.change',action:{kind:'split',enabled:false}})).toThrow()
  expect(release(s.emergencyPowers,[...active],['senate']).releasedHouse).toBe(false)
  expect(release(s.emergencyPowers,[...active],['house']).releasedHouse).toBe(true)
})
test('martial law requires authority and lift resolutions apply once',()=>{
  const g=setup(),p=g.simState.emergencyPowers
  const activate=()=>g.send({type:'emergency.change',action:{kind:'activate',key:'martialLaw',active:true,chambers:['house']}})
  expect(activate).toThrow()
  g.send({type:'emergency.change',action:{kind:'holder',key:'martialLaw',holder:'pm'}})
  g.send({type:'emergency.change',action:{kind:'suspend',enabled:true}})
  activate()
  expect(suspended(p)).toBe(true)
  const bill={isMartialLawLift:true}
  expect(lift(p,bill)).toBe(true)
  expect(lift(p,bill)).toBe(false)
  expect(suspended(p)).toBe(false)
})

function bench() {
  return {indep:80,need:67,judges:[1,2,3].map(id=>({id,name:'J'+id,status:'on',lean:50,chief:id===1,end:id*100}))}
}
test('strict majority, two thirds and empty panel',()=>{
  expect(court.required(100,51)).toBe(51)
  expect(court.required(9,67)).toBe(6)
  expect(court.passes({all:0,y:0,n:0},67)).toBe(false)
  expect(court.passes(court.count([{n:2,v:'yes'},{n:2,v:'abs'}]),51)).toBe(false)
})
test('judicial review keeps locked votes and records the deciding bench',()=>{
  const d=bench()
  const votes=court.ballots(d,100,true,{1:{v:'no',set:true}},false,()=>0)
  const c={kind:'law',ref:'r',status:'open',votes},struck={}
  expect(court.review(d,c,struck,12).pass).toBe(true)
  expect(c).toMatchObject({result:'struck',y:2,n:1})
  expect(struck).toEqual({r:12})
  court.retire(d,100)
  expect(d.judges[0].chief).toBe(true)
})
test('judge suspended during trial cannot vote and is restored on dismissal',()=>{
  const d=bench(),c={kind:'judge',ref:'1',status:'motion'}
  expect(court.motion(c,{y:2,n:1,all:3},{quorum:67,suspend:true},d,1)).toBe(true)
  expect(court.tally(d,{1:{v:'yes'}})).toMatchObject({all:2,y:0})
  court.verdict(c,false,2,d,{president:{},pm:{},cabinetMembers:[]})
  expect(court.bench(d)).toHaveLength(3)
})
test('referendum has a strict majority and inclusive turnout threshold',()=>{
  const r={turnout:50,quorum:50,quorumOn:true,stances:{a:'yes' as const}}
  const area={key:null,name:'N',electorate:100}
  const split=opinion.referendumArea(r,area,{},()=>.5)
  expect(opinion.referendumResult(r,[split])).toMatchObject({quorumFail:false,passed:false,yes:25})
  const support=opinion.referendumArea(r,area,{a:1},()=>.5)
  expect(opinion.referendumResult(r,[support]).passed).toBe(true)
  expect(opinion.referendumResult({...r,quorum:51},[support]).passed).toBe(false)
})
test('poll normalizes biased samples and calculates the margin of error',()=>{
  const rows=[{key:'yes',value:50},{key:'no',value:50}]
  opinion.sample({rows,method:'phone',n:10000,kind:'approval'},{gov:10},()=>1)
  expect(rows.map(r=>r.value)).toEqual([60,40])
  expect(opinion.margin(1000)).toBe(3.1)
})
test('news reverses only the applied portion of capped changes',()=>{
  const store={house:{a:{prob:99,err:2}}}
  const [entry]=opinion.partyEffect(store,{},'a',5,['house'],'house')
  expect(entry.d).toBe(1)
  opinion.revert(store,{},entry)
  expect(store.house.a.prob).toBe(99)
  expect(opinion.shift({approval:{pm:99},approvalMig:{pm:30}},'pm',5,5,true)).toEqual({d:1,m:5})
})
test('parliamentary contingent election may choose a runner-up only without electoral majority',()=>{
  const g=setup()
  const result={mode:'electoral' as const,chamber:'house' as const,title:'Test',year:2026,gameDate:'',
    round1:[{partyId:1,pct:50,electors:5},{partyId:2,pct:50,electors:5}],round2:null,winnerPartyId:2,
    contingent:{how:'parliament' as const,top3:[{partyId:1,seats:10},{partyId:2,seats:20}]}}
  const finish=()=>g.send({type:'election.finish',office:'pm',result})
  finish()
  expect(g.simState.pmElectionLastResult?.winnerPartyId).toBe(2)
  result.round1[0].electors=6
  expect(finish).toThrow('invalid-contingent')
})
test('coalition settlement and partner departure keep cabinet positions replayable',()=>{
  const a=setup(),b=setup()
  for(const g of [a,b]) g.simState.parties.push({id:'b',name:'B'})
  b.commands.replay(a.send({type:'coalition.change',action:{kind:'settle',id:'c',ids:['1','b'],
    name:'Agreement',label:'S',rule:true,lead:1,confidence:false,
    posts:[{pid:'b',id:'m',title:'Finance',name:'Lee'}]}}))
  expect(a.simState.cabinetMembers?.[0]).toMatchObject({partyId:'b',name:'Lee'})
  b.commands.replay(a.send({type:'coalition.change',action:{kind:'vacateMinisters',party:'b'}}))
  expect(a.simState).toEqual(b.simState)
  expect(a.simState.cabinetMembers?.[0]).toMatchObject({position:'Finance',name:'',partyId:null})
})
