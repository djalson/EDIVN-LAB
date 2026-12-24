/* ============================================================================
   Chapitre 15 (parcours Sécurisation) : audit et centralisation des journaux. Voir docs/CHANTIERS.md.
   Contrôles :
     A. isolation : aucun tirage d'origine ne sert le chapitre, le monde sain n'est pas touché ;
     B. campagne : ouverture après les chapitres de sécurisation précédents, mise en place d'abord, examen ;
     C. moteur : quelle stratégie d'audit gagne (GPO, option de priorité, auditpol), taille du journal, jeton de SERVICE RÉSEAU, transfert ;
     D. mise en place jouée avec de VRAIES commandes, avec ses pièges (modèle XML, WinRM au lieu du redémarrage) ;
     E. chaque panne : symptôme lu au terminal, correction, clôture par la preuve ; contournements reconnus ; tester sans corriger ne ferme rien ;
     F. terminaux : erreurs, droits, options réelles « non gérées », rien d'inventé.
   ============================================================================ */
'use strict';
const SIM = require('./load.js')(); const AD = SIM.ad, G = SIM.game, F = SIM.fault, C = SIM.camp, AU = SIM.audit;
let bad = 0, n = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('  ✗ ' + m); } else if (process.env.V) console.log('  ✓ ' + m); };
const text = r => r.out.map(x => x.t).join('\n');
let now = 0; const clock = () => now;
const blank = () => ({ done: {}, skills: {}, badges: [], history: [], best: {} });
const DC = 'SRV-DC1', COL = 'SRV-FIC', SETUP = 'audit_mise_en_place', SUB = 'WEF-DC-Securite';
const DDCP = 'Default Domain Controllers Policy', DDP = 'Default Domain Policy', WEFG = 'GPO-WEF-Sources';
const REQ = ['cptuser', 'grpsecu', 'ouvrir', 'kerbauth', 'modifaudit'], IDS = [1102, 4625, 4720, 4724, 4726, 4727, 4728, 4729, 4730, 4732, 4740, 4756, 4771];
const URL_OK = 'Server=http://srv-fic.toulouse.local:5985/wsman/SubscriptionManager/WEC,Refresh=60';
const Q = ids => '"<QueryList><Query Id=\'0\'><Select Path=\'Security\'>*[System[(' + ids.map(i => 'EventID=' + i).join(' or ') + ')]]</Select></Query></QueryList>"';
const FAULTS = SIM.faults.filter(d => /^audit_/.test(d.id) && d.kind !== 'setup').map(d => d.id);

/* ------------------------------------------------------------------ outils de jeu */
function play(id, o) {
  o = o || {}; const m = G.create(Object.assign({ seed: 's1', level: 'confirme', mode: 'free', faultId: id, clock, profile: blank() }, o)); m.check();
  const env = new SIM.emu.Env(m.W, { act: x => m.act(x) }); const shells = {};
  const sh = dev => shells[dev] || (shells[dev] = SIM.emu.openWinShell(env, dev, { elevated: true, user: 'Administrateur' }).exec('powershell').push);
  const run = (dev, line) => { now += 4000; const t = text(sh(dev).exec(line)); m.check(); return t; };
  const pc = {
    m, env, run, sh, dc: l => run(DC, l), col: l => run(COL, l), A: m.W.dev[DC].win.ad,
    /* une modification dans l'éditeur de GPO (jouée à la souris par tests/ui/chantier-15.js) */
    gpo: (name, k, v) => { AU.gpoSet(pc.A, name, k, v); m.W.touch('gpo'); m.check(); },
    wait: s => { now += s * 1000; SIM.sched.advance(m.W, s); m.W.touch('tick'); m.check(); },
    st: () => m.parts[0].rt.status, ko: () => m.parts[0].rt.probes.filter(p => !p.ok).map(p => p.id).join(),
    closed: () => m.state === 'done' && m.result.kind === 'resolved', res: () => m.state + ' ' + pc.st() + ' ' + (m.result ? m.result.kind + ' ' + m.result.total : ''),
    fwd: x => run(COL, 'Get-WinEvent -LogName ForwardedEvents' + (x ? ' ' + x : ''))
  };
  return pc;
}
const has = (t, id) => new RegExp('\\s' + id + '\\s').test(t);
const step = (W, s) => F.runSteps(W, [s], {});
const world = steps => { const W = SIM.buildHealthyWorld({ seed: 1 }); F.runSteps(W, SIM.WORLDS.ch15.steps, {}); if (steps) F.runSteps(W, steps, {}); return W; };
const gpup = { do: 'gpupdate', dev: DC, user: 'Administrateur' };
const tick = (W, s) => { SIM.sched.advance(W, s); W.touch('tick'); };
const logOf = (W, dev, ch) => ((W.dev[dev]._rt.logs || {})[ch] || []);
const addUser = (W, sam) => { W.dev[DC].win.ad.users.push({ sam, name: sam, ou: 'CN=Users,DC=toulouse,DC=local', enabled: true, pwd: 'Test-Audit#2026', pwdSetDays: 0 }); W.touch('aduser'); };
const fwdIds = W => logOf(W, COL, AU.CH.FWD).filter(e => e.live).map(e => e.id);

/* ------------------------------------------------------------------ A. isolation */
console.log('== A. isolation du chapitre 15');
{
  const all = SIM.faults.filter(d => /^audit_/.test(d.id));
  ok(all.length === 10 && all.every(d => d.track === 'securisation'), 'dix missions, toutes du parcours « securisation »');
  ok(all.filter(d => d.kind === 'setup').length === 1 && FAULTS.length === 9 && all.filter(d => d.kind !== 'setup').every(d => d.base === 'ch15'), 'une mise en place, neuf pannes sur le monde de référence ch15');
  ok(all.every(d => ['vécue', 'constat', 'classique'].indexOf(d.origin) >= 0), 'chaque mission dit si elle est vécue, constatée ou classique');
  const lv = FAULTS.map(id => SIM.faults.find(d => d.id === id).level); ok(lv.join() === lv.slice().sort((a, b) => a - b).join() && lv[0] === 1 && lv[8] === 4, 'les pannes montent d’échelon : ' + lv.join());
  ok(all.every(d => d.hints.length === 3), 'trois indices par mission');
  let leaked = 0; for (let l = 1; l <= 4; l++) for (let s = 0; s < 150; s++) if (/^audit_/.test(G.pick(l, 'a' + s, blank(), {}).id)) leaked++;
  ok(leaked === 0 && F.bundleCandidates().every(d => !/^audit_/.test(d.id)), 'aucun tirage d’origine ne sert le chapitre 15');
  ok(play('audit_journal_ecrase').m.parts[0].id === 'audit_journal_ecrase', 'demandée par son identifiant, une panne du chapitre est servie');
  const W = SIM.buildHealthyWorld({ seed: 1 });
  ok(!AU.on(W) && Object.keys(W.dev).every(k => !W.dev[k].win || (!W.dev[k].win.audit && !W.dev[k].win.wec)), 'monde sain : ni audit ni collecteur modélisés, rien ne change pour les 11 premiers chapitres');
  const n0 = logOf(W, DC, AU.CH.SEC).length; addUser(W, 'x'); ok(logOf(W, DC, AU.CH.SEC).length === n0, 'monde sain : le moteur d’audit n’écrit aucun événement');
}

