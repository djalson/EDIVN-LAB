/* ============================================================================
   Chapitre 12 : deux contrôleurs de domaine. Voir docs/CHANTIERS.md.
   Contrôles :
     A. isolation : SRV-DC3 n'existe que dans le monde du chapitre, aucun tirage d'origine ne sert une panne dc_* ;
     B. campagne : ouverture après l'examen 11, mise en place d'abord, le chapitre 13 attend l'examen du 12, périmètre affiché ;
     C. moteur : réplication sens par sens, délais, KCC, codes d'erreur, choix du contrôleur, PDC, journaux non répliqués ;
     D. mission de mise en place, jouée avec de VRAIES commandes ; neutralisations (un seul sens, option 006 oubliée, un seul test croisé) ;
     E. chaque panne : symptôme lu au terminal, correction au terminal, clôture, contournements reconnus ;
     F. terminaux : promotion refusée, commandes réelles non gérées, monde d'origine inchangé.
   ============================================================================ */
'use strict';
const SIM = require('./load.js')(); const G = SIM.game, F = SIM.fault, C = SIM.camp, AD = SIM.ad, R = SIM.adRepl, N = SIM.net;
let bad = 0, n = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('  ✗ ' + m); } else if (process.env.V) console.log('  ✓ ' + m); };
const text = r => r.out.map(x => x.t).join('\n');
/* node tests/chantier-12.js C E : ne joue que ces parties */
const ONLY = process.argv.slice(2); const want = x => !ONLY.length || ONLY.indexOf(x) >= 0;
let now = 0; const clock = () => now;
const blank = () => ({ done: {}, skills: {}, badges: [], history: [], best: {} });
const D1 = 'SRV-DC1', D3 = 'SRV-DC3', IP1 = '10.10.10.10', IP3 = '10.10.10.11', DOM = 'toulouse.local';
const FAULTS = ['dc_journal', 'dc_option006', 'dc_parefeu', 'dc_sens_unique', 'dc_dns_public', 'dc_heure'];
const ALLF = ['dc_mise_en_place'].concat(FAULTS);
const isDc = d => /^dc_/.test(d.id);

/* ------------------------------------------------------------------ outils de jeu */
function mkPlay(m) {
  const env = new SIM.emu.Env(m.W, { act: x => m.act(x) }); const shells = {};
  const ps = dev => shells[dev] || (shells[dev] = SIM.emu.openWinShell(env, dev, { elevated: true, user: 'Administrateur' }).exec('powershell').push);
  /* une ligne, puis les réponses aux invites */
  const run = (dev, line, ...answers) => { now += 4000; const sh = typeof dev === 'string' ? ps(dev) : dev; let r = sh.exec(line); let o = text(r); answers.forEach(a => { r = sh.exec(a); o += '\n' + text(r); }); m.check(); return o; };
  const wait = sec => { env.advance(sec); m.check(); };
  const logon = (dev, user, pwd) => { const r = AD.logon(m.W, dev, user, pwd); env.obs('login:' + dev + ':' + user, r.ok); m.check(); return r; };
  return { env, ps, run, wait, logon };
}
const st = m => m.parts.map(p => p.rt.status).join(',');
const KO = m => m.parts[0].rt.probes.filter(p => !p.ok).map(p => p.id).join();
const closed = m => m.state === 'done' && m.result.kind === 'resolved';
const mission = (id, o) => { now = 0; const m = G.create(Object.assign({ seed: 'f1', level: 'confirme', mode: 'free', faultId: id, clock, profile: blank() }, o || {})); m.check(); return m; };
const world = () => { const W = SIM.buildHealthyWorld({ seed: 1 }); F.runSteps(W, SIM.WORLDS.ch12.steps); return W; };
const A = (W, d) => W.d(d).win.ad; const usr = (W, d, s) => AD.userOf(A(W, d), s);
const dig = o => (/Enabled\s*:\s*(True|False)/.exec(o) || [])[1];

/* ------------------------------------------------------------------ A. isolation */
if (want('A')) {
  console.log('== A. isolation');
  const mine = SIM.faults.filter(isDc);
  ok(mine.length === 7 && mine.every(d => d.track === 'securisation'), 'sept missions, toutes du parcours « securisation »');
  ok(mine.filter(d => d.kind === 'setup').length === 1 && mine.filter(d => d.base === 'ch12').length === 6, 'une mise en place, six pannes sur le monde de référence ch12');
  ok(mine.filter(d => d.kind !== 'setup').every(d => d.origin === 'vécue' || d.origin === 'classique') && mine.filter(d => d.origin === 'vécue').map(d => d.id).join() === 'dc_journal', 'chaque panne dit son origine : une vécue, cinq classiques');
  const H = SIM.buildHealthyWorld({ seed: 1 });
  ok(!H.dev[D3] && AD.dcs(H, DOM).length === 1 && (H.d(D1).win.ad.dcs || [D1]).join() === D1, 'le monde sain ne contient ni SRV-DC3 ni second contrôleur');
  ok(!H.d(D1).win.repl && !/srv-dc3/i.test(JSON.stringify(H.dev)), 'le monde sain ne porte aucune trace du chapitre');
  let leak = 0; for (let lv = 1; lv <= 4; lv++) for (let s = 0; s < 150; s++) if (isDc(G.pick(lv, 'a' + s, blank(), {}))) leak++;
  ok(leak === 0, 'Game.pick : jamais une panne du chapitre 12 sur 600 tirages');
  ok(F.bundleCandidates().every(d => !isDc(d)), 'missions composées : aucune panne du chapitre 12');
  let bl = 0; ['admin', 'cyber', 'chaos'].forEach(lvl => { for (let s = 0; s < 12; s++) if (mission(undefined, { seed: 'z' + s, level: lvl }).parts.some(isDc)) bl++; });
  ok(bl === 0, 'Admin / Cyber / Chaos : aucune panne du chapitre 12 sur 36 tickets');
  let sk = 0; ['ad-install', 'dns', 'dhcp', 'ad-compte', 'diag'].forEach(skill => { for (let s = 0; s < 20; s++) if (mission(undefined, { seed: 'k' + s, skill }).parts.some(isDc)) sk++; });
  ok(sk === 0, 'compétence imposée : jamais une panne du chapitre 12');
}

