import type { FieldState, RegimeProfile } from '../regime-field'

const up = (n = 0) => Math.max(0, n)

// Two slow variables hold the throne up: `throne`, the legitimacy of the crown,
// and `court`, the cohesion of palace, army and clergy behind it. They feed each
// other, so the same shock is absorbed by a secure crown and breaks a weak one.
// See docs/evidence/regimes/absolute.md.
export const absolute: RegimeProfile = {
  id: 'absolute',
  // The assembly only advises, but while it sits the budget goes through it.
  // Once it is suspended the crown rules by decree.
  institutions: (s) => ({
    budgetVote: !s.suspended,
    civilLaw: false,
    localAutonomy: false,
    fairCourts: false,
    democracy: 15,
  }),
  states: {
    throne: { tau: 9, start: 0.3 },
    court: { tau: 6, start: 0.3 },
  },
  // Read from the royal house: 1 an heir in the ruling house, 0 only in another
  // house, -1 none; and whether a rival contests the crown.
  inputs: ['heir', 'dispute'],
  derive: (x: FieldState) => ({
    hardship: Math.min(1, 0.5 * up(-(x.growth ?? 0)) + 0.4 * up(x.inflation) + 0.4 * up(x.unemployment)),
    // An assembly counts only while it sits and holds more than one party.
    assembly: up(x.plural) * (1 - Math.min(1, up(x.martial))),
  }),
  terms: [
    // Legitimacy of the crown
    { to: 'state.throne', on: ['state.throne'], w: 0.6, basis: 'design' },
    { to: 'state.throne', on: ['state.court'], w: 0.8, basis: 'design', ref: 'gerring2021' },
    { to: 'state.throne', on: ['own.heir'], w: 0.25, basis: 'evidence', ref: 'kokkonen2014' },
    { to: 'state.throne', on: ['own.dispute'], w: -1.1, basis: 'design' },
    { to: 'state.throne', on: ['in.hardship'], w: -0.4, basis: 'design' },
    { to: 'state.throne', on: ['group.religion'], w: 0.3, basis: 'evidence', ref: 'cosgel2009' },
    // A free press vouches for a crown that delivers and exposes one that does not.
    { to: 'state.throne', on: ['freedom'], w: 0.3, basis: 'design', ref: 'egorov2009' },
    { to: 'state.throne', on: ['freedom', 'in.hardship'], w: -0.9, basis: 'design' },
    // An assembly lends consent to a strong crown and a platform against a weak one.
    { to: 'state.throne', on: ['in.assembly', 'state.throne'], w: 0.6, basis: 'design' },
    { to: 'state.throne', on: ['martial'], w: -0.15, basis: 'design' },
    // Cohesion of the court
    { to: 'state.court', on: ['state.court'], w: 0.5, basis: 'design' },
    { to: 'state.court', on: ['state.throne'], w: 0.8, basis: 'design' },
    { to: 'state.court', on: ['own.heir'], w: 0.25, basis: 'evidence', ref: 'kokkonen2014' },
    { to: 'state.court', on: ['own.dispute'], w: -0.6, basis: 'design' },
    { to: 'state.court', on: ['army'], w: 0.4, basis: 'design' },
    { to: 'state.court', on: ['debt+'], w: -0.4, basis: 'design' },
    // Martial law rallies a loyal court and speeds the exit of a divided one.
    { to: 'state.court', on: ['martial', 'state.court'], w: 0.5, basis: 'design' },
    // Pillars of the regime
    { to: 'group.royal', on: ['state.throne'], w: 0.6, basis: 'design' },
    { to: 'group.royal', on: ['own.heir'], w: 0.4, basis: 'evidence', ref: 'kokkonen2014' },
    { to: 'group.royal', on: ['own.dispute'], w: -1.2, basis: 'design' },
    { to: 'group.army', on: ['state.court'], w: 0.6, basis: 'design' },
    { to: 'group.army', on: ['own.dispute'], w: -0.4, basis: 'design' },
    { to: 'group.religion', on: ['state.throne'], w: 0.5, basis: 'design' },
    { to: 'group.business', on: ['own.heir'], w: 0.2, basis: 'evidence', ref: 'knutsen2013' },
    { to: 'army', on: ['state.court'], w: 0.35, basis: 'design' },
    { to: 'cohesion', on: ['state.court'], w: 0.3, basis: 'design' },
    { to: 'approval', on: ['state.throne'], w: 0.4, basis: 'design' },
    { to: 'approval', on: ['own.dispute'], w: -0.3, basis: 'design' },
    { to: 'local', on: ['state.throne'], w: 0.3, basis: 'design' },
    { to: 'local', on: ['martial'], w: -0.2, basis: 'design' },
    // Press and courts
    { to: 'freedom', on: [], w: -0.4, basis: 'design' },
    { to: 'freedom', on: ['martial'], w: -0.4, basis: 'design' },
    { to: 'freedom', on: ['state.throne'], w: 0.3, basis: 'design' },
    { to: 'courts', on: [], w: -0.4, basis: 'design' },
    { to: 'courts', on: ['martial'], w: -0.3, basis: 'design' },
    { to: 'courts', on: ['in.assembly'], w: 0.5, basis: 'design' },
    { to: 'gain.press', on: ['state.throne'], w: -0.5, basis: 'design' },
    // Economy: published estimates of growth under monarchy disagree, so it is
    // kept at zero on purpose. The term records the source of that choice.
    { to: 'growth', on: [], w: 0, basis: 'design', ref: 'garoupa2026' },
    { to: 'confidence', on: ['own.heir'], w: 0.3, basis: 'evidence', ref: 'knutsen2013' },
    { to: 'confidence', on: ['courts'], w: 0.3, basis: 'evidence', ref: 'guillen2018' },
    { to: 'confidence', on: ['own.dispute'], w: -0.7, basis: 'design' },
    { to: 'confidence', on: ['martial'], w: -0.25, basis: 'design' },
    { to: 'confidence', on: ['state.throne'], w: 0.2, basis: 'design' },
    { to: 'confidence', on: ['debt+', 'in.assembly'], w: 0.2, basis: 'design' },
    { to: 'mood', on: ['own.dispute'], w: -0.4, basis: 'design' },
    { to: 'mood', on: ['state.throne'], w: 0.2, basis: 'design' },
    // Streets and ballots
    { to: 'tension', on: ['state.throne-'], w: 0.5, basis: 'design' },
    { to: 'tension', on: ['state.throne-', 'in.hardship'], w: 0.8, basis: 'design' },
    { to: 'tension', on: ['own.dispute'], w: 0.5, basis: 'design' },
    { to: 'gain.protest', on: ['in.hardship', 'state.throne'], w: -1, basis: 'design' },
    { to: 'gain.protest', on: ['martial', 'state.court'], w: -0.5, basis: 'design' },
    // Voters blame the crown rather than the ministry it appoints.
    { to: 'gain.vote', on: [], w: -0.5, basis: 'design' },
  ],
  // A 'design' term may name a work that inspired it without reporting the effect.
  references: [
    { id: 'cosgel2009', entry: 'Coşgel, M., Miceli, T., & Ahmed, R. (2009). Law, state power, and taxation in Islamic history.', journal: 'Journal of Economic Behavior & Organization, 71', pages: '(3), 704–717.', doi: '10.1016/j.jebo.2009.02.017' },
    { id: 'egorov2009', entry: 'Egorov, G., Guriev, S., & Sonin, K. (2009). Why resource-poor dictators allow freer media: A theory and evidence from panel data.', journal: 'American Political Science Review, 103', pages: '(4), 645–668.', doi: '10.1017/S0003055409990219' },
    { id: 'garoupa2026', entry: 'Garoupa, N., & Spruk, R. (2026). Constitutional monarchy and long-run economic growth: Friends or foes?', journal: 'European Journal of Law and Economics, 61', pages: '(1–2), 113–150.', doi: '10.1007/s10657-025-09859-7' },
    { id: 'gerring2021', entry: 'Gerring, J., Wig, T., Veenendaal, W., Weitzel, D., Teorell, J., & Kikuta, K. (2021). Why monarchy? The rise and demise of a regime type.', journal: 'Comparative Political Studies, 54', pages: '(3–4), 585–622.', doi: '10.1177/0010414020938090' },
    { id: 'guillen2018', entry: 'Guillén, M. F. (2018). Symbolic unity, dynastic continuity, and countervailing power: Monarchies, republics, and the economy.', journal: 'Social Forces, 97', pages: '(2), 607–648.', doi: '10.1093/sf/soy037' },
    { id: 'knutsen2013', entry: 'Knutsen, C. H., & Fjelde, H. (2013). Property rights in dictatorships: Kings protect property better than generals or party bosses.', journal: 'Contemporary Politics, 19', pages: '(1), 94–114.', doi: '10.1080/13569775.2013.773205' },
    { id: 'kokkonen2014', entry: 'Kokkonen, A., & Sundell, A. (2014). Delivering stability—Primogeniture and autocratic survival in European monarchies 1000–1800.', journal: 'American Political Science Review, 108', pages: '(2), 438–453.', doi: '10.1017/S000305541400015X' },
  ],
}