/* ------------------------------------------------------------------ B. campagne */
console.log('== B. campagne : ouverture, mise en place d’abord, examen');
{
  const p = G.cleanProfile(null), prev = C.ext().map(c => c.n).filter(x => x < 15);
  for (let i = 1; i <= C.last(); i++) p.camp.exams[i] = 80;
  if (prev.length) ok(!C.chapterState(p, 15).unlocked, 'campagne finie mais chapitres ' + prev.join(', ') + ' à faire : le chapitre 15 reste verrouillé');
  prev.forEach(x => { p.camp.exams[x] = 80; }); const s = C.chapterState(p, 15);
  ok(s.unlocked && s.setup === SETUP && !s.setupDone && !s.examReady && s.pool === 9 && s.need === 6, 'chapitre 15 ouvert : mise en place à faire, 9 pannes, 6 à valider');
  ok(C.next(p, 15, 'a').faultId === SETUP, 'premier ticket : la mise en place');
  p.camp.ok[SETUP] = 100; ok(FAULTS.indexOf(C.next(p, 15, 'b').faultId) >= 0, 'ensuite, une panne du chapitre');
  FAULTS.slice(0, 5).forEach(id => { p.camp.ok[id] = 90; }); ok(!C.chapterState(p, 15).examReady, '5 pannes validées : examen encore fermé');
  p.camp.ok[FAULTS[5]] = 90; ok(C.chapterState(p, 15).examReady, '6 pannes validées : l’examen s’ouvre');
  ok(C.examSet(15).every(t => t.anchor !== SETUP) && FAULTS.indexOf(C.exam(p, 15, 'e', { k: 0 }).faultId) >= 0, 'l’examen tire une panne, jamais la mise en place');
}

