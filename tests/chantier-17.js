/* ============================================================================
   Chapitre 17 (parcours Sécurisation) : incidents de sécurité. Voir docs/CHANTIERS.md.
   Contrôles :
     A. isolation : aucun tirage d'origine ne sert le chapitre, le monde sain n'est pas touché ;
     B. campagne : ouverture, mise en place d'abord, examen ;
     C. moteur : DHCP snooping, option 82, inspection ARP, interception, LLMNR, services par GPO, rançongiciel, persistance ;
     D. mise en place jouée avec de VRAIES commandes, avec son piège (inspection ARP avant la table) ;
     E. chaque incident : symptôme lu au terminal, correction, clôture par la preuve ; faux remèdes et mauvais ordre reconnus ;
     F. terminaux : erreurs, droits, usages « non gérés », et aucune commande d'attaque.
   ============================================================================ */
'use strict';
const SIM = require('./load.js')(); const G = SIM.game, F = SIM.fault, C = SIM.camp, X = SIM.sec, L2 = SIM.l2sec, N = SIM.net, LX = SIM.lx;
let bad = 0, n = 0; const ok = (c, m, x) => { n++; if (!c) { bad++; console.log('  ✗ ' + m + (x === undefined ? '' : ' → ' + String(x).slice(0, 300))); } else if (process.env.V) console.log('  ✓ ' + m); };
const text = r => r.out.map(x => x.t).join('\n'); let now = 0;
const blank = () => ({ done: {}, skills: {}, badges: [], history: [], best: {} });
const SETUP = 'sec_mise_en_place', FAULTS = SIM.faults.filter(d => /^sec_/.test(d.id) && d.kind !== 'setup').map(d => d.id);
const DNSKEY = '"HKLM\\Software\\Policies\\Microsoft\\Windows NT\\DNSClient"';

/* ------------------------------------------------------------------ outils de jeu */
function play(id, o) {
  o = o || {}; const m = G.create(Object.assign({ seed: 's1', level: 'confirme', mode: 'free', faultId: id, clock: () => now, profile: blank() }, o)); m.check();
  const env = new SIM.emu.Env(m.W, { act: x => m.act(x) }), sh = {}; let ask = null;
  const take = (k, s, r) => { ask = r.ask ? Object.assign({ key: k }, r.ask) : null; if (r.push) sh[k] = Object.assign(r.push, { _up: s }); if (r.exit && s._up) sh[k] = s._up; m.check(); return text(r); };
  const ex = (k, mk, line) => { now += 4000; const s = sh[k] = sh[k] || mk(); s.ask = null; return take(k, s, s.exec(line)); };
  const win = (d, mode) => { const s = SIM.emu.openWinShell(env, d, { elevated: true, user: 'Administrateur' }); return mode === 'ps' ? s.exec('powershell').push : s; };
  const p = {
    m, W: m.W, env, st: () => m.parts[0].rt.status, ko: () => m.parts[0].rt.probes.filter(x => !x.ok).map(x => x.id + ' ' + x.why).join(' | '),
    closed: () => m.state === 'done' && m.result.kind === 'resolved' && m.result.total === 100, res: () => m.state + ' ' + p.st() + ' ' + p.ko() + ' ' + (m.result ? m.result.kind + ' ' + m.result.total : ''),
    ps: (d, l) => ex('ps' + d, () => win(d, 'ps'), l), cmd: (d, l) => ex('cmd' + d, () => win(d), l),
    lx: (d, l) => ex('lx' + d, () => SIM.emu.openLxShell(env, d, { user: 'tssr', tty: 'tty1' }), l),
    sudo: (d, l) => { const t = ex('lx' + d, () => SIM.emu.openLxShell(env, d, { user: 'tssr', tty: 'tty1' }), 'sudo ' + l); return ask && /\[sudo\]/.test(ask.prompt) ? p.ans('Tssr-2026!') : t; },
    ans: line => { now += 2000; const a = ask, s = sh[a.key]; s.ask = null; return take(a.key, s, a.cb(line)); }, asks: () => (ask ? ask.prompt : ''),
    ios: (d, l) => ex('ios' + d, () => { const s = SIM.emu.openIos(env, d); ['enable', 'Enable#2026'].forEach(x => s.exec(x)); return s; }, l),
    conf: (d, ls) => ['configure terminal'].concat(ls, 'end').map(l => p.ios(d, l)).join('\n'),
    /* SSH depuis PC-ADM : empreinte acceptée si elle est demandée, mot de passe tapé s'il est demandé ; la session est refermée */
    ssh: (to, pwd) => { let t = p.ps('PC-ADM', 'ssh ' + to); if (/continue connecting/.test(p.asks())) t += p.ans('yes'); if (/password:/.test(p.asks()) && pwd) t += p.ans(pwd); if (sh.psPC_x) t += ''; const s = sh['psPC-ADM']; if (s._up && s.kind !== 'cmd') { sh['psPC-ADM'] = s._up; } return t; },
    /* réglage fait à la souris dans l'éditeur de GPO ou dans pfSense (joué par tests/ui/chantier-17.js) */
    gui: f => { f(m.W); m.W.touch('gui'); m.check(); },
    wait: s => { now += s * 1000; SIM.sched.advance(m.W, s); m.W.touch('tick'); m.check(); }
  };
  return p;
}
const world = (id, combo) => { const W = SIM.buildHealthyWorld({ seed: 1 }); if (!id) { F.runSteps(W, SIM.WORLDS.ch17.steps, {}); return W; } const i = F.instantiate(SIM.faults.find(d => d.id === id), 7, combo); F.runSteps(W, i.inject); return W; };
const probe = (W, t, o) => SIM.probes[t](W, Object.assign({ t }, o));
const port = (W, sw, p) => W.dev[sw].ports[p];
const FA = x => 'FastEthernet0/' + x;