/* ------------------------------------------------------------------ B. campagne */
if (want('B')) {
  console.log('== B. campagne');
  const p = G.cleanProfile(null); for (let i = 1; i <= 10; i++) p.camp.exams[i] = 80;
  ok(!C.chapterState(p, 12).unlocked, 'examens 1 à 10 : chapitre 12 verrouillé'); p.camp.exams[11] = 80;
  let s = C.chapterState(p, 12);
  ok(s.unlocked && s.setup === 'dc_mise_en_place' && !s.setupDone && !s.examReady && s.pool === 6 && s.need === 4, 'campagne terminée : chapitre 12 ouvert, mise en place à faire, 6 pannes, 4 à valider');
  ok(!C.chapterState(p, 13).unlocked, 'le chapitre 13 attend l’examen du chapitre 12');
  ok(C.next(p, 12, 's1').faultId === 'dc_mise_en_place', 'premier ticket : la mise en place');
  p.camp.ok.dc_mise_en_place = 100; const nx = C.next(p, 12, 's2'); ok(FAULTS.indexOf(nx.faultId) >= 0, 'ensuite, une panne du chapitre : ' + nx.faultId);
  FAULTS.slice(0, 3).forEach(id => { p.camp.ok[id] = 90; }); ok(!C.chapterState(p, 12).examReady, '3 pannes validées : examen fermé');
  p.camp.ok[FAULTS[3]] = 90; ok(C.chapterState(p, 12).examReady, '4 pannes validées : examen ouvert');
  ok(FAULTS.indexOf(C.exam(p, 12, 'e1', { k: 0 }).faultId) >= 0 && C.examSet(12).every(t => t.anchor !== 'dc_mise_en_place'), 'examen : une panne du chapitre, jamais la mise en place');
  { const e = C.exam(p, 12, 'e1', { k: 0 }); const m = G.create({ seed: e.seed, level: e.level, mode: 'free', faultId: e.faultId, bundle: e.bundle, camp: e.camp, clock, profile: p }); m.parts.forEach(x => F.runSteps(m.W, x.fix, { inst: x })); m.check(); m.parts.forEach(x => (x.verify || []).forEach(v => m.W.observe(v.replace(/\*/g, 'x'), true))); m.check();
    const rec = G.record(m, JSON.parse(JSON.stringify(p))); ok(closed(m) && rec.camp.exam && rec.camp.unlocked === 13, 'examen 12 réussi : le bilan annonce le chapitre 13 (' + m.state + ', ' + (rec.camp && rec.camp.unlocked) + ')'); }
  p.camp.exams[12] = 80; ok(C.chapterState(p, 13).unlocked, 'examen 12 réussi : le chapitre 13 s’ouvre');
  ok(C.chapters().map(c => C.pool(c.n).length).join() === '13,24,32,15,22,14,29,12,9,16,4', 'effectifs des 11 chapitres d’origine inchangés');
  FAULTS.concat('dc_mise_en_place').forEach(id => { const m = mission(id, { camp: { ch: 12 } }); const sc = C.missionScope(m); ok(sc.devs.indexOf(D3) >= 0 && sc.devs.indexOf('SW-T1') >= 0, id + ' : SRV-DC3 dans le périmètre affiché'); });
  ok(C.scope(11).indexOf(D3) < 0 && C.missionScope(mission('priv_quota_n1', { camp: { ch: 13 } })).devs.indexOf(D3) < 0, 'SRV-DC3 absent du périmètre des autres chapitres');
}