/* ------------------------------------------------------------------ C. moteur */
console.log('== C. moteur : stratégie gagnante, journal, jeton, transfert');
{
  const A = W => W.dev[DC].win.ad, eff = W => AU.effective(W.dev[DC]);
  const gp = (id, name, order, settings) => ({ id, name, enabled: true, userEnabled: true, compEnabled: true, links: [{ target: 'OU=Domain Controllers,DC=toulouse,DC=local', enforced: false, enabled: true, order }], secFilter: ['Utilisateurs authentifiés'], readers: ['Utilisateurs authentifiés'], settings });
  let W = world(); ok(REQ.every(k => eff(W)[k] === 'SF'), 'monde de référence : les cinq sous-catégories en Succès et Échec');
  ok(AU.SUBS.filter(x => REQ.indexOf(x.key) < 0).every(x => (eff(W)[x.key] || '') === ''), 'audit avancé reçu par GPO : une sous-catégorie que personne ne définit n’est plus auditée (FAQ Microsoft)');
  ok(AU.SUBS.every(x => AU.compute({}, null)[x.key] === x.def), 'sans GPO d’audit : valeurs d’usine');
  /* deux GPO sur la même sous-catégorie : la prioritaire remplace, elle n'ajoute pas */
  A(W).gpos.push(gp('GX', 'GPO-X', 9, [])); AU.gpoSet(A(W), 'GPO-X', 'audit.adv.cptuser', 'F'); step(W, gpup); ok(eff(W).cptuser === 'SF', 'GPO moins prioritaire : sans effet');
  A(W).gpos.find(x => x.name === 'GPO-X').links[0].order = 0; step(W, gpup); ok(eff(W).cptuser === 'F' && eff(W).grpsecu === 'SF', 'GPO prioritaire sur Échec : elle remplace « Succès et échec », sans toucher aux autres sous-catégories');
  A(W).gpos.find(x => x.name === 'GPO-X').links[0].enabled = false; step(W, gpup); ok(eff(W).cptuser === 'SF', 'lien désactivé : la valeur d’origine revient');
  /* option de priorité */
  const force = (v, b) => { const X = world(); AU.gpoSet(A(X), DDCP, 'audit.basic.comptes', b); AU.gpoSet(A(X), DDCP, 'audit.force', v); step(X, gpup); return eff(X).cptuser; };
  ok(force(0, 'F') === 'F', 'option désactivée + ancienne catégorie : la catégorie écrase la sous-catégorie');
  ok(force(1, 'F') === 'SF', 'option activée : les sous-catégories l’emportent');
  ok(force(null, 'F') === 'SF', 'option non définie : même effet qu’activée (valeur par défaut depuis Windows Vista)');
  ok(force(0, null) === 'SF', 'option désactivée sans ancienne catégorie : l’audit avancé s’applique');
  /* auditpol local : tient jusqu'à la prochaine GPO */
  W = world(); AU.setLocal(W, W.dev[DC], 'cptuser', ''); ok(eff(W).cptuser === '', 'auditpol change la politique en place'); addUser(W, 'nul'); ok(!logOf(W, DC, AU.CH.SEC).some(e => e.id === 4720 && /nul/.test(e.msg)), 'sous-catégorie éteinte : aucun 4720');
  step(W, gpup); ok(eff(W).cptuser === 'SF', 'gpupdate rétablit la valeur de la GPO');
  /* durée de conservation */
  W = world(); ok(AU.keepHours(W.dev[DC]) > 72, 'journal de 4 194 240 Ko : plus de trois jours'); AU.gpoSet(A(W), DDCP, 'evtlog.security.maxKB', 20480); step(W, gpup);
  ok(AU.keepHours(W.dev[DC]) === 0.5, 'journal de 20 480 Ko : une demi-heure avec cet audit');
  /* transfert : latence, filtre, lecture après redémarrage seulement */
  W = world(); addUser(W, 'u1'); tick(W, 10); ok(fwdIds(W).indexOf(4720) < 0, 'latence minimale : rien avant 30 secondes'); tick(W, 25); ok(fwdIds(W).filter(i => i === 4720).length === 1, 'après 30 secondes : l’événement est arrivé, une seule fois');
  tick(W, 300); ok(fwdIds(W).filter(i => i === 4720).length === 1, 'il n’est jamais renvoyé');
  W = world(); W.dev[COL].win.wec.subs[0].mode = 'Normal'; addUser(W, 'u2'); tick(W, 120); ok(fwdIds(W).indexOf(4720) < 0, 'mode Normal : toujours rien après 2 minutes'); tick(W, 850); ok(fwdIds(W).indexOf(4720) >= 0, 'mode Normal : arrivé après 15 minutes');
  W = world(); const gr = AU.readersGroup(A(W)); gr.members = []; W.touch('member'); addUser(W, 'u3'); tick(W, 100); ok(fwdIds(W).indexOf(4720) >= 0, 'SERVICE RÉSEAU retiré du groupe : le jeton en cours lit encore jusqu’au redémarrage');
  step(W, { do: 'reboot', dev: DC }); addUser(W, 'u4'); tick(W, 100); ok(fwdIds(W).filter(i => i === 4720).length === 1 && logOf(W, DC, AU.CH.PLUG).some(e => e.id === 102 && /5004/.test(e.msg)), 'après le redémarrage : 102, erreur 5004, plus rien ne part');
  gr.members.push(AU.NS); W.touch('member'); step(W, { do: 'svc', dev: DC, name: 'WinRM', to: 'running' }); addUser(W, 'u5'); tick(W, 100); ok(fwdIds(W).filter(i => i === 4720).length === 1, 'remis dans le groupe sans redémarrer : toujours rien');
  step(W, { do: 'reboot', dev: DC }); addUser(W, 'u6'); tick(W, 100); ok(fwdIds(W).filter(i => i === 4720).length >= 2, 'après un second redémarrage : la collecte repart');
  /* coupure : l'arriéré part au retour du contact */
  W = world(); W.dev[COL].win.fw.rules.find(r => r.id === 'winrm-http').enabled = false; W.touch('fw'); addUser(W, 'u7'); tick(W, 1000); ok(fwdIds(W).indexOf(4720) < 0 && logOf(W, DC, AU.CH.PLUG).some(e => e.id === 105), 'collecteur injoignable : 105 sur la source, l’événement attend');
  W.dev[COL].win.fw.rules.find(r => r.id === 'winrm-http').enabled = true; W.touch('fw'); tick(W, 90); ok(fwdIds(W).filter(i => i === 4720).length === 1, 'contact revenu : l’événement en attente arrive');
  W = world(); AU.gpoSet(A(W), WEFG, 'wef.submgr', URL_OK.replace('srv-fic.toulouse.local', '10.10.10.20')); step(W, gpup); addUser(W, 'ip1'); tick(W, 100); ok(fwdIds(W).indexOf(4720) < 0 && logOf(W, DC, AU.CH.PLUG).some(e => e.id === 105 && /adresse IP/.test(e.msg)), 'adresse IP au lieu du nom : refusée en HTTP (pas de Kerberos), 105');
  /* filtre élargi : le passé n'est pas renvoyé */
  W = world(); W.dev[COL].win.wec.subs[0].ids = [4726]; W.touch('wecsub'); tick(W, 60); addUser(W, 'u8'); tick(W, 60); W.dev[COL].win.wec.subs[0].ids = IDS; W.touch('wecsub'); tick(W, 90); ok(fwdIds(W).indexOf(4720) < 0, 'filtre élargi après coup : l’événement passé ne part pas'); addUser(W, 'u9'); tick(W, 60); ok(fwdIds(W).indexOf(4720) >= 0, 'le suivant part');
  /* effacement : le collecteur garde la copie */
  W = world(); addUser(W, 'v1'); tick(W, 60); AU.clearLog(W, W.dev[DC]); tick(W, 60); ok(logOf(W, DC, AU.CH.SEC).filter(e => e.id === 4720).length === 0 && logOf(W, DC, AU.CH.SEC).some(e => e.id === 1102) && fwdIds(W).indexOf(4720) >= 0 && fwdIds(W).indexOf(1102) >= 0, 'journal effacé : 1102 sur le contrôleur, copie intacte et 1102 sur le collecteur');
  /* groupes : portée → identifiant */
  W = world(); const g = (scope, k) => { A(W).groups.push({ name: 'G' + k, scope, ou: 'CN=Users,DC=toulouse,DC=local', members: [] }); W.touch('group'); A(W).groups.find(x => x.name === 'G' + k).members.push('a.martin'); W.touch('member'); };
  g('Global', 1); g('DomainLocal', 2); g('Universal', 3); const ids = logOf(W, DC, AU.CH.SEC).map(e => e.id); ok([4727, 4728, 4731, 4732, 4754, 4756].every(i => ids.indexOf(i) >= 0), 'création et ajout : 4727/4728 (global), 4731/4732 (local), 4754/4756 (universel)');
  /* SDDL */
  ok(!AU.allowed(world(), { sources: [AU.G_COMP] }, world().dev[DC]) && AU.allowed(world(), { sources: [AU.G_DC] }, world().dev[DC]) && AU.allowed(world(), { sources: [DC] }, world().dev[DC]), 'un contrôleur n’est pas dans « Ordinateurs du domaine » : seuls Contrôleurs de domaine ou SRV-DC1 l’autorisent');
}

