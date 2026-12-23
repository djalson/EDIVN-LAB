/* ============================================================================
   Chapitre 13 : le moindre privilège. Mécanique commune : docs/CHANTIERS.md.

   1. SIM.WORLDS.ch13 : le MONDE DE RÉFÉRENCE du chapitre, c'est-à-dire ce que la mise en place doit construire.
      Ce sont des étapes (comme une injection) appliquées au monde sain : le monde sain lui-même ne change pas.
   2. priv_mise_en_place : la MISSION DE MISE EN PLACE (kind « setup »). Son injection pose le point de départ, ses
      sondes sont les objectifs (tous en échec au départ), sa correction de référence est la construction.
   3. priv_* : les PANNES du chapitre. `base: 'ch13'` : chacune est injectée dans le monde de référence (F.instantiate
      ajoute la construction devant l'injection), jamais dans le monde du joueur.
   `track: 'securisation'` : ces missions restent hors des tirages du bac à sable, de l'astreinte, des événements et
   des examens des chapitres 1 à 11 (SIM.mainDraw). Un formateur peut toujours les choisir par « Panne précise ».
   Origine : comptes rendus HARDEN-TP1 (26/11) et TP3 (04/12) de l’auteur. Les sorties nouvelles sont dans docs/A-VERIFIER.md.
   ============================================================================ */
