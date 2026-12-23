/* Commandes réelles ajoutées après l'audit : avis « non gérée » côté IOS, chiffrement des mots de passe, « show interfaces switchport »,
   findstr / find / more sur des fichiers, et applets PowerShell (Search-ADAccount, Get-ADPrincipalGroupMembership, Import-Module, Select-String,
   Out-File, « (commande).Propriété », redirection, action AD sur tout un tube). */
'use strict';
const SIM = require('./load.js')(); const T = require('./term.js')(SIM);
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('✗ ' + m); } else console.log('✓ ' + m); };
const text = r => (r.out || []).map(x => x.t).join('\n');
const fresh = () => { const W = SIM.buildHealthyWorld({ seed: 1 }); return { W, env: T.mk(W) }; };
const NOTE = /non gérée par le simulateur/, INVALID = /% Invalid input/;

/* ------------------------------------------------------------------ Cisco IOS */
{
  const { env } = fresh();
  const ios = (dev, ...prep) => { const s = SIM.emu.openIos(env, dev, { via: 'console' }); s.exec('enable'); prep.forEach(c => s.exec(c)); return s; };
  const says = (s, cmd, re, not, label) => { const o = text(s.exec(cmd)); ok(re.test(o) && !(not && not.test(o)), label + ' : « ' + cmd + ' »'); };
  const real = [['SW-T2', [], ['show inventory', 'sh inv', 'show flash:', 'show vtp status', 'dir', 'clock set 10:00:00 1 January 2027', 'copy run tftp', 'show interfaces fa0/1 counters', 'show int vlan1 switchport']],
    ['SW-T2', ['conf t'], ['vtp mode transparent', 'aaa new-model', 'vlan 10,20,30', 'default interface fa0/1']],
    ['SW-T2', ['conf t', 'interface fa0/5'], ['switchport voice vlan 30', 'storm-control broadcast level 50', 'mdix auto']],
    ['R-RV1', ['conf t'], ['router rip', 'interface loopback0', 'interface loopback 0', 'ipv6 unicast-routing', 'crypto isakmp policy 10']]];
  real.forEach(([dev, prep, cmds]) => cmds.forEach(c => says(ios(dev, ...prep), c, NOTE, INVALID, dev + ' commande réelle non modélisée')));
  /* surveillance DHCP : modélisée depuis le chapitre 17 */
  { const s = ios('SW-T2', 'conf t', 'ip dhcp snooping'); ok(/^ip dhcp snooping$/m.test(text(s.exec('do show running-config'))), 'ip dhcp snooping : visible dans la configuration'); s.exec('no ip dhcp snooping'); ok(!/^ip dhcp snooping$/m.test(text(s.exec('do show running-config'))), 'no ip dhcp snooping : retiré'); }
  /* ce qui est invalide sur le vrai matériel le reste */
  const bad = [['SW-T2', [], ['show inventori', 'zzz', 'debug zzz', 'copy zz']], ['SW-T2', ['conf t'], ['router ospf 1', 'interfac loopbak0', 'ip foo bar', 'config-register 0x2102']],
    ['SW-T2', ['conf t', 'interface fa0/5'], ['ip address 1.1.1.1 255.255.255.0', 'switchport trunk encapsulation dot1q']], ['R-RV1', ['conf t'], ['vtp mode transparent', 'interface serial 0/0/0']]];
  bad.forEach(([dev, prep, cmds]) => cmds.forEach(c => says(ios(dev, ...prep), c, INVALID, NOTE, dev + ' refus conservé')));

  /* chiffrement des mots de passe */
  ok(SIM.emu.ios.type7('cisco', 0) === '00071A150754' && SIM.emu.ios.type7('cisco', 7) === '070C285F4D06' && SIM.emu.ios.type7decode('02050D480809') === 'cisco', 'type 7 : valeurs de référence connues (« cisco »)');
  const s = ios('SW-T2', 'conf t', 'enable password toto', 'username bob password cisco', 'username eve secret s3cret', 'line con 0', 'password abc', 'exit');
  const run = () => text(s.exec('do show running-config'));
  let o = run(); ok(/^no service password-encryption$/m.test(o) && /^enable password toto$/m.test(o) && /^username bob password 0 cisco$/m.test(o) && /^username eve secret 5 /m.test(o) && /^ password abc$/m.test(o), 'sans chiffrement : mots de passe en clair, secrets hachés');
  s.exec('service password-encryption'); o = run();
  ok(/^service password-encryption$/m.test(o) && /^enable password 7 [0-9A-F]+$/m.test(o) && /^username bob password 7 [0-9A-F]+$/m.test(o) && /^ password 7 [0-9A-F]+$/m.test(o) && !/password (0 )?(toto|cisco|abc)$/m.test(o), 'avec chiffrement : plus aucun mot de passe en clair');
  s.exec('no service password-encryption'); o = run(); ok(/^no service password-encryption$/m.test(o) && /^enable password 7 /m.test(o) && /^username bob password 7 /m.test(o), 'après « no » : les mots de passe déjà chiffrés le restent');
  s.exec('username amy password 7 070C285F4D06'); ok(/^username amy password 7 070C285F4D06$/m.test(run()), 'un type 7 collé est réaffiché tel quel');
  s.exec('enable password nouveau'); ok(/^enable password nouveau$/m.test(run()), 'un mot de passe saisi après « no » est en clair');

  /* show interfaces switchport */
  const sw = ios('SW-T2'); o = text(sw.exec('show interfaces fa0/2 switchport'));
  ok(/^Name: Fa0\/2$/m.test(o) && /^Administrative Mode: static access$/m.test(o) && /^Operational Mode: static access$/m.test(o) && /^Access Mode VLAN: 20 \(/m.test(o), 'switchport : port d’accès relié');
  o = text(sw.exec('sh int gi0/1 sw')); ok(/^Administrative Mode: trunk$/m.test(o) && /^Operational Trunking Encapsulation: dot1q$/m.test(o), 'switchport : trunk');
  sw.exec('conf t'); sw.exec('int fa0/8'); sw.exec('switchport mode access');
  ok(/^Administrative Mode: static access$/m.test(text(sw.exec('do sh int fa0/8 sw'))) && /interface FastEthernet0\/8\n switchport mode access/.test(text(sw.exec('do show run'))), '« switchport mode access » sur le VLAN 1 est visible dans show et dans la configuration');
  sw.exec('switchport access vlan 10'); sw.exec('no switchport mode access'); sw.exec('no switchport access vlan');
  ok(/^Administrative Mode: dynamic auto$/m.test(text(sw.exec('do sh int fa0/8 sw'))) && !INVALID.test(text(sw.exec('no switchport nonegotiate'))), '« no switchport mode » et « no switchport access vlan » reviennent aux valeurs par défaut');
  const v = ios('SW-T2', 'conf t', 'vlan 10', 'name TEST', 'no name'); ok(/VLAN0010/.test(text(v.exec('do show vlan brief'))), '« no name » rend le nom par défaut du VLAN');
}

/* ------------------------------------------------------------------ cmd et PowerShell */
{
  const { W, env } = fresh();
  const H = 'C:\\Windows\\System32\\drivers\\etc\\hosts';
  const sh = (dev, mode) => SIM.emu.openWinShell(env, dev, { mode: mode || 'cmd', elevated: true, user: 'Administrateur' });
  const c = sh('PC-01');
  ok(/^21:#\t::1/m.test(text(c.exec('findstr /n /i LOCALHOST ' + H))), 'findstr /n /i sur un fichier');
  ok(/: 3$/m.test(text(c.exec('find /c "localhost" ' + H))), 'find /c compte les lignes');
  ok(/Copyright/.test(text(c.exec('more ' + H))), 'more affiche un fichier');
  ok(/impossible d’ouvrir/.test(text(c.exec('findstr x absent.txt'))), 'findstr : fichier absent signalé');
  ok(/IPv4/.test(text(c.exec('ipconfig | findstr /c:"IPv4"'))), 'findstr /c: après un tube');

  const ps = sh('SRV-DC1', 'ps'); const p = x => text(ps.exec(x)); const users = W.d('SRV-DC1').win.ad.users;
  ok(p('(Get-ADUser -Identity a.martin).Enabled').trim() === 'True', '(Get-ADUser x).Enabled');
  ok(p('(Get-ADUser -Filter *).Count').trim() === String(users.length), '(Get-ADUser -Filter *).Count');
  p('Disable-ADAccount a.martin'); p('Disable-ADAccount b.durand');
  ok(/a\.martin/.test(p('Search-ADAccount -AccountDisabled')) && /b\.durand/.test(p('Search-ADAccount -AccountDisabled')), 'Search-ADAccount -AccountDisabled');
  ok(/Alice Martin/.test(p('Get-ADUser -Filter "Enabled -eq $false" | ft Name')), 'filtre « Enabled -eq $false »');
  ok(/Alice Martin/.test(p('Get-ADUser -Filter {Enabled -eq $false} | ft Name')) && !/Claire/.test(p('Get-ADUser -Filter {Enabled -eq $false} | ft Name')), 'filtre entre accolades appliqué');
  ok(/non géré par le simulateur/.test(p('Get-ADUser -Filter {Name -like "a*" -or Name -like "b*"} | Disable-ADAccount')) && users.filter(u => u.enabled === false).length === 2, 'filtre non modélisé : aucun objet n’est touché');
  p('Search-ADAccount -AccountDisabled | Enable-ADAccount'); ok(users.every(u => u.enabled !== false), 'une action AD après un tube traite TOUS les objets');
  ok(/AmbiguousParameterSet/.test(p('Search-ADAccount')), 'Search-ADAccount sans critère : erreur');
  const g = p('Get-ADPrincipalGroupMembership a.martin | ft Name'); ok(/Utilisateurs du domaine/.test(g) && /GG_Compta/.test(g), 'Get-ADPrincipalGroupMembership');
  ok(p('Import-Module ActiveDirectory').trim() === '', 'Import-Module d’un module présent : silencieux');
  ok(/Modules_ModuleNotFound/.test(text(sh('PC-01', 'ps').exec('Import-Module ActiveDirectory'))), 'Import-Module sans RSAT : module introuvable');
  ok(/hosts:20:#\t127\.0\.0\.1/.test(p('Select-String -Pattern localhost -Path ' + H)), 'Select-String sur un fichier');
  p('Get-Service | Out-File C:\\services.txt'); ok(/Netlogon/.test(p('Get-Content C:\\services.txt')), 'Out-File écrit le fichier');
  p('Get-Service > C:\\services2.txt'); ok(/Netlogon/.test(p('Get-Content C:\\services2.txt')), 'redirection « > » en PowerShell');
  ok(p('Write-Output "a > b"').trim() === 'a > b', '« > » entre guillemets : pas une redirection');
  ok(p('Get-Service > $null').trim() === '' && /Netlogon/.test(p('Get-Service 2>$null')) && /Netlogon/.test(p('Get-Service 2>&1')), 'redirections de flux PowerShell');
  ok(text(c.exec('ipconfig >nul')).trim() === '' && /IPv4/.test(text(c.exec('ipconfig 2>nul'))) && /IPv4/.test(text(c.exec('ipconfig 2>&1'))) && /introuvable/.test(text(c.exec('type nul'))), 'redirections de flux cmd : rien n’est écrit dans un fichier « nul »');
  ok(NOTE.test(text(c.exec('echo a | clip'))), 'filtre réel non modélisé après un tube : « non gérée »');
  ok(/Get-Zzz/.test(p('(Get-Zzz).Name')), '(applet inconnue).Propriété : une erreur, pas un écran vide');
}
/* ------------------------------------------------------------------ console MariaDB */
{
  const { env } = fresh(); const s = SIM.emu.openLxShell(env, 'SRV-LNX', { user: 'root', tty: 'tty1' }).exec('mysql').push; const q = x => text(s.exec(x));
  ['SHOW PROCESSLIST;', 'SHOW VARIABLES LIKE "port";', 'SHOW ENGINES;', 'status', '\\s', 'help'].forEach(c => ok(NOTE.test(q(c)) && !/ERROR 1064/.test(q(c)), 'mysql : « ' + c + ' » → non gérée'));
  ok(/ERROR 1064/.test(q('shwo tables;')) && /ERROR 1064/.test(q('show databasess;')), 'mysql : une faute de frappe reste une erreur de syntaxe');
  ok(/Database changed/.test(q('use intranet')), 'mysql : « use » sans point-virgule'); q('select * from'); q('\\c'); ok(/Database|information_schema/.test(q('show databases;')), 'mysql : « \\c » abandonne la saisie en cours');
}

/* ------------------------------------------------------------------ Debian */
{
  const { env } = fresh(); const root = () => SIM.emu.openLxShell(env, 'SRV-LNX', { user: 'root', tty: 'tty1' });
  const s = root(); const x = c => text(s.exec(c));
  ['openssl version', 'visudo', 'dpkg-reconfigure tzdata', 'split a.txt', 'fdisk -l'].forEach(c => ok(NOTE.test(text(root().exec(c))), 'Debian : « ' + c + ' » → non gérée'));
  ok(/command not found/.test(x('htop')) && /command not found/.test(x('zzcommande')), 'paquet non installé ou commande inventée : « command not found »');
  ok(x('which tar').trim() === '/usr/bin/tar', 'which connaît une commande non modélisée');
  x('printf "a\nb\nc\n" > /tmp/f1'); x('printf "a\nB\nc\nd\n" > /tmp/f2');
  ok(x('diff /tmp/f1 /tmp/f2').trim() === '2c2\n< b\n---\n> B\n3a4\n> d', 'diff : format normal');
  ok(x('diff /tmp/f1 /tmp/f1') === '' && /differ/.test(x('diff -q /tmp/f1 /tmp/f2')), 'diff identiques et -q');
}
/* ------------------------------------------------------------------ commandes internes et syntaxe de bash ; find et findstr après un tube */
{
  const { env } = fresh(); const s = SIM.emu.openLxShell(env, 'SRV-LNX', { user: 'root', tty: 'tty1' }); const x = c => text(s.exec(c));
  ['ulimit -n', 'time ls', 'trap ls EXIT', 'shopt -s nullglob', 'a=(1 2 3)', 'select x in a b; do echo $x; done'].forEach(c => ok(NOTE.test(x(c)) && !/command not found/.test(x(c)), 'bash : « ' + c + ' » → non gérée, jamais « command not found »'));
  ok(/^cd is a shell builtin$/m.test(x('type cd')) && x('which cd').trim() === '' && x('command -v cd').trim() === 'cd' && x('command -v ls').trim() === '/usr/bin/ls' && x('type ls').trim() === 'ls is /usr/bin/ls', 'type, which et command -v distinguent commande interne et programme');
  ok(/^a$/m.test(x('echo "(test)" > /tmp/p; echo a')) && x('echo {ok}').trim() === '{ok}' && !NOTE.test(x('[ -f /etc/passwd ] && echo oui')), 'parenthèses et accolades ailleurs qu’en tête : inchangées');
  const cmd = SIM.emu.openWinShell(env, 'PC-01', { mode: 'cmd', user: 'a.martin' }), ps = SIM.emu.openWinShell(env, 'PC-01', { mode: 'ps', user: 'a.martin' }); const c = l => text(cmd.exec(l)), p = l => text(ps.exec(l));
  ok(/IPv4/.test(c('ipconfig | find "IPv4"')) && /format de paramètre/.test(c('ipconfig | find IPv4')) && /format de paramètre/.test(c('find ipv4 c:\\x.txt')), 'cmd : find exige des guillemets');
  ok(/format de paramètre/.test(p('ipconfig | find "IPv4"')) && /IPv4/.test(p("ipconfig | find '\"IPv4\"'")) && /IPv4/.test(p('ipconfig | findstr IPv4')), 'PowerShell retire les guillemets : find "x" échoue, find \'"x"\' et findstr marchent');
  ok(/ouvrir Masque/.test(c('ipconfig | findstr IPv4 Masque')) && /incorrecte/.test(c('ipconfig | findstr')), 'findstr : un second mot est un nom de fichier');
}
console.log(fails ? fails + ' échec(s)' : '0 échec'); process.exit(fails ? 1 : 0);
