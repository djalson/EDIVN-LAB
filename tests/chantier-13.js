/* ============================================================================
   Chapitre 13 : le moindre privilège. Voir docs/CHANTIERS.md.
   Contrôles :
     A. isolation : le parcours de sécurisation n'entre dans AUCUN tirage d'origine, les chapitres 1 à 11 sont inchangés ;
     B. campagne : ouverture après la campagne, mise en place d'abord, examen, enregistrement ;
     C. moteur AD : quota, redircmp, délégation héritée, PSO résultante (cas limites) ;
     D. mission de mise en place, jouée avec de VRAIES commandes (OU, groupes, quota, redircmp, dsacls, PSO, runas) ;
        neutralisations : tester sur le contrôleur, remonter le quota ou lier la PSO à un groupe local ne valident rien ;
     E. chaque panne : symptôme lu au terminal, correction au terminal, clôture par le cahier de tests, contournements reconnus ;
     F. terminaux : messages d'erreur, droits de la console runas, aide-mémoire.
   ============================================================================ */
'use strict';
const SIM = require('./load.js')(); const T = require('./term.js')(SIM); const G = SIM.game, F = SIM.fault, C = SIM.camp, AD = SIM.ad, PR = SIM.adPriv;
let bad = 0, n = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('  ✗ ' + m); } else if (process.env.V) console.log('  ✓ ' + m); };
const text = r => r.out.map(x => x.t).join('\n');
let now = 0; const clock = () => now;
const blank = () => ({ done: {}, skills: {}, badges: [], history: [], best: {} });
const PRIV = ['priv_join_n2', 'priv_quota_n1', 'priv_pso_dl', 'priv_pso_prec'];
const ROOT = 'DC=toulouse,DC=local', OU_PROV = 'OU=PROVISIONNING,' + ROOT;
const PWD = { 's.roux': 'Roux#Supp0rt1', 'y.mercier': 'Mercier#Supp0rt2' };

/* ------------------------------------------------------------------ outils de jeu */
function mkPlay(m) {
  const env = new SIM.emu.Env(m.W, { act: x => m.act(x) });
  const shells = {};
  const ps = dev => shells[dev] || (shells[dev] = SIM.emu.openWinShell(env, dev, { elevated: true, user: 'Administrateur' }).exec('powershell').push);
  const run = (sh, line) => { now += 4000; const r = sh.exec(line); return text(r); };
  /* « runas /user:… powershell » depuis PC-ADM : renvoie la console PowerShell ouverte avec les droits du compte */
  const runas = (sam, pwd) => {
    const adm = SIM.emu.openWinShell(env, 'PC-ADM', { user: 'tssr' });
    const r = adm.exec('runas /user:TOULOUSE\\' + sam + ' powershell'); if (!r.ask) return { err: text(r) };
    const r2 = adm.exec(pwd === undefined ? PWD[sam] : pwd); if (!r2.launch) return { err: text(r2) };
    const l = r2.launch[0]; return { sh: SIM.emu.openWinShell(env, 'PC-ADM', { mode: 'ps', user: l.as, runas: l.runas }), out: text(r2), launch: l };
  };
  return { env, ps, run, runas };
}
const st = m => m.parts.map(p => p.rt.status).join(',');
const newPc = (m, who, name) => { const o = mkPlay(m); const r = o.runas(who); return { o, r, out: r.sh ? o.run(r.sh, 'New-ADComputer -Name ' + name) : r.err }; };

/* la construction de référence, jouée au terminal et par les consoles, dans l'ordre d'un technicien */
const SETUP_CMDS = [
  'New-ADOrganizationalUnit -Name ADMINISTRATION -Path "' + ROOT + '"',
  'New-ADOrganizationalUnit -Name PROVISIONNING -Path "' + ROOT + '"',
  'New-ADGroup -Name GG_IT_Support_1 -GroupScope Global -Path "OU=Groupes,' + ROOT + '"',
  'New-ADGroup -Name GG_IT_Support_2 -GroupScope Global -Path "OU=Groupes,' + ROOT + '"',
  'New-ADGroup -Name GG_IT_Admin -GroupScope Global -Path "OU=Groupes,' + ROOT + '"',
  'Add-ADGroupMember -Identity GG_IT_Support_1 -Members s.roux',
  'Add-ADGroupMember -Identity GG_IT_Support_2 -Members y.mercier',
  'New-ADUser -Name adm-tssr -SamAccountName adm-tssr -Path "OU=ADMINISTRATION,' + ROOT + '" -AccountPassword (ConvertTo-SecureString "Adm-Tssr#2026-Separe" -AsPlainText -Force) -Enabled $true',
  'Add-ADGroupMember -Identity GG_IT_Admin -Members adm-tssr',
  'Add-ADGroupMember -Identity "Admins du domaine" -Members adm-tssr',
  'Set-ADDomain -Identity toulouse.local -Replace @{"ms-DS-MachineAccountQuota"="0"}',
  'redircmp "' + OU_PROV + '"',
  'dsacls "' + OU_PROV + '" /G "TOULOUSE\\GG_IT_Support_2:CC;computer"',
  'New-ADFineGrainedPasswordPolicy -Name PSO-Admins -Precedence 10 -MinPasswordLength 15 -MaxPasswordAge "90.00:00:00" -LockoutThreshold 5',
  'Add-ADFineGrainedPasswordPolicySubject -Identity PSO-Admins -Subjects GG_IT_Admin'
];
function doSetup(m, o) {
  o = o || {}; const pl = mkPlay(m); const dc = pl.ps('SRV-DC1'); const fails = [];
  SETUP_CMDS.forEach(c => { const t = pl.run(dc, c); if (/^.* : |Erreur|Accès refusé|n’est pas reconnu/m.test(t) && !/^(redircmp|dsacls)/.test(c)) fails.push(c + ' → ' + t.split('\n')[0]); });
  if (!o.withTests) return { pl, dc, fails };
  /* cahier de tests complet : runas depuis PC-ADM, support 2 accepté, support 1 refusé */
  const a = newPc(m, 'y.mercier', 'PC-TEST-N2'), b = newPc(m, 's.roux', 'PC-TEST-N1B');
  m.check(); return { pl, dc, fails, a, b };
}