/* fausses manipulations comptées par le jeu : seules celles que le test joue exprès (motif `dumb`) sont admises */
const done = (p, id, dumb) => { ok(p.closed(), id + ' : close à 100', p.res()); const w = p.m.trace.filter(e => /detour|regress/.test(e.cls) && !(dumb && dumb.test(e.text))); ok(!w.length, id + ' : aucune étape utile comptée comme fausse manipulation', w.map(e => e.cls + ' ' + e.dev + ' ' + e.text).join(' ; ')); };

/* réglages lus comme sur une vraie Debian : fichiers de sshd_config.d, démarrage du réseau */
{
  const W = world(), d = W.dev['SRV-WEB'], put = (f, t) => LX.write(W, d, f, t, { m: '0644', o: 'root', g: 'root' }), pwd = () => LX.parseSshd(d).passwordAuth; const main = LX.readFile(d, '/etc/ssh/sshd_config');
  put('/etc/ssh/sshd_config.d/10-cle.conf', 'PasswordAuthentication yes\n'); ok(pwd(), 'sshd : un fichier de sshd_config.d, lu en premier, l’emporte sur sshd_config'); put('/etc/ssh/sshd_config.d/10-cle.txt', 'PasswordAuthentication no\n'); ok(pwd(), 'sshd : seuls les .conf sont lus');
  put('/etc/ssh/sshd_config.d/10-cle.conf', 'Oups 1\n'); ok(/sshd_config\.d\/10-cle\.conf: line 1: Bad configuration option: Oups/.test(LX.parseSshd(d).errors[0].msg), 'sshd -t nomme le fichier fautif');
  LX.rm(d, '/etc/ssh/sshd_config.d/10-cle.conf'); put('/etc/ssh/sshd_config', main + 'Match User tech\n  PasswordAuthentication yes\n'); ok(!pwd(), 'sshd : un bloc Match ne change pas la règle générale');
  const V = world('sec_dmz_contournee'), w = V.dev['SRV-WEB']; V.clock.elapsed = 60; w.ifaces.eth1.adminDown = true; SIM.steps.reboot(V, { dev: 'SRV-WEB' }); ok(!w.ifaces.eth1.adminDown, 'redémarrage : une carte « auto » remonte');
  LX.write(V, w, '/etc/network/interfaces', SIM.WEB_IFACES, { m: '0644', o: 'root', g: 'root' }); SIM.steps.reboot(V, { dev: 'SRV-WEB' }); ok(w.ifaces.eth1.adminDown && !w.ifaces.eth1.ip && w.ifaces.eth0.gw === '10.10.50.1', 'redémarrage : une carte retirée du fichier reste éteinte, sans adresse');
}

/* ------------------------------------------------------------------ A. isolation */
console.log('== A. isolation du chapitre 17');
{
  const all = SIM.faults.filter(d => /^sec_/.test(d.id));
  ok(all.length === 13 && all.every(d => d.track === 'securisation'), 'treize missions, toutes du parcours « securisation »');
  ok(FAULTS.length === 12 && all.filter(d => d.kind !== 'setup').every(d => d.base === 'ch17'), 'une mise en place, douze incidents sur le monde de référence ch17');
  ok(all.every(d => d.origin === 'vécue' || d.origin === 'classique') && all.filter(d => d.origin === 'vécue').length === 4, 'chaque mission dit si elle est vécue (4) ou classique');
  const lv = FAULTS.map(id => SIM.faults.find(d => d.id === id).level); ok(lv.join() === lv.slice().sort((a, b) => a - b).join() && lv[0] === 1 && lv[11] === 4, 'les incidents montent d’échelon : ' + lv.join());
  ok(all.every(d => d.hints.length === 3 && d.traps.length && d.optimal.length), 'trois indices, des pièges et un chemin par mission');
  let leaked = 0; for (let l = 1; l <= 4; l++) for (let s = 0; s < 150; s++) if (/^sec_/.test(G.pick(l, 'a' + s, blank(), {}).id)) leaked++;
  ok(leaked === 0 && F.bundleCandidates().every(d => !/^sec_/.test(d.id)), 'aucun tirage d’origine ne sert le chapitre 17');
  const W = SIM.buildHealthyWorld({ seed: 1 });
  ok(!X.intruders(W).length && !L2.any(W, 'snoop') && !L2.any(W, 'dai') && Object.keys(W.dev).every(k => !W.dev[k].malware && !W.dev[k].implant && !W.dev[k].sysfiles), 'monde sain : ni intrus, ni protection de couche 2, ni logiciel malveillant');
}

/* ------------------------------------------------------------------ B. campagne */
console.log('== B. campagne : ouverture, mise en place d’abord, examen');
{
  const p = G.cleanProfile(null), prev = C.ext().map(c => c.n).filter(x => x < 17); for (let i = 1; i <= C.last(); i++) p.camp.exams[i] = 80;
  ok(!C.chapterState(p, 17).unlocked, 'chapitres ' + prev.join(', ') + ' à faire : le chapitre 17 reste verrouillé');
  prev.forEach(x => { p.camp.exams[x] = 80; }); const s = C.chapterState(p, 17); ok(s.unlocked && s.setup === SETUP && !s.setupDone && !s.examReady && s.pool === 12 && s.need === 7, 'chapitre 17 ouvert : mise en place à faire, 12 incidents, 7 à valider');
  ok(C.next(p, 17, 'a').faultId === SETUP, 'premier ticket : la mise en place'); p.camp.ok[SETUP] = 100; ok(FAULTS.indexOf(C.next(p, 17, 'b').faultId) >= 0, 'ensuite, un incident du chapitre');
  FAULTS.slice(0, 6).forEach(id => { p.camp.ok[id] = 90; }); ok(!C.chapterState(p, 17).examReady, '6 incidents : examen encore fermé'); p.camp.ok[FAULTS[6]] = 90; ok(C.chapterState(p, 17).examReady, '7 incidents : l’examen s’ouvre');
}

