import {expect,test} from 'vitest'
import {createGame} from './game'
import {confirmNominee,dismissCabinet,leadingParty,selection,type GovernmentCommand} from './government'

function setup() {
  const game=createGame()
  const state=game.simState
  state.pm={}
  state.districtMembers.house.A={partyId:1,name:'Lee'}
  const change=(action:GovernmentCommand['action'])=>game.send({type:'government.change',action})
  return {state,change,commands:game.commands}
}
const link={type:'district',chamber:'house',key:'A'} as const

test('appointment and linked edit replay from the same baseline',()=>{
  const {state,change}=setup(),other=setup()
  other.commands.replay(change({kind:'add',group:'cm',id:'a',link}))
  other.commands.replay(change({kind:'edit',post:'cm:a',field:'name',value:'Kim',sync:true}))
  expect(state.districtMembers.house.A.name).toBe('Kim')
  expect(other.state).toEqual(state)
})
test('detached edits preserve the remaining identity and leave the member alone',()=>{
  const {state,change}=setup()
  change({kind:'link',post:'pm',link})
  change({kind:'edit',post:'pm',field:'name',value:'Kim',detach:{name:'Lee',photo:'p',partyId:1}})
  expect(state.pm).toEqual({name:'Kim',photo:'p',partyId:1,linkedSeat:null})
  expect(state.districtMembers.house.A.name).toBe('Lee')
})
test('reject duplicate posts, invalid order and vacant appointments before commit',()=>{
  const {state,commands,change}=setup()
  change({kind:'add',group:'dpm',id:'a'})
  state.districtMembers.house.A.vacant=true
  expect(()=>change({kind:'add',group:'dpm',id:'a'})).toThrow()
  expect(()=>change({kind:'order',group:'dpm',ids:['b']})).toThrow()
  expect(()=>change({kind:'add',group:'cm',id:'b',link})).toThrow()
  expect(commands.revision).toBe(1)
})
test('votes follow office IDs through reorder and are cleared on removal',()=>{
  const {state,change}=setup()
  for(const id of ['a','b']) change({kind:'add',group:'cm',id})
  change({kind:'vote',keys:['cm_a','cm_b'],vote:'yea',toggle:false})
  change({kind:'vote',keys:['cm_b'],vote:'yea',toggle:true})
  change({kind:'order',group:'cm',ids:['b','a']})
  expect(state.cabinetMembers?.[0].id).toBe('b')
  expect(state.cabinetCouncilVote).toEqual({cm_a:'yea'})
  change({kind:'remove',group:'cm',id:'a'})
  expect(state.cabinetCouncilVote).toEqual({})
})
test('selection mode and eligible plurality by chamber',()=>{
  const {state,change}=setup()
  change({kind:'system',value:'presidential'})
  expect(selection(state)).toBe('appoint')
  change({kind:'system',value:'semi'})
  expect(selection(state)).toBe('majority')
  change({kind:'direct',value:true})
  expect(selection(state)).toBe('direct')
  state.parties=[{id:1,name:'A',inSenate:true,status:'banned',seatsSenate:20},
    {id:'b',name:'B',inSenate:true,seatsSenate:2},{id:3,name:'C',inSenate:true,ideologyId:9999,seatsSenate:10}]
  expect(leadingParty(state,'senate',9999)?.id).toBe('b')
})
test('confirmation applies only once',()=>{
  const {state}=setup()
  const bill={id:1,isPmConfirmation:true,pmNomineeSnapshot:{name:'Lee'}}
  confirmNominee(state,bill)
  expect(state.pm?.name).toBe('Lee')
  state.pm={name:'Kim'}
  confirmNominee(state,bill)
  expect(state.pm.name).toBe('Kim')
})
test('constructive dismissal preserves positions and locks the successor',()=>{
  const {state,change}=setup()
  change({kind:'add',group:'cm',id:'a',link})
  change({kind:'edit',post:'cm:a',field:'position',value:'Finance'})
  dismissCabinet(state,{isNoConfidence:true,constructiveSuccessor:{name:'Lee',partyId:'b'}})
  expect(state.pmMajorityLocked).toBe(true)
  expect(state.pm?.name).toBe('Lee')
  expect(state.cabinetMembers?.[0]).toMatchObject({position:'Finance',linkedSeat:null,name:''})
})
