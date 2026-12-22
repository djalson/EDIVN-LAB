/* Chapitre 12 : deux contrôleurs de domaine (contenu : src/content/28a-chantier-12.js ; mécanique : docs/CHANTIERS.md). */
(function (g) {
'use strict';
const SIM = g.SIM;
SIM.CHAPTERS_EXT = SIM.CHAPTERS_EXT || [];
SIM.CHAPTERS_EXT.push({ n: 12, id: 'deuxdc', title: 'Deux contrôleurs de domaine', kicker: 'Un annuaire, deux copies',
  story: 'Tout Toulouse dépend d’un seul contrôleur de domaine. Tu promeus SRV-DC3, tu croises les DNS, tu obtiens une réplication propre dans les deux sens, puis tu dépannes : un annuaire en deux copies, c’est deux fois plus d’endroits où chercher.',
  learn: ['Promouvoir un serveur membre en contrôleur supplémentaire, DNS compris', 'Réplication Active Directory : sens par sens, KCC, repadmin /replsummary, /syncall, /options', 'Lire un code d’erreur de réplication : 1398, 1722, 8457, 8524', 'Quel contrôleur authentifie quel poste, et sur lequel lire les journaux'],
  devices: [], extraDevices: ['SRV-DC3'], sites: [], world: 'ch12', setup: 'dc_mise_en_place', need: 4, examParts: 1 });
SIM.CHAPTER_RULES.prefix.dc_ = 12;
})(typeof globalThis !== 'undefined' ? globalThis : window);
