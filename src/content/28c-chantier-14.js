/* ============================================================================
   Chapitre 14 : secrets et comptes de service (Windows LAPS, gMSA, tâche planifiée). Mécanique commune : docs/CHANTIERS.md.

   Monde de référence SIM.WORLDS.ch14 = START (avant la mise en place) + BUILD (ce qu'elle construit).
   Pannes laps_* et gmsa_* : `origin: 'vécue'` = incident écrit dans un compte rendu HARDEN de l'auteur (TP1 gMSA et sauvegarde,
   TP2 LAPS et PingCastle, TP3 durcissement) ; `origin: 'classique'` = panne courante, documentée par Microsoft.
   Aucun mot de passe des comptes rendus n'est repris : ceux du jeu sont fictifs, ceux de LAPS sont tirés au sort.
   ============================================================================ */
(function (g) {
'use strict';
const SIM = g.SIM; const add = f => SIM.faults.push(f);
SIM.WORLDS = SIM.WORLDS || {};
const ROOT = 'DC=toulouse,DC=local', AD = 'SRV-DC1.win.ad', FIC = 'SRV-FIC.win';
const OU_PC = 'OU=Postes,' + ROOT, OU_IT = 'OU=Informatique,OU=Utilisateurs,' + ROOT, OU_GRP = 'OU=Groupes,' + ROOT, OU_RH = 'OU=Postes_RH,' + ROOT;
const LECT = 'GG_LAPS_Lecteurs', SVC = 'gMSA-BACKUP', SVC_FULL = 'TOULOUSE\\gMSA-BACKUP$', TASK = 'Sauvegarde_Partages', OPS = 'Opérateurs de sauvegarde';
const tk = (from, subject, body) => ({ from, subject, body, site: 'toulouse' });
const SEC = 'securisation';
/* mots de passe des techniciens : dans la fiche Identifiants (SIM.vaultFor), une seule source */
const PWD2 = 'Le mot de passe de y.mercier est dans Identifiants, onglet Utilisateurs.';
const PWD = 'Leurs mots de passe sont dans Identifiants, onglet Utilisateurs.';
const set = (path, value) => ({ do: 'set', path, value }), push = (path, item) => ({ do: 'push', path, item });
const gpo = p => AD + '.gpos[name=GPO_LAPS]' + (p || '');
const gpr = dev => ({ do: 'gpocomputer', dev });
const PCS = ['PC-01', 'PC-02'];

/* ------------------------------------------------------------------ fichiers et droits du serveur de sauvegarde */
const script = o => [
  '# Sauvegarde quotidienne des partages (SRV-FIC)',
  '$Source = "D:\\Partages"',
  '$Dest = "E:\\Sauvegardes\\$(Get-Date -Format yyyyMMdd)"',
  '$Log = "' + (o && o.log ? o.log : 'E:\\Sauvegardes\\logs\\backup_$(Get-Date -Format yyyyMMdd).log') + '"',
  'New-Item -ItemType Directory -Path $Dest -Force | Out-Null',
  'robocopy $Source $Dest /MIR /B /R:1 /W:5 /NP /UNILOG:$Log',
  '$rc = $LASTEXITCODE',
  '# robocopy : 0 à 7 = réussite, 8 et plus = au moins un échec',
  'if ($rc -ge 8) { exit $rc }',
  'exit 0'
].join('\r\n') + '\r\n';
const PS1 = 'C:\\Scripts\\backup.ps1';
const ace = (who, rights) => ({ who, type: 'allow', rights, applies: 'this+sub' });
const SYS = [ace('NT AUTHORITY\\Système', 'FullControl'), ace('BUILTIN\\Administrateurs', 'FullControl')];
const ACL_LOCK = SYS.concat([ace(SVC_FULL, 'ReadAndExecute')]);
const TASK_DEF = { name: TASK, user: SVC_FULL, logonType: 'Password', exe: 'powershell.exe', args: '-NoProfile -ExecutionPolicy Bypass -File ' + PS1, trigger: { at: '22:00' }, highest: true, enabled: true, desc: 'Sauvegarde quotidienne de D:\\Partages' };

/* ------------------------------------------------------------------ point de départ */
/* Postes et serveurs à jour (client Windows LAPS présent). Le groupe Administrateurs du schéma a été vidé par le durcissement.
   Le script de sauvegarde existe ; il tournait jusqu'ici à la main. */
const START = [
  push(AD + '.users', { sam: 's.roux', name: 'Sarah Roux', ou: OU_IT, enabled: true, pwd: 'Roux#Supp0rt1', pwdSetDays: 12 }),
  push(AD + '.users', { sam: 'y.mercier', name: 'Yanis Mercier', ou: OU_IT, enabled: true, pwd: 'Mercier#Supp0rt2', pwdSetDays: 9 }),
  push(AD + '.groups', { name: 'GG_IT_Support_1', scope: 'Global', ou: OU_GRP, members: ['s.roux'] }),
  push(AD + '.groups', { name: 'GG_IT_Support_2', scope: 'Global', ou: OU_GRP, members: ['y.mercier'] }),
  push(AD + '.groups', { name: 'Administrateurs du schéma', scope: 'Universal', ou: 'CN=Users,' + ROOT, members: [] }),
  set('PC-01.win.build', '10.0.19045.2846'), set('PC-02.win.build', '10.0.19045.2846'), set('PC-ADM.win.build', '10.0.19045.2846'),
  set(FIC + '.adModule', true),
  { do: 'ntfsdir', dev: 'SRV-FIC', path: 'C:\\', inherit: false, acl: SYS.concat([ace('BUILTIN\\Utilisateurs', 'ReadAndExecute')]) },                 // racine du disque système : ses droits descendent partout
  { do: 'ntfsdir', dev: 'SRV-FIC', path: 'C:\\Scripts', inherit: true, acl: [] },
  { do: 'ntfsdir', dev: 'SRV-FIC', path: 'E:\\Sauvegardes' }, { do: 'ntfsdir', dev: 'SRV-FIC', path: 'E:\\Sauvegardes\\logs' },
  { do: 'winfile', dev: 'SRV-FIC', path: PS1, content: script() },
  { do: 'comptoken', dev: 'SRV-FIC' }
];
/* ------------------------------------------------------------------ construction de référence */
const LAPS_SET = [['BackupDirectory', 2], ['PasswordComplexity', 4], ['PasswordLength', 16], ['PasswordAgeDays', 30], ['ADPasswordEncryptionEnabled', 1], ['ADPasswordEncryptionPrincipal', 'TOULOUSE\\' + LECT]].map(x => ({ scope: 'computer', id: 'laps.' + x[0], value: x[1] }))
  .concat([{ scope: 'computer', id: 'sec.adminStatus', value: 'enabled' }]);
const ACES = [{ dn: OU_PC, right: 'self' }, { dn: OU_PC, who: LECT, right: 'read' }, { dn: OU_PC, who: LECT, right: 'reset' }];
const BUILD = [
  /* Windows LAPS */
  set(AD + '.lapsSchema', true),
  push(AD + '.groups', { name: LECT, scope: 'Global', ou: OU_GRP, members: ['GG_IT_Support_2'] }),
  set(AD + '.lapsAces', ACES),
  push(AD + '.gpos', { id: 'GPO14', name: 'GPO_LAPS', enabled: true, userEnabled: true, compEnabled: true, links: [{ target: OU_PC, enforced: false, enabled: true, order: 2 }], secFilter: ['Utilisateurs authentifiés'], readers: ['Utilisateurs authentifiés'], settings: LAPS_SET }),
  gpr('PC-01'), gpr('PC-02'), gpr('PC-ADM'),
  /* gMSA et sauvegarde */
  { do: 'kds' },
  push(AD + '.groups', { name: 'GG_Serveurs_Sauvegarde', scope: 'Global', ou: OU_GRP, members: ['SRV-FIC$'] }),
  set(AD + '.gmsas', [{ name: SVC, dns: 'gmsa-backup.toulouse.local', principals: ['GG_Serveurs_Sauvegarde'], enabled: true }]),
  { do: 'comptoken', dev: 'SRV-FIC' },
  set(FIC + '.localGroups', { [OPS]: [SVC_FULL] }),
  { do: 'ntfsdir', dev: 'SRV-FIC', path: 'C:\\Scripts', inherit: false, acl: ACL_LOCK },
  set(FIC + '.tasks', [TASK_DEF]),
  { do: 'task', dev: 'SRV-FIC', name: TASK, night: true }
];
/* les postes ont reçu leur mot de passe il y a neuf jours, pas à l'ouverture du ticket */
const AGED = PCS.concat(['PC-ADM']).map(h => ({ do: 'lapsage', dev: h, days: 9 }));
SIM.WORLDS.ch14 = { ch: 14, title: 'Secrets et comptes de service : Windows LAPS, gMSA, tâche planifiée', steps: START.concat(BUILD, AGED) };

const readTest = 'depuis PC-ADM, ouvre une console au nom du technicien (runas /user:TOULOUSE\\<compte> powershell) et lis le mot de passe d’un poste (Get-LapsADPassword -Identity PC-01 -AsPlainText)';
const taskTest = 'sur SRV-FIC, lance la tâche ' + TASK + ' puis lis son dernier résultat (Get-ScheduledTaskInfo, ou le Planificateur de tâches) : 0 attendu';
const P_TASK = { t: 'task', host: 'SRV-FIC', name: TASK, user: SVC_FULL, at: '22:00' };
const P_GMSA = { t: 'gmsa', name: SVC, group: 'GG_Serveurs_Sauvegarde', member: 'SRV-FIC$' };
const V_READ = 'lapsread:*:y.mercier:PC-*', V_TASK = 'task:SRV-FIC:' + TASK;

/* ======================= MISSION DE MISE EN PLACE ======================= */
add({ id: 'laps_mise_en_place', kind: 'setup', track: SEC, level: 3, par: 4200, title: 'Mise en place : Windows LAPS, gMSA et sauvegarde planifiée', skills: ['gpo', 'ad-ou', 'agdlp', 'ntfs-partage', 'diag'],
  ticket: tk('Responsable informatique', 'Chantier : plus aucun mot de passe partagé',
    'Bonjour, aujourd’hui le compte Administrateur local a le même mot de passe sur tous les postes, et la sauvegarde se lance à la main avec un compte d’administrateur. On corrige les deux. Cahier des charges :\n' +
    'A. Mots de passe locaux : Windows LAPS (celui de Windows, pas l’ancien LAPS à installer).\n' +
    '1. Préparer le schéma Active Directory. Le groupe Administrateurs du schéma a été vidé par le durcissement : il doit être vide de nouveau à la fin.\n' +
    '2. Les postes de l’OU Postes écrivent eux-mêmes leur mot de passe dans l’annuaire.\n' +
    '3. Une GPO liée à l’OU Postes : sauvegarde dans Active Directory, 16 caractères au moins (4 types), 30 jours au plus, mot de passe chiffré que seul le groupe ' + LECT + ' peut déchiffrer. La même GPO active le compte Administrateur local.\n' +
    '4. ' + LECT + ' (groupe global, OU Groupes) contient le support niveau 2 et peut lire les mots de passe de l’OU Postes. Le support niveau 1 ne lit rien.\n' +
    'B. Sauvegarde de SRV-FIC sans mot de passe à gérer.\n' +
    '5. Un gMSA « ' + SVC + ' », utilisable par les seuls membres du groupe global GG_Serveurs_Sauvegarde (SRV-FIC).\n' +
    '6. Ce compte est opérateur de sauvegarde sur SRV-FIC, rien de plus : ni administrateur local, ni Admins du domaine.\n' +
    '7. C:\\Scripts protégé : contrôle total pour Administrateurs et Système, lecture et exécution pour le gMSA, personne d’autre.\n' +
    '8. Une tâche « ' + TASK + ' », tous les jours à 22:00, qui exécute C:\\Scripts\\backup.ps1 avec le gMSA et se termine par 0.'),
  cause: 'Mission de mise en place : rien n’était cassé. Le mot de passe Administrateur local était identique partout, et la sauvegarde dépendait d’un compte humain.',
  solution: 'Schéma : ajouter son compte à Administrateurs du schéma, rouvrir une session, Update-LapsADSchema, puis le retirer. Droits : Set-LapsADComputerSelfPermission et Set-LapsADReadPasswordPermission sur l’OU Postes. GPO_LAPS liée à Postes (BackupDirectory = Active Directory, longueur 16, âge 30, déchiffreur TOULOUSE\\' + LECT + ', statut du compte Administrateur : Activé), puis gpupdate sur les postes. gMSA : Add-KdsRootKey -EffectiveTime ((Get-Date).AddHours(-10)) (un seul contrôleur), New-ADServiceAccount -PrincipalsAllowedToRetrieveManagedPassword GG_Serveurs_Sauvegarde, renouveler le ticket de SRV-FIC (redémarrage ou klist -li 0x3e7 purge). SRV-FIC : net localgroup "' + OPS + '" /add, icacls sur C:\\Scripts, tâche planifiée avec -LogonType Password.',
  hints: ['Deux chantiers séparés : termine LAPS (schéma, droits, GPO, gpupdate sur les postes) avant de passer au gMSA (clé KDS, compte, serveur, tâche).', 'Un groupe ajouté à un compte ne compte qu’à la prochaine ouverture de session. C’est vrai pour ton compte (schéma) et pour le compte ordinateur de SRV-FIC (gMSA).', 'Si un poste ne sauvegarde rien, lis le journal Microsoft-Windows-LAPS/Operational sur ce poste. Si la tâche échoue, vérifie d’abord Test-ADServiceAccount, puis les droits sur C:\\Scripts, puis le groupe local.'],
  inject: START,
  probes: [
    { t: 'lapsschema', label: 'Schéma Active Directory étendu pour Windows LAPS' },
    { t: 'groupempty', group: 'Administrateurs du schéma', keep: true, label: 'Groupe Administrateurs du schéma vide' },
    { t: 'lapsself', dn: OU_PC, label: 'Les postes de l’OU Postes peuvent écrire leur mot de passe' },
    { t: 'lapspolicy', host: 'PC-01', minLen: 16, maxAge: 30, label: 'GPO LAPS : sauvegarde dans AD, 16 caractères, 30 jours' },
    { t: 'lapspolicy', host: 'PC-02', decryptor: LECT, label: 'Mots de passe chiffrés pour ' + LECT + ' seulement' },
    { t: 'adminstatus', host: 'PC-01', label: 'Compte Administrateur local activé par la GPO' },
    { t: 'lapspwd', host: 'PC-01', decryptor: LECT, label: 'PC-01 a sauvegardé son mot de passe' },
    { t: 'lapspwd', host: 'PC-02', decryptor: LECT, label: 'PC-02 a sauvegardé son mot de passe' },
    { t: 'lapsaccess', host: 'PC-01', allow: ['y.mercier'], deny: ['s.roux'], label: 'Le support 2 lit les mots de passe, pas le support 1' },
    { t: 'kdskey', label: 'Clé racine KDS utilisable' },
    Object.assign({ label: 'gMSA ' + SVC + ' réservé à GG_Serveurs_Sauvegarde (SRV-FIC)' }, P_GMSA),
    { t: 'gmsatest', host: 'SRV-FIC', name: SVC, label: 'SRV-FIC récupère le mot de passe du gMSA' },
    { t: 'svcpriv', host: 'SRV-FIC', user: SVC_FULL, backup: true, label: 'gMSA opérateur de sauvegarde, sans être administrateur' },
    { t: 'acllocked', host: 'SRV-FIC', path: 'C:\\Scripts', reader: SVC_FULL, only: true, label: 'C:\\Scripts protégé : Administrateurs, Système et le gMSA (lecture), personne d’autre' },
    Object.assign({ label: 'Tâche ' + TASK + ' à 22:00, résultat 0' }, P_TASK)
  ],
  roots: [{ path: AD + '.groups[name=Administrateurs du schéma].members', eq: [] }, { probe: { t: 'lapsself', dn: OU_PC } }, { probe: P_GMSA }],
  fix: BUILD,
  verify: ['lapsread:PC-ADM:y.mercier:PC-*', 'lapsdeny:PC-ADM:s.roux:PC-*', 'locallogin:PC-*:Administrateur', V_TASK], verifyAll: true, verifyAnyTime: true,
  verifyLabels: ['Lecture d’un mot de passe de poste avec y.mercier, depuis PC-ADM', 'Même lecture avec s.roux, depuis PC-ADM : rien ne doit s’afficher', 'Connexion ou élévation sur un poste avec .\\Administrateur et le mot de passe LAPS', 'Exécution de la tâche ' + TASK + ' sur SRV-FIC, puis lecture de son résultat (0)'],
  checks: ['Find-LapsADExtendedRights -Identity "' + OU_PC + '"', 'Get-WinEvent -LogName Microsoft-Windows-LAPS/Operational (sur le poste)', 'runas /user:TOULOUSE\\y.mercier powershell, puis Get-LapsADPassword -Identity PC-01 -AsPlainText', 'Test-ADServiceAccount -Identity ' + SVC + ' (sur SRV-FIC)', 'icacls C:\\Scripts', 'Get-ScheduledTaskInfo -TaskName ' + TASK],
  verifyText: 'Cahier de tests. 1) ' + readTest + ', avec y.mercier (mot de passe affiché) puis avec s.roux (rien ne s’affiche). 2) Utilise ce mot de passe sur le poste : connexion ou élévation avec .\\Administrateur. 3) ' + taskTest + '. ' + PWD,
  traps: ['Update-LapsADSchema refusé juste après l’ajout au groupe : ta session date d’avant, rouvre-la (ou ouvre une console avec runas).', 'Oublier de vider Administrateurs du schéma à la fin.', 'Avec le déchiffreur ' + LECT + ', même un Admin du domaine ne déchiffre plus les mots de passe : c’est voulu, teste avec y.mercier.', 'Tester le script à la main avec ton compte d’administrateur ne prouve rien : c’est le compte de la tâche qui compte.', 'Mettre le gMSA dans Admins du domaine « pour que ça passe ».'],
  steps: ['Administrateurs du schéma', '^klist .*purge'],
  optimal: ['Schéma : groupe, nouvelle session, Update-LapsADSchema, groupe vidé', 'Droits SELF et lecture sur l’OU Postes', 'GPO_LAPS liée à Postes, gpupdate sur PC-01 et PC-02', 'Clé KDS, groupe de serveurs, gMSA', 'Renouveler le ticket de SRV-FIC, Test-ADServiceAccount', 'Groupe local, droits de C:\\Scripts, tâche planifiée', 'Cahier de tests : y.mercier, s.roux, .\\Administrateur, résultat 0'] });

/* ======================= PANNES : WINDOWS LAPS ======================= */
add({ id: 'laps_admin_desactive', base: 'ch14', track: SEC, origin: 'classique', level: 1, title: 'Mot de passe LAPS correct, connexion refusée : compte désactivé par GPO', skills: ['gpo', 'diag-gpo', 'diag'],
  ticket: tk('Yanis Mercier (support N2)', 'Le mot de passe LAPS ne marche sur aucun poste',
    'Bonjour, je lis bien le mot de passe de PC-01 dans l’annuaire, je le tape avec .\\Administrateur, et Windows refuse la connexion. Même chose sur PC-02. Hier encore ça marchait.'),
  cause: 'Dans GPO_LAPS, le paramètre « Comptes : statut du compte Administrateur » a été passé à Désactivé. LAPS continue de changer et de sauvegarder le mot de passe (il gère aussi un compte désactivé), mais le compte ne peut plus ouvrir de session.',
  solution: 'Dans GPO_LAPS : Configuration ordinateur > Stratégies > Paramètres Windows > Paramètres de sécurité > Stratégies locales > Options de sécurité > « Comptes : statut du compte Administrateur » = Activé. Puis gpupdate /force sur PC-01 et PC-02, et test de connexion avec .\\Administrateur.',
  hints: ['Le mot de passe est-il faux, ou le compte est-il inutilisable ? Regarde l’état du compte local sur le poste.', 'net user Administrateur sur PC-01 montre « Compte : actif Non ». Qui désactive ce compte sur tous les postes à la fois ?', 'Ouvre GPO_LAPS et cherche « Comptes : statut du compte Administrateur » dans les options de sécurité.'],
  inject: [set(gpo('.settings[id=sec.adminStatus].value'), 'disabled'), gpr('PC-01'), gpr('PC-02')],
  probes: PCS.map(h => ({ t: 'localadmin', host: h })),
  roots: PCS.map(h => ({ probe: { t: 'adminstatus', host: h } })),
  fix: [set(gpo('.settings[id=sec.adminStatus].value'), 'enabled'), gpr('PC-01'), gpr('PC-02')],
  workarounds: { local: PCS.map(h => set(h + '.win.localUsers[name=Administrateur].enabled', true)) },
  verify: ['locallogin:PC-*:Administrateur'],
  verifyText: 'Lis le mot de passe LAPS de PC-01 ou PC-02 avec y.mercier, puis ouvre une session (ou élève une console) sur ce poste avec .\\Administrateur. ' + PWD2,
  traps: ['net user Administrateur /active:yes dépanne le poste jusqu’à la prochaine application des GPO : le compte sera désactivé de nouveau.', 'Forcer une rotation du mot de passe ne change rien : il est déjà bon.'],
  optimal: ['net user Administrateur sur PC-01 : compte inactif', 'Deux postes touchés : penser GPO', 'GPO_LAPS : statut du compte Administrateur à Activé', 'gpupdate /force sur PC-01 et PC-02', 'Connexion avec .\\Administrateur'] });

add({ id: 'laps_sauvegarde', base: 'ch14', track: SEC, origin: 'classique', level: 2, title: 'LAPS à l’arrêt : aucun répertoire de sauvegarde configuré', skills: ['gpo', 'diag-gpo', 'diag'],
  ticket: tk('Responsable sécurité', 'Les mots de passe des postes ne changent plus',
    'Bonjour, le contrôle mensuel montre que les mots de passe Administrateur de PC-01 et PC-02 ont dépassé leur date d’expiration et n’ont pas été renouvelés. La GPO LAPS a été « nettoyée » récemment : la longueur et la durée y sont toujours, je ne vois pas ce qui manque.'),
  cause: 'Le paramètre « Configurer le répertoire de sauvegarde de mot de passe » n’est plus défini dans GPO_LAPS. Sa valeur par défaut est « Désactivé » : la longueur et l’âge sont bien reçus, mais Windows LAPS ne gère plus rien.',
  solution: 'Remettre le répertoire de sauvegarde à « Active Directory » (BackupDirectory = 2) dans GPO_LAPS, par la console ou par Set-GPRegistryValue, puis gpupdate /force sur chaque poste. Le mot de passe expiré est renouvelé au traitement suivant.',
  hints: ['Le poste reçoit-il la stratégie ? Et que dit son journal LAPS à chaque traitement ?', 'Get-WinEvent -LogName Microsoft-Windows-LAPS/Operational sur PC-01 : la stratégie est vue comme désactivée, alors que des paramètres sont bien définis.', 'Compare les paramètres de GPO_LAPS avec la liste nécessaire : où LAPS doit-il sauvegarder le mot de passe ?'],
  inject: [{ do: 'del', path: gpo('.settings[id=laps.BackupDirectory]') }].concat(PCS.map(h => ({ do: 'lapsage', dev: h, days: 34 })), PCS.map(gpr)),
  probes: PCS.map(h => ({ t: 'lapsfresh', host: h })),
  roots: PCS.map(h => ({ probe: { t: 'lapspolicy', host: h, decryptor: LECT } })),
  fix: [push(gpo('.settings'), { scope: 'computer', id: 'laps.BackupDirectory', value: 2 })].concat(PCS.map(gpr)),
  verify: [V_READ],
  verifyText: 'Depuis PC-ADM, ouvre une console au nom de y.mercier (runas /user:TOULOUSE\\y.mercier powershell), lis le mot de passe d’un poste (Get-LapsADPassword -Identity PC-01 -AsPlainText) et contrôle la nouvelle date d’expiration. ' + PWD2,
  traps: ['Reset-LapsPassword échoue tant que LAPS est désactivé : corriger la stratégie d’abord.', 'Choisir « Microsoft Entra ID » : les postes n’y sont pas joints.'],
  optimal: ['Lire le journal LAPS du poste : stratégie désactivée', 'Contrôler GPO_LAPS : répertoire de sauvegarde non configuré', 'Le remettre sur Active Directory', 'gpupdate /force sur PC-01 et PC-02', 'Relire les mots de passe avec y.mercier'] });

add({ id: 'laps_droit_ecriture', base: 'ch14', track: SEC, origin: 'classique', level: 2, title: 'Poste déplacé : il ne peut plus écrire son mot de passe LAPS', skills: ['ad-ou', 'diag'],
  ticket: tk('Yanis Mercier (support N2)', 'PC-02 : mot de passe LAPS périmé',
    'Bonjour, les postes des RH ont été rangés dans une nouvelle OU, Postes_RH, avec la même GPO LAPS. Depuis, le mot de passe de PC-02 affiche une date d’expiration dépassée et ne bouge plus. PC-01, resté dans Postes, va très bien. J’ai besoin de PC-02 pour une intervention.'),
  cause: 'La nouvelle OU Postes_RH a reçu la GPO et le droit de lecture, mais pas le droit d’écriture pour les postes eux-mêmes (SELF). PC-02 veut changer son mot de passe, l’annuaire refuse l’écriture, et LAPS garde l’ancien.',
  solution: 'Set-LapsADComputerSelfPermission -Identity "' + OU_RH + '", puis Invoke-LapsPolicyProcessing dans une console élevée (ou gpupdate /force) sur PC-02.',
  hints: ['Même GPO, deux OU, un seul poste en panne : qu’est-ce qui n’est pas porté par la GPO ?', 'Le journal LAPS de PC-02 parle de droits insuffisants pour mettre à jour le mot de passe dans l’annuaire.', 'Chaque OU de postes doit autoriser ses ordinateurs à écrire leurs attributs LAPS : Set-LapsADComputerSelfPermission.'],
  inject: [push(AD + '.ous', { dn: OU_RH, block: false }), push(gpo('.links'), { target: OU_RH, enforced: false, enabled: true, order: 1 }), push(AD + '.lapsAces', { dn: OU_RH, who: LECT, right: 'read' }), push(AD + '.lapsAces', { dn: OU_RH, who: LECT, right: 'reset' }),
    set(AD + '.computers[name=PC-02].ou', OU_RH), { do: 'lapsage', dev: 'PC-02', days: 33 }, gpr('PC-02')],
  probes: [{ t: 'lapsfresh', host: 'PC-02' }, { t: 'lapsread', host: 'PC-02', user: 'y.mercier', encrypted: true }],
  roots: [{ probe: { t: 'lapsself', dn: OU_RH } }],
  fix: [push(AD + '.lapsAces', { dn: OU_RH, right: 'self' }), gpr('PC-02')],
  workarounds: { retour: [set(AD + '.computers[name=PC-02].ou', OU_PC), gpr('PC-02')] },
  verify: ['lapsread:*:y.mercier:PC-02'],
  verifyText: 'Avec y.mercier, lis le mot de passe de PC-02 (Get-LapsADPassword -Identity PC-02 -AsPlainText) et contrôle la date d’expiration. ' + PWD2,
  traps: ['Ramener PC-02 dans Postes dépanne ce poste, mais le prochain poste rangé dans Postes_RH aura la même panne.', 'Donner le droit de lecture une deuxième fois : c’est l’écriture par le poste qui manque.'],
  optimal: ['Comparer PC-01 et PC-02 : OU différentes', 'Journal LAPS de PC-02 : écriture refusée', 'Set-LapsADComputerSelfPermission sur Postes_RH', 'Relancer le traitement sur PC-02', 'Relire le mot de passe avec y.mercier'] });

add({ id: 'laps_dechiffreur', base: 'ch14', track: SEC, origin: 'vécue', level: 3, title: 'DecryptionStatus Unauthorized : mots de passe chiffrés pour l’ancien groupe', skills: ['agdlp', 'gpo', 'diag'],
  ticket: tk('Yanis Mercier (support N2)', 'Je vois le poste mais pas le mot de passe',
    'Bonjour, la GPO LAPS vient d’être corrigée pour que notre groupe ' + LECT + ' puisse déchiffrer les mots de passe. Le poste l’a bien reçue. Pourtant, quand je lis PC-01 ou PC-02, la ligne Password est vide et DecryptionStatus affiche Unauthorized.'),
  cause: 'Le déchiffreur est fixé au moment où le mot de passe est chiffré. Les mots de passe actuels ont été chiffrés pour les Admins du domaine, avant la correction de la GPO. Tant qu’ils n’ont pas été renouvelés, ' + LECT + ' ne peut pas les déchiffrer. Le droit de lecture (l’attribut) et le déchiffrement (son contenu) sont deux droits différents.',
  solution: 'Forcer une rotation sur PC-01 et PC-02 : Reset-LapsPassword sur le poste (console élevée), ou Set-LapsADPasswordExpirationTime -Identity <poste> puis un traitement (gpupdate /force). Vérifier que AuthorizedDecryptor vaut TOULOUSE\\' + LECT + '.',
  hints: ['Yanis reçoit une réponse : il a donc le droit de lecture. Qu’est-ce qui l’empêche d’aller plus loin ?', 'Regarde la ligne AuthorizedDecryptor renvoyée par Get-LapsADPassword et compare-la avec la GPO.', 'Changer la GPO ne rechiffre pas un mot de passe déjà enregistré : il faut en produire un nouveau.'],
  inject: PCS.map(h => set(AD + '.computers[name=' + h + '].laps.decryptor', 'Admins du domaine')),
  probes: PCS.map(h => ({ t: 'lapsread', host: h, user: 'y.mercier', encrypted: true })),
  roots: PCS.map(h => ({ probe: { t: 'lapspwd', host: h, decryptor: LECT } })).concat([{ path: AD + '.groups[name=Admins du domaine].members', hasNot: 'y.mercier' }]),
  fix: PCS.map(h => ({ do: 'laps', dev: h, reset: true })),
  workarounds: { admin: [push(AD + '.groups[name=Admins du domaine].members', 'y.mercier')] },
  verify: [V_READ],
  verifyText: 'Relis les mots de passe avec y.mercier depuis PC-ADM : DecryptionStatus doit afficher Success. ' + PWD2,
  traps: ['Ajouter Yanis aux Admins du domaine : il lira les mots de passe, et tout le reste du domaine avec.', 'Redonner le droit de lecture (Set-LapsADReadPasswordPermission) : il l’a déjà, sinon aucune ligne ne s’afficherait.'],
  steps: ['^Set-LapsADPasswordExpirationTime\\b.*\\bPC-0[12]\\b'],
  optimal: ['Lire DecryptionStatus et AuthorizedDecryptor', 'Contrôler la GPO : le déchiffreur est le bon', 'Comprendre : mot de passe chiffré avant la correction', 'Rotation sur PC-01 et PC-02', 'Relire avec y.mercier : Success'] });

add({ id: 'laps_nom_isole', base: 'ch14', track: SEC, origin: 'classique', level: 3, title: 'Déchiffreur LAPS écrit sans le domaine : traitement refusé', skills: ['gpo', 'diag-gpo', 'diag'],
  ticket: tk('Admin TSSR', 'LAPS bloqué sur tous les postes',
    'Bonjour, j’ai réécrit les paramètres de GPO_LAPS ce matin, dont le groupe qui peut déchiffrer les mots de passe. Les postes ont fait leur gpupdate, mais les mots de passe arrivés à expiration ne sont pas renouvelés. Le groupe existe, il a les bons membres.'),
  cause: 'Le déchiffreur autorisé est écrit « ' + LECT + ' », sans domaine. Windows LAPS refuse un nom isolé, jugé ambigu : il arrête le traitement et ne change aucun mot de passe.',
  solution: 'Dans GPO_LAPS, « Configurer les déchiffreurs de mot de passe autorisés » : écrire TOULOUSE\\' + LECT + ' (ou ' + LECT + '@toulouse.local), puis gpupdate /force sur PC-01 et PC-02.',
  hints: ['Le journal LAPS d’un poste donne la raison exacte de l’échec.', 'L’erreur parle d’un nom « isolated (ambiguous) » : sous quelle forme faut-il l’écrire ?', 'Corrige le déchiffreur dans la GPO : DOMAINE\\groupe.'],
  inject: [set(gpo('.settings[id=laps.ADPasswordEncryptionPrincipal].value'), LECT)].concat(PCS.map(h => ({ do: 'lapsage', dev: h, days: 31 })), PCS.map(gpr)),
  probes: PCS.map(h => ({ t: 'lapsfresh', host: h })),
  roots: PCS.map(h => ({ probe: { t: 'lapspolicy', host: h, decryptor: LECT } })),
  fix: [set(gpo('.settings[id=laps.ADPasswordEncryptionPrincipal].value'), 'TOULOUSE\\' + LECT)].concat(PCS.map(gpr)),
  workarounds: { defaut: [{ do: 'del', path: gpo('.settings[id=laps.ADPasswordEncryptionPrincipal]') }].concat(PCS.map(gpr)) },
  verify: [V_READ],
  verifyText: 'Avec y.mercier depuis PC-ADM, lis le mot de passe d’un poste et contrôle la nouvelle date d’expiration. ' + PWD2,
  traps: ['Vider le paramètre fait repartir les rotations, mais chiffrées pour les Admins du domaine : le support 2 ne déchiffre plus rien.', 'Désactiver le chiffrement : les mots de passe seraient en clair dans l’annuaire.'],
  optimal: ['Lire le journal LAPS de PC-01 : nom isolé', 'GPO_LAPS : déchiffreur sans domaine', 'Écrire TOULOUSE\\' + LECT, 'gpupdate /force sur PC-01 et PC-02', 'Relire avec y.mercier'] });

add({ id: 'laps_schema', base: 'ch14', track: SEC, origin: 'vécue', level: 2, title: 'Schéma jamais étendu : groupe Administrateurs du schéma vide', skills: ['ad-ou', 'agdlp', 'diag'],
  ticket: tk('Admin TSSR', 'Le script de déploiement LAPS s’est arrêté en route',
    'Bonjour, notre script de durcissement devait préparer l’annuaire pour Windows LAPS. Il s’est arrêté à l’étape « mise à jour du schéma ». La GPO et les groupes sont en place, mais aucun poste ne sauvegarde son mot de passe. Attention : l’audit exige que le groupe Administrateurs du schéma reste vide en temps normal.'),
  cause: 'Le durcissement avait vidé le groupe Administrateurs du schéma avant l’étape LAPS : Update-LapsADSchema a donc été refusé. Sans les attributs ms-LAPS, les droits n’ont pas pu être posés sur l’OU et les postes n’ont nulle part où écrire.',
  solution: 'Ajouter temporairement son compte à Administrateurs du schéma, ouvrir une nouvelle session (le groupe n’est lu qu’à l’ouverture), Update-LapsADSchema, retirer aussitôt le compte. Puis Set-LapsADComputerSelfPermission et Set-LapsADReadPasswordPermission sur l’OU Postes, et gpupdate /force sur les postes.',
  hints: ['Que dit le journal LAPS d’un poste à propos du schéma ?', 'Seuls les membres d’Administrateurs du schéma peuvent l’étendre. Regarde qui en fait partie.', 'Après l’ajout au groupe, rouvre ta session. Après l’extension, il reste les droits à poser sur l’OU Postes, et le groupe à vider.'],
  inject: [set(AD + '.lapsSchema', false), set(AD + '.lapsAces', [])].concat(PCS.concat(['PC-ADM']).map(h => ({ do: 'del', path: AD + '.computers[name=' + h + '].laps' })), PCS.concat(['PC-ADM']).map(h => ({ do: 'lapsnever', dev: h })), PCS.map(gpr)),
  probes: [{ t: 'lapsschema' }].concat(PCS.map(h => ({ t: 'lapsread', host: h, user: 'y.mercier', encrypted: true }))),
  roots: [{ path: AD + '.groups[name=Administrateurs du schéma].members', eq: [] }, { probe: { t: 'lapsself', dn: OU_PC } }],
  fix: [set(AD + '.lapsSchema', true), set(AD + '.lapsAces', ACES)].concat(PCS.map(gpr)),
  workarounds: { membre: [push(AD + '.groups[name=Administrateurs du schéma].members', 'Administrateur'), set(AD + '.lapsSchema', true), set(AD + '.lapsAces', ACES)].concat(PCS.map(gpr)) },
  verify: [V_READ],
  verifyText: 'Avec y.mercier depuis PC-ADM, lis le mot de passe d’un poste. Contrôle aussi que le groupe Administrateurs du schéma est vide. ' + PWD2,
  traps: ['Laisser son compte dans Administrateurs du schéma : le droit le plus sensible de la forêt reste ouvert.', 'Relancer Update-LapsADSchema dans la même session après l’ajout au groupe : toujours refusé.', 'S’arrêter au schéma : sans droits sur l’OU, les postes n’écrivent rien.'],
  steps: ['Administrateurs du schéma', '^Update-LapsADSchema\\b', '^Set-LapsADReadPasswordPermission\\b.*GG_LAPS_Lecteurs'],
  workaroundNote: 'Les postes sauvegardent leur mot de passe, mais il reste un compte dans Administrateurs du schéma : l’audit exige que ce groupe soit vide.',
  optimal: ['Journal LAPS du poste : schéma non étendu', 'Administrateurs du schéma : vide', 'Ajout temporaire, nouvelle session, Update-LapsADSchema, retrait', 'Droits SELF et lecture sur Postes', 'gpupdate sur les postes, relecture avec y.mercier'] });

add({ id: 'laps_ancien', base: 'ch14', track: SEC, origin: 'classique', level: 3, title: 'Mots de passe en clair : l’ancien LAPS a repris la main', skills: ['gpo', 'gpo-heritage', 'diag-gpo', 'diag'],
  ticket: tk('Responsable sécurité', 'Mots de passe Administrateur lisibles en clair',
    'Bonjour, l’audit de l’annuaire a trouvé les mots de passe Administrateur de PC-01 et PC-02 en clair dans l’attribut ms-Mcs-AdmPwd. Les deux postes ont été réinstallés cette semaine. Je croyais que Windows LAPS chiffrait tout. Que s’est-il passé ?'),
  cause: 'Le lien de GPO_LAPS sur l’OU Postes a été désactivé. Il ne reste que la vieille GPO de l’ancien LAPS (GPO_LAPS_Ancien, clé AdmPwd). Quand aucune stratégie Windows LAPS n’existe, Windows applique les réglages de l’ancien LAPS, qui enregistre le mot de passe en clair.',
  solution: 'Réactiver le lien de GPO_LAPS sur l’OU Postes, puis gpupdate /force sur PC-01 et PC-02 : la stratégie Windows LAPS l’emporte sur l’ancienne, et un nouveau mot de passe chiffré remplace l’ancien. Supprimer ensuite le lien de GPO_LAPS_Ancien.',
  hints: ['Get-LapsADPassword indique la source du mot de passe : laquelle ?', 'Le journal LAPS du poste dit d’où vient sa stratégie : « Legacy LAPS ». Pourquoi pas GPO_LAPS ?', 'Dans la gestion des stratégies de groupe, regarde l’état du lien de GPO_LAPS sur l’OU Postes.'],
  inject: [set(AD + '.admPwdSchema', true), push(AD + '.lapsAces', { dn: OU_PC, right: 'legacySelf' }), set(gpo('.links[target=' + OU_PC + '].enabled'), false),
    push(AD + '.gpos', { id: 'GPO15', name: 'GPO_LAPS_Ancien', enabled: true, userEnabled: true, compEnabled: true, links: [{ target: OU_PC, enforced: false, enabled: true, order: 3 }], secFilter: ['Utilisateurs authentifiés'], readers: ['Utilisateurs authentifiés'], settings: [{ scope: 'computer', id: 'admpwd.AdmPwdEnabled', value: 1 }, { scope: 'computer', id: 'admpwd.PasswordComplexity', value: 4 }, { scope: 'computer', id: 'admpwd.PasswordLength', value: 14 }, { scope: 'computer', id: 'admpwd.PasswordAgeDays', value: 30 }] })]
    .concat(PCS.map(h => ({ do: 'del', path: AD + '.computers[name=' + h + '].laps' })), PCS.map(h => ({ do: 'lapsnever', dev: h })), PCS.map(gpr), PCS.map(h => ({ do: 'lapsage', dev: h, days: 2 }))),
  probes: PCS.map(h => ({ t: 'lapsread', host: h, user: 'y.mercier', encrypted: true })),
  roots: PCS.map(h => ({ probe: { t: 'lapspolicy', host: h, decryptor: LECT } })),
  fix: [set(gpo('.links[target=' + OU_PC + '].enabled'), true)].concat(PCS.map(gpr)),
  verify: [V_READ],
  verifyText: 'Avec y.mercier depuis PC-ADM, lis le mot de passe de PC-01 ou PC-02 : la source doit être EncryptedPassword. ' + PWD2,
  traps: ['Retirer seulement la vieille GPO : plus rien ne gère le mot de passe, et la valeur en clair reste valable.', 'Effacer l’attribut en clair sans changer le mot de passe : il a pu être lu.', 'Chercher les applets du module AdmPwd.PS : elles appartiennent à l’ancien LAPS, à installer à part.'],
  steps: ['GPO_LAPS_Ancien'],
  optimal: ['Get-LapsADPassword : Source LegacyLapsCleartextPassword', 'Journal LAPS du poste : Legacy LAPS', 'Lien de GPO_LAPS désactivé sur Postes', 'Réactiver le lien, gpupdate /force', 'Relire : EncryptedPassword'] });

/* ======================= PANNES : gMSA ET TÂCHE PLANIFIÉE ======================= */
const NO_GMSA = [set(AD + '.gmsas', []), set(FIC + '.localGroups', {}), set(FIC + '.tasks', []), { do: 'ntfsdir', dev: 'SRV-FIC', path: 'C:\\Scripts', inherit: false, acl: SYS }];
add({ id: 'gmsa_cle_kds', base: 'ch14', track: SEC, origin: 'classique', level: 2, title: 'Création du gMSA refusée : clé KDS pas encore utilisable', skills: ['ad-install', 'diag'],
  ticket: tk('Admin TSSR', 'Impossible de créer un compte de service géré',
    'Bonjour, je prépare la sauvegarde de SRV-FIC avec un gMSA nommé ' + SVC + ', réservé au groupe GG_Serveurs_Sauvegarde. New-ADServiceAccount me répond « Key does not exist ». J’ai pourtant créé la clé racine KDS juste avant, avec -EffectiveImmediately. Peux-tu créer le compte et vérifier que SRV-FIC sait l’utiliser ? On n’a qu’un seul contrôleur de domaine à Toulouse.'),
  cause: 'Malgré son nom, -EffectiveImmediately ne rend pas la clé utilisable tout de suite : Active Directory attend 10 heures, le temps que la clé soit répliquée sur tous les contrôleurs. Avant ce délai, aucun gMSA ne peut être créé.',
  solution: 'Avec un seul contrôleur de domaine, on peut antidater la clé : Add-KdsRootKey -EffectiveTime ((Get-Date).AddHours(-10)). Sinon, attendre 10 heures. Puis New-ADServiceAccount -Name ' + SVC + ' -DNSHostName gmsa-backup.toulouse.local -PrincipalsAllowedToRetrieveManagedPassword GG_Serveurs_Sauvegarde, et Test-ADServiceAccount sur SRV-FIC.',
  hints: ['La clé existe-t-elle vraiment ? Get-KdsRootKey sur SRV-DC1 donne sa date d’effet.', 'Le délai de 10 heures protège les domaines à plusieurs contrôleurs. Combien y en a-t-il ici ?', 'Add-KdsRootKey accepte -EffectiveTime : une date d’il y a 10 heures rend la clé utilisable aussitôt.'],
  inject: NO_GMSA.concat([set(AD + '.kdsKeys', []), { do: 'kds', hours: 10 }]),
  probes: [{ t: 'kdskey' }, { t: 'gmsa', name: SVC }, { t: 'gmsatest', host: 'SRV-FIC', name: SVC }],
  roots: [{ probe: P_GMSA }],
  fix: [{ do: 'kds' }, set(AD + '.gmsas', [{ name: SVC, dns: 'gmsa-backup.toulouse.local', principals: ['GG_Serveurs_Sauvegarde'], enabled: true }])],
  workarounds: { serveur: [{ do: 'kds' }, set(AD + '.gmsas', [{ name: SVC, dns: 'gmsa-backup.toulouse.local', principals: ['SRV-FIC$'], enabled: true }])] },
  verify: ['gmsatest:SRV-FIC:' + SVC],
  verifyText: 'Sur SRV-FIC, teste le compte : Test-ADServiceAccount -Identity ' + SVC + ' doit renvoyer True.',
  traps: ['Antidater la clé dans un domaine à plusieurs contrôleurs : un contrôleur qui n’a pas encore reçu la clé fournira des mots de passe faux.', 'Se rabattre sur un compte utilisateur classique : on retrouve un mot de passe à gérer.'],
  optimal: ['Get-KdsRootKey : date d’effet', 'Comprendre le délai de 10 heures', 'Un seul contrôleur : Add-KdsRootKey antidatée', 'New-ADServiceAccount pour GG_Serveurs_Sauvegarde', 'Test-ADServiceAccount sur SRV-FIC : True'] });

add({ id: 'gmsa_principal', base: 'ch14', track: SEC, origin: 'classique', level: 3, title: 'gMSA : le serveur n’est plus autorisé à récupérer le mot de passe', skills: ['agdlp', 'diag'],
  ticket: tk('Responsable informatique', 'La sauvegarde de cette nuit n’a pas tourné',
    'Bonjour, ce matin aucun dossier de sauvegarde. La tâche ' + TASK + ' affiche un résultat bizarre, un très grand nombre. Un collègue a « resserré les droits » du compte de service hier. Le script n’a pas été touché.'),
  cause: 'L’attribut PrincipalsAllowedToRetrieveManagedPassword du gMSA ne contient plus le groupe GG_Serveurs_Sauvegarde, mais le compte de l’administrateur tssr. C’est le serveur qui va chercher le mot de passe du gMSA, pas la personne qui l’administre : SRV-FIC est refusé et la tâche ne peut pas ouvrir de session.',
  solution: 'Set-ADServiceAccount -Identity ' + SVC + ' -PrincipalsAllowedToRetrieveManagedPassword GG_Serveurs_Sauvegarde, vérifier sur SRV-FIC avec Test-ADServiceAccount, puis relancer la tâche.',
  hints: ['Le script n’a pas changé : la tâche a-t-elle seulement réussi à ouvrir une session avec son compte ?', 'Test-ADServiceAccount sur SRV-FIC, puis Get-ADServiceAccount ' + SVC + ' -Properties PrincipalsAllowedToRetrieveManagedPassword.', 'Qui a besoin du mot de passe d’un gMSA ? Le serveur, par son groupe.'],
  inject: [set(AD + '.gmsas[name=' + SVC + '].principals', ['tssr']), { do: 'task', dev: 'SRV-FIC', name: TASK, night: true, clean: 'E:\\Sauvegardes' }],
  probes: [{ t: 'gmsatest', host: 'SRV-FIC', name: SVC }, P_TASK],
  roots: [{ probe: P_GMSA }],
  fix: [set(AD + '.gmsas[name=' + SVC + '].principals', ['GG_Serveurs_Sauvegarde'])],
  workarounds: { serveur: [set(AD + '.gmsas[name=' + SVC + '].principals', ['SRV-FIC$'])] },
  verify: [V_TASK], verifyText: 'Cahier de tests : ' + taskTest + '.',
  traps: ['Autoriser directement SRV-FIC$ fonctionne, mais sort du modèle par groupe : le prochain serveur de sauvegarde sera oublié.', 'Remplacer le gMSA par un compte utilisateur avec un mot de passe enregistré.'],
  optimal: ['Get-ScheduledTaskInfo : échec d’ouverture de session', 'Test-ADServiceAccount sur SRV-FIC : False', 'Lire PrincipalsAllowedToRetrieveManagedPassword', 'Remettre GG_Serveurs_Sauvegarde', 'Relancer la tâche : 0'] });

add({ id: 'gmsa_jeton', base: 'ch14', track: SEC, origin: 'classique', level: 3, title: 'gMSA refusé : le serveur ignore encore son nouveau groupe', skills: ['agdlp', 'diag'],
  ticket: tk('Admin TSSR', 'Test-ADServiceAccount répond False sans raison',
    'Bonjour, SRV-FIC avait disparu du groupe GG_Serveurs_Sauvegarde. Je l’y ai remis il y a une heure, j’ai vérifié deux fois : il est bien membre et le gMSA autorise bien ce groupe. Pourtant Test-ADServiceAccount répond toujours False sur le serveur, et la tâche de sauvegarde échoue. J’ai même fait un gpupdate.'),
  cause: 'SRV-FIC présente au contrôleur un ticket Kerberos obtenu avant son ajout au groupe. Les groupes d’un compte ordinateur, comme ceux d’un utilisateur, sont lus à l’ouverture de session : tant que le ticket n’est pas renouvelé, le contrôleur ne voit pas GG_Serveurs_Sauvegarde.',
  solution: 'Renouveler le ticket du compte ordinateur : redémarrer SRV-FIC, ou sans coupure klist -li 0x3e7 purge dans une console administrateur du serveur. Puis Test-ADServiceAccount (True) et relancer la tâche.',
  hints: ['La configuration dans l’annuaire est bonne. Le serveur, lui, sait-il qu’il est dans ce groupe ?', 'Un utilisateur ajouté à un groupe doit rouvrir sa session. Et un ordinateur ?', 'Redémarre SRV-FIC, ou vide les tickets de la session système (0x3e7) avec klist.'],
  inject: [{ do: 'comptoken', dev: 'SRV-FIC', without: 'GG_Serveurs_Sauvegarde' }, { do: 'task', dev: 'SRV-FIC', name: TASK, night: true, clean: 'E:\\Sauvegardes' }],
  probes: [{ t: 'gmsatest', host: 'SRV-FIC', name: SVC }, P_TASK],
  roots: [{ probe: P_GMSA }, { probe: { t: 'gmsatest', host: 'SRV-FIC', name: SVC } }],
  fix: [{ do: 'comptoken', dev: 'SRV-FIC' }],
  fixes: { redemarrage: [{ do: 'reboot', dev: 'SRV-FIC' }] },
  workarounds: { serveur: [set(AD + '.gmsas[name=' + SVC + '].principals', ['SRV-FIC$'])] },
  verify: [V_TASK], verifyText: 'Cahier de tests : ' + taskTest + '.',
  traps: ['klist purge sans -li 0x3e7 ne vide que les tickets de ta propre session, pas ceux du serveur.', 'gpupdate ne renouvelle pas les groupes d’un ordinateur.', 'Recréer le gMSA : il n’a aucun problème.'],
  optimal: ['Vérifier le groupe et le gMSA : corrects', 'Test-ADServiceAccount sur SRV-FIC : False', 'Penser au ticket du compte ordinateur', 'klist -li 0x3e7 purge, ou redémarrage', 'Test : True, relancer la tâche : 0'] });

add({ id: 'gmsa_journal_mir', base: 'ch14', track: SEC, origin: 'vécue', level: 3, title: 'Sauvegarde en échec : le journal est dans le dossier en miroir', skills: ['ntfs-partage', 'diag'],
  ticket: tk('Responsable informatique', 'Sauvegarde : les fichiers sont là, mais la tâche est en erreur',
    'Bonjour, tous les fichiers de D:\\Partages sont bien dans le dossier de sauvegarde du jour. Pourtant la tâche ' + TASK + ' se termine en erreur chaque nuit depuis que quelqu’un a « rangé le journal avec la sauvegarde ». La supervision m’alerte tous les matins. Je veux une vraie correction, pas une alerte coupée.'),
  cause: 'Le journal de robocopy est écrit dans le dossier de destination. Avec /MIR, robocopy supprime de la destination tout ce qui n’existe pas à la source : il tente donc de supprimer son propre journal, ouvert, et échoue. Le code de retour dépasse 8 et le script signale l’erreur.',
  solution: 'Dans C:\\Scripts\\backup.ps1, écrire le journal hors de la destination : $Log = "E:\\Sauvegardes\\logs\\backup_$(Get-Date -Format yyyyMMdd).log". Relancer la tâche et vérifier le résultat 0.',
  hints: ['Lis le journal de la sauvegarde : quel fichier pose problème ?', 'Que fait l’option /MIR d’un fichier présent dans la destination et absent de la source ?', 'Le journal doit sortir du dossier de destination : E:\\Sauvegardes\\logs existe déjà.'],
  inject: [{ do: 'winfile', dev: 'SRV-FIC', path: PS1, content: script({ log: '$Dest\\backup.log' }) }, { do: 'task', dev: 'SRV-FIC', name: TASK, night: true, clean: 'E:\\Sauvegardes' }],
  probes: [P_TASK],
  roots: [{ probe: { t: 'svcpriv', host: 'SRV-FIC', user: SVC_FULL, backup: true } }, { probe: P_TASK }],
  fix: [{ do: 'winfile', dev: 'SRV-FIC', path: PS1, content: script() }],
  verify: [V_TASK], verifyText: 'Cahier de tests : ' + taskTest + '.',
  traps: ['Finir le script par « exit 0 » dans tous les cas : l’alerte disparaît, et les vraies pannes aussi.', 'Croire que tout code de robocopy différent de 0 est une erreur : 1 veut dire « fichiers copiés ».'],
  optimal: ['Get-ScheduledTaskInfo : code 8 ou plus', 'Lire le journal : suppression du journal refusée', 'Lire backup.ps1 : journal dans la destination de /MIR', 'Déplacer le journal dans E:\\Sauvegardes\\logs', 'Relancer la tâche : 0'] });

add({ id: 'gmsa_script_ouvert', base: 'ch14', track: SEC, origin: 'classique', level: 2, title: 'Script de sauvegarde modifiable par tous', skills: ['ntfs-partage', 'diag'],
  ticket: tk('Responsable sécurité', 'C:\\Scripts sur SRV-FIC : porte ouverte',
    'Bonjour, l’audit signale que n’importe quel compte du domaine peut modifier C:\\Scripts\\backup.ps1, que la tâche de sauvegarde exécute chaque nuit avec des droits étendus. Le droit aurait été ajouté « pour que le compte de service puisse lire le script ». Fermez cette porte, sans casser la sauvegarde.'),
  cause: 'L’ACL de C:\\Scripts donne « Modification » aux Utilisateurs authentifiés. Qui modifie le script fait exécuter ce qu’il veut par le gMSA, opérateur de sauvegarde : il peut lire tous les fichiers du serveur, même ceux qui lui sont interdits.',
  solution: 'icacls C:\\Scripts /remove "Utilisateurs authentifiés", puis icacls C:\\Scripts /grant \'TOULOUSE\\' + SVC + '$:(OI)(CI)RX\' (guillemets simples en PowerShell, à cause du $) : le gMSA n’a besoin que de lire et d’exécuter. Relancer la tâche pour vérifier.',
  hints: ['icacls C:\\Scripts montre qui peut écrire.', 'De quel droit le compte de la tâche a-t-il besoin sur son script ? Lire et exécuter, rien de plus.', 'Retire le droit en trop, puis donne au gMSA son propre droit de lecture. Dans cet ordre, la sauvegarde ne s’arrête que quelques secondes.'],
  inject: [{ do: 'ntfsdir', dev: 'SRV-FIC', path: 'C:\\Scripts', inherit: false, acl: SYS.concat([ace('Utilisateurs authentifiés', 'Modify')]) }],
  probes: [{ t: 'acllocked', host: 'SRV-FIC', path: 'C:\\Scripts', reader: SVC_FULL }, P_TASK],
  roots: [{ probe: { t: 'svcpriv', host: 'SRV-FIC', user: SVC_FULL, backup: true } }, { probe: { t: 'acllocked', host: 'SRV-FIC', path: 'C:\\Scripts', reader: SVC_FULL } }],
  fix: [{ do: 'ntfsdir', dev: 'SRV-FIC', path: 'C:\\Scripts', inherit: false, acl: ACL_LOCK }],
  workarounds: { admin: [set(FIC + '.localGroups', { [OPS]: [SVC_FULL], Administrateurs: [SVC_FULL] }), { do: 'ntfsdir', dev: 'SRV-FIC', path: 'C:\\Scripts', inherit: false, acl: SYS }] },
  verify: [V_TASK], verifyText: 'Cahier de tests : contrôle l’ACL avec icacls C:\\Scripts, puis ' + taskTest + '.',
  traps: ['Retirer le droit sans en donner un au gMSA : la porte est fermée, et la sauvegarde aussi.', 'Mettre le gMSA dans Administrateurs pour qu’il lise le script : on remplace un trou par un autre.'],
  steps: ['^icacls C:.Scripts .*Utilisateurs authentifiés', '^icacls C:.Scripts .*gMSA-BACKUP'],
  optimal: ['icacls C:\\Scripts : Utilisateurs authentifiés (M)', 'Retirer cette entrée', 'Lecture et exécution pour le gMSA', 'Relancer la tâche : 0'] });

add({ id: 'gmsa_admin_domaine', base: 'ch14', track: SEC, origin: 'vécue', level: 3, title: 'Compte de sauvegarde membre des Admins du domaine', skills: ['agdlp', 'ad-compte', 'diag'],
  ticket: tk('Responsable sécurité', 'Rapport d’audit : ' + SVC + '$ est Admin du domaine',
    'Bonjour, le rapport d’audit de l’annuaire signale que le compte de service ' + SVC + '$ est membre des Admins du domaine. Il ne sauvegarde qu’un seul serveur, SRV-FIC. Ramenez-le au strict nécessaire, mais la sauvegarde de ce soir doit passer.'),
  cause: 'Le gMSA a été ajouté aux Admins du domaine pour que la sauvegarde puisse lire tous les dossiers. Le script utilise robocopy /B, qui demande seulement les privilèges de sauvegarde : le groupe local Opérateurs de sauvegarde de SRV-FIC suffit.',
  solution: 'Retirer ' + SVC + '$ des Admins du domaine (Remove-ADGroupMember), puis sur SRV-FIC : net localgroup "' + OPS + '" TOULOUSE\\' + SVC + '$ /add. Relancer la tâche et vérifier le résultat 0.',
  hints: ['Pourquoi ce compte avait-il besoin d’être administrateur ? Lis le script : que demande l’option /B ?', 'Un groupe local de Windows donne le droit de sauvegarder tous les fichiers, sans être administrateur.', 'Retire-le des Admins du domaine, ajoute-le au groupe local de SRV-FIC, puis prouve que la tâche passe toujours.'],
  inject: [push(AD + '.groups[name=Admins du domaine].members', SVC + '$'), set(FIC + '.localGroups', {}), { do: 'task', dev: 'SRV-FIC', name: TASK, night: true, clean: 'E:\\Sauvegardes' }],
  probes: [{ t: 'svcpriv', host: 'SRV-FIC', user: SVC_FULL, domainOnly: true }, P_TASK],
  roots: [{ probe: { t: 'svcpriv', host: 'SRV-FIC', user: SVC_FULL, backup: true } }],
  fix: [{ do: 'ad.member.del', domain: 'toulouse.local', group: 'Admins du domaine', member: SVC + '$' }, set(FIC + '.localGroups', { [OPS]: [SVC_FULL] })],
  workarounds: { admin: [{ do: 'ad.member.del', domain: 'toulouse.local', group: 'Admins du domaine', member: SVC + '$' }, set(FIC + '.localGroups', { Administrateurs: [SVC_FULL] })] },
  verify: [V_TASK], verifyText: 'Cahier de tests : ' + taskTest + '.',
  traps: ['Le retirer des Admins du domaine sans rien donner à la place : la sauvegarde échoue ce soir.', 'Le mettre dans Administrateurs de SRV-FIC : mieux que le domaine, mais encore bien plus que nécessaire.'],
  steps: ['Opérateurs de sauvegarde.*gMSA-BACKUP|gMSA-BACKUP.*Opérateurs de sauvegarde', 'Admins du domaine.*retrait de gMSA-BACKUP', '^Remove-ADGroupMember\\b.*gMSA-BACKUP'],
  optimal: ['Get-ADGroupMember "Admins du domaine"', 'Lire backup.ps1 : robocopy /B', 'Ajouter le gMSA aux Opérateurs de sauvegarde de SRV-FIC', 'Le retirer des Admins du domaine', 'Relancer la tâche : 0'] });
})(typeof globalThis !== 'undefined' ? globalThis : window);