/* ------------------------------------------------------------------ C. moteur */
console.log('== C. moteur : couche 2, interception, LLMNR, services, chiffrement, persistance');
{
  let W = world(); const sw = W.dev['SW-T2'];
  ok(probe(W, 'sec.dhcp', { from: ['PC-01', 'PC-02'], server: '10.10.10.10' }).ok && L2.bindings(W, sw).length === 1 && L2.bindings(W, sw)[0].port === FA(2), 'monde de référence : bail noté dans la table, sur le bon port ; PC-02 passe par un lien approuvé');
  ok(N.ping(W, 'PC-01', '10.10.10.10').ok && N.ping(W, 'PC-02', '10.10.20.250').ok, 'les postes et l’imprimante communiquent');
  sw._rt.snoopBind = {}; ok(!N.ping(W, 'PC-01', '10.10.10.10').ok, 'table vide : l’inspection ARP coupe PC-01'); ok(N.ping(W, 'PC-02', '10.10.10.10').ok, 'PC-02 arrive par un port approuvé : il n’est pas inspecté ici');
  F.runSteps(W, [{ do: 'renew', dev: 'PC-01' }]); ok(N.ping(W, 'PC-01', '10.10.10.10').ok, 'un nouveau bail remplit la table et rend le réseau');
  sw.srcBind = [{ mac: W.dev['PC-01'].ifaces.Ethernet0.mac, vlan: 20, ip: '10.10.20.50', port: FA(2) }]; sw._rt.snoopBind = {}; ok(N.ping(W, 'PC-01', '10.10.10.10').ok, 'liaison statique « ip source binding » : acceptée');
  sw.srcBind[0].ip = '10.10.20.51'; ok(!N.ping(W, 'PC-01', '10.10.10.10').ok, 'liaison statique avec une autre adresse : refusée');
  W = world(); W.dev['SW-T2'].snoop.opt82 = true; ok(N.dhcpDiscover(W, 'PC-01', 'Ethernet0').none, 'option 82 ajoutée : le relais jette la demande'); W.dev['SW-T1'].relayTrustAll = true; ok(!N.dhcpDiscover(W, 'PC-01', 'Ethernet0').none, '« ip dhcp relay information trust-all » sur le relais : la demande passe');
  W = world(); port(W, 'SW-T2', 'GigabitEthernet0/1').snoopTrust = false; ok(N.dhcpDiscover(W, 'PC-01', 'Ethernet0').none && N.dhcpDiscover(W, 'PC-02', 'Ethernet0').none, 'lien vers le serveur non approuvé : aucune réponse');
  /* serveur pirate, avec et sans protection */
  W = world('sec_dhcp_pirate'); ok(N.dhcpDiscover(W, 'PC-02', 'Ethernet0').serverIp === '192.168.1.1', 'sans snooping : la box répond la première, même au poste de l’autre commutateur');
  W.dev['SW-T2'].snoop.on = true; ok(N.dhcpDiscover(W, 'PC-01', 'Ethernet0').serverIp === '10.10.10.10', 'snooping rétabli, box encore branchée : ses offres sont jetées'); ok(!probe(W, 'sec.contained', {}).ok, 'mais elle est toujours sur le réseau : pas « isolée »');
  /* interception */
  W = world('sec_arp'); ok(X.mitm(W, 'PC-ADM', '10.10.10.30') && !X.mitm(W, 'PC-01', '10.10.10.30') && !X.mitm(W, 'PC-ADM', '10.10.30.2'), 'l’intrus intercepte ce qui passe par la passerelle, dans son VLAN seulement');
  ok(!probe(W, 'sec.pwdsafe', {}).ok, 'le mot de passe de tech est connu de l’intrus'); port(W, 'SW-T2', FA(11)).vlan = 1; ok(!X.mitm(W, 'PC-ADM', '10.10.10.30') && probe(W, 'sec.contained', {}).ok, 'port sorti du VLAN 30 : plus d’interception');
  /* sondes : une sonde nommée par le jeu ne doit pas chercher un intrus qui porte son numéro */
  W = world('sec_llmnr'); ok(!probe(W, 'sec.contained', { id: 'p1' }).ok && !probe(W, 'sec.pwdsafe', { id: 'p2' }).ok, 'les sondes voient l’intrus quel que soit leur identifiant');
  ok(N.resolve(W, 'PC-01', 'srv-fich', { noCache: true }).ip === '10.10.20.77' && !N.resolve(W, 'PC-01', 'srv-fich.toulouse.local', { noCache: true }).ok && !N.resolve(W, 'PC-ADM', 'srv-fich', { noCache: true }).ok, 'LLMNR : nom court seulement, et dans le même réseau seulement');
  ok(N.resolve(W, 'PC-01', 'srv-fic', { noCache: true }).ip === '10.10.10.20', 'un nom que le DNS connaît ne passe jamais par LLMNR');
  /* rançongiciel */
  W = world('sec_rancon'); const srv = W.dev['SRV-FIC'], enc = () => X.filesIn(srv, 'D:\\Partages\\Commun').filter(f => /verrouille$/.test(f)).length; const A = W.dev['SRV-DC1'].win.ad.users.find(u => u.sam === 'a.martin');
  ok(enc() === 0, 'au départ, Commun est intact'); SIM.sched.advance(W, 260); ok(enc() === 1, 'quatre minutes plus tard, un fichier chiffré'); A.enabled = false; SIM.sched.advance(W, 260); ok(enc() === 2, 'compte désactivé, session ouverte : le chiffrement continue');
  W.dev['PC-01'].malware.session = false; ok(probe(W, 'sec.ransom', { dev: 'PC-01' }).ok, 'session fermée ET compte désactivé : arrêté'); A.enabled = true; SIM.sched.advance(W, 1); ok(!probe(W, 'sec.ransom', { dev: 'PC-01' }).ok, 'session fermée mais compte actif : elle se rouvre');
  ok(X.filesIn(srv, 'E:\\Sauvegardes').every(f => !/verrouille$/.test(f)), 'la sauvegarde n’est pas touchée : le disque E: n’est pas partagé');
  /* persistance */
  W = world('sec_web_persistance'); const web = W.dev['SRV-WEB']; X.userDel(W, web, 'websync'); ok(!LX.user(web, 'websync'), 'compte supprimé'); SIM.sched.advance(W, 330); ok(!!LX.user(web, 'websync') && LX.groupsOf(web, 'websync').indexOf('sudo') >= 0, 'cinq minutes plus tard, il est revenu, dans sudo');
  LX.rm(web, '/usr/local/sbin/apt-compat'); X.userDel(W, web, 'websync'); SIM.sched.advance(W, 400); ok(!LX.user(web, 'websync'), 'script supprimé : la tâche seule ne recrée plus rien');
}

