import type { RegimeProfile } from '../regime-field'

// Revolutionary one-party state with allied parties. Sources, limits and the
// reading of each path: docs/evidence/regimes/party.md
export const party: RegimeProfile = {
  id: 'party',
  institutions: { budgetVote: false, civilLaw: false, localAutonomy: false, fairCourts: false, democracy: 12 },
  states: {
    // Memory of the revolution. Nothing renews it, so it only fades (half in about ten years).
    legacy: { tau: 175, start: 1 },
    // How far reports drift from reality on their way up the party.
    distortion: { tau: 9 },
  },
  terms: [
    // Reporting. Allied deputies who question ministers are the correcting channel.
    { to: 'state.distortion', on: ['freedom-'], w: 0.9, basis: 'evidence', ref: 'martinez2022' },
    { to: 'state.distortion', on: ['censorship'], w: 0.4, basis: 'design' },
    { to: 'state.distortion', on: ['corruption+'], w: 0.4, basis: 'design' },
    { to: 'state.distortion', on: ['growth-'], w: 0.4, basis: 'design', ref: 'wallace2016' },
    { to: 'state.distortion', on: ['plural'], w: -1.5, basis: 'evidence', ref: 'malesky2010' },
    { to: 'state.distortion', on: ['plural', 'freedom-'], w: 0.8, basis: 'design' },

    // Legitimacy moves from the revolution to economic results.
    { to: 'approval', on: ['state.legacy'], w: 0.4, basis: 'design' },
    { to: 'approval', on: ['growth'], w: 0.5, basis: 'design' },
    { to: 'approval', on: ['growth', 'state.legacy'], w: -0.35, basis: 'design' },
    { to: 'approval', on: ['state.distortion+', 'growth-'], w: -0.5, basis: 'design' },

    // Party, security forces and cadres.
    { to: 'cohesion', on: ['state.legacy'], w: 0.6, basis: 'evidence', ref: 'lachapelle2020' },
    { to: 'cohesion', on: ['tenure'], w: 0.2, basis: 'design' },
    { to: 'cohesion', on: ['tension+'], w: -0.7, basis: 'design' },
    // An outside threat closes ranks while the revolution is remembered.
    { to: 'cohesion', on: ['tension+', 'state.legacy'], w: 0.8, basis: 'design' },
    { to: 'army', on: ['state.legacy'], w: 0.5, basis: 'evidence', ref: 'lachapelle2020' },
    { to: 'army', on: ['cohesion'], w: 0.4, basis: 'design' },
    { to: 'army', on: ['tension+', 'approval-'], w: -0.8, basis: 'design' },
    { to: 'courts', on: [], w: -0.7, basis: 'design' },
    { to: 'local', on: ['cohesion'], w: 0.4, basis: 'design' },
    { to: 'local', on: ['growth'], w: 0.3, basis: 'design' },
    { to: 'group.bureau', on: ['growth'], w: 0.25, basis: 'design', ref: 'li2005' },
    { to: 'group.bureau', on: ['cohesion'], w: 0.4, basis: 'design', ref: 'shih2012' },
    { to: 'group.ruling', on: ['state.legacy'], w: 0.3, basis: 'design' },
    { to: 'group.intel', on: ['tension+'], w: 0.5, basis: 'design' },
    { to: 'group.citizens', on: ['tension+'], w: 0.3, basis: 'design', ref: 'chen2016' },

    // Press. Control tightens against mobilization rather than against criticism.
    { to: 'freedom', on: [], w: -0.5, basis: 'design' },
    { to: 'freedom', on: ['tension+'], w: -0.9, basis: 'evidence', ref: 'king2013' },
    { to: 'freedom', on: ['freedom-'], w: 0.8, basis: 'design' },
    { to: 'gain.press', on: ['state.distortion+'], w: -0.8, basis: 'design' },

    // Unrest: censorship breeds resentment in calm times and breaks up crowds in
    // turmoil; martial law works only as well as the army is loyal.
    { to: 'tension', on: ['freedom-', 'approval-'], w: 0.8, basis: 'design' },
    { to: 'tension', on: ['censorship'], w: 0.12, basis: 'design' },
    { to: 'tension', on: ['censorship', 'tension+'], w: -0.5, basis: 'design' },
    { to: 'tension', on: ['martial', 'army-'], w: 0.9, basis: 'design' },
    { to: 'tension', on: ['martial', 'army+'], w: -0.6, basis: 'design' },
    { to: 'tension', on: ['plural', 'tension+'], w: -0.4, basis: 'design' },
    { to: 'gain.protest', on: [], w: -0.4, basis: 'design' },
    { to: 'gain.protest', on: ['censorship', 'tension+'], w: -0.5, basis: 'design' },
    { to: 'gain.protest', on: ['tension+', 'army-'], w: 1.2, basis: 'design' },
    { to: 'gain.vote', on: [], w: -0.8, basis: 'design', ref: 'knutsen2017' },

    // Economy. An established party makes promises to investors credible; a
    // planned economy hides unemployment and turns spending into shortages.
    { to: 'confidence', on: ['tenure'], w: 0.35, basis: 'evidence', ref: 'gehlbach2011' },
    { to: 'confidence', on: ['cohesion-'], w: -0.5, basis: 'design' },
    { to: 'confidence', on: ['state.distortion+'], w: -0.4, basis: 'design' },
    { to: 'growth', on: ['market-', 'state.legacy'], w: 0.5, basis: 'design' },
    { to: 'growth', on: ['market-'], w: -0.5, basis: 'evidence', ref: 'kornai1986' },
    { to: 'growth', on: ['state.distortion+'], w: -0.3, basis: 'design' },
    { to: 'growth', on: ['confidence', 'tenure'], w: 0.2, basis: 'design' },
    { to: 'inflation', on: ['market-', 'investment+'], w: 0.6, basis: 'evidence', ref: 'kornai1986' },
    { to: 'unemployment', on: ['market-'], w: -0.6, basis: 'design' },
    { to: 'mood', on: ['market-', 'inflation+'], w: -0.8, basis: 'design' },
    { to: 'gain.fiscal', on: ['state.distortion+'], w: -0.4, basis: 'design' },
  ],
  references: [
    { id: 'chen2016', entry: 'Chen, J., Pan, J., & Xu, Y. (2016). Sources of authoritarian responsiveness: A field experiment in China.', journal: 'American Journal of Political Science, 60', pages: '(2), 383–400.', doi: '10.1111/ajps.12207' },
    { id: 'gehlbach2011', entry: 'Gehlbach, S., & Keefer, P. (2011). Investment without democracy: Ruling-party institutionalization and credible commitment in autocracies.', journal: 'Journal of Comparative Economics, 39', pages: '(2), 123–139.', doi: '10.1016/j.jce.2011.04.002' },
    { id: 'king2013', entry: 'King, G., Pan, J., & Roberts, M. E. (2013). How censorship in China allows government criticism but silences collective expression.', journal: 'American Political Science Review, 107', pages: '(2), 326–343.', doi: '10.1017/S0003055413000014' },
    { id: 'knutsen2017', entry: 'Knutsen, C. H., Nygård, H. M., & Wig, T. (2017). Autocratic elections: Stabilizing tool or force for change?', journal: 'World Politics, 69', pages: '(1), 98–143.', doi: '10.1017/S0043887116000149' },
    { id: 'kornai1986', entry: 'Kornai, J. (1986). The soft budget constraint.', journal: 'Kyklos, 39', pages: '(1), 3–30.', doi: '10.1111/j.1467-6435.1986.tb01252.x' },
    { id: 'lachapelle2020', entry: 'Lachapelle, J., Levitsky, S., Way, L. A., & Casey, A. E. (2020). Social revolution and authoritarian durability.', journal: 'World Politics, 72', pages: '(4), 557–600.', doi: '10.1017/S0043887120000106' },
    { id: 'li2005', entry: 'Li, H., & Zhou, L.-A. (2005). Political turnover and economic performance: The incentive role of personnel control in China.', journal: 'Journal of Public Economics, 89', pages: '(9–10), 1743–1762.', doi: '10.1016/j.jpubeco.2004.06.009' },
    { id: 'malesky2010', entry: 'Malesky, E., & Schuler, P. (2010). Nodding or needling: Analyzing delegate responsiveness in an authoritarian parliament.', journal: 'American Political Science Review, 104', pages: '(3), 482–502.', doi: '10.1017/S0003055410000250' },
    { id: 'martinez2022', entry: 'Martínez, L. R. (2022). How much should we trust the dictator’s GDP growth estimates?', journal: 'Journal of Political Economy, 130', pages: '(10), 2731–2769.', doi: '10.1086/720458' },
    { id: 'shih2012', entry: 'Shih, V., Adolph, C., & Liu, M. (2012). Getting ahead in the Communist Party: Explaining the advancement of Central Committee members in China.', journal: 'American Political Science Review, 106', pages: '(1), 166–187.', doi: '10.1017/S0003055411000566' },
    { id: 'wallace2016', entry: 'Wallace, J. L. (2016). Juking the stats? Authoritarian information problems in China.', journal: 'British Journal of Political Science, 46', pages: '(1), 11–29.', doi: '10.1017/S0007123414000106' },
  ],
}