(function (g) {
'use strict';
const SIM = g.SIM; const add = f => SIM.faults.push(f);
SIM.WORLDS = SIM.WORLDS || {};
const ROOT = 'DC=toulouse,DC=local';
const AD = 'SRV-DC1.win.ad';
const OU_ADM = 'OU=ADMINISTRATION,' + ROOT, OU_PROV = 'OU=PROVISIONNING,' + ROOT, OU_IT = 'OU=Informatique,OU=Utilisateurs,' + ROOT, OU_GRP = 'OU=Groupes,' + ROOT;
const DOM = 'toulouse.local';
const tk = (from, subject, body) => ({ from, subject, body, site: 'toulouse' });
const pso = (name, precedence, o, appliesTo) => Object.assign({ name, precedence, minPwdLen: 8, complexity: true, maxPwdAgeDays: 90, minPwdAgeDays: 1, history: 24, lockoutThreshold: 5, lockoutDurationMin: 30, lockoutWindowMin: 30, appliesTo }, o);

/* ------------------------------------------------------------------ point de départ (avant la mise en place) */
/* Les deux techniciens ont déjà leur compte, sans droit particulier. Le compte de service de sauvegarde et sa PSO existent
   depuis l'installation précédente (précédence 20 : un choix latent, sans effet tant que le compte ne reçoit qu'une PSO). */
const START = [
  { do: 'push', path: AD + '.users', item: { sam: 's.roux', name: 'Sarah Roux', ou: OU_IT, enabled: true, pwd: 'Roux#Supp0rt1', pwdSetDays: 12 } },
  { do: 'push', path: AD + '.users', item: { sam: 'y.mercier', name: 'Yanis Mercier', ou: OU_IT, enabled: true, pwd: 'Mercier#Supp0rt2', pwdSetDays: 9 } },
  { do: 'push', path: AD + '.users', item: { sam: 'svc-sauvegarde', name: 'Compte de service sauvegarde des serveurs', ou: 'CN=Users,' + ROOT, enabled: true, pwd: 'Svc-Sauvegarde#2025-Longue', pwdSetDays: 120 } },
  { do: 'push', path: AD + '.groups', item: { name: 'GG_Comptes_Service', scope: 'Global', ou: OU_GRP, members: ['svc-sauvegarde'] } },
  { do: 'set', path: AD + '.psos', value: [pso('PSO-Services', 20, { minPwdLen: 20, maxPwdAgeDays: 365, lockoutThreshold: 0 }, ['GG_Comptes_Service'])] }
];
/* ------------------------------------------------------------------ construction de référence (ce que la mise en place demande) */
const BUILD = [
  { do: 'push', path: AD + '.ous', item: { dn: OU_ADM, block: false } },
  { do: 'push', path: AD + '.ous', item: { dn: OU_PROV, block: false } },
  { do: 'push', path: AD + '.users', item: { sam: 'adm-tssr', name: 'adm-tssr', ou: OU_ADM, enabled: true, pwd: 'Adm-Tssr#2026-Separe', pwdSetDays: 0 } },
  { do: 'push', path: AD + '.groups', item: { name: 'GG_IT_Support_1', scope: 'Global', ou: OU_GRP, members: ['s.roux'] } },
  { do: 'push', path: AD + '.groups', item: { name: 'GG_IT_Support_2', scope: 'Global', ou: OU_GRP, members: ['y.mercier'] } },
  { do: 'push', path: AD + '.groups', item: { name: 'GG_IT_Admin', scope: 'Global', ou: OU_GRP, members: ['adm-tssr'] } },
  { do: 'push', path: AD + '.groups[name=Admins du domaine].members', item: 'adm-tssr' },
  { do: 'set', path: AD + '.machineQuota', value: 0 },
  { do: 'set', path: AD + '.computersContainer', value: OU_PROV },
  { do: 'set', path: AD + '.aces', value: [{ dn: OU_PROV, who: 'GG_IT_Support_2', right: 'createComputer' }] },
  { do: 'push', path: AD + '.psos', item: pso('PSO-Admins', 10, { minPwdLen: 15, maxPwdAgeDays: 90, lockoutThreshold: 5 }, ['GG_IT_Admin']) }
];
SIM.WORLDS.ch13 = { ch: 13, title: 'Le moindre privilège : délégation, quota, redircmp, PSO', steps: START.concat(BUILD) };

const SEC = 'securisation';
/* les mots de passe des deux techniciens sont dans la fiche Identifiants (SIM.vaultFor) : une seule source, rien à recopier depuis le ticket */
const PWD = 'Leurs mots de passe sont dans Identifiants, onglet Utilisateurs.';
const PWD1 = 'Son mot de passe est dans Identifiants, onglet Utilisateurs.';
const joinTest = 'depuis PC-ADM, ouvre une console en tant que le technicien (runas /user:TOULOUSE\\<compte> powershell) et crée un compte ordinateur de test (New-ADComputer -Name <nom>)';

/* ======================= MISSION DE MISE EN PLACE ======================= */
add({ id: 'priv_mise_en_place', kind: 'setup', track: SEC, level: 2, par: 2400, okDanger: [{ id: 'ad-priv', match: ' : adm-tssr' }], title: 'Mise en place : comptes séparés, délégation, quota, redircmp, PSO', skills: ['ad-ou', 'agdlp', 'gpo-compte', 'diag'],
  ticket: tk('Responsable informatique', 'Chantier : le moindre privilège dans toulouse.local',
    'Bonjour, suite à l’audit, on applique le moindre privilège. Voici le cahier des charges :\n' +
    '1. Deux OU à la racine du domaine : ADMINISTRATION (comptes d’administration) et PROVISIONNING (postes fraîchement joints).\n' +
    '2. Trois groupes globaux dans l’OU Groupes : GG_IT_Support_1 (Sarah Roux, s.roux), GG_IT_Support_2 (Yanis Mercier, y.mercier) et GG_IT_Admin.\n' +
    '3. Un compte d’administration séparé, adm-tssr, rangé dans ADMINISTRATION, membre de GG_IT_Admin et des Admins du domaine.\n' +
    '4. Plus personne ne joint de poste « grâce au quota » : ms-DS-MachineAccountQuota à 0.\n' +
    '5. Les postes joints arrivent dans PROVISIONNING (redircmp), et seul le support niveau 2 peut y créer des comptes ordinateur (délégation).\n' +
    '6. Une PSO « PSO-Admins » pour GG_IT_Admin : 15 caractères minimum.\n' +
    'Tu valides avec le cahier de tests, depuis PC-ADM et jamais sur le contrôleur : le support 2 crée un compte ordinateur, le support 1 se le voit refuser.'),
  cause: 'Mission de mise en place : rien n’était cassé, le domaine n’appliquait pas encore le moindre privilège (quota par défaut de 10, postes dans CN=Computers, aucun compte d’administration séparé, aucune PSO pour les administrateurs).',
  solution: 'OU ADMINISTRATION et PROVISIONNING ; groupes globaux GG_IT_Support_1, GG_IT_Support_2, GG_IT_Admin ; compte adm-tssr ; Set-ADDomain -Identity toulouse.local -Replace @{"ms-DS-MachineAccountQuota"="0"} ; redircmp "OU=PROVISIONNING,DC=toulouse,DC=local" ; dsacls "OU=PROVISIONNING,DC=toulouse,DC=local" /G "TOULOUSE\\GG_IT_Support_2:CC;computer" ; New-ADFineGrainedPasswordPolicy PSO-Admins puis Add-ADFineGrainedPasswordPolicySubject ; cahier de tests en runas depuis PC-ADM. À la souris : Éditeur d’attributs du domaine pour le quota, assistant Délégation de contrôle sur PROVISIONNING, Centre d’administration Active Directory pour la PSO ; seul redircmp n’a pas de fenêtre.',
  hints: ['Commence par la structure (OU, groupes, comptes) dans Utilisateurs et ordinateurs Active Directory, puis règle le domaine. Affichage > Fonctionnalités avancées montre les onglets Sécurité et Éditeur d’attributs.', 'Le quota se règle dans l’Éditeur d’attributs du domaine ou avec Set-ADDomain -Replace, la délégation avec l’assistant Délégation de contrôle ou dsacls (droit CC;computer), la PSO dans le Centre d’administration Active Directory ou avec New-ADFineGrainedPasswordPolicy. Le conteneur des postes n’a pas de fenêtre : c’est redircmp, en ligne de commande.', 'Vérifie chaque point : Get-ADObject sur la racine du domaine (ms-DS-MachineAccountQuota), dsacls sur PROVISIONNING, Get-ADUserResultantPasswordPolicy -Identity adm-tssr, puis le cahier de tests en runas.'],
  inject: START,
  probes: [
    { t: 'adobj', kind: 'ou', dn: OU_ADM, label: 'OU ADMINISTRATION créée à la racine du domaine' },
    { t: 'adobj', kind: 'ou', dn: OU_PROV, label: 'OU PROVISIONNING créée à la racine du domaine' },
    { t: 'adobj', kind: 'group', name: 'GG_IT_Support_1', scope: 'Global', label: 'Groupe global GG_IT_Support_1' },
    { t: 'adobj', kind: 'group', name: 'GG_IT_Support_2', scope: 'Global', label: 'Groupe global GG_IT_Support_2' },
    { t: 'adobj', kind: 'group', name: 'GG_IT_Admin', scope: 'Global', label: 'Groupe global GG_IT_Admin' },
    { t: 'adobj', kind: 'user', name: 's.roux', memberOf: ['GG_IT_Support_1'], label: 'Sarah Roux membre de GG_IT_Support_1' },
    { t: 'adobj', kind: 'user', name: 'y.mercier', memberOf: ['GG_IT_Support_2'], label: 'Yanis Mercier membre de GG_IT_Support_2' },
    { t: 'adobj', kind: 'user', name: 'adm-tssr', ou: OU_ADM, memberOf: ['GG_IT_Admin', 'Admins du domaine'], label: 'Compte adm-tssr dans ADMINISTRATION, membre de GG_IT_Admin et des Admins du domaine' },
    { t: 'join', user: 's.roux', not: true, label: 'Le support 1 ne peut plus joindre de poste (quota à 0)' },
    { t: 'cmpcontainer', dn: OU_PROV, label: 'Les postes joints arrivent dans PROVISIONNING (redircmp)' },
    { t: 'join', user: 'y.mercier', via: 'delegation', label: 'Le support 2 joint les postes grâce à la délégation sur PROVISIONNING' },
    { t: 'pso', user: 'adm-tssr', expect: 'PSO-Admins', minLen: 15, label: 'PSO-Admins s’applique à adm-tssr (15 caractères minimum)' }
  ],
  /* un quota relevé ferait passer le support 2 sans délégation : la délégation est la racine de la mise en place */
  roots: [{ probe: { t: 'join', user: 'y.mercier', via: 'delegation' } }, { path: AD + '.machineQuota', eq: 0 }],
  fix: BUILD,
  verify: ['joinright:PC-ADM:y.mercier', 'joinright:PC-ADM:s.roux'], verifyAll: true,
  /* commandes affichées au débrief de la mise en place */
  checks: ['Get-ADObject -Identity "' + ROOT + '" -Properties ms-DS-MachineAccountQuota', 'dsacls "' + OU_PROV + '"', 'Get-ADUserResultantPasswordPolicy -Identity adm-tssr', 'runas /user:TOULOUSE\\y.mercier powershell, puis New-ADComputer -Name PC-TEST-N2', 'Get-ADComputer -Identity PC-TEST-N2 (le DistinguishedName montre OU=PROVISIONNING)'],
  verifyText: 'Cahier de tests : ' + joinTest + ', une fois avec y.mercier (accepté), une fois avec s.roux (refusé). ' + PWD,
  traps: ['Tester sur le contrôleur de domaine avec ton compte d’administrateur ne prouve rien : c’est le droit du technicien qu’on vérifie.', 'Mettre le quota à 0 sans déléguer la jonction au support 2 bloque aussi le support 2.', 'Déléguer sur l’OU métier (Postes) au lieu de PROVISIONNING : avec redircmp, les postes joints n’y arrivent jamais.'],
  optimal: ['Créer les OU, les groupes et adm-tssr', 'Quota à 0 (Set-ADDomain -Replace)', 'redircmp vers PROVISIONNING', 'dsacls : CC;computer pour GG_IT_Support_2 sur PROVISIONNING', 'PSO-Admins appliquée à GG_IT_Admin', 'Cahier de tests en runas depuis PC-ADM'] });

/* ======================= PANNES DU CHAPITRE (monde de référence ch13) ======================= */
add({ id: 'priv_join_n2', base: 'ch13', track: SEC, level: 3, title: 'Jonction refusée au support 2 : délégation posée sur l’OU métier', skills: ['ad-ou', 'diag'],
  ticket: tk('Yanis Mercier (support N2)', 'Je ne peux plus joindre de poste au domaine',
    'Bonjour, depuis la reprise de la délégation hier, chaque jonction de poste échoue : Windows me répond que j’ai dépassé le nombre maximal de comptes d’ordinateur que je peux créer dans ce domaine. Je n’en ai pourtant créé aucun cette semaine. J’ai trois postes neufs à livrer.'),
  cause: 'La délégation « créer des objets ordinateur » de GG_IT_Support_2 a été posée sur l’OU métier Postes, alors que redircmp envoie les postes joints dans PROVISIONNING. Sans droit sur PROVISIONNING, la jonction retombe sur le quota, qui vaut 0 : refus.',
  solution: 'Déléguer le droit CC;computer à GG_IT_Support_2 sur l’OU PROVISIONNING (dsacls "OU=PROVISIONNING,DC=toulouse,DC=local" /G "TOULOUSE\\GG_IT_Support_2:CC;computer"), sans toucher au quota ni à redircmp, puis rejouer le cahier de tests.',
  hints: ['Le message parle de quota, mais Yanis n’a pas créé de compte : la question est plutôt « par quel droit est-il censé joindre ? ».', 'Une jonction crée le compte du poste dans le conteneur par défaut des ordinateurs (redircmp). Le droit délégué est-il posé sur ce conteneur-là ?', 'Comparez dsacls "OU=PROVISIONNING,DC=toulouse,DC=local" et dsacls "OU=Postes,DC=toulouse,DC=local", puis déléguez CC;computer sur PROVISIONNING (l’assistant Délégation de contrôle de l’OU fait la même chose à la souris).'],
  inject: [{ do: 'set', path: AD + '.aces', value: [{ dn: 'OU=Postes,' + ROOT, who: 'GG_IT_Support_2', right: 'createComputer' }] }],
  probes: [{ t: 'join', user: 'y.mercier' }],
  roots: [{ probe: { t: 'join', user: 'y.mercier', via: 'delegation' } }, { probe: { t: 'cmpcontainer', dn: OU_PROV } }, { path: AD + '.machineQuota', eq: 0 }],
  fix: [{ do: 'push', path: AD + '.aces', item: { dn: OU_PROV, who: 'GG_IT_Support_2', right: 'createComputer' } }],
  workarounds: { quota: [{ do: 'set', path: AD + '.machineQuota', value: 10 }], redircmp: [{ do: 'set', path: AD + '.computersContainer', value: 'OU=Postes,' + ROOT }] },
  verify: ['joinright:PC-ADM:y.mercier'],
  verifyText: 'Cahier de tests : ' + joinTest + ' avec y.mercier. ' + PWD1,
  traps: ['Remonter le quota à 10 « répare » Yanis mais rend la jonction à tout le domaine : c’est exactement ce que le chantier avait fermé.', 'Rediriger les postes (redircmp) vers l’OU Postes contourne PROVISIONNING : les postes reçoivent les GPO métier avant d’être préparés.', 'Ajouter Yanis aux Admins du domaine pour joindre des postes : le contraire du moindre privilège.'],
  optimal: ['Lire le message exact : quota dépassé', 'Vérifier le conteneur par défaut des ordinateurs (redircmp)', 'dsacls sur PROVISIONNING : aucun droit pour GG_IT_Support_2', 'Déléguer CC;computer sur PROVISIONNING', 'Cahier de tests en runas depuis PC-ADM'] });

add({ id: 'priv_quota_n1', base: 'ch13', track: SEC, level: 2, title: 'Le support 1 joint des postes : quota revenu à 10', skills: ['ad-ou', 'diag'],
  ticket: tk('Responsable sécurité', 'Audit : un technicien N1 a créé un compte ordinateur',
    'Bonjour, l’audit de cette nuit remonte un compte ordinateur PC-TEST-N1 créé par Sarah Roux (support niveau 1) dans PROVISIONNING. Le support 1 n’est pas censé joindre de postes. Pouvez-vous fermer cette porte et vérifier qu’elle l’est ?'),
  cause: 'L’attribut ms-DS-MachineAccountQuota du domaine est revenu à sa valeur par défaut, 10 : tout utilisateur authentifié peut de nouveau créer jusqu’à 10 comptes ordinateur, sans aucune délégation.',
  solution: 'Remettre le quota à 0 : Set-ADDomain -Identity toulouse.local -Replace @{"ms-DS-MachineAccountQuota"="0"}. Puis vérifier avec Get-ADObject sur la racine du domaine et rejouer le cahier de tests avec s.roux (refus attendu). Supprimer le compte PC-TEST-N1 relève de la suite de l’audit.',
  hints: ['Sarah n’a aucun droit délégué : par quel mécanisme un simple utilisateur peut-il créer un compte ordinateur ?', 'Regardez l’attribut ms-DS-MachineAccountQuota de la racine du domaine (Get-ADObject … -Properties ms-DS-MachineAccountQuota).', 'Remettez-le à 0 (Éditeur d’attributs du domaine, ou Set-ADDomain -Replace), puis refaites le test en runas avec s.roux.'],
  inject: [{ do: 'set', path: AD + '.machineQuota', value: 10 }, { do: 'push', path: AD + '.computers', item: { name: 'PC-TEST-N1', ou: OU_PROV, enabled: true, creator: 's.roux' } }],
  probes: [{ t: 'join', user: 's.roux', not: true }, { t: 'join', user: 'y.mercier' }],
  roots: [{ path: AD + '.machineQuota', eq: 0 }],
  fix: [{ do: 'set', path: AD + '.machineQuota', value: 0 }],
  verify: ['joinright:PC-ADM:s.roux'],
  verifyText: 'Cahier de tests : ' + joinTest + ' avec s.roux : la création doit être refusée. ' + PWD1,
  traps: ['Supprimer PC-TEST-N1 ne ferme rien : Sarah pourrait en recréer neuf autres.', 'Retirer des droits à GG_IT_Support_1 ne sert à rien : le quota ne passe par aucun groupe, il vaut pour tous les utilisateurs authentifiés.'],
  optimal: ['Constater que s.roux n’a aucune délégation', 'Lire ms-DS-MachineAccountQuota (Get-ADObject)', 'Le remettre à 0 (Set-ADDomain -Replace)', 'Cahier de tests en runas avec s.roux : refus'] });

add({ id: 'priv_pso_dl', base: 'ch13', track: SEC, level: 3, title: 'PSO sans effet : appliquée à un groupe de domaine local', skills: ['gpo-compte', 'agdlp', 'diag'],
  ticket: tk('Admin TSSR', 'La PSO des admins ne s’applique pas',
    'Bonjour, pendant la réorganisation des groupes, la PSO-Admins a été rattachée au nouveau groupe DL_IT_Admin (qui contient GG_IT_Admin). Ce matin, en changeant le mot de passe de adm-tssr, un mot de passe de 10 caractères a été accepté. La PSO exige 15 caractères. Pourquoi ne s’applique-t-elle plus ?'),
  cause: 'Une PSO ne s’applique qu’aux utilisateurs et aux groupes GLOBAUX. Rattachée au groupe de domaine local DL_IT_Admin, elle ne s’applique à personne : adm-tssr retombe sur la stratégie du domaine (8 caractères).',
  solution: 'Rattacher la PSO au groupe global : Add-ADFineGrainedPasswordPolicySubject -Identity PSO-Admins -Subjects GG_IT_Admin, puis vérifier avec Get-ADUserResultantPasswordPolicy -Identity adm-tssr.',
  hints: ['La PSO existe toujours et ses réglages n’ont pas changé : regardez à qui elle s’applique.', 'Une PSO ne vise que des utilisateurs ou des groupes d’une étendue précise. Quelle est l’étendue de DL_IT_Admin ?', 'Get-ADUserResultantPasswordPolicy -Identity adm-tssr ne renvoie rien : rattachez la PSO à GG_IT_Admin (Add-ADFineGrainedPasswordPolicySubject, ou Centre d’administration Active Directory > System > Password Settings Container).'],
  inject: [{ do: 'push', path: AD + '.groups', item: { name: 'DL_IT_Admin', scope: 'DomainLocal', ou: OU_GRP, members: ['GG_IT_Admin'] } }, { do: 'set', path: AD + '.psos[name=PSO-Admins].appliesTo', value: ['DL_IT_Admin'] }],
  probes: [{ t: 'pso', user: 'adm-tssr', expect: 'PSO-Admins', minLen: 15 }],
  /* la PSO doit viser le groupe GLOBAL : l'appliquer au seul compte adm-tssr ne protège pas les prochains membres de GG_IT_Admin (contournement) */
  roots: [{ probe: { t: 'pso', user: 'adm-tssr', expect: 'PSO-Admins' } }, { path: AD + '.psos[name=PSO-Admins].appliesTo', has: 'GG_IT_Admin' }],
  fix: [{ do: 'push', path: AD + '.psos[name=PSO-Admins].appliesTo', item: 'GG_IT_Admin' }],
  fixes: { remplace: [{ do: 'set', path: AD + '.psos[name=PSO-Admins].appliesTo', value: ['GG_IT_Admin'] }] },
  workarounds: { compte: [{ do: 'push', path: AD + '.psos[name=PSO-Admins].appliesTo', item: 'adm-tssr' }] },
  verify: ['pso:*:adm-tssr'],
  verifyText: 'Constate la stratégie effective de adm-tssr : Get-ADUserResultantPasswordPolicy -Identity adm-tssr doit renvoyer PSO-Admins (ou, dans le Centre d’administration Active Directory, « Afficher les paramètres de mot de passe résultants » sur le compte).',
  traps: ['Monter la longueur minimale de la stratégie du domaine à 15 l’impose à tous les utilisateurs.', 'Ajouter adm-tssr lui-même comme sujet de la PSO règle son cas, mais pas celui des prochains membres de GG_IT_Admin.'],
  optimal: ['Get-ADUserResultantPasswordPolicy -Identity adm-tssr : rien', 'Get-ADFineGrainedPasswordPolicy PSO-Admins : AppliesTo = DL_IT_Admin', 'Constater l’étendue DomainLocal du groupe', 'Rattacher la PSO à GG_IT_Admin', 'Revérifier la PSO résultante'] });

add({ id: 'priv_pso_prec', base: 'ch13', track: SEC, level: 3, title: 'Mauvaise PSO gagnante : la précédence', skills: ['gpo-compte', 'ad-compte', 'diag'],
  ticket: tk('Admin TSSR', 'La sauvegarde de nuit a échoué : mot de passe expiré',
    'Bonjour, depuis qu’on a ajouté svc-sauvegarde au groupe GG_IT_Admin (il en a besoin pour sauvegarder les serveurs), son mot de passe est expiré et la sauvegarde de nuit échoue. Ce compte doit suivre la PSO-Services : un changement par an, pas tous les 3 mois. On ne veut pas le retirer du groupe.'),
  cause: 'svc-sauvegarde reçoit maintenant deux PSO par ses groupes : PSO-Services (précédence 20) et PSO-Admins (précédence 10). La plus petite précédence gagne : PSO-Admins s’applique, avec 90 jours d’âge maximal, et le mot de passe posé il y a 120 jours a expiré.',
  solution: 'Donner à PSO-Services une précédence plus petite que celle de PSO-Admins (Set-ADFineGrainedPasswordPolicy -Identity PSO-Services -Precedence 5), ou appliquer PSO-Services directement au compte (une PSO appliquée à l’utilisateur l’emporte sur celles de ses groupes). Vérifier avec Get-ADUserResultantPasswordPolicy.',
  hints: ['Le compte est dans deux groupes qui portent chacun une PSO. Une seule s’applique : laquelle ?', 'Get-ADUserResultantPasswordPolicy -Identity svc-sauvegarde, puis comparez la précédence des deux PSO (Get-ADFineGrainedPasswordPolicy -Filter *).', 'La plus petite précédence gagne : passez PSO-Services sous 10 (Set-ADFineGrainedPasswordPolicy -Precedence, ou la case Priorité dans le Centre d’administration Active Directory), ou appliquez-la directement au compte.'],
  inject: [{ do: 'push', path: AD + '.groups[name=GG_IT_Admin].members', item: 'svc-sauvegarde' }],
  probes: [{ t: 'pso', user: 'svc-sauvegarde', expect: 'PSO-Services' }, { t: 'pwdok', user: 'svc-sauvegarde' }],
  /* retirer le compte de GG_IT_Admin rend PSO-Services gagnante, mais la demande l'exclut : contournement */
  roots: [{ probe: { t: 'pso', user: 'svc-sauvegarde', expect: 'PSO-Services' } }, { path: AD + '.groups[name=GG_IT_Admin].members', has: 'svc-sauvegarde' }],
  fix: [{ do: 'set', path: AD + '.psos[name=PSO-Services].precedence', value: 5 }],
  fixes: { direct: [{ do: 'push', path: AD + '.psos[name=PSO-Services].appliesTo', item: 'svc-sauvegarde' }] },
  workarounds: { retrait: [{ do: 'set', path: AD + '.groups[name=GG_IT_Admin].members', value: ['adm-tssr'] }] },
  verify: ['pso:*:svc-sauvegarde'],
  verifyText: 'Constate la stratégie effective du compte : Get-ADUserResultantPasswordPolicy -Identity svc-sauvegarde doit renvoyer PSO-Services (ou, dans le Centre d’administration Active Directory, « Afficher les paramètres de mot de passe résultants » sur le compte).',
  traps: ['Cocher « Le mot de passe n’expire jamais » sur le compte de service masque le problème et sort le compte de toute politique.', 'Retirer svc-sauvegarde de GG_IT_Admin : la demande l’interdit, la sauvegarde a besoin de ces droits.', 'Monter la précédence de PSO-Admins au-dessus de 20 changerait la PSO de tous les comptes qui reçoivent les deux.'],
  optimal: ['Get-ADUserResultantPasswordPolicy -Identity svc-sauvegarde : PSO-Admins', 'Get-ADFineGrainedPasswordPolicy -Filter * : précédences 10 et 20', 'Passer PSO-Services sous 10 (ou l’appliquer au compte)', 'Revérifier la PSO résultante'] });
})(typeof globalThis !== 'undefined' ? globalThis : window);