/* ------------------------------------------------------------------ D. mise en place */
console.log('== D. mise en place jouée avec de vraies commandes');
{
  const p = play(SETUP), dc = l => p.ps('SRV-DC1', l); ok(p.st() === 'active', 'au départ, tout est à faire');
  dc('New-GPO -Name GPO_Sans_LLMNR'); dc('New-GPLink -Name GPO_Sans_LLMNR -Target "OU=Postes,DC=toulouse,DC=local"'); dc('Set-GPRegistryValue -Name GPO_Sans_LLMNR -Key ' + DNSKEY + ' -ValueName EnableMulticast -Type DWord -Value 0');
  dc('New-GPO -Name GPO_DC_Sans_Spouleur'); dc('New-GPLink -Name GPO_DC_Sans_Spouleur -Target "OU=Domain Controllers,DC=toulouse,DC=local"');
  p.gui(W => W.dev['SRV-DC1'].win.ad.gpos.find(g => g.name === 'GPO_DC_Sans_Spouleur').settings.push({ scope: 'computer', id: 'svc.Spooler', value: 'disabled' })); ['PC-01', 'PC-02', 'PC-ADM', 'SRV-DC1'].forEach(d => p.ps(d, 'gpupdate /force'));
  ok(/STOPPED/.test(p.cmd('SRV-DC1', 'sc query Spooler')) && /RUNNING/.test(p.cmd('PC-01', 'sc query Spooler')), 'Spouleur arrêté sur le contrôleur, pas sur les postes');
  p.conf('SW-T2', ['ip dhcp snooping', 'ip dhcp snooping vlan 20', 'no ip dhcp snooping information option', 'interface range g0/1 - 2', 'ip dhcp snooping trust', 'ip arp inspection trust', 'exit', 'ip arp inspection vlan 20']);
  ok(/Impossible de joindre/.test(p.cmd('PC-01', 'ping 10.10.10.10')), 'piège : inspection ARP avant le bail, PC-01 est coupé'); p.wait(65); ok(/DHCP_SNOOPING_DENY: 1 Invalid ARPs \(Req\) on Fa0\/2, vlan 20/.test(p.ios('SW-T2', 'show logging')), 'le commutateur l’écrit dans son journal');
  p.cmd('PC-01', 'ipconfig /renew'); ok(/TTL=127/.test(p.cmd('PC-01', 'ping 10.10.10.10')), 'ipconfig /renew : PC-01 revient'); ok(/FastEthernet0\/2/.test(p.ios('SW-T2', 'show ip dhcp snooping binding')), 'la table des liaisons contient PC-01');
  ok(/Can not have both a user password and a user secret/.test(p.conf('SW-T2', ['username admin privilege 15 secret Cisco#2026'])), 'IOS refuse un « secret » tant que le « password » existe'); p.conf('SW-T2', ['no username admin', 'username admin privilege 15 secret Cisco#2026']); p.ios('SW-T2', 'write memory'); ok(/secret 5/.test(p.ios('SW-T2', 'show running-config | include username')), 'compte admin en « secret »');
  p.sudo('SRV-WEB', 'sed -i "s/^PasswordAuthentication yes/PasswordAuthentication no/" /etc/ssh/sshd_config'); p.sudo('SRV-WEB', 'systemctl restart ssh'); ok(p.st() === 'fixed', 'tout est fait, reste à prouver', p.res());
  p.ios('SW-T2', 'show ip dhcp snooping binding'); p.cmd('SRV-DC1', 'sc query Spooler'); ok(p.m.state === 'running', 'deux preuves sur trois : pas encore clos'); p.ssh('tssr@10.10.50.10'); done(p, 'mise en place, troisième preuve', /arp inspection vlan 20/);
}

