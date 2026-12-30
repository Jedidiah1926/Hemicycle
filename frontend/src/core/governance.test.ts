import { describe, expect, it } from 'vitest'
import { governance } from './governance'
import { coupChance } from './unrest'

const base = { regime: 'junta', martial: true, approval: 50 } as const
describe('1.8 power constraints', () => {
  it('keeps legal authority separate from execution and loyalty', () => {
    const weak = governance({ ...base, military: 10, local: 15 })
    const strong = governance({ ...base, military: 90, local: 80 })
    expect(weak.authority).toBe(strong.authority)
    expect(weak.crowdFactor).toBeGreaterThan(strong.crowdFactor)
    expect(weak.coupModifier).toBeGreaterThan(strong.coupModifier)
    expect(governance({ ...base, martial: false }).crowdFactor).toBe(1)
  })
  it('weights the same army and party differently under different regimes', () => {
    const x = { ...base, military: 10, cohesion: 90 }
    expect(governance(x).loyalty).toBeLessThan(
      governance({ ...x, regime: 'party' }).loyalty,
    )
  })
  it('changes only the report when reporting bias is toggled', () => {
    const x = { ...base, censorship: true, freedom: 10 }
    const real = governance(x)
    const report = governance({ ...x, uncertain: true })
    expect(real.reportedApproval).toBe(50)
    expect(report.reportedApproval).toBeGreaterThan(50)
    expect(real.control).toBe(report.control)
    expect(real.information).toBeLessThan(
      governance({ ...x, censorship: false }).information,
    )
  })
  it('applies control to the incumbent and challengers in opposite directions', () => {
    const odds = (type: string, governanceModifier: number) =>
      coupChance(
        type,
        {},
        {
          governanceModifier,
          military: [],
          president: {},
          seatShare: () => 0.3,
          i18n: (k) => k,
          partyById: () => undefined,
          isGovParty: () => false,
          support: () => 50,
        },
      ).chance
    expect(odds('self', 5)).toBeLessThan(odds('self', -5))
    expect(odds('counter', 5)).toBeGreaterThan(odds('counter', -5))
  })
})

describe('power structure', () => {
  const common = { ...base, regime: 'civil', martial: false } as const
  it('detects government and gives exceptional regimes precedence', () => {
    for (const government of ['presidential', 'parliamentary', 'semi']) {
      expect(governance({ ...common, government }).model).toBe(government)
    }
    expect(governance({ ...common, monarchy: true }).model).toBe(
      'constitutional',
    )
    for (const regime of ['junta', 'party', 'absolute'] as const)
      expect(governance({ ...common, monarchy: true, regime }).model).toBe(
        regime,
      )
    expect(
      governance({ ...common, government: 'presidential', model: 'unknown' })
        .model,
    ).toBe('presidential')
  })
  it('uses nine normalized models with active constituencies and unchanged legal powers', () => {
    const g = governance(common)
    expect(g.models).toHaveLength(9)
    for (const model of g.models) {
      const x = governance({ ...common, model })
      expect(x.authority).toBe(g.authority)
      expect(x.pillars.reduce((v, p) => v + p.weight, 0)).toBe(100)
      for (const p of x.pillars.filter((p) => p.id !== 'legislature'))
        expect(x.groups.find((a) => a.id === p.id)?.active).toBe(true)
    }
  })
  it('separates a parliamentary majority from public approval', () => {
    const gain = (model: string) =>
      governance({ ...common, model, legislature: 80 }).control -
      governance({ ...common, model, legislature: 20 }).control
    expect(gain('parliamentary')).toBeGreaterThan(gain('presidential'))
    expect(gain('junta')).toBe(0)
  })
  it('makes insider and clergy loyalty matter most in their own regimes', () => {
    for (const [model, id] of [
      ['personal', 'insiders'],
      ['theocracy', 'religion'],
    ]) {
      const delta = (model: string) =>
        governance({ ...common, model, traits: { [id]: { loyalty: 95 } } })
          .control -
        governance({ ...common, model, traits: { [id]: { loyalty: 5 } } })
          .control
      expect(delta(model)).toBeGreaterThan(delta('parliamentary'))
    }
  })
})

it('conditions internal challenge on the capacity of disaffected governing groups',()=>{
  const military = 0
  const scenario = (organization:number) => governance({
    ...base, military, traits:{army:{organization,autonomy:100,loyalty:0}}
  })
  expect(scenario(100).elitePressure).toBeGreaterThan(scenario(0).elitePressure)
})
