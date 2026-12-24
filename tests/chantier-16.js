/* ============================================================================
   Chapitre 16 : déployer les postes (WDS). Voir docs/CHANTIERS.md.
   Contrôles :
     A. isolation : SRV-WDS et PC-NEUF n'existent que dans le monde du chapitre, aucun tirage d'origine ne sert une panne wds_* ;
     B. campagne : ouverture, mise en place d'abord, examen, périmètre affiché ;
     C. moteur : codes PXE, relais, option 60, architecture, droits, jonction, nommage, mains libres ;
     D. mission de mise en place, jouée avec de VRAIES commandes ; neutralisations ;
     E. chaque panne : symptôme lu, correction au terminal, clôture, contournements reconnus, fausses réparations refusées ;
     F. terminaux : erreurs, commandes réelles non gérées, lecture par le réseau, aucun mot de passe affiché.
   ============================================================================ */
'use strict';
const SIM = require('./load.js')(); const G = SIM.game, F = SIM.fault, C = SIM.camp, AD = SIM.ad, WD = SIM.wds;
let bad = 0, n = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('  ✗ ' + m); } else if (process.env.V) console.log('  ✓ ' + m); };
const text = r => r.out.map(x => x.t).join('\n');
/* node tests/chantier-16.js C E : ne joue que ces parties */
const ONLY = process.argv.slice(2); const want = x => !ONLY.length || ONLY.indexOf(x) >= 0;
let now = 0; const clock = () => now;
const blank = () => ({ done: {}, skills: {}, badges: [], history: [], best: {} });
const S = 'SRV-WDS', N = 'PC-NEUF', DC = 'SRV-DC1', DOM = 'toulouse.local', { TECH, PWD } = SIM.ch16;
const RI = 'D:\\RemoteInstall', W10 = 'D:\\Sources\\Win10_22H2\\sources\\', W11 = 'D:\\Sources\\Win11_25H2\\sources\\', TPL = 'D:\\Modeles\\ImageUnattend.xml';
const PRO = 'Windows 10 Professionnel', SETUP = 'Microsoft Windows Setup (x64)', COPY = RI + '\\Images\\Postes\\install\\Unattend\\ImageUnattend.xml', CLIENT = RI + '\\WdsClientUnattend\\WDSClientUnattend.xml';
const FAULTS = ['wds_relais', 'wds_relais_remplace', 'wds_repond', 'wds_option60', 'wds_win11', 'wds_pilote', 'wds_droits', 'wds_jonction', 'wds_catalogue', 'wds_unattend_lisible', 'wds_mains_libres'];
const mineOf = d => /^wds_/.test(d.id);

/* ------------------------------------------------------------------ outils de jeu */
const session = (m, dev, sam) => { const r = AD.logon(m.W, dev, sam, AD.userOf(m.W.d(DC).win.ad, sam).pwd); if (r.ok) AD.sessionStart(m.W, dev, sam, r); };
function mkPlay(m) {
  const env = new SIM.emu.Env(m.W, { act: x => m.act(x) }); const shells = {};
  const ps = dev => shells[dev] || (session(m, dev, 'Administrateur'), shells[dev] = SIM.emu.openWinShell(env, dev, { elevated: true, user: 'Administrateur' }).exec('powershell').push);
  /* une ligne, puis les réponses aux invites */
  const run = (dev, line, ...answers) => { now += 4000; const sh = typeof dev === 'string' ? ps(dev) : dev; let r = sh.exec(line); let o = text(r); answers.forEach(a => { r = sh.exec(a); o += '\n' + text(r); }); m.check(); return o; };
  const ios = (...lines) => { now += 4000; const s = SIM.emu.openIos(env, 'SW-T1', { via: 'console', priv: 15 }); const o = lines.map(l => text(s.exec(l))).join('\n'); m.check(); return o; };
  const vlan20 = (...l) => ios.apply(null, ['configure terminal', 'interface vlan 20'].concat(l, 'end'));
  /* le poste neuf démarre sur le réseau et le technicien répond aux écrans, comme dans src/ui/69c-bare.js */
  const deploy = o => { now += 4000; const r = WD.run(m.W, N, Object.assign({ user: TECH, pwd: PWD }, o)); env.obs('deploy:' + N, r.ok); m.check(); return r; };
  /* invite Maj+F10 du poste (Windows PE, ou Windows installé) */
  const pe = line => { const d = m.W.d(N), oobe = !!d.bare.os; const s = SIM.emu.openPeShell(env, N, { oobe, nic: oobe || WD.nicOk(d, WD.bootList(m.W.d(S))[0]) }); return text(s.exec(line)); };
  const wait = sec => { env.advance(sec); m.check(); };
  return { env, ps, run, ios, vlan20, deploy, pe, wait };
}
const st = m => m.parts.map(p => p.rt.status).join(',');
const KO = m => m.parts[0].rt.probes.filter(p => !p.ok).map(p => p.id).join();
const closed = m => m.state === 'done' && m.result.kind === 'resolved';
const mission = (id, o) => { now = 0; const m = G.create(Object.assign({ seed: 'f1', level: 'confirme', mode: 'free', faultId: id, clock, profile: blank() }, o || {})); m.check(); return m; };
const play = (id, o) => { const m = mission(id, o); return [m, mkPlay(m)]; };
const world = () => { const W = SIM.buildHealthyWorld({ seed: 1 }); F.runSteps(W, SIM.WORLDS.ch16.steps); return W; };
/* chaque variante d'une panne, une fois : clé -> mission */
const variants = (id, key, count, fn) => { const seen = new Set(); for (let s = 0; s < 60 && seen.size < count; s++) { const m = mission(id, { seed: 'v' + s }); const k = key(m); if (seen.has(k)) continue; seen.add(k); fn(m, mkPlay(m), k); } ok(seen.size === count, id + ' : ' + count + ' variantes tirées (' + [...seen].join(', ') + ')'); };

