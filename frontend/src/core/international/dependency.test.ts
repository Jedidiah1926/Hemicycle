import { describe, expect, it } from 'vitest'
import { advanceDependencies, answer, kindIds, link, linkOf, lordOf, pressure, right, setRight, sever } from './dependency'
import { obstacle } from './diplomacy'
import { propose } from './treaties'
import { warView } from './war'
import { five } from './fixtures'

const tie = (w: ReturnType<typeof five>, lord: string, subject: string, kind = 'vassal', input = {}) => {
  const r = link(w, lord, subject, kind, input)
  if (!r.ok) throw new Error(r.reason)
  return r.link
}
describe('dependencies', () => {
  it('rejects loops, self links and a second overlord', () => {
    const w = five()
    tie(w, 'a', 'b'); tie(w, 'b', 'c')
    expect(link(w, 'c', 'a', 'colony')).toEqual({ ok: false, reason: 'cycle' })
    expect(link(w, 'a', 'a', 'colony')).toEqual({ ok: false, reason: 'self' })
    expect(link(w, 'd', 'c', 'colony')).toEqual({ ok: false, reason: 'taken' })
    expect(w.dependencies).toHaveLength(2)
  })
  it('combines separate rights for every status', () => {
    expect(kindIds).toHaveLength(11)
    const w = five(), d = tie(w, 'a', 'b', 'protectorate')
    expect(right(w, 'b', 'internal')).toBeGreaterThan(right(w, 'b', 'military'))
    expect(right(w, 'a', 'military')).toBe(100)
    setRight(d, 'military', 80)
    expect(warView(w).militaryAutonomy('b')).toBe(80)
  })
  it('limits foreign policy and restores it with independence', () => {
    const w = five(), d = tie(w, 'c', 'b', 'colony')
    expect(obstacle(w, 'summit', 'b', 'a')).toBe('rights')
    expect(propose(w, 'b', ['b', 'a'], 'trade')).toEqual({ ok: false, reason: 'rights' })
    d.demand = 'independence'
    answer(w, d, 'grant')
    expect(lordOf(w, 'b')).toBe('')
    expect(right(w, 'b', 'treaty')).toBe(100)
    expect(obstacle(w, 'summit', 'b', 'a')).toBe('')
    expect(propose(w, 'b', ['b', 'a'], 'trade').ok).toBe(true)
  })
  it('responds to autonomy and to refusals', () => {
    const w = five(), d = tie(w, 'a', 'c', 'colony')
    const strict = pressure(w, d).reduce((n, p) => n + p.value, 0)
    d.rights = { ...d.rights, internal: 90, diplomacy: 70, economy: 90, election: 90, government: 90, head: 90 }
    expect(pressure(w, d).reduce((n, p) => n + p.value, 0)).toBeLessThan(strict)
    const before = d.independence
    d.demand = 'autonomy'
    answer(w, d, 'refuse')
    expect(d.independence).toBeGreaterThan(before)
  })
  it('lets a strong movement declare independence without the overlord', () => {
    const w = five(), d = tie(w, 'a', 'c', 'colony', { tribute: 8, independence: 100 })
    for (let i = 0; i < 200 && linkOf(w, 'c'); i++) { d.independence = 100; advanceDependencies(w) }
    expect(lordOf(w, 'c')).toBe('')
    expect(w.relations['a>c'].recognized).toBe(false)
  })
  it('separates a peaceful end from a declared one', () => {
    const w = five()
    sever(w, tie(w, 'a', 'b'), 'peaceful'); sever(w, tie(w, 'a', 'c'), 'declared')
    expect(w.relations['a>b'].recognized).toBe(true)
    expect(w.relations['a>c'].tension).toBeGreaterThan(w.relations['a>b'].tension)
  })
})
