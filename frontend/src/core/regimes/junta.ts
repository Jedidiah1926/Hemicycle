import { clamp } from '../simulation-math'
import type { Factor, RegimeProfile, Target, Term } from '../regime-field'

// Evidence and limits: docs/evidence/regimes/junta.md
const evidence = (to: Target, on: Factor[], w: number, ref: string): Term => ({ to, on, w, basis: 'evidence', ref })
const design = (to: Target, on: Factor[], w: number): Term => ({ to, on, w, basis: 'design' })

export const junta: RegimeProfile = {
  id: 'junta',
  institutions: (s) => ({
    budgetVote: false,
    civilLaw: false,
    localAutonomy: false,
    fairCourts: false,
    // A junta that lets the assembly sit is still far from democratic.
    democracy: s.suspended === false ? 26 : 18,
  }),
  states: {
    // -1 collegial, 1 one-man rule
    rule: { tau: 24, start: -0.5 },
    // Rifts within the command
    split: { tau: 6 },
    // Pressure to return power to civilians
    handover: { tau: 9 },
  },
  // From the military and coup screens: spread of officers' loyalty, and controlled elections allowed
  inputs: ['rift', 'managed'],
  // Protest shakes the army here through its own terms.
  replaces: ['unrest'],
  derive: (x) => ({
    // How democratic the overthrown order was, 0 to 1. Unknown counts as half.
    democratic: clamp((0.5 + 0.5 * (x['origin.freedom'] ?? 0)) * clamp(2 * (x['origin.plural'] ?? 0.5), 0, 1), 0, 1),
    // The part of the army's budget claim that is unmet. A disloyal army asks for more.
    arrears: x.defence == null ? 0 : Math.max(0, 0.12 * (1 + 0.5 * Math.max(0, -(x.army ?? 0))) - x.defence),
    shared: (1 - (x['state.rule'] ?? 0)) / 2,
  }),
  terms: [
    design('state.rule', ['tenure'], 0.6),
    design('state.rule', ['army+'], 0.4),
    design('state.rule', ['group.intel+'], 0.4),
    design('state.rule', ['state.split+', 'in.shared'], -0.5),

    evidence('state.split', ['in.shared'], 0.25, 'kim'),
    design('state.split', ['growth-', 'in.shared'], 1.2),
    design('state.split', ['tension+', 'in.shared'], 0.8),
    design('state.split', ['in.arrears'], 2),
    design('state.split', ['army+'], -0.4),
    design('state.split', ['own.rift'], 0.7),

    design('state.handover', [], -0.5),
    evidence('state.handover', ['state.split+', 'in.shared'], 1.2, 'geddes'),
    evidence('state.handover', ['state.rule+'], -0.6, 'kim'),
    evidence('state.handover', ['sanctions'], 0.5, 'marinov'),
    design('state.handover', ['tension+'], 0.6),
    design('state.handover', ['legitimacy-'], 0.5),
    design('state.handover', ['in.democratic'], 0.4),
    design('state.handover', ['own.managed'], -0.3),

    evidence('growth', ['in.democratic'], -0.58, 'acemoglu'),
    design('confidence', ['in.democratic'], -0.5),
    design('confidence', ['state.split+'], -0.5),
    design('confidence', ['martial', 'administration+'], 0.3),
    design('mood', ['in.democratic'], -0.3),
    design('mood', ['martial', 'tension+'], -0.5),
    design('inflation', ['defence+', 'debt+'], 0.5),
    design('gain.fiscal', ['administration'], 0.4),
    design('gain.fiscal', ['state.split+'], -0.3),

    evidence('freedom', ['in.democratic'], -1.1, 'bjornskov'),
    design('freedom', ['martial'], -0.4),
    design('freedom', ['tension+', 'state.rule+'], -0.8),
    design('freedom', ['approval+', 'in.shared'], 0.5),
    design('freedom', ['state.handover+'], 0.8),
    design('gain.press', ['freedom-'], -0.8),
    design('gain.press', ['censorship', 'information-'], -0.5),

    evidence('courts', [], -0.5, 'bennett'),
    design('courts', ['in.democratic'], -0.4),
    design('courts', ['martial'], -0.3),
    design('courts', ['in.shared'], 0.3),

    evidence('army', ['in.arrears'], -2, 'leon'),
    design('army', ['defence+'], 0.8),
    evidence('army', ['tension+'], -0.8, 'johnson'),
    design('army', ['state.split+'], -0.6),
    design('army', ['growth'], 0.3),

    // Emergency rule quiets the streets only where it can be enforced.
    design('tension', ['martial', 'administration-'], 1.2),
    design('tension', ['martial', 'administration+'], -0.8),
    design('tension', ['martial', 'union+'], 0.5),
    design('tension', ['in.democratic'], 0.35),
    design('tension', ['growth-'], 0.4),
    design('tension', ['state.handover+'], -0.5),
    design('gain.protest', ['martial', 'administration+'], -1),
    design('gain.protest', ['martial', 'administration-'], 0.8),
    design('gain.protest', ['growth-', 'union+'], 0.5),
    design('gain.protest', ['state.split+'], 0.4),
    design('approval', ['in.democratic'], -0.4),
    design('approval', ['martial', 'tension+'], -0.5),
    design('approval', ['state.handover+'], 0.4),

    evidence('group.army', ['in.arrears'], -3, 'bove'),
    design('group.army', ['defence+'], 0.6),
    design('group.army', ['state.handover+'], -0.7),
    evidence('group.army', ['tension+', 'martial'], 0.3, 'svolik'),
    design('group.police', ['martial'], 0.3),
    design('group.intel', ['state.rule'], 0.6),
    design('group.business', ['martial', 'administration+'], 0.3),
    design('group.business', ['state.split+'], -0.4),
    design('group.labor', [], -0.2),
    design('group.labor', ['martial', 'union+'], -0.6),
    design('group.opposition', ['in.democratic'], -0.6),
    design('group.opposition', ['state.handover+'], 0.5),
    design('group.opposition', ['own.managed'], 0.3),
    design('group.citizens', ['in.democratic'], -0.4),
    design('group.citizens', ['state.handover+'], 0.3),
    design('group.citizens', ['corruption+'], -0.4),
    design('group.press', ['in.democratic'], -0.4),
    design('group.local', [], -0.4),
  ],
  references: [
    { id: 'acemoglu', entry: 'Acemoglu, D., Naidu, S., Restrepo, P., & Robinson, J. A. (2019). Democracy does cause growth.', journal: 'Journal of Political Economy, 127', pages: '(1), 47–100.', doi: '10.1086/700936' },
    { id: 'bennett', entry: 'Bennett, D. L., Bjørnskov, C., & Gohmann, S. F. (2021). Coups, regime transitions, and institutional consequences.', journal: 'Journal of Comparative Economics, 49', pages: '(2), 627–643.', doi: '10.1016/j.jce.2020.05.008' },
    { id: 'bjornskov', entry: 'Bjørnskov, C., Freytag, A., & Gutmann, J. (2022). Coups and the dynamics of media freedom.', journal: 'Economic Modelling, 116', pages: ', 106025.', doi: '10.1016/j.econmod.2022.106025' },
    { id: 'bove', entry: 'Bove, V., & Nisticò, R. (2014). Military in politics and budgetary allocations.', journal: 'Journal of Comparative Economics, 42', pages: '(4), 1065–1078.', doi: '10.1016/j.jce.2014.02.002' },
    { id: 'geddes', entry: 'Geddes, B., Frantz, E., & Wright, J. G. (2014). Military rule.', journal: 'Annual Review of Political Science, 17', pages: '(1), 147–162.', doi: '10.1146/annurev-polisci-032211-213418' },
    { id: 'johnson', entry: 'Johnson, J., & Thyne, C. L. (2018). Squeaky wheels and troop loyalty: How domestic protests influence coups d’état, 1951–2005.', journal: 'Journal of Conflict Resolution, 62', pages: '(3), 597–625.', doi: '10.1177/0022002716654742' },
    { id: 'kim', entry: 'Kim, N. K., & Kroeger, A. M. (2018). Regime and leader instability under two forms of military rule.', journal: 'Comparative Political Studies, 51', pages: '(1), 3–37.', doi: '10.1177/0010414016688009' },
    { id: 'leon', entry: 'Leon, G. (2014). Loyalty for sale? Military spending and coups d’etat.', journal: 'Public Choice, 159', pages: '(3–4), 363–383.', doi: '10.1007/s11127-013-0124-4' },
    { id: 'marinov', entry: 'Marinov, N., & Goemans, H. (2014). Coups and democracy.', journal: 'British Journal of Political Science, 44', pages: '(4), 799–825.', doi: '10.1017/S0007123413000264' },
    { id: 'svolik', entry: 'Svolik, M. W. (2013). Contracting on violence: The moral hazard in authoritarian repression and military intervention in politics.', journal: 'Journal of Conflict Resolution, 57', pages: '(5), 765–794.', doi: '10.1177/0022002712449327' },
    // Read for scale, limits and the reaction abroad (core/international/coup.ts)
    { id: 'davenport', background: true, entry: 'Davenport, C. (2007). State repression and the tyrannical peace.', journal: 'Journal of Peace Research, 44', pages: '(4), 485–504.', doi: '10.1177/0022343307078940' },
    { id: 'breakdown', background: true, entry: 'Geddes, B., Wright, J., & Frantz, E. (2014). Autocratic breakdown and regime transitions: A new data set.', journal: 'Perspectives on Politics, 12', pages: '(2), 313–331.', doi: '10.1017/S1537592714000851' },
    { id: 'masaki', background: true, entry: 'Masaki, T. (2016). Coups d’état and foreign aid.', journal: 'World Development, 79', pages: ', 51–68.', doi: '10.1016/j.worlddev.2015.11.004' },
    { id: 'meyersson', background: true, entry: 'Meyersson, E. (2016).', journal: 'Political man on horseback: Coups and development', pages: ' [Unpublished manuscript]. Stockholm Institute for Transition Economics, Stockholm School of Economics.', url: 'https://www.hhs.se/contentassets/5f04e6ceade84bf882ec6bf118022f7c/meyersson_coups_development.pdf' },
    { id: 'thyne', background: true, entry: 'Thyne, C., Powell, J., Parrott, S., & VanMeter, E. (2018). Even generals need friends: How domestic and international reactions to coups influence regime survival.', journal: 'Journal of Conflict Resolution, 62', pages: '(7), 1406–1432.', doi: '10.1177/0022002716685611' },
    { id: 'digest', background: true, entry: 'War Prevention Initiative. (2016, April 4). How domestic protests influence coups.', journal: 'Peace Science Digest, 1', pages: '(5).', url: 'https://warpreventioninitiative.org/domestic-protests-influence-coups/' },
  ],
}
