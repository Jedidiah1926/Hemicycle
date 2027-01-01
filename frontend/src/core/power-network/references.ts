// Works behind the relations between power groups, in APA 7. Each supports the
// direction of a link only. The sizes are design values (docs/qa/POWER_NETWORK.md).
import type { Reference } from '../regime-field'
const ref = (id: string, entry: string, journal: string, pages: string, doi: string): Reference => ({ id, entry, journal, pages, doi })
export const references: Reference[] = [
  ref('coalition', 'Acemoglu, D., Egorov, G., & Sonin, K. (2008). Coalition formation in non-democracies.', 'The Review of Economic Studies, 75', '(4), 987–1009.', '10.1111/j.1467-937X.2008.00503.x'),
  ref('reciprocity', 'Axelrod, R., & Hamilton, W. D. (1981). The evolution of cooperation.', 'Science, 211', '(4489), 1390–1396.', '10.1126/science.7466396'),
  ref('negativity', 'Baumeister, R. F., Bratslavsky, E., Finkenauer, C., & Vohs, K. D. (2001). Bad is stronger than good.', 'Review of General Psychology, 5', '(4), 323–370.', '10.1037/1089-2680.5.4.323'),
  ref('capture', 'Besley, T., & Prat, A. (2006). Handcuffs for the grabbing hand? Media capture and government accountability.', 'American Economic Review, 96', '(3), 720–736.', '10.1257/aer.96.3.720'),
  ref('sharing', 'Boix, C., & Svolik, M. W. (2013). The foundations of limited authoritarian government: Institutions, commitment, and power-sharing in dictatorships.', 'The Journal of Politics, 75', '(2), 300–316.', '10.1017/S0022381613000029'),
  ref('balance', 'Cartwright, D., & Harary, F. (1956). Structural balance: A generalization of Heider’s theory.', 'Psychological Review, 63', '(5), 277–293.', '10.1037/h0046049'),
  ref('whistle', 'Dyck, A., Morse, A., & Zingales, L. (2010). Who blows the whistle on corporate fraud?', 'The Journal of Finance, 65', '(6), 2213–2253.', '10.1111/j.1540-6261.2010.01614.x'),
  ref('firms', 'Faccio, M. (2006). Politically connected firms.', 'American Economic Review, 96', '(1), 369–386.', '10.1257/000282806776157704'),
  ref('audits', 'Ferraz, C., & Finan, F. (2008). Exposing corrupt politicians: The effects of Brazil’s publicly released audits on electoral outcomes.', 'The Quarterly Journal of Economics, 123', '(2), 703–745.', '10.1162/qjec.2008.123.2.703'),
  ref('threshold', 'Granovetter, M. (1978). Threshold models of collective behavior.', 'American Journal of Sociology, 83', '(6), 1420–1443.', '10.1086/226707'),
  ref('clientelism', 'Hicken, A. (2011). Clientelism.', 'Annual Review of Political Science, 14', ', 289–310.', '10.1146/annurev.polisci.031908.220508'),
  ref('falsification', 'Kuran, T. (1991). Now out of never: The element of surprise in the East European revolution of 1989.', 'World Politics, 44', '(1), 7–48.', '10.2307/2010422'),
  ref('pivot', 'Shapley, L. S., & Shubik, M. (1954). A method for evaluating the distribution of power in a committee system.', 'American Political Science Review, 48', '(3), 787–792.', '10.2307/1951053'),
  ref('purges', 'Sudduth, J. K. (2017). Strategic logic of elite purges in dictatorships.', 'Comparative Political Studies, 50', '(13), 1768–1801.', '10.1177/0010414016688004'),
  ref('institutional', 'Thompson, D. F. (2018). Theories of institutional corruption.', 'Annual Review of Political Science, 21', ', 495–513.', '10.1146/annurev-polisci-120117-110316'),
  ref('threat', 'Walt, S. M. (1985). Alliance formation and the balance of world power.', 'International Security, 9', '(4), 3–43.', '10.2307/2538540'),
  ref('dilemma', 'Wintrobe, R. (1990). The tinpot and the totalitarian: An economic theory of dictatorship.', 'American Political Science Review, 84', '(3), 849–872.', '10.2307/1962769'),
  ref('patronage', 'Xu, G. (2018). The costs of patronage: Evidence from the British Empire.', 'American Economic Review, 108', '(11), 3170–3198.', '10.1257/aer.20171339'),
]
