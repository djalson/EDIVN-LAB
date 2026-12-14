/* Chapitre « Le moindre privilège » : chaque panne × variante est réparée AU CLAVIER (runas, Set-ADDomain, dsacls, redircmp, cmdlets PSO),
   comme le ferait un joueur, puis vérifiée par la commande qui échouait. Statut attendu : « resolved ». Les fausses résolutions restent refusées. */
const SIM = require('./load.js')(); const T = require('./term.js')(SIM); const F = SIM.fault;
let fails = 0, n = 0; const ok = (c, m) => { n++; if (!c) { fails++; console.log('  ✗ ' + m); } else console.log('  ✓ ' + m); };
const PW = { 'adm-s.haddad': 'Adm-Haddad#2026!', 'adm-n.petit': 'Adm-Petit#2026!' };
const DOM = 'DC=toulouse,DC=local';
function play(id, combo, steps) {
  const def = SIM.faultById(id); const W = SIM.buildHealthyWorld({ seed: 1 }); const base = W.sem();
  const inst = F.instantiate(def, 7, combo); F.runSteps(W, inst.inject, { inst });
  const env = T.mk(W); const shells = {}; const out = [];
  const sh = (dev, who) => { const k = dev + '/' + (who || ''); if (shells[k]) return shells[k];
    let s = SIM.emu.openWinShell(env, dev, { elevated: true, user: dev === 'SRV-DC1' ? 'Administrateur' : 'tssr' });
    if (who) { s.exec('runas /user:TOULOUSE\\' + who + ' powershell'); s = s.exec(PW[who]).push; } else s = s.exec('powershell').push;
    return (shells[k] = s); };
  const before = F.evaluate(W, inst, base).status;
  for (const [dev, who, cmd] of steps) { const r = sh(dev, who).exec(cmd); (r.out || []).forEach(l => out.push(typeof l === 'string' ? l : l.t)); F.evaluate(W, inst, base); }   /* le jeu évalue après chaque commande */
  const rt = F.evaluate(W, inst, base);
  return { before, after: rt.status, out: out.join('\n') };
}
const t = (id, combo, steps, want, label) => { const r = play(id, combo, steps); ok(r.before === 'active' && r.after === (want || 'resolved'), id + ' ' + JSON.stringify(combo) + ' ' + (label || '') + ' : ' + r.before + ' → ' + r.after); if (process.env.V) console.log(r.out); };
const N2JOIN = ['PC-ADM', 'adm-n.petit', 'New-ADComputer PC-ACCUEIL'];

console.log('Jonction refusée au support N2');
t('adp_join_provisioning', { m: 0 }, [['SRV-DC1', null, 'dsacls "OU=PROVISIONING,' + DOM + '" /I:T /G "TOULOUSE\\GG_IT_Support_2:CC;computer"'], N2JOIN]);
t('adp_join_provisioning', { m: 1 }, [['SRV-DC1', null, 'redircmp "OU=PROVISIONING,' + DOM + '"'], N2JOIN]);
t('adp_join_provisioning', { m: 0 }, [['SRV-DC1', null, 'Set-ADDomain toulouse.local -Replace @{"ms-DS-MachineAccountQuota"="10"}'], N2JOIN], 'workaround', '(quota remonté = contournement)');

console.log('Quota rouvert');
for (const q of [0, 1]) t('adp_quota_n1', { q }, [['SRV-DC1', null, 'Set-ADDomain toulouse.local -Replace @{"ms-DS-MachineAccountQuota"="0"}'], ['SRV-DC1', null, 'Get-ADObject "' + DOM + '" -Properties ms-DS-MachineAccountQuota']]);

console.log('PSO des administrateurs');
t('adp_pso_admin', { m: 0 }, [['SRV-DC1', null, 'Remove-ADFineGrainedPasswordPolicySubject PSO-Admins DL_IT_Admin'], ['SRV-DC1', null, 'Add-ADFineGrainedPasswordPolicySubject PSO-Admins GG_IT_Admin'], ['SRV-DC1', null, 'Get-ADUserResultantPasswordPolicy adm-tssr']]);
t('adp_pso_admin', { m: 1 }, [['SRV-DC1', null, 'Remove-ADFineGrainedPasswordPolicySubject PSO-Test adm-tssr'], ['SRV-DC1', null, 'Get-ADUserResultantPasswordPolicy adm-tssr']]);
t('adp_pso_admin', { m: 2 }, [['SRV-DC1', null, 'Set-ADFineGrainedPasswordPolicy PSO-Admins -Precedence 10'], ['SRV-DC1', null, 'Get-ADUserResultantPasswordPolicy adm-tssr']]);