/* ------------------------------------------------------------------ C. moteur */
if (want('C')) {
  console.log('== C. moteur de réplication');
  let W = world(); const lk = (d, s) => R.link(W, W.d(d), W.d(s));
  ok(lk(D1, D3).ok && lk(D3, D1).ok && AD.isPdc(W.d(D1)) && R.pdcOf(W, W.d(D3)).id === D1, 'monde de référence : les deux sens répliquent, SRV-DC1 est l’émulateur PDC');
  /* un changement passe après une quinzaine de secondes, pas avant */
  const add = (d, sam) => A(W, d).users.push({ sam, name: sam, ou: 'OU=Compta,OU=Utilisateurs,DC=toulouse,DC=local', enabled: true, pwd: 'Test#2026ab', pwdSetDays: 0 });
  add(D3, 't.un'); W.touch('t'); W.clock.elapsed += 5; R.tick(W); ok(!usr(W, D1, 't.un'), 'après 5 s : le compte n’est pas encore sur SRV-DC1');
  W.clock.elapsed += 15; R.tick(W); ok(!!usr(W, D1, 't.un'), 'après 20 s : le compte est arrivé sur SRV-DC1');
  /* suppression : elle réplique aussi, et ne ressuscite pas */
  A(W, D1).users = A(W, D1).users.filter(u => u.sam !== 't.un'); W.touch('t'); W.clock.elapsed += 20; R.tick(W); W.clock.elapsed += 20; R.tick(W);
  ok(!usr(W, D1, 't.un') && !usr(W, D3, 't.un'), 'suppression : répliquée, pas de compte ressuscité');
  /* deux changements différents, un de chaque côté, sur le même compte : les deux attributs arrivent */
  usr(W, D1, 'a.martin').title = 'Cheffe'; usr(W, D3, 'a.martin').enabled = false; W.touch('t'); W.clock.elapsed += 20; R.tick(W); W.clock.elapsed += 20; R.tick(W);
  ok([D1, D3].every(d => usr(W, d, 'a.martin').title === 'Cheffe' && usr(W, d, 'a.martin').enabled === false), 'attributs différents modifiés de chaque côté : la réplication se fait attribut par attribut');
  /* codes d'erreur */
  const code = (inj, dst, src) => { W = world(); F.runSteps(W, inj); W.clock.elapsed += 20; R.tick(W); const l = lk(dst, src); return l && !l.ok ? l.code : 0; };
  ok(code([{ do: 'set', path: D1 + '.win.repl.noIn', value: true }], D1, D3) === 8457, '8457 : la destination refuse les réplications entrantes');
  ok(code([{ do: 'set', path: D3 + '.win.repl.noOut', value: true }], D1, D3) === 8456, '8456 : la source refuse les réplications sortantes');
  ok(code([{ do: 'set', path: D3 + '.ifaces.Ethernet0.dns', value: ['8.8.8.8'] }], D3, D1) === 8524, '8524 : la destination ne résout pas le nom de la source');
  ok(code([{ do: 'set', path: D3 + '.win.fw.rules[id=ad-tcp].enabled', value: false }], D1, D3) === 1722, '1722 : RPC filtré');
  ok(code([{ do: 'set', path: D3 + '.clockSkewMin', value: 6 }], D1, D3) === 1398 && code([{ do: 'set', path: D3 + '.clockSkewMin', value: 4 }], D1, D3) === 0, '1398 au-delà de 5 minutes d’écart, rien en dessous');
  ok(code([{ do: 'set', path: D3 + '.win.fw.rules[id=ad-tcp].enabled', value: false }], D3, D1) === 0, 'le sens inverse continue de fonctionner');
  /* contrôleur éteint : l'autre prend la relève si le poste connaît son DNS */
  W = world(); W.d(D1).power = false; W.touch('t'); ok(AD.logon(W, 'PC-01', 'a.martin', 'Compta#2026', { dry: true }).ok, 'SRV-DC1 éteint : PC-01 ouvre une session par SRV-DC3');
  W = world(); ok(AD.locateDC(W, 'PC-01', DOM).dev.id === D1 && AD.locateDC(W, 'PC-02', DOM).dev.id === D3, 'PC-01 est servi par SRV-DC1, PC-02 par SRV-DC3 (répartition fixe)');
  /* mot de passe changé sur un contrôleur : l'autre le redemande au PDC avant de refuser */
  W = world(); usr(W, D1, 'b.durand').pwd = 'Nouveau#2026'; W.touch('t'); ok(AD.logon(W, 'PC-02', 'b.durand', 'Nouveau#2026', { dry: true }).ok, 'mot de passe tout juste changé sur le PDC : SRV-DC3 le lui redemande, la session s’ouvre');
  /* KCC : sans intervention, la connexion manquante apparaît toute seule en 15 minutes au plus */
  W = SIM.buildHealthyWorld({ seed: 1 }); F.runSteps(W, [{ do: 'ch12.serveur' }, { do: 'ad.promote', dev: D3, from: D1 }]);
  ok(!lk(D1, D3) && !!lk(D3, D1), 'juste après la promotion : un seul sens'); W.clock.elapsed += 600; R.tick(W); ok(!lk(D1, D3), 'après 10 minutes : toujours un seul sens');
  W.clock.elapsed += 330; R.tick(W); ok(!!lk(D1, D3), 'après 15 minutes : le KCC a créé la connexion manquante');
}

