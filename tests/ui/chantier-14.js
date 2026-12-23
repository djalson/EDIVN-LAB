/* Chapitre 14 par l'interface (docs/CHANTIERS.md) :
   1. campagne : le chapitre 14 reste verrouillé tant que l'examen du chapitre 13 n'est pas réussi, puis s'ouvre sur sa mise en place ;
   2. laps_admin_desactive entièrement à la souris : éditeur de stratégie (statut du compte Administrateur), gpupdate, mot de passe lu par
      le technicien (runas), ouverture de session « .\Administrateur » sur l'écran de verrouillage du poste ;
   3. gmsa_journal_mir : Planificateur de tâches (résultat, exécution), journal et script dans le Bloc-notes, clôture par le résultat 0 ;
   4. fenêtres : onglet LAPS de l'ordinateur, gMSA dans la console Active Directory, paramètres LAPS de la GPO, journal LAPS. */
const { chromium } = require('playwright');
const URL = require('url').pathToFileURL(require('path').join(__dirname, '..', '..', 'dist', 'EDIVN-Lab.html')).href;
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }); const p = await ctx.newPage(); const errs = []; p.setDefaultTimeout(6000);
  p.on('pageerror', e => errs.push('PAGEERR ' + e.message)); p.on('console', m => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text()); });
  let ok = true; const chk = (n, c, x) => { console.log((c ? '✓ ' : '✗ ') + n + (c || x === undefined ? '' : ' → ' + x)); if (!c) ok = false; };
  const top = () => p.locator('.win.active').last(); const wait = ms => p.waitForTimeout(ms);

  /* ---- 1. campagne */
  await p.goto(URL); await p.waitForFunction(() => window.SIM_APP); await wait(300);
  const exams = list => p.evaluate(l => { const q = SIM.game.profile(); l.forEach(i => { q.camp.exams[i] = 80; }); SIM.game.saveProfile(q); SIM_APP.home(); }, list);
  const node = '.cpathx .cnode[data-ch="14"]';
  await exams([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]); await wait(300); await p.click('.cnavb[data-tab=camp]');
  chk('campagne terminée : le chapitre 14 attend le 13', await p.$eval(node, e => e.disabled));
  await exams([13]); await wait(300); await p.click('.cnavb[data-tab=camp]');
  chk('examen du chapitre 13 réussi : le chapitre 14 s’ouvre', await p.$eval(node, e => !e.disabled));
  await p.click(node); await wait(200);
  chk('carte du chapitre 14, mise en place à faire, examen fermé', /sécurisation · chapitre 14/i.test(await p.textContent('.ccard .ckick')) && (await p.getAttribute('.ccard [data-setup]', 'data-setup')) === 'todo' && await p.$eval('.ccard [data-act=exam]', e => e.disabled));
  await p.click('.ccard [data-act=ticket]'); await p.waitForSelector('.chmodal'); await p.click('.chmodal .btn.primary'); await p.waitForFunction(() => SIM_APP.run && SIM_APP.run.m); await wait(400);
  chk('mission : mise en place du chapitre 14, sans les commandes', await p.evaluate(() => SIM_APP.run.m.parts[0].id === 'laps_mise_en_place') && !/Update-Laps|New-ADServiceAccount|Set-GPRegistry/.test(await p.innerText('.ticket')));

  /* ---- outils */
  const begin = async id => { await p.goto('about:blank'); await p.goto(URL + '#legacy'); await p.waitForFunction(() => window.SIM_APP); await p.evaluate(id => SIM_APP.begin({ level: 'confirme', mode: 'free', seed: 'u1', faultId: id }), id); };
  const show = async d => { await p.evaluate(d => SIM_APP.openDev(d, 'main'), d); await wait(450); };
  const logon = async (u, pw, other) => {
    await p.click('.logon'); await wait(200); if (other) { await p.click('.logon .other'); await wait(150); }
    if (await p.$('.logon input[type=text]')) await p.fill('.logon input[type=text]', u); await p.fill('.logon input[type=password]', pw); await p.keyboard.press('Enter'); await wait(1800);
  };
  const dev = async (d, u, pw) => { await show(d); if (await p.$('.logon')) await logon(u, pw); };
  const open = async (d, app) => { await p.evaluate(([d, app]) => { SIM_APP.run.surfaces[d].desk.open(app); }, [d, app]); await wait(450); };
  /* arbre : clic sur un nœud, en dépliant ses ancêtres si besoin */
  const tree = async (k, up) => { const w = top(); for (const a of up || []) if (!(await w.locator('.tvr[data-k="' + k + '"]').count())) { await w.locator('.tvr[data-k="' + a + '"]').first().locator('.tvx').click(); await wait(100); } await w.locator('.tvr[data-k="' + k + '"]').first().click(); await wait(200); return w; };
  const type = async line => { await top().locator('.term').first().click(); await p.keyboard.type(line); await p.keyboard.press('Enter'); await wait(/^gpupdate/.test(line) ? 2500 : 300); return top().innerText(); };
  const state = () => p.evaluate(() => { const m = SIM_APP.run.m; return m.state + ' ' + m.parts[0].rt.status + ' ' + m.counters.detour + '/' + m.counters.regress + ' ' + m.trace.filter(e => e.cls === 'detour' || e.cls === 'regress').map(e => e.text).join(' ; '); });

  /* ---- 2. compte Administrateur désactivé par la GPO */
  await begin('laps_admin_desactive');
  await dev('SRV-DC1', 'Administrateur', 'Adm!n2026'); await open('SRV-DC1', 'gpmc'); let w = await tree('g:GPO14', ['gpos']);
  await w.locator('.tvr[data-k="g:GPO14"]').first().click({ button: 'right' }); await wait(150); await p.locator('text=Modifier…').last().click(); await wait(450);
  const S = 'computer|Stratégies/Paramètres Windows/Paramètres de sécurité/Stratégies locales'; w = await tree(S + '/Options de sécurité', ['computer|Stratégies', 'computer|Stratégies/Paramètres Windows', 'computer|Stratégies/Paramètres Windows/Paramètres de sécurité', S]);
  const row = w.locator('.lvr', { hasText: 'statut du compte Administrateur' }); chk('éditeur : « statut du compte Administrateur » lu à Désactivé', /Désactivé/.test(await row.innerText()));
  await row.dblclick(); await wait(250); await top().locator('label', { hasText: /^Activé$/ }).click(); await top().locator('button', { hasText: 'OK' }).click(); await wait(250);
  chk('éditeur : passé à Activé', /Activé/.test(await top().locator('.lvr', { hasText: 'statut du compte Administrateur' }).innerText()));
  for (const pc of [['PC-02', 'b.durand', 'Rh-2026!'], ['PC-01', 'a.martin', 'Compta#2026']]) { await dev(pc[0], pc[1], pc[2]); await open(pc[0], 'cmd'); const t = await type('gpupdate /force'); chk(pc[0] + ' : gpupdate', /ordinateur/.test(t), t); }
  await dev('PC-ADM', 'tssr', 'Tssr-2026!'); await open('PC-ADM', 'cmd'); await type('runas /user:TOULOUSE\\y.mercier powershell'); await p.keyboard.type('Mercier#Supp0rt2'); await p.keyboard.press('Enter'); await wait(600);
  const lu = await type('Get-LapsADPassword -Identity PC-01 -AsPlainText'); const pwd = (/Password\s*: (\S{16})/.exec(lu) || [])[1]; chk('le technicien lit le mot de passe de PC-01', !!pwd, lu);
  chk('corrigée, pas encore close : ' + await state(), /^running fixed 0\/0/.test(await state()));
  await show('PC-01'); await p.locator('.startb').first().click(); await wait(200); await p.locator('[title="Alimentation"]').first().click(); await wait(150); await p.locator('text=Se déconnecter').last().click(); await wait(500);
  await logon('.\\Administrateur', 'Mauvais#Passe1', true); chk('mauvais mot de passe : refusé', !!(await p.$('.logon')) && /^running/.test(await state()));
  await p.fill('.logon input[type=text]', '.\\Administrateur').catch(() => { }); await p.fill('.logon input[type=password]', pwd || 'x'); await p.keyboard.press('Enter'); await wait(2000);
  chk('« .\\Administrateur » avec le mot de passe LAPS : session ouverte, mission close', /^done resolved 0\/0/.test(await state()), await state());

  /* ---- 3. journal dans le dossier en miroir */
  await begin('gmsa_journal_mir'); await dev('SRV-FIC', 'TOULOUSE\\Administrateur', 'Adm!n2026'); await open('SRV-FIC', 'taskschd');
  const task = () => top().locator('.lvr', { hasText: 'Sauvegarde_Partages' }).first();
  chk('Planificateur : résultat non nul', !/\(0x0\)/.test(await task().innerText()), await task().innerText());
  await task().click(); await wait(150); await top().locator('.ttab', { hasText: 'Actions' }).click(); await wait(120); chk('onglet Actions : le script exécuté', /backup\.ps1/.test(await top().innerText()));
  await p.evaluate(() => { SIM_APP.run.surfaces['SRV-FIC'].desk.open('explorer', { path: 'C:\\Scripts' }); }); await wait(400);
  if (!(await top().locator('.lvr', { hasText: 'backup.ps1' }).count())) { await top().locator('input').first().fill('C:\\Scripts'); await p.keyboard.press('Enter'); await wait(300); }
  await top().locator('.lvr', { hasText: 'backup.ps1' }).dblclick(); await wait(500);
  if (!(await top().locator('textarea').count())) { const m = p.locator('text=Modifier').last(); if (await m.count()) { await m.click(); await wait(400); } }
  chk('le script s’ouvre dans le Bloc-notes', (await top().locator('textarea').count()) === 1, await top().innerText());
  const src = await top().locator('textarea').inputValue(); chk('le journal est dans la destination', /\$Dest\\backup\.log/.test(src));
  await top().locator('textarea').fill(src.replace('$Dest\\backup.log', 'E:\\Sauvegardes\\logs\\backup_$(Get-Date -Format yyyyMMdd).log')); await p.keyboard.press('Control+s'); await wait(350);
  await p.evaluate(() => { SIM_APP.run.surfaces['SRV-FIC'].desk.open('taskschd'); }); await wait(400); await task().click({ button: 'right' }); await wait(150); await p.locator('.ctx, .cmenu, .menu').last().locator('text=Exécuter').click().catch(async () => { await p.locator('text=Exécuter').last().click(); }); await wait(600);
  chk('exécution : résultat 0x0, mission close sans fausse manipulation', /^done resolved 0\/0/.test(await state()), await state());

  /* ---- 4. fenêtres */
  await begin('laps_nom_isole'); await dev('SRV-DC1', 'Administrateur', 'Adm!n2026'); await open('SRV-DC1', 'gpmc'); w = await tree('g:GPO14', ['gpos']);
  await w.locator('.tvr[data-k="g:GPO14"]').first().click({ button: 'right' }); await wait(150); await p.locator('text=Modifier…').last().click(); await wait(450);
  const L = 'computer|Stratégies/Modèles d’administration/Système'; w = await tree(L + '/LAPS', ['computer|Stratégies', 'computer|Stratégies/Modèles d’administration', L]);
  await w.locator('.lvr', { hasText: 'déchiffreurs' }).dblclick(); await wait(250); chk('GPO : déchiffreur sans domaine', (await top().locator('input[type=text], input:not([type])').last().inputValue()) === 'GG_LAPS_Lecteurs');
  await top().locator('input[type=text], input:not([type])').last().fill('TOULOUSE\\GG_LAPS_Lecteurs'); await top().locator('button', { hasText: 'OK' }).click(); await wait(250); chk('la correction compte comme un progrès', /running active 0\/0/.test(await state()) && await p.evaluate(() => SIM_APP.run.m.counters.progress === 1), await state());
  await open('SRV-DC1', 'aduc'); w = await tree('OU=Postes,DC=toulouse,DC=local'); await w.locator('.lvr', { hasText: 'PC-01' }).dblclick(); await wait(300); await p.locator('.ttab', { hasText: 'LAPS' }).last().click(); await wait(200);
  chk('onglet LAPS : l’administrateur du domaine ne déchiffre pas', /LAPS/.test(await top().innerText()) && !/[^\s]{16}/.test((await top().innerText()).replace(/\S*(\\|Administrateur|informations|déchiffre)\S*/gi, '')), await top().innerText());
  await dev('PC-01', 'a.martin', 'Compta#2026'); await open('PC-01', 'eventvwr'); chk('observateur d’événements ouvert', (await top().count()) === 1);

  /* ---- 5. réparation à la souris : Admins du domaine → groupe local « Opérateurs de sauvegarde » */
  await begin('gmsa_admin_domaine'); await dev('SRV-DC1', 'Administrateur', 'Adm!n2026'); await open('SRV-DC1', 'aduc'); w = await tree('CN=Users,DC=toulouse,DC=local');
  await w.locator('.lvr', { hasText: 'Admins du domaine' }).first().dblclick(); await wait(300); await p.locator('.ttab', { hasText: /^Membres$/ }).last().click(); await wait(150);
  await top().getByText(/gMSA-BACKUP/).first().click(); await top().locator('button', { hasText: 'Supprimer' }).click(); await wait(250);
  for (const t of ['Oui', 'OK']) { const q = top().locator('button', { hasText: t }).first(); if (await q.count()) { await q.click(); await wait(250); } }
  chk('ADUC : gMSA retiré des Admins du domaine', await p.evaluate(() => !SIM_APP.run.m.W.dev['SRV-DC1'].win.ad.groups.find(g => g.name === 'Admins du domaine').members.some(x => /gMSA/i.test(x))), await top().innerText());
  await dev('SRV-FIC', 'TOULOUSE\\Administrateur', 'Adm!n2026'); await open('SRV-FIC', 'lusrmgr'); await top().getByText('Groupes', { exact: true }).first().click(); await wait(200);
  await top().locator('.lvr', { hasText: 'Opérateurs de sauvegarde' }).dblclick(); await wait(250); await top().locator('button', { hasText: 'Ajouter…' }).click(); await wait(250);
  await top().locator('input').first().fill('inconnu-xyz'); await top().locator('button', { hasText: 'OK' }).click(); await wait(200); chk('nom inconnu refusé', /Aucun objet/.test(await top().innerText()));
  await top().locator('input').first().fill('gMSA-BACKUP'); await top().locator('button', { hasText: 'OK' }).click(); await wait(200);
  chk('le compte de service est trouvé sans le $', /TOULOUSE\\gMSA-BACKUP\$/.test(await top().innerText()), await top().innerText());
  await top().locator('button', { hasText: 'OK' }).click(); await wait(250); await open('SRV-FIC', 'cmd'); const lg = await type('net localgroup "Opérateurs de sauvegarde"'); chk('net localgroup voit le membre ajouté à la souris', /gMSA-BACKUP\$/.test(lg), lg);
  await open('SRV-FIC', 'taskschd'); await task().click({ button: 'right' }); await wait(150); await p.locator('text=Exécuter').last().click(); await wait(600);
  chk('gMSA ramené au strict nécessaire : mission close sans fausse manipulation', /^done resolved 0\/0/.test(await state()), await state());

  /* le compte de service se saisit aussi dans les fenêtres d'autorisations, avec ou sans $ */
  const rp = await p.evaluate(() => { const W = SIM_APP.run.m.W, s = W.dev['SRV-FIC']; return ['gMSA-BACKUP', 'TOULOUSE\\gMSA-BACKUP$', 'SRV-FIC$', 'Opérateurs de sauvegarde', 'personne$'].map(n => SIM.ui.resolvePrincipal(W, s, n)).join('|'); });
  chk('« Sélectionner des utilisateurs » : gMSA, ordinateur et groupe local', rp === 'TOULOUSE\\gMSA-BACKUP$|TOULOUSE\\gMSA-BACKUP$|TOULOUSE\\SRV-FIC$|BUILTIN\\Opérateurs de sauvegarde|', rp);

  chk('aucune erreur de page', errs.length === 0); if (errs.length) console.log(errs.slice(0, 5));
  await b.close(); console.log(ok ? 'OK chapitre 14' : 'ÉCHEC'); process.exit(ok ? 0 : 1);
})().catch(e => { console.log('✗ ' + e.message); process.exit(1); });
