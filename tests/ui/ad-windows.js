/* Active Directory à la souris (src/ui/67b-aduc-delegation.js) :
   1. chapitre 13 : la mise en place entière sans commande AD (sauf redircmp, qui n'a pas de fenêtre), jusqu'à la clôture ;
   2. ses quatre pannes réparées dans les fenêtres : assistant Délégation de contrôle, Éditeur d'attributs, Centre d'administration AD ;
   3. saisies refusées : tâche non gérée annoncée, quota non numérique, PSO sans priorité ; comptes propres à un chapitre dans Identifiants ;
   4. boîtes de dialogue : premier champ actif, Entrée valide, Échap annule ; Précédent / Suivant des consoles. */
const { chromium } = require('playwright');
const URL = require('url').pathToFileURL(require('path').join(__dirname, '..', '..', 'dist', 'EDIVN-Lab.html')).href;
let page = null;
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }); const p = page = await ctx.newPage(); const errs = [];
  p.setDefaultTimeout(8000); p.on('pageerror', e => errs.push('PAGEERR ' + e.message)); p.on('console', m => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text()); });
  let ok = true; const chk = (n, c) => { console.log((c ? '✓ ' : '✗ ') + n); if (!c) ok = false; };
  const W = ms => p.waitForTimeout(ms), act = () => p.locator('.win.active').last();
  const key = async (...l) => { for (const x of l) { await p.keyboard.press(x); await W(60); } };
  const type = async s => { await p.keyboard.press('Control+a'); await p.keyboard.type(s); await W(60); };
  const btn = async t => { await act().locator('button:not(:disabled)').filter({ hasText: t }).last().click(); await W(160); };
  const node = t => act().locator('.tvr').filter({ hasText: new RegExp('^[▸▾]?' + t + '$') }).last();
  const row = t => act().locator('.lvr').filter({ hasText: t }).first();
  const menu = async (...l) => { for (const x of l) { const i = p.locator('.ctx .ctxi').filter({ hasText: x }).last(); await i.hover(); await W(120); await i.click(); await W(160); } };
  const onNode = async (t, ...l) => { await node(t).click({ button: 'right' }); await W(120); await menu(...l); };
  const onRow = async (t, ...l) => { await row(t).click({ button: 'right' }); await W(120); await menu(...l); };
  const check = async t => { await act().locator('label').filter({ hasText: t }).first().click(); await W(60); };
  const pick = async n => { await type(n); await btn('OK'); };
  const text = () => act().innerText();
  const A = f => p.evaluate(f);
  const logon = async (dev, user, pwd) => {
    await p.evaluate(d => SIM_APP.openDev(d, 'main'), dev); await W(500);
    if (await p.$('.logon')) { await p.click('.logon'); await W(150); await p.fill('.logon input[type=text]', user || 'tssr'); await p.fill('.logon input[type=password]', pwd || 'Tssr-2026!'); await key('Enter'); await p.waitForSelector('.logon', { state: 'detached' }); await W(400); }
  };
  const app = async (dev, id) => { await p.evaluate(([d, i]) => { SIM_APP.run.surfaces[d].desk.open(i); }, [dev, id]); await W(400); if (/Contrôle de compte/.test(await text())) { await btn('Oui'); await W(400); } };
  const term = async line => { await act().locator('.term').first().click(); await p.keyboard.type(line); await key('Enter'); await W(350); };
  const tech = async (sam, pwd, pc) => { await logon('PC-ADM'); await app('PC-ADM', 'cmd'); await term('runas /user:TOULOUSE\\' + sam + ' powershell'); await p.keyboard.type(pwd); await key('Enter'); await W(700); await term('New-ADComputer -Name ' + pc); return (await over()) ? '' : text(); };
  /* hors campagne, le ticket se clôt seul dès que la preuve est faite ; sinon, bouton « Clôturer » */
  const over = () => p.evaluate(() => !SIM_APP.run || !!SIM_APP.run.ended);
  const close = async () => { await W(400); if (!(await over())) { await p.locator('button').filter({ hasText: 'Clôturer le ticket' }).first().click(); await W(700); } return /Ticket (parfait|résolu|validé)/i.test(await p.innerText('body')); };
  const begin = async (fault, camp) => { await p.goto('about:blank'); await p.goto(URL + '#legacy'); await p.waitForFunction(() => window.SIM_APP); await p.evaluate(([f, c]) => SIM_APP.begin({ level: 'confirme', mode: 'free', seed: 'adw', faultId: f, camp: c }), [fault, camp || undefined]); await p.waitForFunction(() => SIM_APP.run && SIM_APP.run.m); await W(300); };
  const delegate = async (ou, who) => { await onNode(ou, 'Délégation de contrôle'); await key('Enter'); await btn('Ajouter…'); await pick(who); await btn('Suivant >'); };

  /* ---- 1. mise en place */
  await begin('priv_mise_en_place'); await logon('SRV-DC1'); await app('SRV-DC1', 'aduc');
  for (const ou of ['ADMINISTRATION', 'PROVISIONNING']) { await onNode('toulouse.local', 'Nouveau', 'Unité d’organisation'); await type(ou); await key('Enter'); await W(200); }
  chk('Nouveau > Unité d’organisation : premier champ actif, Entrée valide', await A(() => ['ADMINISTRATION', 'PROVISIONNING'].every(n => SIM_APP.run.W.dev['SRV-DC1'].win.ad.ous.some(o => (o.dn || o) === 'OU=' + n + ',DC=toulouse,DC=local'))));
  await onNode('toulouse.local', 'Nouveau', 'Unité d’organisation'); await p.keyboard.type('ANNULEE'); await key('Escape'); await W(200);
  chk('Échap annule la boîte de dialogue', !/ANNULEE|Nouvel objet/.test(await text()));
  await node('Groupes').click();
  for (const gr of ['GG_IT_Support_1', 'GG_IT_Support_2', 'GG_IT_Admin']) { await onNode('Groupes', 'Nouveau', 'Groupe'); await type(gr); await key('Enter'); await W(200); }
  const member = async (g, who) => { await onRow(g, 'Propriétés'); await act().getByText('Membres', { exact: true }).last().click(); await W(150); await btn('Ajouter…'); await pick(who); await btn('OK'); };
  await member('GG_IT_Support_1', 's.roux'); await member('GG_IT_Support_2', 'y.mercier');
  await onNode('ADMINISTRATION', 'Nouveau', 'Utilisateur'); chk('Nouvel utilisateur : le conteneur est rappelé', /Créer dans\s*:\s*toulouse\.local\/ADMINISTRATION/.test(await text()));
  await p.keyboard.type('Admin'); await key('Tab'); await p.keyboard.type('TSSR'); await key('Tab', 'Tab'); await p.keyboard.type('adm-tssr');
  await btn('Suivant >'); const pw = act().locator('input[type=password]'); await pw.nth(0).fill('Adm-Tssr#2026-Separe'); await pw.nth(1).fill('Adm-Tssr#2026-Separe'); await btn('Terminer');
  chk('compte adm-tssr créé dans ADMINISTRATION', await A(() => SIM_APP.run.W.dev['SRV-DC1'].win.ad.users.some(u => u.sam === 'adm-tssr' && /^OU=ADMINISTRATION,/.test(u.ou))));
  await node('Groupes').click(); await W(200); await member('GG_IT_Admin', 'adm-tssr'); await node('Users').click(); await W(200); await member('Admins du domaine', 'adm-tssr');

  /* délégation : refus expliqués, puis la bonne tâche */
  await onNode('PROVISIONNING', 'Délégation de contrôle'); await key('Enter'); await btn('Suivant >'); chk('assistant : un bénéficiaire est exigé', /au moins un utilisateur ou un groupe/.test(await text()));
  await btn('Ajouter…'); await pick('GG_IT_Support_2'); await btn('Suivant >'); await check('Lire toutes les informations sur l’utilisateur'); await btn('Suivant >');
  chk('assistant : une tâche réelle mais non simulée est annoncée comme telle', /non gérée par le simulateur/.test(await text()));
  await check('Créer une tâche personnalisée'); await btn('Suivant >'); await check('Seulement des objets suivants'); await check('Objets Ordinateur'); await check('Créer les objets sélectionnés'); await btn('Suivant >'); await check('Écrire'); await btn('Suivant >');
  chk('assistant : récapitulatif avec le dossier et le groupe', /toulouse\.local\/PROVISIONNING/.test(await text()) && /TOULOUSE\\GG_IT_Support_2/.test(await text())); await btn('Terminer');
  chk('délégation écrite comme avec dsacls', await A(() => { const l = SIM_APP.run.W.dev['SRV-DC1'].win.ad.aces; return l.length === 1 && l[0].who === 'GG_IT_Support_2' && l[0].right === 'createComputer' && /^OU=PROVISIONNING,/.test(l[0].dn); }));

  /* quota : l'onglet n'existe qu'avec les fonctionnalités avancées */
  await onNode('toulouse.local', 'Propriétés'); chk('sans les fonctionnalités avancées : pas d’Éditeur d’attributs', !/Éditeur d’attributs/.test(await text())); await key('Escape'); await W(150); if (/Propriétés de/.test(await text())) await btn('Annuler');
  await act().getByText('Affichage', { exact: true }).click(); await W(150); await menu('Fonctionnalités avancées');
  const quota = async v => { await onNode('toulouse.local', 'Propriétés'); await act().getByText('Éditeur d’attributs', { exact: true }).click(); await W(150); await act().getByText('ms-DS-MachineAccountQuota').dblclick(); await W(200); await type(v); await key('Enter'); await W(200); };
  await quota('abc'); chk('quota : une valeur non numérique est refusée', /nombre entier/.test(await text())); await type('0'); await key('Enter'); await W(200); await btn('OK');
  chk('quota à 0 par l’Éditeur d’attributs', await A(() => SIM_APP.run.W.dev['SRV-DC1'].win.ad.machineQuota === 0));
  await onNode('PROVISIONNING', 'Propriétés'); await act().getByText('Sécurité', { exact: true }).click(); await W(150); chk('onglet Sécurité de l’OU : la délégation est lisible', /GG_IT_Support_2/.test(await text())); await btn('OK');

  /* console : Précédent / Suivant */
  await node('Groupes').click(); await W(150); await node('Postes').click(); await W(150); const head = () => act().locator('.tvr.sel').last().innerText();
  await act().locator('button[title^="Précédent"], button[aria-label^="Précédent"]').first().click(); await W(200); const h1 = await head(); await act().locator('button[title^="Suivant"], button[aria-label^="Suivant"]').first().click(); await W(200);
  chk('console : Précédent revient à Groupes, Suivant à Postes', /Groupes/.test(h1) && /Postes/.test(await head()));

  /* PSO */
  await app('SRV-DC1', 'dsac'); await act().locator('.tvr').filter({ hasText: 'System' }).first().dblclick(); await W(250); await node('Password Settings Container').click(); await W(250);
  await onNode('Password Settings Container', 'Nouveau', 'Paramètres de mot de passe');
  await p.keyboard.type('PSO-Admins'); await btn('OK'); chk('PSO : la priorité est exigée', /priorité est un entier/i.test(await text()));
  const f = act().locator('input[type=text]:visible, input:not([type]):visible'); await f.nth(1).fill('10'); await f.nth(2).fill('15'); await btn('Ajouter…'); await pick('GG_IT_Admin'); await W(250);
  chk('le clavier revient au bouton « Ajouter… » quand le sélecteur se ferme', await A(() => /Ajouter/.test(document.activeElement.textContent))); await btn('OK'); await W(250);
  chk('PSO-Admins créée : priorité 10, 15 caractères, GG_IT_Admin', await A(() => { const x = (SIM_APP.run.W.dev['SRV-DC1'].win.ad.psos || []).find(y => y.name === 'PSO-Admins'); return x && x.precedence === 10 && x.minPwdLen === 15 && x.appliesTo.join() === 'GG_IT_Admin'; }));
  await app('SRV-DC1', 'cmd'); await term('redircmp "OU=PROVISIONNING,DC=toulouse,DC=local"');
  chk('cahier de tests : support 2 accepté', !/refus|8557|Impossible/i.test((await tech('y.mercier', 'Mercier#Supp0rt2', 'PC-T2')).replace(/runas.*/g, '')));
  await tech('s.roux', 'Roux#Supp0rt1', 'PC-T1'); chk('support 1 refusé : le cahier de tests est complet, la mise en place se clôt', await close());

  /* ---- 2. pannes */
  await begin('priv_join_n2'); await logon('SRV-DC1'); await app('SRV-DC1', 'aduc');
  await delegate('PROVISIONNING', 'GG_IT_Support_2'); await check('Créer une tâche personnalisée'); await btn('Suivant >'); await check('Seulement des objets suivants'); await check('Objets Ordinateur'); await check('Créer les objets sélectionnés'); await btn('Suivant >'); await check('Contrôle total'); await btn('Suivant >'); await btn('Terminer');
  await tech('y.mercier', 'Mercier#Supp0rt2', 'PC-T2'); chk('priv_join_n2 : réparée par l’assistant, close', await close());

  await begin('priv_quota_n1');
  await p.getByText(/Identifiants|Mots de passe de l’infra/).first().click(); await p.waitForSelector('.modal .credtab'); await p.click('.modal .credtab[data-tab=usr]'); await W(150);
  chk('Identifiants : les deux techniciens du chapitre 13 y sont', /s\.roux/.test(await p.innerText('.modal')) && /y\.mercier/.test(await p.innerText('.modal'))); await p.click('.modal .credtab[data-tab=adm]'); await W(120);
  chk('Identifiants : pas de « Copier id » pour le mode enable, qui n’a pas d’identifiant', !/Copier id/.test(await p.locator('.modal tbody tr').filter({ hasText: 'enable' }).last().innerText())); await p.locator('.modal button').filter({ hasText: 'Fermer' }).click(); await W(150);
  chk('ticket : aucun mot de passe en clair, guillemets insécables', !/Supp0rt/.test(await p.innerText('.ticket')) && !/« | »/.test(await p.locator(".ticket").first().textContent()));
  await logon('SRV-DC1'); await app('SRV-DC1', 'aduc'); await act().getByText('Affichage', { exact: true }).click(); await W(150); await menu('Fonctionnalités avancées'); await quota('0'); await btn('OK');
  await tech('s.roux', 'Roux#Supp0rt1', 'PC-T1'); chk('priv_quota_n1 : réparée par l’Éditeur d’attributs, close', await close());

  const pso = async (name, edit, ou, user) => {
    await logon('SRV-DC1'); await app('SRV-DC1', 'dsac'); await act().locator('.tvr').filter({ hasText: 'System' }).first().dblclick(); await W(250); await node('Password Settings Container').click(); await W(250); await row(name).dblclick(); await W(250); await edit(); await btn('OK');
    await node(ou).click(); await W(250); await onRow(user, 'Afficher les paramètres'); const t = await text(); await btn('Annuler'); return t;
  };
  await begin('priv_pso_dl'); let t = await pso('PSO-Admins', async () => { await btn('Ajouter…'); await pick('GG_IT_Admin'); }, 'ADMINISTRATION', 'adm-tssr');
  chk('priv_pso_dl : paramètres résultants = PSO-Admins, close', /PSO-Admins/.test(t) && await close());
  await begin('priv_pso_prec'); t = await pso('PSO-Services', async () => { await act().locator('input[type=text]:visible, input:not([type]):visible').nth(1).fill('5'); }, 'Users', 'sauvegarde des serveurs');
  chk('priv_pso_prec : la priorité 5 l’emporte, close', /PSO-Services/.test(t) && await close());

  /* ---- 3. un compte propre à un chapitre n'est montré que dans ses tickets */
  await begin('priv_quota_n1'); chk('Identifiants : ces comptes n’apparaissent pas hors de leur chapitre', await A(() => { const W = SIM_APP.run.W; return SIM.vaultFor(null).every(c => !c.needs) && SIM.vaultFor(W).some(c => c.needs === 's.roux'); }));

  if (errs.length) { console.log(errs.slice(0, 5).join('\n')); ok = false; }
  console.log(ok ? 'OK ad-windows' : 'ECHEC ad-windows'); await b.close(); process.exit(ok ? 0 : 1);
})().catch(async e => { if (process.env.SHOT && page) await page.screenshot({ path: process.env.SHOT }).catch(() => {}); console.log('ECHEC ' + e.message.split('\n').slice(0, 8).join('\n')); process.exit(1); });
