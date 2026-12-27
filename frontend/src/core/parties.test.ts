import { expect, test } from 'vitest'
import { duplicateParty, mergePartiesInto, moveFactionsToParty, type Party } from './parties'
import { emptyRoster } from './roster'

function setup() {
  const a:Party={id:1,name:'A',seatsHouse:1,factions:[{id:'f',name:'First',seatsHouse:1}]}
  const b:Party={id:2,name:'B',seatsHouse:2,factions:[{id:'f',name:'Other'}]}
  const s:Parameters<typeof mergePartiesInto>[0]={
    ...emptyRoster(),parties:[a,b],coalitions:[{members:[1],leadPartyId:1}],
    elecStore:{house:{1:{prob:20},2:{prob:40}},senate:{},third:{}},
    regionVoteStore:{house:{},senate:{},third:{}},districtSvgTendency:{},tendencyData:{},
    presElectionCandidateOverrides:{},candidateUnions:[],
    pm:{linkedSeat:{type:'list',chamber:'house',partyId:'1',memberId:'m'}}
  }
  s.listMembers.house[1]=[{id:'m',name:'Kim',factionId:'f'}]
  return {s,a,b}
}

test('absorption resolves faction collisions consistently and retains the linked office',()=>{
  const {s,a,b}=setup()
  mergePartiesInto(s,b,[a],false,false,100)
  expect(s.parties).toEqual([b])
  expect(b.seatsHouse).toBe(3)
  expect(s.elecStore.house[2].prob).toBe(60)
  expect(s.coalitions[0].leadPartyId).toBe(2)
  expect(s.listMembers.house[2][0].factionId).toBe(b.factions?.[1].id)
  expect(b.factions?.[1].id).not.toBe('f')
  expect(s.pm?.linkedSeat).toMatchObject({partyId:2,memberId:'m'})
})

test('partial move keeps the original party and relinks the transferred office',()=>{
  const {s,a,b}=setup()
  moveFactionsToParty(s,a,a.factions!,b)
  expect(s.parties.map(p=>p.seatsHouse)).toEqual([0,3])
  expect(s.pm?.linkedSeat).toMatchObject({partyId:2,memberId:'m'})
  const clone=duplicateParty(b,3,'copy')
  expect(clone.seatsHouse).toBe(0)
  expect(clone.factions?.[1].id).not.toBe(b.factions?.[1].id)
  expect(b.seatsHouse).toBe(3)
})