/* ------------------------------------------------------------------ A. isolation */
if (want('A')) {
  console.log('== A. isolation');
  const mine = SIM.faults.filter(mineOf);
  ok(mine.length === 12 && mine.every(d => d.track === 'securisation'), 'douze missions, toutes du parcours « securisation »');
  ok(mine.filter(d => d.kind === 'setup').length === 1 && mine.filter(d => d.base === 'ch16').map(d => d.id).sort().join() === FAULTS.slice().sort().join(), 'une mise en place, onze pannes sur le monde de référence ch16');
  ok(mine.filter(d => d.kind !== 'setup').every(d => d.origin === 'vécue' || d.origin === 'classique') && mine.filter(d => d.origin === 'vécue').map(d => d.id).sort().join() === 'wds_catalogue,wds_unattend_lisible', 'chaque panne dit son origine : deux vécues, neuf classiques');
  const H = SIM.buildHealthyWorld({ seed: 1 });
  ok(!H.dev[S] && !H.dev[N] && !/srv-wds|pc-neuf|dep-mercier|GG_Deploiement/i.test(JSON.stringify(Object.keys(H.dev).map(k => { const d = Object.assign({}, H.dev[k]); delete d._rt; return d; }))), 'le monde sain ne porte aucune trace du chapitre');
  ok(H.dev['SW-T1'].svi.Vlan20.helpers.join() === '10.10.10.10', 'monde sain : un seul relais sur le VLAN 20');
  let leak = 0; for (let lv = 1; lv <= 4; lv++) for (let s = 0; s < 150; s++) if (mineOf(G.pick(lv, 'a' + s, blank(), {}))) leak++;
  ok(leak === 0, 'Game.pick : jamais une panne du chapitre 16 sur 600 tirages');
  ok(F.bundleCandidates().every(d => !mineOf(d)), 'missions composées : aucune panne du chapitre 16');
  let bl = 0; ['admin', 'cyber', 'chaos'].forEach(lvl => { for (let s = 0; s < 12; s++) if (mission(undefined, { seed: 'z' + s, level: lvl }).parts.some(mineOf)) bl++; });
  ok(bl === 0, 'Admin / Cyber / Chaos : aucune panne du chapitre 16 sur 36 tickets');
  let sk = 0; ['dhcp-relay', 'dhcp', 'ad-install', 'ntfs-partage', 'diag'].forEach(skill => { for (let s = 0; s < 20; s++) if (mission(undefined, { seed: 'k' + s, skill }).parts.some(mineOf)) sk++; });
  ok(sk === 0, 'compétence imposée : jamais une panne du chapitre 16');
}

/* ------------------------------------------------------------------ B. campagne */
if (want('B')) {
  console.log('== B. campagne');
  /* les chapitres de sécurisation s'ouvrent dans l'ordre : on réussit tous ceux qui existent avant le 16 */
  const p = G.cleanProfile(null); for (let i = 1; i <= 11; i++) p.camp.exams[i] = 80;
  const before = C.ext().map(c => c.n).filter(k => k < 16); before.slice(0, -1).forEach(k => { p.camp.exams[k] = 80; });
  ok(before.length > 0 && !C.chapterState(p, 16).unlocked, 'chapitre 16 verrouillé tant que l’examen du chapitre précédent n’est pas réussi'); p.camp.exams[before[before.length - 1]] = 80;
  const s = C.chapterState(p, 16);
  ok(s.unlocked && s.setup === 'wds_mise_en_place' && !s.setupDone && !s.examReady && s.pool === 11 && s.need === 6, 'chapitre 16 ouvert : mise en place à faire, 11 pannes, 6 à valider');
  ok(C.next(p, 16, 's1').faultId === 'wds_mise_en_place', 'premier ticket : la mise en place');
  p.camp.ok.wds_mise_en_place = 100; const nx = C.next(p, 16, 's2'); ok(['wds_relais', 'wds_repond'].indexOf(nx.faultId) >= 0, 'ensuite, une panne de niveau 1 : ' + nx.faultId);
  FAULTS.slice(0, 5).forEach(id => { p.camp.ok[id] = 90; }); ok(!C.chapterState(p, 16).examReady, '5 pannes validées : examen fermé');
  p.camp.ok[FAULTS[5]] = 90; ok(C.chapterState(p, 16).examReady, '6 pannes validées : examen ouvert');
  ok(FAULTS.indexOf(C.exam(p, 16, 'e1', { k: 0 }).faultId) >= 0 && C.examSet(16).every(t => t.anchor !== 'wds_mise_en_place'), 'examen : une panne du chapitre, jamais la mise en place');
  ok(C.chapters().map(c => C.pool(c.n).length).join() === '13,24,32,15,22,14,29,12,9,16,4', 'effectifs des 11 chapitres d’origine inchangés');
  FAULTS.concat('wds_mise_en_place').forEach(id => { const m = mission(id, { camp: { ch: 16 } }); const sc = C.missionScope(m); ok([S, N, 'SW-T1', 'PC-01', DC].every(x => sc.devs.indexOf(x) >= 0), id + ' : SRV-WDS et PC-NEUF dans le périmètre affiché'); });
}

