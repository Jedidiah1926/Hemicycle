import { describe, expect, it } from 'vitest'
import { actionIds, obstacle, perform, relation, response, status, target } from './diplomacy'
import { advance, setManual } from './world'
import { all, five, none, state } from './fixtures'
import { createWorld } from './world'

const strip = (text: string) => text.replaceAll(/zeta|yota|xeno|wash|vela/g, (id) => ({ zeta: 'a', yota: 'b', xeno: 'c', wash: 'd', vela: 'e' })[id]!)
describe('diplomatic relations', () => {
  it('gives the same history when only the names change', () => {
    const x = five(), y = five(['zeta', 'yota', 'xeno', 'wash', 'vela'])
    for (let i = 0; i < 24; i++) { advance(x, all); advance(y, all) }
    expect(JSON.parse(strip(JSON.stringify(y)))).toEqual(JSON.parse(JSON.stringify(x)))
  })
  it('gives states with the same vector the same reaction', () => {
    const w = createWorld({ seed: 1, home: 'h', countries: [state('h'), state('p', { gdp: 22, democracy: 35 }), state('q', { gdp: 22, democracy: 35 })] })
    for (const id of actionIds) expect(response(w, id, 'h', 'p').p).toBeCloseTo(response(w, id, 'h', 'q').p, 10)
    expect(target(w, 'h', 'p')).toEqual(target(w, 'h', 'q'))
  })
  it('changes behavior when institutions change', () => {
    const w = five(), before = target(w, 'a', 'b'), p = response(w, 'summit', 'a', 'b').p
    w.countries.b.profile.democracy = 5
    w.countries.b.profile.ideology = 90
    expect(target(w, 'a', 'b').trust).toBeLessThan(before.trust)
    expect(target(w, 'a', 'b').tension).toBeGreaterThan(before.tension)
    expect(response(w, 'summit', 'a', 'b').p).toBeLessThan(p)
  })
  it('keeps directed values and the consequences of actions', () => {
    const w = five()
    expect(perform(w, 'sever', 'a', 'c').accepted).toBe(true)
    expect(relation(w, 'c', 'a').affinity).toBeLessThan(relation(w, 'a', 'c').affinity)
    expect(obstacle(w, 'summit', 'a', 'c')).toBe('closed')
    expect(obstacle(w, 'embassy', 'a', 'c')).toBe('closed')
    expect(perform(w, 'summit', 'a', 'a').ok).toBe(false)
    expect(relation(w, 'a', 'c').events[0].kind).toBe('sever')
  })
  it('cannot force consent', () => {
    const w = five()
    setManual(w, 'a', 'c', 'hostile')
    const p = response(w, 'arms', 'a', 'c').p
    expect(p).toBeGreaterThan(0)
    expect(p).toBeLessThan(0.3)
    expect(status(w, 'a', 'c')).toBe('hostile')
  })
  it('moves back toward structural levels after a shock', () => {
    const w = five()
    perform(w, 'protest', 'a', 'b')
    const low = relation(w, 'b', 'a').affinity
    for (let i = 0; i < 40; i++) advance(w, { ...none, trade: false })
    expect(relation(w, 'b', 'a').affinity).toBeGreaterThan(low)
  })
})
