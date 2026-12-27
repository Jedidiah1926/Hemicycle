import { expect, test } from 'vitest'
import { createGame } from './game'
import { syncLists, syncIndependents, linkIndependents } from './roster'
import { chambers } from './legislation'

const list = { type:'list', chamber:'house', partyId:'1', memberId:'m' } as const
const district = { type:'district', chamber:'house', key:'A' } as const
function setup() {
  const g=createGame()
  const s=g.simState
  s.parties.push({id:1,name:'A',seatsHouse:2},{id:'B',name:'B',seatsHouse:0},
    {id:'ind_auto_1',name:'Independent',ideologyId:9999,seatsHouse:0})
  s.districtMembers.house.A={partyId:1,name:'District',factionId:2}
  s.listMembers.house[1]=[{id:'m',name:'List',photo:'img',personId:'p',factionId:1}]
  s.cabinetMembers=[{linkedSeat:list}]
  return g
}

test('list transfer keeps the person, office, seat count and event replay in sync',()=>{
  const g=setup(), replica=setup()
  const e=g.send({type:'member.transfer',ref:list,to:'B'})
  replica.commands.replay(e)
  const s=g.simState
  expect(replica.simState).toEqual(s)
  expect(s.parties.map(p=>p.seatsHouse)).toEqual([1,1,0])
  expect(s.listMembers.house.B[0]).toMatchObject({id:'m',personId:'p',photo:'img',factionId:null})
  expect(s.cabinetMembers?.[0].linkedSeat).toEqual({...list,partyId:'B'})
  syncLists(s,['house'],10)
  expect(s.listMembers.house.B[0].name).toBe('List')
})

test('independent list seat preserves its identity and can be edited',()=>{
  const {simState:s,send}=setup()
  send({type:'member.transfer',ref:list,to:'ind_auto_1'})
  const ref={type:'independent',memberId:'m'} as const
  send({type:'member.change',ref,field:'status',value:'banned'})
  syncIndependents(s,['house'],11)
  expect(s.independents[0]).toMatchObject({id:'m',status:'banned',personId:'p'})
  expect(s.cabinetMembers?.[0].linkedSeat).toEqual(ref)
})

test('a vacant district costs one seat, not an additional proportional seat',()=>{
  const {simState:s,send}=setup()
  send({type:'member.vacate',ref:district})
  syncLists(s,['house'],12)
  expect(s.parties[0].seatsHouse).toBe(1)
  expect(s.listMembers.house[1].map(m=>m.id)).toEqual(['m'])
  expect(()=>send({type:'member.vacate',ref:district})).toThrow('vacant')
})

test('independent district does not reuse an unrelated independent list seat',()=>{
  const {simState:s,send}=setup()
  send({type:'member.transfer',ref:list,to:'ind_auto_1'})
  send({type:'member.transfer',ref:district,to:'ind_auto_1'})
  linkIndependents(s,['house'],'ind_auto_1',{house:['A'],senate:[],third:[]},11)
  syncIndependents(s,['house'],11)
  expect(s.independents.map(m=>m.name)).toEqual(['List','District'])
  send({type:'member.transfer',ref:district,to:'B'})
  expect(s.independents.map(m=>m.name)).toEqual(['List'])
  expect(s.districtMembers.house.A).toMatchObject({partyId:'B',factionId:null,name:'District'})
})

test('invalid affiliation and member edits leave state and revision unchanged',()=>{
  const {simState:s,commands,send}=setup()
  const before=structuredClone(s)
  expect(()=>send({type:'member.transfer',ref:list,to:'missing'})).toThrow('unknown-party')
  expect(()=>send({type:'member.transfer',ref:district,to:'1'})).toThrow('same-party')
  expect(()=>send({type:'member.change',ref:list,field:'status',value:'active'})).toThrow('invalid-member-field')
  expect(commands.revision).toBe(0)
  expect(s).toEqual(before)
})

test('party removal detaches current offices and all chamber rosters, retaining history',()=>{
  const {simState:s,send}=setup()
  for (const ch of chambers) s.districtMembers[ch].B={partyId:'1'}
  const history={applied:true,seatMap:[{id:1}]}
  const pending={seatMap:[{id:1},{id:3}]}
  Object.assign(s,{elecLastResult:history,elecLastResults:{house:pending}})
  send({type:'party.remove',id:1})
  for (const ch of chambers) expect(s.districtMembers[ch].B).toMatchObject({vacant:true,partyId:null})
  expect(s.listMembers.house[1]).toBeUndefined()
  expect(s.cabinetMembers?.[0].linkedSeat).toBeNull()
  expect(pending.seatMap).toEqual([{id:3}])
  expect(history.seatMap).toEqual([{id:1}])
})

test('dissolution removes coalition seats and reactivation restores the original name',()=>{
  const {send,simState:s}=setup()
  s.coalitions.push({members:[1,'1__f',2],leadPartyId:1,externalSupporters:['1']})
  send({type:'party.status',id:1,status:'dissolved',label:'Closed'})
  expect(s.coalitions[0]).toEqual({members:[2],leadPartyId:null,externalSupporters:[]})
  expect(s.parties[0]).toMatchObject({name:'Closed',seatsHouse:0,isRuling:false})
  send({type:'party.status',id:1,status:'active',label:'Closed'})
  expect(s.parties[0].name).toBe('A')
})