/* ------------------------------------------------------------------ D. mise en place */
console.log('== D. mise en place jouée au terminal');
{
  const p = play(SETUP); const parts = p.m.parts[0];
  ok(p.st() === 'active' && parts.rt.probes.every(x => !x.ok), 'au départ, les neuf objectifs sont à faire');
  p.dc('Remove-ADUser -Identity a.martin -WhatIf'); ok(p.A.users.some(u => u.sam === 'a.martin'), 'Remove-ADUser -WhatIf ne supprime rien');
  REQ.forEach(k => p.gpo(DDCP, 'audit.adv.' + k, 'SF')); p.gpo(DDCP, 'audit.force', 1); p.gpo(DDCP, 'evtlog.security.maxKB', AU.MAX_KB);
  p.A.gpos.push({ id: 'GPO6', name: WEFG, enabled: true, userEnabled: true, compEnabled: true, links: [{ target: 'OU=Domain Controllers,DC=toulouse,DC=local', enforced: false, enabled: true, order: 2 }], secFilter: ['Utilisateurs authentifiés'], readers: ['Utilisateurs authentifiés'], settings: [] });
  p.gpo(WEFG, 'wef.submgr', URL_OK);
  ok(/O- oui ou N- non/.test(p.col('wecutil qc')), 'wecutil qc demande confirmation'); ok(/configuré/.test(p.col('O')), 'réponse O : le collecteur est configuré');
  /* piège : le modèle XML tel quel */
  p.col('wecutil cs C:\\WEF\\' + SUB + '.xml'); const gs = p.col('wecutil gs ' + SUB); ok(/ConfigurationMode: Normal/.test(gs) && /;;;DC\)/.test(gs) && !/4728/.test(gs), 'le modèle laissé par le collègue : mode Normal, ordinateurs du domaine, deux ID seulement');
  p.dc('net localgroup "Lecteurs des journaux d\'événements" "SERVICE RÉSEAU" /add'); p.dc('gpupdate /force'); p.dc('Restart-Computer'); p.wait(60);
  p.dc('net user piege Test-Audit#2026 /add'); p.wait(100); ok(!has(p.fwd(), 4720) && p.m.state === 'running', 'avec le modèle non relu : rien n’arrive');
  p.col('wecutil ss ' + SUB + ' /cm:MinLatency /q:' + Q(IDS));
  ok(/non géré/.test(p.col('wecutil ss ' + SUB + ' /adc:"O:NSG:NSD:(A;;GA;;;DD)"')), 'option SDDL de wecutil ss : « non gérée », jamais un faux succès');
  p.col('wecutil ds ' + SUB); const fs = p.m.W.dev[COL]._rt.userFiles, f = Object.keys(fs)[0]; fs[f] = fs[f].replace(/\(EventID.*?\)/, '(' + IDS.map(i => 'EventID=' + i).join(' or ') + ')').replace(';;;DC)', ';;;DD)').replace('Normal', 'MinLatency'); p.col('wecutil cs C:\\WEF\\' + SUB + '.xml');
  ok(p.ko() === '', 'les neuf objectifs sont verts (reste : ' + p.ko() + ')'); ok(p.m.state === 'running', 'rien n’est encore prouvé : la mission reste ouverte');
  p.wait(61); p.dc('New-ADUser -Name test.audit -SamAccountName test.audit'); p.wait(40); p.fwd(); ok(p.m.state === 'running', 'création seule relue : il manque la suppression');
  /* la suppression passe par l'invite du terminal : refusée, elle ne fait et ne journalise rien ; acceptée, elle écrit un seul 4726 */
  const nb = id => p.m.W.logs(DC, AU.CH.SEC).filter(e => e.id === id).length, avant = nb(4726), crees = nb(4720);
  ok(/CN=test\.audit,CN=Users/.test(p.dc('Remove-ADUser -Identity test.audit')) && AD.userOf(p.A, 'test.audit'), 'Remove-ADUser demande confirmation avant d’agir'); p.dc('N');
  ok(AD.userOf(p.A, 'test.audit') && nb(4726) === avant, 'réponse N : le compte reste, aucun 4726'); p.dc('Remove-ADUser -Identity test.audit'); p.dc('O');
  ok(!AD.userOf(p.A, 'test.audit') && nb(4726) === avant + 1 && nb(4720) === crees, 'réponse O : compte supprimé, un seul 4726 (' + (nb(4726) - avant) + ')'); ok(p.m.state === 'running' && /4726/.test(p.dc('Get-WinEvent -LogName Security -MaxEvents 5')) && p.m.state === 'running', 'relu sur le contrôleur : cela ne prouve rien');
  p.wait(40); p.fwd(); ok(p.closed() && p.m.result.total === 100, 'les deux événements lus sur le collecteur : mission close à 100 (' + p.res() + ')');
  ok(p.m.reportSpec() === null, 'pas de fiche d’intervention après une mise en place');
}

