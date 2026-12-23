/* ============================================================================
   Chapitre 16 : déployer les postes (services de déploiement Windows). Mécanique : docs/CHANTIERS.md ; moteur : src/engine/38-wds.js.

   1. SIM.WORLDS.ch16 : START ajoute SRV-WDS (serveur membre, 10.10.10.40, disque D:) et PC-NEUF (poste nu, prise T-115, VLAN 20) ;
      BUILD installe le rôle, importe les images, rattache le fichier de réponses et ajoute le relais. Le monde sain ne contient rien de cela.
   2. wds_mise_en_place : la mission de mise en place, prouvée par un vrai déploiement.
   3. wds_* : les pannes. « vécue » = incident écrit dans le compte rendu WDS ; « classique » = panne courante, documentée.
   Origine : compte rendu WDS du 04/12. Écart voulu : le TP met DHCP et WDS sur le même serveur (option 60). Ici ils sont séparés, comme
   dans l'infrastructure du jeu : donc pas d'option 60, et un second relais.
   ============================================================================ */
(function (g) {
'use strict';
const SIM = g.SIM; const add = f => SIM.faults.push(f);
SIM.WORLDS = SIM.WORLDS || {};
const ROOT = 'DC=toulouse,DC=local', OU_IT = 'OU=Informatique,OU=Utilisateurs,' + ROOT, OU_GRP = 'OU=Groupes,' + ROOT;
const DC = 'SRV-DC1', S = 'SRV-WDS', N = 'PC-NEUF', IPDC = '10.10.10.10', IPW = '10.10.10.40';
const HELP = 'SW-T1.svi.Vlan20.helpers', SCOPE60 = DC + '.win.dhcp.scopes[id=10.10.20.0].options.60', AD = DC + '.win.ad', W_ = S + '.win.wds';
const TECH = 'dep-mercier', GG = 'GG_Deploiement', PRO = 'Windows 10 Professionnel', REF = 'Windows 10 Pro FormaTech', SETUP = 'Microsoft Windows Setup (x64)';
const RI = 'D:\\RemoteInstall', TPL = 'D:\\Modeles\\ImageUnattend.xml', W10 = 'D:\\Sources\\Win10_22H2\\sources\\', W11 = 'D:\\Sources\\Win11_25H2\\sources\\';
const tk = (from, subject, body) => ({ from, subject, body, site: 'toulouse' });
const SEC = 'securisation';
const set = (path, value) => ({ do: 'set', path, value }), push = (path, item) => ({ do: 'push', path, item });
const NIC10 = { name: 'Intel(R) Ethernet Connection I219-LM', hwid: 'PCI\\VEN_8086&DEV_15BC', inbox: true };
const NIC25 = { name: 'Realtek Gaming 2.5GbE Family Controller', hwid: 'PCI\\VEN_10EC&DEV_8125', inbox: false };

/* ------------------------------------------------------------------ fichiers de réponses */
const COMP = ' processorArchitecture="amd64" publicKeyToken="31bf3856ad364e35" language="neutral" versionScope="nonSxS"';
/* structure et variables %…% : exemple 3 de « Sample Unattend Files » (Microsoft Learn) */
const unatt = o => { o = Object.assign({ dom: '%USERDOMAIN%', user: '%USERNAME%', pwd: '%USERPASSWORD%', join: '%MACHINEDOMAIN%' }, o); return [
  '<?xml version="1.0" encoding="utf-8"?>', '<unattend xmlns="urn:schemas-microsoft-com:unattend">',
  '  <settings pass="specialize">',
  '    <component name="Microsoft-Windows-UnattendedJoin"' + COMP + '>', '      <Identification>', '        <Credentials>', '          <Domain>' + o.dom + '</Domain>', '          <Username>' + o.user + '</Username>', '          <Password>' + o.pwd + '</Password>', '        </Credentials>', '        <JoinDomain>' + o.join + '</JoinDomain>', '      </Identification>', '    </component>',
  '    <component name="Microsoft-Windows-Shell-Setup"' + COMP + '>', '      <ComputerName>%MACHINENAME%</ComputerName>', '      <TimeZone>Romance Standard Time</TimeZone>', '    </component>', '  </settings>',
  '  <settings pass="oobeSystem">',
  '    <component name="Microsoft-Windows-International-Core"' + COMP + '>', '      <InputLocale>040c:0000040c</InputLocale>', '      <SystemLocale>fr-FR</SystemLocale>', '      <UILanguage>fr-FR</UILanguage>', '      <UserLocale>fr-FR</UserLocale>', '    </component>',
  '    <component name="Microsoft-Windows-Shell-Setup"' + COMP + ' xmlns:wcm="http://schemas.microsoft.com/WMIConfig/2002/State">', '      <OOBE>', '        <HideEULAPage>true</HideEULAPage>', '        <HideOnlineAccountScreens>true</HideOnlineAccountScreens>', '        <HideWirelessSetupInOOBE>true</HideWirelessSetupInOOBE>', '        <ProtectYourPC>3</ProtectYourPC>', '      </OOBE>',
  '      <UserAccounts>', '        <DomainAccounts>', '          <DomainAccountList wcm:action="add">', '            <Domain>%USERDOMAIN%</Domain>', '            <DomainAccount wcm:action="add">', '              <Group>Administrators</Group>', '              <Name>%USERNAME%</Name>', '            </DomainAccount>', '          </DomainAccountList>', '        </DomainAccounts>', '      </UserAccounts>', '    </component>',
  '  </settings>', '</unattend>', ''].join('\r\n'); };
/* fichier du client WDS (installation « mains libres ») : identifiants et choix de l'image fournis à la place du technicien */
const clientUnatt = (user, pwd) => ['<?xml version="1.0" encoding="utf-8"?>', '<unattend xmlns="urn:schemas-microsoft-com:unattend">', '  <settings pass="windowsPE">', '    <component name="Microsoft-Windows-Setup"' + COMP + '>', '      <WindowsDeploymentServices>', '        <Login>', '          <WillShowUI>OnError</WillShowUI>', '          <Credentials>', '            <Domain>toulouse.local</Domain>', '            <Username>' + user + '</Username>', '            <Password>' + pwd + '</Password>', '          </Credentials>', '        </Login>', '        <ImageSelection>', '          <WillShowUI>OnError</WillShowUI>', '          <InstallImage>', '            <ImageName>' + PRO + '</ImageName>', '            <ImageGroup>Postes</ImageGroup>', '          </InstallImage>', '        </ImageSelection>', '      </WindowsDeploymentServices>', '    </component>', '  </settings>', '</unattend>', ''].join('\r\n');

/* ------------------------------------------------------------------ les machines du chapitre */
SIM.steps['ch16.machines'] = W => {
  const U = SIM.U, WB = SIM.WB; const d = WB.winServer(S, { ip: IPW, gw: '10.10.10.1', dns: [IPDC], domain: 'toulouse.local', suffix: 'toulouse.local', roles: ['rdp'], rdp: true });
  d.id = S; d._rt = {}; Object.assign(d.win, { shares: [], iis: null, volumes: ['C:', 'D:'], adk: true, localUsers: [{ name: 'Administrateur', enabled: true, admin: true, pwd: 'Loc@l-2026' }] }); d.win.svc.TermService = { state: 'running', start: 'auto' };
  const b10 = '10.0.19045.2006', b11 = '10.0.26200.6584', boot = (os, build) => ({ kind: 'boot', os, build, res: true, images: [{ index: 1, name: 'Microsoft Windows PE (x64)' }, { index: 2, name: SETUP }] });
  d.win.wims = {
    [W10 + 'boot.wim']: boot('Windows 10', b10), [W10 + 'install.wim']: { kind: 'install', os: 'Windows 10', build: b10, res: true, images: ['Windows 10 Famille', 'Windows 10 Éducation', PRO].map((name, i) => ({ index: i + 1, name })) },
    [W11 + 'boot.wim']: boot('Windows 11', b11), [W11 + 'install.wim']: { kind: 'install', os: 'Windows 11', build: b11, res: true, images: ['Windows 11 Famille', 'Windows 11 Éducation', 'Windows 11 Professionnel'].map((name, i) => ({ index: i + 1, name })) }
  };
  d.win.files = { [W10.slice(0, -1)]: ['boot.wim', 'install.wim', 'setup.exe'], [W11.slice(0, -1)]: ['boot.wim', 'install.wim', 'setup.exe'], 'D:\\Modeles': [], 'D:\\Pilotes\\RTL8125': ['setup.exe', 'LisezMoi.txt'], 'D:\\Pilotes\\RTL8125\\WIN10\\64': ['rt25cx21x64.inf', 'rt25cx21x64.sys', 'rt25cx21x64.cat'], 'D:\\Pilotes\\RTL8125\\WIN10\\32': ['rt25cx21x86.inf', 'rt25cx21x86.sys', 'rt25cx21x86.cat'], 'D:\\WSIM': [] };
  d.win.drivers = { 'D:\\Pilotes\\RTL8125\\WIN10\\64\\rt25cx21x64.inf': { name: NIC25.name, arch: 'x64', hwids: [NIC25.hwid] }, 'D:\\Pilotes\\RTL8125\\WIN10\\32\\rt25cx21x86.inf': { name: NIC25.name, arch: 'x86', hwids: [NIC25.hwid] } };
  /* serveur à jour : la clé existe, la valeur qui autorise le « mains libres » est absente (donc bloqué) */
  d.win.reg = { [SIM.wds.HANDSFREE_KEY]: {} };
  d._rt.userFiles = { [TPL]: unatt() };
  const free = (sw, p, vlan, desc) => { const q = W.dev[sw].ports[p]; q.vlan = vlan; q.desc = desc; q.adminDown = false; };
  free('SW-T1', 'FastEthernet0/6', 10, S); W.dev[S] = d; WB.link(W.dev, S + ':Ethernet0', 'SW-T1:FastEthernet0/6');
  W.dev[N] = { id: N, _rt: {}, kind: 'bare', name: N, model: 'Poste neuf (UEFI)', ifaces: { Ethernet0: { mac: U.mac(N + 'Ethernet0'), dhcp: true, cable: null, adminDown: false } }, phys: { on: true, psu: true, strip: true, screenCable: true, monitorOn: true, source: 'DP' }, bare: { nic: Object.assign({}, NIC10), disk: 238, os: null } };
  WB.wall(W, 'T-115', 'SW-T2:FastEthernet0/3', N + ':Ethernet0');
  const z = n => W.dev[DC].win.dns.zones.find(x => x.name === n), A = W.dev[DC].win.ad;
  A.computers.push({ name: S, ou: 'OU=Serveurs,' + ROOT, enabled: true });
  A.users.push({ sam: TECH, name: 'Yanis Mercier (déploiement)', ou: OU_IT, enabled: true, pwd: 'Depl0y#Poste', pwdSetDays: 6 }); A.groups.push({ name: GG, scope: 'Global', ou: OU_GRP, members: [TECH] });
  z('toulouse.local').records.push({ id: 'srv-wds|A', name: 'srv-wds', type: 'A', data: IPW }); z('10.10.10.in-addr.arpa').records.push({ id: '40|PTR', name: '40', type: 'PTR', data: 'srv-wds.toulouse.local.' });
  W.touch('ch16');
};
const START = [{ do: 'ch16.machines' }];
const BUILD = [
  { do: 'wds.install', dev: S }, { do: 'wds.init', dev: S, path: RI, answer: 'All' },
  { do: 'wds.boot', dev: S, path: W10 + 'boot.wim' }, { do: 'wds.group', dev: S, name: 'Postes' },
  { do: 'wds.image', dev: S, group: 'Postes', path: W10 + 'install.wim', names: [PRO], unattend: TPL },
  push(HELP, IPW)
];
SIM.WORLDS.ch16 = { ch: 16, title: 'Déployer les postes : services de déploiement Windows', steps: START.concat(BUILD), start: START };

const LOGIN = 'TOULOUSE\\' + TECH + ' (mot de passe dans Identifiants)';   /* une seule source : SIM.vaultFor */
const PROOF = 'Déploie ' + N + ' par le réseau jusqu’au bout, avec le compte ' + LOGIN + ' : le poste doit finir installé et joint à toulouse.local.';
const deploy = { t: 'wdsdeploy', dev: N, user: TECH }, dhcp = { t: 'dhcpok', host: 'PC-01' }, verify = ['deploy:' + N];
const unattOk = { t: 'wdsunattend', dev: S, tz: 'Romance Standard Time' };

/* ======================= MISSION DE MISE EN PLACE ======================= */
add({ id: 'wds_mise_en_place', kind: 'setup', track: SEC, level: 2, par: 2700, title: 'Mise en place : installer Windows par le réseau', skills: ['dhcp-relay', 'dhcp', 'ad-install', 'diag'],
  ticket: tk('Responsable informatique', 'Chantier : ne plus installer les postes à la clé USB',
    'Bonjour, trente postes neufs arrivent la semaine prochaine. SRV-WDS (10.10.10.40, membre du domaine) attend ; son disque D: est réservé au déploiement. Le premier poste neuf, PC-NEUF, est branché sur la prise T-115, dans le VLAN 20 des postes. À faire :\n' +
    '1. Installer le rôle Services de déploiement Windows sur SRV-WDS et le configurer, avec le dossier RemoteInstall sur D: (jamais sur le disque système).\n' +
    '2. Répondre à tous les ordinateurs clients : les postes neufs ne sont pas connus de l’annuaire.\n' +
    '3. Ajouter l’image de démarrage et l’image d’installation « Windows 10 Professionnel » (sources dans D:\\Sources). Range l’image d’installation dans un groupe d’images « Postes ».\n' +
    '4. Rattacher à cette image le fichier de réponses D:\\Modeles\\ImageUnattend.xml : langue, fuseau horaire, jonction au domaine. Ouvre-le avant : tu dois savoir ce qu’il fait.\n' +
    '5. Les postes sont dans le VLAN 20, le serveur dans le VLAN 10 : fais en sorte que leur demande de démarrage arrive jusqu’à SRV-WDS, sans rien casser du DHCP, qui reste sur SRV-DC1.\n' +
    'Chantier fini quand PC-NEUF est installé par le réseau et joint au domaine. Le technicien saisit ses identifiants à l’écran : ' + LOGIN + '. On ne met aucun mot de passe dans un fichier.'),
  cause: 'Mission de mise en place : rien n’était cassé, mais les postes s’installaient à la main, un par un.',
  solution: 'Sur SRV-WDS : Install-WindowsFeature WDS -IncludeManagementTools, puis wdsutil /Initialize-Server /RemInst:"D:\\RemoteInstall" et wdsutil /Set-Server /AnswerClients:All ; Import-WdsBootImage -Path D:\\Sources\\Win10_22H2\\sources\\boot.wim ; New-WdsInstallImageGroup -Name Postes ; Import-WdsInstallImage -Path D:\\Sources\\Win10_22H2\\sources\\install.wim -ImageGroup Postes -ImageName "Windows 10 Professionnel" -UnattendFile D:\\Modeles\\ImageUnattend.xml. Sur SW-T1 : interface vlan 20, ip helper-address 10.10.10.40, en plus de 10.10.10.10. Aucune option 60 : elle ne sert que si DHCP et WDS sont sur la même machine. Puis démarrage réseau de PC-NEUF.',
  hints: ['Avance dans l’ordre du ticket. Le démarrage réseau, c’est deux réponses : une adresse (DHCP) et un serveur de démarrage (WDS). Le poste doit recevoir les deux.', 'La demande du poste est une diffusion : elle s’arrête à SW-T1, qui la relaie déjà vers SRV-DC1. Une interface accepte plusieurs adresses de relais.', 'SW-T1 : interface vlan 20, puis ip helper-address 10.10.10.40 sans retirer 10.10.10.10. Image de démarrage : le boot.wim de Windows 10, pas celui de Windows 11.'],
  inject: START,
  probes: [
    { t: 'wdsinit', dev: S, notVol: 'C:', label: 'SRV-WDS configuré, RemoteInstall hors du disque système, réponse à tous les clients' },
    { t: 'wdsboot', dev: S, label: 'Image de démarrage utilisable par le client WDS' },
    Object.assign({ label: 'Image d’installation avec son fichier de réponses (fuseau horaire, écrans de premier démarrage)' }, unattOk),
    { t: 'wdspxe', dev: N, server: S, label: 'PC-NEUF démarre sur le réseau : adresse de SRV-DC1, démarrage par SRV-WDS' },
    Object.assign({ label: 'Déploiement complet de PC-NEUF, joint à toulouse.local, avec le compte du technicien' }, deploy)
  ],
  roots: [{ probe: { t: 'wdsinit', dev: S, notVol: 'C:' } }, { probe: unattOk }, { probe: deploy }, { probe: dhcp }, { probe: { t: 'wdsnosecret', dev: S } }, { probe: { t: 'notadmin', user: TECH } }],
  fix: BUILD, verify, verifyAll: true,
  checks: ['wdsutil /Get-Server /Show:Config', 'Get-WdsBootImage', 'Get-WdsInstallImage', 'show running-config interface vlan 20 (sur SW-T1)', 'Get-ADComputer -Filter * (sur SRV-DC1 : le nouveau poste y est)'],
  verifyText: PROOF,
  traps: ['Importer le boot.wim de Windows 11 : le client WDS qu’il contient est bloqué. Celui de Windows 10 fonctionne encore.', 'Remplacer le relais vers SRV-DC1 au lieu d’en ajouter un second : plus aucun poste du VLAN 20 n’obtient d’adresse.', 'Poser l’option DHCP 60 « PXEClient » comme dans un TP où DHCP et WDS sont sur le même serveur : ici, elle envoie les postes chercher le démarrage sur SRV-DC1, où il n’y en a pas.', 'Laisser RemoteInstall sur C: : les images remplissent le disque système.'],
  optimal: ['Install-WindowsFeature WDS, puis wdsutil /Initialize-Server sur D:', 'wdsutil /Set-Server /AnswerClients:All', 'Import de boot.wim et install.wim de Windows 10, groupe « Postes »', 'Fichier de réponses relu puis rattaché à l’image', 'Second ip helper-address sur le VLAN 20 de SW-T1', 'Déploiement de PC-NEUF, vérification dans l’annuaire'] });

/* ======================= PANNES DU CHAPITRE (monde de référence ch16) ======================= */
const NEUF = 'PC-NEUF est sur la prise T-115, éteint et rallumé autant qu’il faut.';

/* classique */
add({ id: 'wds_relais', base: 'ch16', track: SEC, level: 1, origin: 'classique', title: 'Démarrage réseau sans réponse : relais vers WDS absent', skills: ['dhcp-relay', 'diag'],
  vary: { r: [{ key: 'absent', list: [IPDC], txt: 'seulement 10.10.10.10 : la ligne vers SRV-WDS a disparu' }, { key: 'faute', list: [IPDC, '10.10.10.14'], txt: '10.10.10.10 et 10.10.10.14 : personne ne porte cette dernière adresse, SRV-WDS est en 10.10.10.40' }] },
  ticket: tk('Yanis Mercier, technicien', 'PC-NEUF ne démarre plus sur le réseau', 'Salut, depuis la reconfiguration de SW-T1 hier soir, impossible de déployer un poste. L’écran affiche « >>Start PXE over IPv4 », puis « PXE-E16: No valid offer received », et c’est tout. Les postes déjà installés ont du réseau. ' + NEUF),
  cause: 'La demande de démarrage est une diffusion : elle ne sort du VLAN 20 que si SW-T1 la relaie. Ses adresses de relais étaient {{r.txt}}. Le poste recevait donc une adresse IP, mais aucune offre de démarrage.',
  solution: 'SW-T1 : interface vlan 20, ip helper-address 10.10.10.40, en gardant 10.10.10.10 (retirer une adresse erronée avec no ip helper-address). Vérifier avec show running-config interface vlan 20, puis redémarrer PC-NEUF sur le réseau.',
  hints: ['Le poste a besoin de deux réponses : une adresse, et un serveur de démarrage. Laquelle manque, si les autres postes ont du réseau ?', 'SRV-WDS n’est pas dans le même VLAN que PC-NEUF. Qui transporte les diffusions d’un VLAN à l’autre ?', 'show running-config interface vlan 20 sur SW-T1 : il faut une ligne ip helper-address vers SRV-DC1 et une vers SRV-WDS (10.10.10.40).'],
  inject: [set(HELP, '{{r.list}}')], probes: [deploy], roots: [{ path: HELP, has: IPW }, { probe: dhcp }], fix: [set(HELP, [IPDC, IPW])], verify, verifyText: PROOF,
  traps: ['Croire que « No valid offer » veut dire « pas de DHCP » : ici le DHCP a répondu, c’est l’offre de démarrage qui manque.', 'Remplacer l’adresse de SRV-DC1 par celle de SRV-WDS : le déploiement ne marche pas davantage, et les postes perdent leur adresse.'],
  optimal: ['Lire le code PXE à l’écran du poste', 'Vérifier que SRV-WDS tourne et répond aux clients', 'show running-config interface vlan 20 sur SW-T1', 'ip helper-address 10.10.10.40', 'Redéployer PC-NEUF'] });

/* classique */
add({ id: 'wds_relais_remplace', base: 'ch16', track: SEC, level: 2, origin: 'classique', title: 'Relais DHCP remplacé par le relais WDS', skills: ['dhcp-relay', 'dhcp', 'diag'],
  ticket: tk('Alice Martin, comptabilité', 'Pas de réseau sur PC-01 à mon retour de congé', 'Bonjour, je rentre de deux semaines de congé, j’ai allumé mon poste PC-01 et il n’a aucun réseau. Mes collègues du même bureau travaillent normalement. L’informatique est passée hier soir « pour les postes neufs », d’après l’accueil.'),
  cause: 'Pour faire démarrer les postes neufs, on a remplacé l’adresse de relais 10.10.10.10 (SRV-DC1, DHCP) par 10.10.10.40 (SRV-WDS) sur l’interface Vlan20 de SW-T1. SRV-WDS ne distribue pas d’adresses : un poste sans bail valide (retour de congé, poste neuf) finit en 169.254.x.x. Les autres ne voient rien : ils renouvellent leur bail en s’adressant directement à SRV-DC1, sans diffusion, donc sans relais.',
  solution: 'SW-T1 : interface vlan 20, ip helper-address 10.10.10.10 en plus de 10.10.10.40. Une interface accepte plusieurs adresses de relais. Puis ipconfig /renew sur PC-01.',
  hints: ['Quelle adresse a PC-01 ? D’où aurait-elle dû venir ?', 'Le serveur DHCP est dans un autre VLAN que les postes. Regarde ce que SW-T1 fait de leurs demandes, et ce qui a changé hier soir.', 'show running-config interface vlan 20 : il reste l’adresse de SRV-WDS, celle de SRV-DC1 a disparu. Il faut les deux.'],
  inject: [set(HELP, [IPW]), { do: 'release', dev: 'PC-01' }, { do: 'renew', dev: 'PC-01' }],
  probes: [{ t: 'lease', host: 'PC-01', net: '10.10.20.0/24' }, deploy], roots: [{ path: HELP, has: IPDC }, { path: HELP, has: IPW }], fix: [set(HELP, [IPDC, IPW]), { do: 'renew', dev: 'PC-01' }],
  verify: ['ipconfig:PC-01:renew'], verifyText: 'Sur PC-01 : ipconfig /renew, dans une invite de commandes ouverte en administrateur, doit rendre une adresse en 10.10.20.x. Le déploiement de PC-NEUF doit marcher aussi.',
  traps: ['Remettre 10.10.10.10 en retirant 10.10.10.40 : PC-01 revient, le déploiement tombe. Il faut les deux.', 'Mettre une adresse fixe à PC-01 : le prochain poste qui rentre de congé, ou qui sort du carton, tombera dans la même panne.'],
  optimal: ['ipconfig /all sur PC-01 : 169.254.x.x', 'Vérifier l’étendue sur SRV-DC1 : saine', 'show running-config interface vlan 20 sur SW-T1', 'ip helper-address 10.10.10.10 en plus de 10.10.10.40', 'ipconfig /renew'] });

/* classique */
add({ id: 'wds_repond', base: 'ch16', track: SEC, level: 1, origin: 'classique', title: 'SRV-WDS ne répond à personne', skills: ['dhcp', 'diag'],
  vary: { c: [{ key: 'aucun', sol: 'Remettre la réponse aux postes clients : wdsutil /Set-Server /AnswerClients:All sur SRV-WDS. Puis redéployer PC-NEUF.', answer: 'None', state: 'running', start: 'auto', txt: 'SRV-WDS était réglé sur « Ne pas répondre aux ordinateurs clients »' }, { key: 'service', sol: 'Remettre le service WDSServer en démarrage automatique (Set-Service -StartupType Automatic) et le démarrer (Start-Service) sur SRV-WDS. Puis redéployer PC-NEUF.', answer: 'All', state: 'stopped', start: 'disabled', txt: 'le service WDSServer était arrêté et désactivé : il ne serait pas reparti, même après un redémarrage' }, { key: 'connus', sol: 'Autoriser aussi les ordinateurs inconnus : wdsutil /Set-Server /AnswerClients:All sur SRV-WDS. Puis redéployer PC-NEUF.', answer: 'Known', state: 'running', start: 'auto', txt: 'SRV-WDS ne répondait plus qu’aux ordinateurs connus de l’annuaire ; un poste sorti du carton ne l’est pas' }] },
  ticket: tk('Yanis Mercier, technicien', 'Aucun poste neuf ne démarre sur le réseau', 'Salut, PC-NEUF affiche « PXE-E16: No valid offer received ». J’ai fait relire la configuration de SW-T1 : les deux relais y sont bien. La semaine dernière, la sécurité a demandé qu’on « ferme » SRV-WDS entre deux séries de déploiements. La nouvelle série commence aujourd’hui. ' + NEUF),
  cause: 'Le relais amenait bien la demande jusqu’à SRV-WDS, mais {{c.txt}}.',
  solution: 'Lire l’état avec wdsutil /Get-Server /Show:Config et Get-Service WDSServer. {{c.sol}}',
  hints: ['Le réseau est vérifié jusqu’au serveur. Que fait SRV-WDS des demandes qu’il reçoit ?', 'Deux choses à lire sur SRV-WDS : l’état de son service, et sa stratégie de réponse aux clients.', 'wdsutil /Get-Server /Show:Config : le service doit tourner, et le serveur répondre à tous les clients (wdsutil /Set-Server /AnswerClients:All).'],
  inject: [set(W_ + '.answer', '{{c.answer}}'), set(S + '.win.svc.WDSServer', { state: '{{c.state}}', start: '{{c.start}}' })],
  probes: [deploy], roots: [{ path: S + '.win.svc.WDSServer.start', in: ['auto', 'auto-delayed'] }, { path: W_ + '.answer', eq: 'All' }], fix: [set(W_ + '.answer', 'All'), set(S + '.win.svc.WDSServer', { state: 'running', start: 'auto' })],
  workarounds: { manuel: [set(W_ + '.answer', 'All'), set(S + '.win.svc.WDSServer', { state: 'running', start: 'manual' })] },
  verify, verifyText: PROOF,
  traps: ['Refaire les relais alors qu’ils sont bons : le ticket disait qu’ils avaient été relus.', 'Démarrer le service sans corriger son type de démarrage : la panne revient au prochain redémarrage.'],
  optimal: ['wdsutil /Get-Server /Show:Config sur SRV-WDS', 'Repérer ce qui empêche la réponse (service ou stratégie)', 'Corriger ce réglage', 'Redéployer PC-NEUF'] });

/* classique : le réglage est juste dans le TP d'origine, où DHCP et WDS partagent la machine */
add({ id: 'wds_option60', base: 'ch16', track: SEC, level: 3, origin: 'classique', title: 'Option 60 posée alors que DHCP et WDS sont séparés', skills: ['dhcp', 'dhcp-relay', 'diag'],
  ticket: tk('Yanis Mercier, technicien', 'PC-NEUF prend une adresse, puis refuse de démarrer', 'Salut, ça marchait lundi. Depuis, j’ai voulu bien faire et j’ai appliqué un tutoriel WDS sur SRV-DC1. Maintenant PC-NEUF affiche une ligne « Station IP address is 10.10.20.x », attend, puis « PXE-E16: No valid offer received ». SRV-WDS tourne, les relais sont bons, et les postes déjà installés vont bien. ' + NEUF),
  cause: 'L’option DHCP 060 « PXEClient » a été ajoutée à l’étendue. Elle dit au poste : « le serveur de démarrage, c’est moi ». Il interroge donc SRV-DC1 sur le port 4011, où rien n’écoute, et n’utilise pas l’offre de SRV-WDS. Cette option ne se pose que si DHCP et WDS sont sur la même machine.',
  solution: 'Sur SRV-DC1 : Remove-DhcpServerv4OptionValue -ScopeId 10.10.20.0 -OptionId 60 (ou console DHCP, Options d’étendue). Rien à changer sur SRV-WDS ni sur SW-T1.',
  hints: ['Le poste reçoit bien une adresse. Qu’est-ce que l’offre DHCP lui dit d’autre ?', 'Compare les options de l’étendue 10.10.20.0 avec celles qu’un poste ordinaire attend : passerelle, DNS, nom de domaine. Y en a-t-il une de trop ?', 'L’option 060 « PXEClient » annonce que le serveur DHCP est aussi le serveur de démarrage. Ici c’est faux : retire-la.'],
  inject: [set(SCOPE60, 'PXEClient')], probes: [deploy], roots: [{ probe: { t: 'wdsnoopt60', dev: DC } }, { probe: dhcp }], fix: [{ do: 'del', path: SCOPE60 }], verify, verifyText: PROOF,
  traps: ['Ajouter en plus les options 066 et 067 : Microsoft les déconseille avec WDS, et le relais suffit.', 'Confondre avec un relais manquant : même code PXE-E16, mais ici l’adresse de la station s’affiche avant l’échec.'],
  optimal: ['Lire l’écran du poste : l’adresse est affichée, donc le DHCP répond', 'Get-DhcpServerv4OptionValue -ScopeId 10.10.20.0', 'Retirer l’option 60', 'Redéployer PC-NEUF'] });

/* classique (l'énoncé du TP prévenait : pas de Windows 11 à cette étape) */
add({ id: 'wds_win11', base: 'ch16', track: SEC, level: 2, origin: 'classique', title: 'Image de démarrage Windows 11 : client WDS bloqué', skills: ['diag', 'ad-install'],
  ticket: tk('Yanis Mercier, technicien', 'L’installation s’arrête avant de demander mes identifiants', 'Salut, j’ai « rajeuni » SRV-WDS hier : j’ai remplacé l’image de démarrage par celle du dernier ISO. Depuis, PC-NEUF démarre bien sur le réseau, charge l’image, puis affiche un message sur les services de déploiement Windows et s’arrête. On doit toujours installer du Windows 10 Professionnel. ' + NEUF),
  cause: 'L’image de démarrage venait de l’ISO de Windows 11. Depuis Windows 11, le programme d’installation contenu dans boot.wim refuse de fonctionner comme client WDS. L’image d’installation, elle, n’avait rien.',
  solution: 'Sur SRV-WDS : Remove-WdsBootImage -ImageName "Microsoft Windows Setup (x64)" -Architecture X64, puis Import-WdsBootImage -Path D:\\Sources\\Win10_22H2\\sources\\boot.wim. Pour déployer Windows 11, il faudra un autre outil (Configuration Manager, Autopilot, ou une image de démarrage personnalisée).',
  hints: ['Le démarrage réseau fonctionne, l’image se charge. Ce qui s’arrête, c’est le programme contenu dans cette image.', 'Lis le message en entier, puis regarde la version de l’image de démarrage : Get-WdsBootImage.', 'Le client WDS du boot.wim de Windows 11 est bloqué par Microsoft. Remets celui de D:\\Sources\\Win10_22H2, et retire l’autre.'],
  inject: [{ do: 'wds.unboot', dev: S, name: SETUP }, { do: 'wds.boot', dev: S, path: W11 + 'boot.wim' }], probes: [deploy], roots: [{ probe: { t: 'wdsboot', dev: S } }],
  fix: [{ do: 'wds.unboot', dev: S, name: SETUP }, { do: 'wds.boot', dev: S, path: W10 + 'boot.wim' }],
  workarounds: { menu: [{ do: 'wds.boot', dev: S, path: W10 + 'boot.wim', name: 'Windows 10 Setup (x64)', order: 1000 }] },
  verify, verifyText: PROOF,
  traps: ['Changer l’image d’installation : elle n’est pas en cause, le poste n’arrive même pas à la liste des images.', 'Garder les deux images de démarrage : le technicien aura un menu, et une chance sur deux de se tromper.'],
  optimal: ['Lire le message affiché par PC-NEUF', 'Get-WdsBootImage (version 10.0.26200 : c’est Windows 11)', 'Retirer cette image, importer le boot.wim de Windows 10', 'Redéployer PC-NEUF'] });

/* classique (proche du compte rendu : .exe refusé, architecture à respecter) */
add({ id: 'wds_pilote', base: 'ch16', track: SEC, level: 3, origin: 'classique', title: 'Windows PE sans carte réseau : pilote absent de l’image de démarrage', skills: ['diag', 'dhcp'],
  ticket: tk('Yanis Mercier, technicien', 'Nouveau lot de postes : l’installation démarre, puis perd le réseau', 'Salut, les postes du dernier carton ont une carte réseau plus récente. PC-NEUF, qui vient de ce lot, démarre sur le réseau et charge l’image, puis un message dit qu’il n’obtient pas d’adresse IP du serveur DHCP. L’ancien lot s’installe très bien sur la même prise. Le constructeur a fourni les pilotes, je les ai décompressés dans D:\\Pilotes sur SRV-WDS. ' + NEUF),
  cause: 'Le démarrage réseau utilise le pilote du micrologiciel de la carte. Une fois Windows PE lancé, il lui faut son propre pilote, et le boot.wim de Windows 10 ne connaît pas cette carte 2,5 Gbit/s. Sans pilote, pas de carte, donc pas d’adresse : le DHCP n’y est pour rien.',
  solution: 'Sur PC-NEUF, Maj+F10 puis ipconfig : aucune carte listée. Sur SRV-WDS : Import-WdsDriverPackage -Path D:\\Pilotes\\RTL8125\\WIN10\\64\\rt25cx21x64.inf, puis Add-WdsDriverPackage -Name "Realtek Gaming 2.5GbE Family Controller" -Architecture X64 -ImageName "Microsoft Windows Setup (x64)".',
  hints: ['Le poste avait du réseau pour charger l’image, il n’en a plus ensuite. Qui pilote la carte avant, et qui la pilote après ?', 'Sur l’écran d’erreur, Maj+F10 ouvre une invite de commandes. Que montre ipconfig ?', 'Aucune carte : il manque un pilote dans l’image de démarrage. Importe le .inf 64 bits sur SRV-WDS, puis ajoute-le à l’image de démarrage.'],
  inject: [set(N + '.bare.nic', NIC25)], probes: [deploy], roots: [{ probe: { t: 'wdsdriver', dev: S, hwid: NIC25.hwid } }], fix: [{ do: 'wds.driver', dev: S, path: 'D:\\Pilotes\\RTL8125\\WIN10\\64\\rt25cx21x64.inf' }],
  verify, verifyText: PROOF,
  traps: ['Chercher la panne dans l’étendue DHCP : le message accuse le DHCP, mais l’ancien lot obtient une adresse sur la même prise.', 'Donner setup.exe à WDS : il n’accepte que des paquets .inf (avec leurs .sys et .cat).', 'Prendre le pilote 32 bits : l’architecture doit être celle de l’image de démarrage.', 'Importer le paquet sans l’ajouter à l’image de démarrage : il servira au Windows installé, pas à Windows PE.'],
  optimal: ['Maj+F10 puis ipconfig sur PC-NEUF : aucune carte', 'Import-WdsDriverPackage du .inf 64 bits', 'Add-WdsDriverPackage vers l’image de démarrage', 'Redéployer PC-NEUF'] });

/* classique (documentée par Microsoft : « Install images do not appear on the image selection page ») */
add({ id: 'wds_droits', base: 'ch16', track: SEC, level: 2, origin: 'classique', title: 'Liste d’images vide : droits retirés sur le groupe d’images', skills: ['ntfs-partage', 'agdlp', 'diag'],
  ticket: tk('Yanis Mercier, technicien', 'Mes identifiants passent, mais il n’y a aucune image à installer', 'Salut, sur PC-NEUF je tape mon compte ' + TECH + ', il est accepté, et la liste des images est vide. Avec le compte Administrateur du domaine, l’image Windows 10 apparaît. Un collègue a « verrouillé » les images de SRV-WDS la semaine dernière. Je ne veux pas utiliser le compte Administrateur pour installer des postes. ' + NEUF),
  cause: 'WDS n’affiche que les images que le compte saisi peut lire. Sur D:\\RemoteInstall\\Images\\Postes, l’héritage avait été coupé et seuls Système et Administrateurs gardaient des droits : les techniciens du groupe GG_Deploiement ne voyaient plus rien.',
  solution: 'Rendre la lecture aux techniciens, et à eux seuls : icacls D:\\RemoteInstall\\Images\\Postes /grant "TOULOUSE\\GG_Deploiement:(OI)(CI)RX", ou onglet Sécurité du groupe d’images dans la console.',
  hints: ['Le compte est accepté : ce n’est pas un problème de mot de passe. Qu’est-ce que l’Administrateur peut faire de plus que toi ?', 'WDS filtre la liste d’après les droits de lecture sur le dossier du groupe d’images.', 'icacls D:\\RemoteInstall\\Images\\Postes : il manque GG_Deploiement en lecture et exécution.'],
  inject: [set(S + '.win.ntfs.' + RI + '\\Images\\Postes', { inherit: false, owner: 'BUILTIN\\Administrateurs', acl: [{ who: 'NT AUTHORITY\\Système', type: 'allow', rights: 'FullControl', applies: 'this+sub' }, { who: 'BUILTIN\\Administrateurs', type: 'allow', rights: 'FullControl', applies: 'this+sub' }] })],
  probes: [deploy], roots: [{ probe: deploy }, { probe: { t: 'notadmin', user: TECH } }], fix: [{ do: 'wds.grant', dev: S, group: 'Postes', who: 'TOULOUSE\\' + GG }],
  workarounds: { admin: [{ do: 'ad.member.add', domain: 'toulouse.local', group: 'Admins du domaine', member: TECH }] },
  verify, verifyText: PROOF,
  traps: ['Mettre le technicien dans Admins du domaine : la liste réapparaît, et un compte tapé sur des postes nus devient maître du domaine.', 'Réimporter l’image : elle est là, l’Administrateur la voit.'],
  optimal: ['Comparer la liste avec deux comptes', 'icacls sur le dossier du groupe d’images', 'Donner la lecture à GG_Deploiement', 'Redéployer PC-NEUF avec le compte du technicien'] });

/* classique, proche d'une hésitation écrite dans le compte rendu : que mettre dans <Domain> ? */
add({ id: 'wds_jonction', base: 'ch16', track: SEC, level: 3, origin: 'classique', title: 'Poste déployé mais resté hors du domaine : fichier de réponses', skills: ['ad-install', 'ad-compte', 'diag'],
  vary: { j: [{ key: 'credentials', o: { dom: 'SRV-WDS' }, txt: 'La balise <Domain> du bloc <Credentials> contenait SRV-WDS, le nom du serveur. Le poste présentait donc un compte « SRV-WDS\\' + TECH + ' », qui n’existe pas : erreur 1326 (0x52e). Cette balise attend le domaine du COMPTE.', code: '0x52e' }, { key: 'joindomain', o: { join: 'toulouse.lan' }, txt: 'La balise <JoinDomain> contenait toulouse.lan au lieu de toulouse.local. Aucun contrôleur ne répond pour ce domaine : erreur 1355 (0x54b).', code: '0x54b' }] },
  ticket: tk('Yanis Mercier, technicien', 'Les postes s’installent, mais restent en WORKGROUP', 'Salut, j’ai modifié le fichier de réponses hier pour « figer » le domaine, et depuis les postes déployés s’arrêtent sur un écran sans domaine. L’installation va pourtant au bout. PC-NEUF vient de le refaire, il est encore allumé, tu peux regarder dessus (Maj+F10). Il faut que ça marche pour les trente suivants, sans jonction à la main.'),
  cause: '{{j.txt}}',
  solution: 'Lire C:\\Windows\\debug\\NetSetup.LOG sur le poste (status {{j.code}}). Corriger le fichier rattaché à l’image : %USERDOMAIN%, %USERNAME% et %USERPASSWORD% dans <Credentials>, %MACHINEDOMAIN% dans <JoinDomain>. WDS les remplace par ce que le technicien a saisi. Le plus simple : Set-WdsInstallImage -ImageName "Windows 10 Professionnel" -ImageGroup Postes -UnattendFile D:\\Modeles\\ImageUnattend.xml -OverwriteUnattend.',
  hints: ['L’installation réussit, la jonction échoue. Windows garde un journal de chaque tentative de jonction.', 'Sur PC-NEUF, Maj+F10 : type C:\\Windows\\debug\\NetSetup.LOG. Compare « Domain », « Account » et le code « status » avec ce que tu attendais.', 'Le fichier utilisé est la copie que WDS garde sous D:\\RemoteInstall\\Images\\Postes\\install\\Unattend. Remets les variables, ou rattache le modèle D:\\Modeles\\ImageUnattend.xml.'],
  inject: [{ do: 'wds.unattend', dev: S, image: PRO, text: '@unattend', ageH: 21, o: '{{j.o}}' }, { do: 'wds.deploy', dev: N, user: TECH }],
  probes: [deploy], roots: [{ probe: deploy }, { probe: unattOk }, { probe: { t: 'wdsnosecret', dev: S } }], fix: [{ do: 'wds.unattend', dev: S, image: PRO, path: TPL }],
  workarounds: { sansfichier: [{ do: 'set', path: W_ + '.groups[name=Postes].images[name=' + PRO + '].unattend', value: '' }] },
  verify, verifyText: PROOF,
  traps: ['Écrire ton compte et ton mot de passe dans le fichier : le poste rejoint le domaine, et tout le monde peut lire ce mot de passe par le partage REMINST.', 'Corriger D:\\Modeles\\ImageUnattend.xml en croyant corriger l’image : WDS travaille sur sa propre copie.', 'Joindre PC-NEUF à la main : il en reste vingt-neuf.', 'Détacher le fichier de réponses : la jonction repasse, mais il faut répondre aux écrans de premier démarrage sur chaque poste.'],
  optimal: ['Lire NetSetup.LOG sur PC-NEUF', 'Ouvrir la copie du fichier de réponses utilisée par WDS', 'Remettre les variables ou rattacher le modèle', 'Redéployer PC-NEUF'] });

/* vécue : première embûche du compte rendu dans l'Assistant Gestion d'installation */
add({ id: 'wds_catalogue', base: 'ch16', track: SEC, level: 2, origin: 'vécue', title: 'WSIM refuse l’image copiée depuis RemoteInstall', skills: ['diag', 'ad-install'],
  ticket: tk('Yanis Mercier, technicien', 'Impossible d’ouvrir notre image dans l’Assistant Gestion d’installation', 'Salut, je dois préparer un fichier de réponses pour notre image maison « ' + REF + ' », qui n’existe que sur SRV-WDS. J’ai copié son fichier .wim depuis D:\\RemoteInstall\\Images\\Postes vers D:\\WSIM\\copie-reference.wim. L’assistant (WSIM, sur le bureau de SRV-WDS) refuse de créer le catalogue : « Le fichier image spécifié ne contenait pas de section ressource ». Il me faut le catalogue de cette image-là, pas d’une autre.'),
  cause: 'Dans RemoteInstall, WDS range les images d’un groupe en deux morceaux : le .wim ne contient que la description, les données communes sont dans Res.rwm. Copié seul, le .wim est une coquille : WSIM n’y trouve rien à lire.',
  solution: 'Demander à WDS une image complète : Export-WdsInstallImage -ImageName "' + REF + '" -ImageGroup Postes -Destination D:\\WSIM\\reference.wim (ou clic droit sur l’image, « Exporter l’image »). Puis ouvrir ce fichier dans WSIM et accepter la création du catalogue.',
  hints: ['Le fichier copié est-il complet ? Regarde sa taille, et ce qu’il y a d’autre dans D:\\RemoteInstall\\Images\\Postes.', 'WDS sépare la description (.wim) et les données (Res.rwm). Il faut un .wim qui contienne les deux.', 'Export-WdsInstallImage, ou « Exporter l’image » dans la console WDS, reconstruit un .wim complet. Ouvre celui-là dans WSIM.'],
  inject: [{ do: 'wds.ref', dev: S, group: 'Postes', name: REF, copy: 'D:\\WSIM\\copie-reference.wim' }],
  probes: [{ t: 'wdsclg', dev: S, image: REF, when: REF }], roots: [{ probe: { t: 'wdsclg', dev: S, image: REF, when: REF } }], fix: [{ do: 'wds.export', dev: S, image: REF, path: 'D:\\WSIM\\reference.wim' }, { do: 'wds.catalog', dev: S, path: 'D:\\WSIM\\reference.wim', image: REF }],
  verify: ['wsim:' + S + ':*'], verifyText: 'Dans WSIM, ouvre l’image « ' + REF + ' » : ses composants doivent s’afficher.',
  traps: ['Copier aussi Res.rwm à côté du .wim : WSIM ne sait pas lire les deux morceaux.', 'Prendre l’install.wim de l’ISO : le catalogue sera créé, mais pour une autre image que la vôtre.'],
  optimal: ['Regarder le contenu et les tailles dans D:\\RemoteInstall\\Images\\Postes', 'Comprendre que le .wim y est incomplet', 'Exporter l’image depuis WDS', 'Créer le catalogue dans WSIM'] });

const OLD = { sam: 'adm-deploy', name: 'adm-deploy', ou: OU_IT, enabled: true, pwd: 'Dpl0y-Adm#26', pwdSetDays: 80 };
const EXPOSE = [push(AD + '.users', OLD), push(AD + '.groups[name=Admins du domaine].members', OLD.sam)];
const nosecret = { t: 'wdsnosecret', dev: S }, changed = { t: 'pwdchanged', user: OLD.sam, was: OLD.pwd };

/* vécue : analyse de sécurité écrite dans le compte rendu (identifiants en clair dans les fichiers de réponses) */
add({ id: 'wds_unattend_lisible', base: 'ch16', track: SEC, level: 3, origin: 'vécue', title: 'Mot de passe d’administrateur lisible dans le fichier de réponses', skills: ['ad-compte', 'ntfs-partage', 'segmentation'],
  ticket: tk('Responsable sécurité', 'Un mot de passe d’administrateur du domaine lisible par tous', 'Bonjour, l’audit interne est formel : depuis PC-01, avec un compte de la comptabilité, on ouvre \\\\SRV-WDS\\REMINST, on descend dans le dossier d’une image, et on lit le mot de passe du compte adm-deploy, administrateur du domaine. Faites disparaître ce mot de passe des fichiers publiés et faites en sorte que celui qui a pu être lu ne serve plus à rien. Le déploiement automatisé doit continuer à fonctionner : trente postes attendent. Et pas de nouveau mot de passe dans un fichier, même « encodé ».'),
  cause: 'Le fichier de réponses de l’image contenait le compte adm-deploy et son mot de passe pour joindre le domaine. Ce fichier est publié par le partage REMINST, que tout utilisateur authentifié peut lire : c’est nécessaire au déploiement. Le problème n’est pas le partage, c’est ce qu’on y a mis.',
  solution: 'Remplacer les identifiants par les variables de WDS : Set-WdsInstallImage -ImageName "Windows 10 Professionnel" -ImageGroup Postes -UnattendFile D:\\Modeles\\ImageUnattend.xml -OverwriteUnattend. Puis changer le mot de passe exposé (Set-ADAccountPassword) ou désactiver le compte. Un mot de passe lu une fois est perdu : le retirer du fichier ne suffit pas.',
  hints: ['Deux choses à traiter : le fichier, et le mot de passe déjà lu.', 'Le technicien saisit déjà ses identifiants dans Windows PE. WDS sait les réutiliser pour la jonction, sans les écrire dans le fichier.', 'Rattache D:\\Modeles\\ImageUnattend.xml (variables %USERDOMAIN%, %USERNAME%, %USERPASSWORD%) avec -OverwriteUnattend, puis change le mot de passe de adm-deploy.'],
  inject: EXPOSE.concat([{ do: 'wds.unattend', dev: S, image: PRO, text: '@unattend', ageH: 1900, o: { dom: 'toulouse.local', user: OLD.sam, pwd: OLD.pwd } }]),
  probes: [nosecret, changed], roots: [{ probe: nosecret }, { probe: deploy }, { probe: unattOk }], fix: [{ do: 'wds.unattend', dev: S, image: PRO, path: TPL }, { do: 'ad.pwd', domain: 'toulouse.local', sam: OLD.sam, pwd: 'Xq7!renouvele-26' }],
  fixes: { desactive: [{ do: 'wds.unattend', dev: S, image: PRO, path: TPL }, set(AD + '.users[sam=adm-deploy].enabled', false)] },
  workarounds: { sansfichier: [set(W_ + '.groups[name=Postes].images[name=' + PRO + '].unattend', ''), { do: 'wds.file', dev: S, path: RI + '\\Images\\Postes\\install\\Unattend\\ImageUnattend.xml', text: null }, { do: 'ad.pwd', domain: 'toulouse.local', sam: OLD.sam, pwd: 'Xq7!renouvele-26' }] },
  verify, verifyText: PROOF,
  traps: ['Retirer le mot de passe du fichier sans le changer : celui qui l’a lu l’a toujours.', 'Encoder le mot de passe (PlainText à false) : c’est du Base64, il se décode en une seconde.', 'Couper le partage REMINST ou retirer « Utilisateurs authentifiés » : plus rien ne se déploie.', 'Remplacer adm-deploy par un autre compte écrit en dur : même problème, autre nom.'],
  optimal: ['Lire le fichier de réponses de l’image dans RemoteInstall', 'Rattacher le modèle à variables', 'Changer le mot de passe de adm-deploy (ou désactiver le compte)', 'Redéployer PC-NEUF'] });

/* classique et d'actualité : CVE-2026-0386, durcissement des mises à jour d'avril 2026 */
add({ id: 'wds_mains_libres', base: 'ch16', track: SEC, level: 4, origin: 'classique', title: 'Mains libres rouvert : identifiants servis sans authentification', skills: ['ad-compte', 'segmentation', 'diag'],
  ticket: tk('Responsable sécurité', 'CVE-2026-0386 : SRV-WDS est signalé vulnérable', 'Bonjour, notre scanner signale SRV-WDS pour la CVE-2026-0386, alors qu’il est à jour. Depuis les mises à jour d’avril, les techniciens devaient à nouveau saisir leurs identifiants sur chaque poste. Quelqu’un a « réparé » ça, et a prévenu que l’installation repartait toute seule. Je veux le réglage sûr recommandé par Microsoft, plus aucun mot de passe publié par SRV-WDS, et que le compte utilisé dans l’intervalle ne soit plus exploitable. Que les techniciens saisissent leurs identifiants me va très bien : le déploiement assisté doit marcher.'),
  cause: 'L’installation « mains libres » lit WDSClientUnattend.xml, que WDS envoie par RPC à un poste qui n’a encore prouvé aucune identité : quiconque est sur le réseau peut l’obtenir. Les mises à jour d’avril 2026 la bloquent par défaut. La valeur AllowHandsFreeFunctionality avait été mise à 1 pour la rouvrir, avec le compte adm-deploy, administrateur du domaine, dans le fichier.',
  solution: 'Trois gestes. 1) Registre : AllowHandsFreeFunctionality à 0 (ou supprimée) sous HKLM\\SYSTEM\\CurrentControlSet\\Services\\WdsServer\\Providers\\WdsImgSrv\\Unattend. 2) Supprimer D:\\RemoteInstall\\WdsClientUnattend\\WDSClientUnattend.xml et désactiver la stratégie : wdsutil /Set-Server /WdsUnattend /Policy:Disabled ; 3) Changer le mot de passe de adm-deploy, ou désactiver ce compte.',
  hints: ['Le serveur est à jour, donc protégé par défaut. Qu’est-ce qui a pu lever cette protection ?', 'La protection se règle par une valeur de registre du service WdsServer. Et l’installation automatique a besoin d’un fichier contenant des identifiants : où est-il, et qui peut le lire ?', 'reg query HKLM\\SYSTEM\\CurrentControlSet\\Services\\WdsServer /s, puis D:\\RemoteInstall\\WdsClientUnattend. Referme la valeur, supprime le fichier, change le mot de passe de adm-deploy.'],
  inject: EXPOSE.concat([{ do: 'wds.reg', dev: S, value: 1 }, set(W_ + '.unattend', { enabled: true, file: 'WdsClientUnattend\\WDSClientUnattend.xml' }), { do: 'wds.file', dev: S, path: RI + '\\WdsClientUnattend\\WDSClientUnattend.xml', text: clientUnatt(OLD.sam, OLD.pwd), ageH: 700 }]),
  probes: [{ t: 'wdshandsfree', dev: S, not: true }, nosecret, changed], roots: [{ probe: nosecret }, { probe: deploy }, { probe: unattOk }],
  fix: [{ do: 'wds.reg', dev: S, value: 0 }, { do: 'wds.file', dev: S, path: RI + '\\WdsClientUnattend\\WDSClientUnattend.xml', text: null }, set(W_ + '.unattend', { enabled: false, file: '' }), { do: 'ad.pwd', domain: 'toulouse.local', sam: OLD.sam, pwd: 'Xq7!renouvele-26' }],
  fixes: { supprime: [{ do: 'wds.reg', dev: S, value: null }, { do: 'wds.file', dev: S, path: RI + '\\WdsClientUnattend\\WDSClientUnattend.xml', text: null }, set(AD + '.users[sam=adm-deploy].enabled', false)] },
  workarounds: { arret: [{ do: 'wds.reg', dev: S, value: 0 }, { do: 'wds.file', dev: S, path: RI + '\\WdsClientUnattend\\WDSClientUnattend.xml', text: null }, { do: 'ad.pwd', domain: 'toulouse.local', sam: OLD.sam, pwd: 'Xq7!renouvele-26' }, { do: 'svc', dev: S, name: 'WDSServer', state: 'stopped' }] },
  verify, verifyText: PROOF,
  traps: ['Refermer la valeur de registre et laisser le fichier : le mot de passe reste lisible par le partage REMINST.', 'Désinstaller la mise à jour d’avril, ou garder la valeur à 1 « parce que c’est plus pratique » : Microsoft a retiré ce mode, il ne reviendra pas.', 'Arrêter SRV-WDS : le scanner se tait, les trente postes attendent.', 'Oublier le compte : son mot de passe a été distribué à qui le demandait.'],
  optimal: ['reg query sur la clé Unattend de WdsServer : valeur à 1', 'Ouvrir WDSClientUnattend.xml : compte adm-deploy', 'Valeur à 0, fichier supprimé, stratégie désactivée', 'Mot de passe de adm-deploy changé', 'Déploiement assisté de PC-NEUF pour vérifier'] });

/* ------------------------------------------------------------------ étapes propres au contenu */
const unattend0 = SIM.steps['wds.unattend'];
SIM.steps['wds.unattend'] = (W, s) => unattend0(W, s.text === '@unattend' ? Object.assign({}, s, { text: unatt(s.o) }) : s);
SIM.steps['wds.grant'] = (W, s) => { const d = W.d(s.dev); d.win.ntfs[SIM.wds.groupPath(d, s.group)].acl.push({ who: s.who, type: 'allow', rights: 'ReadAndExecute', applies: 'this+sub' }); W.touch('ntfs'); };
/* image maison capturée et rangée par WDS, et la copie incomplète qu'en a faite le technicien */
SIM.steps['wds.ref'] = (W, s) => { const WD = SIM.wds, d = W.d(s.dev), gr = WD.cfg(d).groups.find(x => x.name === s.group); const im = { name: s.name, file: 'reference.wim', desc: s.name, arch: 'x64', os: 'Windows 10', build: '10.0.19045.5011', enabled: true, unattend: '' }; gr.images.push(im); WD.addFile(d, WD.wimPath(d, gr, im)); d.win.wims[s.copy] = { kind: 'install', os: im.os, build: im.build, res: false, images: [{ index: 1, name: im.name }] }; WD.addFile(d, s.copy); W.touch('wds'); };
SIM.ch16 = { unatt, clientUnatt, TECH, PWD: 'Depl0y#Poste' };
})(typeof globalThis !== 'undefined' ? globalThis : window);
