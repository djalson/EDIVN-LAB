/* ============================================================================
   Chapitre 14 : secrets et comptes de service (Windows LAPS, gMSA, tâche planifiée). Voir docs/CHANTIERS.md.
   Contrôles :
     A. isolation : le chapitre n'entre dans aucun tirage d'origine, le monde sain ne porte aucun de ses champs ;
     B. campagne : ouverture après l'examen du chapitre 13, mise en place d'abord, examen ;
     C. moteur : LAPS (stratégie, droits, chiffrement, ancien LAPS), gMSA (clé KDS, ticket du serveur), robocopy ;
     D. mission de mise en place, jouée avec de vraies commandes ; neutralisations ;
     E. chaque panne : symptôme lu au terminal, correction, clôture par le cahier de tests, contournements reconnus ;
        le chemin conseillé ne compte jamais comme une fausse manipulation ;
     F. terminaux : droits, messages, icacls, gpupdate, options non émulées.
   ============================================================================ */
'use strict';
const SIM = require('./load.js')(); const G = SIM.game, F = SIM.fault, C = SIM.camp, AD = SIM.ad, LP = SIM.laps, GM = SIM.gmsa, TK = SIM.wtask;
let bad = 0, n = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('  ✗ ' + m); } else if (process.env.V) console.log('  ✓ ' + m); };
const text = r => r.out.map(x => x.t).join('\n');
let now = 0; const clock = () => now;
const blank = () => ({ done: {}, skills: {}, badges: [], history: [], best: {} });
const IDS = ['laps_admin_desactive', 'laps_sauvegarde', 'laps_droit_ecriture', 'laps_dechiffreur', 'laps_nom_isole', 'laps_schema', 'laps_ancien', 'gmsa_cle_kds', 'gmsa_principal', 'gmsa_jeton', 'gmsa_journal_mir', 'gmsa_script_ouvert', 'gmsa_admin_domaine'];
const SETUP = 'laps_mise_en_place', isCh = d => d.id === SETUP || IDS.indexOf(d.id) >= 0;
const ROOT = 'DC=toulouse,DC=local', OU_PC = 'OU=Postes,' + ROOT, OU_RH = 'OU=Postes_RH,OU=Postes,' + ROOT, OU_GRP = 'OU=Groupes,' + ROOT;
const DC = 'SRV-DC1', FIC = 'SRV-FIC', TASK = 'Sauvegarde_Partages';
const KEY = 'HKLM\\Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\LAPS';
const PWD = { 's.roux': 'Roux#Supp0rt1', 'y.mercier': 'Mercier#Supp0rt2' };
const LAPSLOG = 'Get-WinEvent -LogName Microsoft-Windows-LAPS/Operational -MaxEvents 5 | Format-List';

/* ------------------------------------------------------------------ outils de jeu */
function start(id, seed) {
  now = 0; const m = G.create({ seed: seed || 'f1', level: 'confirme', mode: 'free', faultId: id, clock, profile: blank() }); m.check();
  const env = new SIM.emu.Env(m.W, { act: x => m.act(x) }); const sh = {}, us = {};
  const o = { m, env, W: m.W, A: () => AD.byDomain(m.W, 'toulouse.local').win.ad };
  const ex = (s, line) => { now += 4000; const r = s.exec(line); m.check(); return text(r); };
  o.on = (dev, line) => ex(sh[dev] || (sh[dev] = SIM.emu.openWinShell(env, dev, { elevated: true, user: 'Administrateur' }).exec('powershell').push), line);
  /* console ouverte par runas : comme un technicien le ferait depuis le poste */
  o.runas = (dev, who, pwd) => {
    const a = SIM.emu.openWinShell(env, dev, { user: dev === 'PC-ADM' ? 'tssr' : 'a.martin' }); now += 4000;
    const r = a.exec('runas /user:' + who + ' powershell'); if (!r.ask) return { out: text(r) };
    const r2 = a.exec(pwd); m.check(); if (!r2.launch) return { out: text(r2) };
    const l = r2.launch[0]; return { out: text(r2), sh: SIM.emu.openWinShell(env, dev, { mode: 'ps', user: l.as, runas: l.runas, elevated: l.elevated }) };
  };
  o.as = (who, line) => { if (!us[who]) us[who] = o.runas('PC-ADM', 'TOULOUSE\\' + who, PWD[who]); return us[who].sh ? ex(us[who].sh, line) : us[who].out; };
  o.pwd = pc => (/^Password\s*: (\S+)/m.exec(o.as('y.mercier', 'Get-LapsADPassword -Identity ' + pc + ' -AsPlainText')) || [])[1];
  o.local = pc => o.runas(pc, '.\\Administrateur', o.pwd(pc) || 'rien');
  o.task = () => { o.on(FIC, 'Start-ScheduledTask -TaskName ' + TASK); return o.on(FIC, 'Get-ScheduledTaskInfo -TaskName ' + TASK); };
  o.gp = (...pcs) => pcs.map(p => o.on(p, 'gpupdate /force')).join('\n');
  /* stratégie de sécurité : pas de commande, elle s'édite dans la GPMC (jouée à la souris dans tests/ui/chantier-14.js) */
  o.secAdmin = v => { const g = o.A().gpos.find(x => x.name === 'GPO_LAPS'); const s = g.settings.find(x => x.id === 'sec.adminStatus'); if (s) s.value = v; else g.settings.push({ scope: 'computer', id: 'sec.adminStatus', value: v }); m.W.touch('gpo'); m.act({ kind: 'ui', dev: DC, text: 'GPMC : statut du compte Administrateur = ' + v, mutates: true }); };
  o.st = () => { m.check(); return m.parts[0].rt.status; };
  o.ko = () => m.parts[0].rt.probes.filter(p => !p.ok).map(p => p.label || p.id);
  return o;
}
const BAD = /n’est pas reconnu|non géré|CategoryInfo|ParserError/i;

