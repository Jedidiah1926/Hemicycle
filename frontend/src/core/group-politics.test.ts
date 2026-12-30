import { expect, test } from 'vitest'
import {
  advanceGroup,
  delegatedGroup,
  negotiate,
  politicalEffects,
  readPolitics,
} from './group-politics'

const actor = {
  id: 'labor',
  active: true,
  satisfaction: 0,
  loyalty: 30,
  organization: 70,
  autonomy: 60,
}
const demand = advanceGroup(actor, undefined, 90)

test('time skips allow a response, one counter and no duplicate settlement', () => {
  expect(demand.waiting).toBe(14)
  const counter = negotiate(actor, demand, 'offer')!
  expect(counter.waiting).toBe(7)
  expect(negotiate(actor, counter, 'offer')).toBeUndefined()
  const deal = negotiate(actor, counter, 'accept')!
  expect(deal.remaining).toBe(90)
  expect(politicalEffects(deal).relief).toBe(30)
  expect(deal.hard).toBeLessThan(counter.hard)
  expect(negotiate(actor, deal, 'reject')).toBeUndefined()
  expect(advanceGroup(actor, deal, 90).result).toBeUndefined()
})
test('moderates can settle, and improved conditions withdraw pending demands', () => {
  const partial = negotiate(actor, { ...demand, hard: 46 }, 'offer')!
  expect(partial.result).toBe('partial')
  expect(politicalEffects(partial).relief).toBe(15)
  expect(advanceGroup({ ...actor, satisfaction: 80 }, demand, 2).waiting).toBe(
    0,
  )
  expect(advanceGroup({ ...actor, active: false }, demand, 30)).toEqual(demand)
})
test.each([
  ['labor', 'strike'],
  ['army', 'revolt'],
  ['ruling', 'purge'],
  ['court', 'walkout'],
])('%s triggers %s once after the deadline', (id, result) => {
  const a = { ...actor, id }
  const s = advanceGroup(a, demand, 14)
  expect(s.result).toBe(result)
  expect(politicalEffects(s).control).toBeLessThan(0)
  expect(advanceGroup(a, s, 1).remaining).toBe(s.remaining - 1)
  if (id === 'ruling') expect(politicalEffects(s).organization).toBe(-35)
})
test('legacy state starts with a moderate majority and no pending events', () => {
  expect(readPolitics()).toMatchObject({ hard: 40, waiting: 0, remaining: 0 })
})

test('delegation settles counters before expiry and leaves inactive groups alone', () => {
  const counter = negotiate(actor, demand, 'offer')!
  expect(delegatedGroup(actor, counter, 30).result).toBe('deal')
  expect(delegatedGroup({ ...actor, active: false }, counter, 30)).toEqual(readPolitics(counter))
  expect(delegatedGroup(actor, { ...demand, hard: 75 }, 1).result).toBe('deal')
})