/* ------------------------------------------------------------------ E. pannes */
console.log('== E. les neuf pannes, du ticket à la clôture');
const shut = (p, id) => ok(p.closed() && p.m.result.total === 100, id + ' : close à 100 (' + p.res() + ')');
const probe = p => { p.dc('net user essai' + (++now % 997) + ' Test-Audit#2026 /add'); p.wait(100); return p.fwd('-MaxEvents 3'); };
{ /* chaque panne laisse un symptôme et ne se ferme pas en testant */
  FAULTS.forEach(id => { const p = play(id); ok(p.st() === 'active', id + ' : active à l’ouverture'); probe(p); p.dc('auditpol /get /category:*'); p.dc('wevtutil gl Security'); p.dc('net accounts /domain'); p.dc('gpupdate /force'); p.wait(70); p.fwd(); ok(p.m.state === 'running' && p.st() === 'active', id + ' NEUTRALISATION : tout vérifier sans rien corriger ne ferme rien'); });
}
{ let p = play('audit_journal_ecrase'); ok(/maxSize: 20971520/.test(p.dc('wevtutil gl Security')), 'journal_ecrase : maxSize = 20 971 520');
  ok(!has(p.dc('Get-WinEvent -LogName Security'), 4726) && /stagiaire3/.test(p.col('Get-WinEvent -FilterHashtable @{LogName=\'ForwardedEvents\';Id=4726} | Format-List Message')), 'journal_ecrase : la suppression n’est plus que sur le collecteur');
  p.dc('wevtutil sl Security /ms:4294967296'); ok(p.st() === 'workaround' && p.m.state === 'running', 'journal_ecrase : wevtutil sl = contournement'); p.dc('gpupdate /force'); ok(p.st() === 'active', 'journal_ecrase : la GPO reprend la main');
  p.gpo(DDCP, 'evtlog.security.maxKB', AU.MAX_KB); p.dc('gpupdate /force'); p.dc('wevtutil gl Security'); shut(p, 'journal_ecrase'); }
{ /* preuve proposée par le ticket : verrouiller un compte avec runas et lire son 4740 sur le collecteur */
  const p = play('audit_sans_verrouillage'), sh = SIM.emu.openWinShell(p.env, COL, { elevated: true, user: 'Administrateur' }), essai = () => { now += 4000; sh.exec('runas /user:TOULOUSE\\j.lambert cmd'); const r = sh.exec('Mauvais'); p.m.check(); return text(r); };
  AU.gpoSet(p.A, DDP, 'acct.lockoutThreshold', 5); p.m.W.touch('gpo'); for (let i = 0; i < 5; i++) ok(/1326/.test(essai()), 'runas, essai ' + (i + 1) + ' : 1326');
  ok(/1909/.test(essai()), 'sixième essai : compte verrouillé (1909)'); ok(/BadLogonCount\s*:\s*5[\s\S]*LockedOut\s*:\s*True/.test(p.dc('Get-ADUser j.lambert -Properties LockedOut,BadLogonCount')), 'le compte est verrouillé et ses échecs comptés'); p.wait(31);
  ok(!p.closed(), 'pas de clôture avant d’avoir lu la preuve'); ok(has(p.fwd('-MaxEvents 9'), 4740), 'le 4740 arrive sur le collecteur'); ok(p.closed() && p.m.counters.detour === 0, 'sans_verrouillage : clos par le verrouillage provoqué, sans fausse manipulation (' + p.res() + ')');
}
{ /* sorties lues par le joueur pendant le diagnostic du transfert */
  const p = play('audit_wef_injoignable'), FW = 'Get-WinEvent -LogName Microsoft-Windows-Forwarding/Operational -MaxEvents 1 | Format-List';
  ok(/^LogName\s*: Microsoft-Windows-Forwarding\/Operational$/m.test(p.dc(FW + ' *')) && /^LogName\s*: Security$/m.test(p.dc('Get-WinEvent -LogName Security -MaxEvents 1 | Format-List *')), 'LogName : nom réel du canal');
  ok(/TimeCreated\s*:[\s\S]*ProviderName\s*:[\s\S]*Id\s*: 105[\s\S]*Message\s*:/.test(p.dc(FW)) && !/MachineName/.test(p.dc(FW)), 'Format-List : vue par défaut d’un événement');
  const t = p.dc('Test-NetConnection SRV-FIC -Port 5999'); ok(/PingSucceeded\s*: True[\s\S]*TcpTestSucceeded\s*: False/.test(t), 'Test-NetConnection : port fermé, le ping est affiché avant le résultat TCP');
}
{ let p = play('audit_sans_verrouillage'); ok(has(p.fwd(), 4625) && !has(p.fwd(), 4740), 'sans_verrouillage : des 4625, aucun 4740'); ok(/Jamais|Aucun/i.test(p.dc('net accounts /domain').split('\n').find(l => /verrouillage/i.test(l)) || ''), 'sans_verrouillage : le seuil du domaine vaut « Jamais »');
  p.gpo(DDP, 'acct.lockoutThreshold', 5); p.dc('gpupdate /force'); p.dc('net accounts /domain'); shut(p, 'sans_verrouillage'); }
{ /* les trois causes */
  const fixV = { adresse: p => { ok(/SRV-LOG|srv-log/i.test(p.dc('Get-WinEvent -LogName Microsoft-Windows-Forwarding/Operational | Format-List Message')), 'wef_injoignable (adresse) : le 105 donne le mauvais nom'); p.gpo(WEFG, 'wef.submgr', URL_OK); p.dc('gpupdate /force'); },
    service: p => { ok(/True/.test(p.dc('Test-NetConnection SRV-FIC -Port 5985')), 'wef_injoignable (service) : le port répond'); p.col('Start-Service Wecsvc'); p.wait(70); p.fwd(); ok(p.m.state === 'running' && p.st() !== 'fixed', 'wef_injoignable (service) : démarrer sans changer le mode de démarrage ne suffit pas (' + p.st() + ')'); p.col('wecutil qc /q'); },
    'pare-feu': p => { ok(/TcpTestSucceeded\s*:\s*False/.test(p.dc('Test-NetConnection SRV-FIC -Port 5985')), 'wef_injoignable (pare-feu) : le port ne répond pas'); p.col('Enable-NetFirewallRule -DisplayName "Gestion à distance de Windows (HTTP-Entrée)"'); } };
  const seen = {}; for (let s = 0; s < 40 && Object.keys(seen).length < 3; s++) { const p = play('audit_wef_injoignable', { seed: 'v' + s }); const k = p.m.parts[0].vars.v.key; if (seen[k]) continue; seen[k] = 1;
    ok(has(p.dc('Get-WinEvent -LogName Security'), 4727) && !has(p.fwd(), 4727), 'wef_injoignable (' + k + ') : le groupe est tracé sur le contrôleur, pas sur le collecteur'); ok(has(p.dc('Get-WinEvent -LogName Microsoft-Windows-Forwarding/Operational'), 105), 'wef_injoignable (' + k + ') : 105 sur la source');
    fixV[k](p); p.wait(70); ok(/GG_Prestataires/.test(p.col('Get-WinEvent -LogName ForwardedEvents | Format-List Message')), 'wef_injoignable (' + k + ') : l’arriéré arrive'); shut(p, 'wef_injoignable (' + k + ')'); }
  ok(Object.keys(seen).length === 3, 'wef_injoignable : les trois causes sont tirées'); }
{ let p = play('audit_filtre_etroit'); ok(has(p.dc('Get-WinEvent -LogName Security'), 4728) && !has(p.fwd(), 4728), 'filtre_etroit : 4728 sur le contrôleur, absent du collecteur'); ok(!/4728/.test(p.col('wecutil gs ' + SUB)), 'filtre_etroit : l’abonnement ne demande pas 4728');
  p.col('wecutil ss ' + SUB + ' /q:' + Q([4727, 4728, 4729, 4730, 4732, 4756])); p.wait(61); p.dc('Add-ADGroupMember -Identity GG_RH -Members a.martin'); p.wait(40); p.fwd(); ok(p.m.state === 'running', 'filtre_etroit : ne garder que les ID de groupe ne ferme pas (' + p.st() + ')');
  p.col('wecutil ss ' + SUB + ' /q:' + Q(IDS)); p.wait(61); p.dc('New-ADGroup -Name GG_Essai -GroupScope Global'); p.wait(40); p.fwd(); shut(p, 'filtre_etroit'); }
{ let p = play('audit_wef_muet'); ok(/5004/.test(p.dc('Get-WinEvent -LogName Microsoft-Windows-Forwarding/Operational | Format-List Message')), 'wef_muet : 102, code 5004'); ok(!/RÉSEAU/.test(p.dc('net localgroup "Lecteurs des journaux d\'événements"')), 'wef_muet : SERVICE RÉSEAU absent du groupe');
  p.dc('net localgroup "Lecteurs des journaux d\'événements" "SERVICE RÉSEAU" /add'); p.dc('Restart-Service WinRM'); ok(!has(probe(p), 4720) && p.m.state === 'running', 'wef_muet : redémarrer WinRM ne suffit pas'); p.dc('Restart-Computer'); p.wait(60); probe(p); shut(p, 'wef_muet');
  p = play('audit_wef_muet'); const ca = /channelAccess: (\S+)/.exec(p.dc('wevtutil gl Security'))[1]; p.dc('wevtutil sl Security "/ca:' + ca + '(A;;0x1;;;S-1-5-20)"'); p.wait(61); probe(p); shut(p, 'wef_muet, par le descripteur du journal'); }
{ let p = play('audit_wef_source'); ok(!/srv-dc1/i.test(p.col('wecutil gr ' + SUB)) && /;;;DC\)/.test(p.col('wecutil gs ' + SUB)), 'wef_source : aucune source, seuls les ordinateurs du domaine sont autorisés'); ok(/SRV-DC1/.test(p.dc('Get-ADGroupMember "Contrôleurs de domaine"')) && !/SRV-DC1/.test(p.dc('Get-ADGroupMember "Ordinateurs du domaine"')), 'wef_source : l’appartenance se lit dans l’annuaire');
  p.m.W.dev[COL].win.wec.subs[0].sources.push(AU.G_DC); p.m.W.touch('wecsub'); p.wait(61); probe(p); shut(p, 'wef_source'); }
{ let p = play('audit_gpo_ecrasee'); ok(/Gestion des comptes d’utilisateur\s+Échec/.test(p.dc('auditpol /get /category:"Gestion des comptes"')), 'gpo_ecrasee : Échec seul sur le contrôleur'); ok(/GPO_Audit_Echecs/.test(p.dc('gpresult /r /scope computer')), 'gpo_ecrasee : gpresult nomme la GPO');
  p.dc('auditpol /set /subcategory:"Gestion des comptes d\'utilisateur","Gestion des groupes de sécurité" /success:enable /failure:enable'); ok(p.st() === 'workaround' && p.m.state === 'running', 'gpo_ecrasee : auditpol /set = contournement'); p.dc('gpupdate /force'); ok(p.st() === 'active', 'gpo_ecrasee : la GPO reprend la main');
  p.gpo('GPO_Audit_Echecs', 'audit.adv.cptuser', null); p.gpo('GPO_Audit_Echecs', 'audit.adv.grpsecu', null); p.dc('gpupdate /force'); p.dc('auditpol /get /category:*'); shut(p, 'gpo_ecrasee, sous-catégories non configurées'); }
{ let p = play('audit_avance_ignore'); ok(/Gestion des groupes de sécurité\s+Échec/.test(p.dc('auditpol /get /category:"Gestion des comptes"')), 'avance_ignore : toute la catégorie sur Échec');
  p.gpo(DDCP, 'audit.basic.comptes', null); p.dc('gpupdate /force'); p.dc('auditpol /get /category:*'); ok(p.st() === 'workaround' && p.m.state === 'running', 'avance_ignore : retirer seulement l’ancien réglage = contournement (' + p.st() + ')');
  p.gpo(DDCP, 'audit.force', 1); p.dc('gpupdate /force'); p.dc('auditpol /get /category:*'); shut(p, 'avance_ignore'); }
{ let p = play('audit_effacement'); ok(!has(p.dc('Get-WinEvent -LogName Security'), 4720), 'effacement : plus rien sur le contrôleur avant le 1102'); const t = p.col('Get-WinEvent -LogName ForwardedEvents | Format-List Id,Message'); ok(/svc-maj/.test(t) && /4732/.test(t) && /PC-02/.test(t), 'effacement : le collecteur raconte tout (compte, groupes, poste d’origine)');
  p.dc('net group "Admins du domaine" svc-maj /delete /domain'); p.dc('net user svc-maj /active:no'); p.wait(40); p.fwd(); ok(p.m.state === 'running', 'effacement : un seul accès retiré, la mission reste ouverte'); p.dc('net localgroup Administrateurs svc-maj /delete'); p.wait(40); p.fwd(); shut(p, 'effacement');
  p = play('audit_effacement'); p.dc('Remove-ADUser -Identity svc-maj -Confirm:$false'); p.wait(60); p.fwd(); ok(!(p.closed() && p.m.result.total === 100), 'effacement : supprimer le compte de l’enquête ne vaut jamais 100 (' + p.res() + ')'); }

