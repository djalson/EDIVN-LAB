/* ============================================================================
   Chapitre 15 : voir et prouver (stratégie d'audit Windows, journaux, transfert d'événements WEF). Mécanique : docs/CHANTIERS.md.

   SIM.WORLDS.ch15 : START (avant le chantier) puis BUILD (ce que la mise en place construit).
   Source : SRV-DC1. Collecteur : SRV-FIC (en production, on dédie un serveur : voir « traps » de la mise en place).
   Origine : compte rendu HARDEN-TP1 (audit avancé, puis WEF en bonus). Chaque panne porte `origin` :
     'vécue'     : incident écrit dans un compte rendu ;
     'constat'   : relevé dans un rapport d'audit, sans incident ;
     'classique' : piège documenté par Microsoft ou courant en production.
   ============================================================================ */
(function (g) {
'use strict';
const SIM = g.SIM, U = SIM.U, AU = SIM.audit; const add = f => SIM.faults.push(f);
SIM.WORLDS = SIM.WORLDS || {};
const ROOT = 'DC=toulouse,DC=local', OU_DC = 'OU=Domain Controllers,' + ROOT, OU_IT = 'OU=Informatique,OU=Utilisateurs,' + ROOT;
const AD = 'SRV-DC1.win.ad', DDCP = 'Default Domain Controllers Policy', WEFG = 'GPO-WEF-Sources', SUB = 'WEF-DC-Securite';
const URL_OK = 'Server=http://SRV-FIC.toulouse.local:5985/wsman/SubscriptionManager/WEC,Refresh=60';
const REQ = ['cptuser', 'grpsecu', 'ouvrir', 'kerbauth', 'modifaudit'];
const IDS = [1102, 4625, 4720, 4724, 4726, 4727, 4728, 4729, 4730, 4732, 4740, 4756, 4771];
const tk = (from, subject, body) => ({ from, subject, body, site: 'toulouse' });
const gpo = (id, name, order, settings) => ({ id, name, enabled: true, userEnabled: true, compEnabled: true, links: [{ target: OU_DC, enforced: false, enabled: true, order }], secFilter: ['Utilisateurs authentifiés'], readers: ['Utilisateurs authentifiés'], settings });
const set = (gp, id, value) => ({ do: 'audit.gpo', gpo: gp, id, value });
const GPUP = { do: 'gpupdate', dev: 'SRV-DC1', user: 'Administrateur' }, BOOT = { do: 'reboot', dev: 'SRV-DC1' };
const H = 3600, D = 86400;

/* modèle d'abonnement laissé sur le collecteur : celui de la documentation, avec ses trois défauts pour des contrôleurs de domaine */
const XML = ['<Subscription xmlns="http://schemas.microsoft.com/2006/03/windows/events/subscription">', '  <SubscriptionId>' + SUB + '</SubscriptionId>', '  <SubscriptionType>SourceInitiated</SubscriptionType>', '  <Description>Modèle à adapter avant usage</Description>', '  <Enabled>true</Enabled>',
  '  <Uri>http://schemas.microsoft.com/wbem/wsman/1/windows/EventLog</Uri>', '  <ConfigurationMode>Normal</ConfigurationMode>', '  <Query><![CDATA[', '    <QueryList><Query Id="0"><Select Path="Security">*[System[(EventID=4720 or EventID=4726)]]</Select></Query></QueryList>', '  ]]></Query>', '  <ReadExistingEvents>false</ReadExistingEvents>',
  '  <TransportName>http</TransportName>', '  <ContentFormat>RenderedText</ContentFormat>', '  <LogFile>ForwardedEvents</LogFile>', '  <AllowedSourceDomainComputers>O:NSG:NSD:(A;;GA;;;DC)(A;;GA;;;NS)</AllowedSourceDomainComputers>', '</Subscription>'].join('\r\n');

/* ------------------------------------------------------------------ point de départ */
const START = [
  { do: 'set', path: 'SRV-DC1.win.audit', value: {} },
  { do: 'set', path: 'SRV-DC1.win.svc.WinRM', value: { state: 'running', start: 'auto' } },
  { do: 'set', path: 'SRV-FIC.win.svc.WinRM', value: { state: 'running', start: 'auto' } },
  { do: 'set', path: 'SRV-FIC.win.svc.Wecsvc', value: { state: 'stopped', start: 'manual' } },
  { do: 'push', path: 'SRV-FIC.win.fw.rules', item: { id: 'winrm-http', name: U.av('audit-regle-winrm', 'Gestion à distance de Windows (HTTP-Entrée)'), enabled: true, dir: 'in', action: 'allow', profiles: ['domain', 'private'], proto: 'TCP', lport: '5985', group: 'Gestion à distance de Windows' } },
  { do: 'push', path: AD + '.groups', item: { name: AU.READERS, scope: 'DomainLocal', builtin: true, ou: 'CN=Builtin,' + ROOT, members: [] } },
  /* deux groupes prédéfinis, absents du monde sain : un contrôleur n'est pas membre des ordinateurs du domaine */
  { do: 'push', path: AD + '.groups', item: { name: AU.G_COMP, scope: 'Global', ou: 'CN=Users,' + ROOT, members: ['SRV-FIC$', 'PC-01$', 'PC-02$', 'PC-ADM$'] } },
  { do: 'push', path: AD + '.groups', item: { name: AU.G_DC, scope: 'Global', ou: 'CN=Users,' + ROOT, members: ['SRV-DC1$'] } },
  { do: 'push', path: AD + '.gpos', item: gpo('GPO5', DDCP, 1, []) },
  { do: 'set', path: 'SRV-FIC._rt.userFiles', value: { ['C:\\WEF\\' + SUB + '.xml']: XML } },
  GPUP
];
/* ------------------------------------------------------------------ construction de référence */
const BUILD = [].concat(
  REQ.map(k => set(DDCP, 'audit.adv.' + k, 'SF')),
  [set(DDCP, 'audit.force', 1), set(DDCP, 'evtlog.security.maxKB', AU.MAX_KB),
    { do: 'push', path: AD + '.gpos', item: gpo('GPO6', WEFG, 2, []) }, set(WEFG, 'wef.submgr', URL_OK),
    { do: 'push', path: AD + '.groups[name=' + AU.READERS + '].members', item: AU.NS },
    { do: 'set', path: 'SRV-FIC.win.wec', value: { subs: [{ id: SUB, desc: 'Événements de sécurité des contrôleurs de domaine', enabled: true, mode: 'MinLatency', ids: IDS, sources: ['SRV-DC1'], existing: false }] } },
    { do: 'set', path: 'SRV-FIC.win.svc.Wecsvc', value: { state: 'running', start: 'auto-delayed' } },
    BOOT]);
/* le monde de référence tourne depuis deux jours quand la panne arrive */
SIM.WORLDS.ch15 = { ch: 15, title: 'Voir et prouver : stratégie d’audit, journaux et transfert d’événements', steps: START.concat(BUILD, [{ do: 'audit.age', sec: 2 * D }]) };

const SEC = 'securisation', DC = 'SRV-DC1', COL = 'SRV-FIC';
const READ = 'journal Événements transférés de SRV-FIC (Observateur d’événements, ou Get-WinEvent -LogName ForwardedEvents)';
const flow = evs => ({ t: 'audit.flow', src: DC, dev: COL, evs });
const policy = { t: 'audit.pol', dev: DC, subs: REQ };
const seen = (id, ageSec, o) => Object.assign({ do: 'audit.ev', dev: DC, id, ageSec, fwd: COL }, o);

/* le contact est perdu depuis six heures ; un groupe vient d'être créé sur le contrôleur, l'événement attend de partir */
const NIGHT = [GPUP, { do: 'audit.age', sec: 6 * H }, { do: 'push', path: AD + '.groups', item: { name: 'GG_Prestataires', scope: 'Global', ou: 'OU=Groupes,' + ROOT, members: ['d.moreau'] } }, { do: 'audit.ev', dev: DC, id: 4727, ageSec: 50 * 60, actor: 'tssr', group: 'GG_Prestataires', live: 1 }, { do: 'audit.ev', dev: DC, id: 4728, ageSec: 48 * 60, actor: 'tssr', group: 'GG_Prestataires', member: 'd.moreau', live: 1 }];

/* ======================= MISSION DE MISE EN PLACE ======================= */
add({ id: 'audit_mise_en_place', kind: 'setup', track: SEC, origin: 'vécue', level: 3, par: 3000, title: 'Mise en place : audit du contrôleur et centralisation des journaux', skills: ['gpo', 'diag-gpo', 'ad-compte', 'diag'],
  ticket: tk('Responsable sécurité', 'Chantier : voir et prouver ce qui se passe sur le contrôleur',
    'Bonjour, après un incident, on veut pouvoir dire qui a fait quoi sur l’annuaire, même si le contrôleur est touché. Voici le cahier des charges :\n' +
    '1. Audit avancé dans la GPO « Default Domain Controllers Policy », en Succès et Échec : comptes d’utilisateur, groupes de sécurité, ouverture de session, authentification Kerberos, modification de la stratégie d’audit.\n' +
    '2. Dans la même GPO, l’option de sécurité qui donne la priorité aux sous-catégories sur les anciennes catégories, et un journal Sécurité de 4 194 240 Ko.\n' +
    '3. SRV-FIC devient collecteur : service de collecte configuré pour survivre à un redémarrage.\n' +
    '4. Une GPO « GPO-WEF-Sources », liée à l’OU Domain Controllers, indique au contrôleur l’adresse du collecteur : Server=http://<nom complet du collecteur>:5985/wsman/SubscriptionManager/WEC,Refresh=60\n' +
    '5. Le compte SERVICE RÉSEAU du contrôleur doit pouvoir lire le journal Sécurité (groupe intégré des lecteurs de journaux).\n' +
    '6. Un abonnement « WEF-DC-Securite », initié par la source, pour SRV-DC1, latence minimale, limité aux ID 1102, 4625, 4720, 4724, 4726, 4727, 4728, 4729, 4730, 4732, 4740, 4756, 4771. Pas de 4624 : trop de volume. Un collègue a laissé un modèle dans C:\\WEF sur SRV-FIC, à relire avant usage.\n' +
    'Tu valides en créant puis en supprimant un compte de test sur le contrôleur : les deux événements doivent arriver sur le collecteur.'),
  cause: 'Mission de mise en place : rien n’était cassé. Le contrôleur n’auditait que les réglages d’usine, son journal Sécurité tenait quelques heures, et rien ne partait vers un autre serveur : un attaquant qui efface le journal effaçait les preuves.',
  solution: 'GPO Default Domain Controllers Policy : 5 sous-catégories avancées en Succès et Échec, option « Audit : force les paramètres de sous-catégorie… » activée, taille maximale du journal Sécurité 4 194 240 Ko. Sur SRV-FIC : wecutil qc /q. GPO-WEF-Sources liée à Domain Controllers : « Configurer le Gestionnaire d’abonnements cible ». SERVICE RÉSEAU ajouté au groupe Lecteurs des journaux d’événements. gpupdate /force puis redémarrage de SRV-DC1. Abonnement WEF-DC-Securite sur SRV-FIC (latence minimale, 13 ID, source SRV-DC1 ou Contrôleurs de domaine).',
  hints: ['Avance dans l’ordre du cahier des charges : ce qu’on écrit (audit), combien de temps on le garde (taille), puis comment on l’envoie (collecteur, GPO, droit de lecture, abonnement).', 'Vérifie chaque maillon : auditpol /get /category:* sur SRV-DC1, wecutil gr WEF-DC-Securite sur SRV-FIC, et le journal Microsoft-Windows-Forwarding/Operational de SRV-DC1 (100 = abonnement reçu, 102 = journal illisible, 105 = collecteur injoignable).', 'Le droit donné à SERVICE RÉSEAU par un groupe n’est pris en compte qu’au redémarrage de SRV-DC1. Et dans le modèle XML, l’alias DC veut dire « ordinateurs du domaine » : les contrôleurs n’en font pas partie (alias DD, ou choix de SRV-DC1 dans la fenêtre Abonnements).'],
  inject: START, needsReboot: true,   /* le droit de SERVICE RÉSEAU n'est pris en compte qu'au redémarrage : il ne coûte rien */
  probes: [
    { t: 'audit.gpcover', dev: DC, subs: REQ, label: 'Audit avancé appliqué sur SRV-DC1 par GPO : comptes, groupes, sessions, Kerberos et stratégie d’audit en Succès et Échec' },
    { t: 'audit.gpval', dev: DC, id: 'audit.force', eq: 1, label: 'Sur SRV-DC1, les sous-catégories d’audit l’emportent sur les anciennes catégories' },
    { t: 'audit.keep', dev: DC, hours: 72, label: 'Le journal Sécurité du contrôleur garde au moins trois jours' },
    { t: 'audit.collector', dev: COL, auto: true, label: 'SRV-FIC collecte, et collectera encore après un redémarrage' },
    { t: 'audit.contact', dev: DC, to: COL, label: 'SRV-DC1 connaît l’adresse du collecteur et le joint' },
    { t: 'audit.reader', dev: DC, label: 'SERVICE RÉSEAU lit le journal Sécurité de SRV-DC1' },
    { t: 'audit.sub', dev: COL, id: SUB, src: DC, label: 'Abonnement WEF-DC-Securite actif, SRV-DC1 autorisé' },
    { t: 'audit.sub', dev: COL, id: SUB, ids: IDS, noIds: [4624], label: 'Filtre : les 13 ID demandés, sans 4624' },
    { t: 'audit.sub', dev: COL, id: SUB, mode: 'MinLatency', label: 'Latence minimale' }
  ],
  roots: [{ probe: { t: 'audit.gpval', dev: DC, id: 'evtlog.security.maxKB' } }, { probe: flow([4720, 4726]) }],
  fix: BUILD,
  verify: ['fwd:' + COL + ':4720', 'fwd:' + COL + ':4726'], verifyAll: true,
  checks: ['auditpol /get /category:* (SRV-DC1)', 'wevtutil gl Security (SRV-DC1 : maxSize)', 'net localgroup "Lecteurs des journaux d\'événements" (SRV-DC1)', 'Get-WinEvent -LogName Microsoft-Windows-Forwarding/Operational (SRV-DC1 : 100, 102 ou 105)', 'wecutil gr WEF-DC-Securite (SRV-FIC)', 'Get-WinEvent -LogName ForwardedEvents (SRV-FIC)'],
  verifyText: 'Cahier de tests : crée un compte de test dans l’annuaire, supprime-le, patiente 30 secondes, puis retrouve les deux événements (création et suppression) dans le ' + READ + '.',
  traps: ['Régler une seule sous-catégorie avancée dans une GPO efface les réglages d’usine : ce qu’aucune GPO ne définit n’est plus audité. D’où la liste complète du cahier des charges.', 'Tester seulement sur le contrôleur : l’événement y est toujours, cela ne prouve pas qu’il est parti.', 'Redémarrer le service WinRM ne suffit pas à faire prendre en compte le groupe : il faut redémarrer le contrôleur.', 'En production, le collecteur est un serveur dédié et protégé comme un contrôleur (niveau 0), pas un serveur de fichiers : celui qui l’administre lit et peut effacer les preuves.'],
  optimal: ['Régler l’audit avancé, l’option de priorité et la taille du journal dans la GPO des contrôleurs', 'wecutil qc sur SRV-FIC', 'Créer et lier GPO-WEF-Sources', 'Ajouter SERVICE RÉSEAU aux Lecteurs des journaux d’événements', 'Créer l’abonnement WEF-DC-Securite', 'gpupdate /force puis redémarrage de SRV-DC1', 'Créer et supprimer un compte de test, lire les deux événements sur SRV-FIC'] });

/* ======================= PANNES (monde de référence ch15) ======================= */
add({ id: 'audit_journal_ecrase', base: 'ch15', track: SEC, origin: 'classique', level: 1, title: 'Journal Sécurité trop petit : les preuves sont écrasées', skills: ['gpo', 'diag-gpo', 'diag'],
  ticket: tk('Responsable sécurité', 'Le journal du contrôleur ne remonte qu’à une demi-heure',
    'Bonjour, je cherche sur SRV-DC1 qui a supprimé hier le compte « stagiaire3 ». Le journal Sécurité ne contient que la dernière demi-heure. Je retrouve l’événement sur le collecteur, mais notre règle est claire : le contrôleur doit garder trois jours de journal. Personne ne l’a effacé, il n’y a pas de 1102. Merci de rétablir ça.'),
  cause: 'La taille maximale du journal Sécurité a été ramenée à 20 480 Ko dans la Default Domain Controllers Policy. Avec l’audit activé, 20 Mo se remplissent en une demi-heure : quand le journal est plein, Windows écrase les événements les plus anciens.',
  solution: 'Default Domain Controllers Policy › Configuration ordinateur › Paramètres Windows › Paramètres de sécurité › Journal des événements › Taille maximale du journal de sécurité : 4 194 240 Ko, puis gpupdate /force sur SRV-DC1. Vérifier avec wevtutil gl Security (maxSize en octets).',
  hints: ['Pas de 1102, donc personne n’a effacé le journal. Que fait Windows quand un journal est plein ?', 'Lis la taille maximale du journal : wevtutil gl Security, ligne maxSize (en octets). Quelle GPO la fixe ?', 'Dans la Default Domain Controllers Policy, remets la taille maximale du journal de sécurité à 4 194 240 Ko, puis gpupdate /force.'],
  inject: [set(DDCP, 'evtlog.security.maxKB', 20480), GPUP, seen(4726, 26 * H, { actor: 'tssr', target: 'stagiaire3', only: 'fwd' }), seen(4724, 11 * 60, { actor: 'tssr', target: 'j.lambert' })],
  probes: [{ t: 'audit.keep', dev: DC, hours: 72 }],
  roots: [{ probe: { t: 'audit.gpkeep', dev: DC, hours: 72 } }],
  fix: [set(DDCP, 'evtlog.security.maxKB', AU.MAX_KB), GPUP],
  workarounds: { local: [{ do: 'set', path: 'SRV-DC1._rt.logKB', value: AU.MAX_KB }] },
  steps: ['Taille maximale du journal'],
  verify: ['evtlog:' + DC + ':Security'],
  verifyText: 'Relis la configuration du journal Sécurité de SRV-DC1 (wevtutil gl Security, ou les propriétés du journal) : la taille doit permettre de garder trois jours.',
  traps: ['Changer la taille sur le serveur (propriétés du journal ou wevtutil sl) ne tient pas : la GPO la remet à 20 Mo à la prochaine actualisation.', 'Réduire l’audit pour que le journal tienne plus longtemps : on garde trois jours de rien.'],
  optimal: ['Vérifier l’absence de 1102', 'wevtutil gl Security : maxSize = 20 971 520', 'Trouver la GPO qui fixe la taille', '4 194 240 Ko, puis gpupdate /force', 'Relire maxSize'] });

add({ id: 'audit_sans_verrouillage', base: 'ch15', track: SEC, origin: 'constat', level: 2, title: 'Des échecs en rafale et aucun verrouillage', skills: ['gpo-compte', 'ad-compte', 'diag'],
  ticket: tk('Responsable sécurité', 'Une rafale d’échecs sur svc-backup, et le compte n’est jamais verrouillé',
    'Bonjour, le collecteur a reçu, il y a une heure et demie, une rafale d’échecs d’ouverture de session (4625) sur le compte svc-backup. Quelqu’un, ou un programme, a essayé des dizaines de mots de passe. Ce qui m’inquiète : pas un seul événement 4740, donc le compte ne s’est jamais verrouillé. Notre règle est de cinq essais. Retrouvez pourquoi et corrigez. Le poste d’origine est déjà isolé, on s’en occupe.'),
  cause: 'Le seuil de verrouillage du compte vaut 0 dans la Default Domain Policy : 0 veut dire « jamais verrouillé ». On peut essayer autant de mots de passe qu’on veut, et l’événement 4740 ne peut pas apparaître.',
  solution: 'Default Domain Policy (liée à la racine du domaine) › Stratégies de comptes › Stratégie de verrouillage du compte › Seuil de verrouillage du compte : 5. Vérifier avec net accounts /domain.',
  hints: ['L’audit fonctionne : les 4625 arrivent. L’absence de 4740 dit quelque chose du domaine, pas du collecteur.', 'net accounts /domain affiche la stratégie de verrouillage réelle du domaine.', 'Le seuil est à 0 (« Jamais ») dans la Default Domain Policy. Remets 5.'],
  inject: [{ do: 'push', path: AD + '.gpos[name=Default Domain Policy].settings', item: { scope: 'computer', id: 'acct.lockoutThreshold', value: 0, label: 'Seuil de verrouillage du compte' } }, seen(4625, 95 * 60, { target: 'svc-backup', from: 'PC-02', n: 60, every: 3 })],
  probes: [{ t: 'policy', domain: 'toulouse.local', key: 'lockoutThreshold', eq: 5 }],
  roots: [{ any: [{ path: AD + '.gpos[name=Default Domain Policy].settings[id=acct.lockoutThreshold].value', eq: 5 }, { path: AD + '.gpos[name=Default Domain Policy].settings[id=acct.lockoutThreshold]', isNull: true }] }],
  fix: [{ do: 'set', path: AD + '.gpos[name=Default Domain Policy].settings[id=acct.lockoutThreshold].value', value: 5 }],
  steps: ['^runas\\b', '^Unlock-ADAccount\\b', '^net use\\b'],   /* verrouiller un compte pour la preuve, puis le déverrouiller */
  verify: ['netacc:*', 'fwd:' + COL + ':4740'],
  verifyText: 'Relis la stratégie de compte réelle du domaine (net accounts /domain), ou provoque un verrouillage et retrouve son événement 4740 sur le collecteur.',
  traps: ['Désactiver svc-backup arrête cette attaque-là, pas la suivante : aucun compte du domaine ne se verrouille.', 'Régler le seuil dans une GPO liée à une OU ne change rien : les stratégies de compte du domaine se lisent à la racine.'],
  optimal: ['Compter les 4625 et constater l’absence de 4740', 'net accounts /domain : seuil « Jamais »', 'Default Domain Policy : seuil à 5', 'Relire net accounts /domain'] });

add({ id: 'audit_wef_injoignable', base: 'ch15', track: SEC, origin: 'classique', level: 2, title: 'Le collecteur ne reçoit plus rien', skills: ['gpo', 'pare-feu-win', 'dns', 'diag'],
  vary: { v: [
    { key: 'adresse', cause: 'La GPO-WEF-Sources donne encore le nom d’un ancien collecteur, SRV-LOG, qui n’existe pas dans le DNS : le contrôleur ne sait pas où envoyer ses événements.', fixTxt: 'GPO-WEF-Sources › Modèles d’administration › Composants Windows › Transfert d’événements › Configurer le Gestionnaire d’abonnements cible : ' + URL_OK + ', puis gpupdate /force sur SRV-DC1.', hint: 'Le nom écrit dans l’événement 105 est-il celui du collecteur ? Corrige l’adresse dans GPO-WEF-Sources, puis gpupdate /force sur SRV-DC1.',
      inject: [set(WEFG, 'wef.submgr', URL_OK.replace('SRV-FIC', 'SRV-LOG'))].concat(NIGHT), fix: [set(WEFG, 'wef.submgr', URL_OK), GPUP] },
    { key: 'service', cause: 'Le service de collecte (Wecsvc) de SRV-FIC est resté en démarrage manuel. Le serveur a redémarré il y a quelques heures pour ses mises à jour : WinRM est revenu, Wecsvc non.', fixTxt: 'Sur SRV-FIC : wecutil qc /q (démarrage automatique différé, puis démarrage du service).', hint: 'Le port 5985 répond, mais qui collecte derrière ? Regarde l’état ET le type de démarrage de Wecsvc sur SRV-FIC, puis wecutil qc /q.',
      inject: [{ do: 'set', path: 'SRV-FIC.win.svc.Wecsvc', value: { state: 'stopped', start: 'manual' } }].concat(NIGHT), fix: [{ do: 'set', path: 'SRV-FIC.win.svc.Wecsvc', value: { state: 'running', start: 'auto-delayed' } }, GPUP] },
    { key: 'pare-feu', cause: 'La règle de pare-feu « Gestion à distance de Windows (HTTP-Entrée) » a été désactivée sur SRV-FIC : le port 5985 n’est plus joignable.', fixTxt: 'Sur SRV-FIC, réactiver la règle entrante « Gestion à distance de Windows (HTTP-Entrée) » (TCP 5985).', hint: 'Test-NetConnection SRV-FIC -Port 5985 depuis SRV-DC1 échoue. Réactive la règle entrante « Gestion à distance de Windows (HTTP-Entrée) » de SRV-FIC.',
      inject: [{ do: 'set', path: 'SRV-FIC.win.fw.rules[id=winrm-http].enabled', value: false }].concat(NIGHT), fix: [{ do: 'set', path: 'SRV-FIC.win.fw.rules[id=winrm-http].enabled', value: true }, GPUP] }] },
  ticket: tk('Responsable sécurité', 'Plus rien n’arrive sur le collecteur depuis des heures',
    'Bonjour, le journal Événements transférés de SRV-FIC est muet depuis plusieurs heures. Ce n’est pas le calme : le groupe GG_Prestataires a été créé il y a moins d’une heure sur l’annuaire et je ne le vois pas. Je n’ai plus aucune trace du contrôleur en dehors de lui-même. Il me faut ces événements, y compris ceux qui manquent.'),
  cause: '{{v.cause}}', solution: '{{v.fixTxt}} Les événements en attente sur le contrôleur partent dès que le contact revient. Vérifier avec wecutil gr WEF-DC-Securite et le journal Événements transférés.',
  hints: ['L’événement existe sur le contrôleur et pas sur le collecteur : le problème est entre les deux.', 'C’est la source qui appelle : lis sur SRV-DC1 le journal Microsoft-Windows-Forwarding/Operational. L’événement 105 donne l’adresse appelée et l’erreur.', '{{v.hint}}'],
  steps: ['GPO-WEF-Sources'],
  inject: '{{v.inject}}',
  probes: [flow([4727, 4728])],
  roots: [{ probe: { t: 'audit.collector', dev: COL, auto: true } }, { probe: { t: 'audit.contact', dev: DC, to: COL } }],
  fix: '{{v.fix}}',
  verify: ['fwd:' + COL + ':*'],
  verifyText: 'Un événement récent du contrôleur doit se lire dans le ' + READ + '.',
  workaroundNote: 'Le contact est revenu, mais le service Collecteur d’événements de Windows reste en démarrage manuel : la collecte s’arrêtera au prochain redémarrage.',
  traps: ['Recréer l’abonnement sur SRV-FIC : il n’a pas bougé, et il ne sert à rien tant que la source ne joint pas le collecteur.', 'Démarrer Wecsvc sans changer son type de démarrage : la panne revient au prochain redémarrage.'],
  optimal: ['Constater que l’événement est sur SRV-DC1 et pas sur SRV-FIC', 'Lire l’événement 105 sur SRV-DC1', 'Tester le nom, le port 5985, puis les services du collecteur', 'Corriger la cause', 'Vérifier l’arrivée des événements'] });

add({ id: 'audit_filtre_etroit', base: 'ch15', track: SEC, origin: 'classique', level: 2, title: 'Abonnement au filtre trop étroit : un ajout aux Admins passe inaperçu', skills: ['ad-compte', 'agdlp', 'diag'],
  ticket: tk('Responsable sécurité', 'Un ajout aux Admins du domaine n’est jamais remonté',
    'Bonjour, David Moreau a été ajouté hier par erreur aux Admins du domaine. C’est corrigé, mais le collecteur n’a rien montré : ni l’ajout, ni le retrait. Il reçoit pourtant bien les créations et suppressions de comptes. Un collègue avait « allégé » l’abonnement la semaine dernière. Tout ce qui touche aux groupes de sécurité doit remonter : ajout et retrait d’un membre, création et suppression d’un groupe.'),
  cause: 'L’abonnement WEF-DC-Securite ne demande plus que quelques ID : 4727 à 4730, 4732 et 4756 (groupes de sécurité) ont été retirés du filtre. Le contrôleur écrit bien 4728 et 4729, mais personne ne les lui demande.',
  solution: 'Sur SRV-FIC, remettre les ID de groupe dans le filtre de l’abonnement : 1102, 4625, 4720, 4724, 4726, 4727, 4728, 4729, 4730, 4732, 4740, 4756, 4771 (fenêtre Abonnements, ou wecutil ss WEF-DC-Securite /q:"…").',
  hints: ['Certains événements du contrôleur arrivent, d’autres non : la liaison fonctionne. Qui choisit ce qui part ?', 'L’ajout à un groupe global est l’événement 4728, le retrait 4729. Lis ce que l’abonnement demande : wecutil gs WEF-DC-Securite, ligne Query.', 'Ajoute 4727, 4728, 4729, 4730, 4732 et 4756 au filtre de l’abonnement, sans perdre les autres.'],
  inject: [{ do: 'audit.sub', dev: COL, id: SUB, set: { ids: [1102, 4625, 4720, 4724, 4726, 4740, 4771] } }, GPUP, { do: 'audit.ev', dev: DC, id: 4728, ageSec: 21 * H, actor: 'tssr', group: 'Admins du domaine', member: 'd.moreau' }, { do: 'audit.ev', dev: DC, id: 4729, ageSec: 20 * H, actor: 'Administrateur', group: 'Admins du domaine', member: 'd.moreau' }, seen(4720, 19 * H, { actor: 'tssr', target: 'stagiaire4' })],
  probes: [flow([4727, 4728, 4729, 4730, 4732, 4756])],
  roots: [{ probe: { t: 'audit.sub', dev: COL, id: SUB, src: DC, ids: IDS } }],
  fix: [{ do: 'audit.sub', dev: COL, id: SUB, set: { ids: IDS } }],
  workarounds: { tout: [{ do: 'audit.sub', dev: COL, id: SUB, set: { ids: [] } }] },
  steps: ['AD : membres du groupe', 'ajouté au groupe', '^(Add|Remove)-ADGroupMember\\b', '^net (local)?group\\b'],   /* l’ajout puis le retrait de test sont la preuve demandée */
  verify: ['fwd:' + COL + ':4728', 'fwd:' + COL + ':4729', 'fwd:' + COL + ':4732', 'fwd:' + COL + ':4727'],
  verifyText: 'Ajoute un compte à un groupe global, retire-le, patiente 30 secondes, puis retrouve l’événement dans le ' + READ + '.',
  traps: ['Enlever tout filtre : les 4624 noient le collecteur et son journal ne tient plus.', 'Remplacer la liste par les seuls ID de groupe : on perd les 4625, 4740 et 1102.'],
  optimal: ['Trouver 4728 et 4729 sur SRV-DC1', 'wecutil gs WEF-DC-Securite : les ID de groupe manquent', 'Compléter le filtre', 'Refaire un ajout de test et le lire sur SRV-FIC'] });

add({ id: 'audit_wef_muet', base: 'ch15', track: SEC, origin: 'vécue', level: 3, title: 'L’abonnement est actif, le journal Sécurité reste muet', skills: ['ad-ou', 'diag'],
  ticket: tk('Admin TSSR', 'Abonnement créé, collecteur joint, et aucun événement',
    'Bonjour, j’ai repris la collecte après le nettoyage des groupes intégrés demandé par l’audit. L’abonnement est là, activé, la GPO est appliquée, le port 5985 répond. Pourtant je peux créer autant de comptes que je veux sur SRV-DC1, rien n’arrive sur SRV-FIC. J’ai redémarré le service WinRM, sans effet.'),
  cause: 'Le redirecteur du contrôleur tourne sous le compte SERVICE RÉSEAU. Retiré du groupe « Lecteurs des journaux d’événements » pendant le nettoyage, ce compte n’a plus le droit de lire le journal Sécurité : l’abonnement échoue avec l’erreur 5004.',
  solution: 'Remettre SERVICE RÉSEAU dans le groupe Lecteurs des journaux d’événements (conteneur Builtin), puis redémarrer SRV-DC1 : le jeton du compte est construit au démarrage. Autre voie : donner l’accès directement au journal, wevtutil sl Security /ca:<descripteur actuel>(A;;0x1;;;S-1-5-20).',
  hints: ['Le chemin est bon. Reste la question : qui lit le journal Sécurité sur la source, et en a-t-il le droit ?', 'Sur SRV-DC1, le journal Microsoft-Windows-Forwarding/Operational donne un 102 avec le code 5004. Compare avec les membres du groupe « Lecteurs des journaux d’événements ».', 'Ajoute SERVICE RÉSEAU à ce groupe (Builtin), puis redémarre SRV-DC1 : redémarrer WinRM ne suffit pas.'],
  needsReboot: true, steps: ['Lecteurs des journaux', '^wevtutil sl Security\\b.*/ca:'],
  inject: [{ do: 'audit.member.del', dev: DC, group: AU.READERS, member: AU.NS }, GPUP, BOOT],
  probes: [flow([4720, 4728])],
  roots: [{ probe: { t: 'audit.reader', dev: DC } }],
  fix: [{ do: 'push', path: AD + '.groups[name=' + AU.READERS + '].members', item: AU.NS }, BOOT],
  fixes: { descripteur: [{ do: 'set', path: 'SRV-DC1.win.audit.ca', value: 'O:BAG:SYD:(A;;0xf0005;;;SY)(A;;0x5;;;BA)(A;;0x1;;;S-1-5-32-573)(A;;0x1;;;S-1-5-20)' }, GPUP] },
  verify: ['fwd:' + COL + ':*'],
  verifyText: 'Crée un compte de test sur SRV-DC1, patiente 30 secondes, et retrouve son événement dans le ' + READ + '.',
  traps: ['Redémarrer seulement WinRM : le service partage un processus et un compte dont le jeton date du démarrage du serveur.', 'Recréer l’abonnement ou la GPO : ils sont bons, c’est le droit de lecture qui manque.', 'Mettre SERVICE RÉSEAU dans les Administrateurs : ça marcherait, avec tous les droits du contrôleur en prime.'],
  optimal: ['wecutil gr : aucune source active', 'SRV-DC1, journal Forwarding/Operational : 102, code 5004', 'Lire les membres de Lecteurs des journaux d’événements', 'Ajouter SERVICE RÉSEAU et redémarrer SRV-DC1', 'Créer un compte de test et le lire sur SRV-FIC'] });

add({ id: 'audit_wef_source', base: 'ch15', track: SEC, origin: 'classique', level: 3, title: 'Abonnement ouvert aux « Ordinateurs du domaine » : le contrôleur n’en fait pas partie', skills: ['agdlp', 'ad-ou', 'diag'],
  ticket: tk('Admin TSSR', 'J’ai ouvert l’abonnement à tout le domaine et j’ai perdu le contrôleur',
    'Bonjour, pour préparer la collecte des postes, j’ai remplacé SRV-DC1 par le groupe « Ordinateurs du domaine » dans l’abonnement. Logiquement ça l’inclut. Depuis, plus aucune source n’apparaît dans l’état d’exécution. Aucune erreur côté contrôleur, le collecteur est joignable. Je voudrais retrouver SRV-DC1.'),
  cause: 'Un contrôleur de domaine n’est pas membre de « Ordinateurs du domaine » : son groupe principal est « Contrôleurs de domaine ». L’abonnement n’autorise donc plus SRV-DC1 : le contact se fait, mais aucun abonnement ne lui est proposé.',
  solution: 'Dans l’abonnement WEF-DC-Securite, autoriser le groupe « Contrôleurs de domaine » (ou l’ordinateur SRV-DC1). « Ordinateurs du domaine » peut rester pour les postes.',
  hints: ['Pas de 105 ni de 102 récents sur SRV-DC1 : il joint le collecteur et n’a pas de problème de droits. Que lui répond le collecteur ?', 'wecutil gs WEF-DC-Securite, ligne AllowedSourceDomainComputers : DC désigne les ordinateurs du domaine, DD les contrôleurs de domaine.', 'Ajoute « Contrôleurs de domaine » ou SRV-DC1 aux ordinateurs autorisés de l’abonnement.'],
  inject: [{ do: 'audit.sub', dev: COL, id: SUB, set: { sources: [AU.G_COMP] } }, GPUP],
  probes: [flow([4720, 4728])],
  roots: [{ probe: { t: 'audit.sub', dev: COL, id: SUB, src: DC, ids: IDS } }],
  fix: [{ do: 'audit.sub', dev: COL, id: SUB, set: { sources: [AU.G_COMP, AU.G_DC] } }],
  fixes: { ordinateur: [{ do: 'audit.sub', dev: COL, id: SUB, set: { sources: ['SRV-DC1'] } }] },
  verify: ['fwd:' + COL + ':*'],
  verifyText: 'Crée un compte de test sur SRV-DC1, patiente au moins une minute, et retrouve son événement dans le ' + READ + '.',
  traps: ['Ajouter SRV-DC1 au groupe « Ordinateurs du domaine » : on ne change pas les groupes d’un contrôleur pour arranger une collecte.', 'Chercher du côté du pare-feu ou de WinRM : le contact est établi, il n’y a pas de 105.'],
  optimal: ['wecutil gr : aucune source', 'SRV-DC1 : ni 105 ni 102 récents', 'wecutil gs : seuls les ordinateurs du domaine sont autorisés', 'Autoriser Contrôleurs de domaine', 'Créer un compte de test et le lire sur SRV-FIC'] });

add({ id: 'audit_gpo_ecrasee', base: 'ch15', track: SEC, origin: 'classique', level: 3, title: 'Deux GPO d’audit : elles ne s’additionnent pas', skills: ['gpo-heritage', 'diag-gpo', 'diag'],
  ticket: tk('Responsable sécurité', 'Les créations de comptes et les ajouts aux groupes ne sont plus tracés',
    'Bonjour, depuis hier plus aucune création de compte ni aucun ajout à un groupe n’apparaît, ni sur SRV-DC1, ni sur le collecteur. Les échecs d’ouverture de session, eux, arrivent toujours. Le prestataire a ajouté une GPO « pour tracer aussi les échecs » sur les contrôleurs. Il assure n’avoir rien retiré.'),
  cause: 'La GPO « GPO_Audit_Echecs », liée à Domain Controllers avec l’ordre 1, règle la gestion des comptes et des groupes sur « Échec » seul. Pour une même sous-catégorie, les GPO ne s’additionnent pas : la valeur de la GPO prioritaire remplace celle de la Default Domain Controllers Policy (Succès et Échec).',
  solution: 'Dans GPO_Audit_Echecs, passer les deux sous-catégories sur Succès et Échec, ou les remettre à « Non configuré », ou descendre ce lien sous la Default Domain Controllers Policy, ou le supprimer. Puis gpupdate /force sur SRV-DC1 et auditpol /get /category:"Gestion des comptes".',
  hints: ['L’événement manque déjà sur le contrôleur : ce n’est pas un problème de transfert.', 'auditpol /get /category:"Gestion des comptes" montre la valeur réellement en place. Deux GPO la définissent : laquelle gagne ?', 'La GPO d’ordre 1 l’emporte sur la même sous-catégorie. Corrige ou retire GPO_Audit_Echecs, puis gpupdate /force.'],
  inject: [{ do: 'set', path: AD + '.gpos[name=' + DDCP + '].links[0].order', value: 3 }, { do: 'push', path: AD + '.gpos', item: gpo('GPO7', 'GPO_Audit_Echecs', 1, []) }, set('GPO_Audit_Echecs', 'audit.adv.cptuser', 'F'), set('GPO_Audit_Echecs', 'audit.adv.grpsecu', 'F'), GPUP, seen(4625, 40 * 60, { target: 'm.caron', from: 'PC-01', n: 2, every: 20 })],
  probes: [policy],
  steps: ['GPO_Audit_Echecs', 'ordre de liaison modifié'],
  roots: [{ probe: { t: 'audit.gpcover', dev: DC, subs: REQ } }],
  fix: [set('GPO_Audit_Echecs', 'audit.adv.cptuser', 'SF'), set('GPO_Audit_Echecs', 'audit.adv.grpsecu', 'SF'), GPUP],
  fixes: { nonconfigure: [set('GPO_Audit_Echecs', 'audit.adv.cptuser', null), set('GPO_Audit_Echecs', 'audit.adv.grpsecu', null), GPUP], lien: [{ do: 'set', path: AD + '.gpos[name=GPO_Audit_Echecs].links', value: [] }, GPUP], ordre: [{ do: 'set', path: AD + '.gpos[name=GPO_Audit_Echecs].links[0].order', value: 9 }, GPUP] },
  workarounds: { auditpol: [{ do: 'audit.local', dev: DC, subs: ['cptuser', 'grpsecu'], val: 'SF' }] },
  verify: ['auditpol:' + DC, 'fwd:' + COL + ':4720', 'fwd:' + COL + ':4728'],
  verifyText: 'Relis la politique d’audit réellement en place sur SRV-DC1 (auditpol), ou crée un compte de test et retrouve son événement sur le collecteur.',
  traps: ['auditpol /set rétablit l’audit jusqu’à la prochaine actualisation des GPO, pas plus.', 'Se fier au rapport d’une seule GPO : la Default Domain Controllers Policy affiche toujours Succès et Échec.'],
  optimal: ['Constater l’absence de 4720 et 4728 sur SRV-DC1 même', 'auditpol /get /category:"Gestion des comptes" : Échec', 'Comparer les GPO liées à Domain Controllers et leur ordre', 'Corriger GPO_Audit_Echecs', 'gpupdate /force, puis auditpol'] });

add({ id: 'audit_avance_ignore', base: 'ch15', track: SEC, origin: 'classique', level: 3, title: 'L’audit avancé est réglé, l’ancienne stratégie l’écrase', skills: ['gpo', 'diag-gpo', 'diag'],
  ticket: tk('Admin TSSR', 'La GPO dit « Succès et échec », le contrôleur n’écrit que les échecs',
    'Bonjour, dans la Default Domain Controllers Policy, l’audit avancé est bien sur Succès et Échec pour les comptes et les groupes, je l’ai vérifié trois fois. Une seule GPO d’audit, pas de conflit d’ordre. Pourtant, créer un compte n’écrit plus rien dans le journal Sécurité. On avait « remis comme avant » quelques anciens réglages la semaine dernière, pour comparer.'),
  cause: 'L’ancienne stratégie d’audit (Stratégies locales › Stratégie d’audit) définit « Auditer la gestion des comptes » sur Échec, et l’option « Audit : force les paramètres de sous-catégorie… » est désactivée. Dans ce cas, la catégorie écrase toutes ses sous-catégories : l’audit avancé est ignoré.',
  solution: 'Réactiver « Audit : force les paramètres de sous-catégorie… » dans la Default Domain Controllers Policy (Options de sécurité), et y remettre « Auditer la gestion des comptes » sur Non défini. Puis gpupdate /force et auditpol /get /category:"Gestion des comptes".',
  hints: ['Compare ce que dit la GPO et ce que dit le contrôleur : auditpol /get /category:"Gestion des comptes".', 'Il existe deux stratégies d’audit : l’ancienne, par catégorie (Stratégies locales), et l’avancée, par sous-catégorie. Une option de sécurité décide laquelle gagne.', 'Active « Audit : force les paramètres de sous-catégorie de stratégie d’audit… » dans les Options de sécurité, puis gpupdate /force.'],
  inject: [set(DDCP, 'audit.force', 0), set(DDCP, 'audit.basic.comptes', 'F'), GPUP],
  probes: [policy],
  steps: ['force les paramètres de sous-catégorie', 'Auditer la gestion des comptes'],
  roots: [{ probe: { t: 'audit.gpval', dev: DC, id: 'audit.force', ne: 0 } }],
  fix: [set(DDCP, 'audit.force', 1), set(DDCP, 'audit.basic.comptes', null), GPUP],
  fixes: { option: [set(DDCP, 'audit.force', 1), GPUP] },
  workarounds: { auditpol: [{ do: 'audit.local', dev: DC, subs: ['cptuser', 'grpsecu'], val: 'SF' }], ancienne: [set(DDCP, 'audit.basic.comptes', null), GPUP] },
  verify: ['auditpol:' + DC, 'fwd:' + COL + ':4720', 'fwd:' + COL + ':4728'],
  verifyText: 'Relis la politique d’audit réellement en place sur SRV-DC1 (auditpol), ou crée un compte de test et retrouve son événement sur le collecteur.',
  traps: ['Retirer seulement l’ancien réglage : ça repart, mais l’option reste désactivée et le prochain réglage par catégorie recassera l’audit.', 'auditpol /set : écrasé à la prochaine actualisation des GPO.'],
  optimal: ['auditpol /get /category:"Gestion des comptes" : Échec partout', 'Comparer avec l’audit avancé de la GPO', 'Trouver l’ancienne stratégie et l’option désactivée', 'Réactiver l’option, retirer l’ancien réglage', 'gpupdate /force, puis auditpol'] });

add({ id: 'audit_effacement', base: 'ch15', track: SEC, origin: 'classique', level: 4, title: 'Journal effacé : retrouver sur le collecteur ce qu’on a voulu cacher', skills: ['ad-compte', 'agdlp', 'diag'],
  ticket: tk('Responsable sécurité', 'Le journal Sécurité de SRV-DC1 a été effacé, et ce n’est pas nous',
    'Bonjour, alerte 1102 sur SRV-DC1 il y a environ cinq heures : le journal Sécurité a été effacé, et personne de l’équipe n’y a touché. De ce qui précède, il ne reste rien sur le contrôleur. Retrouvez ce qui a été fait juste avant, retirez les accès posés et bloquez le compte utilisé. Ne supprimez aucun compte : il servira à l’enquête. Le changement des mots de passe d’administration est lancé de notre côté.'),
  cause: 'Un intrus a deviné le mot de passe du compte Administrateur depuis PC-02 (4625 en rafale), créé le compte svc-maj (4720), l’a ajouté aux Admins du domaine (4728) et directement au groupe intégré Administrateurs (4732), puis a effacé le journal du contrôleur avec ce compte (1102). Le collecteur avait déjà tout reçu.',
  solution: 'Lire ce qui précède le 1102 dans le journal Événements transférés de SRV-FIC (4625, 4720, 4728, 4732, 1102). Retirer svc-maj des Admins du domaine ET du groupe Administrateurs, désactiver le compte sans le supprimer.',
  hints: ['Effacer un journal n’efface que celui de la machine. Où est partie la copie ?', 'Sur SRV-FIC, remonte le journal Événements transférés juste avant le 1102 : 4720 = compte créé, 4728 = ajout à un groupe global, 4732 = ajout à un groupe local.', 'svc-maj a reçu deux accès : Admins du domaine et Administrateurs. Retire les deux, puis désactive le compte.'],
  inject: [
    { do: 'push', path: AD + '.users', item: { sam: 'svc-maj', name: 'svc-maj', ou: 'CN=Users,' + ROOT, enabled: true, pwd: 'Maj-Nuit#0227', pwdSetDays: 0, pwdNeverExpires: true } },
    { do: 'push', path: AD + '.groups[name=Admins du domaine].members', item: 'svc-maj' }, { do: 'push', path: AD + '.groups[name=Administrateurs].members', item: 'svc-maj' },
    seen(4625, 5 * H + 10 * 60, { only: 'fwd', target: 'Administrateur', from: 'PC-02', n: 9, every: 15 }),
    seen(4720, 4 * H + 58 * 60, { only: 'fwd', actor: 'Administrateur', target: 'svc-maj' }), seen(4728, 4 * H + 57 * 60, { only: 'fwd', actor: 'Administrateur', group: 'Admins du domaine', member: 'svc-maj' }), seen(4732, 4 * H + 55 * 60, { only: 'fwd', actor: 'Administrateur', group: 'Administrateurs', member: 'svc-maj' }),
    seen(1102, 4 * H + 51 * 60, { actor: 'svc-maj' })],
  probes: [{ t: 'audit.acct', user: 'svc-maj', disabled: true, notIn: ['Admins du domaine', 'Administrateurs'] }, flow([1102, 4720, 4728, 4732])],
  roots: [{ path: AD + '.users[sam=svc-maj].enabled', eq: false }, { path: AD + '.groups[name=Administrateurs].members', hasNot: 'svc-maj' }, { path: AD + '.groups[name=Admins du domaine].members', hasNot: 'svc-maj' }],
  fix: [{ do: 'ad.member.del', domain: 'toulouse.local', group: 'Admins du domaine', member: 'svc-maj' }, { do: 'ad.member.del', domain: 'toulouse.local', group: 'Administrateurs', member: 'svc-maj' }, { do: 'set', path: AD + '.users[sam=svc-maj].enabled', value: false }],
  verify: ['fwd:' + COL + ':4729'],
  closeNote: 'Relis la demande : tous les accès posés doivent être retirés, le compte utilisé bloqué sans être supprimé, et la trace de ton retrait lue sur le collecteur.',
  verifyText: 'Une fois les accès retirés, retrouve sur le collecteur la trace de ta propre correction : le retrait du groupe global (journal Événements transférés de SRV-FIC, 30 secondes de délai).',
  traps: ['S’arrêter au premier accès trouvé : le compte est aussi membre direct du groupe Administrateurs.', 'Supprimer svc-maj : l’enquête perd le compte, son SID et ses dates.', 'Chercher sur SRV-DC1 : tout ce qui précède le 1102 a disparu.'],
  optimal: ['Lire le 1102 : heure et compte', 'Sur SRV-FIC, remonter avant le 1102 : 4625, 4720, 4728, 4732', 'Retirer svc-maj des deux groupes', 'Désactiver le compte sans le supprimer', 'Retrouver le 4729 sur le collecteur'] });

/* identifiants d'événements du chapitre : registre des codes affichés (D-106) */
const reg = (src, ids, status, note) => ids.forEach(i => { const k = 'evt:' + src + ':' + i; if (!SIM.CODES[k]) SIM.CODES[k] = { status, from: 'engine/74-audit-wef.js', note }; });
reg('Microsoft-Windows-Security-Auditing', [4719, 4720, 4722, 4724, 4725, 4726, 4727, 4728, 4729, 4730, 4731, 4732, 4733, 4734, 4754, 4756, 4757, 4758], 'non-verifie', 'documentation Microsoft (Advanced security audit policy) ; 4724 et 4727 à 4730 vus sur capture');
reg('Microsoft-Windows-Eventlog', [1102], 'non-verifie', 'documentation Microsoft : event-1102');
reg('Microsoft-Windows-Eventlog-ForwardingPlugin', [100, 102, 105], 'non-verifie', 'documentation Microsoft : KB 4047777 (5004), KB 4494462 (105) ; numéro 102 d’après des guides d’éditeurs');
reg('Microsoft-Windows-EventForwarder', [111], 'non-verifie', 'vu sur capture : message de connexion de la source');
})(typeof globalThis !== 'undefined' ? globalThis : window);
