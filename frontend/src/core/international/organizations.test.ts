import { describe, expect, it } from 'vitest'
import { cast, found, leave, motion, orgKindIds, resolve, tally, voters } from './organizations'
import { five } from './fixtures'

const group = (input = {}) => {
  const w = five(), o = found(w, 'a', 'custom', { invite: ['b', 'c', 'd', 'e'], ...input })!
  return { w, o }
}
const vote = (yes: string[], no: string[] = []) =>
  Object.fromEntries([...yes.map((x) => [x, 'yea'] as const), ...no.map((x) => [x, 'nay'] as const)])
describe('organizations', () => {
  it('has nine starting types', () => expect(orgKindIds).toHaveLength(9))
  it('admits and releases members through votes', () => {
    const { w, o } = group({ invite: ['b', 'c'] })
    const r = motion(w, o, 'd', { kind: 'admit', target: 'd' })!
    for (const id of ['a', 'b']) cast(o, r, id, 'yea')
    expect(cast(o, r, 'd', 'yea')).toBe(false)
    expect(resolve(w, o, r).pass).toBe(true)
    expect(voters(o)).toContain('d')
    leave(w, o, 'a')
    expect(o.members.a).toBeUndefined()
    expect(o.chair).not.toBe('a')
    const s = motion(w, o, 'b', { kind: 'suspend', target: 'd' })!
    cast(o, s, 'c', 'yea')
    resolve(w, o, s)
    expect(voters(o)).not.toContain('d')
  })
  it('applies majorities, special majorities and unanimity', () => {
    const { w, o } = group()
    expect(tally(w, o, vote(['a', 'b'], ['c'])).pass).toBe(false)
    expect(tally(w, o, vote(['a', 'b', 'c'], ['d', 'e'])).pass).toBe(true)
    o.pass = 'super'; o.threshold = 66.7
    expect(tally(w, o, vote(['a', 'b', 'c'], ['d', 'e'])).pass).toBe(false)
    expect(tally(w, o, vote(['a', 'b', 'c', 'd'], ['e'])).pass).toBe(true)
    o.pass = 'unanimous'
    expect(tally(w, o, vote(['a', 'b', 'c', 'd'], ['e'])).pass).toBe(false)
    expect(tally(w, o, vote(['a', 'b', 'c', 'd'])).pass).toBe(true)
  })
  it('stops a motion with one permanent veto', () => {
    const { w, o } = group({ veto: true, permanent: ['a', 'e'] })
    const t = tally(w, o, vote(['a', 'b', 'c', 'd'], ['e']))
    expect(t).toMatchObject({ pass: false, vetoed: ['e'], countYea: 4 })
    expect(tally(w, o, vote(['a', 'c', 'd', 'e'], ['b'])).pass).toBe(true)
  })
  it('weights votes by size, contribution or a custom value', () => {
    const { w, o } = group({ weight: 'economy' })
    expect(tally(w, o, vote(['b', 'e'], ['a', 'c', 'd'])).pass).toBe(true)
    o.weight = 'custom'
    o.members.d.weight = 100
    expect(tally(w, o, vote(['d'], ['a', 'b', 'c', 'e'])).pass).toBe(true)
  })
  it('requires both states and people for a double majority', () => {
    const { w, o } = group({ pass: 'double', threshold: 55, people: 65 })
    w.countries.e.profile.population = 900
    expect(tally(w, o, vote(['a', 'b', 'c', 'd'], ['e'])).pass).toBe(false)
    expect(tally(w, o, vote(['a', 'b', 'e'], ['c', 'd'])).pass).toBe(true)
  })
  it('does not bind opponents of a sanction', () => {
    const { w, o } = group()
    const r = motion(w, o, 'a', { kind: 'sanction', target: 'c', measures: [{ type: 'arms', level: 100 }] })!
    for (const id of ['b', 'e']) cast(o, r, id, 'yea')
    cast(o, r, 'd', 'nay')
    resolve(w, o, r)
    expect(w.sanctions[0].senders.sort()).toEqual(['a', 'b', 'e'])
  })
})
