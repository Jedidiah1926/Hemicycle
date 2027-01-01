import type { FieldState, RegimeProfile } from '../regime-field'

const pos = (n = 0) => Math.max(0, n)

// Rule by one leader through an inner circle and the secret services. The two
// slow states are how far power is concentrated (`grip`) and how far posts go
// to the loyal rather than the able (`loyalism`). See docs/evidence/regimes/personal.md.
export const personal: RegimeProfile = {
  id: 'personal',
  institutions: { budgetVote: false, civilLaw: false, localAutonomy: false, fairCourts: false, democracy: 14 },
  byModel: true,
  states: { grip: { tau: 12, start: 0.3 }, loyalism: { tau: 18 } },
  derive: (x: FieldState) => {
    const intel = x['group.intel'] ?? 0
    const army = x.army ?? 0
    return {
      // Danger from the army, the inner circle and the street, 0 to about 1.
      threat: 0.4 * pos(-army) + 0.35 * pos(-(x['group.insiders'] ?? 0)) + 0.25 * pos(x.tension),
      // Capacity to repress. Below zero the same repression backfires.
      force: 1.2 * intel + 0.4 * army,
      // The secret services outgrow the army they watch.
      guard: pos(intel - army),
    }
  },
  terms: [
    // Concentration of power
    { to: 'state.grip', on: [], w: 1, basis: 'design' },
    { to: 'state.grip', on: ['group.insiders'], w: 0.4, basis: 'design' },
    { to: 'state.grip', on: ['group.intel'], w: 0.4, basis: 'design' },
    { to: 'state.grip', on: ['courts+'], w: -0.6, basis: 'design' },
    { to: 'state.grip', on: ['army-'], w: -0.5, basis: 'design' },
    { to: 'state.loyalism', on: ['state.grip', 'in.threat'], w: 2.5, basis: 'design', ref: 'viziers' },
    { to: 'state.loyalism', on: ['state.grip'], w: 0.3, basis: 'design', ref: 'viziers' },

    // Economy. Blattman et al. find no robust effect on inflation, so there is none here.
    { to: 'growth', on: ['state.grip'], w: -0.6, basis: 'evidence', ref: 'penalty' },
    { to: 'growth', on: ['state.grip', 'information'], w: 0.4, basis: 'design' },
    { to: 'growth', on: ['state.grip', 'state.loyalism+'], w: -0.4, basis: 'design', ref: 'viziers' },
    { to: 'confidence', on: ['state.grip', 'courts-'], w: -1, basis: 'design', ref: 'penalty' },
    { to: 'gain.fiscal', on: ['state.grip', 'state.loyalism+'], w: -1, basis: 'design' },
    { to: 'gain.fiscal', on: ['state.grip', 'corruption+'], w: -0.8, basis: 'design' },
    { to: 'gain.vote', on: ['state.grip', 'freedom-'], w: -1, basis: 'design', ref: 'informational' },

    // Press and courts
    { to: 'freedom', on: ['state.grip'], w: -0.7, basis: 'design', ref: 'repression' },
    { to: 'freedom', on: ['state.grip', 'in.threat'], w: -1.5, basis: 'design' },
    // A leader who is short of information and not in danger lets the press report on officials.
    { to: 'freedom', on: ['state.grip', 'information-'], w: 1, basis: 'design', ref: 'media' },
    { to: 'gain.press', on: ['state.grip', 'freedom-'], w: -1, basis: 'design' },
    { to: 'courts', on: ['state.grip'], w: -0.8, basis: 'design' },
    { to: 'courts', on: ['state.grip', 'in.threat'], w: -1, basis: 'design' },

    // Public opinion: hidden failure helps until the slump is felt
    { to: 'approval', on: ['state.grip', 'freedom-'], w: 0.5, basis: 'evidence', ref: 'informational' },
    { to: 'approval', on: ['state.grip', 'growth-'], w: -1.2, basis: 'design', ref: 'informational' },

    // Unrest: a loyal security apparatus deters it, a weak one provokes it
    { to: 'gain.protest', on: ['state.grip', 'in.force+'], w: -1.2, basis: 'evidence', ref: 'uprisings' },
    { to: 'gain.protest', on: ['state.grip', 'in.force-'], w: 1.2, basis: 'design' },
    { to: 'tension', on: ['state.grip', 'approval-'], w: 1, basis: 'design' },
    { to: 'tension', on: ['state.grip', 'tension', 'in.force'], w: -1, basis: 'design' },

    // Army, party and local leaders
    { to: 'army', on: ['state.grip', 'in.guard'], w: -1.2, basis: 'design', ref: 'counterbalance' },
    { to: 'army', on: ['state.grip', 'growth'], w: 0.6, basis: 'design' },
    { to: 'cohesion', on: ['state.grip', 'growth'], w: 0.6, basis: 'design' },
    { to: 'cohesion', on: ['state.grip', 'in.threat'], w: -1, basis: 'design' },
    { to: 'local', on: ['state.grip', 'administration'], w: 0.6, basis: 'design' },

    // Power groups
    { to: 'group.insiders', on: ['state.grip'], w: 0.4, basis: 'design' },
    { to: 'group.insiders', on: ['growth'], w: 0.6, basis: 'design' },
    { to: 'group.insiders', on: ['state.grip', 'in.threat'], w: -1.2, basis: 'design', ref: 'viziers' },
    { to: 'group.intel', on: ['state.grip'], w: 0.4, basis: 'design' },
    { to: 'group.intel', on: ['in.threat'], w: 0.8, basis: 'design' },
    { to: 'group.army', on: ['state.grip', 'in.guard'], w: -1, basis: 'design', ref: 'counterbalance' },
    { to: 'group.ruling', on: ['state.grip'], w: -0.4, basis: 'design' },
    { to: 'group.bureau', on: ['state.loyalism+'], w: -0.8, basis: 'design', ref: 'viziers' },
    { to: 'group.court', on: ['state.grip'], w: -0.5, basis: 'design' },
    { to: 'group.business', on: ['state.grip', 'courts-'], w: -0.7, basis: 'design', ref: 'penalty' },
    { to: 'group.opposition', on: ['state.grip'], w: -0.7, basis: 'evidence', ref: 'repression' },
  ],
  references: [
    { id: 'penalty', entry: 'Blattman, C., Gehlbach, S., & Yu, Z. (2025).', journal: 'The personalist penalty: Varieties of autocracy and economic growth', pages: ' (NBER Working Paper No. 34093). National Bureau of Economic Research.', doi: '10.3386/w34093' },
    { id: 'uprisings', entry: 'Chin, J., Song, W., & Wright, J. (2023). Personalization of power and mass uprisings in dictatorships.', journal: 'British Journal of Political Science, 53', pages: '(1), 25–44.', doi: '10.1017/S0007123422000114' },
    { id: 'counterbalance', entry: 'De Bruin, E. (2018). Preventing coups d’état: How counterbalancing works.', journal: 'Journal of Conflict Resolution, 62', pages: '(7), 1433–1458.', doi: '10.1177/0022002717692652' },
    { id: 'media', entry: 'Egorov, G., Guriev, S., & Sonin, K. (2009). Why resource-poor dictators allow freer media: A theory and evidence from panel data.', journal: 'American Political Science Review, 103', pages: '(4), 645–668.', doi: '10.1017/S0003055409990219' },
    { id: 'viziers', entry: 'Egorov, G., & Sonin, K. (2011). Dictators and their viziers: Endogenizing the loyalty–competence trade-off.', journal: 'Journal of the European Economic Association, 9', pages: '(5), 903–930.', doi: '10.1111/j.1542-4774.2011.01033.x' },
    { id: 'repression', entry: 'Frantz, E., Kendall-Taylor, A., Wright, J., & Xu, X. (2020). Personalization of power and repression in dictatorships.', journal: 'The Journal of Politics, 82', pages: '(1), 372–377.', doi: '10.1086/706049' },
    { id: 'informational', entry: 'Guriev, S., & Treisman, D. (2019). Informational autocrats.', journal: 'Journal of Economic Perspectives, 33', pages: '(4), 100–127.', doi: '10.1257/jep.33.4.100' },
  ],
}