/* ------------------------------------------------------------------ A. isolation */
console.log('== A. isolation');
{
  const mine = SIM.faults.filter(isCh);
  ok(mine.length === 14 && mine.every(d => d.track === 'securisation'), '14 missions, toutes du parcours de sécurisation');
  ok(mine.filter(d => d.kind === 'setup').length === 1 && mine.filter(d => d.base === 'ch14').length === 13, 'une mise en place, treize pannes sur le monde ch14');
  ok(mine.filter(d => d.kind !== 'setup').every(d => d.origin === 'vécue' || d.origin === 'classique'), 'chaque panne est marquée vécue ou classique');
  let leaked = 0; for (let lv = 1; lv <= 4; lv++) for (let s = 0; s < 150; s++) if (isCh(G.pick(lv, 'b' + s, blank(), {}))) leaked++;
  ok(leaked === 0, 'aucune mission du chapitre sur 600 tirages');
  ok(F.bundleCandidates().every(d => !isCh(d)), 'aucune mission du chapitre dans les missions composées');
  let sk = 0; ['gpo', 'agdlp', 'ntfs-partage', 'diag'].forEach(skill => { for (let s = 0; s < 20; s++) if (G.create({ seed: 'k' + s, level: 'confirme', mode: 'free', skill, clock, profile: blank() }).parts.some(p => isCh(p.def))) sk++; });
  ok(sk === 0, 'compétence imposée : aucune mission du chapitre');
  ok(C.last() === 11 && C.pool(14).length === 13, 'la campagne d’origine garde 11 chapitres, le chapitre 14 a 13 pannes');
  ok(C.ext().find(c => c.n === 14).devices.length === 0, 'aucun équipement ajouté');
  const W = SIM.buildHealthyWorld({ seed: 1 }); const A = W.dev[DC].win.ad;
  ok(['lapsSchema', 'lapsAces', 'kdsKeys', 'gmsas', 'admPwdSchema'].every(k => A[k] === undefined) && W.dev[FIC].win.tasks === undefined && W.dev[FIC].win.localGroups === undefined && A.computers.every(c => c.laps === undefined), 'le monde sain ne porte aucun champ du chapitre');
}

/* ------------------------------------------------------------------ B. campagne */
console.log('== B. campagne');
{
  const p = G.cleanProfile(null); for (let i = 1; i <= 12; i++) p.camp.exams[i] = 80;
  ok(!C.chapterState(p, 14).unlocked, 'campagne et chapitre 12 validés mais pas le chapitre 13 : chapitre 14 verrouillé');
  p.camp.exams[13] = 80; const s = C.chapterState(p, 14);
  ok(s.unlocked && s.setup === SETUP && !s.setupDone && !s.examReady && s.pool === 13, 'examen du chapitre 13 réussi : le chapitre 14 s’ouvre, mise en place d’abord');
  ok(C.next(p, 14, 'x').faultId === SETUP, 'premier ticket : la mise en place');
  p.camp.ok[SETUP] = 100; ok(C.next(p, 14, 'q').faultId === 'laps_admin_desactive', 'ensuite, la panne de niveau 1');
  p.camp.ok.laps_admin_desactive = 90; const seen = new Set(); for (let i = 0; i < 80; i++) seen.add(C.next(p, 14, 'q' + i, { noReview: true }));
  ok([...seen].every(x => IDS.indexOf(x.faultId) >= 0 && x.level === 2) && new Set([...seen].map(x => x.faultId)).size > 1, 'puis les pannes de niveau 2 : on monte d’échelon');
  ok(!C.chapterState(p, 14).examReady, 'examen fermé tant que les pannes ne sont pas validées');
  IDS.slice(0, s.need).forEach(id => { p.camp.ok[id] = 90; }); ok(C.chapterState(p, 14).examReady, s.need + ' pannes validées : examen ouvert');
  ok(C.examSet(14).every(t => IDS.indexOf(t.anchor) >= 0) && new Set(C.examSet(14).map(t => t.anchor)).size === C.examSet(14).length, 'examen : des pannes du chapitre, toutes différentes');
}