/* ------------------------------------------------------------------ E. incidents */
console.log('== E. incidents joués au terminal');
const SHUT = i => ['interface ' + i, 'shutdown'];
{ /* partage E */
  let p = play('sec_partage_e'); ok(/^E\s+E:\\/m.test(p.cmd('SRV-FIC', 'net share')), 'net share montre le partage E'); ok(p.st() === 'active', 'regarder ne répare rien'); p.ps('SRV-FIC', 'Remove-SmbShare -Name E -Force'); ok(p.st() === 'fixed', 'partage retiré'); p.ps('SRV-FIC', 'Get-SmbShare'); done(p, 'sec_partage_e');
}
{ /* spouleur */
  let p = play('sec_spouleur'); ok(!/GPO_DC_Sans_Spouleur/.test(p.cmd('SRV-DC1', 'gpresult /r')), 'la GPO n’arrive pas sur le contrôleur'); p.cmd('SRV-DC1', 'gpupdate /force'); ok(p.st() === 'active', 'gpupdate seul ne change rien');
  p.ps('SRV-DC1', 'New-GPLink -Name GPO_DC_Sans_Spouleur -Target "OU=Domain Controllers,DC=toulouse,DC=local"'); p.cmd('SRV-DC1', 'gpupdate /force'); p.ps('SRV-DC1', 'Get-Service Spooler'); done(p, 'sec_spouleur', /gpupdate/);
  p = play('sec_spouleur'); p.ps('SRV-DC1', 'Stop-Service Spooler'); p.ps('SRV-DC1', 'Set-Service Spooler -StartupType Disabled'); p.cmd('SRV-DC1', 'sc query Spooler'); ok(p.st() === 'workaround' && p.m.state === 'running', 'service arrêté à la main : contournement', p.res());
}
{ /* type 7 */
  let p = play('sec_type7'); ok(/support privilege 15 password 7 /.test(p.ios('SW-T3', 'show running-config | include username')), 'le mot de passe est en type 7');
  p.conf('SW-T3', ['no username support', 'username support privilege 15 secret Supp0rt-2024']); ok(p.st() === 'active', 'même mot de passe en « secret » : toujours divulgué'); p.conf('SW-T3', ['no username support', 'username support privilege 15 password Autre#Passe26']); ok(p.st() === 'workaround', 'nouveau mot de passe encore réversible : contournement', p.res());
  p.conf('SW-T3', ['no username support', 'username support privilege 15 secret Autre#Passe26']); p.ssh('support@10.10.30.3', 'Autre#Passe26'); done(p, 'sec_type7');
}
{ /* SSH exposé */
  let p = play('sec_ssh_expose'); const j = p.sudo('SRV-WEB', 'journalctl -u ssh'); ok(/Failed password for invalid user oracle/.test(j) && !/Accepted .* from (203|192)\./.test(j), 'des échecs venus d’Internet, aucun succès');
  p.gui(W => { W.dev['pfsense-tls'].nat.portfwd.find(r => r.tport === '22').dport = '2222'; }); ok(p.st() === 'active', 'port public changé : toujours publié', p.res()); p.gui(W => { const N0 = W.dev['pfsense-tls'].nat; N0.portfwd = N0.portfwd.filter(r => r.tport !== '22'); }); ok(p.st() === 'workaround', 'redirection retirée seule : contournement', p.res());
  p.sudo('SRV-WEB', 'ufw delete allow 22/tcp'); p.sudo('SRV-WEB', 'sed -i "s/^PasswordAuthentication yes/PasswordAuthentication no/" /etc/ssh/sshd_config'); ok(p.st() === 'workaround', 'sshd_config modifié sans redémarrer ssh : pas encore réparé', p.res());
  p.sudo('SRV-WEB', 'systemctl restart ssh'); p.ssh('tssr@10.10.50.10'); done(p, 'sec_ssh_expose');
}
{ /* snooping cassé, deux variantes */
  const seen = {}; for (const seed of ['s1', 's2', 's3', 's4', 's5', 's6']) {
    const p = play('sec_snooping_casse', { seed }); const t = p.ios('SW-T2', 'show ip dhcp snooping'); const v = /option 82 is enabled/.test(t) ? 'option82' : 'approuvé'; if (seen[v]) continue; seen[v] = 1; ok(/169\.254\./.test(p.cmd('PC-01', 'ipconfig')) && /169\.254\./.test(p.cmd('PC-02', 'ipconfig')) === (v === 'approuvé') && /RH, sur PC-02, (n’a aucun souci|a la même chose)/.exec(p.m.fault.ticket.body)[1] === (v === 'approuvé' ? 'a la même chose' : 'n’a aucun souci'), v + ' : adresses au départ conformes au ticket'); ok(/contacter votre serveur DHCP/.test(p.cmd('PC-01', 'ipconfig /renew')), v + ' : aucune réponse DHCP');
    if (v === 'option82') p.conf('SW-T2', ['no ip dhcp snooping information option']); else p.conf('SW-T2', ['interface g0/1', 'ip dhcp snooping trust']); p.cmd('PC-02', 'ipconfig /renew'); p.cmd('PC-01', 'ipconfig /renew'); done(p, 'sec_snooping_casse (' + v + ')');
  }
  ok(Object.keys(seen).length === 2, 'les deux variantes ont été jouées');
  const p = play('sec_snooping_casse'); p.conf('SW-T2', ['no ip dhcp snooping', 'no ip arp inspection vlan 20']); ['PC-01', 'PC-02'].forEach(d => p.cmd(d, 'ipconfig /renew')); ok(p.st() === 'workaround', 'protection coupée : contournement', p.res());
}
{ /* DHCP pirate */
  let p = play('sec_dhcp_pirate'); ok(/Serveur DHCP[ .:]+192\.168\.1\.1/.test(p.cmd('PC-01', 'ipconfig /all')), 'mauvais serveur DHCP'); p.cmd('PC-01', 'ping 192.168.1.1'); ok(/192\.168\.1\.1\s+b0-be-76-3a-51-0c/.test(p.cmd('PC-01', 'arp -a')), 'son adresse MAC'); ok(/b0be\.763a\.510c\s+DYNAMIC\s+Fa0\/3/.test(p.ios('SW-T2', 'show mac address-table')), 'son port');
  p.conf('SW-T2', SHUT('fa0/3')); ['PC-01', 'PC-02'].forEach(d => p.cmd(d, 'ipconfig /renew')); ok(p.st() === 'workaround', 'port fermé, protection absente : contournement', p.res());
  p.conf('SW-T2', ['ip dhcp snooping']); p.cmd('PC-01', 'ipconfig /renew'); p.conf('SW-T2', ['ip arp inspection vlan 20']); p.ios('SW-T2', 'show ip dhcp snooping binding'); done(p, 'sec_dhcp_pirate');
}
{ /* DMZ contournée */
  let p = play('sec_dmz_contournee'); ok(/default via 198\.51\.100\.129 dev eth1/.test(p.lx('SRV-WEB', 'ip route')) && /10\.0\.0\.0\/8 via 10\.10\.50\.1 dev eth0/.test(p.lx('SRV-WEB', 'ip route')), 'ip route : la passerelle par défaut est sur eth1');
  ok(/TcpTestSucceeded : False/.test(p.ps('PCEXT', 'Test-NetConnection 198.51.100.2 -Port 443')) && /TcpTestSucceeded : True/.test(p.ps('PCEXT', 'Test-NetConnection 198.51.100.130 -Port 443')), 'le site officiel est muet, l’entrée directe répond');
  const FIXGW = 'sed -i "s#up ip route add 10.0.0.0/8 via 10.10.50.1#gateway 10.10.50.1#" /etc/network/interfaces', CUT = 'sed -i "/acces direct/,\\$d" /etc/network/interfaces';
  p.sudo('SRV-WEB', 'ifdown eth1'); p.sudo('SRV-WEB', FIXGW); p.sudo('SRV-WEB', 'systemctl restart networking'); ok(!p.W.dev['SRV-WEB'].ifaces.eth1.adminDown && p.st() === 'active', 'eth1 coupée mais encore « auto » dans le fichier : elle remonte au redémarrage du réseau', p.res()); p.sudo('SRV-WEB', 'ifdown eth1'); ok(p.st() === 'workaround', 'coupée à la main : contournement', p.res()); p.sudo('SRV-WEB', CUT); p.ps('PCEXT', 'Test-NetConnection 198.51.100.2 -Port 443'); done(p, 'sec_dmz_contournee');
  p = play('sec_dmz_contournee'); p.sudo('SRV-WEB', FIXGW); p.sudo('SRV-WEB', CUT); ok(/unknown interface eth1/.test(p.sudo('SRV-WEB', 'ifdown eth1')), 'piège : retirée du fichier avant d’être coupée, ifdown ne la connaît plus'); p.sudo('SRV-WEB', 'ip link set eth1 down'); p.sudo('SRV-WEB', 'systemctl restart networking'); ok(p.st() === 'fixed', '« ip link set eth1 down » rattrape', p.res());
}
for (const c of [['ip dhcp relay information trust-all'], ['interface vlan 20', 'ip dhcp relay information trusted']]) {   // l'autre remède de Cisco : le relais accepte l'option 82
  const p = play('sec_snooping_casse', { seed: 's3' }); ok(p.W.dev['SW-T2'].snoop.opt82 !== false, 'graine s3 : variante option 82'); p.conf('SW-T1', c); ['PC-01', 'PC-02'].forEach(d => p.cmd(d, 'ipconfig /renew')); p.ios('SW-T2', 'show ip dhcp snooping binding'); done(p, 'sec_snooping_casse');
}
{ /* deux portes fermées autrement : redirection désactivée, réglage sshd dans sshd_config.d ; compte supprimé par PowerShell */
  let p = play('sec_ssh_expose'); p.gui(W => Object.values(W.dev).forEach(d => ((d.nat && d.nat.portfwd) || []).filter(x => /vendredi/.test(x.descr)).forEach(x => { x.disabled = true; }))); p.sudo('SRV-WEB', 'ufw delete allow 22/tcp');
  p.lx('SRV-WEB', "echo 'PasswordAuthentication no' | sudo tee /etc/ssh/sshd_config.d/10-cle.conf"); p.sudo('SRV-WEB', 'systemctl restart ssh'); p.ssh('tssr@10.10.50.10'); done(p, 'sec_ssh_expose');
  p = play('sec_utilman'); p.ps('PC-02', 'sfc /scannow'); p.ps('PC-02', 'Remove-LocalUser -Name Admin'); p.ps('PC-02', 'sfc /verifyonly'); done(p, 'sec_utilman');
}
{ /* utilman */
  let p = play('sec_utilman'); ok(/Admin/.test(p.cmd('PC-02', 'net localgroup Administrateurs')), 'Admin est administrateur local'); const h = f => (/SHA256\s+(\S+)/.exec(p.ps('PC-02', 'Get-FileHash C:\\Windows\\System32\\' + f)) || [])[1]; ok(h('utilman.exe') === h('cmd.exe') && h('utilman.exe') !== h('utilman.bak'), 'utilman.exe est une copie de cmd.exe');
  ok(/Accès refusé/.test(p.cmd('PC-02', 'copy C:\\Windows\\System32\\utilman.bak C:\\Windows\\System32\\utilman.exe')), 'copie à la main refusée'); p.cmd('PC-02', 'net user Admin /delete'); ok(p.st() === 'workaround', 'compte supprimé seul : contournement'); ok(!/Admin\s/.test(p.cmd('PC-02', 'net user').replace(/Administrateur/g, '')), 'le compte a vraiment disparu');
  ok(/a pu les réparer/.test(p.cmd('PC-02', 'sfc /scannow')) && h('utilman.exe') !== h('cmd.exe'), 'sfc remet le fichier d’origine'); done(p, 'sec_utilman');
}
{ /* LLMNR */
  let p = play('sec_llmnr'); ok(/Réponse de 10\.10\.20\.77/.test(p.cmd('PC-01', 'ping srv-fich')) && /Non-existent domain/.test(p.cmd('PC-01', 'nslookup srv-fich')), 'ping répond, le DNS dit non'); ok(SIM.ad.shareAccess(p.W, 'PC-01', '\\\\SRV-FICH\\Compta', 'read').code === 'fakesrv' && /53|réseau|refus/i.test(p.cmd('PC-01', 'net view \\\\SRV-FICH')), 'le faux serveur réclame un mot de passe, aucune erreur du jeu');
  { const q = play('sec_llmnr'), D = q.W.d('PC-02'); ok(!X.fakeLogon(q.W, 'INTRUS', D, 'b.durand', 'faux') && X.fakeLogon(q.W, 'INTRUS', D, 'TOULOUSE\\b.durand', 'Ress0urces!') && q.W.d('INTRUS').loot.some(x => x.need && x.sam === 'b.durand'), 'un vrai mot de passe tapé dans la fausse fenêtre est à changer aussi'); }
  ok(/Value\s+: 1/.test(p.ps('SRV-DC1', 'Get-GPRegistryValue -Name GPO_Sans_LLMNR -Key ' + DNSKEY)), 'la GPO autorise la multidiffusion');
  p.conf('SW-T3', SHUT('fa0/3')); ok(p.st() === 'active', 'port fermé : le mot de passe reste connu', p.res()); p.ps('SRV-DC1', 'Set-ADAccountPassword a.martin -Reset -NewPassword (ConvertTo-SecureString "Compta#2027!" -AsPlainText -Force)'); ok(p.st() === 'workaround', 'LLMNR toujours actif : contournement', p.res());
  p.ps('SRV-DC1', 'Set-GPRegistryValue -Name GPO_Sans_LLMNR -Key ' + DNSKEY + ' -ValueName EnableMulticast -Type DWord -Value 0'); ok(p.st() === 'workaround', 'GPO corrigée, pas encore appliquée'); ['PC-01', 'PC-02', 'PC-ADM'].forEach(d => p.cmd(d, 'gpupdate /force')); ok(p.st() === 'fixed', 'appliquée partout', p.res()); ok(/pas pu trouver l’hôte/.test(p.cmd('PC-01', 'ping srv-fich')), 'le nom n’est plus trouvé'); done(p, 'sec_llmnr');
}
{ /* ARP et SSH */
  let p = play('sec_arp'); const a = p.cmd('PC-ADM', 'arp -a'); ok(/10\.10\.30\.1 +08-00-27-9d-4e-71/.test(a) && /10\.10\.30\.77 +08-00-27-9d-4e-71/.test(a), 'deux adresses IP, une seule adresse MAC'); ok(/0800\.279d\.4e71\s+DYNAMIC\s+Fa0\/11/.test(p.ios('SW-T2', 'show mac address-table')), 'port trouvé');
  const chg = pw => { p.sudo('SRV-LNX', 'passwd tech'); p.ans(pw); return p.ans(pw); };
  ok(/updated successfully/.test(chg('Pendant#26')), 'mot de passe changé sur la console'); ok(p.st() === 'active' && !/connu/.test(p.ko()), 'à la console, l’intrus ne l’a pas lu'); p.ssh('tech@10.10.10.30', 'Pendant#26'); ok(/mot de passe de tech connu/.test(p.ko()), 'mais s’en servir pendant l’écoute le donne', p.ko());
  p.conf('SW-T2', SHUT('fa0/11')); chg('Apres#Incident26'); ok(p.st() === 'fixed', 'isolé puis changé', p.res()); ok(/HOST IDENTIFICATION HAS CHANGED[\s\S]*Host key verification failed/.test(p.ssh('tech@10.10.10.30')) && p.m.state === 'running', 'la vraie clé déclenche l’alerte : c’est l’ancienne qui était fausse');
  const fp = /SHA256:\S+/.exec(p.lx('SRV-LNX', 'ssh-keygen -l -f /etc/ssh/ssh_host_ed25519_key.pub'))[0]; ok(/updated/.test(p.ps('PC-ADM', 'ssh-keygen -R 10.10.10.30')), 'ssh-keygen -R oublie la fausse'); const t = p.ssh('tech@10.10.10.30', 'Apres#Incident26'); ok(t.indexOf(fp) >= 0, 'empreinte présentée = empreinte lue sur la console', t); done(p, 'sec_arp', /ssh tech/);
}
{ /* rançongiciel */
  let p = play('sec_rancon'); const day = X.dayTag(p.W, 1); ok(/10\.10\.20\.50\s+TOULOUSE\\a\.martin/.test(p.ps('SRV-FIC', 'Get-SmbOpenFile')), 'Get-SmbOpenFile donne le poste et le compte');
  const rest = () => ['Compta', 'Commun'].map(x => p.cmd('SRV-FIC', 'robocopy E:\\Sauvegardes\\' + day + '\\' + x + ' D:\\Partages\\' + x + ' /MIR')).join('\n');
  rest(); p.wait(300); ok(p.st() === 'active' && /chiffré/.test(p.ko()), 'restaurer avant de contenir : tout recommence', p.ko()); p.ps('SRV-DC1', 'Disable-ADAccount a.martin'); ok(/continue/.test(p.ko()), 'compte seul : la session ouverte continue', p.ko());
  p.conf('SW-T2', SHUT('fa0/2')); rest(); ok(p.st() === 'fixed', 'poste isolé, compte coupé, fichiers restaurés', p.res()); p.cmd('PC-02', 'net use \\\\SRV-FIC\\Commun'); done(p, 'sec_rancon', /robocopy/);
  /* restauration sans /MIR : les fichiers chiffrés restent, à effacer ensuite ; dir sur le partage vaut preuve */
  p = play('sec_rancon'); p.conf('SW-T2', SHUT('fa0/2')); p.ps('SRV-DC1', 'Disable-ADAccount a.martin'); ['Compta', 'Commun'].forEach(x => p.cmd('SRV-FIC', 'robocopy E:\\Sauvegardes\\' + day + '\\' + x + ' D:\\Partages\\' + x + ' /E'));
  ok(/fichier chiffré/.test(p.ko()), 'robocopy /E : les originaux reviennent, les fichiers chiffrés restent', p.ko()); ok(/Fichier supprimé - D:\\Partages\\Compta\\Factures\\/.test(p.cmd('SRV-FIC', 'del /s D:\\Partages\\*.verrouille')), 'del /s parcourt les sous-dossiers');
  ok(/message du rançongiciel/.test(p.ko()), 'le message du rançongiciel est nommé', p.ko()); p.ps('SRV-FIC', 'Get-ChildItem D:\\Partages -Recurse -Filter LISEZ-MOI* | Remove-Item'); p.cmd('PC-02', 'dir \\\\SRV-FIC\\Commun'); done(p, 'sec_rancon');
  p = play('sec_rancon'); p.ps('SRV-FIC', 'Close-SmbSession -ClientUserName *a.martin -Force'); p.wait(2); ok(/a\.martin/.test(p.ps('SRV-FIC', 'Get-SmbSession')), 'session fermée, compte actif : elle se rouvre'); p.conf('SW-T2', SHUT('fa0/2')); rest(); ok(p.st() === 'workaround', 'compte oublié : contournement', p.res());
}
{ /* persistance */
  let p = play('sec_web_persistance'); p.sudo('SRV-WEB', 'deluser --remove-home websync'); p.wait(330); ok(/websync/.test(p.lx('SRV-WEB', 'id websync')), 'le compte revient'); ok(/apt-compat/.test(p.sudo('SRV-WEB', 'journalctl -u cron')), 'le journal de cron montre la tâche');
  p.sudo('SRV-WEB', 'rm /etc/cron.d/apt-compat /usr/local/sbin/apt-compat'); p.sudo('SRV-WEB', 'userdel -r websync'); p.lx('SRV-WEB', 'sed -i "/sync@node7/d" /home/tssr/.ssh/authorized_keys'); p.wait(330); ok(p.st() === 'fixed', 'nettoyé, et rien ne revient', p.res()); p.ssh('tssr@10.10.50.10'); done(p, 'sec_web_persistance');
}