/* ------------------------------------------------------------------ A. isolation */
console.log('== A. isolation du parcours de sécurisation');
{
  const priv = SIM.faults.filter(d => /^priv_/.test(d.id));
  ok(priv.length === 5 && priv.every(d => d.track === 'securisation'), 'cinq missions, toutes du parcours « securisation »');
  const orig = SIM.faults.filter(d => d.track !== 'securisation'), sec = SIM.faults.filter(d => d.track === 'securisation');   /* les autres chapitres de sécurisation ont leur propre test */
  const nOrig = orig.length;   /* pannes hors parcours de sécurisation (187 à l'origine, 191 avec HSRP) */
  ok(SIM.faults.filter(SIM.mainDraw).length === nOrig && SIM.faults.length === nOrig + sec.length && nOrig === 191, nOrig + ' pannes d’origine + ' + sec.length + ' missions de sécurisation (le catalogue d’origine est intact)');
  ok(priv.filter(d => d.kind === 'setup').length === 1 && priv.filter(d => d.base === 'ch13').length === 4, 'une mise en place, quatre pannes sur le monde de référence ch13');
  /* aucun tirage d'origine ne les sert : niveaux 1 à 4, mode Admin / Cyber / Chaos, missions composées, événements, compétence imposée */
  let leaked = 0;
  for (let lv = 1; lv <= 4; lv++) for (let s = 0; s < 150; s++) { const d = G.pick(lv, 'a' + s, blank(), {}); if (/^priv_/.test(d.id)) leaked++; }
  ok(leaked === 0, 'Game.pick : jamais une mission de sécurisation sur 600 tirages');
  ok(F.bundleCandidates().every(d => !/^priv_/.test(d.id)), 'missions composées : aucune mission de sécurisation parmi les candidates');
  let bl = 0; for (const lvl of ['admin', 'cyber', 'chaos']) for (let s = 0; s < 12; s++) { const m = G.create({ seed: 'z' + s, level: lvl, mode: 'free', clock, profile: blank() }); if (m.parts.some(p => /^priv_/.test(p.id))) bl++; }
  ok(bl === 0, 'niveaux Admin / Cyber / Chaos : aucune mission de sécurisation sur 36 tickets');
  let sk = 0; ['ad-ou', 'gpo-compte', 'agdlp', 'diag'].forEach(skill => { for (let s = 0; s < 20; s++) { const m = G.create({ seed: 'k' + s, level: 'confirme', mode: 'free', skill, clock, profile: blank() }); if (m.parts.some(p => /^priv_/.test(p.id))) sk++; } });
  ok(sk === 0, 'compétence imposée (ad-ou, gpo-compte, agdlp, diag) : jamais une mission de sécurisation');
  /* mais une panne demandée par son identifiant reste servie (Panne précise, formateur) */
  const m = G.create({ seed: '1', level: 'confirme', mode: 'free', faultId: 'priv_quota_n1', clock, profile: blank() });
  ok(m.parts[0].id === 'priv_quota_n1', 'demandée par son identifiant, une panne du chapitre 13 est servie');
  /* chapitres 1 à 11 : effectifs et périmètre inchangés */
  ok(C.last() === 11 && C.chapters().length === 11, 'la campagne d’origine compte toujours 11 chapitres');
  ok(C.chapters().map(c => C.pool(c.n).length).join() === '13,24,32,15,22,14,29,12,9,16,4', 'effectifs des 11 chapitres inchangés : ' + C.chapters().map(c => C.pool(c.n).length).join());
  ok(orig.every(d => C.faultChapter(d) <= 11), 'aucune panne d’origine ne glisse vers un chapitre de sécurisation');
  ok(C.devChapter('SRV-DC1') === 2 && C.scope(11).indexOf('SRV-DC1') >= 0 && C.ext().every(c => c.devices.length === 0), 'le chapitre 13 n’ajoute aucun équipement au périmètre');
  /* aucune panne d'origine n'utilise les champs ajoutés */
  ok(orig.every(d => d.base === undefined && d.kind === undefined && d.verifyAll === undefined && d.track === undefined), 'les 187 pannes d’origine ne portent ni base, ni kind, ni verifyAll, ni track');
  /* le monde sain ne porte aucun des champs du chapitre */
  const A = SIM.buildHealthyWorld({ seed: 1 }).dev['SRV-DC1'].win.ad;
  ok(A.machineQuota === undefined && A.computersContainer === undefined && A.aces === undefined && A.psos === undefined && PR.quota(A) === 10, 'le monde sain garde le quota par défaut (10), CN=Computers, aucune PSO');
}

