import {test,expect} from 'vitest'
import {createGame} from './game'
import {settlementTarget,type CoalitionCommand} from './coalitions'
import {distribute,negotiate,promise,monthlyTrust} from './negotiations'
import {shares,contest,decideMotion,dissentChance,splitPlan} from './party-politics'

function setup() {
  const g=createGame()
  const s=g.simState
  s.parties=[{id:0,name:'A',isRuling:true},{id:'b',name:'B'}]
  s.coalitions=[{id:5,members:[0,'0__f','ind__1'],leadPartyId:0,isRuling:true},
    {id:'new',members:[]}]
  const send=(action:CoalitionCommand['action'])=>g.send({type:'coalition.change',action})
  return {s,send,commands:g.commands}
}
test('moving a governing party clears leadership and preserves faction and independent roles',()=>{
  const {s,send}=setup()
  send({kind:'assign',id:'new',member:'0',role:'external'})
  expect(s.coalitions[0]).toMatchObject({members:['0__f','ind__1'],leadPartyId:null})
  expect(s.parties[0].isRuling).toBe(false)
  expect(s.coalitions[1].externalSupporters).toEqual([0])
  send({kind:'assign',id:'5',member:'0',role:'member'})
  send({kind:'lead',id:'5',party:'0'})
  expect(s.coalitions[0].leadPartyId).toBe(0)
  expect(s.coalitions[1].externalSupporters).toEqual([])
})
test('unknown coalition and invalid lead are rejected before mutation',()=>{
  const {s,send,commands}=setup(),before=structuredClone(s)
  expect(()=>send({kind:'lead',id:5,party:'b'})).toThrow()
  expect(()=>send({kind:'assign',id:'absent',member:0,role:'external'})).toThrow()
  expect(commands.revision).toBe(0)
  expect(s).toEqual(before)
})
test('single-party government removes prior memberships and can be cleared',()=>{
  const {s,send}=setup()
  send({kind:'rule',target:'party',id:'0'})
  expect(s.coalitions[0].members).not.toContain(0)
  expect(s.coalitions[0].isRuling).toBe(false)
  send({kind:'clear'})
  expect(s.parties.some(p=>p.isRuling)).toBe(false)
})
test('confidence agreement replays and changes a former member to external support',()=>{
  const a=setup(),b=setup()
  const pact={kind:'settle',id:'fresh',name:'Test',label:'Support',confidence:true,rule:true,
    ids:['0','b'],lead:'b'} as const
  const action={...pact,id:settlementTarget(a.s,{...pact,ids:[...pact.ids]}),ids:[...pact.ids]}
  b.commands.replay(a.send(action))
  expect(a.s).toEqual(b.s)
  expect(a.s.coalitions.at(-1)).toMatchObject({members:['b'],externalSupporters:[0],leadPartyId:'b',isRuling:true})
})
test('negotiation awards PM to lead and apportions other posts',()=>{
  const t={lead:'a',round:0,posts:['pm','f','g','h'].map(id=>({id,pid:''})),
    members:['a','b'].map(pid=>({pid,sat:50,ask:50})),items:[{by:'a',status:'open',text:'X',pos:{}}]}
  const seats=(id:string)=>id==='a'?2:1
  distribute(t,seats)
  expect(t.posts.map(p=>p.pid)).toEqual(['a','a','b','a'])
  expect(negotiate(t,seats,()=>0)).toEqual([{kind:'hAgree',text:'X'}])
  expect(t.round).toBe(1)
})
test('broken promises hurt sponsors more and trust stays bounded',()=>{
  const trust={a:50,b:50}
  promise(trust,'a','broken')
  expect(trust).toEqual({a:27.5,b:38})
  expect(monthlyTrust(1,20,4,()=>0)).toBe(0)
})
test('party shares normalize over-allocation and keep the non-faction remainder',()=>{
  const bs=[{id:'a',seats:1},{id:'b',seats:1},{id:'',seats:2}]
  expect(shares(bs,{a:80,b:80})).toEqual({a:50,b:50,'':0})
  expect(shares(bs)).toEqual({a:25,b:25,'':50})
})
test('exactly half triggers a leadership runoff and eliminated supporters can change the winner',()=>{
  const cands=[40,35,25].map((v,i)=>({id:String(i),fid:String(i),m:v,d:v,c:v}))
  const run=()=>contest({cands,noise:false,runoff:true},{m:50,d:30,c:20},70,(_,b)=>b==='1'?0:100,()=>.5)
  expect(run()?.winner).toBe('1')
  Object.assign(cands[0],{m:60,d:60,c:60})
  expect(run()?.rounds.length).toBe(2)
})
test('binding votes reduce dissent and split overrides include explicit zero',()=>{
  expect(dissentChance(30,80,true)).toBeLessThan(dissentChance(30,80,false))
  expect(decideMotion(true,0)).toEqual({yes:100,passed:true,cohesion:-2})
  expect(splitPlan([1],{fids:['f'],follow:50,share:0},{f:60},5)).toMatchObject({share:0,mshare:30})
})
