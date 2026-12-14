/* Chapitre « Le moindre privilège » par l'interface : le chapitre 11 s'ouvre après l'examen 10 (l'Astreinte devient le 12), le bouton
   « Rien à corriger » existe en campagne, runas ouvre une console sous l'identité d'un compte adm- dans le terminal de PC-ADM,
   et un ticket « rien à corriger » se clôt par ce bouton après vérification. */
const { chromium } = require('playwright');
const URL = require('url').pathToFileURL(require('path').join(__dirname, '..', '..', 'dist', 'EDIVN-Lab.html')).href;
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1440, height: 900 } }); const errs = [];
  p.on('pageerror', e => errs.push('PAGEERR ' + e.message));
  let ok = true; const chk = (n, c) => { console.log((c ? '✓ ' : '✗ ') + n); if (!c) ok = false; };
  await p.goto(URL); await p.waitForFunction(() => window.SIM_APP); await p.waitForTimeout(300);
  /* profil : examens 1 à 10 réussis */
  await p.evaluate(() => { const pf = SIM.game.profile(); for (let i = 1; i <= 10; i++) pf.camp.exams[i] = 90; SIM.game.saveProfile(pf); });
  chk('chapitre 11 « Le moindre privilège » ouvert, Astreinte en 12', await p.evaluate(() => { const st = SIM.camp.state(SIM.game.profile()); return st.current === 11 && st.chapters[10].ch.title === 'Le moindre privilège' && st.chapters[11].ch.id === 'astreinte'; }));
  /* ticket « rien à corriger » */
  await p.evaluate(() => { SIM_APP.begin({ level: 2, mode: 'guided', seed: 's', faultId: 'adp_pso_normal', camp: { ch: 11, review: false } }); });
  await p.waitForFunction(() => SIM_APP.run && SIM_APP.run.m); await p.waitForTimeout(400);
  chk('bouton « Rien à corriger » présent en campagne', !!(await p.$('.gbar .gnothing')));
  /* terminal de PC-ADM : runas puis vérification de la PSO */
  const out = await p.evaluate(() => { const T = SIM.emu; const env = SIM_APP.run.env;
    let sh = T.openWinShell(env, 'PC-ADM', { elevated: false, user: 'tssr' }); const lines = [];
    const go = c => { const r = sh.exec(c); (r.out || []).forEach(l => lines.push(typeof l === 'string' ? l : l.t)); if (r.push) sh = r.push; SIM_APP.run.m.act({ kind: 'cmd', dev: 'PC-ADM', text: c }); };
    go('runas /user:TOULOUSE\\adm-tssr powershell'); go('Adm-Tssr#2026!x'); go('whoami'); go('Get-ADUserResultantPasswordPolicy adm-tssr');
    return lines.join('\n'); });
  chk('runas : console sous l’identité TOULOUSE\\adm-tssr', /toulouse\\adm-tssr/.test(out));
  chk('Get-ADUserResultantPasswordPolicy : PSO-Admins', /PSO-Admins/.test(out));
  chk('le ticket ne s’est pas clos tout seul', await p.evaluate(() => SIM_APP.run.m.state === 'running'));
  await p.click('.gbar .gnothing'); await p.waitForTimeout(200); await p.click('.modal .btn.primary, .mbox .btn.primary'); await p.waitForTimeout(600);
  chk('clôture « Rien à corriger » acceptée (fiche ou débrief)', await p.evaluate(() => SIM_APP.run.m.state === 'done' && SIM_APP.run.m.result.kind === 'resolved'));
  /* mise en place : premier ticket du chapitre 11, objectifs cochés en direct */
  await p.evaluate(() => { const sp = SIM.camp.next(SIM.game.profile(), 11, 's'); SIM_APP.begin({ level: sp.level, mode: 'guided', seed: sp.seed, faultId: sp.faultId, camp: sp.camp, report: false }); });
  await p.waitForFunction(() => SIM_APP.run && SIM_APP.run.m && SIM_APP.run.m.fault.setup); await p.waitForTimeout(300);
  chk('mise en place : 6 objectifs affichés, aucun coché', (await p.$$('.setuplist li')).length === 6 && !(await p.$('.setuplist li.ok')));
  chk('mise en place : pas de bouton « Rien à corriger »', !(await p.$('.gbar .gnothing')));
  await p.evaluate(() => { const env = SIM_APP.run.env; const sh = SIM.emu.openWinShell(env, 'SRV-DC1', { elevated: true, user: 'Administrateur' }).exec('powershell').push; const c = 'Set-ADDomain toulouse.local -Replace @{"ms-DS-MachineAccountQuota"="0"}'; sh.exec(c); SIM_APP.run.m.act({ kind: 'cmd', dev: 'SRV-DC1', text: c }); SIM_APP.run.emit('act', { text: c }, null); });
  await p.waitForTimeout(200);
  chk('mise en place : l’objectif du quota se coche', (await p.$$('.setuplist li.ok')).length === 1);
  chk('aucune erreur JS de page', !errs.length); if (errs.length) console.log(errs.join('\n'));
  await b.close(); console.log(ok ? 'OK privilege' : 'ÉCHEC'); process.exit(ok ? 0 : 1);
})();
