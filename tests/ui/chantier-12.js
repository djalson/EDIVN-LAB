/* Chapitre 12 par l'interface (docs/CHANTIERS.md) :
   1. campagne : le chapitre 12 s'ouvre après l'examen 11, le 13 attend l'examen du 12 ; écran « chantier » avec SRV-DC3 ;
   2. carte : SRV-DC3 et sa liaison dans les missions du chapitre, nulle part ailleurs ; fiche de l'infra du monde du chapitre ;
   3. mise en place : promotion dans la console de SRV-DC3, mot de passe DSRM jamais affiché ;
   4. panne du journal : observateur d'événements de SRV-DC3, compte désactivé dans la console ADUC, clôture par la lecture sur l'autre contrôleur. */
const { chromium } = require('playwright');
const URL = require('url').pathToFileURL(require('path').join(__dirname, '..', '..', 'dist', 'EDIVN-Lab.html')).href; const SHOT = process.env.SHOT;
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }); const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push('PAGEERR ' + e.message)); p.on('console', m => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text()); });
  let ok = true; const chk = (n, c) => { console.log((c ? '✓ ' : '✗ ') + n); if (!c) ok = false; };
  const shot = async (pg, nm) => { if (SHOT) await pg.screenshot({ path: SHOT + '/' + nm + '.png' }); };
  await p.goto(URL); await p.waitForFunction(() => window.SIM_APP); await p.waitForTimeout(300);

  /* ---- 1. campagne */
  await p.evaluate(() => { const q = SIM.game.profile(); for (let i = 1; i <= 11; i++) q.camp.exams[i] = 80; SIM.game.saveProfile(q); SIM_APP.home(); }); await p.waitForTimeout(300); await p.click('.cnavb[data-tab=camp]');
  chk('campagne terminée : chapitre 12 ouvert', await p.$eval('.cpathx .cnode[data-ch="12"]', e => !e.disabled));
  chk('chapitre 13 fermé, avec la bonne raison', await p.$eval('.cpathx .cnode[data-ch="13"]', e => e.disabled && /examen du chapitre 12/.test(e.title)));
  await p.click('.cpathx .cnode[data-ch="12"]'); await p.waitForTimeout(200);
  chk('carte du chapitre : titre, mise en place à faire', /Deux contrôleurs de domaine/.test(await p.innerText('.ccard .ctitle')) && (await p.getAttribute('.ccard [data-setup]', 'data-setup')) === 'todo');
  await p.click('.ccard [data-act=ticket]'); await p.waitForSelector('.chmodal'); await shot(p, 'c12-1-chantier');
  chk('écran « chantier » : SRV-DC3 est le nouvel équipement', (await p.$$('.chmodal .chdev')).length === 1 && /SRV-DC3/.test(await p.innerText('.chmodal .chdev')));
  await p.click('.chmodal .btn.primary'); await p.waitForFunction(() => SIM_APP.run && SIM_APP.run.m); await p.waitForTimeout(500);

  /* ---- 2. carte et fiche de l'infra */
  const nodes = pg => pg.$$eval('.map .node .nm', e => e.map(x => x.textContent)); await shot(p, 'c12-2-carte');
  chk('SRV-DC3 est sur la carte', (await nodes(p)).indexOf('SRV-DC3') >= 0);
  const box = await p.$$eval('.map .node .ic, .map .node .nm, .map .node .sub', els => els.filter(e => e.textContent || e.className.indexOf('ic') >= 0).map(e => { const r = document.createRange(); r.selectNodeContents(e); const q = e.className.indexOf('ic') >= 0 ? e.getBoundingClientRect() : r.getBoundingClientRect(); return { n: e.closest('.node').querySelector('.nm').textContent, x: q.left, y: q.top, r: q.right, b: q.bottom }; }));
  const me = box.filter(x => x.n === 'SRV-DC3'), others = box.filter(x => x.n !== 'SRV-DC3'); chk('icône et étiquettes de SRV-DC3 : aucun recouvrement avec un voisin', me.length === 3 && me.every(m => others.every(o => o.x >= m.r || o.r <= m.x || o.y >= m.b || o.b <= m.y)));
  await p.evaluate(() => SIM.ui.infra.modal(SIM_APP, 'plan')); await p.waitForTimeout(300); const plan = await p.innerText('.infoscroll'); await shot(p, 'c12-3-plan');
  chk('plan d’adressage : SRV-DC3 en 10.10.10.11', /SRV-DC3/.test(plan) && /10\.10\.10\.11/.test(plan));
  await p.evaluate(() => { document.querySelectorAll('.modal-bg, .modalbg, .ovl').forEach(e => e.remove()); });

  /* ---- 3. mise en place : promotion à l'écran */
  const open = async (pg, dev, app, user, pwd) => {
    await pg.evaluate(d => SIM_APP.openDev(d, 'main'), dev); await pg.waitForTimeout(600);
    if (await pg.$('.logon')) { await pg.click('.logon'); await pg.waitForTimeout(150); await pg.fill('.logon input[type=text]', user); await pg.fill('.logon input[type=password]', pwd); await pg.keyboard.press('Enter'); await pg.waitForTimeout(2500); }
    if (app) { await pg.evaluate(([d, a]) => SIM_APP.run.surfaces[d].desk.open(a), [dev, app]); await pg.waitForTimeout(600); }
  };
  const cred = await p.evaluate(() => { const c = SIM.VAULT.find(x => /administrateur/i.test(x.user) && /toulouse/i.test(x.user + x.scope)) || SIM.VAULT[0]; return { u: c.user, p: c.secret }; });
  const P2 = await ctx.newPage(); P2.setDefaultTimeout(5000); P2.on('pageerror', e => errs.push('PAGEERR ' + e.message));
  const start = async (pg, id) => { await pg.goto('about:blank'); await pg.goto(URL + '#legacy'); await pg.waitForFunction(() => window.SIM_APP); await pg.evaluate(f => SIM_APP.begin({ level: 'confirme', mode: 'free', seed: 'u1', faultId: f }), id); await pg.waitForTimeout(400); };
  await start(P2, 'dc_mise_en_place'); await open(P2, 'SRV-DC3', 'powershell', cred.u, cred.p);
  chk('session ouverte sur SRV-DC3', await P2.evaluate(() => !!SIM_APP.run.W.dev['SRV-DC3']._rt.session));
  const type = async line => { await P2.locator('.win.active').last().locator('.term').first().click(); await P2.keyboard.type(line); await P2.keyboard.press('Enter'); await P2.waitForTimeout(400); };
  const scr = () => P2.locator('.win.active').last().innerText();
  await P2.evaluate(() => { const d = SIM_APP.run.surfaces['SRV-DC3'].desk; d.open('powershell', { elevated: true }); }); await P2.waitForTimeout(500);
  await type('Install-WindowsFeature -Name AD-Domain-Services -IncludeManagementTools'); const s1 = await scr(); await shot(P2, 'c12-4-role'); chk('rôle AD DS installé', /Success/.test(s1));
  await type('Install-ADDSDomainController -DomainName toulouse.local -InstallDns'); await P2.keyboard.type('Dsrm#Secours-2026'); await P2.keyboard.press('Enter'); await P2.waitForTimeout(200); await P2.keyboard.type('Dsrm#Secours-2026'); await P2.keyboard.press('Enter'); await P2.waitForTimeout(300);
  const s2 = await scr(); await shot(P2, 'c12-5-promotion'); chk('mot de passe DSRM jamais affiché, confirmation demandée', s2.indexOf('Dsrm#Secours-2026') < 0 && /configuré comme contrôleur de domaine/.test(s2));
  await P2.keyboard.type('O'); await P2.keyboard.press('Enter'); await P2.waitForTimeout(800); await shot(P2, 'c12-6-apres');
  chk('SRV-DC3 est promu', await P2.evaluate(() => !!SIM_APP.run.W.dev['SRV-DC3'].win.ad));
  await P2.waitForTimeout(4500); await open(P2, 'SRV-DC3', null, cred.u, cred.p); await P2.evaluate(() => { SIM_APP.run.surfaces['SRV-DC3'].desk.open('aduc'); }); await P2.waitForTimeout(500); await shot(P2, 'c12-6b-dsa');
  chk('après le redémarrage : la console Utilisateurs et ordinateurs s’ouvre sur la copie de SRV-DC3', /toulouse\.local/.test(await scr()) && /Domain Controllers/.test(await scr()));

  /* ---- 4. panne du journal, à la souris */
  await start(P2, 'dc_journal'); const who = await P2.evaluate(() => (SIM_APP.run.m.parts[0].solution.match(/sujet est (adm-\w+)/) || [])[1]);
  await open(P2, 'SRV-DC3', null, cred.u, cred.p); await P2.evaluate(() => { const d = SIM_APP.run.surfaces['SRV-DC3'].desk; d.open('eventvwr'); }); await P2.waitForTimeout(500);
  const sec = P2.locator('.win.active').last().getByText('Sécurité', { exact: true }).first(); await sec.click().catch(() => {}); await P2.waitForTimeout(400); await shot(P2, 'c12-7-evt');
  const row = P2.locator('.win.active').last().getByText('4724', { exact: true }).first(); await row.click().catch(() => {}); await P2.waitForTimeout(400); const ev = await scr(); await shot(P2, 'c12-8-4724');
  chk('l’observateur d’événements de SRV-DC3 donne le sujet (' + who + ')', ev.indexOf(who) >= 0);
  chk('la preuve lue à l’écran est retenue', await P2.evaluate(() => SIM.probes.seen(SIM_APP.run.W, { key: 'evt:SRV-DC3:4724' }).ok));
  /* console Utilisateurs et ordinateurs de SRV-DC3 : le compte est désactivé dans la copie de ce contrôleur, puis réplique */
  await P2.evaluate(() => { SIM_APP.run.surfaces['SRV-DC3'].desk.open('aduc'); }); await P2.waitForTimeout(500);
  const W2 = () => P2.locator('.win.active').last();
  for (const t of ['Utilisateurs', 'Informatique']) { await W2().getByText(t, { exact: true }).first().dblclick().catch(() => {}); await P2.waitForTimeout(250); }
  await W2().getByText(who, { exact: true }).first().click({ button: 'right' }).catch(() => {}); await P2.waitForTimeout(300); await shot(P2, 'c12-9-aduc');
  await P2.getByText('Désactiver le compte', { exact: true }).first().click().catch(() => {}); await P2.waitForTimeout(500); await P2.keyboard.press('Enter'); await P2.waitForTimeout(300);
  const en = d => P2.evaluate(([x, u]) => SIM.ad.userOf(SIM_APP.run.W.dev[x].win.ad, u).enabled, [d, who]);
  chk('compte désactivé à la souris dans la copie de SRV-DC3', (await en('SRV-DC3')) === false);
  await P2.evaluate(() => { SIM_APP.run.surfaces['SRV-DC3'].desk.open('powershell', { elevated: true }); }); await P2.waitForTimeout(500);
  await type('repadmin /syncall /AdeP'); chk('répliqué sur SRV-DC1', (await en('SRV-DC1')) === false);
  await type('Get-ADUser -Identity ' + who + ' -Server SRV-DC1'); await P2.waitForTimeout(900); await shot(P2, 'c12-10-cloture');
  chk('lecture sur l’autre contrôleur : mission close et résolue', await P2.evaluate(() => SIM_APP.run.m.state === 'done' && SIM_APP.run.m.result.kind === 'resolved'));

  /* ---- ailleurs : rien */
  await start(P2, 'dns_svc'); chk('mission d’origine : SRV-DC3 absent de la carte', (await nodes(P2)).indexOf('SRV-DC3') < 0 && (await nodes(P2)).indexOf('SRV-DC1') >= 0);
  await P2.evaluate(() => SIM.ui.infra.modal(SIM_APP, 'plan')); await P2.waitForTimeout(300); chk('mission d’origine : SRV-DC3 absent du plan d’adressage', !/SRV-DC3|10\.10\.10\.11/.test(await P2.innerText('.infoscroll')));

  chk('aucune erreur de page', errs.length === 0); if (errs.length) console.log(errs.slice(0, 5));
  await b.close(); console.log(ok ? 'OK chapitre 12' : 'ÉCHEC'); process.exit(ok ? 0 : 1);
})();
