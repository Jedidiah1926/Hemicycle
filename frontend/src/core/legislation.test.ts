import { test, expect } from 'vitest'
import { chambers, blocked, resolve, chamberCount, requiredSeats, status, council, committee, propose, reviewBlock, type Bill } from './legislation'

test('vacancies and bans excluded, uncast eligible seats remain in denominator', () => {
  const seats = [{partyName:'Vacant'}, {partyStatus:'banned'}, {}, {}, {}]
  const votes = ['yea','yea','abs','nay','yea']
  expect(chamberCount(seats,votes,new Set([2,3]))).toEqual({total:3,yea:0,nay:1,abs:1})
  expect(chamberCount(seats,votes)).toEqual({total:3,yea:1,nay:1,abs:1})
  expect(requiredSeats(3,1)).toBe(3)
  expect(requiredSeats(0,0.5)).toBe(1)
})

test('strict chamber ratio, frozen history, skipped chambers and duplicate prevention', () => {
  const b: Bill = {houseStatus:'pending',chamberThresholds:{house:{numer:2,denom:3}}}
  expect(blocked(b,'senate',chambers)).toBe('waiting')
  const r = resolve(b,'house',chambers,{total:6,yea:4,nay:2,abs:0},'now')
  expect(r.history.map(x=>x.result)).toEqual(['fail','skip','skip'])
  expect(r.history[0]).toMatchObject({required:5,numer:2,denom:3,at:'now'})
  expect(b.houseStatus).toBe('pending')
  expect(blocked(r.patch,'house',chambers)).toBe('recorded')
  expect(status(r.patch,chambers,'none')).toBe('failed')
})

test('committee, cabinet and veto gates', () => {
  const b: Bill = {houseStatus:'pass',senateStatus:'pass'}
  expect(status(b,chambers,'none')).toBe('pending')
  expect(status({...b,committeeStatus:'fail'},['house'],'none')).toBe('failed')
  expect(status(b,['house'],'pm')).toBe('awaiting_veto')
  expect(status({...b,isNoConfidence:true},['house'],'pm')).toBe('passed')
  expect(status({...b,vetoStatus:'vetoed'},['house','senate'],'president')).toBe('vetoed')
  expect(council([{vacant:true,voteKey:'a'},{vacant:false,voteKey:'b'}],{a:'nay',b:'yea'},1))
    .toMatchObject({total:1,required:1,result:'pass'})
})

test('committee ties preserve the legacy stance order', () => {
  expect(committee([{pid:'1',v:'yea'},{pid:1,v:'nay'}],[{id:1,n:2}]))
    .toMatchObject({result:'fail',required:2,stances:{1:'yea'}})
})

test('amendments start with fresh votes and only parliamentary bills enter committee', () => {
  const draft = {id:'b2',title:'A',kind:'law' as const,content:'',articles:[],tags:['budget'],
    threshold:0.5,numer:null,denom:null,chamberThresholds:null}
  const groups = [{id:'finance',tags:['budget']}]
  const amendment = propose(draft,{id:'b1',version:2},false,groups)
  expect(amendment).toMatchObject({version:3,parentBillId:'b1',committeeId:'finance',voteHistory:[]})
  expect(reviewBlock({committeeStatus:'pending'},true)).toBe('waiting')
  expect(reviewBlock({committeeStatus:'fail'},false)).toBeNull()
  expect(propose(draft,null,true,groups).committeeId).toBeNull()
})