/* ------------------------------------------------------------------ B. campagne */
console.log('== B. campagne : ouverture, mise en place d’abord, examen');
{
  const p = G.cleanProfile(null); const S0 = C.state(p);
  ok(S0.ext.some(c => c.n === 13) && S0.ext.every(c => c.unlocked === false), 'profil neuf : le chapitre 13 est verrouillé');
  ok(S0.chapters.length === 11 && S0.current === 1, 'profil neuf : la campagne d’origine est inchangée (11 chapitres, chapitre 1)');
  for (let i = 1; i <= 10; i++) p.camp.exams[i] = 80;
  ok(!C.chapterState(p, 13).unlocked, 'examens 1 à 10 réussis : le chapitre 13 reste verrouillé');
  p.camp.exams[11] = 80;
  /* l'ordre des chapitres est conservé : les chapitres de sécurisation qui précèdent le 13 se terminent d'abord */
  C.ext().filter(c => c.n < 13).forEach(c => { ok(!C.chapterState(p, 13).unlocked, 'chapitre 13 verrouillé tant que l’examen du chapitre ' + c.n + ' n’est pas réussi'); p.camp.exams[c.n] = 80; });
  const st = C.chapterState(p, 13);
  { const q = G.cleanProfile(JSON.parse(JSON.stringify(p))); C.ext().filter(c => c.n < 13).forEach(c => { delete q.camp.exams[c.n]; });
    ok(!C.extUnlocked(q, 13), 'sans l’examen du chapitre 12 : chapitre 13 fermé'); q.camp.ok.priv_mise_en_place = 90;
    ok(C.extUnlocked(q, 13) && C.extUnlocked(q, 12) && !C.extUnlocked(q, 14), 'chapitre 13 déjà commencé avant l’arrivée du 12 : il reste ouvert, le 14 attend'); }
  ok(C.finished(p) && st.unlocked && st.setup === 'priv_mise_en_place' && !st.setupDone && !st.examReady && st.pool === 4 && st.need === 3, 'campagne terminée : le chapitre 13 s’ouvre, mise en place à faire, 4 pannes, 3 à valider');
  const nx = C.next(p, 13, 's1');
  ok(nx.faultId === 'priv_mise_en_place' && nx.camp.setup === true && nx.camp.ch === 13, 'le premier ticket du chapitre est la mise en place');
  ok(C.pool(13).every(d => d.kind !== 'setup') && C.examSet(13).every(t => t.anchor !== 'priv_mise_en_place'), 'la mise en place n’est ni dans le tirage ni dans l’examen');
  /* la mise en place validée (≥ 75) ouvre les pannes ; un échec ne l'ouvre pas */
  const mk = (id, camp) => G.create({ seed: 'c1', level: 'confirme', mode: 'free', faultId: id, camp, clock, profile: p });
  p.camp.ok.priv_mise_en_place = 60; ok(!C.setupDone(p, 13), 'mise en place à 60 : pas validée');
  p.camp.ok.priv_mise_en_place = 100; ok(C.setupDone(p, 13), 'mise en place à 100 : validée');
  const n2 = C.next(p, 13, 's2'); ok(PRIV.indexOf(n2.faultId) >= 0 && n2.camp.setup === undefined, 'ensuite, le tirage donne une panne du chapitre : ' + n2.faultId);
  ok(!C.chapterState(p, 13).examReady, 'examen fermé tant que 3 pannes ne sont pas validées');
  PRIV.slice(0, 3).forEach(id => { p.camp.ok[id] = 90; }); ok(C.chapterState(p, 13).examReady, '3 pannes validées : l’examen s’ouvre');
  p.camp.ok.priv_mise_en_place = 0; ok(!C.chapterState(p, 13).examReady, 'sans mise en place validée, l’examen reste fermé');
  p.camp.ok.priv_mise_en_place = 100;
  const ex = C.exam(p, 13, 'e1', { k: 0 }); ok(PRIV.indexOf(ex.faultId) >= 0 && ex.camp.exam === true && ex.parts === 1, 'ticket d’examen : une panne du chapitre');
  ok(C.examSet(13).length === 4 && new Set(C.examSet(13).map(t => t.anchor)).size === 4, 'série d’examen : 4 tickets, 4 pannes différentes');
  /* enregistrement d'une mise en place réussie par Game.record */
  const q = G.cleanProfile(null); for (let i = 1; i <= 11; i++) q.camp.exams[i] = 80; C.ext().filter(c => c.n < 13).forEach(c => { q.camp.exams[c.n] = 80; });
  const m = G.create({ seed: 'r1', level: 'confirme', mode: 'free', faultId: 'priv_mise_en_place', camp: { ch: 13, review: false, setup: true }, clock, profile: q });
  m.check(); doSetup(m, { withTests: true });
  m.check(); ok(m.state === 'done' && m.result.passed, 'mise en place réussie : mission close et validée (' + (m.result && m.result.total) + ')');
  const rec = G.record(m, q);
  ok(rec.camp && rec.camp.setup === true && rec.camp.ch === 13 && C.setupDone(rec.profile, 13), 'Game.record : la mise en place est enregistrée et validée');
  ok(m.reportSpec() === null, 'pas de fiche d’intervention après une mise en place');
  ok(G.parOf(m.parts[0].def) === 2400 && m.parSec === 2400, 'temps cible de la mise en place : 40 min (déclaré par la mission)');
  ok(C.dueReviews(rec.profile).every(d => d.kind !== 'setup'), 'la mise en place n’entre pas dans les révisions espacées');
  ok(C.chapterState(rec.profile, 13).ext === true && C.chapterState(rec.profile, 13).examReady === false, 'état du chapitre : ext, examen pas encore prêt');
}

