/* ============================================================================
   Chapitre 17 : incidents de sécurité, vus par le défenseur (détecter, contenir, corriger, prouver). Mécanique commune : docs/CHANTIERS.md ;
   état et sondes : src/engine/79c-incidents.js (SIM.sec) ; protections de couche 2 : src/engine/44-l2sec.js.

   SIM.WORLDS.ch17 = START (avant le chantier) + BUILD (ce que la mise en place construit).
   Origine de chaque mission (`origin`) :
     'vécue'     : écrit dans un compte rendu de TP de l'auteur (TP1 MITM SSH, HARDEN TP2 PingCastle, TP1 pfSense / DMZ) ;
     'classique' : incident courant, documenté par l'ANSSI, le CERT-FR, Microsoft, Cisco ou MITRE.
   Aucune commande d'attaque n'est donnée ni jouable. L'intrus n'est jamais dessiné sur la carte : il se trouve par son adresse MAC et son port.
   Aucun mot de passe des comptes rendus n'est repris.
   ============================================================================ */
(function (g) {
'use strict';
const SIM = g.SIM; const add = f => SIM.faults.push(f);
SIM.WORLDS = SIM.WORLDS || {};
const ROOT = 'DC=toulouse,DC=local', AD = 'SRV-DC1.win.ad', DC = 'SRV-DC1', FIC = 'SRV-FIC', WEB = 'SRV-WEB', LNX = 'SRV-LNX', ADM = 'PC-ADM', PF = 'pfsense-tls';
const OU_PC = 'OU=Postes,' + ROOT, OU_SRV = 'OU=Serveurs,' + ROOT, OU_DC = 'OU=Domain Controllers,' + ROOT;
const SEC = 'securisation', DOM = 'toulouse.local';
const F = n => 'FastEthernet0/' + n, G1 = 'GigabitEthernet0/1', G2 = 'GigabitEthernet0/2';
const tk = (from, subject, body) => ({ from, subject, body, site: 'toulouse' });
const set = (path, value) => ({ do: 'set', path, value }), push = (path, item) => ({ do: 'push', path, item });
const port = (sw, p) => sw + '.ports.' + p;
const gpo = (id, name, target, settings) => ({ id, name, enabled: true, userEnabled: true, compEnabled: true, links: [{ target, enforced: false, enabled: true, order: 2 }], secFilter: ['Utilisateurs authentifiés'], readers: ['Utilisateurs authentifiés'], settings });
const gpup = (...l) => l.map(dev => ({ do: 'gpocomputer', dev }));
const renew = (...l) => l.map(dev => ({ do: 'renew', dev }));
const seclog = (dev, id, msg, ageSec) => ({ do: 'log', dev, chan: 'evt:Sécurité', id, source: 'Microsoft-Windows-Security-Auditing', level: 'Information', msg, ageSec });
const LOST = [...['PC-01', 'PC-02'].map(dev => ({ do: 'release', dev })), ...renew('PC-01', 'PC-02')];   // les postes ont redémarré : ils redemandent une adresse
const H = 3600, PCS = ['PC-01', 'PC-02', ADM];
const G_LL = 'GPO_Sans_LLMNR', G_SP = 'GPO_DC_Sans_Spouleur', gp = n => AD + '.gpos[name=' + n + ']';
const LL = { scope: 'computer', id: 'dns.llmnrOff', value: 'enabled' }, SP = { scope: 'computer', id: 'svc.Spooler', value: 'disabled' };
const PWD_ON = { do: 'lx.replace', dev: WEB, path: '/etc/ssh/sshd_config', from: 'PasswordAuthentication no', to: 'PasswordAuthentication yes' };
const PWD_OFF = { do: 'lx.replace', dev: WEB, path: '/etc/ssh/sshd_config', from: 'PasswordAuthentication yes', to: 'PasswordAuthentication no' };
const SSHD = { do: 'lx.svc', dev: WEB, name: 'ssh', op: 'restart' };
const hostkey = (dev, k) => ({ do: 'lx.write', dev, path: '/etc/ssh/ssh_host_ed25519_key.pub', content: 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAI' + k + ' root@' + dev.toLowerCase() + '\n', m: '0644', o: 'root', g: 'root' });

/* ------------------------------------------------------------------ point de départ */
const START = [
  set(PF + '.snort.ifaces[iface=wan].block', false),   // Snort alerte sur le WAN sans bloquer : sinon un simple test depuis PCEXT coupe PCEXT, et l'attaque SSH s'arrête au premier paquet
  ...[DC, FIC, 'PC-01', 'PC-02', ADM].map(d => set(d + '.win.svc.Spooler', { state: 'running', start: 'auto' })),
  { do: 'ntfsdir', dev: FIC, path: 'E:\\Sauvegardes' },
  { do: 'sec.backup', dev: FIC, src: 'D:\\Partages', dst: 'E:\\Sauvegardes' },
  hostkey(LNX, 'NfQb1sX0m3ZrT8yVh2KcLw9uJe5RoGd7PaMiHk4BtYx'), hostkey(WEB, 'KzR4dWc7TqY1nLh8GvUe3JxSb6MoFa0PiEt9HkXy2Bu'),
  set('SW-T2.pwdEncrypt', true), set('SW-T2.users', [{ name: 'admin', priv: 15, pwd: 'Cisco#2026', kind: 'password' }]),
  push('SW-T3.users', { name: 'support', priv: 15, pwd: 'Infogerance#26' })   // compte du prestataire, déjà en « secret »
];
/* ------------------------------------------------------------------ construction de référence */
const SNOOP = [
  set('SW-T2.snoop', { on: true, vlans: [20], opt82: false }), set('SW-T2.dai', { vlans: [20] }),
  ...[G1, G2].map(p => set(port('SW-T2', p) + '.snoopTrust', true)), ...[G1, G2].map(p => set(port('SW-T2', p) + '.daiTrust', true))
];
const BUILD = [
  push(AD + '.gpos', gpo('GPO17', G_LL, OU_PC, [LL])), push(AD + '.gpos', gpo('GPO18', G_SP, OU_DC, [SP])), ...gpup(...PCS, DC),
  ...SNOOP, ...renew('PC-01', 'PC-02'),
  set('SW-T2.users', [{ name: 'admin', priv: 15, pwd: 'Cisco#2026' }]),
  PWD_OFF, SSHD
];
SIM.WORLDS.ch17 = { ch: 17, title: 'Incidents de sécurité : détecter, contenir, corriger, prouver', steps: START.concat(BUILD) };

const P_SNOOP = { t: 'sec.snoop', dev: 'SW-T2', vlan: 20, dai: true, trust: [G1, G2] };
const P_SNOOP1 = { t: 'sec.snoop', dev: 'SW-T2', vlan: 20, dai: true, trust: [G1], may: [G2] };   // Gi0/2 mène à des postes : le laisser non approuvé est plus strict, pas une faute
const P_DHCP = { t: 'sec.dhcp', from: ['PC-01', 'PC-02'], server: '10.10.10.10' };
const SITE = { t: 'connect', from: 'PCEXT', to: '198.51.100.2', port: 443 };
const KEYSSH = { t: 'ssh', from: ADM, to: '10.10.50.10', user: 'tssr' };
const ISOL = { t: 'sec.contained' };

/* ======================= MISSION DE MISE EN PLACE ======================= */
add({ id: 'sec_mise_en_place', kind: 'setup', track: SEC, origin: 'classique', level: 3, par: 3600, title: 'Mise en place : fermer les portes avant l’incident', skills: ['gpo', 'switch-secu', 'lx-ssh', 'ssh-cisco', 'diag'],
  ticket: tk('Responsable sécurité', 'Chantier : cinq portes à fermer',
    'Bonjour, l’audit a relevé cinq points faibles faciles à exploiter depuis le réseau. On les ferme avant qu’ils servent. Cahier des charges :\n' +
    '1. Postes : une GPO « ' + G_LL + ' », liée à l’OU Postes, supprime LLMNR (Modèles d’administration › Réseau › Client DNS). Un poste ne doit plus demander un nom à ses voisins.\n' +
    '2. SRV-DC1 : une GPO « ' + G_SP + ' », liée à l’OU Domain Controllers, met le Spouleur d’impression sur Désactivé. Un contrôleur de domaine n’imprime pas.\n' +
    '3. SW-T2, VLAN 20 : DHCP snooping (sans l’option 82) et inspection ARP. Seuls les deux liens vers les autres commutateurs, Gi0/1 et Gi0/2, sont approuvés. PC-01 et PC-02 doivent garder leur réseau. SW-T3 sera fait plus tard.\n' +
    '4. SW-T2 : le mot de passe du compte admin est en type 7, donc réversible. Garde le même mot de passe, mais stocke-le avec « secret ».\n' +
    '5. SRV-WEB : connexion SSH par clé seulement. La clé de PC-ADM est déjà installée, teste-la avant de fermer.\n' +
    'Pour valider : montre la table des liaisons de SW-T2, l’état du Spouleur sur SRV-DC1, et une connexion SSH par clé vers SRV-WEB depuis PC-ADM.'),
  cause: 'Mission de mise en place : rien n’était cassé. LLMNR, le Spouleur d’un contrôleur, un réseau d’accès sans contrôle, un mot de passe réversible et un SSH ouvert aux mots de passe sont cinq portes que les incidents de ce chapitre utilisent.',
  solution: 'GPO ' + G_LL + ' (OU Postes) : « Désactiver la résolution de noms multidiffusion » = Activé. GPO ' + G_SP + ' (OU Domain Controllers) : Paramètres de sécurité › Services système › Spouleur d’impression = Désactivé. gpupdate /force sur les postes et sur SRV-DC1. SW-T2 : ip dhcp snooping, ip dhcp snooping vlan 20, no ip dhcp snooping information option, ip dhcp snooping trust et ip arp inspection trust sur Gi0/1 et Gi0/2, ipconfig /renew sur PC-01, puis ip arp inspection vlan 20. Depuis la console : no username admin, username admin privilege 15 secret …, puis write memory. SRV-WEB : PasswordAuthentication no dans /etc/ssh/sshd_config, sshd -t, systemctl restart ssh.',
  hints: ['Traite les cinq points un par un et vérifie chacun avant le suivant. Pour SW-T2, l’ordre compte : l’inspection ARP s’appuie sur la table remplie par DHCP snooping.', 'Active d’abord DHCP snooping, approuve Gi0/1 et Gi0/2, renouvelle le bail de PC-01, lis show ip dhcp snooping binding, et seulement après active l’inspection ARP.', 'Le nom de la GPO est à double sens : « Désactiver la résolution de noms multidiffusion » doit être sur Activé. Après chaque GPO, gpupdate /force sur les machines visées. Garde ta session SSH ouverte pendant que tu testes la clé.'],
  inject: START,
  steps: ['^(New-GPO|New-GPLink|Set-GPRegistryValue)\\b.*GPO_(Sans_LLMNR|DC_Sans_Spouleur)', '^GPO « GPO_(Sans_LLMNR|DC_Sans_Spouleur) » (créé|lié|:)', '^gpupdate', '^no username admin', '^(no )?ip dhcp snoop', '^ip arp insp\\S* trust', '^ipconfig /re(new|lease)', 'sshd_config'],
  probes: [
    { t: 'sec.gpo', host: PCS, id: LL.id, eq: 'on', applied: true, label: 'LLMNR est désactivé sur les trois postes de Toulouse' },
    { t: 'sec.gpo', host: DC, id: SP.id, eq: 'disabled', label: 'Une GPO désactive le Spouleur du contrôleur de domaine' },
    { t: 'sec.svc', dev: DC, name: 'Spooler', start: 'disabled', label: 'Le Spouleur de SRV-DC1 est arrêté et désactivé' },
    Object.assign({}, P_SNOOP, { label: 'SW-T2 : DHCP snooping et inspection ARP sur le VLAN 20, seuls les liens entre commutateurs approuvés' }),
    { t: 'sec.iosuser', dev: 'SW-T2', user: 'admin', secret: true, label: 'SW-T2 : le mot de passe du compte admin n’est plus réversible' },
    { t: 'sec.sshd', dev: WEB, label: 'SRV-WEB : SSH par clé seulement' }
  ],
  roots: [{ probe: P_SNOOP }, { probe: P_DHCP }, { probe: { t: 'ping', from: 'PC-01', to: '10.10.10.10' } }, { probe: { t: 'ping', from: 'PC-02', to: '10.10.10.10' } }, { probe: KEYSSH }, { probe: { t: 'ssh', from: ADM, to: '10.10.30.2', user: 'admin' } }],
  fix: BUILD,
  verify: ['snoopbind:SW-T2', 'svc:SRV-DC1:Spooler', 'ssh:PC-ADM:10.10.50.10'], verifyAll: true,
  checks: ['gpresult /r (PC-01, SRV-DC1)', 'sc query Spooler (SRV-DC1)', 'show ip dhcp snooping (SW-T2)', 'show ip dhcp snooping binding (SW-T2)', 'show ip arp inspection vlan 20 (SW-T2)', 'show running-config | include username (SW-T2)', 'sudo sshd -t (SRV-WEB)'],
  verifyText: 'Cahier de tests : lis show ip dhcp snooping binding sur SW-T2 (PC-01 doit y être), l’état du service Spooler sur SRV-DC1, puis ouvre une connexion SSH de PC-ADM vers tssr@10.10.50.10.',
  traps: ['Activer l’inspection ARP avant que la table des liaisons soit remplie : PC-01 est coupé du réseau jusqu’à son prochain bail.', 'Laisser l’option 82 : le commutateur l’ajoute, et le relais DHCP de SW-T1 jette la demande. Plus personne n’a d’adresse.', 'Taper username … secret sans supprimer l’ancien compte : IOS refuse d’avoir un password et un secret pour le même nom.', 'Oublier d’approuver Gi0/1 : les réponses du vrai serveur DHCP sont jetées comme celles d’un pirate.', 'Couper les mots de passe SSH sans avoir testé la clé : on s’enferme dehors.', 'Lier la GPO du Spouleur à l’OU Serveurs : le contrôleur n’y est pas.'],
  optimal: ['Créer et lier ' + G_LL + ', puis gpupdate /force sur les postes', 'Créer et lier ' + G_SP + ', puis gpupdate /force sur SRV-DC1', 'SW-T2 : snooping, option 82, ports approuvés, bail de PC-01, inspection ARP', 'no username admin, username admin … secret, write memory', 'Tester la clé, puis PasswordAuthentication no et systemctl restart ssh', 'Dérouler le cahier de tests'] });

/* ======================= INCIDENTS (monde de référence ch17) ======================= */
add({ id: 'sec_partage_e', base: 'ch17', track: SEC, origin: 'vécue', level: 1, title: 'Un partage oublié expose tout un disque', skills: ['ntfs-partage', 'diag'],
  ticket: tk('Service RH', 'Je vois les sauvegardes de tout le monde ?',
    'Bonjour, en cherchant un document j’ai tapé \\\\SRV-FIC dans l’explorateur. À côté des dossiers habituels, il y a un partage que je ne connais pas. Dedans, un dossier Sauvegardes avec les fichiers de tous les services, y compris ceux de la direction. Je n’ai rien ouvert, mais je pense que je ne devrais pas voir ça.'),
  cause: 'Un partage nommé « E » publie la racine du disque E: de SRV-FIC, avec le droit de lecture pour Tout le monde. Il a été créé pendant l’installation du serveur, pour copier des fichiers, et jamais retiré. Les sauvegardes de tous les services étaient lisibles par n’importe quel compte.',
  solution: 'Sur SRV-FIC : net share pour lister les partages et leur chemin, puis net share E /delete (ou Remove-SmbShare -Name E). Relire la liste ensuite.',
  hints: ['La liste complète des partages d’un serveur, avec le dossier publié par chacun, tient en une commande.', 'Sur SRV-FIC, net share (ou Get-SmbShare). Quel partage ne correspond à aucun service, et que publie-t-il ?', 'net share E /delete, puis relis net share.'],
  inject: [push(FIC + '.win.shares', { name: 'E', path: 'E:\\', comment: '', perms: [{ who: 'Tout le monde', access: 'Read' }], abe: false }), { do: 'ntfsdir', dev: FIC, path: 'E:\\', inherit: false, acl: [{ who: 'BUILTIN\\Administrateurs', type: 'allow', rights: 'FullControl', applies: 'this+sub' }, { who: 'Tout le monde', type: 'allow', rights: 'ReadAndExecute', applies: 'this+sub' }] }],
  probes: [{ t: 'share', from: 'PC-02', user: 'b.durand', unc: '\\\\SRV-FIC\\E', not: true }],
  roots: [{ probe: { t: 'sec.rootshare', dev: FIC } }],
  fix: [{ do: 'del', path: FIC + '.win.shares[name=E]' }],
  workarounds: { droits: [set(FIC + '.win.shares[name=E].perms', [{ who: 'Administrateurs', access: 'Full' }])], cache: [{ do: 'del', path: FIC + '.win.shares[name=E]' }, push(FIC + '.win.shares', { name: 'E_old$', path: 'E:\\', comment: '', perms: [{ who: 'Tout le monde', access: 'Read' }] })] },
  verify: ['shares:' + FIC],
  verifyText: 'Relis la liste des partages de SRV-FIC (net share ou Get-SmbShare) : plus aucun ne doit publier un disque entier.',
  traps: ['Renommer le partage avec un $ à la fin : il disparaît de l’explorateur, mais il s’ouvre toujours pour qui connaît le nom.', 'Supprimer E$ : c’est le partage administratif de Windows, il est réservé aux administrateurs et revient au redémarrage.', 'Supprimer le dossier Sauvegardes : le partage est en trop, pas les sauvegardes.'],
  optimal: ['net share : « E » publie E:\\', 'Vérifier que personne ne s’en sert (Get-SmbOpenFile)', 'net share E /delete', 'Relire net share'] });

add({ id: 'sec_spouleur', base: 'ch17', track: SEC, origin: 'vécue', level: 2, title: 'Le Spouleur tourne encore sur le contrôleur', skills: ['gpo', 'diag-gpo', 'ad-ou'],
  ticket: tk('Responsable sécurité', 'PingCastle signale toujours le Spouleur sur SRV-DC1',
    'Bonjour, le dernier rapport PingCastle remonte à nouveau « Spouleur d’impression actif sur un contrôleur de domaine ». C’est un point noté haut : ce service permet de forcer le contrôleur à s’authentifier auprès d’une machine choisie par l’attaquant. On a pourtant une GPO pour ça, ' + G_SP + ', elle existe toujours et son contenu est bon. Un collègue a rangé les GPO vendredi. Je veux une correction qui tienne, pas un service arrêté à la main.'),
  cause: 'La GPO ' + G_SP + ' est liée à l’OU Serveurs. SRV-DC1 est dans l’OU Domain Controllers : la GPO ne s’applique pas à lui. Le Spouleur a repris son démarrage automatique.',
  solution: 'Dans la console Gestion de stratégie de groupe, lier ' + G_SP + ' à l’OU Domain Controllers (et retirer le lien sur Serveurs), puis gpupdate /force sur SRV-DC1. Vérifier avec sc qc Spooler et sc query Spooler.',
  hints: ['La GPO est bonne, le serveur n’en reçoit rien. gpresult /r sur SRV-DC1 montre ce qu’il applique vraiment.', 'Une GPO agit sur les ordinateurs de l’OU où elle est liée. Dans quelle OU se trouve SRV-DC1 ?', 'Lie ' + G_SP + ' à l’OU Domain Controllers, puis gpupdate /force sur SRV-DC1.'],
  inject: [set(gp(G_SP) + '.links', [{ target: OU_SRV, enforced: false, enabled: true, order: 1 }]), set('SRV-DC1.win.svc.Spooler', { state: 'running', start: 'auto' }), ...gpup(DC, FIC)],
  steps: ['^New-GPLink\\b.*GPO_DC_Sans_Spouleur', '^GPO « GPO_DC_Sans_Spouleur » (lié|: lien sur OU=Serveurs)', '^Remove-GPLink\\b.*GPO_DC_Sans_Spouleur.*Serveurs'],
  probes: [{ t: 'sec.svc', dev: DC, name: 'Spooler', start: 'disabled' }],
  roots: [{ probe: { t: 'sec.gpo', host: DC, id: SP.id, eq: 'disabled' } }],
  fix: [set(gp(G_SP) + '.links', [{ target: OU_DC, enforced: false, enabled: true, order: 2 }]), ...gpup(DC)],
  workarounds: { main: [set('SRV-DC1.win.svc.Spooler', { state: 'stopped', start: 'disabled' })] },
  verify: ['svc:SRV-DC1:Spooler'],
  verifyText: 'Relis l’état du service Spooler sur SRV-DC1 (sc query Spooler, ou Get-Service Spooler) : il doit être arrêté, par la GPO.',
  traps: ['Arrêter le service à la main : au prochain changement ou sur un nouveau contrôleur, il revient.', 'Lier la GPO à la racine du domaine : les postes et SRV-FIC ne pourraient plus imprimer.', 'Déplacer SRV-DC1 dans l’OU Serveurs : on lui retire les stratégies prévues pour les contrôleurs.'],
  optimal: ['sc query Spooler sur SRV-DC1 : RUNNING', 'gpresult /r : ' + G_SP + ' absente', 'Lier la GPO à Domain Controllers', 'gpupdate /force', 'sc query Spooler : STOPPED'] });

add({ id: 'sec_type7', base: 'ch17', track: SEC, origin: 'classique', level: 2, title: 'Une configuration de commutateur publiée avec son mot de passe', skills: ['ssh-cisco', 'switch-secu'],
  ticket: tk('Responsable sécurité', 'La configuration de SW-T3 est sur un forum',
    'Bonjour, notre ancien prestataire a demandé de l’aide sur un forum et a collé la configuration entière de SW-T3. La ligne « username support password 7 … » est dedans. Il assure que « c’est chiffré ». Le compte support a tous les droits et sert encore à son successeur : il doit rester. Rendez cette publication sans danger, et faites en sorte que la prochaine fuite le soit aussi.'),
  cause: 'Le mot de passe du compte support de SW-T3 est enregistré avec « password » : en type 7, il se déchiffre en une seconde avec une clé connue de tous. Le mot de passe publié est donc connu. Le changer sans changer de méthode laisserait le même défaut.',
  solution: 'Sur SW-T3 : no username support, puis username support privilege 15 secret <nouveau mot de passe>, et write memory. « secret » enregistre une empreinte, « password 7 » un chiffrement réversible. Vérifier par show running-config | include username et une connexion SSH.',
  hints: ['Type 7 n’est pas un chiffrement solide : considère que le mot de passe est public.', 'Il y a deux choses à changer : le mot de passe lui-même, et la façon dont IOS l’enregistre. Regarde show running-config | include username.', 'Sur SW-T3, supprime le compte puis recrée-le : username support privilege 15 secret <nouveau mot de passe>. Enregistre avec write memory, puis reconnecte-toi en SSH.'],
  inject: [set('SW-T3.pwdEncrypt', true), set('SW-T3.users[name=support]', { name: 'support', priv: 15, pwd: 'Supp0rt-2024', kind: 'password' })],
  steps: ['^no username support'],
  probes: [{ t: 'sec.iosuser', dev: 'SW-T3', user: 'support', leaked: 'Supp0rt-2024' }],
  roots: [{ probe: { t: 'sec.iosuser', dev: 'SW-T3', user: 'support', secret: true } }],
  fix: [set('SW-T3.users[name=support]', { name: 'support', priv: 15, pwd: 'N0uveau-Supp0rt#26' })],
  workarounds: { type7: [set('SW-T3.users[name=support]', { name: 'support', priv: 15, pwd: 'N0uveau-Supp0rt#26', kind: 'password' })] },
  verify: ['ssh:*:10.10.30.3'],
  verifyText: 'Depuis PC-ADM, ouvre une connexion SSH sur SW-T3 (10.10.30.3) avec le compte support et son nouveau mot de passe.',
  traps: ['Remettre le même mot de passe avec « secret » : il est déjà publié.', 'Changer le mot de passe avec « password » : la prochaine configuration copiée le donnera encore.', 'Supprimer le compte : le nouveau prestataire en a besoin.', 'Oublier write memory : au redémarrage, l’ancien mot de passe revient.'],
  optimal: ['show running-config | include username : password 7', 'no username support', 'username support privilege 15 secret …', 'write memory', 'Tester en SSH'] });

add({ id: 'sec_ssh_expose', base: 'ch17', track: SEC, origin: 'classique', level: 2, title: 'SSH ouvert sur Internet : les essais de mot de passe pleuvent', skills: ['portfwd', 'lx-ssh', 'lx-secu', 'pfsense'],
  ticket: tk('Admin TSSR', 'Le journal de SRV-WEB se remplit d’échecs SSH',
    'Bonjour, le journal de SRV-WEB se couvre de « Failed password » venus d’adresses inconnues, jour et nuit. Vendredi soir, quelqu’un a « ouvert un accès pour dépanner de chez lui » et n’a rien refermé. Notre règle : SRV-WEB s’administre en SSH depuis le VLAN d’administration (10.10.30.0/24), par clé, et jamais depuis Internet. Remettez tout en règle, et dites-moi si quelqu’un est entré.'),
  cause: 'Trois réglages ont été ouverts pour un dépannage : une redirection du port 22 sur pfSense vers SRV-WEB, une règle UFW qui accepte le port 22 depuis partout, et l’authentification par mot de passe dans sshd_config. Aucun essai n’a réussi : les seuls « Accepted » du journal viennent de PC-ADM (10.10.30.10), par clé.',
  solution: 'pfSense : supprimer la redirection du port 22 (Firewall → NAT → Port Forward). SRV-WEB : sudo ufw delete allow 22/tcp (la règle IPv4 et sa jumelle « (v6) » partent ensemble ; par numéro, il faut les retirer une par une), PasswordAuthentication no dans /etc/ssh/sshd_config, sudo sshd -t puis sudo systemctl restart ssh. Lire journalctl -u ssh | grep Accepted : seules des connexions par clé depuis PC-ADM (10.10.30.10) ont réussi. Vérifier la connexion par clé depuis PC-ADM.',
  hints: ['Pour qu’un inconnu atteigne ce port, il a fallu ouvrir plusieurs portes. Remonte le chemin depuis Internet : pare-feu, pare-feu du serveur, service.', 'Regarde les redirections de port de pfSense, puis sudo ufw status numbered et sshd_config sur SRV-WEB.', 'Supprime la redirection 22, la règle UFW « 22/tcp Anywhere », remets PasswordAuthentication no et redémarre ssh. Garde la règle UFW du VLAN 10.10.30.0/24.'],
  inject: [push(PF + '.nat.portfwd', { iface: 'wan', proto: 'tcp', dst: { t: 'ifaddr', v: 'wan' }, dport: '22', target: '10.10.50.10', tport: '22', assoc: 'pass', descr: 'dépannage vendredi' }), push(WEB + '.ufw.rules', { to: '22/tcp', from: 'Anywhere', action: 'ALLOW', comment: 'depannage' }), PWD_ON, SSHD,
    { do: 'sec.sshlog', dev: WEB, n: 140 }, { do: 'sec.sshknown', dev: ADM, ips: ['10.10.50.10'] }],
  steps: ['sshd_config'],
  probes: [{ t: 'connect', from: 'PCEXT', to: '198.51.100.2', port: 22, not: true }, { t: 'sec.nofwd', dev: PF, port: 22 }, KEYSSH],
  roots: [{ probe: { t: 'sec.sshd', dev: WEB } }, { probe: { t: 'lxufw', dev: WEB, port: 22, from: '203.0.113.77', expect: false } }],
  fix: [{ do: 'del', path: PF + '.nat.portfwd[descr=dépannage vendredi]' }, { do: 'del', path: WEB + '.ufw.rules[comment=depannage]' }, PWD_OFF, SSHD],
  workarounds: { nat: [{ do: 'del', path: PF + '.nat.portfwd[descr=dépannage vendredi]' }] },
  verify: ['ssh:PC-ADM:10.10.50.10'],
  verifyText: 'Depuis PC-ADM, ouvre une connexion SSH par clé vers tssr@10.10.50.10 : l’administration doit encore marcher.',
  traps: ['Changer le port public (2222 au lieu de 22) : les robots le trouvent aussi.', 'Bloquer les adresses une par une : il en vient d’autres.', 'Supprimer toutes les règles UFW du port 22 : l’administration depuis PC-ADM est coupée.', 'S’arrêter à pfSense : la prochaine ouverture retrouverait un serveur sans défense.'],
  optimal: ['journalctl -u ssh : échecs venus d’Internet, « Accepted » seulement depuis PC-ADM', 'Supprimer la redirection 22 sur pfSense', 'Supprimer la règle UFW ouverte à tous', 'PasswordAuthentication no, sshd -t, systemctl restart ssh', 'Connexion par clé depuis PC-ADM'] });

add({ id: 'sec_snooping_casse', base: 'ch17', track: SEC, origin: 'classique', level: 3, title: 'Après un « nettoyage » de SW-T2, plus d’adresse', skills: ['switch-secu', 'dhcp-relay', 'dhcp', 'diag'],
  vary: { v: [
    { key: 'option82', who: 'Ma collègue des RH, sur PC-02, n’a aucun souci.', cause: 'La ligne « no ip dhcp snooping information option » a disparu de SW-T2. Le commutateur ajoute l’option 82 aux demandes qui entrent par ses ports d’accès, donc à celles de PC-01. PC-02, branché sur SW-T3, arrive par un port approuvé : rien n’est ajouté. Le relais de SW-T1 reçoit une demande qui porte cette option sans adresse de relais : il la juge anormale et la jette.', fixTxt: 'Sur SW-T2 : no ip dhcp snooping information option.', hint: 'show ip dhcp snooping sur SW-T2 indique « Insertion of option 82 is enabled ». Le relais de SW-T1 refuse ces demandes : no ip dhcp snooping information option.', inject: [set('SW-T2.snoop.opt82', true), ...LOST], fix: [set('SW-T2.snoop.opt82', false), ...renew('PC-01', 'PC-02')] },
    { key: 'approuvé', who: 'Ma collègue des RH, sur PC-02, a la même chose.', cause: 'Le port Gi0/1 de SW-T2, qui mène au serveur DHCP, n’est plus approuvé. Le commutateur jette les réponses du vrai serveur, comme il jetterait celles d’un pirate.', fixTxt: 'Sur SW-T2, interface Gi0/1 : ip dhcp snooping trust.', hint: 'show ip dhcp snooping sur SW-T2 liste les ports approuvés. Par quel port arrive la réponse de SRV-DC1 ? Il lui manque ip dhcp snooping trust.', inject: [set(port('SW-T2', G1) + '.snoopTrust', false), ...LOST], fix: [set(port('SW-T2', G1) + '.snoopTrust', true), ...renew('PC-01', 'PC-02')] }] },
  ticket: tk('Service comptabilité', 'Plus de réseau depuis ce matin',
    'Bonjour, mon poste PC-01 n’a plus de réseau depuis que je l’ai allumé. L’icône montre un triangle jaune et l’adresse commence par 169.254. {{v.who}} Hier soir, l’équipe réseau a « nettoyé la configuration » de SW-T2.'),
  cause: '{{v.cause}}', solution: '{{v.fixTxt}} Puis ipconfig /renew sur les postes. Vérifier avec show ip dhcp snooping binding.',
  hints: ['169.254 : le poste a demandé une adresse et personne n’a répondu. Le serveur DHCP va bien. Qui filtre entre les deux ?', 'Lis show ip dhcp snooping sur SW-T2, et compare avec ce que la protection exige : option 82 coupée à cause du relais, ports vers le serveur approuvés.', '{{v.hint}}'],
  steps: ['^ipconfig /re(new|lease)'],
  inject: '{{v.inject}}', probes: [{ t: 'lease', host: 'PC-01', net: '10.10.20.0/24' }, { t: 'lease', host: 'PC-02', net: '10.10.20.0/24' }, P_DHCP],
  roots: [{ probe: P_SNOOP1 }, { probe: P_DHCP }],
  fix: '{{v.fix}}',
  workarounds: { sans: [set('SW-T2.snoop.on', false), { do: 'del', path: 'SW-T2.dai' }, ...renew('PC-01', 'PC-02')] },
  verify: ['ipconfig:PC-01:renew', 'ipconfig:PC-02:renew', 'snoopbind:SW-T2'],
  verifyText: 'Renouvelle l’adresse de PC-01 (ipconfig /renew dans une invite ouverte en administrateur), puis lis show ip dhcp snooping binding sur SW-T2.',
  traps: ['Désactiver DHCP snooping : les postes reviennent, et la porte est rouverte au premier serveur DHCP pirate.', 'Approuver tous les ports : la protection ne protège plus rien.', 'Mettre des adresses fixes sur les postes : l’inspection ARP les bloquera, elles ne sont pas dans la table.'],
  optimal: ['ipconfig /all sur PC-01 : 169.254', 'show ip dhcp snooping sur SW-T2', 'Corriger la ligne fautive', 'ipconfig /renew sur les postes', 'show ip dhcp snooping binding'] });

add({ id: 'sec_dhcp_pirate', base: 'ch17', track: SEC, origin: 'classique', level: 3, title: 'Une box personnelle distribue des adresses', skills: ['switch-secu', 'dhcp', 'diag'],
  ticket: tk('Service comptabilité', 'Internet marche mal et mes dossiers ont disparu',
    'Bonjour, depuis ce matin, je n’ai plus accès aux dossiers partagés ni à l’imprimante. Mon poste PC-01 est pourtant « connecté ». Ma collègue sur PC-02 a le même souci. Un collègue du bureau d’à côté a branché hier soir du matériel à lui pour « avoir du meilleur Wi-Fi ». Et l’équipe réseau faisait des tests sur SW-T2.'),
  cause: 'Une box personnelle, branchée sur la prise T-115 (SW-T2, Fa0/3, VLAN 20), répond aux demandes DHCP avant le vrai serveur et donne des adresses en 192.168.1.x. DHCP snooping aurait jeté ses réponses, mais la protection avait été coupée sur SW-T2 pendant des tests.',
  solution: 'Trouver la box : ipconfig /all (serveur DHCP 192.168.1.1), arp -a (son adresse MAC), show mac address-table sur SW-T2 (son port). Fermer le port : interface Fa0/3, shutdown. Remettre la protection : ip dhcp snooping, ip dhcp snooping vlan 20, puis ipconfig /renew sur PC-01 et PC-02, puis ip arp inspection vlan 20.',
  hints: ['ipconfig /all sur PC-01 : lis l’adresse du serveur DHCP. Est-ce le nôtre ?', 'arp -a donne l’adresse MAC de ce serveur. show mac address-table sur SW-T2 dit sur quel port elle est branchée. Et regarde show ip dhcp snooping : pourquoi n’a-t-elle pas été bloquée ?', 'Ferme Fa0/3 (shutdown), réactive ip dhcp snooping (VLAN 20), renouvelle les deux postes, puis réactive ip arp inspection vlan 20.'],
  inject: [set('SW-T2.snoop.on', false), { do: 'del', path: 'SW-T2.dai' }, set(port('SW-T2', F(3)) + '.adminDown', false), { do: 'sec.intrus', ip: '192.168.1.1', mac: 'B0-BE-76-3A-51-0C', port: 'SW-T2:' + F(3), rogue: { start: '192.168.1.20', mask: '255.255.255.0', gw: '192.168.1.1', dns: ['192.168.1.1'], suffix: 'home' }, listen: ['tcp/80', 'udp/53'] }, set('INTRUS.pingable', true), set('INTRUS.page', { title: 'Ma box Wi-Fi', html: '<h1>Ma box Wi-Fi</h1><p>Point d’accès et routeur personnel</p><p>Serveur DHCP : activé, 192.168.1.20 à 192.168.1.80</p><p>Internet : câble non branché</p><p>Mot de passe administrateur demandé pour modifier les réglages.</p>' }), ...['PC-01', 'PC-02'].map(dev => ({ do: 'release', dev })), ...renew('PC-01', 'PC-02'), ...['PC-01', 'PC-02'].map(dev => ({ do: 'sec.arpseen', dev, ip: '192.168.1.1' }))],
  steps: ['^ip dhcp snoop', '^ipconfig /re(new|lease)'],
  probes: [ISOL, P_DHCP, { t: 'lease', host: 'PC-01', net: '10.10.20.0/24' }, { t: 'lease', host: 'PC-02', net: '10.10.20.0/24' }, { t: 'ping', from: 'PC-01', to: '10.10.10.10' }],
  roots: [{ probe: P_SNOOP1 }],
  fix: [set(port('SW-T2', F(3)) + '.adminDown', true), set('SW-T2.snoop.on', true), ...renew('PC-01', 'PC-02'), set('SW-T2.dai', { vlans: [20] })],
  workarounds: { port: [set(port('SW-T2', F(3)) + '.adminDown', true), ...renew('PC-01', 'PC-02')] },
  verify: ['snoopbind:SW-T2', 'ipconfig:PC-01:all', 'share:PC-01:*'],
  verifyText: 'Lis show ip dhcp snooping binding sur SW-T2 après le renouvellement, ou ipconfig /all sur PC-01 : le serveur DHCP doit être 10.10.10.10.',
  traps: ['Donner une adresse fixe à PC-01 : les autres postes prendront la mauvaise au prochain bail.', 'Débrancher la box sans remettre la protection : elle, ou une autre, reviendra.', 'Réactiver l’inspection ARP avant d’avoir renouvelé PC-01 : le poste n’est pas dans la table, il est coupé.'],
  optimal: ['ipconfig /all : serveur DHCP 192.168.1.1', 'arp -a, puis show mac address-table : Fa0/3', 'shutdown sur Fa0/3', 'Réactiver DHCP snooping, renouveler les postes, réactiver l’inspection ARP', 'show ip dhcp snooping binding'] });

/* SRV-WEB branché en direct sur le routeur de l'opérateur : la réponse au site publié part par la mauvaise carte */
const IFOK = SIM.WEB_IFACES = ['# This file describes the network interfaces available on your system', '# and how to activate them. For more information, see interfaces(5).', '', 'source /etc/network/interfaces.d/*', '', '# The loopback network interface', 'auto lo', 'iface lo inet loopback', '', '# The primary network interface', 'allow-hotplug eth0', 'iface eth0 inet static', '\taddress 10.10.50.10/24', '\tgateway 10.10.50.1', ''].join('\n');
const IFBAD = IFOK.replace('\tgateway 10.10.50.1\n', '\tup ip route add 10.0.0.0/8 via 10.10.50.1\n') + ['', '# acces direct fibre, plus rapide que le pare-feu', 'auto eth1', 'iface eth1 inet static', '\taddress 198.51.100.130/30', '\tgateway 198.51.100.129', ''].join('\n');
const wr = content => ({ do: 'lx.write', dev: WEB, path: '/etc/network/interfaces', content, m: '0644', o: 'root', g: 'root' });
const APPLY = { do: 'lx.netapply', dev: WEB };
add({ id: 'sec_dmz_contournee', base: 'ch17', track: SEC, origin: 'vécue', level: 3, title: 'Le serveur web contourne le pare-feu', skills: ['segmentation', 'lx-reseau', 'pfsense', 'routage'],
  ticket: tk('Responsable informatique', 'Le site ne répond plus de l’extérieur, sauf chez le prestataire',
    'Bonjour, depuis hier, notre site https://vitrine.formatech.fr (198.51.100.2) ne s’ouvre plus depuis Internet. Le prestataire qui est intervenu sur SRV-WEB répond que « chez lui, tout marche, et même plus vite » : il ouvre https://198.51.100.130. Je ne connais pas cette adresse. Le journal de pfSense ne montre aucune visite. Je veux que le site revienne à son adresse, et que tout passe par le pare-feu.'),
  cause: 'SRV-WEB a reçu une seconde carte, eth1, branchée en direct sur l’arrivée de l’opérateur (198.51.100.130/30), avec la passerelle par défaut dessus. Les visiteurs de cette adresse évitent pfSense et Snort. Et les réponses aux visiteurs du site officiel repartent par eth1 : la connexion ne s’établit plus.',
  solution: 'Sur SRV-WEB : ip a et ip route montrent eth1 et la passerelle par défaut. Couper la carte (sudo ifdown eth1), retirer le bloc eth1 de /etc/network/interfaces et remettre gateway 10.10.50.1 sur eth0, puis sudo systemctl restart networking. Faire retirer le câble. Vérifier https://vitrine.formatech.fr depuis PCEXT.',
  hints: ['Une adresse publique que personne ne connaît, un pare-feu qui ne voit rien passer : par où entrent ces visiteurs ?', 'Sur SRV-WEB, lis ip a et ip route. Combien de cartes, et par laquelle partent les réponses vers Internet ?', 'sudo ifdown eth1, retire le bloc eth1 de /etc/network/interfaces, remets « gateway 10.10.50.1 » sous eth0 (à la place de la ligne up ip route), puis sudo systemctl restart networking.'],
  inject: [set('ISP.ifaces.to-W', { ip: '198.51.100.129', mask: '255.255.255.252', cable: null }), set(WEB + '.ifaces.eth1', { mac: '10-DE-B4-0B-AB-F3', ip: '198.51.100.130', mask: '255.255.255.252', gw: '198.51.100.129', dns: [], dhcp: false, cable: null }), { do: 'sec.cable', a: WEB + ':eth1', b: 'ISP:to-W' }, wr(IFBAD), APPLY],
  steps: ['/etc/network/interfaces', '\\b(ifdown|ifup) eth[01]', 'ip link set (dev )?eth1 down', 'systemctl restart networking'],
  probes: [SITE, { t: 'connect', from: 'PCEXT', to: '198.51.100.130', port: 443, not: true }],
  roots: [{ probe: { t: 'sec.noif', dev: WEB, iface: 'eth1' } }],
  fix: [set(WEB + '.ifaces.eth1.adminDown', true), wr(IFOK), APPLY],
  workarounds: { redemarrage: [set(WEB + '.ifaces.eth1.adminDown', true), wr(IFBAD.replace('\tup ip route add 10.0.0.0/8 via 10.10.50.1\n', '\tgateway 10.10.50.1\n')), APPLY] },
  verify: ['http:PCEXT:*', 'connect:PCEXT:198.51.100.2:443'],
  verifyText: 'Depuis PCEXT, ouvre https://vitrine.formatech.fr : le site doit répondre à travers pfSense.',
  traps: ['Remettre seulement la passerelle sur eth0 : le site revient, mais l’entrée directe reste ouverte.', 'Couper eth1 avec ifdown sans toucher au fichier : elle revient au prochain redémarrage du réseau ou du serveur.', 'Retirer eth1 du fichier avant de la couper : ifdown ne la connaît plus (« unknown interface »). Il faut alors ip link set eth1 down, ou couper d’abord.', 'Ajouter une règle sur pfSense : ce trafic ne passe pas par lui.'],
  optimal: ['ip a et ip route sur SRV-WEB', 'sudo ifdown eth1', 'Corriger /etc/network/interfaces', 'sudo systemctl restart networking', 'Tester le site depuis PCEXT'] });

add({ id: 'sec_utilman', base: 'ch17', track: SEC, origin: 'classique', level: 3, title: 'Un compte administrateur apparu tout seul sur PC-02', skills: ['ad-compte', 'diag'],
  ticket: tk('Responsable sécurité', 'PC-02 a été déplacé pendant le week-end',
    'Bonjour, lundi matin, le poste PC-02 du service RH n’était plus à sa place et une clé USB traînait dessous. Il s’ouvre normalement. Mais notre inventaire y signale un nouveau compte local, « Admin », membre des administrateurs du poste. Personne ne l’a créé chez nous. Il y a des dossiers du personnel sur ce poste : trouvez comment ce compte est arrivé là, et faites en sorte qu’il ne puisse pas revenir.'),
  cause: 'Quelqu’un a démarré PC-02 sur une clé USB et remplacé C:\\Windows\\System32\\utilman.exe par une copie de cmd.exe. Le bouton « Options d’ergonomie » de l’écran d’accueil ouvre alors une invite de commandes avec les droits du système, sans mot de passe : elle a servi à créer le compte administrateur local « Admin ». Supprimer le compte ne suffit pas, la porte permet d’en recréer un.',
  solution: 'Sur PC-02, en administrateur : Get-FileHash C:\\Windows\\System32\\utilman.exe et cmd.exe donnent la même empreinte. sfc /scannow remet le fichier d’origine. net user Admin /delete supprime le compte. Ensuite, contre la récidive : BitLocker avec code PIN, mot de passe UEFI et démarrage USB interdit.',
  hints: ['Un compte local ne se crée pas tout seul. Date et auteur sont dans le journal Sécurité de PC-02 : événements 4720 et 4732.', 'Le compte a été créé par SYSTEM, sans session ouverte. Quel programme peut-on lancer depuis l’écran d’accueil, avant tout mot de passe ? Compare la taille ou l’empreinte de utilman.exe et de cmd.exe dans System32.', 'Répare avec sfc /scannow, puis supprime le compte avec net user Admin /delete.'],
  inject: [set('PC-02.sysfiles', { 'cmd.exe': 'cmd.exe', 'utilman.exe': 'cmd.exe', 'utilman.bak': 'utilman.exe', 'sethc.exe': 'sethc.exe', 'osk.exe': 'osk.exe' }), push('PC-02.win.localUsers', { name: 'Admin', enabled: true, admin: true, pwd: 'x9!Kq2#Lm' }),
    seclog('PC-02', 4720, 'Un compte d’utilisateur a été créé.\r\n\r\nSujet :\r\n\tID de sécurité :\t\tSystème\r\n\tNom du compte :\t\tPC-02$\r\n\r\nNouveau compte :\r\n\tNom du compte :\t\tAdmin\r\n\tDomaine du compte :\tPC-02', 38 * H), seclog('PC-02', 4732, 'Un membre a été ajouté à un groupe local dont la sécurité est activée.\r\n\r\nSujet :\r\n\tID de sécurité :\t\tSystème\r\n\tNom du compte :\t\tPC-02$\r\n\r\nMembre :\r\n\tID de sécurité :\t\tPC-02\\Admin\r\n\r\nGroupe :\r\n\tNom du groupe :\t\tAdministrateurs', 38 * H - 20)],
  probes: [{ t: 'sec.local', dev: 'PC-02', user: 'Admin', disabled: true }],
  roots: [{ probe: { t: 'sec.sysfile', dev: 'PC-02' } }],
  fix: [{ do: 'del', path: 'PC-02.win.localUsers[name=Admin]' }, { do: 'sec.sysfix', dev: 'PC-02' }],
  workarounds: { compte: [{ do: 'del', path: 'PC-02.win.localUsers[name=Admin]' }] },
  verify: ['sfc:PC-02', 'filehash:PC-02', 'utilman:PC-02'],
  verifyText: 'Relance sfc /scannow (ou /verifyonly) sur PC-02 : aucune violation d’intégrité. Tu peux aussi comparer les empreintes de utilman.exe et cmd.exe, ou cliquer sur le bouton d’ergonomie de l’écran de connexion.',
  traps: ['Supprimer seulement le compte : il se recrée en dix secondes depuis l’écran d’accueil.', 'Remettre utilman.bak à la main : le fichier appartient à TrustedInstaller, la copie est refusée, et rien ne prouve que ce .bak est l’original.', 'Changer le mot de passe du compte Admin : la porte reste ouverte.'],
  optimal: ['net user, puis événements 4720 et 4732 sur PC-02', 'Get-FileHash sur utilman.exe et cmd.exe : identiques', 'sfc /scannow', 'net user Admin /delete', 'Vérifier : la vérification des fichiers système ne trouve plus rien'] });

add({ id: 'sec_llmnr', base: 'ch17', track: SEC, origin: 'classique', level: 3, title: 'Une faute de frappe, et un mot de passe envoyé à un inconnu', skills: ['gpo', 'dns', 'switch-secu', 'ad-compte'],
  ticket: tk('Service comptabilité', 'Une fenêtre bizarre m’a demandé mon mot de passe',
    'Bonjour, ce matin sur PC-01 j’ai tapé \\\\SRV-FICH au lieu de \\\\SRV-FIC. Au lieu d’une erreur, une fenêtre m’a demandé mon mot de passe. Je l’ai tapé deux fois, rien ne s’est ouvert. Un collègue me dit que SRV-FICH n’existe pas. Alors qui m’a répondu ? A. Martin'),
  cause: 'Le nom SRV-FICH n’existe pas dans le DNS. PC-01 a alors demandé à tous ses voisins par LLMNR, et un équipement inconnu, branché sur SW-T3 (Fa0/3, VLAN 20), a répondu « c’est moi » pour récolter le mot de passe. La GPO ' + G_LL + ' devait l’empêcher, mais son réglage « Désactiver la résolution de noms multidiffusion » a été passé sur Désactivé : double négation, LLMNR est donc actif.',
  solution: 'Contenir : retrouver l’équipement (ping srv-fich, arp -a, show mac address-table) et fermer Fa0/3 sur SW-T3. Corriger : dans ' + G_LL + ', « Désactiver la résolution de noms multidiffusion » = Activé, puis gpupdate /force sur PC-01, PC-02 et PC-ADM. Réparer : changer le mot de passe de a.martin, il est connu. À prévoir ensuite : cette GPO ne coupe que LLMNR ; NetBIOS et mDNS, deux autres façons de demander un nom à ses voisins, se désactivent à part.',
  hints: ['Compare ping srv-fich et nslookup srv-fich sur PC-01. Le DNS dit que ce nom n’existe pas : quel autre mécanisme a répondu, et qui ?', 'Trois actions distinctes : isoler l’équipement (arp -a, puis show mac address-table sur SW-T2 et SW-T3), corriger la GPO qui devait couper LLMNR, remettre le compte a.martin en sûreté.', 'shutdown sur Fa0/3 de SW-T3. Dans ' + G_LL + ', « Désactiver la résolution de noms multidiffusion » doit être Activé, puis gpupdate /force sur les postes. Change le mot de passe de a.martin.'],
  inject: [set(gp(G_LL) + '.settings', [Object.assign({}, LL, { value: 'disabled' })]), ...gpup(...PCS), set(port('SW-T3', F(3)) + '.vlan', 20), set(port('SW-T3', F(3)) + '.desc', 'prise T-121'), { do: 'sec.intrus', ip: '10.10.20.77', gw: '10.10.20.1', mac: '00-E0-4C-68-02-9B', port: 'SW-T3:' + F(3), llmnr: true, listen: ['tcp/445', 'tcp/80'], loot: [{ ad: DOM, sam: 'a.martin' }] }, set('INTRUS.pingable', true)],
  steps: ['^Set-GPRegistryValue\\b.*GPO_Sans_LLMNR', '^GPO « GPO_Sans_LLMNR » :', '^gpupdate'],
  probes: [ISOL, { t: 'sec.pwdsafe' }, { t: 'resolve', from: 'PC-01', name: 'srv-fich', not: true }],
  roots: [{ probe: { t: 'sec.gpo', host: PCS, id: LL.id, eq: 'on', applied: true } }],
  fix: [set(port('SW-T3', F(3)) + '.adminDown', true), set(gp(G_LL) + '.settings', [LL]), ...gpup(...PCS), { do: 'ad.pwd', domain: DOM, sam: 'a.martin', pwd: 'Nouveau#Compta26' }],
  workarounds: { sansgpo: [set(port('SW-T3', F(3)) + '.adminDown', true), { do: 'ad.pwd', domain: DOM, sam: 'a.martin', pwd: 'Nouveau#Compta26' }] },
  verify: ['noname:PC-01:*', 'noname:PC-02:*', 'ipconfig:PC-01:gpresult'],
  verifyText: 'Sur PC-01, refais ping srv-fich : le nom ne doit plus être trouvé. Ou relis les stratégies reçues avec gpresult /r.',
  traps: ['Créer SRV-FICH dans le DNS : la prochaine faute de frappe sera différente.', 'Fermer le port et s’arrêter là : le mot de passe de a.martin est déjà parti.', 'Lire « Désactivé » dans la GPO et croire que LLMNR est coupé : c’est l’interdiction qui est désactivée.'],
  optimal: ['ping srv-fich répond, nslookup non', 'arp -a, show mac address-table sur SW-T2 puis SW-T3 : Fa0/3', 'shutdown sur le port', 'Corriger ' + G_LL + ', gpupdate /force sur les postes', 'Changer le mot de passe de a.martin'] });

add({ id: 'sec_arp', base: 'ch17', track: SEC, origin: 'vécue', level: 4, title: 'Quelqu’un écoute entre PC-ADM et les serveurs', skills: ['switch-secu', 'lx-ssh', 'segmentation', 'diag'],
  ticket: tk('Admin TSSR', 'SSH trop lent, et une empreinte que j’ai acceptée trop vite',
    'Bonjour, ce matin sur PC-ADM, SSH vers SRV-LNX (10.10.10.30) m’a demandé de confirmer l’empreinte du serveur. Mon profil Windows a été refait hier, cela m’a paru normal : j’ai répondu yes sans lire. Je me suis ensuite connecté avec le compte tech et son mot de passe. Depuis, le réseau du VLAN d’administration est lent. J’ai un mauvais pressentiment. Trouvez ce qui se passe, coupez-le, et remettez-moi un accès SSH dont je sois sûr. Le mot de passe de tech se change sur SRV-LNX avec sudo, depuis le compte tssr.'),
  cause: 'Un équipement inconnu, branché sur SW-T2 Fa0/11, un port libre laissé actif dans le VLAN 30, se fait passer pour la passerelle 10.10.30.1 auprès de PC-ADM (empoisonnement ARP). Tout le trafic passe par lui. Il a présenté sa propre clé SSH à la place de celle de SRV-LNX : l’empreinte acceptée ce matin est la sienne, et le mot de passe de tech a été lu.',
  solution: 'Détecter : arp -a sur PC-ADM montre la même adresse MAC pour 10.10.30.1 et 10.10.30.77. Contenir : show mac address-table sur SW-T2, puis shutdown sur Fa0/11. Réparer : changer le mot de passe de tech sur SRV-LNX (sudo passwd tech), une fois l’intrus isolé. Prouver : lire la vraie empreinte sur SRV-LNX (ssh-keygen -l -f /etc/ssh/ssh_host_ed25519_key.pub), oublier la fausse sur PC-ADM (ssh-keygen -R 10.10.10.30), se reconnecter et comparer. Pour la suite : ports libres fermés, DHCP snooping et inspection ARP aussi sur le VLAN 30 (PC-ADM est en adresse fixe, il lui faut une liaison ip source binding).',
  hints: ['L’empreinte acceptée est-elle vraiment celle de SRV-LNX ? Avant de la comparer, cherche qui a pu répondre à sa place. Commence par la table ARP de PC-ADM : qui prétend être la passerelle ?', 'Deux adresses IP avec la même adresse MAC : l’une des deux ment. show mac address-table sur SW-T2 donne son port. Coupe d’abord, change le mot de passe ensuite : pendant l’écoute, le nouveau serait lu aussi.', 'shutdown sur Fa0/11 de SW-T2. Sur la console de SRV-LNX : sudo passwd tech et ssh-keygen -l -f /etc/ssh/ssh_host_ed25519_key.pub. Sur PC-ADM : ssh-keygen -R 10.10.10.30, puis reconnecte-toi en comparant l’empreinte.'],
  inject: [set(port('SW-T2', F(11)) + '.vlan', 30), { do: 'sec.intrus', ip: '10.10.30.77', gw: '10.10.30.1', mac: '08-00-27-9D-4E-71', port: 'SW-T2:' + F(11), arp: ['10.10.30.1'], loot: [{ lx: LNX, user: 'tech' }] }, set('INTRUS.pingable', true), { do: 'sec.arpseen', dev: ADM, ip: ['10.10.30.1', '10.10.30.77', '10.10.30.2'] }, { do: 'sec.sshknown', dev: ADM, ips: ['10.10.10.30'], as: 'INTRUS' }, { do: 'sec.sshknown', dev: ADM, ips: ['10.10.50.10', '10.10.30.2'] }],
  probes: [{ t: 'sec.arp', from: ADM, ip: '10.10.30.1' }, { t: 'sec.pwdsafe' }],
  roots: [{ probe: ISOL }, { probe: { t: 'ssh', from: ADM, to: '10.10.10.30', user: 'tech' } }],
  fix: [set(port('SW-T2', F(11)) + '.adminDown', true), { do: 'sec.lxpwd', dev: LNX, user: 'tech', pwd: 'Apres-Incident#26' }, { do: 'sec.sshknown', dev: ADM, ips: ['10.10.10.30'] }],
  workarounds: { dai: [set('SW-T2.snoop.vlans', [20, 30]), set('SW-T2.dai', { vlans: [20, 30] }), set('SW-T2.srcBind', [{ mac: '@mac(PC-ADM)', vlan: 30, ip: '10.10.30.10', port: F(10) }]), { do: 'sec.lxpwd', dev: LNX, user: 'tech', pwd: 'Apres-Incident#26' }] },
  verify: ['ssh:PC-ADM:10.10.10.30'],
  verifyText: 'Depuis PC-ADM, ouvre une connexion SSH vers 10.10.10.30. L’empreinte affichée doit être celle lue sur la console de SRV-LNX.',
  traps: ['Changer le mot de passe pendant que l’intrus écoute : le nouveau est lu lui aussi.', 'Voir « REMOTE HOST IDENTIFICATION HAS CHANGED » et supprimer tout le fichier known_hosts : on perd aussi les empreintes sûres des autres serveurs. ssh-keygen -R n’en retire qu’une.', 'Répondre yes à la nouvelle empreinte sans la comparer : c’est l’erreur de départ.', 'Vider le cache ARP de PC-ADM : la fausse réponse revient en quelques secondes.'],
  optimal: ['arp -a sur PC-ADM : deux adresses IP, une seule adresse MAC', 'show mac address-table sur SW-T2 : Fa0/11', 'shutdown sur Fa0/11', 'sudo passwd tech sur SRV-LNX', 'Lire la vraie empreinte, ssh-keygen -R 10.10.10.30, reconnexion vérifiée'] });

const COMPTA = 'D:\\Partages\\Compta', COMMUN = 'D:\\Partages\\Commun', BAK = 'E:\\Sauvegardes\\%J\\';
add({ id: 'sec_rancon', base: 'ch17', track: SEC, origin: 'classique', level: 4, title: 'Les fichiers du serveur se chiffrent un par un', skills: ['ntfs-partage', 'ad-compte', 'switch-secu', 'diag'],
  ticket: tk('Service comptabilité', 'URGENT : mes fichiers ne s’ouvrent plus',
    'Bonjour, tous les fichiers du dossier Compta portent maintenant l’extension .verrouille et ne s’ouvrent plus. Il y a un fichier LISEZ-MOI-RECUPERER.txt dans chaque dossier. Une collègue me dit que le dossier Commun commence à avoir la même chose. C’est en train de se passer. Aidez-nous vite ! La dernière sauvegarde de SRV-FIC date d’hier soir, dans E:\\Sauvegardes.'),
  cause: 'Un rançongiciel lancé sur PC-01, dans la session de a.martin, chiffre les dossiers partagés auxquels ce compte peut écrire. SRV-FIC n’est pas infecté : il ne fait qu’obéir à une session ouverte. Tant que PC-01 est relié au réseau et que le compte marche, tout fichier restauré est chiffré à nouveau.',
  solution: 'Trouver la source : Get-SmbOpenFile et Get-SmbSession sur SRV-FIC donnent le poste et le compte. Contenir : couper le port de PC-01 (SW-T2, Fa0/2, shutdown), sans éteindre le poste, puis désactiver le compte a.martin ou changer son mot de passe. Restaurer ensuite, dossier par dossier, avec robocopy <sauvegarde> <dossier> /MIR. PC-01 reste isolé jusqu’à sa réinstallation.',
  hints: ['N’essaie pas encore de restaurer : ça chiffre en ce moment même. Quel poste, et quel compte, écrivent dans ces dossiers ?', 'Get-SmbOpenFile sur SRV-FIC montre le poste et le compte. Isole le poste sur le commutateur (ne l’éteins pas : sa mémoire sert à l’enquête) et neutralise le compte.', 'shutdown sur Fa0/2 de SW-T2, Disable-ADAccount a.martin, puis sur SRV-FIC : robocopy E:\\Sauvegardes\\<date>\\Compta D:\\Partages\\Compta /MIR, et la même chose pour Commun.'],
  inject: [{ do: 'sec.ransom', dev: 'PC-01', srv: FIC, user: 'a.martin', dirs: [COMPTA, COMMUN], every: 240, done: [COMPTA] }],
  steps: [{ re: '^robocopy\\b.*(Compta|Commun)|\\.verrouille|LISEZ-MOI', when: { t: 'sec.ransom', dev: 'PC-01' } }, '^Disable-ADAccount\\b.*a\\.martin', '^Session SMB de a\\.martin', '^(Set-ADAccountPassword|Close-SmbSession)\\b.*a\\.martin', '^AD : (compte .*Martin désactivé|mot de passe de a\\.martin)'],
  probes: [{ t: 'sec.ransom', dev: 'PC-01' }, { t: 'sec.files', dev: FIC, dir: COMPTA, backup: BAK + 'Compta' }, { t: 'sec.files', dev: FIC, dir: COMMUN, backup: BAK + 'Commun' }],
  roots: [{ probe: { t: 'sec.isolated', dev: 'PC-01' } }, { probe: { t: 'sec.account', dev: 'PC-01' } }],
  fix: [set(port('SW-T2', F(2)) + '.adminDown', true), set(AD + '.users[sam=a.martin].enabled', false), { do: 'sec.restore', dev: FIC, src: BAK + 'Compta', dst: COMPTA }, { do: 'sec.restore', dev: FIC, src: BAK + 'Commun', dst: COMMUN }],
  workarounds: {
    poste: [set(port('SW-T2', F(2)) + '.adminDown', true), { do: 'sec.restore', dev: FIC, src: BAK + 'Compta', dst: COMPTA }, { do: 'sec.restore', dev: FIC, src: BAK + 'Commun', dst: COMMUN }],
    compte: [set(AD + '.users[sam=a.martin].enabled', false), { do: 'sec.smbclose', dev: 'PC-01' }, { do: 'sec.restore', dev: FIC, src: BAK + 'Compta', dst: COMPTA }, { do: 'sec.restore', dev: FIC, src: BAK + 'Commun', dst: COMMUN }] },
  verify: ['share:PC-02:*Commun*', 'share:PC-ADM:*Commun*', 'share:PC-ADM:*Compta*'],
  verifyText: 'Depuis PC-02, ouvre \\\\SRV-FIC\\Commun (explorateur, ou net use) : les fichiers doivent être là, sans extension .verrouille.',
  traps: ['Restaurer d’abord : les fichiers restaurés sont chiffrés dans les minutes qui suivent.', 'Désactiver seulement le compte : la session SMB déjà ouverte continue. Il faut la fermer (Close-SmbSession) ou couper le poste.', 'Tuer facture_octobre.exe sur PC-01 et s’arrêter là : on ne sait pas ce que le programme a installé d’autre, le poste doit rester isolé (taskkill n’est pas géré par le simulateur).', 'Éteindre PC-01 : la clé de chiffrement est peut-être encore dans sa mémoire, et l’enquête en a besoin.', 'Payer : rien ne garantit la récupération, et l’ANSSI le déconseille.', 'Arrêter SRV-FIC : il n’est pas infecté, et tous les services s’arrêtent avec lui.'],
  optimal: ['Get-SmbOpenFile sur SRV-FIC : PC-01, a.martin', 'shutdown sur Fa0/2 de SW-T2', 'Disable-ADAccount a.martin', 'Vérifier la sauvegarde, puis robocopy /MIR vers Compta et Commun', 'Contrôler l’accès depuis PC-02'] });

const KEYX = 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIQm7vXz2Tj0LbWcY5nRkE8uGhPf3DsAoVi6MxKqJt1Zw sync@node7';
const IMPL = { cron: '/etc/cron.d/apt-compat', script: '/usr/local/sbin/apt-compat', key: KEYX, akf: '/home/tssr/.ssh/authorized_keys', user: 'websync', uid: 1001, pwd: 'zz!Sync-0' };
add({ id: 'sec_web_persistance', base: 'ch17', track: SEC, origin: 'classique', level: 4, title: 'L’intrus supprimé revient toutes les cinq minutes', skills: ['lx-ssh', 'lx-secu', 'bash', 'diag'],
  ticket: tk('Admin TSSR', 'Je supprime le compte, il revient',
    'Bonjour, une faille du site a permis à quelqu’un d’entrer sur SRV-WEB il y a trois jours. Le développeur a corrigé la faille. J’ai trouvé un compte websync que personne n’a créé, membre du groupe sudo. Je l’ai supprimé : cinq minutes plus tard, il était revenu. Il y a sûrement autre chose. Nettoyez vraiment, sans couper le site ni ma clé SSH.'),
  cause: 'L’intrus a laissé trois accès : le compte websync (groupe sudo), une clé SSH ajoutée dans le fichier authorized_keys de tssr, et une tâche cron au nom rassurant, /etc/cron.d/apt-compat, qui lance /usr/local/sbin/apt-compat toutes les cinq minutes et remet les deux premiers en place.',
  solution: 'Commencer par ce qui répare le reste : lire /etc/crontab et /etc/cron.d, supprimer /etc/cron.d/apt-compat et /usr/local/sbin/apt-compat. Puis sudo deluser --remove-home websync, et retirer la ligne sync@node7 de /home/tssr/.ssh/authorized_keys en gardant tssr@PC-ADM. Attendre plus de cinq minutes et contrôler que rien ne revient. En production, un serveur compromis se réinstalle : le nettoyage ne prouve jamais qu’on a tout trouvé.',
  hints: ['Quelque chose recrée le compte toutes les cinq minutes. Qu’est-ce qui s’exécute à heure fixe sur un serveur Linux ?', 'journalctl -u cron et ls -l /etc/cron.d. Lis le script lancé : il te donne la liste de tout ce que l’intrus a posé.', 'Dans l’ordre : supprime /etc/cron.d/apt-compat et son script, puis le compte websync, puis la clé sync@node7 dans /home/tssr/.ssh/authorized_keys. Garde la clé tssr@PC-ADM.'],
  inject: [{ do: 'sec.implant', dev: WEB, set: IMPL, ageSec: 3 * 86400 + 11520, text: '#!/bin/sh\n# apt compatibility helper\nU=websync\nK="' + KEYX + '"\nid "$U" >/dev/null 2>&1 || useradd -m -s /bin/bash "$U"\nusermod -aG sudo "$U"\ngrep -qF "$K" /home/tssr/.ssh/authorized_keys || echo "$K" >> /home/tssr/.ssh/authorized_keys\n', cronText: '*/5 * * * * root /usr/local/sbin/apt-compat\n' }, ...[17, 12, 7, 2].map(m => ({ do: 'lx.jlog', dev: WEB, unit: 'cron.service', proc: 'CRON', msg: '(root) CMD (/usr/local/sbin/apt-compat)', prio: 6, ageSec: m * 60 })), { do: 'sec.sshknown', dev: ADM, ips: ['10.10.50.10'] }],
  probes: [{ t: 'sec.implant', dev: WEB, what: 'user' }, { t: 'sec.implant', dev: WEB, what: 'key' }, KEYSSH, SITE],
  roots: [{ probe: { t: 'sec.implant', dev: WEB, what: 'cron' } }],
  fix: [{ do: 'sec.unimplant', dev: WEB }],
  workarounds: { surface: [{ do: 'sec.unimplant', dev: WEB, keepCron: true }] },
  verify: ['ssh:PC-ADM:10.10.50.10'],
  verifyText: 'Laisse passer plus de cinq minutes, relis /etc/passwd et authorized_keys, puis ouvre une nouvelle connexion SSH par clé depuis PC-ADM.',
  traps: ['Supprimer le compte en premier : il revient au passage suivant de la tâche.', 'Vider authorized_keys : tu perds aussi ton accès, le mot de passe SSH est désactivé.', 'Se fier au nom : apt-compat ressemble au fichier apt-compat de /etc/cron.daily de Debian. dpkg -S /etc/cron.d/apt-compat le montre : aucun paquet ne l’a installé.', 'Croire le serveur propre pour toujours : en vrai, on conserve une copie pour l’enquête, puis on réinstalle.'],
  optimal: ['journalctl -u cron : apt-compat toutes les cinq minutes', 'Lire /etc/cron.d/apt-compat et son script', 'Supprimer la tâche et le script', 'sudo deluser --remove-home websync', 'Retirer la clé sync@node7', 'Attendre, contrôler, tester sa clé'] });
})(typeof globalThis !== 'undefined' ? globalThis : window);
