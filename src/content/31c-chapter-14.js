/* Chapitre 14 (sécurisation) : secrets et comptes de service. Mécanique commune : docs/CHANTIERS.md, contenu : 28c-chantier-14.js. */
(function (g) {
'use strict';
const SIM = g.SIM;
SIM.CHAPTERS_EXT = SIM.CHAPTERS_EXT || [];
SIM.CHAPTERS_EXT.push({ n: 14, id: 'secrets', title: 'Secrets et comptes de service', kicker: 'Sécurisation',
  story: 'Un seul mot de passe Administrateur pour tous les postes, une sauvegarde lancée avec un compte humain : le premier vol de mot de passe ouvre tout. Tu mets en place Windows LAPS et un compte de service géré, puis tu dépannes ce que tu viens de construire.',
  learn: ['Windows LAPS : schéma, droits sur l’OU, GPO, rotation, et ce qui le distingue de l’ancien LAPS', 'Lire n’est pas déchiffrer : droit de lecture et déchiffreur autorisé', 'gMSA : clé racine KDS, serveurs autorisés, ticket du compte ordinateur', 'Tâche planifiée au moindre privilège : opérateur de sauvegarde, script protégé, codes de robocopy'],
  devices: [], sites: [], world: 'ch14', setup: 'laps_mise_en_place', need: 5, examParts: 1 });
SIM.CHAPTER_RULES.prefix.laps_ = 14; SIM.CHAPTER_RULES.prefix.gmsa_ = 14;
})(typeof globalThis !== 'undefined' ? globalThis : window);