{ /* PC-02 : ce qu'un technicien tape pour comparer les deux fichiers, et l'invite Système de l'écran de connexion */
  const p = play('sec_utilman'), S32 = 'C:\\Windows\\System32\\'; const h = p.ps('PC-02', 'Get-FileHash ' + S32 + 'utilman.exe, ' + S32 + 'cmd.exe'), l = h.match(/[0-9A-F]{64}/g) || []; ok(l.length === 2 && l[0] === l[1], 'Get-FileHash accepte « a, b » : même empreinte', h);
  ok(/utilman\.exe/.test(p.cmd('PC-02', 'dir ' + S32 + 'util*')) && !/cmd\.exe/.test(p.cmd('PC-02', 'dir ' + S32 + 'util*')) && /utilman\.bak/.test(p.ps('PC-02', 'dir ' + S32 + 'util*')) && /Fichier introuvable/.test(p.cmd('PC-02', 'dir ' + S32 + 'rien*')), 'dir filtre les noms avec *');
  ok(/^Admin +True/m.test(p.ps('PC-02', 'Get-LocalUser')) && /Invité +False/.test(p.ps('PC-02', 'Get-LocalUser')), 'Get-LocalUser montre aussi les comptes intégrés', p.ps('PC-02', 'Get-LocalUser'));
  const sys = SIM.emu.openWinShell(p.env, 'PC-02', { mode: 'cmd', elevated: true, user: 'Système', system: true, cwd: 'C:\\Windows\\System32' }); ok(text(sys.exec('whoami')) === 'autorite nt\\système', 'invite ouverte par le bouton d’ergonomie : compte Système');
}