/* ------------------------------------------------------------------ D. mise en place */
const DSRM = 'Dsrm#Secours-2026';
const promote = o => { o.run(D3, 'Install-WindowsFeature -Name AD-Domain-Services -IncludeManagementTools'); return o.run(D3, 'Install-ADDSDomainController -DomainName toulouse.local -InstallDns', DSRM, DSRM, 'O'); };
const cross = (o, who) => { const c = (on, to, sam) => { o.run(on, 'New-ADUser -Name ' + sam + ' -SamAccountName ' + sam + ' -AccountPassword (ConvertTo-SecureString "Croise#2026-T" -AsPlainText -Force) -Enabled $true'); o.wait(20); return o.run(on, 'Get-ADUser -Identity ' + sam + ' -Server ' + to); }; return who === 1 ? c(D1, D3, 'test.un') : c(D3, D1, 'test.deux'); };
if (want('D')) {
  console.log('== D. mise en place jouée au terminal');
  let m = mission('dc_mise_en_place', { camp: { ch: 12, setup: true } }); let o = mkPlay(m); const pt = m.parts[0];
  ok(pt.rt.probes.length === 7 && pt.rt.probes.filter(p => p.ok).length === 0, 'départ : 7 objectifs, aucun atteint (' + pt.rt.probes.filter(p => p.ok).length + ')');
  ok(!/kcc|syncall|Set-Dhcp|Set-Dns/.test(pt.verifyText), 'le critère de clôture ne donne pas les commandes de construction');
  ok(/n’est pas reconnu/.test(o.run(D3, 'Install-ADDSDomainController -DomainName toulouse.local')), 'sans le rôle installé, l’applet de promotion n’existe pas');
  let t = o.run(D3, 'Install-WindowsFeature -Name AD-Domain-Services -IncludeManagementTools'); ok(/Success/.test(t) && /True/.test(t), 'Install-WindowsFeature : rôle installé');
  ok(/NoChangeNeeded/.test(o.run(D3, 'Install-WindowsFeature -Name AD-Domain-Services')), 'rejouée : NoChangeNeeded');
  t = o.run(D3, 'Install-ADDSDomainController -DomainName toulouse.local -InstallDns', DSRM, 'Autre#2026'); ok(!A(m.W, D3), 'deux mots de passe DSRM différents : pas de promotion');
  o.ps(D3).ask = null; t = o.run(D3, 'Install-ADDSDomainController -DomainName toulouse.local -InstallDns', DSRM, DSRM, 'N'); ok(!A(m.W, D3), 'confirmation refusée : pas de promotion');
  o.ps(D3).ask = null; t = o.run(D3, 'Install-ADDSDomainController -DomainName toulouse.local -InstallDns', DSRM, DSRM, 'O'); ok(!!A(m.W, D3) && t.indexOf(DSRM) < 0, 'promotion faite, le mot de passe DSRM n’est jamais affiché');
  ok(KO(m).split(',').length === 5 && st(m) === 'active', 'après la promotion : contrôleur en service et un seul sens (' + KO(m) + ')');
  t = o.run(D3, 'repadmin /replsummary'); ok((t.match(/SRV-DC1/g) || []).length === 1 && (t.match(/SRV-DC3/g) || []).length === 1, 'repadmin /replsummary montre un seul sens');
  o.run(D1, 'Set-DnsClientServerAddress -InterfaceAlias Ethernet0 -ServerAddresses 10.10.10.11,127.0.0.1'); o.run(D3, 'Set-DnsClientServerAddress -InterfaceAlias Ethernet0 -ServerAddresses 10.10.10.10,127.0.0.1');
  ok(/réussi/.test(o.run(D1, 'repadmin /kcc SRV-DC1')), 'repadmin /kcc : cohérence vérifiée'); ok(/sans erreur/.test(o.run(D1, 'repadmin /syncall /AdeP')), 'repadmin /syncall /AdeP : sans erreur');
  t = o.run(D1, 'repadmin /replsummary'); ok((t.match(/ 0 \/   5 {4}0/g) || []).length === 4 && !/\d\dh:/.test(t), 'quatre lignes sans échec, des durées récentes dans les deux sens');
  ok(st(m) === 'active' && /p6/.test(KO(m)), 'NEUTRALISATION : option 006 oubliée, la mission reste active (' + KO(m) + ')');
  o.run(D1, 'Set-DhcpServerv4OptionValue -ScopeId 10.10.20.0 -DnsServer 10.10.10.10,10.10.10.11'); ok(KO(m) === 'p7', 'option posée mais bail non renouvelé : PC-01 ne survit pas encore à un arrêt (' + KO(m) + ')');
  o.run('PC-01', 'ipconfig /renew'); ok(KO(m) === '' && st(m) === 'fixed' && m.state === 'running', 'objectifs atteints, pas close sans test croisé (' + st(m) + ')');
  t = cross(o, 1); ok(/test\.un/.test(t) && st(m) === 'fixed' && m.state === 'running', 'NEUTRALISATION : un test croisé dans un seul sens ne suffit pas');
  t = cross(o, 2); ok(/test\.deux/.test(t) && closed(m) && m.result.passed, 'les deux sens testés : mission close et validée (' + (m.result && m.result.total) + ')');
  ok(m.result.total === 100, 'le parcours attendu obtient 100 : aucune pénalité de danger pour une promotion demandée');

  /* DNS public sur SRV-DC3 : la promotion est refusée */
  m = mission('dc_mise_en_place'); o = mkPlay(m); o.run(D3, 'Set-DnsClientServerAddress -InterfaceAlias Ethernet0 -ServerAddresses 8.8.8.8'); t = promote(o); ok(!A(m.W, D3) && /Impossible de contacter/.test(t), 'DNS public : promotion refusée, avec la raison');
  /* mot de passe DSRM trop faible */
  m = mission('dc_mise_en_place'); o = mkPlay(m); o.run(D3, 'Install-WindowsFeature AD-Domain-Services'); t = o.run(D3, 'Install-ADDSDomainController -DomainName toulouse.local -InstallDns', 'abc', 'abc'); ok(!A(m.W, D3) && /DSRM/.test(t), 'mot de passe DSRM trop faible : refusé');
  /* droits : l'administrateur local du serveur ne peut pas promouvoir ; Get-Credential n'est pas émulée et le dit, sans rien exécuter */
  m = mission('dc_mise_en_place'); o = mkPlay(m); o.run(D3, 'Install-WindowsFeature AD-Domain-Services'); t = o.run(D3, 'Install-ADDSDomainController -DomainName toulouse.local -InstallDns -Force -Credential (Get-Credential)'); ok(!A(m.W, D3) && /non gérée/.test(t), '-Credential (Get-Credential) : « non gérée », rien n’est exécuté');
  m.W.d(D3)._rt.session = { user: 'Administrateur', local: true, token: [] }; t = o.run(D3, 'Install-ADDSDomainController -DomainName toulouse.local -InstallDns -Force', DSRM, DSRM); ok(!A(m.W, D3) && /droits d’administrateur du domaine/.test(t), 'session d’administrateur local : promotion refusée');
  /* le KCC tout seul, sans commande */
  m = mission('dc_mise_en_place'); o = mkPlay(m); promote(o); o.wait(960); ok(R.link(m.W, m.W.d(D1), m.W.d(D3)) && R.link(m.W, m.W.d(D1), m.W.d(D3)).ok, 'attendre 15 minutes suffit : le KCC établit le second sens tout seul');
  /* enregistrement */
  const q = G.cleanProfile(null); for (let i = 1; i <= 11; i++) q.camp.exams[i] = 80;
  m = mission('dc_mise_en_place', { camp: { ch: 12, setup: true }, profile: q }); o = mkPlay(m); promote(o);
  o.run(D1, 'Set-DnsClientServerAddress -InterfaceAlias Ethernet0 -ServerAddresses 10.10.10.11,127.0.0.1'); o.run(D3, 'Set-DnsClientServerAddress -InterfaceAlias Ethernet0 -ServerAddresses 10.10.10.10,127.0.0.1'); o.run(D1, 'repadmin /kcc'); o.run(D1, 'repadmin /syncall');
  o.run(D1, 'Set-DhcpServerv4OptionValue -ScopeId 10.10.20.0 -DnsServer 10.10.10.10,10.10.10.11'); o.run('PC-01', 'ipconfig /renew'); cross(o, 1); cross(o, 2);
  const rec = closed(m) && G.record(m, q); ok(rec && C.setupDone(rec.profile, 12), 'Game.record : la mise en place ouvre les pannes du chapitre');
  /* test croisé fait AVANT la dernière étape (bail du poste) : la preuve de réplication reste valable, rien n'est à refaire */
  m = mission('dc_mise_en_place'); o = mkPlay(m); promote(o);
  o.run(D1, 'Set-DnsClientServerAddress -InterfaceAlias Ethernet0 -ServerAddresses 10.10.10.11,127.0.0.1'); o.run(D3, 'Set-DnsClientServerAddress -InterfaceAlias Ethernet0 -ServerAddresses 10.10.10.10,127.0.0.1'); o.run(D1, 'repadmin /kcc'); o.run(D1, 'repadmin /syncall');
  cross(o, 1); cross(o, 2); o.run(D1, 'Set-DhcpServerv4OptionValue -ScopeId 10.10.20.0 -DnsServer 10.10.10.10,10.10.10.11'); { const r = m.close(); ok(!r.ok && r.left && r.left.length === 1 && /PC-01/.test(r.left[0]), 'bail pas renouvelé : seul l’objectif de PC-01 manque (' + (r.left || []).join(' | ') + ')'); }
  o.run('PC-01', 'ipconfig /renew'); ok(closed(m), 'test croisé déjà fait : le renouvellement du bail clôt le chantier (' + st(m) + ')');
}