/* ------------------------------------------------------------------ C. moteur */
if (want('C')) {
  console.log('== C. moteur');
  let W = world(); const go = o => WD.run(W, N, Object.assign({ user: TECH, pwd: PWD }, o)); const rt = () => W.touch('test'); const c = () => WD.cfg(W.d(S));
  let r = go(); ok(r.ok && r.os.name === 'DEP-MERCIER1' && r.os.domain === DOM && r.os.tz === 'Romance Standard Time', 'monde de référence : PC-NEUF s’installe et rejoint le domaine sous le nom DEP-MERCIER1');
  const comp = () => W.d(DC).win.ad.computers.filter(x => /^DEP-MERCIER/.test(x.name)).map(x => x.name).join(); ok(comp() === 'DEP-MERCIER1', 'le compte d’ordinateur est créé dans l’annuaire'); r = go(); ok(comp().split(',').length <= 2 && r.ok, 'redéployer le même poste fonctionne encore (' + comp() + ')');
  /* codes PXE, dans l'ordre où le micrologiciel les rencontre */
  const pxe = () => WD.pxe(W, N); W = world(); ok(pxe().ok && pxe().server === S && /^10\.10\.20\./.test(pxe().ip), 'PXE : adresse du VLAN 20 et serveur SRV-WDS');
  W.d(N).ifaces.Ethernet0.cable.plugged = false; rt(); ok(pxe().code === 'PXE-E12', 'câble débranché : PXE-E12'); W.d(N).ifaces.Ethernet0.cable.plugged = true; rt();
  W.d(N).phys.on = false; rt(); ok(pxe().stage === 'power', 'poste éteint : aucun démarrage'); W.d(N).phys.on = true; rt();
  const hp = W.dev['SW-T1'].svi.Vlan20; hp.helpers = ['10.10.10.10']; rt(); ok(pxe().code === 'PXE-E16' && !/Station IP/.test(pxe().lines.join()), 'relais vers WDS absent : PXE-E16 sans adresse affichée'); hp.helpers = ['10.10.10.40']; rt(); ok(pxe().code === 'PXE-E16', 'relais vers DHCP absent : PXE-E16 aussi'); hp.helpers = []; rt(); ok(pxe().code === 'PXE-E18', 'aucun relais : aucune réponse, PXE-E18');
  hp.helpers = ['10.10.10.40', '10.10.10.10']; rt(); ok(pxe().ok, 'l’ordre des relais ne compte pas');
  const op = W.d(DC).win.dhcp.scopes.find(x => x.id === '10.10.20.0').options; op['60'] = 'PXEClient'; rt(); ok(pxe().code === 'PXE-E16' && /Station IP address is 10\.10\.20\./.test(pxe().lines.join()), 'option 60 sur le seul DHCP : adresse affichée, puis PXE-E16'); delete op['60']; rt();
  c().answer = 'Known'; rt(); ok(!pxe().ok, 'réponse aux clients connus : un poste neuf est ignoré'); c().answer = 'All';
  W.d(S).phys = W.d(S).phys || {}; const on = W.d(S).phys.on; W.d(S).phys.on = false; rt(); ok(!pxe().ok, 'SRV-WDS éteint : pas de démarrage'); W.d(S).phys.on = on; rt(); ok(pxe().ok, 'SRV-WDS rallumé : le démarrage revient');
  /* identifiants */
  ok(go({ pwd: 'faux' }).stage === 'login' && go({ user: 'inconnu' }).stage === 'login' && go({ user: 'SRV-WDS\\' + TECH }).stage === 'login', 'mot de passe faux, compte inconnu, mauvais domaine : refusés');
  ok(['TOULOUSE\\' + TECH, 'toulouse.local\\' + TECH, TECH + '@toulouse.local', TECH.toUpperCase()].every(user => go({ user }).ok), 'NOM\\compte, domaine.complet\\compte, UPN et majuscules : acceptés');
  AD.userOf(W.d(DC).win.ad, TECH).enabled = false; rt(); ok(go().stage === 'login', 'compte désactivé : refusé'); AD.userOf(W.d(DC).win.ad, TECH).enabled = true; rt();
  ok(go({ user: 'a.martin', pwd: AD.userOf(W.d(DC).win.ad, 'a.martin').pwd }).code !== 'badpwd', 'un compte ordinaire s’authentifie (la liste des images dépend ensuite de ses droits)');
  /* analyse d'un fichier de réponses */
  const good = SIM.ch16.unatt(); ok(WD.xmlOk(good) && WD.parse(good).ok, 'modèle : XML bien formé et lisible'); ok(WD.secretsIn(good).length === 0, 'modèle : aucun mot de passe'); ok(!WD.parse(good.replace('</Credentials>', '')).ok, 'balise fermante manquante : fichier refusé');
  ok(WD.secretsIn(SIM.ch16.unatt({ pwd: 'Secret#1' })).length === 1 && WD.secretsIn('<a><!-- <Password>x</Password> --></a>').length === 0, 'mot de passe en clair repéré, commentaire ignoré');
  W = world(); const v = W.d(S)._rt.userFiles[COPY]; ok(typeof v === 'string', 'WDS garde sa propre copie du fichier de réponses, sous l’image');
  WD.write(W.d(S), COPY, '<unattend>'); rt(); ok(go().stage === 'unattend', 'fichier de réponses mal formé : l’installation s’arrête'); WD.write(W.d(S), COPY, v); rt(); ok(go().ok, 'fichier remis : l’installation repart');
  /* sonde à blanc : la vérification d'une mission ne modifie rien */
  W = world(); const snap = JSON.stringify(W.d(DC).win.ad.computers); WD.run(W, N, { user: TECH, pwd: PWD, dry: true }); ok(JSON.stringify(W.d(DC).win.ad.computers) === snap && W.d(N).bare.os === null, 'essai à blanc (sondes) : ni poste installé, ni compte d’ordinateur créé');
}

