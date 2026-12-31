import type { RegimeProfile } from '../regime-field'

export const absolute: RegimeProfile = {
  id: 'absolute',
  institutions: { budgetVote: true, civilLaw: false, localAutonomy: false, fairCourts: false, democracy: 15 },
  terms: [],
  references: [],
}