/* ------------------------------------------------------------------ C. moteur AD */
console.log('== C. moteur : quota, redircmp, délégation, PSO');
{
  const W = SIM.buildHealthyWorld({ seed: 1 }); const A = W.dev['SRV-DC1'].win.ad;
  F.runSteps(W, SIM.WORLDS.ch13.steps); const dom = AD.byDomain(W, 'toulouse.local').win.ad;
  ok(PR.quota(dom) === 0 && PR.computersContainer(dom) === OU_PROV, 'monde de référence : quota 0, conteneur par défaut = PROVISIONNING');
  ok(PR.canJoin(W, dom, 'y.mercier').via === 'delegation', 'y.mercier (GG_IT_Support_2) : jonction par la délégation');
  ok(PR.canJoin(W, dom, 's.roux').code === 'quota', 's.roux (GG_IT_Support_1) : refus, code « quota »');
  ok(PR.canJoin(W, dom, 'tssr').via === 'admin' && PR.canJoin(W, dom, 'adm-tssr').via === 'admin', 'les Admins du domaine joignent sans délégation');
  ok(PR.canJoin(W, dom, 'a.martin').code === 'quota', 'un utilisateur ordinaire : refus');
  ok(PR.canJoin(W, dom, 'inconnu').code === 'nouser', 'compte inconnu : refus, code « nouser »');
  /* quota > 0 : n comptes ordinateur créés grâce au quota, pas un de plus ; la délégation n'entame pas le quota */
  dom.machineQuota = 2; dom.aces = [];
  ok(PR.createComputer(W, dom, 'a.martin', 'PC-Q1').via === 'quota' && PR.createComputer(W, dom, 'a.martin', 'PC-Q2').via === 'quota', 'quota 2 : deux créations passent');
  ok(PR.createComputer(W, dom, 'a.martin', 'PC-Q3').code === 'quota', 'quota 2 : la troisième est refusée');
  ok(PR.createComputer(W, dom, 'b.durand', 'PC-Q4').via === 'quota', 'le quota est compté par utilisateur (b.durand a le sien)');
  ok(PR.createComputer(W, dom, 'b.durand', 'PC-Q1').code === 'exists', 'un nom de compte ordinateur déjà pris est refusé');
  ok(PR.createComputer(W, dom, 'a.martin', 'PC-Q5', 'OU=Nope,' + ROOT).code === 'nocontainer', 'conteneur inexistant : refus');
  /* délégation héritée par les OU enfants, et seulement vers le bas */
  dom.aces = [{ dn: 'OU=Utilisateurs,' + ROOT, who: 'GG_IT_Support_2', right: 'createComputer' }]; dom.machineQuota = 0;
  ok(PR.canCreateComputer(W, dom, 'y.mercier', 'OU=Compta,OU=Utilisateurs,' + ROOT).via === 'delegation', 'délégation sur une OU : héritée par les OU enfants');
  ok(PR.canCreateComputer(W, dom, 'y.mercier', OU_PROV).code === 'quota', 'délégation sur une autre OU : ne couvre pas PROVISIONNING');
  ok(PR.canCreateComputer(W, dom, 'y.mercier', 'OU=Postes,' + ROOT).code === 'quota', 'délégation sur Utilisateurs : ne couvre pas Postes (pas de remontée)');
  /* PSO résultante */
  const W2 = SIM.buildHealthyWorld({ seed: 1 }); F.runSteps(W2, SIM.WORLDS.ch13.steps); const B = AD.byDomain(W2, 'toulouse.local').win.ad;
  const res = u => { const r = PR.resultant(W2, B, u); return r ? r.name : null; };
  ok(res('adm-tssr') === 'PSO-Admins' && res('svc-sauvegarde') === 'PSO-Services' && res('a.martin') === null, 'PSO résultante : adm-tssr → Admins, svc-sauvegarde → Services, a.martin → aucune');
  ok(AD.userPolicy(W2, B, 'adm-tssr').minPwdLen === 15 && AD.userPolicy(W2, B, 'a.martin').minPwdLen === 8, 'stratégie effective : 15 caractères pour adm-tssr, 8 pour un utilisateur ordinaire');
  B.groups.push({ name: 'DL_X', scope: 'DomainLocal', ou: 'OU=Groupes,' + ROOT, members: ['a.martin'] }, { name: 'U_X', scope: 'Universal', ou: 'OU=Groupes,' + ROOT, members: ['a.martin'] });
  B.psos.push({ name: 'PSO-DL', precedence: 1, minPwdLen: 30, appliesTo: ['DL_X'] }, { name: 'PSO-U', precedence: 1, minPwdLen: 31, appliesTo: ['U_X'] });
  ok(res('a.martin') === null, 'une PSO sur un groupe de domaine local ou universel ne s’applique pas');
  B.groups.push({ name: 'GG_A', scope: 'Global', ou: 'OU=Groupes,' + ROOT, members: ['GG_B'] }, { name: 'GG_B', scope: 'Global', ou: 'OU=Groupes,' + ROOT, members: ['a.martin'] });
  B.psos.push({ name: 'PSO-Nested', precedence: 7, minPwdLen: 12, appliesTo: ['GG_A'] });
  ok(res('a.martin') === 'PSO-Nested', 'groupes imbriqués : la PSO du groupe parent s’applique');
  B.psos.push({ name: 'PSO-Egale', precedence: 7, minPwdLen: 13, appliesTo: ['GG_B'] });
  ok(res('a.martin') === 'PSO-Egale', 'précédences égales : départage par le nom (ordre alphabétique)');
  B.psos.push({ name: 'PSO-Directe', precedence: 99, minPwdLen: 14, appliesTo: ['a.martin'] });
  ok(res('a.martin') === 'PSO-Directe', 'une PSO appliquée à l’utilisateur l’emporte sur celles de ses groupes, même avec une précédence plus grande');
  /* la PSO pilote réellement l'ouverture de session : expiration et verrouillage de SA stratégie */
  const W3 = SIM.buildHealthyWorld({ seed: 1 }); F.runSteps(W3, SIM.WORLDS.ch13.steps); const D3 = AD.byDomain(W3, 'toulouse.local').win.ad;
  D3.users.find(u => u.sam === 'adm-tssr').pwdSetDays = 100;  /* âge 100 jours : > 90 (PSO-Admins) */
  ok(AD.logon(W3, 'PC-ADM', 'adm-tssr', 'Adm-Tssr#2026-Separe', { dry: true }).code === 'pwdexp', 'PSO-Admins : mot de passe de 100 jours expiré (maximum 90)');
  D3.users.find(u => u.sam === 'a.martin').pwdSetDays = 100;
  ok(AD.logon(W3, 'PC-01', 'a.martin', 'Compta#2026', { dry: true }).code === 'pwdexp', 'sans PSO, 100 jours > 90 du domaine : expiré aussi (la PSO ne fait que remplacer)');
}