/* ------------------------------------------------------------------ E. pannes */
if (want('E')) {
  console.log('== E. les six pannes, du ticket à la clôture');
  let m, o, t;
  /* dc_journal : trois variantes */
  const seen = new Set();
  for (let s = 0; s < 12; s++) {
    m = mission('dc_journal', { seed: 'j' + s }); const who = ['adm-maint', 'adm-stage', 'adm-presta'].find(x => new RegExp('sujet est ' + x).test(m.parts[0].solution)); if (!who || seen.has(who)) continue; seen.add(who); o = mkPlay(m);
    t = o.run(D1, 'Get-WinEvent -FilterHashtable @{LogName="Security";Id=4724} | Format-List'); ok(/Administrateur/.test(t) && t.indexOf(who) < 0, 'journal ' + who + ' : SRV-DC1 ne montre que la remise en état du matin');
    t = o.run(D1, 'Get-WinEvent -ComputerName SRV-DC3 -FilterHashtable @{LogName="Security";Id=4724} | Format-List'); ok(t.indexOf(who) > 0, 'journal ' + who + ' : SRV-DC3 donne le sujet'); ok(st(m) === 'active', 'lire la preuve ne corrige rien');
    o.run(D1, 'Disable-ADAccount -Identity ' + who); o.wait(20); ok(st(m) === 'fixed', 'compte désactivé et répliqué : réparée (' + st(m) + ')');
    t = o.run(D1, 'Get-ADUser -Identity ' + who + ' -Server SRV-DC3'); ok(dig(t) === 'False' && closed(m), 'journal ' + who + ' : relire sur l’autre contrôleur clôt la mission');
  }
  ok(seen.size === 3, 'dc_journal : les trois variantes sont tirées');
  m = mission('dc_journal'); o = mkPlay(m); ['adm-maint', 'adm-stage', 'adm-presta'].forEach(u => o.run(D1, 'Disable-ADAccount -Identity ' + u)); o.wait(20); o.run(D1, 'Get-WinEvent -ComputerName SRV-DC3 -FilterHashtable @{LogName="Security";Id=4724}'); o.run(D1, 'Get-ADUser adm-maint -Server SRV-DC3'); ok(!closed(m) && st(m) === 'workaround', 'désactiver les trois comptes = contournement (' + st(m) + ')');

  /* dc_option006 */
  m = mission('dc_option006'); o = mkPlay(m); ok(st(m) === 'active' && /sans erreur/.test(o.run(D1, 'repadmin /syncall')), 'option006 : la réplication fonctionne, la panne est ailleurs');
  t = o.run('PC-01', 'ipconfig /all'); ok(/10\.10\.10\.10/.test(t) && !/10\.10\.10\.11/.test(t), 'option006 : PC-01 ne connaît qu’un DNS');
  o.run(D1, 'Set-DhcpServerv4OptionValue -ScopeId 10.10.20.0 -DnsServer 10.10.10.10,10.10.10.11'); ok(st(m) === 'active', 'option006 : option changée, bail pas encore renouvelé');
  o.run('PC-01', 'ipconfig /renew'); ok(st(m) === 'fixed' || closed(m), 'option006 : bail renouvelé'); o.run('PC-01', 'ipconfig /all'); ok(closed(m), 'option006 : ipconfig /all clôt la mission');
  m = mission('dc_option006'); o = mkPlay(m); o.run('PC-01', 'Set-DnsClientServerAddress -InterfaceAlias Ethernet0 -ServerAddresses 10.10.10.10,10.10.10.11'); o.run('PC-01', 'ipconfig /all'); ok(st(m) === 'workaround' && !closed(m), 'option006 : DNS posés à la main sur un poste = contournement (' + st(m) + ')');

  /* dc_parefeu */
  m = mission('dc_parefeu'); o = mkPlay(m); ok(dig(o.run(D1, 'Get-ADUser j.ribeiro')) === 'True' && dig(o.run(D3, 'Get-ADUser j.ribeiro')) === 'False', 'parefeu : actif sur SRV-DC1, désactivé sur SRV-DC3');
  t = o.run(D1, 'repadmin /replsummary'); ok(/1722/.test(t) && /ne répond pas en RPC/.test(t), 'parefeu : 1722, et le simulateur dit quel contrôleur ne répond pas');
  o.run(D1, 'Disable-ADAccount j.ribeiro'); ok(st(m) !== 'fixed' && !closed(m), 'parefeu : désactiver le compte à la main ne règle pas la réplication (' + st(m) + ')');
  m = mission('dc_parefeu'); o = mkPlay(m); t = o.run(D3, 'Enable-NetFirewallRule -DisplayName "' + m.W.d(D3).win.fw.rules.find(r => r.id === 'ad-tcp').name + '"'); ok(!/introuvable|Erreur/.test(t), 'parefeu : règle réactivée'); o.run(D1, 'repadmin /syncall SRV-DC1'); ok(st(m) === 'fixed', 'parefeu : réparée (' + st(m) + ')');
  o.run('PC-ADM', 'Get-ADUser j.ribeiro -Server SRV-DC1'); ok(closed(m), 'parefeu : relire le compte sur SRV-DC1 clôt la mission');
  m = mission('dc_parefeu'); o = mkPlay(m); o.run(D3, 'Set-NetFirewallProfile -Profile Domain -Enabled False'); o.run(D1, 'repadmin /syncall'); o.run(D1, 'Get-ADUser j.ribeiro'); ok(!closed(m) && st(m) === 'workaround', 'parefeu : pare-feu coupé = contournement (' + st(m) + ')');

  /* dc_sens_unique */
  m = mission('dc_sens_unique'); o = mkPlay(m); ok(o.logon('PC-01', 'n.perrin', 'Perrin#2026').ok === false, 'sens unique : la session est refusée sur PC-01'); ok(/Impossible de trouver/.test(o.run(D1, 'Get-ADUser n.perrin')), 'sens unique : le compte est introuvable sur SRV-DC1');
  t = o.run(D1, 'repadmin /replsummary'); ok(/8457/.test(t) && (t.match(/8457/g) || []).length === 2, 'sens unique : 8457 dans un seul sens'); ok(/8457/.test(o.run(D1, 'Get-ADReplicationFailure -Target SRV-DC1')), 'sens unique : Get-ADReplicationFailure donne aussi 8457');
  ok(/DISABLE_INBOUND_REPL/.test(o.run(D1, 'repadmin /options SRV-DC1')) && !/DISABLE/.test(o.run(D1, 'repadmin /options SRV-DC3')), 'sens unique : l’option est lisible sur SRV-DC1 seulement');
  o.run(D1, 'repadmin /options SRV-DC1 -DISABLE_INBOUND_REPL'); o.run(D1, 'repadmin /syncall SRV-DC1'); ok(st(m) === 'fixed', 'sens unique : réparée (' + st(m) + ')'); o.run('PC-ADM', 'Get-ADUser n.perrin -Server SRV-DC1'); ok(closed(m), 'sens unique : compte relu sur SRV-DC1, mission close');
  m = mission('dc_sens_unique'); o = mkPlay(m); o.run(D1, 'New-ADUser -Name "Nour Perrin" -SamAccountName n.perrin -AccountPassword (ConvertTo-SecureString "Perrin#2026" -AsPlainText -Force) -Enabled $true'); ok(o.logon('PC-01', 'n.perrin', 'Perrin#2026').ok && !closed(m) && st(m) !== 'fixed', 'sens unique : recréer le compte ouvre la session sans clore la mission (' + st(m) + ')');

  /* un contrôleur s'ouvre toujours à son administrateur : sinon la panne ne se répare que depuis un autre poste */
  ALLF.forEach(id => { const x = mission(id); AD.dcs(x.W, DOM).forEach(d => { if (!['NTDS', 'Kdc', 'Netlogon'].every(k => SIM.win.svcRunning(d, k))) return; const r = AD.logon(x.W, d.id, 'tssr', 'Tssr-2026!', { dry: true }); ok(r.ok, id + ' : session tssr sur ' + d.id + ' (' + (r.why || r.code) + ')'); }); });
  /* dc_dns_public */
  /* un mot de passe changé par la panne n'est pas dans la fiche des identifiants : le ticket doit le donner, sinon la vérification demandée est impossible */
  ok(mission('dc_dns_public').fault.ticket.body.indexOf('Durand#2026-RH') > 0 && mission('dc_sens_unique').fault.ticket.body.indexOf('Perrin#2026') > 0, 'les mots de passe nouveaux sont écrits dans le ticket');
  m = mission('dc_dns_public'); o = mkPlay(m); ok(o.logon('PC-02', 'b.durand', 'Durand#2026-RH').ok === false && AD.logon(m.W, 'PC-01', 'b.durand', 'Durand#2026-RH', { dry: true }).ok, 'dns public : nouveau mot de passe refusé sur PC-02, accepté sur PC-01');
  ok(/srv-dc3/i.test(o.run('PC-02', 'nltest /dsgetdc:toulouse.local')) && /8524/.test(o.run(D1, 'repadmin /replsummary')) && /8\.8\.8\.8/.test(o.run(D3, 'ipconfig /all')), 'dns public : contrôleur, code 8524 et DNS fautif se lisent au terminal');
  ok(/NetBIOS[ .]*: Désactivé/.test(o.run(D3, 'ipconfig /all').replace(/ sur Tcpip/, '')), 'dns public : NetBIOS affiché comme désactivé sur SRV-DC3');
  o.run(D3, 'Set-DnsClientServerAddress -InterfaceAlias Ethernet0 -ServerAddresses 10.10.10.10,8.8.8.8'); o.run(D3, 'repadmin /syncall'); ok(!closed(m) && st(m) !== 'fixed', 'dns public : garder 8.8.8.8 en second n’est pas une réparation (' + st(m) + ')');
  o.run(D3, 'Set-DnsClientServerAddress -InterfaceAlias Ethernet0 -ServerAddresses 10.10.10.10,127.0.0.1'); o.run(D3, 'repadmin /syncall'); ok(st(m) === 'fixed', 'dns public : réparée (' + st(m) + ')'); o.run(D1, 'Get-ADUser b.durand -Server SRV-DC3 -Properties PasswordLastSet'); ok(closed(m), 'dns public : compte relu sur SRV-DC3, mission close');

  /* dc_heure : avance et retard */
  const signs = new Set();
  for (let s = 0; s < 12; s++) {
    m = mission('dc_heure', { seed: 'h' + s }); const k = m.W.d(D3).clockSkewMin; if (signs.has(k)) continue; signs.add(k); o = mkPlay(m);
    ok(o.logon('PC-02', 'b.durand', 'Rh#2026-Durand').ok === false, 'heure ' + k + ' : session refusée sur PC-02'); ok(/1398/.test(o.run(D1, 'repadmin /replsummary')), 'heure ' + k + ' : 1398');
    ok(/Impossible de démarrer/.test(o.run(D3, 'Start-Service W32Time')), 'heure ' + k + ' : un service désactivé ne démarre pas'); o.run(D3, 'Set-Service W32Time -StartupType Automatic'); o.run(D3, 'Start-Service W32Time');
    ok(new RegExp('o:' + (k > 0 ? '\\+' : '-') + Math.abs(k * 60) + '\\.').test(o.run(D1, 'w32tm /stripchart /computer:SRV-DC3 /samples:1')), 'heure ' + k + ' : l’écart se mesure avec w32tm /stripchart');
    o.run(D3, 'w32tm /resync'); o.run(D1, 'repadmin /syncall /AdeP'); ok(/srv-dc1/i.test(o.run(D3, 'w32tm /query /source')), 'heure ' + k + ' : la source est SRV-DC1'); ok(st(m) === 'fixed', 'heure ' + k + ' : réparée (' + st(m) + ')');
    const pw = usr(m.W, D3, 'b.durand').pwd; o.logon('PC-02', 'b.durand', pw); ok(closed(m), 'heure ' + k + ' : la session de Bruno Durand clôt la mission (' + st(m) + ')');
  }
  ok(signs.size === 2, 'dc_heure : les deux variantes sont tirées (avance, retard)');
  /* commandes et paramètres réels non modélisés : on le dit, et rien n'est exécuté */
  m = mission('dc_mise_en_place'); o = mkPlay(m); const NG = /géré(e)? par le simulateur/;
  ok(NG.test(o.run(D3, 'Install-WindowsFeature AD-Domain-Services -WhatIf')) && !(m.W.d(D3).win.features || {})['AD-Domain-Services'], '-WhatIf : non géré, le rôle n’est pas installé');
  ok(/n’est pas reconnu/.test(o.run(D3, 'Test-ADDSDomainControllerInstallation')), 'module ADDSDeployment absent avant le rôle'); o.run(D3, 'Install-WindowsFeature AD-Domain-Services -IncludeManagementTools');
  ['Test-ADDSDomainControllerInstallation', 'Install-ADDSForest -DomainName x.local', 'Install-ADDSDomainController -DomainName toulouse.local -WhatIf', 'dcdiag', 'netdom query fsmo'].forEach(x => ok(NG.test(o.run(D3, x)), x + ' : non géré'));
  ['Sync-ADObject -Object x', 'Get-ADReplicationSite', 'Get-ADReplicationConnection', 'Get-ADTrust -Filter *', 'Remove-ADUser j.ribeiro -WhatIf', 'Disable-ADAccount j.ribeiro -WhatIf', 'repadmin /showrepl', 'dcdiag /test:replications'].forEach(x => ok(NG.test(o.run(D1, x)), x + ' : non géré'));
  ok(m.W.d(D1).win.ad.users.some(u => u.sam === 'j.ribeiro' && u.enabled !== false), '-WhatIf ne touche pas l’annuaire');
  ok(NG.test(o.run(D1, 'Get-ADUser j.ribeiro | Disable-ADAccount -WhatIf')) && m.W.d(D1).win.ad.users.find(u => u.sam === 'j.ribeiro').enabled !== false, '-WhatIf après un tube : rien n’est exécuté');
  ok(/-Identity/.test(o.run(D1, 'Disable-ADAccount')) && !/undefined/.test(o.run(D1, 'Set-DnsClientServerAddress')), 'paramètre attendu absent : il est nommé');
  ok(/introuvable/.test(o.run(D1, 'Get-ADUser j.ribeiro -WhatIf')) && /introuvable/.test(o.run(D1, 'Get-ADUser j.ribeiro -Zorro')), 'paramètre qui n’existe pas : erreur conservée');
  /* clôture par le geste de l'utilisateur : la session qui échouait s'ouvre ; la même session avant la réparation ne prouve rien */
  m = mission('dc_sens_unique'); o = mkPlay(m); o.logon('PC-01', 'n.perrin', 'Perrin#2026'); ok(st(m) === 'active', 'sens unique : session refusée avant réparation, rien n’est clos'); o.run(D1, 'repadmin /options SRV-DC1 -DISABLE_INBOUND_REPL'); o.run(D1, 'repadmin /syncall'); ok(!closed(m) && o.logon('PC-01', 'n.perrin', 'Perrin#2026').ok && closed(m), 'sens unique : la session de n.perrin sur PC-01 clôt la mission');
  m = mission('dc_dns_public'); o = mkPlay(m); o.run(D3, 'Set-DnsClientServerAddress -InterfaceAlias Ethernet0 -ServerAddresses 10.10.10.10,127.0.0.1'); o.run(D3, 'repadmin /syncall'); ok(!closed(m) && o.logon('PC-02', 'b.durand', 'Durand#2026-RH').ok && closed(m), 'dns public : la session de b.durand sur PC-02 clôt la mission');
  /* un critère de clôture affiché dès l'ouverture ne dit jamais quel contrôleur est en retard */
  ['dc_parefeu', 'dc_sens_unique', 'dc_dns_public'].forEach(id => ok(!/SRV-DC\d|repadmin|1722|8457|8524/.test(mission(id).parts[0].verifyText), id + ' : le critère de clôture ne donne pas le diagnostic'));
  /* neutralisation commune : attendre n'arrange rien */
  FAULTS.forEach(id => { m = mission(id); o = mkPlay(m); o.wait(3600); ok(st(m) === 'active' && m.state === 'running', id + ' NEUTRALISATION : attendre une heure ne répare rien (' + st(m) + ')'); });
}

