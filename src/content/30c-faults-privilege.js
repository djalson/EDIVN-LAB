/* ============================================================================
   Pannes — chapitre « Le moindre privilège » : délégation de contrôle, quota de jonction, conteneur des ordinateurs (redircmp),
   stratégies de mot de passe affinées (PSO), AdminSDHolder. Moteur : src/engine/36-ad-priv.js.
   Sources : TP1 « Sécurisation AD » (26/11/2026) de la formation, sauf adp_adminsdholder et adp_deleg_user (pannes classiques en entreprise).
   ============================================================================ */
(function (g) {
'use strict';
const SIM = g.SIM; const add = f => SIM.faults.push(f);
const DOM = 'toulouse.local';
const dn = ou => (ou ? 'OU=' + ou + ',' : '') + 'DC=toulouse,DC=local';
const AD = 'SRV-DC1.win.ad';
const tk = (from, subject, body) => ({ from, subject, body, site: 'toulouse' });
const NORA = 'Nora Petit (support informatique, niveau 2)', SAMIR = 'Samir Haddad (support informatique, niveau 1)';
const joinProbe = actor => ({ t: 'adjoin', domain: DOM, dev: 'PC-ADM', actor, name: 'PC-NEUF' });

/* ---------------------------------------------------------------- jonction refusée au support N2 */
add({ id: 'adp_join_provisioning', level: 3, title: 'Jonction refusée au support N2 : les nouveaux ordinateurs arrivent hors de sa délégation', skills: ['ad-delegation', 'ad-ou'],
  vary: { m: [
    { key: 'acl', inj: [{ do: 'ad.acl.del', domain: DOM, ou: dn('PROVISIONING'), who: 'GG_IT_Support_2' }],
      fix: [{ do: 'ad.acl.add', domain: DOM, ou: dn('PROVISIONING'), who: 'GG_IT_Support_2', right: 'createComputer' }, { do: 'ad.acl.add', domain: DOM, ou: dn('PROVISIONING'), who: 'GG_IT_Support_2', right: 'joinComputer' }],
      label: 'la délégation de GG_IT_Support_2 n’existe que sur l’OU Postes ; elle manque sur PROVISIONING, où redircmp envoie pourtant les nouveaux ordinateurs' },
    { key: 'redircmp', inj: [{ do: 'ad.redircmp', domain: DOM, dn: 'CN=Computers,DC=toulouse,DC=local' }],
      fix: [{ do: 'ad.redircmp', domain: DOM, dn: dn('PROVISIONING') }],
      label: 'le conteneur par défaut des ordinateurs est revenu sur CN=Computers (redircmp), où le support N2 n’a aucune délégation' }
  ] },
  ticket: tk(NORA, 'Je ne peux plus joindre de poste au domaine', 'Bonjour, je prépare le nouveau poste de l’accueil. Avec mon compte adm-n.petit, la jonction au domaine échoue : « Le nombre maximal d’ordinateurs que vous êtes autorisé à créer dans ce domaine a été dépassé ». Je n’ai pourtant joint aucun poste ce mois-ci. La semaine dernière ça marchait.'),
  cause: 'Le quota de jonction (ms-DS-MachineAccountQuota) est à 0, comme il se doit : seul un compte délégué peut créer un objet ordinateur. Or {{m.label}}. Sans droit de création sur le conteneur de destination, Windows se rabat sur le quota, et le quota est épuisé d’avance (erreur 0x216D).',
  solution: 'Donner à GG_IT_Support_2 le droit de créer et de joindre des ordinateurs dans le conteneur où arrivent les nouveaux postes (assistant « Délégation de contrôle » sur l’OU PROVISIONING), ou remettre redircmp sur l’OU PROVISIONING. Ne pas remonter le quota.',
  hints: ['Le message parle de quota, mais le quota à 0 est voulu : la vraie question est « où l’objet ordinateur est-il créé, et le support N2 a-t-il le droit d’y créer des objets ? ».', 'Cherchez le conteneur par défaut des ordinateurs (Get-ADDomain, propriété ComputersContainer) et comparez-le aux OU où GG_IT_Support_2 a une délégation.', 'Déléguez la création et la jonction d’ordinateurs à GG_IT_Support_2 sur le conteneur par défaut (ou remettez redircmp sur PROVISIONING), puis refaites tester la jonction.'],
  inject: '{{m.inj}}',
  probes: [joinProbe('adm-n.petit')],
  roots: [{ probe: joinProbe('adm-n.petit') }, { path: AD + '.machineQuota', eq: 0 }],
  fix: '{{m.fix}}',
  verify: ['adcheck:*:join'],
  traps: ['Remonter ms-DS-MachineAccountQuota à 10 « débloque » la jonction, mais tout utilisateur du domaine peut alors joindre 10 machines : fausse résolution.', 'Ajouter adm-n.petit aux Admins du domaine pour joindre un poste détruit tout le modèle de délégation.'],
  optimal: ['Lire le message d’erreur exact (0x216D)', 'Get-ADDomain : ComputersContainer', 'Comparer avec les délégations de GG_IT_Support_2', 'Déléguer sur le bon conteneur (ou corriger redircmp)', 'Refaire tester la jonction avec adm-n.petit'] });

/* ---------------------------------------------------------------- quota rouvert : le support N1 joint des postes */
add({ id: 'adp_quota_n1', level: 2, title: 'Quota de jonction rouvert : le support N1 crée des comptes ordinateur', skills: ['ad-delegation', 'ad-ou'],
  vary: { q: [{ v: 10 }, { v: 5 }] },
  ticket: tk('Admin TSSR (informatique)', 'Audit : des ordinateurs créés par le support niveau 1', 'Bonjour, en relisant l’annuaire j’ai trouvé des comptes ordinateur créés par adm-s.haddad dans PROVISIONING. Le support niveau 1 n’est pas censé joindre de postes : seul le niveau 2 a cette délégation. Peux-tu trouver comment c’est possible et le fermer ?'),
  cause: 'L’attribut ms-DS-MachineAccountQuota du domaine a été remis à {{q.v}} (valeur par défaut : 10). Tout utilisateur authentifié, donc aussi le support N1, peut joindre jusqu’à {{q.v}} machines sans aucune délégation.',
  solution: 'Remettre ms-DS-MachineAccountQuota à 0 (ADSI Edit sur la racine du domaine, ou Set-ADDomain -Identity toulouse.local -Replace @{"ms-DS-MachineAccountQuota"="0"}). Seuls les comptes délégués pourront alors créer des objets ordinateur.',
  hints: ['Le support N1 n’a aucune délégation sur les ordinateurs : il existe donc un droit accordé à tous les utilisateurs.', 'Regardez l’attribut ms-DS-MachineAccountQuota de la racine du domaine (ADSI Edit ou Get-ADDomain).', 'Remettez-le à 0, puis vérifiez qu’adm-s.haddad ne peut plus joindre de poste et qu’adm-n.petit le peut toujours.'],
  inject: [{ do: 'ad.quota', domain: DOM, value: '{{q.v}}' }, { do: 'push', path: AD + '.computers', item: { name: 'PC-TEST-N1', ou: dn('PROVISIONING'), enabled: true, creator: 'adm-s.haddad' } }],
  probes: [Object.assign(joinProbe('adm-s.haddad'), { not: true }), joinProbe('adm-n.petit')],
  roots: [{ path: AD + '.machineQuota', eq: 0 }],
  fix: [{ do: 'ad.quota', domain: DOM, value: 0 }],
  verify: ['adcheck:*:quota', 'adcheck:*:join'],
  traps: ['Supprimer les comptes ordinateur créés ne ferme pas la porte : le quota permet d’en recréer.', 'Retirer adm-s.haddad d’un groupe ne change rien : le droit vient des « Utilisateurs authentifiés ».'],
  optimal: ['Constater que le N1 n’a pas de délégation', 'Lire ms-DS-MachineAccountQuota', 'Le remettre à 0', 'Vérifier : N1 refusé, N2 accepté'] });

/* ---------------------------------------------------------------- la PSO des administrateurs ne s'applique pas */
add({ id: 'adp_pso_admin', level: 3, title: 'La stratégie de mot de passe des administrateurs ne s’applique pas', skills: ['ad-pso', 'gpo-compte'],
  vary: { m: [
    { key: 'domaine-local', inj: [{ do: 'push', path: AD + '.groups', item: { name: 'DL_IT_Admin', scope: 'DomainLocal', ou: dn('ADMINISTRATION'), members: ['GG_IT_Admin'] } }, { do: 'set', path: AD + '.psos[name=PSO-Admins].appliesTo', value: ['DL_IT_Admin'] }],
      fix: [{ do: 'set', path: AD + '.psos[name=PSO-Admins].appliesTo', value: ['GG_IT_Admin'] }],
      label: 'PSO-Admins a été liée au groupe de domaine local DL_IT_Admin (« pour respecter AGDLP »). Une PSO ne s’applique qu’aux utilisateurs et aux groupes GLOBAUX : le lien est ignoré' },
    { key: 'lien-direct', inj: [{ do: 'push', path: AD + '.psos', item: { name: 'PSO-Test', precedence: 50, appliesTo: ['adm-tssr'], minPwdLen: 8, complexity: true, maxPwdAgeDays: 0, minPwdAgeDays: 0, history: 0, lockoutThreshold: 0, lockoutDurationMin: 30, lockoutWindowMin: 30 } }],
      fix: [{ do: 'set', path: AD + '.psos[name=PSO-Test].appliesTo', value: [] }],
      label: 'une PSO de test (PSO-Test, précédence 50) est liée DIRECTEMENT au compte adm-tssr. Une PSO liée à l’utilisateur l’emporte toujours sur celles de ses groupes, quelle que soit la précédence' },
    { key: 'precedence', inj: [{ do: 'set', path: AD + '.psos[name=PSO-Admins].precedence', value: 25 }, { do: 'ad.member.add', domain: DOM, group: 'GG_IT_Support_2', member: 'adm-tssr' }],
      fix: [{ do: 'set', path: AD + '.psos[name=PSO-Admins].precedence', value: 10 }],
      label: 'adm-tssr a été ajouté à GG_IT_Support_2 et la précédence de PSO-Admins a été passée à 25. Deux PSO s’appliquent : PSO-Support (20) gagne, car la plus petite précédence l’emporte' }
  ] },
  ticket: tk('Admin TSSR (informatique)', 'Mon compte adm- accepte un mot de passe de 10 caractères', 'Bonjour, en changeant le mot de passe de mon compte adm-tssr, j’ai pu mettre un mot de passe de 10 caractères. Normalement les comptes d’administration doivent en avoir 15 minimum (PSO-Admins). La PSO existe bien dans le Centre d’administration. Peux-tu regarder ?'),
  cause: 'La stratégie résultante d’adm-tssr n’est pas PSO-Admins : {{m.label}}.',
  solution: 'Get-ADUserResultantPasswordPolicy adm-tssr pour voir la PSO gagnante, puis corriger le lien ou la précédence pour que PSO-Admins s’applique (lien vers le groupe global GG_IT_Admin, aucune autre PSO liée directement au compte, précédence la plus basse).',
  hints: ['La PSO existe : la question est « quelle PSO gagne pour ce compte ? ».', 'Get-ADUserResultantPasswordPolicy -Identity adm-tssr donne la PSO effective ; comparez avec les liens et la précédence de chaque PSO (Get-ADFineGrainedPasswordPolicy -Filter *).', 'Règles : groupe global ou utilisateur seulement ; un lien direct gagne toujours ; sinon la plus petite précédence gagne.'],
  inject: '{{m.inj}}',
  probes: [{ t: 'pwdpol', domain: DOM, user: 'adm-tssr', source: 'PSO-Admins' }],
  roots: [{ probe: { t: 'pwdpol', domain: DOM, user: 'adm-tssr', source: 'PSO-Admins' } }],
  fix: '{{m.fix}}',
  verify: ['adcheck:*:pso'],
  traps: ['Durcir la Default Domain Policy (15 caractères pour tout le monde) masque le problème et impose la règle des admins aux utilisateurs.', 'Une PSO ne s’applique pas à une OU : la lier à OU=ADMINISTRATION est impossible.'],
  optimal: ['Get-ADUserResultantPasswordPolicy adm-tssr', 'Lister les PSO, leurs liens et leur précédence', 'Corriger le lien ou la précédence', 'Revérifier la stratégie résultante'] });

/* ---------------------------------------------------------------- AdminSDHolder : ancien admin, délégation sans effet */
add({ id: 'adp_adminsdholder', level: 3, title: 'Délégation sans effet sur un ancien membre des Admins du domaine (AdminSDHolder)', skills: ['ad-delegation', 'ad-compte'],
  vary: { u: [{ sam: 'l.fontaine', name: 'Liam Fontaine' }, { sam: 'c.lefevre', name: 'Claire Lefèvre' }] },
  ticket: tk(SAMIR, 'Accès refusé sur un seul compte', 'Bonjour, {{u.name}} a oublié son mot de passe. Avec adm-s.haddad, je le réinitialise sans problème pour les autres utilisateurs, mais pour ce compte j’ai « Accès refusé ». Il me semble qu’il avait été mis administrateur pendant le déménagement du serveur, puis retiré.'),
  cause: 'Pendant son passage dans les Admins du domaine, le compte {{u.sam}} a été protégé par AdminSDHolder : adminCount = 1 et héritage des autorisations désactivé. Le retirer du groupe ne rétablit rien : la délégation posée sur l’OU Utilisateurs ne descend plus jusqu’à lui.',
  solution: 'Sur le compte : onglet Sécurité → Avancé → « Activer l’héritage » (et vider adminCount, ex. Set-ADUser {{u.sam}} -Clear adminCount). La délégation du support N1 s’applique de nouveau.',
  hints: ['Le droit fonctionne sur les autres comptes de la même OU : ce compte a quelque chose de particulier.', 'Regardez l’attribut adminCount du compte et l’héritage de ses autorisations (onglet Sécurité, Avancé).', 'Réactivez l’héritage sur le compte et videz adminCount, puis refaites tester la réinitialisation.'],
  inject: [{ do: 'set', path: AD + '.users[sam={{u.sam}}].adminCount', value: 1 }, { do: 'set', path: AD + '.users[sam={{u.sam}}].noInherit', value: true }],
  probes: [{ t: 'adright', domain: DOM, actor: 'adm-s.haddad', right: 'resetPassword', user: '{{u.sam}}' }],
  roots: [{ path: AD + '.users[sam={{u.sam}}].noInherit', ne: true }],
  fix: [{ do: 'set', path: AD + '.users[sam={{u.sam}}].noInherit', value: false }, { do: 'set', path: AD + '.users[sam={{u.sam}}].adminCount', value: 0 }],
  verify: ['adcheck:*:right'],
  traps: ['Réinitialiser le mot de passe soi-même avec un compte Admins du domaine dépanne l’utilisateur mais laisse le support N1 bloqué : la cause reste.', 'Ajouter adm-s.haddad aux Admins du domaine « pour ce compte » est une escalade de privilèges.'],
  optimal: ['Constater que le refus ne touche qu’un compte', 'Lire adminCount et l’héritage du compte', 'Réactiver l’héritage, vider adminCount', 'Refaire tester la réinitialisation par le support N1'] });

/* ---------------------------------------------------------------- délégation donnée à une personne, pas à un groupe */
add({ id: 'adp_deleg_user', level: 2, title: 'Délégation donnée à un technicien parti au lieu du groupe du support', skills: ['ad-delegation', 'agdlp'],
  ticket: tk(SAMIR, 'Je ne peux réinitialiser aucun mot de passe', 'Bonjour, depuis ce matin je ne peux plus réinitialiser le mot de passe de personne : « Accès refusé ». Mon prédécesseur Yanis le faisait sans problème. J’utilise bien mon compte adm-s.haddad.'),
  cause: 'La délégation « Réinitialiser les mots de passe » sur l’OU Utilisateurs a été refaite au nom du compte adm-y.bernard (le technicien parti) au lieu du groupe GG_IT_Support_1. Le nouveau technicien, membre du groupe, n’a donc aucun droit.',
  solution: 'Relancer l’assistant « Délégation de contrôle » sur l’OU Utilisateurs pour le groupe GG_IT_Support_1, et retirer l’ACE nominative d’adm-y.bernard (compte désactivé).',
  hints: ['Le problème touche tous les comptes : ce n’est pas un compte particulier, c’est la délégation elle-même.', 'Regardez à qui est donnée la délégation sur l’OU Utilisateurs (onglet Sécurité, Avancé, ou dsacls).', 'Une délégation se donne à un groupe, jamais à une personne : déléguez à GG_IT_Support_1, puis retirez l’entrée nominative.'],
  inject: [{ do: 'push', path: AD + '.users', item: { sam: 'adm-y.bernard', name: 'ADM Yanis Bernard', ou: dn('ADMINISTRATION'), enabled: false, pwd: 'Parti#2026xx!', pwdSetDays: 200 } },
    { do: 'ad.acl.del', domain: DOM, ou: dn('Utilisateurs'), who: 'GG_IT_Support_1', right: 'resetPassword' },
    { do: 'ad.acl.add', domain: DOM, ou: dn('Utilisateurs'), who: 'adm-y.bernard', right: 'resetPassword' }],
  probes: [{ t: 'adright', domain: DOM, actor: 'adm-s.haddad', right: 'resetPassword', user: 'a.martin' }, { t: 'adright', domain: DOM, actor: 'adm-s.haddad', right: 'resetPassword', user: 'b.durand' }],
  roots: [{ probe: { t: 'adace', domain: DOM, ou: dn('Utilisateurs'), who: 'GG_IT_Support_1', right: 'resetPassword' } }],
  workarounds: { nominatif: [{ do: 'ad.acl.add', domain: DOM, ou: dn('Utilisateurs'), who: 'adm-s.haddad', right: 'resetPassword' }] },
  fix: [{ do: 'ad.acl.add', domain: DOM, ou: dn('Utilisateurs'), who: 'GG_IT_Support_1', right: 'resetPassword' }, { do: 'ad.acl.del', domain: DOM, ou: dn('Utilisateurs'), who: 'adm-y.bernard', right: 'resetPassword' }],
  verify: ['adcheck:*:right'],
  traps: ['Refaire la délégation au nom d’adm-s.haddad règle le ticket et recrée le même problème au prochain départ.'],
  optimal: ['Constater que tous les comptes sont touchés', 'Lire les délégations de l’OU Utilisateurs', 'Déléguer au groupe GG_IT_Support_1', 'Retirer l’entrée nominative', 'Refaire tester'] });
})(typeof globalThis !== 'undefined' ? globalThis : window);

