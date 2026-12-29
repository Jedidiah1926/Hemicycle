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
