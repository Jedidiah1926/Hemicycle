import { readFileSync, readdirSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { expect, test } from 'vitest'
import { readParliament } from './parliament'

const data = { parties:[{id:1}], bills:[{id:1,title:'Budget'}], listMembers:{house:{1:[{id:1}]}} }
test('legacy references and entity namespaces',()=>{
  const s = readParliament({data,worldMap:{countries:[{id:1}]}})
  expect(s.members[0].party).toBe('party:1')
  expect(s.bills[0].id).toBe('bill:1')
  expect(s.countries[0].id).toBe('country:1')
})
test('invalid references and values are rejected',()=>{
  expect(()=>readParliament({data:{...data,parties:[]}})).toThrow(/정당/)
  expect(()=>readParliament({data:{parties:[{id:1},{id:'1'}]}})).toThrow(/중복/)
  expect(()=>readParliament({data:{parties:[{id:1,seatsHouse:-1}]}})).toThrow(/의석/)
})
for (const file of readdirSync('../presets').filter(f=>f.endsWith('.js') && !f.startsWith('maps'))) {
  test(file,()=>{
    const window = {HEMI_PRESET_DATA:{} as Record<string,unknown>}
    runInNewContext(readFileSync('../presets/'+file,'utf8'),{window})
    const save = Object.values(window.HEMI_PRESET_DATA)[0]
    const before = JSON.stringify(save)
    const result = readParliament(save)
    expect(result.parties.length).toBeGreaterThan(0)
    expect(JSON.stringify(save)).toBe(before)
    expect(JSON.stringify(result.snapshot())).toBe(before)
  })
}

test('district links merge independents, retain unknown affiliations and omit vacant rows',()=>{
  const p = readParliament({
    parliament:{parties:[{id:1},{id:2,ideologyId:9999}],
      independents:[{id:'x',chamber:'house',districtKey:'A'}]},
    election:{district:{members:{house:{
      A:{partyId:'2',name:'Kim'},B:{partyId:1},C:{vacant:true},D:{partyId:99}
    }}}}
  })
  expect(p.members).toHaveLength(3)
  expect(p.members[0]).toMatchObject({id:'member:x',name:'Kim',party:null})
  expect(p.members[1].party).toBe('party:1')
  expect(p.issues).toHaveLength(1)
})

test('amendment, historical threshold, active ballots and lossless source isolation',()=>{
  const input = {data, future:{extension:true},legislation:{activeBillId:'2',voteState:{house:{0:'abs'}},
    bills:[{id:1,houseStatus:'pass',houseVote:{yea:4,required:4},
      voteHistory:[{chamber:'house',result:'pass',total:5,required:4,threshold:0.6}]},
      {id:2,parentBillId:'1',version:2}]},config:{systemType:'unicameral',houseTotal:300}}
  const p = readParliament(input)
  expect(p.bills[0].history[0].required).toBe(4)
  expect(p.bills[0].houseVote?.total).toBeUndefined()
  expect(p.bills[0].outcome).toBe('passed')
  expect(p.bills[1].parent).toBe('bill:1')
  expect(p.activeBill).toBe('bill:2')
  expect(p.votes.house[0]).toBe('abs')
  p.snapshot().future = null
  input.future.extension = false
  expect(p.snapshot().future).toEqual({extension:true})
  input.legislation.activeBillId='1'
  expect(readParliament(input).votes.house).toEqual({})
})