/* ------------------------------------------------------------------ E bis. ce que le ticket raconte et ce que les journaux montrent */
if (want('E')) {
  console.log('== E bis. heures et clôtures');
  const hm = t => new Date(t).toISOString().slice(11, 16), day = t => Math.floor(t / 86400000);
  const last = (m, dev, id) => m.W.logs(dev, 'evt:Sécurité').filter(e => e.id === id).pop();
  [[3, 9 * 3600 + 600], [6, 16 * 3600 + 3240], [2, 8 * 3600], [4, 17 * 3600 + 1500]].forEach(([days, sec]) => {
    const cal = { calendar: { days, sec } }, tag = Math.floor(sec / 3600) + ' h : '; let m = mission('dc_journal', cal); const d0 = day(m.W.now().getTime());
    const n = last(m, D3, 4724), a = last(m, D1, 4724); ok(day(n.t) === d0 && hm(n.t) < '06:00', tag + '« cette nuit » est bien la nuit (' + hm(n.t) + ')'); ok(day(a.t) === d0 && hm(a.t) >= '07:00' && hm(a.t) < '09:00' && a.t < m.W.now().getTime(), tag + '« ce matin » est bien le matin (' + hm(a.t) + ')');
    m = mission('dc_parefeu', cal); const e = last(m, D3, 4725); ok(day(e.t) === d0 - 1 && hm(e.t) > '17:00', tag + '« hier soir » est bien la veille au soir (' + hm(e.t) + ')'); ok(R.link(m.W, m.W.d(D1), m.W.d(D3)).age > (m.W.now().getTime() - e.t) / 1000, tag + 'la réplication était déjà coupée avant la désactivation');
    m = mission('dc_sens_unique', cal); ok(hm(last(m, D3, 4720).t) < '09:00' && last(m, D3, 4720).t < m.W.now().getTime(), tag + 'compte créé ce matin');
    m = mission('dc_dns_public', cal); ok(hm(last(m, D1, 4724).t) < '09:00' && last(m, D1, 4724).t < m.W.now().getTime(), tag + 'mot de passe réinitialisé ce matin');
  });
  { const m = mission('dc_journal', { calendar: { days: 2, sec: 5400, night: true } }); const n = last(m, D3, 4724), a = last(m, D1, 4724); ok(n.t < a.t && a.t < m.W.now().getTime(), 'astreinte à 01:30 : les deux événements restent dans le passé et dans l’ordre'); }
  /* chantier refusé : les objectifs qui manquent sont nommés */
  let m = mission('dc_mise_en_place'), r = m.close(); ok(!r.ok && r.left && r.left.length === 7 && /chantier n’est pas terminé/.test(r.message) && !/utilisateur/.test(r.message), 'clôture prématurée du chantier : sept objectifs listés');
  m = mission('dc_mise_en_place'); F.runSteps(m.W, m.parts[0].fix, { inst: m.parts[0] }); r = m.close(); ok(!r.ok && r.why === 'unverified' && !r.left.length && /Test croisé/.test(r.message) && !/poste de l’utilisateur/.test(r.message), 'chantier fini mais pas vérifié : la vérification demandée est rappelée');
  m = mission('dc_parefeu'); r = m.close(); ok(!r.ok && !r.left && /persiste/.test(r.message), 'une panne garde son message : aucun objectif n’est dévoilé');
  ok(!/doivent apparaître|deux serveurs/.test(mission('dc_option006').parts[0].verifyText), 'option 006 : le critère de clôture ne donne pas le diagnostic');
}