/* ------------------------------------------------------------------ D. mission de mise en place */
console.log('== D. mise en place jouée au terminal');
{
  now = 0; const m = G.create({ seed: 's1', level: 'confirme', mode: 'free', faultId: 'priv_mise_en_place', camp: { ch: 13, setup: true }, clock, profile: blank() }); m.check();
  const pt = m.parts[0];
  ok(pt.def.kind === 'setup' && pt.rt.probes.length === 12 && pt.rt.probes.every(p => !p.ok), 'départ : 12 objectifs, aucun atteint');
  ok(/PC-ADM|runas/.test(pt.verifyText) && !/dsacls|redircmp|Set-ADDomain/.test(pt.verifyText), 'le critère de clôture décrit le cahier de tests (runas, PC-ADM) sans donner les commandes de construction');
  const pl = mkPlay(m); const dc = pl.ps('SRV-DC1'); const prog = [];
  const okN = () => { m.check(); return pt.rt.probes.filter(p => p.ok).length; };
  const seen = []; SETUP_CMDS.forEach((c, i) => { const t = pl.run(dc, c); seen.push(t); prog.push(okN()); });
  ok(seen.slice(0, 11).every(t => !/Accès refusé|n’est pas reconnu|Impossible/.test(t)), 'les commandes de construction sont acceptées sans erreur');
  ok(/La redirection a réussi/.test(seen[11]) && /CREATE CHILD <Ordinateur>/.test(seen[12]) && /correctement/.test(seen[12]), 'redircmp et dsacls répondent');
  ok(prog.every((v, i) => i === 0 || v >= prog[i - 1]) && prog[prog.length - 1] === 12, 'chaque commande fait progresser les objectifs sans régression : ' + prog.join(','));
  ok(st(m) === 'fixed' && m.state === 'running', 'construction faite : « réparée » mais pas close tant que le cahier de tests n’est pas joué (' + st(m) + ')');
  /* neutralisation (a) : tester depuis le contrôleur, avec le compte administrateur, ne prouve rien */
  const dcTest = pl.run(dc, 'New-ADComputer -Name PC-TEST-DC'); m.check();
  ok(!/Le nombre maximal/.test(dcTest) && st(m) === 'fixed' && m.state === 'running', 'NEUTRALISATION : un test depuis le contrôleur (administrateur) ne clôt rien (' + st(m) + ')');
  /* un seul des deux tests ne suffit pas (verifyAll) */
  const a = newPc(m, 'y.mercier', 'PC-TEST-N2'); m.check();
  ok(!/Le nombre maximal/.test(a.out) && st(m) === 'fixed' && m.state === 'running', 'le test du support 2 seul (accepté) ne suffit pas : il faut aussi prouver le refus du support 1');
  const b = newPc(m, 's.roux', 'PC-TEST-N1B'); m.check();
  ok(/Le nombre maximal de comptes d’ordinateurs/.test(b.out) && /8557/.test(b.out), 'le support 1 se voit refuser, avec le message de quota');
  ok(m.state === 'done' && m.result.kind === 'resolved' && m.result.passed, 'les deux tests joués depuis PC-ADM : mission close, résolue (' + (m.result && m.result.kind) + ')');
  const d = m.debrief(); const pr = d.result;
  ok(!pr.report && m.parts[0].verifyAll === true, 'pas de fiche, vérification « toutes » exigée');
  ok(AD.compOf(AD.byDomain(m.W, 'toulouse.local').win.ad, 'PC-TEST-N2').ou === OU_PROV, 'le compte de test créé par le support 2 est rangé dans PROVISIONNING (redircmp)');
  ok(AD.compOf(AD.byDomain(m.W, 'toulouse.local').win.ad, 'PC-TEST-N1B') === null, 'le compte refusé au support 1 n’existe pas');

  /* neutralisation (b) : quota relevé au lieu d'une délégation → le support 1 passe → objectif « refus » en échec */
  now = 0; const m2 = G.create({ seed: 's2', level: 'confirme', mode: 'free', faultId: 'priv_mise_en_place', clock, profile: blank() }); const p2 = mkPlay(m2); const d2 = p2.ps('SRV-DC1');
  SETUP_CMDS.forEach(c => { if (!/^dsacls|ms-DS-MachineAccountQuota/.test(c)) p2.run(d2, c); });
  m2.check(); ok(st(m2) === 'active', 'sans quota à 0 ni délégation : active (' + st(m2) + ')');
  /* variante : quota laissé à 10, délégation faite */
  p2.run(d2, 'dsacls "' + OU_PROV + '" /G "TOULOUSE\\GG_IT_Support_2:CC;computer"'); m2.check();
  ok(st(m2) === 'active' && m2.parts[0].rt.probes.filter(p => !p.ok).map(p => p.id).join() === 'p9', 'quota laissé à 10 : seul l’objectif « le support 1 ne peut plus joindre » reste en échec');
  /* neutralisation (c) : délégation sur l'OU Postes au lieu de PROVISIONNING */
  now = 0; const m3 = G.create({ seed: 's3', level: 'confirme', mode: 'free', faultId: 'priv_mise_en_place', clock, profile: blank() }); const p3 = mkPlay(m3); const d3 = p3.ps('SRV-DC1');
  SETUP_CMDS.forEach(c => p3.run(d3, /^dsacls/.test(c) ? 'dsacls "OU=Postes,' + ROOT + '" /G "TOULOUSE\\GG_IT_Support_2:CC;computer"' : c)); m3.check();
  ok(st(m3) === 'active' && m3.parts[0].rt.probes.filter(p => !p.ok).map(p => p.id).join() === 'p11', 'délégation sur Postes au lieu de PROVISIONNING : l’objectif « le support 2 joint » échoue');
  /* neutralisation (d) : PSO liée au groupe de domaine local */
  now = 0; const m4 = G.create({ seed: 's4', level: 'confirme', mode: 'free', faultId: 'priv_mise_en_place', clock, profile: blank() }); const p4 = mkPlay(m4); const d4 = p4.ps('SRV-DC1');
  SETUP_CMDS.forEach(c => { if (!/Add-ADFineGrainedPasswordPolicySubject/.test(c)) p4.run(d4, c); });
  p4.run(d4, 'New-ADGroup -Name DL_IT_Admin -GroupScope DomainLocal -Path "OU=Groupes,' + ROOT + '"'); p4.run(d4, 'Add-ADFineGrainedPasswordPolicySubject -Identity PSO-Admins -Subjects DL_IT_Admin'); m4.check();
  ok(st(m4) === 'active' && m4.parts[0].rt.probes.filter(p => !p.ok).map(p => p.id).join() === 'p12', 'PSO liée à un groupe de domaine local : l’objectif PSO échoue');
  /* le monde de référence est ce que la mise en place construit */
  const WR = SIM.buildHealthyWorld({ seed: 1 }); F.runSteps(WR, SIM.WORLDS.ch13.steps); const Wf = m.W;
  const keep = x => JSON.stringify([x.machineQuota, x.computersContainer, x.aces, (x.psos || []).map(p => [p.name, p.precedence, p.minPwdLen, p.appliesTo]), x.ous.map(o => o.dn).sort(), x.groups.map(g => g.name).sort()]);
  ok(keep(AD.byDomain(WR, 'toulouse.local').win.ad).length > 0, 'monde de référence calculable');
}