console.log('AdminSDHolder');
for (const u of [0, 1]) { const sam = ['l.fontaine', 'c.lefevre'][u], cn = ['Liam Fontaine', 'Claire Lefèvre'][u], ou = ['Direction', 'Direction'][u];
  t('adp_adminsdholder', { u }, [['SRV-DC1', null, 'dsacls "CN=' + cn + ',OU=' + ou + ',OU=Utilisateurs,' + DOM + '" /P:N'], ['SRV-DC1', null, 'Set-ADUser ' + sam + ' -Clear adminCount'], ['PC-ADM', 'adm-s.haddad', 'Set-ADAccountPassword ' + sam + ' -Reset -NewPassword (ConvertTo-SecureString "Provisoire#2026" -AsPlainText -Force)']]); }

console.log('Délégation nominative');
t('adp_deleg_user', {}, [['SRV-DC1', null, 'dsacls "OU=Utilisateurs,' + DOM + '" /I:T /G "TOULOUSE\\GG_IT_Support_1:CA;Reset Password;user"'], ['SRV-DC1', null, 'dsacls "OU=Utilisateurs,' + DOM + '" /R TOULOUSE\\adm-y.bernard'], ['PC-ADM', 'adm-s.haddad', 'Set-ADAccountPassword a.martin -Reset -NewPassword (ConvertTo-SecureString "Provisoire#2026" -AsPlainText -Force)']]);
t('adp_deleg_user', {}, [['SRV-DC1', null, 'dsacls "OU=Utilisateurs,' + DOM + '" /I:T /G "TOULOUSE\\adm-s.haddad:CA;Reset Password;user"'], ['PC-ADM', 'adm-s.haddad', 'Set-ADAccountPassword a.martin -Reset -NewPassword (ConvertTo-SecureString "Provisoire#2026" -AsPlainText -Force)']], 'workaround', '(délégation nominative = contournement)');

/* monde sain : le support N1 ne peut rien sur les comptes protégés ni joindre de poste ; le N2 le peut */
console.log('Monde sain');
{ const W = SIM.buildHealthyWorld({ seed: 1 }); const P = SIM.probes;
  ok(P.adjoin(W, { domain: 'toulouse.local', dev: 'PC-ADM', actor: 'adm-n.petit', name: 'PC-X' }).ok, 'N2 peut créer un ordinateur');
  ok(!P.adjoin(W, { domain: 'toulouse.local', dev: 'PC-ADM', actor: 'adm-s.haddad', name: 'PC-X' }).ok, 'N1 ne peut pas (quota 0)');
  ok(!P.adright(W, { domain: 'toulouse.local', actor: 'adm-s.haddad', right: 'resetPassword', user: 'adm-tssr' }).ok, 'N1 refusé sur un compte protégé (AdminSDHolder)');
  ok(P.pwdpol(W, { domain: 'toulouse.local', user: 'adm-tssr', source: 'PSO-Admins' }).ok, 'adm-tssr sous PSO-Admins'); }
