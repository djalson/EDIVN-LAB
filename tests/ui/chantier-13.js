/* Chapitre 13 par l'interface (docs/CHANTIERS.md) :
   1. campagne : le parcours d'origine garde ses 11 chapitres ; le chapitre 13 est verrouillé, puis s'ouvre quand la campagne est finie ;
      carte du chapitre (mise en place à faire, examen fermé), écran « chantier », ticket de mise en place, critère de clôture ;
   2. console runas : depuis PC-ADM, « runas /user:TOULOUSE\y.mercier powershell » ouvre une console AU NOM du technicien (titre de fenêtre,
      droits limités) ; le refus de quota se lit à l'écran ; la délégation corrigée, la même commande réussit et la mission se clôt ;
   3. le bac à sable, l'astreinte et l'accueil d'origine ne montrent rien du chapitre 13. */
const { chromium } = require('playwright');
const URL = require('url').pathToFileURL(require('path').join(__dirname, '..', '..', 'dist', 'EDIVN-Lab.html')).href;
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }); const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push('PAGEERR ' + e.message)); p.on('console', m => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text()); });
  let ok = true; const chk = (n, c) => { console.log((c ? '✓ ' : '✗ ') + n); if (!c) ok = false; };
  await p.goto(URL); await p.waitForFunction(() => window.SIM_APP); await p.waitForTimeout(300);

  /* ---- 1. campagne */
  chk('profil neuf : 11 chapitres, aucun chapitre de sécurisation ouvert', (await p.$$('.cpath:not(.cpathx) .cnode')).length === 11 && await p.$eval('.cpathx .cnode[data-ch="13"]', e => e.disabled) && await p.$$eval('.cpathx .cnode', l => l.every(e => e.disabled)));
  chk('le parcours de sécurisation est annoncé à part', /sécurisation/i.test(await p.textContent('.cpatht >> nth=1')));
  const nOrig = await p.evaluate(() => SIM.faults.filter(d => d.track !== 'securisation').length);
  chk('accueil d’origine : « ' + nOrig + ' pannes au catalogue »', new RegExp('(^|[^0-9])' + nOrig + ' pannes au catalogue').test(await p.innerText('.hfoot')));
  await p.click('.cnavb[data-tab=sandbox]');
  chk('bac à sable : les niveaux ne comptent que les pannes d’origine', await p.evaluate(() => SIM.faults.filter(SIM.mainDraw).length === SIM.faults.filter(d => d.track !== 'securisation').length) && !/priv_|moindre privilège|mise en place/i.test(await p.innerText('.cpane')));
  await p.click('.cnavb[data-tab=camp]');
  await p.evaluate(() => { const q = SIM.game.profile(); for (let i = 1; i <= 11; i++) q.camp.exams[i] = 80; SIM.CHAPTERS_EXT.filter(c => c.n < 13).forEach(c => { q.camp.exams[c.n] = 80; }); SIM.game.saveProfile(q); SIM_APP.home(); });
  await p.waitForTimeout(300); await p.click('.cnavb[data-tab=camp]');
  chk('campagne terminée : message de fin et chapitre 13 ouvert', !!(await p.$('.cfin')) && await p.$eval('.cpathx .cnode[data-ch="13"]', e => !e.disabled));
  await p.click('.cpathx .cnode[data-ch="13"]'); await p.waitForTimeout(200);
  chk('carte du chapitre 13 : « Sécurisation · chapitre 13 (pilote) », mise en place à faire', /sécurisation · chapitre 13/i.test(await p.textContent('.ccard .ckick')) && /Le moindre privilège/.test(await p.innerText('.ccard .ctitle')) && (await p.getAttribute('.ccard [data-setup]', 'data-setup')) === 'todo');
  chk('bouton principal « Mise en place », examen fermé', /Mise en place/.test(await p.innerText('.ccard .cgo')) && await p.$eval('.ccard [data-act=exam]', e => e.disabled));
  await p.click('.ccard [data-act=ticket]'); await p.waitForSelector('.chmodal');
  chk('écran « chantier » : mise en place d’abord, aucun nouvel équipement', /La mise en place/.test(await p.innerText('.chmodal .chgoal')) && (await p.$$('.chmodal .chdev')).length === 0 && /moindre privilège/i.test(await p.innerText('.chmodal h2')));
  await p.click('.chmodal .btn.primary'); await p.waitForFunction(() => SIM_APP.run && SIM_APP.run.m); await p.waitForTimeout(500);
  chk('mission : mise en place du chapitre 13, ticket complet affiché', await p.evaluate(() => SIM_APP.run.m.camp.ch === 13 && SIM_APP.run.m.camp.setup === true && SIM_APP.run.m.parts[0].id === 'priv_mise_en_place') && /ADMINISTRATION/.test(await p.innerText('.ticket .body')) && /PROVISIONNING/.test(await p.innerText('.ticket .body')));
  chk('critère de clôture : le cahier de tests, sans les commandes de construction', /Pour clôturer/.test(await p.innerText('.ticket .verif')) && /runas/.test(await p.innerText('.ticket .verif')) && !/dsacls|redircmp|Set-ADDomain/.test(await p.innerText('.ticket .verif')));
  chk('toute l’infrastructure est visible (campagne terminée)', (await p.$$('.map .node')).length >= 15);
  chk('pastille « Sécurisation · chapitre 13 »', /chapitre 13/i.test(await p.innerText('.campill')));
  await p.evaluate(() => SIM_APP.home()); await p.waitForTimeout(200);

  /* ---- 2. console runas depuis PC-ADM, sur une panne du chapitre (mission hors campagne : #legacy) */
  const p2 = await ctx.newPage(); p2.on('pageerror', e => errs.push('PAGEERR ' + e.message));
  await p2.goto(URL + '#legacy'); await p2.waitForFunction(() => window.SIM_APP);
  await p2.evaluate(() => SIM_APP.begin({ level: 'confirme', mode: 'free', seed: 'u1', faultId: 'priv_join_n2' }));
  await p2.evaluate(() => SIM_APP.openDev('PC-ADM', 'main')); await p2.waitForTimeout(600);
  const needLogon = await p2.$('.logon'); if (needLogon) { await p2.click('.logon'); await p2.waitForTimeout(150); await p2.fill('.logon input[type=text]', 'tssr'); await p2.fill('.logon input[type=password]', 'Tssr-2026!'); await p2.keyboard.press('Enter'); await p2.waitForTimeout(2500); }
  await p2.evaluate(() => { const d = SIM_APP.run.surfaces['PC-ADM'].desk; d.open('cmd'); }); await p2.waitForTimeout(500);
  const type = async (line) => { await p2.locator('.win.active').last().locator('.term').first().click(); await p2.keyboard.type(line); await p2.keyboard.press('Enter'); await p2.waitForTimeout(400); };
  await type('runas /user:TOULOUSE\\y.mercier powershell');
  chk('runas : invite de mot de passe, saisie non affichée', /Entrez le mot de passe de TOULOUSE\\y\.mercier/.test(await p2.locator('.win.active').last().innerText()));
  await p2.keyboard.type('Mercier#Supp0rt2'); const shown = await p2.locator('.win.active').last().innerText(); await p2.keyboard.press('Enter'); await p2.waitForTimeout(700);
  chk('runas : le mot de passe tapé n’apparaît pas à l’écran', shown.indexOf('Mercier#Supp0rt2') < 0);
  const titles = await p2.$$eval('.win .titlebar, .win .wtitle, .win .title', els => els.map(e => e.textContent));
  chk('runas : une console s’ouvre « en tant qu’utilisateur TOULOUSE\\y.mercier »', titles.some(t => /en tant qu’utilisateur TOULOUSE\\y\.mercier/.test(t)));
  await type('whoami');
  chk('console du technicien : whoami = toulouse\\y.mercier', /toulouse\\y\.mercier/.test(await p2.locator('.win.active').last().innerText()));
  await type('New-ADComputer -Name PC-UI-1');
  const scr1 = await p2.locator('.win.active').last().innerText();
  chk('le refus de quota se lit à l’écran (code 8557)', /Le nombre maximal de comptes d’ordinateurs/.test(scr1) && /8557/.test(scr1));
  await type('Unlock-ADAccount a.martin');
  chk('le technicien N2 n’a pas les droits d’administration du domaine', /Accès refusé/.test(await p2.locator('.win.active').last().innerText()));
  chk('mission toujours active', await p2.evaluate(() => SIM_APP.run.m.state === 'running' && SIM_APP.run.m.parts[0].rt.status === 'active'));
  /* le technicien de niveau 3 corrige sur le contrôleur (console du DC), la preuve se refait au poste */
  await p2.evaluate(() => { const r = SIM_APP.run; const A = r.W.dev['SRV-DC1'].win.ad; A.aces.push({ dn: 'OU=PROVISIONNING,DC=toulouse,DC=local', who: 'GG_IT_Support_2', right: 'createComputer' }); r.W.touch('test'); });
  await type('New-ADComputer -Name PC-UI-2'); await p2.waitForTimeout(1200);
  chk('après correction, la création réussit et clôt la mission', await p2.evaluate(() => SIM_APP.run.m.state === 'done' && SIM_APP.run.m.result.kind === 'resolved'));
  chk('le compte est créé dans PROVISIONNING', await p2.evaluate(() => SIM_APP.run.W.dev['SRV-DC1'].win.ad.computers.some(c => c.name === 'PC-UI-2' && /PROVISIONNING/.test(c.ou))));

  chk('aucune erreur de page', errs.length === 0); if (errs.length) console.log(errs.slice(0, 5));
  await b.close(); console.log(ok ? 'OK chapitre 13' : 'ÉCHEC'); process.exit(ok ? 0 : 1);
})();
