/* ============================================================================
   Chapitre 15 (parcours Sécurisation) : voir et prouver. Contenu : src/content/28d-chantier-15.js ; mécanique : docs/CHANTIERS.md.
   ============================================================================ */
(function (g) {
'use strict';
const SIM = g.SIM;
SIM.CHAPTERS_EXT = SIM.CHAPTERS_EXT || [];
SIM.CHAPTERS_EXT.push({ n: 15, id: 'audit', title: 'Voir et prouver', kicker: 'Sécurisation',
  story: 'Qui a créé ce compte ? Qui a effacé ce journal ? Tu règles d’abord ce que le contrôleur écrit, combien de temps il le garde, et tu en envoies une copie sur un autre serveur. Puis tu dépannes une chaîne qui se tait sans prévenir.',
  learn: ['Stratégie d’audit avancée, ancienne stratégie d’audit, et laquelle gagne', 'Taille du journal Sécurité : combien de temps restent les preuves', 'Transfert d’événements Windows (WEF) : gestionnaire d’abonnements, collecteur, abonnement initié par la source', 'Lire un incident dans les journaux : 4625, 4720, 4728, 4732, 4740, 1102'],
  devices: [], sites: [], world: 'ch15', setup: 'audit_mise_en_place', need: 6, examParts: 1 });
SIM.CHAPTERS_EXT.sort((a, b) => a.n - b.n);
SIM.CHAPTER_RULES.prefix.audit_ = 15;
})(typeof globalThis !== 'undefined' ? globalThis : window);