/* ------------------------------------------------------------------ D. mise en place */
const buildSrv = o => ['Install-WindowsFeature WDS -IncludeManagementTools', 'wdsutil /Initialize-Server /RemInst:"D:\\RemoteInstall"', 'wdsutil /Set-Server /AnswerClients:All', 'Import-WdsBootImage -Path ' + W10 + 'boot.wim', 'New-WdsInstallImageGroup -Name Postes', 'Import-WdsInstallImage -Path ' + W10 + 'install.wim -ImageGroup Postes -ImageName "' + PRO + '" -UnattendFile ' + TPL].forEach(l => o.run(S, l));
if (want('D')) {
  console.log('== D. mise en place jouée au terminal');
  let [m, o] = play('wds_mise_en_place', { camp: { ch: 16, setup: true } }), t; const pt = m.parts[0];
  ok(pt.rt.probes.filter(p => p.ok).length === 0, 'départ : aucun objectif atteint (' + pt.rt.probes.length + ' objectifs)'); ok(!/wdsutil|helper|Import-/.test(pt.verifyText), 'le critère de clôture ne donne pas les commandes de construction');
  ok(/n’est pas reconnu/.test(o.run(S, 'Get-WdsBootImage')), 'sans le rôle, les applets WDS n’existent pas');
  t = o.run(S, 'Install-WindowsFeature WDS -IncludeManagementTools'); ok(/Success/.test(t) && /True/.test(t), 'rôle installé'); ok(/NoChangeNeeded/.test(o.run(S, 'Install-WindowsFeature WDS')), 'rejouée : NoChangeNeeded');
  ok(WD.cfg(m.W.d(S)).init !== true && !/réussi/.test(o.run(S, 'Import-WdsBootImage -Path ' + W10 + 'boot.wim')), 'serveur non configuré : aucune image ne peut être ajoutée'); o.run(S, 'wdsutil /Initialize-Server /RemInst:"E:\\RemoteInstall"'); ok(!WD.cfg(m.W.d(S)).init, 'volume E: inexistant : refusé');
  o.run(S, 'wdsutil /Initialize-Server /RemInst:"C:\\RemoteInstall"'); ok(/p3/.test(KO(m)), 'RemoteInstall sur C: : objectif non atteint'); o.run(S, 'wdsutil /Uninitialize-Server'); o.run(S, 'wdsutil /Initialize-Server /RemInst:"D:\\RemoteInstall"'); ok(WD.cfg(m.W.d(S)).remInst === RI, 'on peut revenir en arrière et recommencer sur D:');
  ok(!o.deploy().ok, 'NEUTRALISATION : serveur configuré sans image ni relais, le poste ne démarre pas');
  o.run(S, 'wdsutil /Set-Server /AnswerClients:All'); o.run(S, 'Import-WdsBootImage -Path ' + W10 + 'install.wim'); ok(WD.cfg(m.W.d(S)).boot.length === 0, 'install.wim refusé comme image de démarrage'); o.run(S, 'Import-WdsBootImage -Path ' + W10 + 'boot.wim'); ok(WD.cfg(m.W.d(S)).boot.length === 1, 'boot.wim importé');
  o.run(S, 'New-WdsInstallImageGroup -Name Postes'); t = o.run(S, 'Get-WindowsImage -ImagePath ' + W10 + 'install.wim'); ok((t.match(/ImageName\s*:/g) || []).length === 3, 'Get-WindowsImage : trois éditions dans install.wim');
  o.run(S, 'Import-WdsInstallImage -Path ' + W10 + 'install.wim -ImageGroup Postes -ImageName "' + PRO + '"'); ok(st(m) === 'active', 'image sans fichier de réponses : pas fini'); o.vlan20('ip helper-address 10.10.10.40');
  let r = o.deploy(); ok(!closed(m), 'NEUTRALISATION : déploiement sans fichier de réponses, mission toujours ouverte (' + KO(m) + ')');
  o.run(S, 'Set-WdsInstallImage -ImageName "' + PRO + '" -ImageGroup Postes -UnattendFile ' + TPL); ok(KO(m) === '' && st(m) === 'fixed' && m.state === 'running', 'objectifs atteints, pas close avant le déploiement de preuve');
  o.deploy({ pwd: 'faux' }); ok(m.state === 'running', 'NEUTRALISATION : un déploiement refusé ne clôt rien'); r = o.deploy(); ok(r.ok && closed(m) && m.result.passed && m.result.total === 100, 'PC-NEUF déployé : mission close, 100 (' + (m.result && m.result.total) + ')');
  ok(/DEP-MERCIER1/.test(o.run(DC, 'Get-ADComputer -Identity DEP-MERCIER1')), 'le poste est dans l’annuaire');
  /* relais oublié, relais remplacé */
  [m, o] = play('wds_mise_en_place'); buildSrv(o); r = o.deploy(); ok(r.code === 'PXE-E16' && !closed(m), 'NEUTRALISATION : tout sauf le relais, PXE-E16'); o.vlan20('no ip helper-address 10.10.10.10', 'ip helper-address 10.10.10.40'); r = o.deploy(); ok(!r.ok && !closed(m), 'NEUTRALISATION : relais DHCP remplacé, le poste n’a plus d’adresse');
  o.vlan20('ip helper-address 10.10.10.10'); o.deploy(); ok(closed(m), 'les deux relais : close');
  /* Windows 11, mot de passe en dur */
  [m, o] = play('wds_mise_en_place'); buildSrv(o); o.vlan20('ip helper-address 10.10.10.40'); o.run(S, 'Remove-WdsBootImage -ImageName "' + SETUP + '" -Architecture X64'); o.run(S, 'Import-WdsBootImage -Path ' + W11 + 'boot.wim'); r = o.deploy(); ok(r.code === 'blocked' && !closed(m), 'image de démarrage Windows 11 : client WDS bloqué');
  [m, o] = play('wds_mise_en_place'); buildSrv(o); o.vlan20('ip helper-address 10.10.10.40'); WD.write(m.W.d(S), COPY, SIM.ch16.unatt({ user: 'Administrateur', dom: DOM, pwd: 'Adm!n2026' })); m.W.touch('t'); r = o.deploy(); ok(r.ok && !closed(m), 'mot de passe d’administrateur dans le fichier : le poste s’installe, la mission reste ouverte (' + KO(m) + ')');
  /* option 60 posée par habitude du TP */
  [m, o] = play('wds_mise_en_place'); buildSrv(o); o.vlan20('ip helper-address 10.10.10.40'); o.run(DC, 'Set-DhcpServerv4OptionValue -ScopeId 10.10.20.0 -OptionId 60 -Value PXEClient'); r = o.deploy(); if (r.ok) ok(false, 'option 60 posée sur SRV-DC1 : le poste devrait échouer'); else ok(!closed(m), 'option 60 posée sur SRV-DC1 : ' + r.code + ', mission ouverte');
  /* enregistrement */
  const q = G.cleanProfile(null); for (let i = 1; i <= 15; i++) q.camp.exams[i] = 80; [m, o] = play('wds_mise_en_place', { camp: { ch: 16, setup: true }, profile: q }); buildSrv(o); o.vlan20('ip helper-address 10.10.10.40'); o.deploy();
  const rec = closed(m) && G.record(m, q); ok(rec && C.setupDone(rec.profile, 16), 'Game.record : la mise en place ouvre les pannes du chapitre');
}