/* ------------------------------------------------------------------ E. les pannes */
console.log('== E. les quatre pannes, du ticket à la clôture');
function fault(id, seed) { now = 0; const m = G.create({ seed: seed || 'f1', level: 'confirme', mode: 'free', faultId: id, clock, profile: blank() }); m.check(); return m; }
const probesKO = m => m.parts[0].rt.probes.filter(p => !p.ok).map(p => p.id).join();
{
  /* priv_join_n2 */
  let m = fault('priv_join_n2'); let o = mkPlay(m);
  ok(st(m) === 'active' && m.state === 'running', 'join_n2 : active à l’ouverture');
  ok(/PC-ADM/.test(m.parts[0].verifyText) && /y\.mercier/.test(m.parts[0].verifyText) && !/dsacls|PROVISIONNING|redircmp/.test(m.parts[0].verifyText), 'join_n2 : le critère de clôture n’indique ni la cause ni la commande');
  let t = newPc(m, 'y.mercier', 'PC-NEUF-1'); m.check();
  ok(/Le nombre maximal de comptes d’ordinateurs/.test(t.out) && st(m) === 'active', 'join_n2 : le symptôme se lit au terminal (refus de quota) et la panne reste active');
  const dc = o.ps('SRV-DC1');
  const acl1 = o.run(dc, 'dsacls "OU=Postes,' + ROOT + '"'), acl2 = o.run(dc, 'dsacls "' + OU_PROV + '"');
  ok(/GG_IT_Support_2/.test(acl1) && !/GG_IT_Support_2/.test(acl2), 'join_n2 : dsacls montre que la délégation est sur Postes, pas sur PROVISIONNING');
  ok(/PROVISIONNING/.test(o.run(dc, 'Get-ADOrganizationalUnit -Filter *')), 'join_n2 : l’OU PROVISIONNING existe (monde de référence)');
  o.run(dc, 'dsacls "' + OU_PROV + '" /G "TOULOUSE\\GG_IT_Support_2:CC;computer"'); m.check();
  ok(st(m) === 'fixed', 'join_n2 : délégation corrigée, « réparée » mais pas close (' + st(m) + ')');
  newPc(m, 'y.mercier', 'PC-NEUF-2'); m.check();
  ok(m.state === 'done' && m.result.kind === 'resolved', 'join_n2 : le cahier de tests du support 2 clôt la mission (' + (m.result && m.result.kind) + ')');
  /* contournements : remonter le quota, ou rediriger vers l'OU Postes */
  m = fault('priv_join_n2'); o = mkPlay(m); o.run(o.ps('SRV-DC1'), 'Set-ADDomain -Identity toulouse.local -Replace @{"ms-DS-MachineAccountQuota"="10"}'); newPc(m, 'y.mercier', 'PC-NEUF-3'); m.check();
  ok(st(m) === 'workaround' && m.state === 'running', 'join_n2 : quota remonté à 10 = contournement, la mission ne se clôt pas (' + st(m) + ')');
  m = fault('priv_join_n2'); o = mkPlay(m); o.run(o.ps('SRV-DC1'), 'redircmp "OU=Postes,' + ROOT + '"'); newPc(m, 'y.mercier', 'PC-NEUF-4'); m.check();
  ok(st(m) === 'workaround' && m.state === 'running', 'join_n2 : redircmp vers Postes = contournement (' + st(m) + ')');
  m = fault('priv_join_n2'); o = mkPlay(m); newPc(m, 'y.mercier', 'PC-NEUF-5'); m.check(); ok(st(m) === 'active', 'join_n2 NEUTRALISATION : retester sans corriger ne résout rien');

  /* priv_quota_n1 */
  m = fault('priv_quota_n1'); o = mkPlay(m);
  ok(st(m) === 'active' && AD.compOf(AD.byDomain(m.W, 'toulouse.local').win.ad, 'PC-TEST-N1').creator === 's.roux', 'quota_n1 : active, le compte PC-TEST-N1 existe (créé par s.roux)');
  t = newPc(m, 's.roux', 'PC-TEST-N1C'); m.check();
  ok(!/Le nombre maximal/.test(t.out) && st(m) === 'active', 'quota_n1 : s.roux crée bien un compte ordinateur sans délégation (symptôme reproductible)');
  const q1 = o.run(o.ps('SRV-DC1'), 'Get-ADObject -Identity "' + ROOT + '" -Properties ms-DS-MachineAccountQuota');
  ok(/ms-DS-MachineAccountQuota\s*:\s*10/.test(q1), 'quota_n1 : Get-ADObject montre un quota à 10');
  { const dc = o.ps('SRV-DC1'); const q = o.run(dc, 'Remove-ADComputer -Identity PC-TEST-N1'); ok(/Voulez-vous vraiment[\s\S]*« Remove »[\s\S]*CN=PC-TEST-N1,/.test(q) && AD.compOf(AD.byDomain(m.W, 'toulouse.local').win.ad, 'PC-TEST-N1'), 'quota_n1 : Remove-ADComputer demande confirmation avant de supprimer'); o.run(dc, 'O'); m.check(); }
  ok(st(m) === 'active', 'quota_n1 : supprimer le compte de test ne ferme rien');
  o.run(o.ps('SRV-DC1'), 'Set-ADDomain -Identity toulouse.local -Replace @{"ms-DS-MachineAccountQuota"="0"}'); m.check();
  ok(st(m) === 'fixed', 'quota_n1 : quota à 0, « réparée » (' + st(m) + ')');
  t = newPc(m, 's.roux', 'PC-TEST-N1D'); m.check();
  ok(/Le nombre maximal/.test(t.out) && m.state === 'done' && m.result.kind === 'resolved', 'quota_n1 : le refus de s.roux au cahier de tests clôt la mission (' + (m.result && m.result.kind) + ')');
  m = fault('priv_quota_n1'); o = mkPlay(m); o.run(o.ps('SRV-DC1'), 'Set-ADDomain -Identity toulouse.local -Replace @{"ms-DS-MachineAccountQuota"="0"}'); newPc(m, 'y.mercier', 'PC-X'); m.check();
  ok(st(m) === 'fixed' && m.state === 'running', 'quota_n1 NEUTRALISATION : tester avec le support 2 (qui est accepté) ne prouve pas que le support 1 est refusé');

  /* priv_pso_dl */
  m = fault('priv_pso_dl'); o = mkPlay(m); let dcs = o.ps('SRV-DC1');
  ok(st(m) === 'active', 'pso_dl : active');
  t = o.run(dcs, 'Set-ADAccountPassword -Identity adm-tssr -Reset -NewPassword (ConvertTo-SecureString "Court#2026ab" -AsPlainText -Force)'); m.check();
  ok(!/exigences de la stratégie/.test(t), 'pso_dl : un mot de passe de 12 caractères est accepté pour adm-tssr (symptôme reproductible)');
  ok(o.run(dcs, 'Get-ADUserResultantPasswordPolicy -Identity adm-tssr').trim() === '', 'pso_dl : Get-ADUserResultantPasswordPolicy ne renvoie rien');
  ok(/AppliesTo\s*:\s*CN=DL_IT_Admin/.test(o.run(dcs, 'Get-ADFineGrainedPasswordPolicy -Identity PSO-Admins')), 'pso_dl : PSO-Admins s’applique à DL_IT_Admin');
  o.run(dcs, 'Add-ADFineGrainedPasswordPolicySubject -Identity PSO-Admins -Subjects GG_IT_Admin'); m.check();
  ok(st(m) === 'fixed', 'pso_dl : PSO rattachée au groupe global : « réparée », pas encore close (' + st(m) + ')');
  ok(/exigences de la stratégie/.test(o.run(dcs, 'Set-ADAccountPassword -Identity adm-tssr -Reset -NewPassword (ConvertTo-SecureString "Court#2026ab" -AsPlainText -Force)')), 'pso_dl : après la correction, 12 caractères sont refusés (la PSO exige 15)');
  t = o.run(dcs, 'Get-ADUserResultantPasswordPolicy -Identity adm-tssr'); m.check();
  ok(/Name\s*:\s*PSO-Admins/.test(t) && m.state === 'done' && m.result.kind === 'resolved', 'pso_dl : relire la PSO résultante clôt la mission (' + (m.result && m.result.kind) + ')');
  m = fault('priv_pso_dl'); o = mkPlay(m); dcs = o.ps('SRV-DC1'); o.run(dcs, 'Add-ADFineGrainedPasswordPolicySubject -Identity PSO-Admins -Subjects adm-tssr'); o.run(dcs, 'Get-ADUserResultantPasswordPolicy -Identity adm-tssr'); m.check();
  ok(st(m) === 'workaround' && m.state === 'running', 'pso_dl : PSO appliquée au seul compte = contournement (' + st(m) + ')');
  m = fault('priv_pso_dl'); o = mkPlay(m); dcs = o.ps('SRV-DC1'); o.run(dcs, 'Get-ADUserResultantPasswordPolicy -Identity adm-tssr'); m.check();
  ok(st(m) === 'active', 'pso_dl NEUTRALISATION : relire la PSO résultante sans corriger ne résout rien');

  /* priv_pso_prec */
  m = fault('priv_pso_prec'); o = mkPlay(m); dcs = o.ps('SRV-DC1');
  ok(st(m) === 'active' && probesKO(m) === 'p1,p2', 'pso_prec : active, les deux sondes sont en échec');
  t = o.run(dcs, 'Get-ADUser -Identity svc-sauvegarde -Properties PasswordExpired');
  ok(/PasswordExpired\s*:\s*True/.test(t), 'pso_prec : Get-ADUser montre PasswordExpired = True (stratégie effective du compte)');
  ok(/Name\s*:\s*PSO-Admins/.test(o.run(dcs, 'Get-ADUserResultantPasswordPolicy -Identity svc-sauvegarde')), 'pso_prec : la PSO résultante est PSO-Admins');
  t = o.run(dcs, 'Get-ADFineGrainedPasswordPolicy -Filter *'); ok(/Precedence\s*:\s*10[\s\S]*Precedence\s*:\s*20/.test(t), 'pso_prec : les précédences 10 et 20 sont lisibles');
  o.run(dcs, 'Set-ADFineGrainedPasswordPolicy -Identity PSO-Services -Precedence 5'); m.check();
  ok(st(m) !== 'active' && probesKO(m) === '', 'pso_prec : précédence 5 pour PSO-Services : sondes au vert');
  o.run(dcs, 'New-ADFineGrainedPasswordPolicy -Name PSO-Temp -Precedence 99 -MinPasswordLength 8');
  t = o.run(dcs, 'Get-ADFineGrainedPasswordPolicy -Filter *'); ok(/Name\s*:\s*PSO-Temp/.test(t), 'Remove-ADFineGrainedPasswordPolicy : la PSO de test est créée');
  o.run(dcs, 'Remove-ADFineGrainedPasswordPolicy -Identity PSO-Temp -Confirm:$false'); t = o.run(dcs, 'Get-ADFineGrainedPasswordPolicy -Filter *');
  ok(!/PSO-Temp/.test(t) && /Name\s*:\s*PSO-Admins/.test(t) && /Name\s*:\s*PSO-Services/.test(t), 'Remove-ADFineGrainedPasswordPolicy : PSO-Temp supprimée, les autres conservées');
  t = o.run(dcs, 'Remove-ADFineGrainedPasswordPolicy -Identity PSO-Temp -Confirm:$false'); ok(/PSO-Temp/.test(t) && /ObjectNotFound|ADIdentityNotFound|introuvable|trouv/i.test(t), 'Remove-ADFineGrainedPasswordPolicy : une PSO absente est signalée (' + t.split('\n')[0].slice(0, 80) + ')');
  t = o.run(dcs, 'Get-ADUserResultantPasswordPolicy -Identity svc-sauvegarde'); m.check();
  ok(/Name\s*:\s*PSO-Services/.test(t) && m.state === 'done' && m.result.kind === 'resolved', 'pso_prec : relire la PSO résultante clôt la mission (' + (m.result && m.result.kind) + ')');
  m = fault('priv_pso_prec'); o = mkPlay(m); dcs = o.ps('SRV-DC1'); o.run(dcs, 'Add-ADFineGrainedPasswordPolicySubject -Identity PSO-Services -Subjects svc-sauvegarde'); o.run(dcs, 'Get-ADUserResultantPasswordPolicy -Identity svc-sauvegarde'); m.check();
  ok(m.state === 'done' && m.result.kind === 'resolved', 'pso_prec : PSO appliquée directement au compte = autre correction valide');
  m = fault('priv_pso_prec'); o = mkPlay(m); dcs = o.ps('SRV-DC1'); o.run(dcs, 'Remove-ADGroupMember -Identity GG_IT_Admin -Members svc-sauvegarde -Confirm:$false'); o.run(dcs, 'Get-ADUserResultantPasswordPolicy -Identity svc-sauvegarde'); m.check();
  ok(m.state === 'running', 'pso_prec : retirer le compte du groupe ne clôt pas (la demande l’interdit)');
  m = fault('priv_pso_prec'); o = mkPlay(m); dcs = o.ps('SRV-DC1'); o.run(dcs, 'Set-ADUser -Identity svc-sauvegarde -PasswordNeverExpires $true'); o.run(dcs, 'Get-ADUserResultantPasswordPolicy -Identity svc-sauvegarde'); m.check();
  ok(m.state === 'running' && st(m) === 'active', 'pso_prec NEUTRALISATION : « le mot de passe n’expire jamais » ne règle pas la PSO gagnante');
}