/* ============================================================================
   Tickets « rien à corriger » : le comportement signalé est normal. Le joueur le prouve (verify) puis clôt avec « Rien à corriger ».
   Hors du catalogue des pannes (SIM.explainFaults) : jamais assemblés, jamais en examen, jamais en bac à sable (src/engine/83-campaign.js).
   ============================================================================ */
(function (g) {
'use strict';
const SIM = g.SIM; const AD = 'SRV-DC1.win.ad'; const DOM = 'toulouse.local';
SIM.explainFaults.push({ id: 'adp_pso_normal', explain: true, level: 2, title: 'Rien à corriger : une PSO ne force pas le changement d’un mot de passe existant', skills: ['ad-pso'],
  ticket: { from: 'Admin TSSR (informatique)', subject: 'La PSO-Admins ne marche pas ?', body: 'Bonjour, hier soir j’ai créé la PSO-Admins (15 caractères minimum) et je l’ai liée au groupe GG_IT_Admin. Ce matin je me suis connecté avec adm-tssr : aucune demande de changement de mot de passe, rien. Est-ce que la PSO est cassée ? Il faut la refaire ?', site: 'toulouse' },
  cause: 'Rien n’est en panne. Une PSO, comme la stratégie de mot de passe du domaine, s’applique au moment où le mot de passe est CHANGÉ. Le mot de passe actuel reste valable jusqu’à son prochain changement ou son expiration. La PSO-Admins s’applique bien à adm-tssr.',
  solution: 'Vérifier la stratégie résultante (Get-ADUserResultantPasswordPolicy adm-tssr), expliquer le fonctionnement et clore avec « Rien à corriger ». Pour appliquer la règle tout de suite, on peut cocher « L’utilisateur doit changer le mot de passe à la prochaine ouverture de session ».',
  hints: ['Avant de corriger, vérifiez si quelque chose est vraiment cassé.', 'Get-ADUserResultantPasswordPolicy -Identity adm-tssr montre quelle PSO s’applique au compte.', 'Une stratégie de mot de passe agit au changement du mot de passe, pas à l’ouverture de session : si la bonne PSO s’applique, il n’y a rien à corriger.'],
  inject: [],
  probes: [{ t: 'pwdpol', domain: DOM, user: 'adm-tssr', source: 'PSO-Admins', expect: { minPwdLen: 15 } }],
  roots: [{ path: AD + '.psos[name=PSO-Admins].minPwdLen', eq: 15 }, { path: AD + '.psos[name=PSO-Admins].appliesTo', eq: ['GG_IT_Admin'] }],
  fix: [],
  verify: ['adcheck:*:pso'], verifyText: 'Établis ce qui se passe vraiment avant de conclure.',
  traps: ['Supprimer et recréer la PSO ne change rien : elle fonctionnait déjà.', 'Durcir la stratégie du domaine pour « forcer » la règle l’imposerait à tous les utilisateurs.'],
  optimal: ['Get-ADUserResultantPasswordPolicy adm-tssr', 'Constater que PSO-Admins s’applique', 'Expliquer : la règle agit au prochain changement', 'Clore avec « Rien à corriger »'] });
})(typeof globalThis !== 'undefined' ? globalThis : window);