/* ------------------------------------------------------------------ F. terminaux */
console.log('== F. terminaux : erreurs, droits, limites dites');
{
  const p = play('sec_utilman'); const env = p.env, low = SIM.emu.openWinShell(env, 'PC-02', {}); ok(/administrateur/.test(text(low.exec('sfc /scannow'))), 'sfc sans droits : refusé'); ok(/non géré/i.test(p.cmd('PC-02', 'sfc /scanfile=C:\\x')), 'autre usage de sfc : dit non géré');
  ok(/Accès refusé/.test(text(low.exec('powershell').push.exec('Get-SmbSession'))), 'Get-SmbSession sans droits : refusé'); ok(/introuvable/.test(p.ps('PC-02', 'Remove-LocalUser -Name fantome -Confirm:$false')), 'compte local inconnu'); ok(/n’existe pas/.test(p.ps('PC-02', 'Get-FileHash C:\\rien.txt')), 'fichier inconnu');
  ok(/does not exist/.test(p.sudo('SRV-WEB', 'userdel fantome')) && /does not exist/.test(p.sudo('SRV-WEB', 'passwd fantome')), 'compte Linux inconnu'); ok(/may not view or modify/.test(p.lx('SRV-WEB', 'passwd root')), 'passwd d’un autre sans sudo : refusé'); p.sudo('SRV-WEB', 'passwd tssr'); p.ans('abcdef1'); ok(/do not match/.test(p.ans('autre')), 'deux saisies différentes : inchangé');
  { const s = SIM.emu.openLxShell(env, 'SRV-WEB', { user: 'tssr', tty: 'tty3' }); const F1 = '/etc/ssh/sshd_config', t = LX.readFile(p.W.dev['SRV-WEB'], F1);
    let r = s.exec('sudo nano ' + F1); if (r.ask) { const q = r.ask; s.ask = null; r = q.cb('Tssr-2026!'); } ok(!!r.edit && s.editorSave(F1, t + '# essai\n').ok && s.euser() === 'tssr', '« sudo nano » enregistre avec les droits de root, puis le shell redevient tssr');
    r = s.exec('nano ' + F1); ok(!!r.edit && !s.editorSave(F1, t).ok, '« nano » sans sudo : enregistrement refusé'); }
  ok(/not found in/.test(p.ps('PC-ADM', 'ssh-keygen -R 10.9.9.9')) && /non géré/i.test(p.ps('PC-ADM', 'ssh-keygen -t ed25519')), 'ssh-keygen : hôte inconnu, création de clé dite non gérée');
  const cmds = [].concat(Object.keys(SIM.emu.lx.cmds), Object.keys(SIM.emu.lx.sbin), Object.keys(SIM.emu.win.cmds)); ok(!cmds.some(c => /^(arpspoof|ettercap|bettercap|responder|hydra|john|hashcat|nmap|mimikatz)$/.test(c)), 'aucun outil d’attaque n’est jouable');
  ok(!/arpspoof|ettercap|bettercap|responder|mimikatz|hashcat/i.test(JSON.stringify(SIM.faults.filter(d => /^sec_/.test(d.id)))), 'aucun outil d’attaque n’est nommé dans le contenu');
}
console.log(n + ' vérifications, ' + bad + ' échec(s)'); process.exit(bad ? 1 : 0);