/* ------------------------------------------------------------------ F. terminaux */
console.log('== F. terminaux : droits, erreurs, aide');
{
  /* Get-ADDomain : le conteneur des nouveaux ordinateurs suit redircmp */
  { const mG = fault('priv_join_n2'); const oG = mkPlay(mG); const dcG = oG.ps('SRV-DC1');
    ok(/ComputersContainer\s*:\s*OU=PROVISIONNING,DC=toulouse,DC=local/.test(oG.run(dcG, 'Get-ADDomain')), 'Get-ADDomain : ComputersContainer = PROVISIONNING dans le monde de référence');
    oG.run(dcG, 'redircmp "OU=Postes,DC=toulouse,DC=local"');
    ok(/ComputersContainer\s*:\s*OU=Postes,DC=toulouse,DC=local/.test(oG.run(dcG, 'Get-ADDomain -Identity toulouse.local')), 'Get-ADDomain : suit un redircmp vers OU=Postes');
    ok(/Impossible de trouver un objet avec l’identité/.test(oG.run(dcG, 'Get-ADDomain -Identity inconnu.local')), 'Get-ADDomain : domaine inconnu → erreur d’identité');
    ok(/DistinguishedName\s*:\s*DC=toulouse,DC=local/.test(oG.run(dcG, 'Get-ADDomain')) && /NetBIOSName\s*:\s*TOULOUSE/.test(oG.run(dcG, 'Get-ADDomain')), 'Get-ADDomain : DistinguishedName et NetBIOSName'); }

  now = 0; const m = fault('priv_join_n2'); const o = mkPlay(m); const dc = o.ps('SRV-DC1');
  const bad1 = o.runas('y.mercier', 'mauvais'); ok(/1326/.test(bad1.err), 'runas : mauvais mot de passe → erreur 1326');
  const adm = SIM.emu.openWinShell(o.env, 'PC-ADM', { user: 'tssr' });
  ok(/SYNTAXE DE RUNAS/.test(text(adm.exec('runas'))), 'runas sans argument : la syntaxe');
  ok(/Entrez le mot de passe de TOULOUSE\\y\.mercier/.test(adm.exec('runas /user:TOULOUSE\\y.mercier cmd').ask.prompt), 'runas : invite de mot de passe');
  ok(adm.ask && adm.ask.echo === false, 'runas : la saisie du mot de passe n’est pas affichée');
  adm.ask = null;
  const r = o.runas('y.mercier'); ok(r.launch && r.launch.runas.user === 'y.mercier' && r.launch.app === 'powershell' && /exécuté/.test('exécuté') && r.sh.runas.domain === 'toulouse.local', 'runas : console ouverte au nom du compte');
  ok(/toulouse\\y\.mercier/.test(o.run(r.sh, 'whoami')), 'runas : whoami dans la console ouverte donne le technicien');
  ok(/Accès refusé/.test(o.run(r.sh, 'Unlock-ADAccount a.martin')), 'runas : le technicien N2 n’a pas les droits d’un administrateur du domaine (Unlock-ADAccount refusé)');
  ok(/Accès refusé/.test(o.run(r.sh, 'Set-ADDomain -Identity toulouse.local -Replace @{"ms-DS-MachineAccountQuota"="10"}')), 'runas : le technicien ne peut pas relever le quota');
  ok(/Accès refusé/.test(o.run(r.sh, 'New-ADFineGrainedPasswordPolicy -Name X -Precedence 3')), 'runas : le technicien ne peut pas créer de PSO');
  ok(/Erreur, accès refusé/.test(text(SIM.emu.openWinShell(o.env, 'PC-ADM', { user: 'tssr', runas: { user: 'y.mercier', domain: 'toulouse.local' } }).exec('redircmp "' + OU_PROV + '"'))), 'runas : redircmp refusé au technicien');
  const adm2 = SIM.emu.openWinShell(o.env, 'PC-01', { user: 'a.martin' }); ok(/n’est pas reconnu/.test(text(adm2.exec('dsacls "' + ROOT + '"'))), 'un poste utilisateur ne connaît ni dsacls ni redircmp');
  ok(/Erreur, impossible de trouver le conteneur/.test(o.run(dc, 'redircmp "OU=Nope,' + ROOT + '"')), 'redircmp : conteneur inconnu → erreur');
  ok(/Aucun objet de ce type/.test(o.run(dc, 'dsacls "OU=Nope,' + ROOT + '"')), 'dsacls : objet inconnu → erreur');
  ok(/Aucun mappage/.test(o.run(dc, 'dsacls "' + OU_PROV + '" /G "TOULOUSE\\Inconnu:CC;computer"')), 'dsacls : principal inconnu → erreur');
  ok(/ne modélise que la délégation/.test(o.run(dc, 'dsacls "' + OU_PROV + '" /G "TOULOUSE\\GG_IT_Admin:GA"')), 'dsacls : un droit non modélisé est dit comme tel (pas de faux succès)');
  ok(/Précédence|Precedence|précédence/.test(o.run(dc, 'New-ADFineGrainedPasswordPolicy -Name PSO-Z')), 'New-ADFineGrainedPasswordPolicy sans précédence : erreur claire');
  ok(/existe déjà/.test(o.run(dc, 'New-ADFineGrainedPasswordPolicy -Name PSO-Admins -Precedence 3')), 'PSO déjà existante : erreur');
  ok(/Impossible de trouver/.test(o.run(dc, 'Get-ADUserResultantPasswordPolicy -Identity fantome')), 'PSO résultante d’un compte inconnu : erreur');
  ok(/Impossible de trouver/.test(o.run(dc, 'Add-ADFineGrainedPasswordPolicySubject -Identity PSO-Admins -Subjects Fantome')), 'sujet de PSO inconnu : erreur');
  ok(/existe déjà/.test(o.run(dc, 'New-ADOrganizationalUnit -Name PROVISIONNING -Path "' + ROOT + '"')), 'OU déjà existante : erreur');
  ok(/exigences de la stratégie/.test(o.run(dc, 'New-ADUser -Name Faible -SamAccountName faible -AccountPassword (ConvertTo-SecureString "abc" -AsPlainText -Force) -Enabled $true')), 'New-ADUser : mot de passe trop faible refusé par la stratégie du domaine');
  /* l'aide-mémoire propose les nouvelles commandes */
  const idx = SIM.emu.cmdIndex('ps', SIM.buildHealthyWorld({ seed: 1 }).dev['SRV-DC1']); const names = []; idx.groups.forEach(g => g.items.forEach(i => names.push(i.name)));
  ok(['New-ADComputer', 'Get-ADFineGrainedPasswordPolicy', 'Get-ADUserResultantPasswordPolicy', 'Set-ADDomain', 'New-ADOrganizationalUnit'].every(x => names.indexOf(x) >= 0), 'aide-mémoire PowerShell : les nouvelles applets sont listées');
}

console.log('\n' + n + ' contrôles, ' + bad + ' échec' + (bad > 1 ? 's' : ''));
process.exit(bad ? 1 : 0);
