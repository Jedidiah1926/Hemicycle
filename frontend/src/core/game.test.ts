import { expect, test, vi } from 'vitest'
import { createGame } from './game'

const proposal = { type:'bill.add', bill:{ id:'a',title:'Budget' } } as const
const counts = {yea:3,nay:1,abs:1,total:5}

test('sessions isolate simulation, presentation and device state', () => {
  const a=createGame(), b=createGame()
  a.localState.cache = 42
  a.viewState.tab = 'law'
  a.send(proposal)
  expect(b.simState.bills).toHaveLength(0)
  expect(b.localState.cache).toBeUndefined()
  expect(b.viewState.tab).toBeUndefined()
})

test('reject duplicate, stale, malformed and reentrant commands before undo capture', () => {
  const capture=vi.fn()
  const game=createGame(capture)
  const {commands}=game
  const msg={id:'client.1',expectedRevision:0,command:proposal}
  const nested=vi.fn(()=>game.send(proposal))
  const off=commands.subscribe(()=>{try { nested() } catch { /* checked below */ }})
  commands.dispatch(msg)
  expect(nested.mock.results[0].value.message).toBe('reentrant')
  off()
  expect(()=>commands.dispatch(msg)).toThrow('duplicate')
  expect(()=>commands.dispatch({...msg,id:'client.2'})).toThrow('stale')
  expect(()=>game.send({type:'vote.finish',id:'a',chamber:'house',active:['house'],
    counts:{...counts,total:1},date:'',at:'t'})).toThrow('invalid-count')
  expect(commands.revision).toBe(1)
  expect(capture).toHaveBeenCalledTimes(1)
  commands.reset()
  expect(()=>commands.dispatch({...msg,expectedRevision:1})).toThrow('stale')
})

test('trusted events reproduce a vote once and isolate event subscribers', () => {
  const a=createGame(), b=createGame()
  a.commands.subscribe(e=>{ if(e.event.type==='bill.added') e.event.bill.title='changed' })
  const events=[
    a.send(proposal),
    a.send({type:'vote.finish',id:'a',chamber:'house',active:['house','senate'],
      counts,date:'1983',at:'time'}),
    a.send({type:'vote.finish',id:'a',chamber:'senate',active:['house','senate'],
      counts,date:'1984',at:'later'}),
    a.send({type:'bill.decide',id:'a',decision:'signed'})
  ]
  expect(()=>b.commands.replay(events[1])).toThrow('stale')
  events.forEach(e=>b.commands.replay(e))
  expect(()=>b.commands.replay(events[0])).toThrow('duplicate')
  expect(b.simState).toEqual(a.simState)
  expect(b.simState.bills[0]).toMatchObject({title:'Budget',voteDate:'1984',vetoStatus:'signed'})
})

test('routing, committee review, council resolution and removal', () => {
  const {send,simState:s}=createGame()
  send(proposal)
  s.activeBillId='a'
  send({type:'committee.finish',id:'a',committeeId:1,committeeName:'Finance',date:'1',at:'t',
    composition:[{id:2,n:1}],seats:[{pid:2,v:'yea'}]})
  expect(s.bills[0].committeeStatus).toBe('pass')
  send({type:'bill.route',id:'a',destination:'council'})
  expect(s.activeBillId).toBeNull()
  s.activeCouncilBillId='a'
  send({type:'council.finish',id:'a',active:['house','senate'],threshold:0.5,counts,date:'2',at:'u'})
  expect(s.bills[0].senateStatus).toBe('pass')
  expect(s.bills[0].voteHistory).toHaveLength(2)
  send({type:'bill.remove',id:'a'})
  expect(s.activeCouncilBillId).toBeNull()
  expect(s.bills).toHaveLength(0)
})

test('party creation, conflicting keys, reorder and replay', () => {
  const a=createGame(), b=createGame()
  a.commands.subscribe(e=>b.commands.replay(e))
  a.send({type:'party.add',party:{id:1,name:'One'}})
  expect(()=>a.send({type:'party.add',party:{id:'1',name:'Duplicate'}})).toThrow('duplicate-entity')
  a.send({type:'party.add',party:{id:2,name:'Two'}})
  a.send({type:'party.move',index:0,delta:1})
  expect(b.simState.parties[0].id).toBe(2)
  a.send({type:'party.change',id:2,field:'seatsHouse',value:40})
  expect(b.simState.parties[0].seatsHouse).toBe(40)
  expect(()=>a.send({type:'party.change',id:2,field:'seatsHouse',value:-1})).toThrow('invalid-seats')
  expect(b.simState).toEqual(a.simState)
})
