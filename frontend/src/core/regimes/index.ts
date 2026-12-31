// One file per regime. A profile is chosen by the power model in effect, so a
// new regime needs an entry here and in power-model.ts and nothing else.
import type { Institutions, Reference, RegimeProfile, Situation } from '../regime-field'
import { council } from './council'
import { party } from './party'
import { junta } from './junta'
import { personal } from './personal'
import { theocracy } from './theocracy'
import { absolute } from './absolute'

export const profiles: Record<string, RegimeProfile> = {
  council,
  party,
  junta,
  personal,
  theocracy,
  absolute,
}
export const profileOf = (model: string): RegimeProfile | undefined =>
  Object.hasOwn(profiles, model) ? profiles[model] : undefined
/** The special regime in force, or 'civil'. Every feature asks this one function. */
export function identify(s: Situation) {
  if (s.powerModel && profileOf(s.powerModel)?.byModel) return s.powerModel
  if (s.junta) return 'junta'
  if (s.partyState) {
    // 'vanguard' or no mode at all is a one-party state; other modes name their profile.
    const mode = s.partyState.mode
    return mode && profileOf(mode) ? mode : 'party'
  }
  return s.monarchy?.kind === 'absolute' ? 'absolute' : 'civil'
}
const ordinary: Institutions = { budgetVote: true, civilLaw: true, localAutonomy: true, fairCourts: true, democracy: 72 }
export function institutionsOf(s: Situation) {
  const rules = profileOf(identify(s))?.institutions ?? ordinary
  return typeof rules === 'function' ? rules(s) : rules
}
const workKey = (r: Reference) => r.doi ?? r.url ?? r.entry + r.journal
// APA orders by the authors' names, so the ampersand must not count as a letter.
const byAuthor = (r: Reference) => (r.entry + r.journal).replace('& ', '')
/** Works cited by the regimes, for the credits. */
export const references = [
  ...new Map(Object.values(profiles).flatMap((p) => p.references).map((r) => [workKey(r), r])).values(),
].sort((a, b) => byAuthor(a).localeCompare(byAuthor(b), 'en'))