/* ============================================================================
   Mise en place du chapitre 11 (src/engine/83-campaign.js, C.setupOf) : le monde de référence contient déjà le modèle de moindre privilège ;
   la mission le retire et le joueur le reconstruit. Chaque sonde porte un libellé : c'est un objectif affiché dans le ticket.
   Les comptes adm- et les groupes de support existent déjà (créés par le responsable) : on pose les droits, pas les comptes.
   ============================================================================ */
(function (g) {
'use strict';
const SIM = g.SIM; const DOM = 'toulouse.local'; const AD = 'SRV-DC1.win.ad';
const dn = ou => (ou ? 'OU=' + ou + ',' : '') + 'DC=toulouse,DC=local';
SIM.setupFaults.push({ id: 'setup_privilege', setup: true, chapter: 11, level: 2, title: 'Mise en place : le moindre privilège', skills: ['ad-delegation', 'ad-pso'],
  ticket: { from: 'Admin TSSR (responsable informatique)', subject: 'Mise en place : chacun ses droits', body: 'Bonjour, les comptes adm- et les groupes du support sont créés (GG_IT_Support_1, GG_IT_Support_2, GG_IT_Admin), mais aucun droit n’est encore posé et le domaine est resté dans sa configuration d’origine. Je te laisse mettre en place le moindre privilège : la liste des objectifs est dans le ticket. Teste chaque droit avec le compte concerné (runas), pas avec ton compte d’admin.', site: 'toulouse' },
  cause: 'Configuration d’origine du domaine : quota de jonction à 10, nouveaux ordinateurs dans CN=Computers, aucune délégation, PSO-Admins liée à personne.',
  solution: 'Set-ADDomain (quota à 0), redircmp vers PROVISIONING, délégations sur les OU aux groupes du support (assistant Délégation de contrôle ou dsacls), Add-ADFineGrainedPasswordPolicySubject PSO-Admins GG_IT_Admin. Puis tester chaque droit avec runas.',
  hints: ['Commencez par lire l’état : Get-ADDomain (ComputersContainer), le quota (Get-ADObject sur la racine du domaine), les délégations (dsacls sur chaque OU) et les PSO.', 'Côté contrôleur : Set-ADDomain … -Replace @{"ms-DS-MachineAccountQuota"="0"}, redircmp "OU=PROVISIONING,…", dsacls "OU=…" /I:T /G "TOULOUSE\\Groupe:droit", Add-ADFineGrainedPasswordPolicySubject.', 'Droits : création d’ordinateurs (CC;computer) pour GG_IT_Support_2 sur PROVISIONING et Postes ; réinitialisation (CA;Reset Password;user) pour les deux supports sur Utilisateurs ; testez avec runas /user:TOULOUSE\\adm-… powershell.'],
  inject: [
    { do: 'ad.quota', domain: DOM, value: 10 },
    { do: 'ad.redircmp', domain: DOM, dn: 'CN=Computers,DC=toulouse,DC=local' },
    { do: 'set', path: AD + '.acl', value: [] },
    { do: 'set', path: AD + '.psos[name=PSO-Admins].appliesTo', value: [] }
  ],
  probes: [
    { t: 'adjoin', domain: DOM, dev: 'PC-ADM', actor: 'adm-s.haddad', name: 'PC-NEUF', not: true, label: 'Quota de jonction à 0 : un compte sans délégation ne peut plus créer d’ordinateur' },
    { t: 'eq', path: AD + '.computersContainer', value: dn('PROVISIONING'), label: 'Les nouveaux ordinateurs arrivent dans l’OU PROVISIONING (redircmp)' },
    { t: 'adright', domain: DOM, actor: 'adm-n.petit', right: 'createComputer', ou: dn('PROVISIONING'), label: 'Le support N2 (GG_IT_Support_2) a une délégation pour créer les ordinateurs dans PROVISIONING' },
    { t: 'adright', domain: DOM, actor: 'adm-s.haddad', right: 'resetPassword', user: 'a.martin', label: 'Le support N1 (GG_IT_Support_1) peut réinitialiser les mots de passe des utilisateurs' },
    { t: 'adright', domain: DOM, actor: 'adm-n.petit', right: 'resetPassword', user: 'b.durand', label: 'Le support N2 peut aussi réinitialiser les mots de passe' },
    { t: 'pwdpol', domain: DOM, user: 'adm-tssr', source: 'PSO-Admins', label: 'La PSO-Admins (15 caractères) s’applique aux comptes d’administration' }
  ],
  fix: [{ do: 'ad.quota', domain: DOM, value: 0 }, { do: 'ad.redircmp', domain: DOM, dn: dn('PROVISIONING') },
    { do: 'ad.acl.add', domain: DOM, ou: dn('PROVISIONING'), who: 'GG_IT_Support_2', right: 'createComputer' }, { do: 'ad.acl.add', domain: DOM, ou: dn('Postes'), who: 'GG_IT_Support_2', right: 'createComputer' },
    { do: 'ad.acl.add', domain: DOM, ou: dn('Utilisateurs'), who: 'GG_IT_Support_1', right: 'resetPassword' }, { do: 'ad.acl.add', domain: DOM, ou: dn('Utilisateurs'), who: 'GG_IT_Support_2', right: 'resetPassword' },
    { do: 'set', path: AD + '.psos[name=PSO-Admins].appliesTo', value: ['GG_IT_Admin'] }],
  verify: ['adcheck:*'], verifyText: 'Tous les objectifs cochés, et au moins un droit testé avec le compte concerné.',
  traps: ['Mettre les techniciens dans Admins du domaine coche des objectifs mais détruit le principe même du chapitre.'],
  optimal: ['Lire l’état du domaine', 'Quota à 0', 'redircmp', 'Délégations aux groupes', 'PSO-Admins → GG_IT_Admin', 'Tester avec runas'] });
})(typeof globalThis !== 'undefined' ? globalThis : window);
