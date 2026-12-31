import type { RegimeProfile } from '../regime-field'

// Two slow variables. clergy: institutional weight of clerical bodies.
// faith: acceptance of the regime's religious claim to rule, not personal piety.
// See docs/evidence/regimes/theocracy.md.
export const theocracy: RegimeProfile = {
  id: 'theocracy',
  institutions: { budgetVote: true, civilLaw: false, localAutonomy: false, fairCourts: false, democracy: 20 },
  states: { clergy: { tau: 18, start: 0.4 }, faith: { tau: 24, start: 0.3 } },
  derive: (x) => {
    const n = (v?: number) => v ?? 0
    const hardship = Math.max(0, 0.4 * n(x.inflation) + 0.4 * n(x.unemployment) - 0.3 * n(x.growth))
    // Above this level religious legitimacy feeds itself, below it unravels.
    const threshold =
      -0.15 * n(x['state.clergy']) + 0.3 * n(x.freedom) - 0.2 * n(x.approval)
    return { hardship, momentum: n(x['state.faith']) - threshold }
  },
  terms: [
    { to: 'state.faith', on: ['in.momentum'], w: 1.4, basis: 'evidence', ref: 'bisin' },
    { to: 'state.faith', on: ['state.clergy+', 'approval-'], w: -0.6, basis: 'evidence', ref: 'williamson' },
    { to: 'state.faith', on: ['state.clergy+', 'corruption+'], w: -0.9, basis: 'evidence', ref: 'bagherian' },
    { to: 'state.clergy', on: ['state.faith'], w: 1.2, basis: 'evidence', ref: 'bisin' },
    { to: 'state.clergy', on: ['in.hardship'], w: 0.8, basis: 'evidence', ref: 'chaney' },

    { to: 'approval', on: ['state.faith'], w: 0.5, basis: 'evidence', ref: 'bisin' },
    { to: 'approval', on: ['state.clergy+', 'state.faith-'], w: -0.8, basis: 'evidence', ref: 'fox' },
    { to: 'freedom', on: ['state.clergy+'], w: -0.9, basis: 'design' },
    { to: 'freedom', on: ['state.clergy+', 'in.hardship'], w: -0.4, basis: 'design' },
    { to: 'courts', on: ['state.clergy+'], w: -0.9, basis: 'design' },
    { to: 'army', on: ['state.faith'], w: 0.5, basis: 'design' },
    { to: 'army', on: ['state.clergy+', 'group.religion'], w: 0.4, basis: 'design' },
    { to: 'cohesion', on: ['state.clergy+', 'in.hardship'], w: -0.5, basis: 'design' },
    { to: 'local', on: ['state.faith'], w: 0.4, basis: 'design' },

    { to: 'growth', on: ['state.clergy+'], w: -0.3, basis: 'evidence', ref: 'bisin2021' },
    { to: 'growth', on: ['state.clergy+', 'agri+'], w: -0.3, basis: 'evidence', ref: 'bazzi' },
    { to: 'confidence', on: ['state.clergy+', 'in.hardship'], w: -0.5, basis: 'design' },
    { to: 'mood', on: ['state.faith', 'in.hardship'], w: 0.6, basis: 'design' },
    { to: 'gain.fiscal', on: ['state.clergy+'], w: -0.4, basis: 'design' },
    { to: 'gain.vote', on: ['state.faith'], w: -0.5, basis: 'design' },
    { to: 'gain.press', on: ['state.faith'], w: -0.5, basis: 'design' },

    { to: 'tension', on: ['state.clergy+', 'state.faith-'], w: 1.6, basis: 'design' },
    { to: 'tension', on: ['in.hardship', 'state.faith-'], w: 0.6, basis: 'design' },
    { to: 'gain.protest', on: ['state.faith'], w: -0.7, basis: 'design' },
    // Clerics can hold a crowd back or lead it, depending on their own stance.
    { to: 'gain.protest', on: ['state.clergy+', 'in.hardship', 'group.religion'], w: -0.8, basis: 'evidence', ref: 'chaney' },

    { to: 'group.religion', on: ['state.clergy'], w: 0.9, basis: 'design' },
    { to: 'group.religion', on: ['state.clergy+', 'in.hardship'], w: 0.5, basis: 'evidence', ref: 'chaney' },
    { to: 'group.court', on: ['state.clergy'], w: 0.4, basis: 'design' },
    { to: 'group.ruling', on: ['state.clergy+', 'in.hardship'], w: -0.4, basis: 'design' },
    { to: 'group.citizens', on: ['state.faith'], w: 0.6, basis: 'design' },
    { to: 'group.army', on: ['state.faith'], w: 0.3, basis: 'design' },
    { to: 'group.press', on: ['state.clergy+'], w: -0.6, basis: 'design' },
    { to: 'group.academia', on: ['state.clergy+'], w: -0.6, basis: 'design' },
    { to: 'group.business', on: ['state.clergy+'], w: -0.4, basis: 'design' },
  ],
  references: [
    { id: 'bagherian', entry: 'Bagherian, M., Sayyad, P., Sheibani, H., & Rios, K. (2025). Fallout of faith in Iran: How religious leaders’ hypocrisy undermines beliefs while parents’ devotion sustains it.', journal: 'Psychology of Religion and Spirituality, 17', pages: '(4), 427–436.', doi: '10.1037/rel0000567' },
    { id: 'bazzi', entry: 'Bazzi, S., Koehler-Derrick, G., & Marx, B. (2020). The institutional foundations of religious politics: Evidence from Indonesia.', journal: 'The Quarterly Journal of Economics, 135', pages: '(2), 845–911.', doi: '10.1093/qje/qjz038' },
    { id: 'bisin2021', entry: 'Bisin, A., Rubin, J., Seror, A., & Verdier, T. (2021).', journal: 'Culture, institutions & the long divergence', pages: ' (CESifo Working Paper No. 8900). CESifo.', doi: '10.2139/ssrn.3791869' },
    { id: 'bisin', entry: 'Bisin, A., Rubin, J., Seror, A., & Verdier, T. (2024). Culture, institutions and the long divergence.', journal: 'Journal of Economic Growth, 29', pages: '(1), 1–40.', doi: '10.1007/s10887-023-09227-7' },
    { id: 'chaney', entry: 'Chaney, E. (2013). Revolt on the Nile: Economic shocks, religion, and political power.', journal: 'Econometrica, 81', pages: '(5), 2033–2053.', doi: '10.3982/ECTA10233' },
    { id: 'fox', entry: 'Fox, J., & Breslawski, J. (2023). State support for religion and government legitimacy in Christian-majority countries.', journal: 'American Political Science Review, 117', pages: '(4), 1395–1409.', doi: '10.1017/S0003055422001320' },
    { id: 'williamson', entry: 'Williamson, S., Yildirim, A. K., Grewal, S., & Kuenkler, M. (2023). Preaching politics: How politicization undermines religious authority in the Middle East.', journal: 'British Journal of Political Science, 53', pages: '(2), 555–574.', doi: '10.1017/S000712342200028X' },
  ],
}