/* « Rien à corriger » */
console.log('Rien à corriger');
{ const Game = SIM.game, C = SIM.camp;
  const mk = id => { const m = Game.create({ faultId: id, level: SIM.faultById(id).level, seed: 's1', mode: 'guided' }); const env = T.mk(m.W); const sh = SIM.emu.openWinShell(env, 'SRV-DC1', { elevated: true, user: 'Administrateur' }).exec('powershell').push; return { m, run: c => { sh.exec(c); m.act({ kind: 'cmd', dev: 'SRV-DC1', text: c }); } }; };
  ok(C.ticketPool(11).some(d => d.id === 'adp_pso_normal') && !C.pool(11).some(d => d.id === 'adp_pso_normal') && !SIM.faults.some(d => d.explain), 'ticket explicatif : au tirage du chapitre 11, hors catalogue (ni examen, ni assemblage, ni bac à sable)');
  let a = mk('adp_pso_normal'); ok(a.m.state === 'running', 'le ticket ne se clôt pas tout seul (tout fonctionne déjà)');
  let r = a.m.closeNothing(); ok(!r.ok && r.why === 'unverified' && a.m.state === 'running', '« Rien à corriger » sans vérifier : refusé');
  a.run('Get-ADUserResultantPasswordPolicy adm-tssr'); ok(a.m.state === 'running', 'vérifier ne clôt pas non plus');
  r = a.m.close(); ok(!r.ok && r.why === 'explain', 'clôturer « comme une réparation » : refusé (clôture à tort)');
  r = a.m.closeNothing(); ok(r.ok && a.m.result.kind === 'resolved' && a.m.result.note === 90, '« Rien à corriger » après vérification : résolu ; les deux clôtures à tort coûtent 5 chacune (note ' + (a.m.result && a.m.result.note) + ')');
  a = mk('adp_pso_normal'); a.run('Set-ADFineGrainedPasswordPolicy PSO-Admins -MinPasswordLength 8'); a.run('Get-ADUserResultantPasswordPolicy adm-tssr');
  r = a.m.closeNothing(); ok(!r.ok && r.why === 'changed', 'configuration modifiée pour rien : refusé');
  const b = mk('adp_quota_n1'); r = b.m.closeNothing(); ok(!r.ok && r.why === 'fault' && b.m.state === 'running' && b.m.wrongCloses === 1, 'vraie panne : « Rien à corriger » refusé et compté');
  const f = mk('adp_pso_normal'); f.run('Get-ADUserResultantPasswordPolicy adm-tssr'); f.m.closeNothing(); const rep = f.m.reportSpec(); ok(rep && rep.questions && rep.questions.length >= 1, 'la fiche d’intervention se construit pour un ticket explicatif'); }
/* Mise en place du chapitre 11 : une « panne à l'envers » reconstruite au clavier */
console.log('Mise en place');
{ const C = SIM.camp, G = SIM.game; const p0 = G.cleanProfile(null); for (let i = 1; i <= 10; i++) p0.camp.exams[i] = 90;
  const sp = C.next(p0, 11, 'x'); ok(sp && sp.camp.setup && sp.faultId === 'setup_privilege', 'premier ticket du chapitre 11 : la mise en place');
  const DCs = [['SRV-DC1', null, 'Set-ADDomain toulouse.local -Replace @{"ms-DS-MachineAccountQuota"="0"}'], ['SRV-DC1', null, 'redircmp "OU=PROVISIONING,' + DOM + '"'],
    ['SRV-DC1', null, 'dsacls "OU=PROVISIONING,' + DOM + '" /I:T /G "TOULOUSE\\GG_IT_Support_2:CC;computer"'],
    ['SRV-DC1', null, 'dsacls "OU=Utilisateurs,' + DOM + '" /I:T /G "TOULOUSE\\GG_IT_Support_1:CA;Reset Password;user" /G "TOULOUSE\\GG_IT_Support_2:CA;Reset Password;user"'],
    ['SRV-DC1', null, 'Add-ADFineGrainedPasswordPolicySubject PSO-Admins GG_IT_Admin'], ['PC-ADM', 'adm-n.petit', 'New-ADComputer PC-ESSAI']];
  const r = play('setup_privilege', {}, DCs); ok(r.before === 'active' && r.after === 'resolved', 'mise en place reconstruite au clavier : ' + r.before + ' → ' + r.after);
  const r2 = play('setup_privilege', {}, DCs.slice(0, 4).concat([DCs[5]])); ok(r2.after === 'active', 'un objectif manquant (PSO) : la mise en place reste ouverte');
  const m = G.create({ faultId: 'setup_privilege', level: 2, seed: 's', mode: 'guided', camp: sp.camp }); SIM.fault.runSteps(m.W, m.fault.fix, { inst: m.fault }); m.W.observe('adcheck:PC-ADM:join', true); m.act({ kind: 'ui', dev: 'x', text: 'x', mutates: true });
  ok(m.state === 'done' && m.result.kind === 'resolved', 'mission terminée');
  C.record(p0, m, { passed: true, total: 100, kind: 'resolved' }); ok(C.setupDone(p0, 11) && !p0.camp.ok.setup_privilege && C.next(p0, 11, 'x').faultId !== 'setup_privilege', 'mise en place enregistrée, hors tickets validés, plus proposée ensuite'); }
console.log((n - fails) + '/' + n + ' contrôles' + (fails ? ', ' + fails + ' échec(s)' : ''));
process.exit(fails ? 1 : 0);
