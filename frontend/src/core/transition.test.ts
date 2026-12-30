import { expect, test } from 'vitest'
import { governance } from './governance'
import {
  advanceTransition,
  contenders,
  maintenance,
  restoreTransition,
  successionRules,
} from './transition'

const base = { regime: 'civil' as const, martial: false, approval: 60 }
const ignore = () => {}
test.each(Object.entries(successionRules))(
  '%s has its own institution and succession base',
  (model, ids) => {
    const g = governance({ ...base, model })
    expect(g.maintenance.anchor).toBe(ids[0])
    expect(
      maintenance(
        g.model,
        g.pillars.map((p) => ({ ...p, backing: 0 })),
      ).deficit,
    ).toBe(50)
    const s = restoreTransition()
    const ranks = contenders(s, g)
    expect(ranks.map((x) => x.id)).toContain(ids[0])
    s.nominee = ranks[1].id
    expect(
      contenders(s, g).find((x) => x.id === s.nominee)!.score,
    ).toBeGreaterThan(ranks[1].score)
  },
)
test('age and tenure replace active leaders without creating external actors', () => {
  const s = restoreTransition(),
    g = governance(base)
  advanceTransition(s, g, 1, ignore)
  expect(s.leaders.enemy).toBeUndefined()
  s.leaders.army.ageDays = 75 * 365 - 1
  s.leaders.labor.term = 12 * 365 - 1
  const events: string[] = []
  advanceTransition(s, g, 1, (kind, id) => events.push(kind + id))
  expect(events).toEqual(['retirearmy', 'retirelabor'])
  expect(s.leaders.army.generation).toBe(2)
  expect(contenders(s, g)).toEqual([])
})
test('a contested transfer escalates and the resumed war ends exactly once', () => {
  const g = governance({ ...base, model: 'party' })
  const s = restoreTransition({ phase: 'contest', days: 1 })
  g.control = 20
  g.costs.succession = 30
  for (const a of g.groups) {
    a.influence = 50
    a.organization = 50
    a.legitimacy = 50
    a.loyalty = 50
  }
  advanceTransition(s, g, 1, ignore)
  expect(s.phase).toBe('plot')
  g.legitimacy = 50
  g.administration = 50
  advanceTransition(s, g, 10, ignore)
  expect(s.phase).toBe('war')
  const saved = restoreTransition(JSON.parse(JSON.stringify(s)))
  g.coercion = 0
  const events: string[] = []
  advanceTransition(saved, g, 100, (k) => events.push(k))
  expect(events.filter((k) => k === 'collapse')).toHaveLength(1)
  expect(saved.phase).toBe('vacant')
  advanceTransition(saved, g, 730, (k) => events.push(k))
  expect(events.filter((k) => k === 'collapse')).toHaveLength(1)
  expect(saved.cooldown).toBeGreaterThan(0)
})
test('stable government defeats a weak plot, or wins a protracted war', () => {
  const g = governance(base)
  g.control = g.legitimacy = g.administration = g.coercion = 95
  const events: string[] = []
  for (const phase of ['plot', 'war'] as const)
    advanceTransition(restoreTransition({ phase, days: 10 }), g, 11, (k) =>
      events.push(k),
    )
  expect(events).toContain('foiled')
  expect(events).toContain('survived')
})

test('a nominee retiring before the handover loses the endorsement', () => {
  const g = governance({ ...base, model: 'personal' })
  const s = restoreTransition({ phase: 'contest', days: 30, nominee: 'insiders' })
  advanceTransition(s, g, 1, ignore)
  s.leaders.insiders.term = 12 * 365 - 1
  advanceTransition(s, g, 1, ignore)
  expect(s.nominee).toBe('')
  expect(s.leaders.insiders.generation).toBe(2)
})

test('low civilian control without armed resistance does not cause war', () => {
  const g = governance({ ...base, approval: 0, military: 90 })
  g.control = 10
  const s = restoreTransition()
  advanceTransition(s, g, 365, ignore)
  expect(s.phase).toBe('stable')
  expect(s.stress).toBe(0)
})
