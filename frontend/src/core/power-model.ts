// Relative dependence on each constituency, in percent. Scenario assumptions.
export const dependencies = {
  presidential: {
    citizens: 40,
    legislature: 25,
    ruling: 15,
    court: 10,
    army: 10,
  },
  parliamentary: {
    legislature: 40,
    ruling: 30,
    citizens: 15,
    local: 10,
    army: 5,
  },
  semi: { citizens: 30, legislature: 30, ruling: 20, local: 10, army: 10 },
  // Elected workers' councils: unions and the supreme council, not a single party
  council: { labor: 35, legislature: 25, citizens: 15, local: 15, ruling: 10 },
  party: { ruling: 55, bureau: 20, intel: 15, army: 10 },
  junta: { army: 60, intel: 20, police: 10, ruling: 10 },
  personal: { insiders: 40, intel: 30, army: 20, ruling: 10 },
  theocracy: { religion: 50, court: 15, ruling: 15, citizens: 10, army: 10 },
  absolute: { royal: 45, army: 30, religion: 15, local: 10 },
  constitutional: {
    legislature: 35,
    ruling: 25,
    citizens: 20,
    royal: 10,
    local: 10,
  },
} as const
export type Model = keyof typeof dependencies
export type Structure = {
  regime: 'junta' | 'party' | 'council' | 'personal' | 'theocracy' | 'absolute' | 'civil'
  monarchy?: boolean
  government?: string
  model?: string
  legislature?: number
}
export function resolveModel(x: Structure): Model {
  if (typeof x.model === 'string' && Object.hasOwn(dependencies, x.model))
    return x.model as Model
  if (x.regime !== 'civil') return x.regime
  if (x.monarchy || x.government === 'monarchy') return 'constitutional'
  if (x.government === 'presidential' || x.government === 'semi')
    return x.government
  return 'parliamentary'
}