/* ------------------------------------------------------------------ E. pannes */
if (want('E')) {
  console.log('== E. les onze pannes, du ticket à la clôture');
  let m, o, t, r;
  /* wds_relais */
  variants('wds_relais', x => x.W.dev['SW-T1'].svi.Vlan20.helpers.join('+'), 2, (m, o, k) => {
    ok(o.deploy().code === 'PXE-E16' && st(m) === 'active', 'relais ' + k + ' : PXE-E16'); t = o.ios('show running-config interface vlan 20'); ok(/helper-address 10\.10\.10\.10/.test(t) && !/10\.10\.10\.40/.test(t), 'relais ' + k + ' : la ligne vers SRV-WDS manque');
    o.vlan20('ip helper-address 10.10.10.40'); ok(st(m) === 'fixed' && m.state === 'running', 'relais ' + k + ' : réparé (' + st(m) + ')'); o.deploy(); ok(closed(m), 'relais ' + k + ' : le déploiement clôt la mission'); });
  [m, o] = play('wds_relais'); o.vlan20('no ip helper-address 10.10.10.10', 'ip helper-address 10.10.10.40'); o.deploy(); ok(!closed(m) && st(m) !== 'fixed', 'relais : remplacer le relais DHCP n’est pas une réparation (' + st(m) + ')');
  /* wds_relais_remplace */
  [m, o] = play('wds_relais_remplace'); ok(/169\.254\./.test(o.run('PC-01', 'ipconfig /all')) && st(m) === 'active', 'relais remplacé : PC-01 est en 169.254'); o.vlan20('ip helper-address 10.10.10.10'); o.run('PC-01', 'ipconfig /renew'); ok(closed(m), 'relais remplacé : les deux relais et un bail renouvelé, close');
  [m, o] = play('wds_relais_remplace'); o.vlan20('no ip helper-address 10.10.10.40', 'ip helper-address 10.10.10.10'); o.run('PC-01', 'ipconfig /renew'); ok(!closed(m) && st(m) !== 'fixed', 'relais remplacé : réparer PC-01 en cassant WDS ne clôt pas (' + st(m) + ')');
  [m, o] = play('wds_relais_remplace'); o.run('PC-01', 'New-NetIPAddress -InterfaceAlias Ethernet0 -IPAddress 10.10.20.77 -PrefixLength 24 -DefaultGateway 10.10.20.1'); o.run('PC-01', 'ipconfig /renew'); ok(!closed(m), 'relais remplacé : adresse fixe sur PC-01, pas une réparation (' + st(m) + ')');
  /* wds_repond */
  variants('wds_repond', x => WD.cfg(x.W.d(S)).answer + '/' + x.W.d(S).win.svc.WDSServer.start, 3, (m, o, k) => {
    ok(o.deploy().code === 'PXE-E16', 'répond ' + k + ' : PXE-E16'); t = o.run(S, 'wdsutil /Get-Server /Show:Config'); ok(t.length > 80, 'répond ' + k + ' : la configuration se lit');
    if (/disabled/.test(k)) { ok(/Impossible de démarrer/.test(o.run(S, 'Start-Service WDSServer')), 'répond : un service désactivé ne démarre pas'); o.run(S, 'Set-Service WDSServer -StartupType Automatic'); ok(st(m) === 'active', 'répond : type de démarrage corrigé, service encore arrêté'); o.run(S, 'Start-Service WDSServer'); } else o.run(S, 'wdsutil /Set-Server /AnswerClients:All');
    ok(st(m) === 'fixed', 'répond ' + k + ' : réparé (' + st(m) + ')'); o.deploy(); ok(closed(m), 'répond ' + k + ' : close');
    if (/disabled/.test(k)) { const [m2, o2] = play('wds_repond', { seed: m.seed }); o2.run(S, 'Set-Service WDSServer -StartupType Manual'); o2.run(S, 'Start-Service WDSServer'); o2.deploy(); ok(!closed(m2) && st(m2) === 'workaround', 'répond : démarrage manuel = contournement (' + st(m2) + ')'); } });
  /* wds_option60 */
  [m, o] = play('wds_option60'); r = o.deploy(); ok(r.code === 'PXE-E16' && /Station IP/.test(r.lines.join()), 'option 60 : adresse affichée puis PXE-E16'); ok(/PXEClient/.test(o.run(DC, 'Get-DhcpServerv4OptionValue -ScopeId 10.10.20.0')), 'option 60 : visible dans les options de l’étendue');
  o.run(DC, 'Set-DhcpServerv4OptionValue -ScopeId 10.10.20.0 -OptionId 66 -Value 10.10.10.40'); ok(!o.deploy().ok && !closed(m), 'option 60 : ajouter la 66 ne répare rien'); o.run(DC, 'Remove-DhcpServerv4OptionValue -ScopeId 10.10.20.0 -OptionId 60'); ok(st(m) === 'fixed', 'option 60 retirée : réparée (' + st(m) + ')'); o.deploy(); ok(closed(m), 'option 60 : close');
  /* wds_win11 */
  [m, o] = play('wds_win11'); ok(o.deploy().code === 'blocked' && /26200/.test(o.run(S, 'Get-WdsBootImage')), 'win11 : client bloqué, version 26200 lisible'); o.run(S, 'Remove-WdsBootImage -ImageName "' + SETUP + '" -Architecture X64'); ok(!o.deploy().ok, 'win11 : sans aucune image, rien ne démarre'); o.run(S, 'Import-WdsBootImage -Path ' + W10 + 'boot.wim'); o.deploy(); ok(closed(m), 'win11 : boot.wim de Windows 10, close');
  [m, o] = play('wds_win11'); o.run(S, 'Import-WdsBootImage -Path ' + W10 + 'boot.wim -NewImageName "Windows 10 Setup (x64)" -DisplayOrder 1000'); r = o.deploy({ boot: 'Windows 10 Setup (x64)' }); ok(!closed(m) && st(m) !== 'fixed', 'win11 : garder les deux images = pas résolu (' + st(m) + ')');
  /* wds_pilote */
  const INF64 = 'D:\\Pilotes\\RTL8125\\WIN10\\64\\rt25cx21x64.inf', INF32 = 'D:\\Pilotes\\RTL8125\\WIN10\\32\\rt25cx21x86.inf', RTL = 'Realtek Gaming 2.5GbE Family Controller', addDrv = a => 'Add-WdsDriverPackage -Name "' + RTL + '" -Architecture ' + a + ' -ImageName "' + SETUP + '"';
  [m, o] = play('wds_pilote'); ok(o.deploy().code === 'nonic', 'pilote : Windows PE sans carte'); t = o.pe('ipconfig'); ok(/Configuration IP/.test(t) && !/IPv4|Ethernet/.test(t), 'pilote : Maj+F10, ipconfig ne montre aucune carte'); o.run(S, 'Import-WdsDriverPackage -Path D:\\Pilotes\\RTL8125\\setup.exe'); ok(WD.cfg(m.W.d(S)).drivers.length === 0, 'pilote : un .exe est refusé');
  o.run(S, 'Import-WdsDriverPackage -Path ' + INF32); o.run(S, addDrv('X86')); ok(o.deploy().code === 'nonic', 'pilote : la version 32 bits ne sert pas à une image 64 bits'); o.run(S, 'Import-WdsDriverPackage -Path ' + INF64); ok(o.deploy().code === 'nonic' && st(m) === 'active', 'pilote : importer sans ajouter à l’image de démarrage ne suffit pas'); o.run(S, addDrv('X64')); ok(st(m) === 'fixed', 'pilote : réparé (' + st(m) + ')'); o.deploy(); ok(closed(m), 'pilote : close');
  /* wds_droits */
  [m, o] = play('wds_droits'); ok(o.deploy().code === 'noimages', 'droits : liste vide pour le technicien'); ok(o.deploy({ user: 'Administrateur', pwd: AD.userOf(m.W.d(DC).win.ad, 'Administrateur').pwd }).ok && !closed(m), 'droits : l’Administrateur voit l’image, la mission ne se clôt pas pour autant (' + st(m) + ')'); t = o.run(S, 'icacls ' + RI + '\\Images\\Postes'); ok(!/GG_Deploiement/.test(t) && /Administrateurs/.test(t), 'droits : icacls montre l’absence du groupe');
  o.run(S, 'icacls ' + RI + '\\Images\\Postes /grant "TOULOUSE\\GG_Deploiement:(OI)(CI)RX"'); ok(st(m) === 'fixed', 'droits : réparé (' + st(m) + ')'); o.deploy(); ok(closed(m), 'droits : close');
  [m, o] = play('wds_droits'); o.run(DC, 'Add-ADGroupMember -Identity "Admins du domaine" -Members ' + TECH); r = o.deploy(); ok(r.ok && !closed(m) && st(m) === 'workaround', 'droits : technicien promu administrateur du domaine = contournement (' + st(m) + ')');
  /* wds_jonction */
  variants('wds_jonction', x => (/status: (0x\w+)/.exec(WD.netsetup(x.W, x.W.d(N))) || [])[1], 2, (m, o, k) => {
    ok(m.W.d(N).bare.os && !m.W.d(N).bare.os.domain, 'jonction ' + k + ' : le poste est installé, hors du domaine'); ok(o.pe('type C:\\Windows\\debug\\NetSetup.LOG').indexOf('status: ' + k) > 0, 'jonction ' + k + ' : le code se lit dans NetSetup.LOG'); r = o.deploy(); ok(r.code === 'nojoin' && !closed(m), 'jonction ' + k + ' : redéployer sans corriger échoue pareil');
    WD.write(m.W.d(S), TPL, SIM.ch16.unatt()); m.W.touch('t'); m.check(); ok(st(m) === 'active', 'jonction ' + k + ' : toucher au modèle ne change pas la copie de WDS'); o.run(S, 'Set-WdsInstallImage -ImageName "' + PRO + '" -ImageGroup Postes -UnattendFile ' + TPL + ' -OverwriteUnattend'); ok(st(m) === 'fixed', 'jonction ' + k + ' : réparée (' + st(m) + ')'); o.deploy(); ok(closed(m), 'jonction ' + k + ' : close'); });
  /* la correction à la main de la copie vaut réparation ; un mot de passe en dur, non */
  [m, o] = play('wds_jonction'); WD.write(m.W.d(S), COPY, SIM.ch16.unatt({ dom: 'TOULOUSE', join: DOM })); m.W.touch('t'); o.deploy(); ok(closed(m), 'jonction : domaine correct écrit en dur, identifiants en variables : accepté (' + st(m) + ')');
  [m, o] = play('wds_jonction'); WD.write(m.W.d(S), COPY, SIM.ch16.unatt({ dom: DOM, user: TECH, pwd: PWD })); m.W.touch('t'); o.deploy(); ok(!closed(m), 'jonction : mot de passe écrit dans le fichier, pas une réparation (' + st(m) + ')');
  /* wds_catalogue (la création du catalogue se fait dans WSIM : tests/ui/chantier-16.js) */
  [m, o] = play('wds_catalogue'); ok(!WD.catalog(m.W, m.W.d(S), 'D:\\WSIM\\copie-reference.wim', 'Windows 10 Pro FormaTech').ok, 'catalogue : la copie incomplète est refusée'); ok(/Res\.rwm/.test((t = o.run(S, 'dir ' + RI + '\\Images\\Postes'))), 'catalogue : Res.rwm est visible à côté du .wim');
  o.run(S, 'Export-WdsInstallImage -ImageName "Windows 10 Pro FormaTech" -ImageGroup Postes -Destination D:\\WSIM\\reference.wim'); ok(/reference\.wim/.test(o.run(S, 'dir D:\\WSIM')) && st(m) === 'active', 'catalogue : image exportée, catalogue encore à créer');
  r = WD.catalog(m.W, m.W.d(S), W10 + 'install.wim', PRO); m.check(); ok(st(m) === 'active', 'catalogue : celui d’une autre image ne compte pas'); r = WD.catalog(m.W, m.W.d(S), 'D:\\WSIM\\reference.wim', 'Windows 10 Pro FormaTech'); o.env.obs('wsim:' + S + ':Windows 10 Pro FormaTech', r.ok); m.check(); ok(r.ok && closed(m), 'catalogue : image exportée ouverte, close (' + st(m) + ')');
  /* wds_unattend_lisible */
  const NEWPWD = 'Set-ADAccountPassword -Identity adm-deploy -Reset -NewPassword (ConvertTo-SecureString "Zz9!nouveau-26x" -AsPlainText -Force)', OVER = 'Set-WdsInstallImage -ImageName "' + PRO + '" -ImageGroup Postes -UnattendFile ' + TPL + ' -OverwriteUnattend';
  [m, o] = play('wds_unattend_lisible'); const OLD = AD.userOf(m.W.d(DC).win.ad, 'adm-deploy').pwd; ok(o.run('PC-01', 'type \\\\SRV-WDS\\REMINST\\Images\\Postes\\install\\Unattend\\ImageUnattend.xml').indexOf(OLD) > 0, 'lisible : le mot de passe se lit depuis PC-01 par le partage'); o.run(S, OVER); o.deploy(); ok(!closed(m) && st(m) !== 'fixed', 'lisible : fichier nettoyé, mot de passe encore valable (' + st(m) + ')'); o.run(DC, NEWPWD); ok(st(m) === 'fixed', 'lisible : réparé (' + st(m) + ')'); o.deploy(); ok(closed(m), 'lisible : close');
  [m, o] = play('wds_unattend_lisible'); o.run(DC, NEWPWD); ok(st(m) === 'active' && !o.deploy().ok, 'lisible : changer le mot de passe seul casse la jonction et laisse le fichier'); o.run(S, OVER); o.deploy(); ok(closed(m), 'lisible : dans l’autre ordre, close aussi');
  [m, o] = play('wds_unattend_lisible'); o.run(S, OVER); o.run(DC, 'Disable-ADAccount -Identity adm-deploy'); o.deploy(); ok(closed(m), 'lisible : désactiver le compte vaut changer son mot de passe');
  [m, o] = play('wds_unattend_lisible'); o.run(DC, NEWPWD); WD.write(m.W.d(S), COPY, SIM.ch16.unatt({ dom: DOM, user: 'adm-deploy', pwd: 'Zz9!nouveau-26x' })); m.W.touch('t'); o.deploy(); ok(!closed(m) && st(m) !== 'fixed', 'lisible : nouveau mot de passe remis dans le fichier, refusé (' + st(m) + ')');
  [m, o] = play('wds_unattend_lisible'); o.run(DC, NEWPWD); WD.write(m.W.d(S), COPY, SIM.ch16.unatt({ dom: DOM, user: 'adm-deploy', pwd: Buffer.from('Zz9!nouveau-26xPassword', 'utf16le').toString('base64') })); m.W.touch('t'); o.deploy(); ok(!closed(m), 'lisible : mot de passe « encodé » en Base64, refusé aussi');
  /* wds_mains_libres : chaque geste manquant laisse la mission ouverte */
  const REG = 'reg add HKLM\\SYSTEM\\CurrentControlSet\\Services\\WdsServer\\Providers\\WdsImgSrv\\Unattend /v AllowHandsFreeFunctionality /t REG_DWORD /d 0 /f', DEL = 'del ' + CLIENT, POL = 'wdsutil /Set-Server /WdsUnattend /Policy:Disabled';
  [m, o] = play('wds_mains_libres'); ok(!!WD.auto(m.W.d(S)) && /0x1/.test(o.run(S, 'reg query HKLM\\SYSTEM\\CurrentControlSet\\Services\\WdsServer /s')), 'mains libres : valeur à 1, le serveur répond à la place du technicien');
  [[S, REG], [S, DEL], [S, POL], [DC, NEWPWD]].forEach(([d, l], i, a) => { o.run(d, l); if (i < a.length - 1) { o.deploy(); ok(!closed(m), 'mains libres : ' + (i + 1) + ' geste(s) sur 4, mission ouverte (' + KO(m) + ')'); } }); ok(st(m) === 'fixed' && !WD.auto(m.W.d(S)), 'mains libres : réparé (' + st(m) + ')'); o.deploy(); ok(closed(m), 'mains libres : déploiement assisté, close');
  [m, o] = play('wds_mains_libres'); o.run(S, REG); o.run(S, DEL); o.run(DC, NEWPWD); o.run(S, 'Stop-Service WDSServer'); m.check(); ok(!closed(m) && st(m) === 'workaround', 'mains libres : arrêter WDS = contournement (' + st(m) + ')');
  [m, o] = play('wds_mains_libres'); o.run(S, DEL); o.run(DC, NEWPWD); o.deploy(); ok(!closed(m) && KO(m) === 'p1', 'mains libres : la valeur de registre oubliée se voit (' + KO(m) + ')');
  /* neutralisation commune : attendre n'arrange rien, tester sans corriger non plus */
  FAULTS.forEach(id => { [m, o] = play(id); o.wait(3600); o.deploy(); ok(st(m) === 'active' && m.state === 'running', id + ' NEUTRALISATION : attendre une heure puis retester ne répare rien (' + st(m) + ')'); });
}

