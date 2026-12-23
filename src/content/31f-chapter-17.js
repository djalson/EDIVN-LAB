/* ============================================================================
   Chapitre 17 (parcours Sécurisation) : incidents de sécurité. Contenu : src/content/28f-chantier-17.js ; mécanique : docs/CHANTIERS.md.
   ============================================================================ */
(function (g) {
'use strict';
const SIM = g.SIM;
SIM.CHAPTERS_EXT = SIM.CHAPTERS_EXT || [];
SIM.CHAPTERS_EXT.push({ n: 17, id: 'incidents', title: 'Incidents de sécurité', kicker: 'Sécurisation',
  story: 'Tu fermes cinq portes connues. Puis les alertes arrivent : un partage oublié, une box sauvage, un intrus au milieu du réseau, des fichiers qui se chiffrent. À chaque fois, le même ordre : détecter, contenir, corriger, prouver.',
  learn: ['Réagir dans l’ordre : contenir avant de réparer, réparer avant de restaurer', 'DHCP snooping et inspection ARP sur un commutateur Cisco', 'Lire une empreinte SSH et reconnaître une interception', 'Remettre en sûreté un compte, un serveur et des fichiers après une intrusion'],
  devices: [], sites: [], world: 'ch17', setup: 'sec_mise_en_place', need: 7, examParts: 1 });
SIM.CHAPTERS_EXT.sort((a, b) => a.n - b.n);
SIM.CHAPTER_RULES.prefix.sec_ = 17;
})(typeof globalThis !== 'undefined' ? globalThis : window);
