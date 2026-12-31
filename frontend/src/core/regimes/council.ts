import { clamp } from '../simulation-math'
import type { RegimeProfile } from '../regime-field'

// Council (syndicalist) republic: firms run by their workers, a supreme council
// elected by competing revolutionary parties. Evidence and limits: docs/evidence/regimes/council.md
export const council: RegimeProfile = {
  id: 'council',
  institutions: { budgetVote: true, civilLaw: true, localAutonomy: true, fairCourts: true, democracy: 50 },
  states: {
    // How far unions, councils and planning act together rather than each firm for itself
    coordination: { tau: 9 },
    // How far workers actually take part in decisions
    participation: { tau: 12 },
  },
  // Wage pressure peaks at middling coordination. Broad coordination internalizes
  // the cost; at the other end only market competition restrains single firms.
  derive: (x) => {
    const c = clamp(x['state.coordination'] ?? 0, -1, 1)
    const competition = clamp((1 + (x.market ?? 0)) / 2, 0, 1)
    return { wagepush: 1 - c * c * (c < 0 ? competition : 1) }
  },
  terms: [
    { to: 'state.coordination', on: ['union'], w: 0.8, basis: 'design' },
    { to: 'state.coordination', on: ['cohesion'], w: 0.5, basis: 'design' },
    { to: 'state.coordination', on: ['group.labor'], w: 0.6, basis: 'design' },
    { to: 'state.coordination', on: ['administration'], w: 0.5, basis: 'design' },
    { to: 'state.coordination', on: ['plural'], w: -0.7, basis: 'design' },
    { to: 'state.coordination', on: ['martial'], w: -0.6, basis: 'design' },

    { to: 'state.participation', on: [], w: 0.4, basis: 'design' },
    { to: 'state.participation', on: ['freedom'], w: 0.7, basis: 'design' },
    { to: 'state.participation', on: ['union'], w: 0.4, basis: 'design' },
    { to: 'state.participation', on: ['tenure'], w: -0.5, basis: 'design' },
    { to: 'state.participation', on: ['unemployment+'], w: -0.3, basis: 'design' },
    { to: 'state.participation', on: ['censorship'], w: -0.6, basis: 'design' },
    { to: 'state.participation', on: ['martial'], w: -0.8, basis: 'design' },

    // Worker-run firms keep members on in a slump and share the loss through pay.
    { to: 'unemployment', on: ['growth-'], w: -0.9, basis: 'evidence', ref: 'pencavel' },
    { to: 'unemployment', on: ['growth+'], w: 0.4, basis: 'evidence', ref: 'alves' },
    { to: 'unemployment', on: ['in.wagepush'], w: 0.3, basis: 'evidence', ref: 'calmfors' },
    { to: 'mood', on: ['growth'], w: 0.4, basis: 'evidence', ref: 'pencavel' },

    { to: 'growth', on: ['state.participation'], w: 0.5, basis: 'evidence', ref: 'doucouliagos' },
    { to: 'growth', on: ['state.coordination+', 'investment'], w: 0.4, basis: 'design' },
    { to: 'growth', on: ['market-', 'state.coordination-'], w: -0.8, basis: 'design' },

    { to: 'inflation', on: ['in.wagepush', 'union+'], w: 0.5, basis: 'design' },
    { to: 'inflation', on: ['in.wagepush', 'unemployment-'], w: 0.6, basis: 'design' },
    // Investment runs on credit whose cost inflation wipes out, so it heats faster the higher prices already rise.
    { to: 'inflation', on: ['investment+'], w: 0.4, basis: 'design' },
    { to: 'inflation', on: ['investment+', 'inflation+'], w: 0.6, basis: 'evidence', ref: 'kraft' },
    // Services in kind replace wage claims only where the councils bargain together.
    { to: 'inflation', on: ['welfare', 'state.coordination'], w: -0.6, basis: 'design' },
    { to: 'gain.monetary', on: ['market-'], w: -0.7, basis: 'evidence', ref: 'kraft' },
    { to: 'gain.monetary', on: ['inflation+'], w: -0.4, basis: 'evidence', ref: 'kraft' },
    { to: 'gain.fiscal', on: ['state.coordination'], w: 0.4, basis: 'design' },
    { to: 'confidence', on: [], w: -0.3, basis: 'design' },
    { to: 'confidence', on: ['market'], w: 0.5, basis: 'design' },
    { to: 'confidence', on: ['state.coordination'], w: 0.4, basis: 'design' },
    { to: 'confidence', on: ['tenure'], w: 0.3, basis: 'design' },
    // Budgets people help to write follow what they want.
    { to: 'mood', on: ['welfare', 'state.participation+'], w: 0.7, basis: 'evidence', ref: 'goncalves' },
    { to: 'group.citizens', on: ['welfare', 'state.participation+'], w: 0.5, basis: 'evidence', ref: 'goncalves' },

    // State ownership of the press lowers its freedom; rival parties and active members defend it.
    { to: 'freedom', on: ['market-'], w: -0.8, basis: 'evidence', ref: 'djankov' },
    { to: 'freedom', on: ['plural', 'state.participation'], w: 0.9, basis: 'design' },
    { to: 'freedom', on: ['censorship'], w: -0.5, basis: 'design' },
    { to: 'freedom', on: ['war'], w: -0.4, basis: 'design' },
    { to: 'gain.press', on: ['freedom'], w: 0.5, basis: 'design' },
    { to: 'gain.press', on: ['censorship'], w: -0.4, basis: 'design' },

    // Voice at work carries over into politics: grievances reach the street sooner,
    // unless the councils themselves settle them.
    { to: 'gain.protest', on: ['state.participation', 'mood-'], w: 1.2, basis: 'evidence', ref: 'budd' },
    { to: 'gain.protest', on: ['state.coordination'], w: -0.5, basis: 'design' },
    { to: 'gain.vote', on: ['plural'], w: -0.6, basis: 'evidence', ref: 'powell' },
    { to: 'approval', on: ['state.participation'], w: 0.4, basis: 'design' },
    { to: 'approval', on: ['group.labor'], w: 0.5, basis: 'design' },
    { to: 'approval', on: ['plural', 'tension'], w: -0.6, basis: 'design' },
    { to: 'approval', on: ['state.participation+', 'censorship'], w: -0.6, basis: 'design' },
    { to: 'tension', on: ['unemployment+'], w: 0.5, basis: 'design' },
    { to: 'tension', on: ['plural', 'mood-'], w: 0.8, basis: 'design' },
    { to: 'tension', on: ['group.business-'], w: 0.3, basis: 'design' },
    { to: 'tension', on: ['state.coordination'], w: -0.4, basis: 'design' },

    { to: 'cohesion', on: ['plural', 'tension'], w: -0.6, basis: 'design' },
    { to: 'cohesion', on: ['approval'], w: 0.4, basis: 'design' },
    { to: 'courts', on: [], w: -0.3, basis: 'design' },
    { to: 'courts', on: ['plural'], w: 0.5, basis: 'design' },
    { to: 'courts', on: ['martial'], w: -0.9, basis: 'design' },
    { to: 'local', on: ['state.participation'], w: 0.5, basis: 'design' },
    { to: 'local', on: ['unemployment'], w: -0.3, basis: 'design' },
    { to: 'army', on: ['state.participation+', 'approval'], w: 0.5, basis: 'design' },
    { to: 'army', on: ['war', 'approval'], w: 0.5, basis: 'design' },
    { to: 'army', on: ['defence'], w: 0.3, basis: 'design' },
    { to: 'army', on: ['tension'], w: -0.4, basis: 'design' },

    { to: 'group.labor', on: ['state.participation'], w: 0.7, basis: 'design' },
    { to: 'group.labor', on: ['market+'], w: -0.5, basis: 'design' },
    { to: 'group.labor', on: ['martial'], w: -0.6, basis: 'design' },
    { to: 'group.business', on: [], w: -0.5, basis: 'design' },
    { to: 'group.business', on: ['market'], w: 0.8, basis: 'design' },
    { to: 'group.bureau', on: ['state.participation'], w: -0.3, basis: 'design' },
    { to: 'group.local', on: ['state.participation'], w: 0.4, basis: 'design' },
  ],
  references: [
    { id: 'alves', entry: 'Alves, G., Burdín, G., & Dean, A. (2016). Workplace democracy and job flows.', journal: 'Journal of Comparative Economics, 44', pages: '(2), 258–271.', doi: '10.1016/j.jce.2015.09.001' },
    { id: 'budd', entry: 'Budd, J. W., Lamare, J. R., & Timming, A. R. (2018). Learning about democracy at work: Cross-national evidence on individual employee voice influencing political participation in civil society.', journal: 'ILR Review, 71', pages: '(4), 956–985.', doi: '10.1177/0019793917746619' },
    { id: 'calmfors', entry: 'Calmfors, L., & Driffill, J. (1988). Bargaining structure, corporatism and macroeconomic performance.', journal: 'Economic Policy, 3', pages: '(6), 13–61.', doi: '10.2307/1344503' },
    { id: 'djankov', entry: 'Djankov, S., McLiesh, C., Nenova, T., & Shleifer, A. (2003). Who owns the media?', journal: 'The Journal of Law and Economics, 46', pages: '(2), 341–382.', doi: '10.1086/377116' },
    { id: 'doucouliagos', entry: 'Doucouliagos, C. (1995). Worker participation and productivity in labor-managed and participatory capitalist firms: A meta-analysis.', journal: 'ILR Review, 49', pages: '(1), 58–77.', doi: '10.1177/001979399504900104' },
    { id: 'goncalves', entry: 'Gonçalves, S. (2014). The effects of participatory budgeting on municipal expenditures and infant mortality in Brazil.', journal: 'World Development, 53', pages: ', 94–110.', doi: '10.1016/j.worlddev.2013.01.009' },
    { id: 'kraft', entry: 'Kraft, E., & Vodopivec, M. (1992). How soft is the budget constraint for Yugoslav firms?', journal: 'Journal of Comparative Economics, 16', pages: '(3), 432–455.', doi: '10.1016/0147-5967(92)90166-5' },
    { id: 'pencavel', entry: 'Pencavel, J., Pistaferri, L., & Schivardi, F. (2006). Wages, employment, and capital in capitalist and worker-owned firms.', journal: 'ILR Review, 60', pages: '(1), 23–44.', doi: '10.1177/001979390606000102' },
    { id: 'powell', entry: 'Powell, G. B., Jr., & Whitten, G. D. (1993). A cross-national analysis of economic voting: Taking account of the political context.', journal: 'American Journal of Political Science, 37', pages: '(2), 391–414.', doi: '10.2307/2111378' },
  ],
}