/* ------------------------------------------------------------------ F. terminaux */
if (want('F')) {
  console.log('== F. terminaux');
  let [m, o] = play('wds_relais'), t;
  ['/New-Namespace', '/Approve-AutoAddDevices', '/Export-Image', '/New-CaptureImage'].forEach(x => ok(/non géré/.test(o.run(S, 'wdsutil ' + x)), 'wdsutil ' + x + ' : « non géré », jamais une sortie inventée')); ok(!/non géré/.test(o.run(S, 'wdsutil /Get-Server /Show:Config')), 'wdsutil /Get-Server /Show:Config : gérée');
  ok(/n’est pas reconnu/.test(o.run('PC-01', 'wdsutil /Get-Server /Show:Config')), 'wdsutil absent d’un poste utilisateur'); ok(/non géré/.test(o.run(S, 'dism /Get-ImageInfo /ImageFile:' + W10 + 'boot.wim')), 'dism : réelle, dite non gérée');
  ok(/RemoteInstall|REMINST/.test(o.run(S, 'net share')), 'net share : le partage REMINST existe'); t = o.run(S, 'Get-WdsInstallImage'); ok(t.indexOf(PRO) > 0 && /Postes/.test(t), 'Get-WdsInstallImage : image et groupe');
  o.run(S, 'Remove-WdsInstallImage -ImageName "Inconnue" -ImageGroup Postes'); ok(WD.cfg(m.W.d(S)).groups[0].images.length === 1, 'supprimer une image inconnue ne supprime rien'); o.run(S, 'Import-WdsBootImage -Path D:\\absent.wim'); ok(WD.cfg(m.W.d(S)).boot.length === 1, 'fichier absent : rien n’est importé');
  o.run(S, 'Import-WdsInstallImage -Path ' + W10 + 'install.wim -ImageGroup Postes -ImageName "' + PRO + '"'); ok(WD.cfg(m.W.d(S)).groups[0].images.length <= 2, 'importer deux fois la même image : pas de panne du simulateur');
  /* entrées malmenées : une réponse, jamais une exception ni une fausse réussite */
  ['Install-WindowsFeature __proto__', 'Get-WdsInstallImage -ImageName', 'Import-WdsInstallImage -Path', 'Set-WdsInstallImage -ImageName "' + PRO + '" -UnattendFile C:\\absent.xml', 'Remove-DhcpServerv4OptionValue -OptionId abc'].forEach(l => { let r = ''; try { r = o.run(S, l); } catch (e) { r = 'EXCEPTION ' + e.message; } ok(r && !/EXCEPTION|Erreur interne|undefined/.test(r), l + ' : ' + r.split('\n')[0]); });
  const cmd = SIM.emu.openWinShell(o.env, S, { elevated: true, user: 'Administrateur' }); const c = l => o.run(cmd, l);
  ok(/ne gère que/.test(c('reg query HKLM')), 'reg query HKLM : pas de liste de clés inventée'); ok(/syntaxe/.test(c('copy')), 'copy sans argument : erreur de syntaxe'); ok(/Paramètre non valide/.test(c('icacls ' + RI + ' /grant')), 'icacls /grant sans compte : erreur, pas de panne du simulateur');
  ok(/chemin réseau/.test(c('dir \\\\absent\\x')) && /nom de réseau/.test(c('dir \\\\SRV-WDS\\ABSENT')) && /Boot/.test(c('dir \\\\SRV-WDS\\REMINST')), 'dir : serveur absent, partage absent et partage réel se distinguent'); ok(/UNC/.test(c('cd \\\\SRV-WDS\\REMINST')), 'cmd : cd refuse un chemin réseau');
  /* invite Maj+F10 */
  o.vlan20('ip helper-address 10.10.10.40'); o.deploy(); ok(/10\.10\.20\./.test(o.pe('ipconfig')), 'Maj+F10 après déploiement : ipconfig montre l’adresse'); ok(/srv-wds\.toulouse\.local \[10\.10\.10\.40\]/.test(o.pe('ping srv-wds')) && /Statistiques/.test(o.pe('ping 10.10.10.40')), 'Maj+F10 : ping par nom et par adresse'); ok(/non gérée/.test((() => { const [, o2] = play('wds_pilote'); o2.deploy(); return o2.pe('diskpart'); })()), 'Maj+F10 : diskpart, réelle, dite non gérée');
  /* secrets : le technicien n'est jamais trahi par l'affichage */
  [m, o] = play('wds_relais'); o.vlan20('ip helper-address 10.10.10.40'); const r = o.deploy(); ok(JSON.stringify([r.lines, r.os, o.pe('type C:\\Windows\\debug\\NetSetup.LOG'), o.run(S, 'type ' + COPY)]).indexOf(PWD) < 0, 'le mot de passe saisi n’apparaît ni à l’écran, ni dans NetSetup.LOG, ni dans le fichier de réponses');
  /* droits de lecture par le réseau */
  [m, o] = play('wds_droits'); session(m, 'PC-01', 'a.martin'); const u = SIM.emu.openWinShell(o.env, 'PC-01', { user: 'a.martin' }); t = o.run(u, 'dir \\\\SRV-WDS\\REMINST\\Images\\Postes'); ok(/refusé/i.test(t), 'dossier verrouillé : un compte ordinaire reçoit « Accès refusé » par le réseau (' + t.split('\n')[0] + ')');
  /* gestes trouvés en jouant le chapitre à l'écran */
  [m, o] = play('wds_mains_libres'); const CLI = RI + '\\WdsClientUnattend\\WDSClientUnattend.xml'; t = o.run(S, 'Get-ChildItem D:\\Pilotes -Recurse'); ok(/Répertoire : D:\\Pilotes\n/.test(t) && /Répertoire : D:\\Pilotes\\RTL8125\\WIN10\\64/.test(t) && /rt25cx21x64\.inf/.test(t), 'Get-ChildItem -Recurse : un tableau par sous-dossier');
  t = o.run(S, 'Get-ChildItem D:\\Pilotes -Recurse -Filter *.inf'); ok(/x64\.inf/.test(t) && /x86\.inf/.test(t) && !/\.sys|setup\.exe/.test(t), 'Get-ChildItem -Filter : seulement les fichiers demandés'); ok(/LisezMoi/.test(o.run(S, 'dir D:\\Pilotes\\RTL8125\\*.txt')), 'Get-ChildItem avec un joker');
  o.run(S, 'Remove-Item ' + CLI); ok(!WD.hasFile(m.W.d(S), CLI) && !/xml/.test(o.run(S, 'dir ' + RI + '\\WdsClientUnattend')), 'Remove-Item supprime le fichier'); ok(/ItemNotFound/.test(o.run(S, 'Remove-Item ' + CLI)), 'le supprimer deux fois : introuvable');
  ok(/non gérée/.test(o.run(S, 'Remove-Item D:\\Pilotes -Recurse')) && /non gérée/.test(o.run(S, 'Remove-Item D:\\Pilotes\\*')) && /RTL8125/.test(o.run(S, 'dir D:\\Pilotes')), 'supprimer un dossier ou un joker : annoncé non géré, rien ne disparaît'); ok(WD.remove(m.W, m.W.d('PC-01'), 'C:\\Windows\\System32\\drivers\\etc\\hosts') !== true, 'hosts ne se supprime pas');
  const B11 = 'D:\\Sources\\Win11_25H2\\sources\\boot.wim'; o.run(S, 'cmd /c del ' + B11); SIM.emu.openWinShell(o.env, S, { elevated: true, user: 'Administrateur' }).exec('del ' + B11); ok(!WD.hasFile(m.W.d(S), B11) && !WD.wim(m.W.d(S), B11), 'del : l’image supprimée n’existe plus nulle part');
  [m, o] = play('wds_catalogue'); const sz = f => WD.sizeOf(m.W.d(S), f), GR = RI + '\\Images\\Postes\\'; ok(sz(GR + 'Res.rwm') > 4e9 && sz(GR + 'reference.wim') < 1e5 && sz('D:\\WSIM\\copie-reference.wim') < 1e5 && sz(W10 + 'install.wim') > 4e9, 'tailles : la description pèse quelques Ko, les données plusieurs Go');
  o.run(S, 'Export-WdsInstallImage -ImageName "Windows 10 Pro FormaTech" -ImageGroup Postes -Destination D:\\WSIM\\complete.wim'); ok(sz('D:\\WSIM\\complete.wim') > 4e9, 'l’image exportée est complète, et cela se voit à sa taille');
  [m, o] = play('wds_jonction'); const sh = SIM.emu.openPeShell(o.env, N, { oobe: true }); const q = l => text(sh.exec(l)); q('cd \\Windows\\debug'); ok(sh.prompt() === 'C:\\Windows\\debug>' && /NetpDoDomainJoin/.test(q('type NetSetup.LOG')), 'poste installé : cd puis type avec un nom relatif'); ok(/non gérée/.test(q('nltest /dsgetdc:toulouse.local')) && /n’est pas reconnu/.test(q('constructor')) && /n’est pas reconnu/.test(q('blabla')), 'poste installé : commande réelle annoncée, commande inventée inconnue');
  ok(!new RegExp(PWD).test(JSON.stringify(SIM.faults.filter(mineOf).map(d => [d.ticket, d.verifyText, d.steps, d.hints, d.solution]))), 'aucun mot de passe dans les tickets'); ok(SIM.vaultFor(m.W).some(c => c.user === TECH && c.secret === PWD) && !SIM.vaultFor(null).some(c => c.user === TECH), 'mot de passe du technicien dans Identifiants, seulement dans ce chapitre');
  /* monde d'origine */
  m = mission('dns_svc'); o = mkPlay(m); ok(/n’est pas reconnu/.test(o.run(DC, 'wdsutil /Get-Server /Show:Config')), 'monde d’origine : pas de wdsutil sur SRV-DC1');
}
console.log('\n' + n + ' contrôles, ' + bad + ' échec' + (bad > 1 ? 's' : ''));
process.exit(bad ? 1 : 0);
