/* ============================================================================
   Chapitres de sécurisation (12 à 17) : après la campagne d'origine. Mécanique commune : docs/CHANTIERS.md.
   Chaque chapitre ouvre par sa mission de mise en place (`setup`), puis tire ses pannes, posées sur le monde de
   référence que la mise en place construit (`world`). Pilote : le chapitre 13 seul, les autres sont à venir.
   Ses pannes lui sont rattachées par préfixe d'identifiant (CHAPTER_RULES.prefix), pas par le calcul des équipements :
   elles touchent des machines déjà au programme du chapitre 2 et n'ont pas à tomber dans les chapitres 1 à 11.
   ============================================================================ */
(function (g) {
'use strict';
const SIM = g.SIM;
SIM.CHAPTERS_EXT = SIM.CHAPTERS_EXT || [];
SIM.CHAPTERS_EXT.push({ n: 13, id: 'privilege', title: 'Le moindre privilège', kicker: 'Sécurisation · pilote', pilot: true,
  story: 'L’audit est tombé : trop de comptes peuvent tout faire. Tu construis d’abord le moindre privilège dans toulouse.local (comptes d’administration séparés, délégation, quota de jonction, PSO), puis tu dépannes ce que tu viens de construire.',
  learn: ['Comptes d’administration séparés et groupes globaux par niveau de support', 'Jonction au domaine : ms-DS-MachineAccountQuota, redircmp, délégation sur une OU', 'Stratégies de mot de passe affinées (PSO) : à qui elles s’appliquent, laquelle gagne', 'Prouver un droit par un cahier de tests en runas, jamais depuis le contrôleur'],
  devices: [], sites: [], world: 'ch13', setup: 'priv_mise_en_place', need: 3, examParts: 1 });
SIM.CHAPTER_RULES.prefix.priv_ = 13;
})(typeof globalThis !== 'undefined' ? globalThis : window);