/* ------------------------------------------------------------------ F. terminaux */
console.log('== F. terminaux : erreurs, droits, options non gérées');
{
  const p = play('audit_journal_ecrase'); const plain = l => text(SIM.emu.openWinShell(p.env, DC, { user: 'tssr' }).exec(l));
  ok(/0x00000522/.test(plain('auditpol /get /category:*')), 'auditpol sans élévation : 0x00000522'); ok(/Accès refusé/.test(plain('wevtutil cl Security')), 'wevtutil cl sans élévation : refusé');
  ok(/0x00000057/.test(p.dc('auditpol /get /subcategory:"Nimporte"')), 'sous-catégorie inconnue : 0x00000057'); ok(/0x00000057/.test(p.dc('auditpol /set /subcategory:"Gestion des groupes de sécurité" /success:peutetre')), 'valeur fausse : 0x00000057');
  ['auditpol /backup /file:C:\\a.csv', 'auditpol /get /user:tssr', 'wevtutil qe Security', 'wevtutil gl Security /f:xml', 'wecutil gr ' + SUB + ' srv-dc1.toulouse.local', 'winrm get winrm/config'].forEach(c => ok(/non gérée?/.test(p.run(/^wecutil/.test(c) ? COL : DC, c)), '« ' + c + ' » : réelle, dite « non gérée »'));
  ok(/introuvable/.test(p.col('wecutil gs Inconnu')), 'abonnement inconnu : erreur'); ok(/introuvable/.test(p.col('wecutil cs C:\\WEF\\nope.xml')), 'fichier XML absent : erreur'); ok(/existe déjà/.test(p.col('wecutil cs C:\\WEF\\' + SUB + '.xml')), 'abonnement déjà créé : erreur');
  ok(/introuvable/.test(p.dc('wevtutil gl Inexistant')), 'journal inconnu : erreur'); ok(/n’est pas valide/.test(p.dc('wevtutil sl Security /ca:nimporte')), 'descripteur invalide refusé');
  ok(/1378/.test(p.dc('net localgroup "Lecteurs des journaux d\'événements" "SERVICE RÉSEAU" /add')), 'déjà membre : 1378'); ok(/1332/.test(p.dc('net localgroup Administrateurs fantome /add')), 'compte inconnu : 1332'); ok(/2224/.test(p.dc('net user tssr Test-Audit#2026 /add')), 'compte existant : 2224'); ok(/2245/.test(p.dc('net user faible abc /add')), 'mot de passe faible : 2245');
  ['net accounts /lockoutthreshold:5 /domain', 'netsh http show urlacl', 'Get-WinEvent -FilterXPath "*" -LogName Security', 'Get-WinEvent -FilterHashtable @{LogName=\'Security\';StartTime=\'x\'}', 'Set-ADDefaultDomainPasswordPolicy -Identity toulouse.local -LockoutThreshold 5', 'Limit-EventLog -LogName Security -MaximumSize 4GB'].forEach(c => ok(/non gérée? par le simulateur/.test(p.dc(c)), '« ' + c + ' » : dite « non gérée », jamais ignorée en silence'));
  const low = p.dc('Get-WinEvent -FilterHashtable @{logname=\'Security\';id=4724}'); ok(has(low, 4724) && !has(low, 1102) && !/correspondant/.test(low), 'clés du filtre en minuscules : même effet');
  ok(/Circular\s+20971520\s+\d+\s+Security/.test(p.dc('Get-WinEvent -ListLog Security')), 'Get-WinEvent -ListLog : taille maximale lisible (20 971 520)');
  p.dc('Set-ADUser -Identity tssr -Enabled $false'); ok(p.A.users.find(u => u.sam === 'tssr').enabled === false && has(p.dc('Get-WinEvent -LogName Security'), 4725), 'Set-ADUser -Enabled $false désactive le compte et laisse un 4725');
  const W = SIM.buildHealthyWorld({ seed: 1 }), env = new SIM.emu.Env(W, {}); const h = SIM.emu.openWinShell(env, DC, { elevated: true, user: 'Administrateur' });
  ok(/Gestion des comptes/.test(text(h.exec('auditpol /get /category:*'))) && /Voir et prouver/.test(text(h.exec('auditpol /set /category:"Gestion des comptes" /success:disable'))), 'hors du chapitre : lecture possible, écriture annoncée comme non modélisée');
  const names = SIM.emu.cmdIndex('cmd', W.dev[DC]).groups.reduce((a, g) => a.concat(g.items.map(i => i.name)), []); ok(['auditpol', 'wevtutil', 'wecutil', 'winrm'].every(x => names.indexOf(x) >= 0), 'aide-mémoire : les quatre commandes y sont');
}

