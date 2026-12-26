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
  })
}