/* ------------------------------------------------------------------ C. moteur */
console.log('== C. moteur');
{
  const mk = () => { const W = SIM.buildHealthyWorld({ seed: 1 }); F.runSteps(W, SIM.WORLDS.ch14.steps); return W; };
  let W = mk(), A = AD.byDomain(W, 'toulouse.local').win.ad; const pc = x => A.computers.find(c => c.name === x);
  ok(['PC-01', 'PC-02'].every(x => pc(x).laps && pc(x).laps.decryptor === 'GG_LAPS_Lecteurs'), 'monde de référence : les postes ont un mot de passe chiffré pour GG_LAPS_Lecteurs');
  /* longueur, 4 types de caractères, différent d'un poste à l'autre, stable d'une partie à l'autre */
  const p1 = LP.genPwd(W, 'PC-01', 16, 4, 1), p2 = LP.genPwd(W, 'PC-02', 16, 4, 1);
  ok(p1.length === 16 && /[a-z]/.test(p1) && /[A-Z]/.test(p1) && /\d/.test(p1) && /[^A-Za-z0-9]/.test(p1) && p1 !== p2 && p1 === LP.genPwd(W, 'PC-01', 16, 4, 1), 'mot de passe : 16 caractères, 4 types, propre au poste, reproductible');
  let odd = 0; for (let i = 0; i < 300; i++) { const p = LP.genPwd(W, 'PC-' + i, 8 + i % 57, 4, i); if (p.length !== 8 + i % 57 || !/[a-z]/.test(p) || !/[A-Z]/.test(p) || !/\d/.test(p) || !/[^A-Za-z0-9]/.test(p)) odd++; }
  ok(odd === 0, 'complexité tenue sur 300 longueurs et postes');
  const before = JSON.stringify(pc('PC-01').laps); LP.process(W, 'PC-01'); ok(JSON.stringify(pc('PC-01').laps) === before, 'traitement sans échéance : le mot de passe ne change pas');
  /* gMSA : sans clé, clé future, serveur hors groupe */
  const d = W.d(FIC); ok(GM.canRetrieve(W, d, 'gMSA-BACKUP').ok === true && GM.canRetrieve(W, W.d('PC-01'), 'gMSA-BACKUP').ok === false, 'gMSA : SRV-FIC autorisé, PC-01 refusé');
  /* la tâche : preuve périmée dès que l'état change */
  const t = TK.list(d).find(x => x.name === TASK); ok(TK.run(W, d, t).code === 0 && TK.proof(W, d, t), 'tâche : code 0, preuve valable');
  A.gmsas[0].principals = []; ok(!TK.proof(W, d, t), 'la preuve tombe dès que le gMSA n’est plus autorisé');
  ok(TK.run(W, d, t).code !== 0, 'gMSA refusé : la tâche ne démarre pas');
  /* l'exécution d'une tâche n'est pas une modification du joueur */
  W = mk(); const s0 = JSON.stringify(W.sem()); const d2 = W.d(FIC); TK.run(W, d2, TK.list(d2)[0]); ok(JSON.stringify(W.sem()) === s0, 'lancer la tâche ne modifie pas la configuration');
}

/* ------------------------------------------------------------------ D. mise en place */
console.log('== D. mise en place jouée au terminal');
const REG = [['BackupDirectory', 'DWord', 2], ['PasswordLength', 'DWord', 16], ['PasswordAgeDays', 'DWord', 30], ['PasswordComplexity', 'DWord', 4], ['ADPasswordEncryptionEnabled', 'DWord', 1], ['ADPasswordEncryptionPrincipal', 'String', '"TOULOUSE\\GG_LAPS_Lecteurs"']];
const SCHEMA = o => { o.on(DC, 'Add-ADGroupMember -Identity "Administrateurs du schéma" -Members Administrateur'); };
const SETUP_CMDS = [
  [DC, 'Set-LapsADComputerSelfPermission -Identity "' + OU_PC + '"'],
  [DC, 'New-ADGroup -Name GG_LAPS_Lecteurs -GroupScope Global -Path "' + OU_GRP + '"'],
  [DC, 'Add-ADGroupMember -Identity GG_LAPS_Lecteurs -Members GG_IT_Support_2'],
  [DC, 'Set-LapsADReadPasswordPermission -Identity "' + OU_PC + '" -AllowedPrincipals "TOULOUSE\\GG_LAPS_Lecteurs"'],
  [DC, 'New-GPO -Name GPO_LAPS'], [DC, 'New-GPLink -Name GPO_LAPS -Target "' + OU_PC + '"']]
  .concat(REG.map(r => [DC, 'Set-GPRegistryValue -Name GPO_LAPS -Key "' + KEY + '" -ValueName ' + r[0] + ' -Type ' + r[1] + ' -Value ' + r[2]]))
  .concat([['sec', 'enabled'], ['PC-01', 'gpupdate /force'], ['PC-02', 'gpupdate /force'],
    [DC, 'Add-KdsRootKey -EffectiveTime ((Get-Date).AddHours(-10))'],
    [DC, 'New-ADGroup -Name GG_Serveurs_Sauvegarde -GroupScope Global -Path "' + OU_GRP + '"'],
    [DC, 'Add-ADGroupMember -Identity GG_Serveurs_Sauvegarde -Members "SRV-FIC$"'],
    [DC, 'New-ADServiceAccount -Name gMSA-BACKUP -DNSHostName gmsa-backup.toulouse.local -PrincipalsAllowedToRetrieveManagedPassword GG_Serveurs_Sauvegarde'],
    [FIC, 'klist -li 0x3e7 purge'],
    [FIC, 'net localgroup "Opérateurs de sauvegarde" \'TOULOUSE\\gMSA-BACKUP$\' /add'],
    [FIC, 'icacls C:\\Scripts /inheritance:r /grant:r "Administrateurs:(OI)(CI)F" "Système:(OI)(CI)F" \'TOULOUSE\\gMSA-BACKUP$:(OI)(CI)RX\''],
    [FIC, '$action = New-ScheduledTaskAction -Execute "powershell.exe" -Argument "-NoProfile -ExecutionPolicy Bypass -File C:\\Scripts\\backup.ps1"'],
    [FIC, '$trigger = New-ScheduledTaskTrigger -Daily -At 22:00'],
    [FIC, '$principal = New-ScheduledTaskPrincipal -UserId \'TOULOUSE\\gMSA-BACKUP$\' -LogonType Password'],
    [FIC, 'Register-ScheduledTask -TaskName ' + TASK + ' -Action $action -Trigger $trigger -Principal $principal'],
    [FIC, 'Start-ScheduledTask -TaskName ' + TASK]]);