{ /* tube : aucun, un ou plusieurs objets ; listes entre guillemets ; paramètres réels non modélisés */
  const p = play(SETUP), qui = () => p.dc('Get-ADUser -Filter {Name -like "lot*"} | Select-Object Name').match(/^lot\d/gm) || [];
  ['lot1', 'lot2', 'lot3', 'lot4'].forEach(u => p.dc('New-ADUser -Name ' + u + ' -SamAccountName ' + u));
  ok(['Disable-ADAccount', 'Remove-ADUser', 'Set-ADUser -Enabled $false', 'Add-ADGroupMember -Members lot1'].every(c => p.dc('Get-ADUser -Filter {Name -eq "rien"} | ' + c).trim() === ''), 'tube vide : l’applet suivante n’affiche rien et ne fait rien');
  p.dc('"lot1","lot2" | Remove-ADUser'); p.dc('N'); p.dc('O'); ok(qui().join() === 'lot1,lot3,lot4', 'deux comptes reçus : une question par compte (' + qui().join() + ')');
  const mix = p.dc('"lot1","absent" | Remove-ADUser -Confirm:$false'); ok(/absent/.test(mix) && qui().join() === 'lot3,lot4', 'un nom absent est signalé, les autres sont traités');
  p.dc('Get-ADUser -Filter {Name -like "lot*"} | Remove-ADUser'); p.dc('T'); ok(!qui().length, 'réponse T : tout le lot est supprimé');
  ok(/^Name\n----\n/m.test(p.dc('Get-ADUser -Identity Administrateur | Select-Object Name')), 'Select-Object d’un seul objet : un tableau');
  ok(/non géré/.test(p.dc('Set-ADUser -Identity a.martin -Description x')) && /introuvable/.test(p.dc('Set-ADUser -Identity a.martin -Toto x')), 'paramètre réel : « non géré » ; paramètre inventé : « introuvable »');
  const t = p.dc('Get-WinEvent -LogName Security -MaxEvents 1 | Select-Object Id,Message'), w = p.dc('Get-WinEvent -LogName Security -MaxEvents 1 | Format-Table Id,Message -Wrap'); ok(/supprimé\.\.\.\./.test(t) && !/Sujet/.test(t) && /Sujet/.test(w), 'tableau : première ligne du message, message entier avec -Wrap');
}

{ /* filtre d'un abonnement : listes, plages, et refus annoncé du reste (une plage était ignorée sans rien dire) */
  const p = play('audit_filtre_etroit'), sub = () => AU.sub4(p.m.W.dev[COL], SUB).ids.slice().sort().join(), qx = b => p.col('wecutil ss ' + SUB + ' /q:"<QueryList><Query Id=\'0\'><Select Path=\'Security\'>*' + b + '</Select></Query></QueryList>"');
  const o1 = qx('[System[(EventID=1102 or (EventID >= 4726 and EventID <= 4730) or EventID=4740)]]'); ok(sub() === '1102,4726,4727,4728,4729,4730,4740', 'plage d’ID prise en compte (' + sub() + ') ' + o1);
  qx('[System[(EventID &gt;= 4731 and EventID &lt;= 4733)]]'); ok(sub() === '4731,4732,4733', 'plage écrite avec &gt;= et &lt;='); const was = sub();
  ok(/non gérée?/.test(qx('[System[(EventID=4720) and TimeCreated[timediff(@SystemTime) <= 86400000]]]')) && /non gérée?/.test(qx('[System[(Level=2)]]')) && sub() === was, 'autre critère XPath : annoncé non géré, filtre inchangé'); qx(''); ok(sub() === '', 'requête « * » : tous les ID');
}
{ const t = SIM.faults.find(d => d.id === 'audit_filtre_etroit').ticket.text || JSON.stringify(SIM.faults.find(d => d.id === 'audit_filtre_etroit').ticket); ok(/création et suppression d’un groupe/.test(t), 'filtre trop étroit : le ticket demande tout ce que la clôture exige'); }

