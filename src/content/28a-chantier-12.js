/* ============================================================================
   Chapitre 12 : deux contrôleurs de domaine. Mécanique commune : docs/CHANTIERS.md ; réplication : src/engine/37-ad-repl.js.

   1. SIM.WORLDS.ch12 : le monde de référence. START ajoute SRV-DC3 (serveur membre, 10.10.10.11, câblé sur SW-T1) ; BUILD le promeut,
      croise les DNS, établit la réplication dans les deux sens et annonce les deux DNS par DHCP. Le monde sain ne contient ni l'un ni l'autre.
   2. dc_mise_en_place : la mission de mise en place.
   3. dc_* : les pannes. « vécue » = incident écrit dans un compte rendu de TP ; « classique » = panne courante du sujet, non vécue.
   Origine : compte rendu HARDEN-TP1 (26/11) : second contrôleur, DNS croisés, sens de réplication manquant réglé par repadmin /kcc puis
   /syncall, utilisateur créé sur l'un et lu sur l'autre, événement 4724 introuvable sur le premier contrôleur car écrit sur le second.
   Le nom SRV-DC2 est déjà pris par le contrôleur de bordeaux.local : le second contrôleur de toulouse.local s'appelle SRV-DC3.
   ============================================================================ */
(function (g) {
'use strict';
const SIM = g.SIM; const add = f => SIM.faults.push(f);
SIM.WORLDS = SIM.WORLDS || {};
const ROOT = 'DC=toulouse,DC=local';
const D1 = 'SRV-DC1', D3 = 'SRV-DC3', IP1 = '10.10.10.10', IP3 = '10.10.10.11', LO = '127.0.0.1';
const DNS1 = D1 + '.ifaces.Ethernet0.dns', DNS3 = D3 + '.ifaces.Ethernet0.dns';
const SCOPE6 = D1 + '.win.dhcp.scopes[id=10.10.20.0].options.6', SRV6 = D1 + '.win.dhcp.serverOptions.6';
const OU_IT = 'OU=Informatique,OU=Utilisateurs,' + ROOT, OU_COMPTA = 'OU=Compta,OU=Utilisateurs,' + ROOT;
const tk = (from, subject, body) => ({ from, subject, body, site: 'toulouse' });

/* ------------------------------------------------------------------ le serveur du chapitre */
/* Serveur membre durci : NetBIOS sur TCP/IP désactivé (sinon la diffusion NetBIOS, dans le même VLAN, rattraperait un DNS mal réglé). */
SIM.steps['ch12.serveur'] = W => {
  const WB = SIM.WB; const R = { state: 'running', start: 'auto' };
  const d = WB.winServer(D3, { ip: IP3, gw: '10.10.10.1', dns: [IP1], domain: 'toulouse.local', suffix: 'toulouse.local', roles: ['rdp'], rdp: true });
  d.id = D3; d._rt = {}; d.win.svc.TermService = Object.assign({}, R); d.win.netbtOff = true; d.win.shares = []; d.win.iis = null; d.win.localUsers = [{ name: 'Administrateur', enabled: true, admin: true }];
  /* port libre de SW-T1 : dans le VLAN 10 des serveurs, comme ses voisins */
  const port = W.dev['SW-T1'].ports['FastEthernet0/5']; port.vlan = 10; port.desc = D3; port.adminDown = false;
  W.dev[D3] = d; WB.link(W.dev, 'SRV-DC3:Ethernet0', 'SW-T1:FastEthernet0/5');
  const z = n => W.dev[D1].win.dns.zones.find(x => x.name === n);
  W.dev[D1].win.ad.computers.push({ name: D3, ou: 'OU=Serveurs,' + ROOT, enabled: true });
  z('toulouse.local').records.push({ id: 'srv-dc3|A', name: 'srv-dc3', type: 'A', data: IP3 });
  z('10.10.10.in-addr.arpa').records.push({ id: '11|PTR', name: '11', type: 'PTR', data: 'srv-dc3.toulouse.local.' });
  W.touch('ch12');
};
const START = [{ do: 'ch12.serveur' }];
const BUILD = [
  { do: 'ad.promote', dev: D3, from: D1 },
  { do: 'set', path: DNS1, value: [IP3, LO] },
  { do: 'set', path: DNS3, value: [IP1, LO] },
  { do: 'ad.kcc', dev: D1 },
  { do: 'set', path: SCOPE6, value: IP1 + ',' + IP3 },
  { do: 'renew', dev: 'PC-01' }, { do: 'renew', dev: 'PC-02' },
  { do: 'ad.settle' }
];
SIM.WORLDS.ch12 = { ch: 12, title: 'Deux contrôleurs de domaine : promotion, DNS croisés, réplication', steps: START.concat(BUILD) };

const SEC = 'securisation';
const CROSS = 'crée un compte de test sur un contrôleur et lis-le sur l’autre (Get-ADUser -Identity <compte> -Server <l’autre contrôleur>), puis recommence dans l’autre sens. Un changement met une quinzaine de secondes à passer.';

/* ======================= MISSION DE MISE EN PLACE ======================= */
add({ id: 'dc_mise_en_place', kind: 'setup', track: SEC, level: 2, par: 2400, title: 'Mise en place : un second contrôleur de domaine', skills: ['ad-install', 'dns', 'dhcp', 'diag'],
  ticket: tk('Responsable informatique', 'Chantier : ne plus dépendre d’un seul contrôleur de domaine',
    'Bonjour, si SRV-DC1 tombe, plus personne n’ouvre de session. On ajoute un second contrôleur. Le serveur SRV-DC3 (10.10.10.11) est installé, câblé et déjà membre de toulouse.local. À faire :\n' +
    '1. Promouvoir SRV-DC3 en contrôleur supplémentaire de toulouse.local, avec le rôle DNS (en PowerShell : Install-WindowsFeature, puis Install-ADDSDomainController). Choisis toi-même le mot de passe DSRM.\n' +
    '2. Croiser les DNS des deux serveurs : chacun interroge l’autre d’abord, puis lui-même (127.0.0.1).\n' +
    '3. Obtenir une réplication sans erreur dans les DEUX sens (repadmin /replsummary).\n' +
    '4. Annoncer les deux serveurs DNS aux postes (option DHCP 006 de l’étendue 10.10.20.0), puis vérifier que PC-01 les a bien reçus.\n' +
    'Je considère le chantier fini quand un poste peut ouvrir une session avec SRV-DC1 arrêté. Ne l’arrête pas en pleine journée : prouve la réplication par un test croisé, ' + CROSS),
  cause: 'Mission de mise en place : rien n’était cassé, mais toulouse.local n’avait qu’un contrôleur de domaine et qu’un serveur DNS. Son arrêt bloquait toutes les ouvertures de session.',
  solution: 'Sur SRV-DC3 : Install-WindowsFeature AD-Domain-Services -IncludeManagementTools, puis Install-ADDSDomainController -DomainName toulouse.local -InstallDns. DNS de la carte : SRV-DC1 → 10.10.10.11 puis 127.0.0.1, SRV-DC3 → 10.10.10.10 puis 127.0.0.1 (Set-DnsClientServerAddress). Juste après la promotion, SRV-DC1 n’a pas encore de connexion entrante : repadmin /kcc SRV-DC1, puis repadmin /syncall /AdeP. Option 006 : Set-DhcpServerv4OptionValue -ScopeId 10.10.20.0 -DnsServer 10.10.10.10,10.10.10.11, puis ipconfig /renew sur les postes. Test croisé pour finir.',
  hints: ['Avance dans l’ordre du ticket : la promotion d’abord, le reste en dépend. Vérifie que SRV-DC3 utilise bien le DNS du domaine avant de le promouvoir.', 'repadmin /replsummary montre une ligne par sens. S’il n’y a que « source SRV-DC1, destination SRV-DC3 », l’autre sens n’existe pas encore : le KCC de SRV-DC1 n’a pas créé sa connexion entrante.', 'repadmin /kcc SRV-DC1 puis repadmin /syncall /AdeP. Pour le DHCP : option 006 = 10.10.10.10,10.10.10.11, puis ipconfig /renew sur PC-01.'],
  inject: START,
  probes: [
    { t: 'isdc', dev: D3, label: 'SRV-DC3 est contrôleur de domaine et serveur DNS, SYSVOL et NETLOGON partagés' },
    { t: 'dnsclient', dev: D1, servers: [IP3, LO], label: 'DNS de SRV-DC1 : 10.10.10.11 puis 127.0.0.1' },
    { t: 'dnsclient', dev: D3, servers: [IP1, LO], label: 'DNS de SRV-DC3 : 10.10.10.10 puis 127.0.0.1' },
    { t: 'adrepl', src: D1, dst: D3, label: 'Réplication de SRV-DC1 vers SRV-DC3 sans erreur' },
    { t: 'adrepl', src: D3, dst: D1, label: 'Réplication de SRV-DC3 vers SRV-DC1 sans erreur' },
    { t: 'dhcpdns', dev: D1, scope: '10.10.20.0', has: [IP1, IP3], label: 'Option DHCP 006 : les deux serveurs DNS' },
    { t: 'whatif', down: D1, test: { t: 'login', host: 'PC-01', user: 'a.martin' }, label: 'PC-01 peut ouvrir une session même si SRV-DC1 est arrêté' }
  ],
  roots: [{ probe: { t: 'isdc', dev: D3 } }, { probe: { t: 'adrepl', src: D3, dst: D1 } }, { probe: { t: 'dhcpdns', dev: D1, scope: '10.10.20.0', has: [IP1, IP3] } }],
  fix: BUILD,
  verify: ['replic:' + D1 + '>' + D3, 'replic:' + D3 + '>' + D1], verifyAll: true, verifyAnyTime: true,
  checks: ['repadmin /replsummary', 'Get-ADDomainController -Filter *', 'nltest /dclist:toulouse.local', 'Get-DhcpServerv4OptionValue -ScopeId 10.10.20.0', 'Get-ADUser -Identity <compte de test> -Server SRV-DC3'],
  verifyText: 'Test croisé : ' + CROSS,
  okDanger: [{ id: 'ad-priv', match: D3 + '/' }, 'ad-delete'],
  traps: ['Pointer le DNS de SRV-DC3 vers une adresse publique : il ne trouve plus le domaine, la promotion échoue.', 'Lire un seul sens de réplication et conclure que « ça réplique » : la réplication se vérifie sens par sens.', 'Oublier l’option 006 : le second contrôleur existe, mais les postes ne connaissent que le DNS de SRV-DC1.', 'Faire le test croisé dans un seul sens.'],
  optimal: ['Vérifier le DNS de SRV-DC3, installer le rôle AD-Domain-Services', 'Install-ADDSDomainController avec -InstallDns', 'Croiser les DNS des deux serveurs', 'repadmin /replsummary : un sens manque ; repadmin /kcc SRV-DC1 puis /syncall', 'Option DHCP 006 avec les deux serveurs, ipconfig /renew', 'Test croisé dans les deux sens'] });

/* ======================= PANNES DU CHAPITRE (monde de référence ch12) ======================= */
const NEW = { sam: 'n.perrin', name: 'Nour Perrin', ou: OU_COMPTA, enabled: true, pwd: 'Perrin#2026', pwdSetDays: 0 };
const OLD = 11520;   /* la liaison est en échec depuis 3 h 12 */

/* vécue (TP1) : l'événement est écrit sur le contrôleur qui a traité l'opération, et sur lui seul */
add({ id: 'dc_journal', base: 'ch12', track: SEC, level: 2, origin: 'vécue', title: 'Événement introuvable : le mauvais contrôleur interrogé', skills: ['ad-compte', 'diag'],
  vary: { c: [{ key: 'maint', sam: 'adm-maint' }, { key: 'stage', sam: 'adm-stage' }, { key: 'presta', sam: 'adm-presta' }] },
  ticket: tk('Responsable sécurité', 'Qui a réinitialisé le mot de passe de la direction ?',
    'Bonjour, cette nuit, quelqu’un a réinitialisé le mot de passe de c.lefevre. L’audit de la gestion des comptes est actif, pourtant SRV-DC1 n’a rien à l’heure de l’incident : je n’y trouve que l’événement 4724 de ce matin, quand l’Administrateur a remis un nouveau mot de passe. Trois comptes d’administration ont ce droit : adm-maint, adm-stage et adm-presta. Trouvez dans le journal lequel l’a fait, puis désactivez ce compte-là et lui seul : les deux autres servent en production. Je veux une preuve, pas une supposition.'),
  cause: 'Le journal Sécurité n’est pas répliqué. La réinitialisation a été traitée par SRV-DC3 : l’événement 4724 n’existe que là, au nom de {{c.sam}}. Chercher sur SRV-DC1 ne pouvait rien donner.',
  solution: 'Get-WinEvent -ComputerName SRV-DC3 -FilterHashtable @{LogName="Security";Id=4724} | Format-List : le sujet est {{c.sam}}. Puis Disable-ADAccount -Identity {{c.sam}}, et vérifier que la désactivation est arrivée sur l’autre contrôleur (Get-ADUser -Identity {{c.sam}} -Server …).',
  hints: ['Le domaine a deux contrôleurs. Les comptes se répliquent entre eux, mais est-ce le cas des journaux d’événements ?', 'Une réinitialisation de mot de passe est écrite sur le contrôleur qui l’a traitée. Interrogez le journal Sécurité de SRV-DC3.', 'Get-WinEvent -ComputerName SRV-DC3 -FilterHashtable @{LogName="Security";Id=4724} | Format-List, lisez le sujet, puis désactivez ce compte.'],
  inject: [
    { do: 'push', path: D1 + '.win.ad.users', item: { sam: 'adm-maint', name: 'adm-maint', ou: OU_IT, enabled: true, pwd: 'Maint#Adm-2026', pwdSetDays: 14 } },
    { do: 'push', path: D1 + '.win.ad.users', item: { sam: 'adm-stage', name: 'adm-stage', ou: OU_IT, enabled: true, pwd: 'Stage#Adm-2026', pwdSetDays: 14 } },
    { do: 'push', path: D1 + '.win.ad.users', item: { sam: 'adm-presta', name: 'adm-presta', ou: OU_IT, enabled: true, pwd: 'Presta#Adm-2026', pwdSetDays: 14 } },
    { do: 'ad.settle' },
    { do: 'ad.audit', dev: D3, id: 4724, who: '{{c.sam}}', target: 'c.lefevre', at: [0, '02:47'], ageSec: 5400 },
    { do: 'ad.audit', dev: D1, id: 4724, who: 'Administrateur', target: 'c.lefevre', at: [0, '08:05'], ageSec: 1800 }
  ],
  probes: [
    { t: 'aduser', dev: D1, user: '{{c.sam}}', enabled: true, not: true }, { t: 'aduser', dev: D3, user: '{{c.sam}}', enabled: true, not: true }
  ],
  /* désactivé, pas supprimé ; les deux autres comptes toujours actifs ; et la preuve lue au bon endroit */
  roots: [{ probe: { t: 'aduser', dev: D1, user: '{{c.sam}}', enabled: false } }, { probe: { t: 'seen', key: 'evt:' + D3 + ':4724', what: 'événement 4724 de SRV-DC3' } }, { probe: { t: 'nbon', users: ['adm-maint', 'adm-stage', 'adm-presta'], n: 2 } }],
  fix: [{ do: 'observe', key: 'evt:' + D3 + ':4724' }, { do: 'set', path: D1 + '.win.ad.users[sam={{c.sam}}].enabled', value: false }, { do: 'ad.sync' }],
  workarounds: { tous: [{ do: 'observe', key: 'evt:' + D3 + ':4724' }, { do: 'set', path: D1 + '.win.ad.users[sam=adm-maint].enabled', value: false }, { do: 'set', path: D1 + '.win.ad.users[sam=adm-stage].enabled', value: false }, { do: 'set', path: D1 + '.win.ad.users[sam=adm-presta].enabled', value: false }, { do: 'ad.sync' }],
    hasard: [{ do: 'set', path: D1 + '.win.ad.users[sam={{c.sam}}].enabled', value: false }, { do: 'ad.sync' }] },
  verify: ['replic:*'],
  verifyText: 'Vérifie que la désactivation est arrivée sur l’autre contrôleur : Get-ADUser -Identity <compte> -Server <l’autre contrôleur>.',
  traps: ['Conclure que l’audit ne marche pas parce que SRV-DC1 n’a rien : l’audit écrit sur le contrôleur qui a traité la demande.', 'Prendre l’événement 4724 récent de SRV-DC1 pour l’incident : c’est la remise en état du mot de passe par l’Administrateur, ce matin.', 'Désactiver les trois comptes « par sécurité » : deux d’entre eux servent en production.'],
  optimal: ['Constater que SRV-DC1 n’a que l’événement de ce matin', 'Get-WinEvent -ComputerName SRV-DC3, ID 4724', 'Lire le compte du sujet', 'Désactiver ce compte et lui seul', 'Vérifier la désactivation sur l’autre contrôleur'] });

/* classique */
add({ id: 'dc_option006', base: 'ch12', track: SEC, level: 2, origin: 'classique', title: 'Second contrôleur inutile : les postes ne connaissent qu’un DNS', skills: ['dhcp', 'dns', 'ad-install', 'diag'],
  ticket: tk('Responsable informatique', 'SRV-DC1 redémarré cette nuit : plus de sessions, malgré SRV-DC3',
    'Bonjour, cette nuit SRV-DC1 a redémarré pour ses mises à jour. Pendant 20 minutes, personne n’a pu ouvrir de session sur les postes de Toulouse, alors que SRV-DC3 tournait et réplique bien. On a payé un second contrôleur pour éviter exactement ça. Trouvez pourquoi il n’a servi à rien et corrigez pour tous les postes, sans arrêter SRV-DC1 dans la journée. Vérifiez sur PC-01.'),
  cause: 'L’option DHCP 006 de l’étendue n’annonce que 10.10.10.10. Un poste trouve son contrôleur de domaine en interrogeant le DNS : SRV-DC1 arrêté, il n’a plus aucun DNS, donc il ne peut pas découvrir SRV-DC3, pourtant en service.',
  solution: 'Annoncer les deux serveurs DNS : Set-DhcpServerv4OptionValue -ScopeId 10.10.20.0 -DnsServer 10.10.10.10,10.10.10.11, puis ipconfig /renew sur PC-01 et vérifier avec ipconfig /all.',
  hints: ['SRV-DC3 répondait. Comment un poste apprend-il quels contrôleurs de domaine existent ?', 'Il interroge son serveur DNS. Regardez avec ipconfig /all combien de serveurs DNS connaît PC-01, et d’où vient ce réglage.', 'Option 006 de l’étendue 10.10.20.0 sur SRV-DC1 : ajoutez 10.10.10.11, puis ipconfig /renew sur PC-01.'],
  inject: [{ do: 'set', path: SCOPE6, value: IP1 }, { do: 'renew', dev: 'PC-01' }, { do: 'renew', dev: 'PC-02' }],
  probes: [{ t: 'whatif', down: D1, test: { t: 'login', host: 'PC-01', user: 'a.martin' } }],
  roots: [{ probe: { t: 'dhcpdns', dev: D1, scope: '10.10.20.0', has: [IP1, IP3] } }],
  fix: [{ do: 'set', path: SCOPE6, value: IP1 + ',' + IP3 }, { do: 'renew', dev: 'PC-01' }],
  workarounds: { statique: [{ do: 'set', path: 'PC-01.ifaces.Ethernet0.dnsManual', value: [IP1, IP3] }] },
  verify: ['ipconfig:PC-01:all'],
  verifyText: 'Une fois la correction faite, relis sur PC-01 la configuration réseau complète que le poste a reçue (ipconfig /all).',
  traps: ['Régler les DNS à la main sur PC-01 dépanne un poste sur tous.', 'Arrêter SRV-DC1 pour tester en pleine journée coupe aussi le DHCP.', 'Chercher une erreur de réplication : elle fonctionne, le problème est chez les clients.'],
  optimal: ['repadmin /replsummary : réplication correcte', 'ipconfig /all sur PC-01 : un seul serveur DNS', 'Lire l’option 006 de l’étendue', 'Ajouter 10.10.10.11', 'ipconfig /renew puis ipconfig /all sur PC-01'] });

/* classique : code 1722 */
add({ id: 'dc_parefeu', base: 'ch12', track: SEC, level: 2, origin: 'classique', title: 'Réplication 1722 : pare-feu du second contrôleur', skills: ['ad-install', 'pare-feu-win', 'ad-compte', 'diag'],
  ticket: tk('Ressources humaines', 'Un compte désactivé ouvre encore des sessions',
    'Bonjour, Jano Ribeiro (j.ribeiro) a quitté l’entreprise vendredi. Son compte a été désactivé hier soir par le support sur SRV-DC3, je l’ai vu grisé dans la console. Pourtant une session j.ribeiro vient d’être ouverte sur PC-01. Comment est-ce possible ? Corrigez la cause, pas seulement ce compte.'),
  cause: 'Le compte est désactivé sur SRV-DC3 mais encore actif sur SRV-DC1, qui a ouvert la session. SRV-DC1 ne peut plus tirer les changements de SRV-DC3 : la règle de pare-feu « Services de domaine Active Directory » y a été désactivée, le port RPC 135 ne répond plus (erreur 1722).',
  solution: 'repadmin /replsummary depuis SRV-DC1 : SRV-DC1 en destination, 1722. Sur SRV-DC3, réactiver la règle entrante « Services de domaine Active Directory (TCP, trafic entrant) » (wf.msc ou Enable-NetFirewallRule), forcer la réplication (repadmin /syncall SRV-DC1), puis vérifier que j.ribeiro est désactivé sur SRV-DC1.',
  hints: ['Chaque contrôleur a sa copie de l’annuaire. Comparez j.ribeiro sur les deux : Get-ADUser -Identity j.ribeiro -Server SRV-DC1, puis -Server SRV-DC3 depuis le serveur lui-même.', 'repadmin /replsummary sur SRV-DC1 donne le code de l’erreur et le sens en panne. 1722 : le serveur RPC du partenaire n’est pas joignable. Testez le port 135 de SRV-DC3.', 'Sur SRV-DC3, regardez les règles entrantes du pare-feu Windows : celle des services de domaine Active Directory est désactivée. Réactivez-la, puis repadmin /syncall SRV-DC1.'],
  inject: [{ do: 'set', path: D3 + '.win.fw.rules[id=ad-tcp].enabled', value: false }, { do: 'set', path: D3 + '.win.ad.users[sam=j.ribeiro].enabled', value: false }, { do: 'ad.audit', dev: D3, id: 4725, who: 'Administrateur', target: 'j.ribeiro', at: [-1, '18:12'], ageSec: 50400 }, { do: 'ad.lastok', src: D3, dst: D1, at: [-1, '17:38'], ago: 54000 }],
  probes: [{ t: 'adrepl', src: D3, dst: D1 }, { t: 'adsame', user: 'j.ribeiro' }],
  roots: [{ path: D3 + '.win.fw.rules[id=ad-tcp].enabled', eq: true }, { probe: { t: 'aduser', dev: D1, user: 'j.ribeiro', enabled: false } }],
  fix: [{ do: 'set', path: D3 + '.win.fw.rules[id=ad-tcp].enabled', value: true }, { do: 'ad.sync' }],
  workarounds: { coupe: [{ do: 'set', path: D3 + '.win.fw.profiles.domain.enabled', value: false }, { do: 'ad.sync' }] },
  verify: ['replic:' + D3 + '>' + D1],
  verifyText: 'Lis le compte j.ribeiro sur chacun des deux contrôleurs (Get-ADUser -Identity j.ribeiro -Server <contrôleur>) : Enabled doit valoir False partout.',
  traps: ['Désactiver aussi le compte sur SRV-DC1 règle j.ribeiro, mais le prochain départ posera le même problème.', 'Couper le pare-feu de SRV-DC3 rétablit la réplication en supprimant la protection.', 'Regarder la réplication depuis SRV-DC3 seulement : le sens SRV-DC1 vers SRV-DC3 fonctionne et rassure à tort.'],
  optimal: ['Comparer le compte sur les deux contrôleurs', 'repadmin /replsummary sur SRV-DC1 : 1722', 'Tester le port 135 de SRV-DC3', 'Réactiver la règle Active Directory du pare-feu', 'repadmin /syncall SRV-DC1, vérifier le compte sur SRV-DC1'] });

/* symptôme vécu (un seul sens), cause classique : code 8457 */
add({ id: 'dc_sens_unique', base: 'ch12', track: SEC, level: 3, origin: 'classique', title: 'Réplication à sens unique : entrée désactivée (8457)', skills: ['ad-install', 'ad-compte', 'diag'],
  ticket: tk('Support N1', 'La nouvelle comptable ne peut pas ouvrir de session',
    'Bonjour, j’ai créé ce matin sur SRV-DC3 le compte de Nour Perrin (n.perrin, mot de passe Perrin#2026). Sur PC-01, Windows répond que le nom d’utilisateur ou le mot de passe est incorrect. J’ai réinitialisé le mot de passe deux fois, je le vois bien dans la console de SRV-DC3. Un collègue a fait une maintenance de l’annuaire sur SRV-DC1 hier soir, il dit que tout réplique « puisque ses changements arrivent bien sur SRV-DC3 ».'),
  cause: 'L’option DISABLE_INBOUND_REPL a été posée sur SRV-DC1 pendant la maintenance et jamais retirée. SRV-DC1 envoie toujours ses changements mais refuse d’en recevoir : le compte créé sur SRV-DC3 n’existe pas sur SRV-DC1, qui authentifie PC-01. repadmin affiche 8457 (la destination rejette la réplication).',
  solution: 'repadmin /options SRV-DC1 montre DISABLE_INBOUND_REPL ; repadmin /options SRV-DC1 -DISABLE_INBOUND_REPL la retire. Puis repadmin /syncall SRV-DC1 et Get-ADUser -Identity n.perrin -Server SRV-DC1.',
  hints: ['La réplication se vérifie sens par sens. Les changements de SRV-DC1 arrivent sur SRV-DC3 : et l’inverse ?', 'repadmin /replsummary : SRV-DC1 en destination est en échec avec 8457, « le serveur de destination rejette les demandes ». Ce n’est ni le réseau ni le DNS, c’est un réglage de SRV-DC1.', 'repadmin /options SRV-DC1, puis repadmin /options SRV-DC1 -DISABLE_INBOUND_REPL et repadmin /syncall SRV-DC1.'],
  inject: [{ do: 'set', path: D1 + '.win.repl.noIn', value: true }, { do: 'push', path: D3 + '.win.ad.users', item: NEW }, { do: 'ad.audit', dev: D3, id: 4720, who: 'Administrateur', target: 'n.perrin', at: [0, '08:03'], ageSec: 1800 }, { do: 'ad.lastok', src: D3, dst: D1, at: [-1, '18:41'], ago: OLD * 4 }],
  probes: [{ t: 'adrepl', src: D3, dst: D1 }, { t: 'whocan', host: 'PC-01', user: 'n.perrin', pwd: NEW.pwd }],
  roots: [{ path: D1 + '.win.repl.noIn', eq: false }, { probe: { t: 'aduser', dev: D1, user: 'n.perrin', enabled: true } }],
  fix: [{ do: 'set', path: D1 + '.win.repl.noIn', value: false }, { do: 'ad.sync' }],
  verify: ['login:PC-01:n.perrin', 'replic:' + D3 + '>' + D1],
  verifyText: 'Ouvre la session de n.perrin sur PC-01, ou lis son compte sur chacun des deux contrôleurs (Get-ADUser -Identity n.perrin -Server <contrôleur>).',
  traps: ['Recréer n.perrin sur SRV-DC1 : la session s’ouvre, mais rien d’autre ne réplique et les deux comptes entreront en conflit.', 'Réinitialiser encore le mot de passe : ce n’est pas le mot de passe, le compte n’existe pas sur le contrôleur interrogé.', 'Conclure que tout réplique parce qu’un sens fonctionne.'],
  optimal: ['Get-ADUser n.perrin sur SRV-DC1 : introuvable', 'repadmin /replsummary : 8457 vers SRV-DC1', 'repadmin /options SRV-DC1', 'Retirer DISABLE_INBOUND_REPL', 'repadmin /syncall SRV-DC1, relire le compte sur SRV-DC1'] });

/* classique : code 8524 */
add({ id: 'dc_dns_public', base: 'ch12', track: SEC, level: 3, origin: 'classique', title: 'Réplication 8524 : DNS public sur un contrôleur', skills: ['ad-install', 'dns', 'ad-compte', 'diag'],
  ticket: tk('Bruno Durand (RH)', 'Mon nouveau mot de passe est refusé',
    'Bonjour, le support a réinitialisé mon mot de passe ce matin (sur SRV-DC1). Le nouveau, Durand#2026-RH, est refusé sur PC-02, l’ancien fonctionne encore ! Le support m’a dit de l’essayer sur PC-01 : là, le nouveau passe. Hier soir, quelqu’un a modifié la carte réseau de SRV-DC3 parce que ses mises à jour Windows étaient lentes.'),
  cause: 'SRV-DC3 utilise des DNS publics (8.8.8.8, 1.1.1.1), qui ne connaissent pas toulouse.local. Il ne trouve plus SRV-DC1 : il ne tire plus ses changements (erreur 8524, échec de recherche DNS) et ne peut pas non plus lui redemander un mot de passe refusé. PC-02, authentifié par SRV-DC3, garde donc l’ancien mot de passe. NetBIOS est désactivé sur ce serveur durci : aucun repli ne masque le problème.',
  solution: 'Sur SRV-DC3 : Set-DnsClientServerAddress -InterfaceAlias Ethernet0 -ServerAddresses 10.10.10.10,127.0.0.1, puis repadmin /syncall SRV-DC3 et vérifier avec repadmin /replsummary : 0 échec. L’accès à Internet passe par les redirecteurs du serveur DNS, jamais par la carte réseau d’un contrôleur.',
  hints: ['Le même compte n’a pas le même mot de passe selon le poste : chaque poste est authentifié par un contrôleur différent (nltest /dsgetdc:toulouse.local).', 'repadmin /replsummary : SRV-DC3 en destination est en échec avec 8524, un échec de recherche DNS. Quel serveur DNS SRV-DC3 utilise-t-il ?', 'ipconfig /all sur SRV-DC3 : 8.8.8.8. Remettez 10.10.10.10 puis 127.0.0.1, puis repadmin /syncall SRV-DC3.'],
  inject: [{ do: 'set', path: DNS3, value: ['8.8.8.8', '1.1.1.1'] }, { do: 'set', path: D1 + '.win.ad.users[sam=b.durand].pwd', value: 'Durand#2026-RH' }, { do: 'set', path: D1 + '.win.ad.users[sam=b.durand].pwdSetDays', value: 0 }, { do: 'ad.audit', dev: D1, id: 4724, who: 'Administrateur', target: 'b.durand', at: [0, '08:07'], ageSec: 1800 }, { do: 'ad.lastok', src: D1, dst: D3, at: [-1, '18:26'], ago: OLD * 4 }],
  probes: [{ t: 'adrepl', src: D1, dst: D3 }, { t: 'login', host: 'PC-02', user: 'b.durand' }],
  roots: [{ path: DNS3, hasNot: '8.8.8.8' }, { path: DNS3, hasNot: '1.1.1.1' }],
  fix: [{ do: 'set', path: DNS3, value: [IP1, LO] }, { do: 'ad.sync' }],
  workarounds: { hosts: [{ do: 'push', path: D3 + '.hostsFile', item: { ip: IP1, name: 'srv-dc1.toulouse.local' } }, { do: 'ad.sync' }] },
  verify: ['login:PC-02:b.durand', 'replic:' + D1 + '>' + D3],
  verifyText: 'Ouvre la session de Bruno Durand sur PC-02 avec son nouveau mot de passe, ou lis son compte sur chacun des deux contrôleurs (Get-ADUser -Identity b.durand -Server <contrôleur> -Properties PasswordLastSet).',
  traps: ['Réinitialiser le mot de passe sur SRV-DC3 : Bruno ouvre sa session, mais SRV-DC3 reste coupé de l’annuaire.', 'Garder 8.8.8.8 en second : dès que le premier DNS tarde à répondre, le contrôleur interroge Internet sur toulouse.local.', 'Ajouter SRV-DC1 dans le fichier hosts : cela cache la panne au lieu de la réparer.'],
  optimal: ['nltest /dsgetdc sur PC-02 : SRV-DC3', 'repadmin /replsummary : 8524 vers SRV-DC3', 'ipconfig /all sur SRV-DC3 : DNS publics', 'Remettre 10.10.10.10 puis 127.0.0.1', 'repadmin /syncall SRV-DC3, relire le compte sur SRV-DC3'] });

/* classique : code 1398 */
add({ id: 'dc_heure', base: 'ch12', track: SEC, level: 3, origin: 'classique', title: 'Réplication 1398 : l’horloge d’un contrôleur a dérivé', skills: ['ad-install', 'ad-compte', 'diag'],
  vary: { k: [{ key: 'avance', min: 13 }, { key: 'retard', min: -11 }] },
  ticket: tk('Bruno Durand (RH)', 'Impossible d’ouvrir ma session, histoire d’heure',
    'Bonjour, depuis ce matin PC-02 refuse ma session : Windows parle d’un décalage horaire entre le client et le serveur. L’heure de mon poste est pourtant exacte, je l’ai comparée à mon téléphone. Alice, sur PC-01, n’a aucun problème.'),
  cause: 'L’horloge de SRV-DC3 s’est décalée ({{k.min}} minutes) : son service de temps Windows est arrêté et désactivé, il ne se synchronise plus sur SRV-DC1. PC-02 est authentifié par SRV-DC3 : au-delà de 5 minutes d’écart, Kerberos refuse. La réplication échoue dans les deux sens pour la même raison (1398).',
  solution: 'Sur SRV-DC3 : Set-Service W32Time -StartupType Automatic, Start-Service W32Time, w32tm /resync, puis w32tm /query /source (SRV-DC1). Vérifier avec repadmin /replsummary puis ouvrir la session sur PC-02.',
  hints: ['Le poste est à l’heure. Le message parle du serveur : lequel authentifie PC-02 ? (nltest /dsgetdc:toulouse.local)', 'Comparez l’heure des deux contrôleurs. repadmin /replsummary parle aussi d’une différence d’heure (1398).', 'Sur SRV-DC3, le service W32Time est désactivé : remettez-le en automatique, démarrez-le, puis w32tm /resync.'],
  inject: [{ do: 'svc', dev: D3, name: 'W32Time', state: 'stopped' }, { do: 'set', path: D3 + '.win.svc.W32Time.start', value: 'disabled' }, { do: 'set', path: D3 + '.clockSkewMin', value: '{{k.min}}' }, { do: 'ad.lastok', src: D1, dst: D3, ago: OLD }, { do: 'ad.lastok', src: D3, dst: D1, ago: OLD }],
  probes: [{ t: 'adrepl', src: D1, dst: D3 }, { t: 'adrepl', src: D3, dst: D1 }, { t: 'login', host: 'PC-02', user: 'b.durand' }],
  roots: [{ path: D3 + '.win.svc.W32Time.state', eq: 'running' }, { path: D3 + '.win.svc.W32Time.start', in: ['auto', 'auto-delayed'] }],
  fix: [{ do: 'set', path: D3 + '.win.svc.W32Time.start', value: 'auto' }, { do: 'svc', dev: D3, name: 'W32Time', state: 'running' }, { do: 'set', path: D3 + '.clockSkewMin', value: 0 }, { do: 'ad.sync' }],
  workarounds: { main: [{ do: 'set', path: D3 + '.clockSkewMin', value: 0 }, { do: 'ad.sync' }] },
  verify: ['login:PC-02:*'],
  verifyText: 'Ouvre la session de Bruno Durand sur PC-02.',
  traps: ['Régler l’heure de PC-02 sur celle de SRV-DC3 : le poste sera refusé par SRV-DC1 et par tout le reste du domaine.', 'Corriger l’heure de SRV-DC3 à la main sans relancer W32Time : elle dérivera de nouveau.', 'Synchroniser SRV-DC3 sur Internet : dans un domaine, un contrôleur secondaire suit l’émulateur PDC.'],
  optimal: ['nltest /dsgetdc sur PC-02 : SRV-DC3', 'Comparer l’heure des deux contrôleurs, repadmin /replsummary : 1398', 'sc query w32time sur SRV-DC3 : arrêté, désactivé', 'Automatique, démarrer, w32tm /resync', 'repadmin /replsummary, puis session sur PC-02'] });

/* ------------------------------------------------------------------ sondes propres au chapitre */
/* ouverture de session avec le mot de passe que l'utilisateur tape vraiment (la sonde « login » lit celui de la copie du premier contrôleur) */
SIM.probes.whocan = (W, p) => { if (!SIM.ad.dcs(W, 'toulouse.local').some(d => SIM.ad.userOf(d.win.ad, p.user))) return { ok: true, why: 'compte pas encore créé' }; const r = SIM.ad.logon(W, p.host, p.user, p.pwd, { dry: true }); return { ok: r.ok && !r.cached, why: r.ok ? (r.cached ? 'cache' : 'ouverture de session réussie') : r.code + ' : ' + r.msg }; };
/* les deux copies disent-elles la même chose de ce compte (actif ou désactivé) ? */
SIM.probes.adsame = (W, p) => { const l = SIM.ad.dcs(W, 'toulouse.local').map(d => { const u = SIM.ad.userOf(d.win.ad, p.user); return d.name + ' : ' + (!u ? 'absent' : u.enabled === false ? 'désactivé' : 'actif'); }); return { ok: l.every(x => x.split(' : ')[1] === l[0].split(' : ')[1]), why: p.user + ' ' + l.join(', ') }; };
/* combien de ces comptes restent actifs sur SRV-DC1 ? */
SIM.probes.nbon = (W, p) => { const A = W.d(D1).win.ad; const n = p.users.filter(s => { const u = SIM.ad.userOf(A, s); return u && u.enabled !== false; }).length; return { ok: n === p.n, why: n + ' compte(s) encore actif(s) sur ' + p.users.length }; };
})(typeof globalThis !== 'undefined' ? globalThis : window);