/* ------------------------------------------------------------------ F. terminaux */
if (want('F')) {
  console.log('== F. terminaux');
  let m = mission('dc_option006'), o = mkPlay(m), t;
  ['/showrepl', '/queue', '/istg', '/replicate SRV-DC1 SRV-DC3 DC=toulouse,DC=local'].forEach(x => ok(/non géré/.test(o.run(D1, 'repadmin ' + x)), 'repadmin ' + x.split(' ')[0] + ' : « non géré », jamais une sortie inventée'));
  ok(/non gér/i.test(o.run(D1, 'dcdiag')), 'dcdiag : « non géré »');
  ok(/n’est pas reconnu/.test(o.run('PC-01', 'repadmin /replsummary')), 'repadmin absent d’un poste utilisateur');
  t = o.run('PC-ADM', 'nltest /dclist:toulouse.local'); ok(/srv-dc1/i.test(t) && /srv-dc3/i.test(t) && /PDC/.test(t), 'nltest /dclist : les deux contrôleurs, le PDC signalé');
  t = o.run(D1, 'Get-ADDomainController -Filter *'); ok(/SRV-DC1/i.test(t) && /SRV-DC3/i.test(t), 'Get-ADDomainController -Filter * : les deux contrôleurs');
  t = o.run(D1, 'Get-ADReplicationPartnerMetadata -Target toulouse.local'); ok((t.match(/LastReplicationResult\s*:\s*0/g) || []).length === 2, 'Get-ADReplicationPartnerMetadata : deux liaisons, résultat 0'); ok(o.run(D1, 'Get-ADReplicationFailure -Target toulouse.local').trim() === '', 'Get-ADReplicationFailure : rien quand tout va bien');
  ok(/Impossible de trouver/.test(o.run(D1, 'Get-ADUser a.martin -Server SRV-INCONNU')) || /contacter|joindre/.test(o.run(D1, 'Get-ADUser a.martin -Server SRV-INCONNU')), '-Server inconnu : erreur');
  /* « ; » dans une table de hachage : un élément, pas une commande ; hors accolades : deux commandes */
  t = o.run(D1, 'Write-Output un; Write-Output deux'); ok(/un\ndeux/.test(t), 'PowerShell : « ; » hors accolades sépare deux commandes');
  ok(!/n’est pas reconnu/.test(o.run(D1, 'Get-WinEvent -FilterHashtable @{LogName="Security";Id=4724}')), 'PowerShell : « ; » dans @{…} ne coupe pas la commande');
  ok(/un \( ; deux\ntrois/.test(o.run(D1, "Write-Output 'un ( ; deux'; Write-Output trois")), 'PowerShell : « ; » et parenthèse entre apostrophes font partie du texte');
  /* plusieurs comptes par le tube : chaque désactivation est tracée sur le contrôleur interrogé */
  o.run(D1, 'Get-ADUser -Filter {SamAccountName -like "b.*"} | Disable-ADAccount -Server SRV-DC3'); t = o.run(D3, 'Get-WinEvent -FilterHashtable @{LogName="Security";Id=4725} | Format-List'); ok(usr(m.W, D3, 'b.durand').enabled === false && usr(m.W, D1, 'b.durand').enabled !== false && /b\.durand/.test(t), 'tube vers -Server SRV-DC3 : la copie de SRV-DC3 change, l’audit y est écrit');
  /* suppression confirmée */
  o.run(D1, 'New-ADUser -Name t.sup -SamAccountName t.sup'); o.run(D1, 'Remove-ADUser -Identity t.sup', 'N'); ok(!!usr(m.W, D1, 't.sup'), 'Remove-ADUser refusé à l’invite : le compte reste'); o.run(D1, 'Remove-ADUser -Identity t.sup', 'O'); ok(!usr(m.W, D1, 't.sup'), 'Remove-ADUser confirmé : le compte est supprimé');
  /* monde d'origine, un seul contrôleur : mêmes réponses qu'avant le chapitre */
  m = mission('dns_svc'); o = mkPlay(m); ok(/non géré/.test(o.run(D1, 'repadmin /replsummary')), 'monde d’origine : repadmin garde sa réponse « non géré »');
}
console.log('\n' + n + ' contrôles, ' + bad + ' échec' + (bad > 1 ? 's' : ''));
process.exit(bad ? 1 : 0);
