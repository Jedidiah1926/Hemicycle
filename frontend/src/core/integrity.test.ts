import { expect, test } from 'vitest'
import {
  agencies,
  auditOffice,
  efficiency,
  electionIncident,
  remedyOffice,
  restoreIntegrity,
  reviewIntegrity,
} from './integrity'
import { governance } from './governance'

const open = {
  freedom: 80,
  independence: 70,
  censored: false,
  independent: true,
}
test.each(agencies)(
  '%s loses efficiency and has an independent failure path',
  (id) => {
    const state = restoreIntegrity()
    const a = state[id]
    const before = efficiency(a)
    a.level = 95
    expect(efficiency(a)).toBeLessThan(before)
    const events = reviewIntegrity(state, open, 90)
    expect(events.filter((e) => e.kind === 'opened')).toHaveLength(1)
    expect(events.some((e) => e.kind === 'confirmed')).toBe(false)
    if (id === 'election')
      expect(electionIncident(a, () => 0.5)?.kind).toBe('shortage')
    else
      expect(
        events.filter((e) => e.kind === 'failure').map((e) => e.id),
      ).toEqual([id])
    expect(remedyOffice(state, id)).toBe(true)
    expect(remedyOffice(state, id)).toBe(false)
    expect(a.crisis).toBe(false)
  },
)

test('reporting needs independent access and never proves roll manipulation', () => {
  const s = restoreIntegrity()
  s.election.level = 85
  expect(
    reviewIntegrity(s, { ...open, censored: true }, 1).map((e) => e.kind),
  ).toEqual(['opened'])
  expect(reviewIntegrity(s, open, 0).map((e) => e.kind)).toEqual(['report'])
  expect(reviewIntegrity(s, open, 13).map((e) => e.kind)).toEqual(['breach','investigation'])
})
test('a compromised auditor can be blocked and reviewed again', () => {
  const s = restoreIntegrity()
  s.audit.level = 95
  s.army.level = 80
  reviewIntegrity(s, { ...open, independence: 10 }, 14)
  expect(s.army.finding).toBe('blocked')
  auditOffice(s, 'army')
  reviewIntegrity(s, open, 14)
  expect(s.army.finding).toBe('breach')
})
test('audits correct reports without altering the underlying growth data', () => {
  const s = restoreIntegrity()
  s.statistics.level = 60
  const input = {
    regime: 'civil' as const,
    approval: 40,
    martial: false,
    uncertain: true,
    military: 50,
    growth: -2,
    foodIndex: 120,
    integrity: s,
  }
  const before = governance(input)
  expect(before.reports[3].reported).toBeGreaterThan(120)
  expect(governance({ ...input, uncertain:false }).reports[3].reported).toBe(120)
  expect(before.reports[2].reported).toBeGreaterThan(-2)
  expect(governance({ ...input, uncertain: false }).control).toBe(
    before.control,
  )
  auditOffice(s, 'statistics')
  reviewIntegrity(s, open, 14)
  expect(governance(input).reports[3]).toMatchObject({ verified:true, reported:120, actual:120 })
  expect(governance(input).reports[2].reported).toBe(-2)
  expect(governance(input).reports[1].verified).toBe(false)
})
test('election incidents are separate from suspicion and saved audit findings', () => {
  const s = restoreIntegrity()
  expect(
    electionIncident(s.election, () => {
      throw Error('unexpected draw')
    }),
  ).toBeUndefined()
  s.election.level = 95
  expect(electionIncident(s.election, () => 0.1)?.kind).toBe('roll')
  expect(electionIncident(s.election, () => 0.99)).toBeUndefined()
  s.election.roll = true
  reviewIntegrity(s, open, 7)
  const loaded = restoreIntegrity(JSON.parse(JSON.stringify(s)))
  expect(
    reviewIntegrity(loaded, open, 7).filter((e) => e.kind === 'confirmed'),
  ).toHaveLength(1)
  expect(reviewIntegrity(loaded, open, 1)).toHaveLength(0)
})
test('a single time skip and successive days yield the same institution state', () => {
  const a = restoreIntegrity()
  a.audit.level = 95
  a.police.level = 95
  const b = restoreIntegrity(a)
  reviewIntegrity(a, open, 180)
  for (let i = 0; i < 180; i++) reviewIntegrity(b, open, 1)
  expect(a).toEqual(b)
})

test('legacy saves retain full capacity and resource scarcity lowers efficiency', () => {
  const s = restoreIntegrity()
  const a = s.cabinet
  expect(efficiency(a)).toBe(100)
  a.staff = 50
  expect(efficiency(a)).toBe(80)
  a.budget = 50
  a.expertise = 50
  expect(efficiency(a)).toBe(50)
  expect(restoreIntegrity(s)).toEqual(s)
  s.election.staff = 0
  expect(electionIncident(s.election, () => 0)?.kind).toBe('shortage')
})
test.each([
  [50, 'declined'], [50, 'acquitted'], [75, 'suspension'], [95, 'dismissal'],
] as const)('audit evidence %i leads to %s after remediation and reload', (level, outcome) => {
  const s = restoreIntegrity()
  s.local.level = level
  if(outcome==='declined') s.police.staff=0
  auditOffice(s,'local')
  reviewIntegrity(s,open,14)
  expect(remedyOffice(s,'local')).toBe(true)
  reviewIntegrity(s,open,10)
  const saved = restoreIntegrity(JSON.parse(JSON.stringify(s)))
  const events = reviewIntegrity(saved,open,55).map(e=>e.kind)
  expect(events).toContain(outcome)
  expect(saved.local.cases).toHaveLength(0)
  if(outcome==='dismissal') {
    expect(events).toEqual(['indictment','trial','conviction','dismissal'])
    expect(saved.local.staff).toBe(95)
  }
  if(outcome==='suspension') expect(saved.local.disruption).toBe(14)
})

test('linked offices conceal breaches until a disclosure triggers both audits', () => {
  const s = restoreIntegrity()
  s.cabinet.level = s.treasury.level = 62
  const closed = {...open, censored:true, independence:20}
  const first = reviewIntegrity(s,closed,30)
  expect(first.some(e=>e.kind==='collusion')).toBe(true)
  auditOffice(s,'cabinet')
  reviewIntegrity(s,closed,14)
  expect(s.cabinet.finding).toBe('blocked')
  const restored = restoreIntegrity(s)
  const events = reviewIntegrity(restored,open,48)
  expect(events.filter(e=>e.kind==='whistle')).toHaveLength(2)
  expect(restored.treasury.cases).toHaveLength(1)
  expect(restored.cabinet.cases).toHaveLength(1)
})