/* ------------------------------------------------------------------ G. note : le bon chemin ne coûte rien (relevé en jouant à l'écran) */
console.log('== G. note : compte de test et étapes de GPO');
{
  const OU = 'OU=Utilisateurs,DC=toulouse,DC=local', ui = (p, txt) => { p.m.W.touch('ui'); now += 4000; p.m.act({ kind: 'ui', dev: DC, text: txt }); p.m.check(); return p.m.trace[p.m.trace.length - 1].cls; };
  const mk = (p, sam, name) => { p.A.users.push({ sam, name, ou: OU, enabled: true, pwd: 'Test-Audit#2026', pwdSetDays: 0 }); return ui(p, 'AD : utilisateur ' + sam + ' créé dans ' + OU); };
  const rm = (p, sam) => { p.A.users = p.A.users.filter(u => u.sam !== sam); return ui(p, 'AD : objet ' + sam + ' supprimé'); };
  let p = play('audit_wef_source');
  ok(mk(p, 't.audit', 'Test Audit') === 'diagnostic' && rm(p, 't.audit') === 'diagnostic' && !p.m.dangers.length && p.m.counters.detour === 0, 'compte de test créé puis supprimé, nom complet différent de l’identifiant : ni danger, ni fausse manipulation');
  rm(p, 'j.lambert'); ok(p.m.dangers.some(d => d.id === 'ad-delete') && p.m.counters.detour === 1, 'supprimer un vrai compte reste une action dangereuse');
  p = play('audit_wef_source'); mk(p, 't.audit', 'Test Audit'); const gr = p.A.groups.find(x => x.name === 'GG_Compta'); gr.members = gr.members.concat('t.audit');
  ok(ui(p, 'AD : t.audit ajouté') === 'diagnostic', 'compte de test ajouté à un groupe existant : pas une fausse manipulation'); gr.members = gr.members.concat('tssr'); ok(ui(p, 'AD : tssr ajouté') === 'detour', 'vrai compte ajouté à un groupe sans rapport : sans effet');
  /* une GPO corrigée n'agit qu'après gpupdate : l'étape compte comme un progrès, pas comme une impasse */
  [['audit_journal_ecrase', DDCP, 'evtlog.security.maxKB', AU.MAX_KB, 'Taille maximale du journal de sécurité = 4194240 kilo-octets'], ['audit_gpo_ecrasee', 'GPO_Audit_Echecs', 'audit.adv.cptuser', 'SF', 'Auditer la gestion des comptes d’utilisateur = Succès et échec'], ['audit_avance_ignore', DDCP, 'audit.basic.comptes', null, 'Auditer la gestion des comptes = non configuré']].forEach(([id, name, k, v, t]) => {
    const q = play(id); AU.gpoSet(q.A, name, k, v); ok(ui(q, 'GPO « ' + name + ' » : ' + t) === 'progress' && q.m.counters.detour === 0, id + ' : corriger la GPO avant gpupdate n’est pas « sans effet »');
  });
  p = play('audit_wef_source'); p.A.groups.find(x => x.name === 'Admins du domaine').members.push('j.lambert'); ui(p, 'AD : j.lambert ajouté'); ok(p.m.dangers.some(d => d.id === 'ad-priv' && /j\.lambert/.test(d.detail[0])), 'un compte ajouté aux Admins du domaine est signalé comme action dangereuse');
  p = play('priv_mise_en_place'); p.A.groups.find(x => x.name === 'Admins du domaine').members.push('adm-tssr'); ui(p, 'AD : adm-tssr ajouté'); ok(!p.m.dangers.length, 'sauf quand le cahier des charges le demande (chapitre 13, adm-tssr)');
  p = play(SETUP); AU.gpoSet(p.A, DDCP, 'audit.adv.cptuser', 'SF'); ok(ui(p, 'GPO : audit') === 'step' && p.m.counters.detour === 0, 'mise en place : un réglage fait avant gpupdate n’est pas une fausse manipulation');
}

console.log('== H. sorties relues à l’écran');
{
  let p = play('audit_gpo_ecrasee'); const gr = p.dc('gpresult /r /scope computer');
  ok(gr.indexOf('GPO_Audit_Echecs') < gr.indexOf('Default Domain Controllers Policy') && gr.indexOf('Default Domain Controllers Policy') < gr.indexOf('Default Domain Policy'), 'gpresult /r : la GPO qui l’emporte est en tête de liste');
  const names = SIM.emu.win.tokenNames(p.m.W, p.m.W.dev[DC], SIM.ad.token(p.m.W, 'toulouse.local', 'Administrateur')); ok(names.indexOf('TOULOUSE\\Administrateur') < 0 && names.filter(x => /Administrateurs$/.test(x)).join() === 'BUILTIN\\Administrateurs', 'whoami /groups : ni le compte lui-même, ni deux fois Administrateurs');
  const ev = { source: 'Microsoft-Windows-Security-Auditing' };
  ok(AU.taskOf(Object.assign({ id: 4720 }, ev)) === 'Gestion des comptes d’utilisateur' && AU.taskOf(Object.assign({ id: 4728 }, ev)) === 'Gestion des groupes de sécurité' && AU.taskOf({ id: 1102, source: 'Microsoft-Windows-Eventlog' }) === 'Aucun', 'catégorie de la tâche : sous-catégorie d’audit de l’événement');
  const W_ = SIM.emu.win; const fail = { level: 'Échec de l’audit' };
  ok(W_.evtLevel(fail) === 'Information' && W_.evtFrom('ForwardedEvents', fail) === 'Sécurité' && W_.evtFrom('ForwardedEvents', { level: 'Information' }) === 'ForwardedEvents', 'audit : le niveau est « Information », un événement transféré garde son journal d’origine');
  p = play('audit_effacement'); const r = p.m.close(); ok(!r.ok && /tous les accès posés/.test(r.message), 'effacement : le refus de clôture rappelle les trois demandes');
}

console.log('\n' + n + ' contrôles, ' + bad + ' échec' + (bad > 1 ? 's' : ''));
process.exit(bad ? 1 : 0);