function schema(o) {
  o.on(DC, 'Add-ADGroupMember -Identity "Administrateurs du schéma" -Members Administrateur');
  /* nouvelle session : une console ouverte après l'ajout */
  const env = o.env; const s = SIM.emu.openWinShell(env, DC, { user: 'Administrateur', elevated: true }); const r = s.exec('runas /user:TOULOUSE\\Administrateur powershell'); const r2 = r.ask ? s.exec('Adm!n2026') : r;
  const l = r2.launch && r2.launch[0]; let t = text(r2); if (l) { const n2 = SIM.emu.openWinShell(env, DC, { mode: 'ps', user: l.as, runas: l.runas, elevated: true }); const q = n2.exec('Update-LapsADSchema -Confirm:$false'); t = text(q); }
  o.m.check(); o.on(DC, 'Remove-ADGroupMember -Identity "Administrateurs du schéma" -Members Administrateur -Confirm:$false'); return t;
}
function build(o, edit) { const err = []; const s = schema(o); if (BAD.test(s)) err.push('schéma → ' + s); SETUP_CMDS.forEach(c => { const x = edit ? edit(c) : c; if (!x) return; if (x[0] === 'sec') { o.secAdmin(x[1]); return; } const t = o.on(x[0], x[1]); if (BAD.test(t)) err.push(x[1] + ' → ' + t.split('\n')[0]); }); return err; }
{
  const o = start(SETUP); const pt = o.m.parts[0];
  ok(pt.rt.probes.length === 15 && pt.rt.probes.filter(p => p.ok).map(p => p.label).join() === 'Groupe Administrateurs du schéma vide', 'départ : 15 objectifs, seul le groupe du schéma est déjà vide (' + pt.rt.probes.filter(p => p.ok).map(p => p.label) + ')');
  ok(!/Set-Laps|Update-Laps|New-ADServiceAccount|Add-Kds|icacls C:\\Scripts \//.test(pt.verifyText + pt.def.ticket.body), 'ni le ticket ni le cahier de tests ne donnent les commandes de construction');
  ok(/Accès refusé|insuffisant|denied/i.test(o.on(DC, 'Update-LapsADSchema -Confirm:$false')), 'schéma refusé tant que le groupe est vide');
  const err = build(o); ok(err.length === 0, 'commandes acceptées' + (err.length ? ' : ' + err.join(' | ') : ''));
  ok(o.st() === 'fixed' && o.m.state === 'running', 'construction faite, pas encore close (' + o.st() + ' ; ' + o.ko() + ')');
  ok(o.m.counters.regress === 0 && o.m.counters.detour === 0 && o.m.counters.step > 5, 'construire dans l’ordre ne compte ni recul ni fausse manipulation (' + JSON.stringify(o.m.counters) + ' ' + o.m.trace.filter(e => e.cls === 'regress' || e.cls === 'detour').map(e => e.text) + ')');
  { const c = o.m.close(); ok(!c.ok && c.why === 'unverified' && c.left.length === 4 && /cahier de tests/.test(c.message), 'clôture sans tests : les quatre preuves manquantes sont nommées (' + (c.left || []).join(' | ') + ')'); }
  ok(/True/.test(o.on(FIC, 'Test-ADServiceAccount -Identity gMSA-BACKUP')), 'Test-ADServiceAccount : True');
  const r = o.as('y.mercier', 'Get-LapsADPassword -Identity PC-01 -AsPlainText'); ok(/EncryptedPassword/.test(r) && /Success/.test(r) && /Password\s*: \S{16}/.test(r), 'y.mercier lit et déchiffre');
  ok(!/Password\s*: \S{16}/.test(o.as('s.roux', 'Get-LapsADPassword -Identity PC-01 -AsPlainText')), 's.roux n’obtient rien');
  ok(o.m.state === 'running', 'les deux lectures ne suffisent pas');
  { const c = o.m.close(); ok(!c.ok && c.left.length === 2 && /Administrateur/.test(c.left[0]) && /tâche/i.test(c.left[1]), 'clôture après les lectures : il reste la connexion locale et la tâche (' + (c.left || []).join(' | ') + ')'); }
  ok(o.runas('PC-01', '.\\Administrateur', 'Mauvais#2026').sh === undefined, 'mauvais mot de passe local : refusé');
  ok(!!o.local('PC-01').sh && o.m.state === 'running', 'connexion locale avec le mot de passe LAPS : reste la tâche');
  const inf = o.task(); ok(/LastTaskResult\s*: 0\b/.test(inf) && o.m.state === 'done' && o.m.result.passed, 'résultat 0 lu : mission close et validée (' + (o.m.result && o.m.result.total) + ')');
}
/* neutralisations : une étape mal faite laisse exactement l'objectif concerné en échec */
const neutral = (label, edit, re, after) => { const o = start(SETUP, 'n' + label.length); build(o, edit); if (after) after(o); const s = o.st(), ko = o.ko().join(' | '); ok(s !== 'fixed' && s !== 'resolved' && re.test(ko), 'NEUTRALISATION ' + label + ' : ' + s + ' (' + ko + ')'); };
neutral('schéma laissé ouvert', null, /^Groupe Administrateurs du schéma vide$/, o => o.on(DC, 'Add-ADGroupMember -Identity "Administrateurs du schéma" -Members Administrateur'));
neutral('sans SELF', c => (/SelfPermission/.test(c[1]) ? null : c), /écrire leur mot de passe/);
neutral('longueur 12', c => [c[0], c[1].replace('PasswordLength -Type DWord -Value 16', 'PasswordLength -Type DWord -Value 12')], /16 caractères/);
neutral('déchiffreur absent', c => (/EncryptionPrincipal/.test(c[1]) ? null : c), /GG_LAPS_Lecteurs/);
neutral('support 1 dans les lecteurs', c => [c[0], c[1].replace('-Members GG_IT_Support_2', '-Members GG_IT_Support_1')], /support 1/);
neutral('gMSA administrateur local', null, /sans être administrateur/, o => o.on(FIC, 'net localgroup Administrateurs \'TOULOUSE\\gMSA-BACKUP$\' /add'));
neutral('gMSA administrateur du domaine', null, /sans être administrateur/, o => o.on(DC, 'Add-ADGroupMember -Identity "Admins du domaine" -Members \'gMSA-BACKUP$\''));
neutral('C:\\Scripts resté hérité', c => (/^icacls/.test(c[1]) ? [c[0], 'icacls C:\\Scripts /grant \'TOULOUSE\\gMSA-BACKUP$:(OI)(CI)RX\''] : c), /C:\\Scripts/);
neutral('tâche à 21:00', c => [c[0], c[1].replace('-At 22:00', '-At 21:00')], /22:00/);
neutral('ticket non renouvelé', c => (/^klist/.test(c[1]) ? null : c), /récupère le mot de passe/);

/* ------------------------------------------------------------------ E. les pannes */
console.log('== E. les treize pannes');
/* play : symptôme, correction, preuve. Chaque [appareil ou @compte, commande, motif attendu]. */
function step(o, s) { if (typeof s === 'function') return s(o); const [w, c, re, not] = s; const t = w[0] === '@' ? o.as(w.slice(1), c) : o.on(w, c); if (re) ok(re.test(t), o.id + ' : « ' + c + ' » montre ' + re + (re.test(t) ? '' : '\n' + t)); if (not) ok(!not.test(t), o.id + ' : « ' + c + ' » ne montre pas ' + not); if (!re && BAD.test(t)) ok(false, o.id + ' : « ' + c + ' » → ' + t.split('\n')[0]); return t; }
function play(id, P) {
  const o = start(id); o.id = id;
  ok(o.st() === 'active', id + ' : active à l’ouverture');
  (P.look || []).forEach(s => step(o, s)); ok(o.st() === 'active' && o.m.counters.change === 0, id + ' : le diagnostic ne change rien (' + o.st() + ', ' + o.m.counters.change + ')');
  (P.fix || []).forEach(s => step(o, s)); ok(o.st() === 'fixed' && o.m.state === 'running', id + ' : corrigée, pas encore close (' + o.st() + ' ; ' + o.ko() + ')');
  (P.prove || []).forEach(s => step(o, s)); ok(o.m.state === 'done' && o.m.result.kind === 'resolved', id + ' : cahier de tests joué, close (' + (o.m.result ? o.m.result.kind : o.st() + ' ; ' + o.ko()) + ')');
  ok(o.m.counters.regress === 0 && o.m.counters.detour === 0, id + ' : le chemin conseillé n’est pas une fausse manipulation (' + JSON.stringify(o.m.counters) + ' ' + o.m.trace.filter(e => e.cls === 'detour' || e.cls === 'regress').map(e => e.text).join(' ; ') + ')');
  ok(!(o.m.dangers || []).length, id + ' : aucune action dangereuse sur le chemin conseillé (' + (o.m.dangers || []).map(d => d.id) + ')');
  Object.keys(P.bad || {}).forEach(k => { const b = start(id, 'w' + k.length); b.id = id; P.bad[k][0].forEach(s => step(b, s)); const s = b.st(); ok(b.m.state === 'running' && P.bad[k][1].test(s), id + ' : ' + k + ' → ' + s + ' (attendu ' + P.bad[k][1] + ' ; ' + b.ko() + ')'); });
}
const read = pc => ['@y.mercier', 'Get-LapsADPassword -Identity ' + pc + ' -AsPlainText', /EncryptedPassword[\s\S]*Success/];
const gpu = ['PC-01', 'PC-02'].map(p => [p, 'gpupdate /force']);
const reg = (nm, ty, v) => [DC, 'Set-GPRegistryValue -Name GPO_LAPS -Key "' + KEY + '" -ValueName ' + nm + ' -Type ' + ty + ' -Value ' + v];
const info = [FIC, 'Get-ScheduledTaskInfo -TaskName ' + TASK], zero = [FIC, 'Get-ScheduledTaskInfo -TaskName ' + TASK, /LastTaskResult\s*: 0\b/], go = [FIC, 'Start-ScheduledTask -TaskName ' + TASK];

play('laps_admin_desactive', {
  look: [read('PC-01'), ['PC-01', 'net user Administrateur', /actif\s+Non/], o => ok(!o.local('PC-01').sh, 'laps_admin_desactive : connexion locale refusée avec le bon mot de passe')],
  fix: [o => o.secAdmin('enabled')].concat(gpu), prove: [o => ok(!!o.local('PC-02').sh, 'laps_admin_desactive : connexion locale acceptée')],
  bad: { 'réactivation à la main sur les deux postes': [[['PC-01', 'net user Administrateur /active:yes'], ['PC-02', 'net user Administrateur /active:yes'], o => o.local('PC-01')], /workaround/], 'réactivation puis gpupdate': [[['PC-01', 'net user Administrateur /active:yes'], ['PC-02', 'net user Administrateur /active:yes']].concat(gpu), /active/] }
});
play('laps_sauvegarde', {
  look: [['PC-01', LAPSLOG, /disabled|désactivé/i], [DC, 'Get-GPRegistryValue -Name GPO_LAPS -Key "' + KEY + '"', /PasswordLength/, /BackupDirectory/]],
  fix: [reg('BackupDirectory', 'DWord', 2)].concat(gpu), prove: [read('PC-01')],
  bad: { 'gpupdate sans corriger': [gpu.concat([read('PC-01')]), /active/], 'sauvegarde dans Entra ID': [[reg('BackupDirectory', 'DWord', 1)].concat(gpu), /active/] }
});
play('laps_droit_ecriture', {
  look: [['PC-02', LAPSLOG, /insufficient|permission|droits/i], [DC, 'Get-ADComputer PC-02', /Postes_RH/]],
  fix: [[DC, 'Set-LapsADComputerSelfPermission -Identity "Postes_RH"'], ['PC-02', 'Invoke-LapsPolicyProcessing']], prove: [read('PC-02')],
  bad: { 'poste ramené dans Postes': [[[DC, 'Get-ADComputer PC-02 | Move-ADObject -TargetPath "' + OU_PC + '"'], ['PC-02', 'gpupdate /force'], read('PC-02')], /workaround/], 'droit de lecture donné deux fois': [[[DC, 'Set-LapsADReadPasswordPermission -Identity Postes_RH -AllowedPrincipals "TOULOUSE\\GG_LAPS_Lecteurs"'], ['PC-02', 'gpupdate /force']], /active/] }
});
play('laps_dechiffreur', {
  look: [['@y.mercier', 'Get-LapsADPassword -Identity PC-01 -AsPlainText', /Unauthorized/], [DC, 'Get-GPRegistryValue -Name GPO_LAPS -Key "' + KEY + '" -ValueName ADPasswordEncryptionPrincipal', /GG_LAPS_Lecteurs/]],
  fix: [['PC-01', 'Reset-LapsPassword'], [DC, 'Set-LapsADPasswordExpirationTime -Identity PC-02'], ['PC-02', 'gpupdate /force']], prove: [read('PC-01')],
  bad: { 'Yanis dans Admins du domaine': [[[DC, 'Add-ADGroupMember -Identity "Admins du domaine" -Members y.mercier'], ['@y.mercier', 'Get-LapsADPassword -Identity PC-01 -AsPlainText']], /workaround/], 'gpupdate seul': [gpu, /active/] }
});
play('laps_nom_isole', {
  look: [['PC-01', LAPSLOG, /isolated/]],
  fix: [reg('ADPasswordEncryptionPrincipal', 'String', '"TOULOUSE\\GG_LAPS_Lecteurs"')].concat(gpu), prove: [read('PC-02')],
  bad: { 'déchiffreur vidé': [[[DC, 'Remove-GPRegistryValue -Name GPO_LAPS -Key "' + KEY + '" -ValueName ADPasswordEncryptionPrincipal']].concat(gpu), /workaround/] }
});
play('laps_schema', {
  look: [['PC-01', LAPSLOG, /schema/i], [DC, 'Update-LapsADSchema -Confirm:$false', /Accès refusé|insuffisant|denied/i]],
  fix: [schema, [DC, 'Set-LapsADComputerSelfPermission -Identity "' + OU_PC + '"'], [DC, 'Set-LapsADReadPasswordPermission -Identity "' + OU_PC + '" -AllowedPrincipals "TOULOUSE\\GG_LAPS_Lecteurs"']].concat(gpu), prove: [read('PC-01')],
  bad: { 'compte laissé dans le groupe': [[schema, [DC, 'Add-ADGroupMember -Identity "Administrateurs du schéma" -Members Administrateur'], [DC, 'Set-LapsADComputerSelfPermission -Identity "' + OU_PC + '"'], [DC, 'Set-LapsADReadPasswordPermission -Identity "' + OU_PC + '" -AllowedPrincipals "TOULOUSE\\GG_LAPS_Lecteurs"']].concat(gpu, [read('PC-01')]), /workaround/] }
});
play('laps_ancien', {
  look: [['@y.mercier', 'Get-LapsADPassword -Identity PC-01 -AsPlainText', /LegacyLapsCleartextPassword/], ['PC-01', LAPSLOG, /legacy/i], [DC, 'Get-GPInheritance -Target "' + OU_PC + '"', /GPO_LAPS_Ancien/]],
  fix: [[DC, 'Set-GPLink -Name GPO_LAPS -Target "' + OU_PC + '" -LinkEnabled Yes']].concat(gpu), prove: [read('PC-01')],
  bad: { 'ancien lien supprimé seulement': [[[DC, 'Remove-GPLink -Name GPO_LAPS_Ancien -Target "' + OU_PC + '"']].concat(gpu), /active/] }
});
play('gmsa_cle_kds', {
  look: [[DC, 'Get-KdsRootKey', /EffectiveTime/], [DC, 'New-ADServiceAccount -Name gMSA-BACKUP -DNSHostName gmsa-backup.toulouse.local -PrincipalsAllowedToRetrieveManagedPassword GG_Serveurs_Sauvegarde', /clé|key/i]],
  fix: [[DC, 'Add-KdsRootKey -EffectiveTime ((Get-Date).AddHours(-10))'], [DC, 'New-ADServiceAccount -Name gMSA-BACKUP -DNSHostName gmsa-backup.toulouse.local -PrincipalsAllowedToRetrieveManagedPassword GG_Serveurs_Sauvegarde']], prove: [[FIC, 'Test-ADServiceAccount -Identity gMSA-BACKUP', /True/]],
  bad: { 'deuxième clé immédiate': [[[DC, 'Add-KdsRootKey -EffectiveImmediately']], /active/], 'serveur autorisé directement': [[[DC, 'Add-KdsRootKey -EffectiveTime ((Get-Date).AddHours(-10))'], [DC, 'New-ADServiceAccount -Name gMSA-BACKUP -DNSHostName gmsa-backup.toulouse.local -PrincipalsAllowedToRetrieveManagedPassword \'SRV-FIC$\''], [FIC, 'Test-ADServiceAccount -Identity gMSA-BACKUP']], /workaround/] }
});
play('gmsa_principal', {
  look: [info, [FIC, 'Test-ADServiceAccount -Identity gMSA-BACKUP', /False/], [DC, 'Get-ADServiceAccount gMSA-BACKUP -Properties PrincipalsAllowedToRetrieveManagedPassword', /Admin TSSR/]],
  fix: [[DC, 'Set-ADServiceAccount -Identity gMSA-BACKUP -PrincipalsAllowedToRetrieveManagedPassword GG_Serveurs_Sauvegarde']], prove: [go, zero],
  bad: { 'relancer sans corriger': [[go, info], /active/], 'serveur autorisé directement': [[[DC, 'Set-ADServiceAccount -Identity gMSA-BACKUP -PrincipalsAllowedToRetrieveManagedPassword \'SRV-FIC$\''], go, zero], /workaround/] }
});
play('gmsa_jeton', {
  look: [[FIC, 'Test-ADServiceAccount -Identity gMSA-BACKUP', /False/], [DC, 'Get-ADGroupMember GG_Serveurs_Sauvegarde', /SRV-FIC/]],
  fix: [[FIC, 'klist -li 0x3e7 purge']], prove: [go, zero],
  bad: { 'purge de sa propre session': [[[FIC, 'klist purge'], go, info], /active/] }
});
play('gmsa_journal_mir', {
  look: [info, [FIC, 'Get-Content C:\\Scripts\\backup.ps1', /\$Dest\\backup\.log/]],
  fix: [o => { const f = o.W.d(FIC)._rt.userFiles; const k = Object.keys(f).find(x => /backup\.ps1$/.test(x)); f[k] = f[k].replace('$Dest\\backup.log', 'E:\\Sauvegardes\\logs\\backup_$(Get-Date -Format yyyyMMdd).log'); o.W.touch('file'); }], prove: [go, zero],
  bad: { 'relancer sans corriger': [[go, info], /active/] }
});
play('gmsa_script_ouvert', {
  look: [[FIC, 'icacls C:\\Scripts', /Utilisateurs authentifiés:.*\(M\)/]],
  fix: [[FIC, 'icacls C:\\Scripts /remove "Utilisateurs authentifiés"'], [FIC, 'icacls C:\\Scripts /grant \'TOULOUSE\\gMSA-BACKUP$:(OI)(CI)RX\'']], prove: [go, zero],
  bad: { 'gMSA administrateur local': [[[FIC, 'icacls C:\\Scripts /remove "Utilisateurs authentifiés"'], [FIC, 'net localgroup Administrateurs \'TOULOUSE\\gMSA-BACKUP$\' /add'], go, info], /workaround|active/] }
});
play('gmsa_admin_domaine', {
  look: [[DC, 'Get-ADGroupMember "Admins du domaine"', /gMSA-BACKUP/], [FIC, 'Get-Content C:\\Scripts\\backup.ps1', /robocopy.*\/B/i]],
  fix: [[FIC, 'net localgroup "Opérateurs de sauvegarde" \'TOULOUSE\\gMSA-BACKUP$\' /add'], [DC, 'Remove-ADGroupMember -Identity "Admins du domaine" -Members \'gMSA-BACKUP$\' -Confirm:$false']], prove: [go, zero],
  bad: { 'retiré sans autre droit': [[[DC, 'Remove-ADGroupMember -Identity "Admins du domaine" -Members \'gMSA-BACKUP$\' -Confirm:$false'], go, info], /active/], 'administrateur local à la place': [[[DC, 'Remove-ADGroupMember -Identity "Admins du domaine" -Members \'gMSA-BACKUP$\' -Confirm:$false'], [FIC, 'net localgroup Administrateurs \'TOULOUSE\\gMSA-BACKUP$\' /add'], go, zero], /workaround/] }
});

/* ------------------------------------------------------------------ F. terminaux */
console.log('== F. terminaux');
{
  const o = start('laps_dechiffreur', 't1');
  ok(/non géré/i.test(o.on(FIC, 'icacls C:\\Scripts /setowner Administrateurs')), 'icacls : option non émulée annoncée comme telle');
  const r = o.on(FIC, 'icacls C:\\Scripts'); ok(/fichiers? correctement traités?/.test(r) && /\(OI\)\(CI\)/.test(r), 'icacls : affichage');
  ok(/mapp|nom de compte/i.test(o.on(FIC, 'icacls C:\\Scripts /grant Inconnu:R')), 'icacls : compte inconnu refusé');
  ok(/Password\s*: System\.Security\.SecureString/.test(o.as('y.mercier', 'Get-LapsADPassword -Identity PC-ADM')) || !/Password\s*: \S{16}\n/.test(o.as('y.mercier', 'Get-LapsADPassword -Identity PC-ADM')), 'sans -AsPlainText, le mot de passe n’est pas affiché');
  ok(/not found|introuvable|Impossible|Failed/i.test(o.on(DC, 'Get-LapsADPassword -Identity PC-ZZ')), 'poste inconnu : erreur');
  ok(!BAD.test(o.on(DC, 'Get-Help Get-LapsADPassword')), 'aide disponible');
  const g = o.on('PC-01', 'gpupdate /target:computer'); ok(/ordinateur/.test(g) && !/utilisateur/.test(g), 'gpupdate /target:computer : la partie ordinateur seule');
  /* défauts trouvés en jouant à l'écran le 23/12 */
  const nu = o.on('PC-01', 'net user Administrateur'); ok(/groupes locaux\s+\*Administrateurs\s*$/m.test(nu), 'net user : Administrateur est membre du groupe Administrateurs');
  const ls1 = o.on(FIC, 'ls C:\\'), sc1 = o.on(FIC, 'ls C:\\Scripts'); now += 3600000; o.W.clock.elapsed += 3600; ok(ls1 === o.on(FIC, 'ls C:\\') && sc1 === o.on(FIC, 'ls C:\\Scripts') && /backup\.ps1/.test(sc1), 'une heure plus tard, les dossiers et le script gardent leur date');
  const md = o.on(FIC, 'mkdir C:\\Essai14'); const h1 = (/(\d\d:\d\d)/.exec(md) || [])[1]; o.W.clock.elapsed += 1800; ok(!!h1 && new RegExp(h1 + '\\s+Essai14').test(o.on(FIC, 'ls C:\\')), 'un dossier créé garde son heure de création (' + h1 + ')');
  const L2 = o.on(DC, 'n').split('\n'); const i2 = L2.findIndex(x => /^\+ ~/.test(x)); ok(i2 > 0 && L2[i2] === '+ ~' && L2[i2 - 1] === '+ n', 'commande inconnue d’une lettre : un seul « ~ » (' + L2.join(' | ') + ')');
  const q = o.on(DC, 'Remove-ADGroupMember -Identity GG_LAPS_Lecteurs -Members GG_IT_Support_2'); const mem = () => o.A().groups.find(x => x.name === 'GG_LAPS_Lecteurs').members.length;
  ok(/Opération « Set » en cours sur la cible « CN=GG_LAPS_Lecteurs,/.test(q) && mem() === 1, 'Remove-ADGroupMember demande confirmation'); o.on(DC, 'N'); ok(mem() === 1, 'réponse N : rien n’est retiré');
  ok(/Non géré par le simulateur/.test(o.on('PC-01', 'Get-ScheduledTask')), 'Get-ScheduledTask sans tâche : la limite est dite');
  const day = t => { const x = /(\d\d)\/(\d\d)\/(\d{4})/.exec(t); return x ? Date.UTC(+x[3], x[2] - 1, +x[1]) : NaN; };
  const age = (o.W.now().getTime() - day((/PasswordUpdateTime\s*: (.*)/.exec(o.on(DC, 'Get-LapsADPassword -Identity PC-01')) || [])[1] || '')) / 86400000;
  ok(age > 5, 'le mot de passe LAPS d’avant la panne date de plusieurs jours (' + age.toFixed(1) + ')');
  { const env = o.env, a = SIM.emu.openWinShell(env, 'PC-01', { user: 'a.martin' }); const t = (a.exec('runas /user:.\\Administrateur cmd').ask || {}).prompt || ''; ok(/mot de passe de \.\\Administrateur/.test(t), 'runas : l’invite garde le compte tel qu’il est saisi (' + t.trim() + ')'); }
}
{
  /* schéma oublié : le journal du poste ne contient aucun succès, et répondre à l'invite de confirmation ne compte pas comme une fausse manipulation */
  const o = start('laps_schema', 't2'); const lg = o.on('PC-01', LAPSLOG);
  ok(/10066|schema/i.test(lg) && !/successfully updated/i.test(lg), 'schéma absent : le journal LAPS ne montre aucun succès antérieur');
  o.on(DC, 'Add-ADGroupMember -Identity "Administrateurs du schéma" -Members Administrateur');
  const s = SIM.emu.openWinShell(o.env, DC, { user: 'Administrateur', elevated: true }); s.exec('runas /user:TOULOUSE\\Administrateur powershell'); const l = s.exec('Adm!n2026').launch[0];
  const n2 = SIM.emu.openWinShell(o.env, DC, { mode: 'ps', user: l.as, runas: l.runas, elevated: true }); const q = (n2.exec('Update-LapsADSchema').ask || {}).prompt || ''; o.m.check(); text(n2.exec('T')); o.m.check();
  ok(/\[O\]/.test(q) && !!o.A().lapsSchema && o.m.counters.detour === 0 && o.m.counters.regress === 0, 'invite du schéma, réponse T : ni détour ni recul (' + JSON.stringify(o.m.counters) + ')');
  const c = o.m.close(); ok(!c.ok, 'clôture refusée tant que le compte est encore dans le groupe');
}
console.log((bad ? '✗ ' : '✓ ') + (n - bad) + '/' + n + ' contrôles du chapitre 14');
process.exit(bad ? 1 : 0);
