/* Chapitre 16 : déployer les postes (contenu : src/content/28e-chantier-16.js ; mécanique : docs/CHANTIERS.md). */
(function (g) {
'use strict';
const SIM = g.SIM;
SIM.CHAPTERS_EXT = SIM.CHAPTERS_EXT || [];
SIM.CHAPTERS_EXT.push({ n: 16, id: 'deploiement', title: 'Déployer les postes', kicker: 'Sécurisation',
  story: 'Trente postes neufs arrivent, et tout le monde s’installe encore à la clé USB. Tu montes un serveur de déploiement, tu amènes la demande du poste jusqu’à lui à travers les VLAN, et tu regardes Windows s’installer par le réseau. Puis tu dépannes, de l’écran noir du démarrage jusqu’au mot de passe oublié dans un fichier.',
  learn: ['Démarrage réseau (PXE) : adresse, serveur de démarrage, relais, et ce que disent les codes PXE-E16 et PXE-E18', 'Rôle WDS : images de démarrage et d’installation, groupes, pilotes, fichiers de réponses', 'Suivre un déploiement étape par étape : Windows PE, identifiants, image, jonction, journal NetSetup.LOG', 'Déployer sans exposer de mot de passe : variables, partage REMINST, CVE-2026-0386'],
  devices: [], extraDevices: ['SRV-WDS', 'PC-NEUF'], sites: [], world: 'ch16', setup: 'wds_mise_en_place', need: 6, examParts: 1 });
SIM.CHAPTERS_EXT.sort((a, b) => a.n - b.n);
SIM.CHAPTER_RULES.prefix.wds_ = 16;
})(typeof globalThis !== 'undefined' ? globalThis : window);
