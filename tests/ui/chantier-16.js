/* Chapitre 16 par l'interface (docs/CHANTIERS.md) :
   1. campagne et carte : SRV-WDS et PC-NEUF dans les missions du chapitre, nulle part ailleurs ;
   2. mise en place jouée à la souris : rôle, configuration, images, fichier de réponses, relais, puis déploiement complet à l'écran de PC-NEUF ;
   3. pannes : message de Windows 11, pilote absent (Maj+F10), poste hors du domaine (NetSetup.LOG), option 060 dans la console DHCP, WSIM ;
   4. poste nu : coupure de courant, câble, mauvais mot de passe ;
   5. téléphone : la panne wds_relais jouée au doigt sur PC-NEUF ;
   6. gestes d'un vrai joueur : tout au clavier sur PC-NEUF, menu Démarrer, Explorateur et Bloc-notes par le réseau, suppression, sélecteur de fichier, recherche AD. */
const { chromium } = require('playwright');
const URL = require('url').pathToFileURL(require('path').join(__dirname, '..', '..', 'dist', 'EDIVN-Lab.html')).href; const SHOT = process.env.SHOT;
/* node tests/ui/chantier-16.js 3 4 : ne joue que ces parties (elles sont indépendantes) */
const ONLY = process.argv.slice(2).filter(a => /^[1-6]$/.test(a)); const part = n => !ONLY.length || ONLY.indexOf(String(n)) >= 0;
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }); const p = await ctx.newPage(); p.setDefaultTimeout(6000); const errs = [];
  p.on('pageerror', e => errs.push('PAGEERR ' + e.message)); p.on('console', m => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text()); });
  let ok = true; const chk = (n, c) => { console.log((c ? '✓ ' : '✗ ') + n); if (!c) ok = false; };
  let k = 0; const shot = async nm => { if (SHOT) await p.screenshot({ path: SHOT + '/c16-' + (ONLY[0] || '') + String(++k).padStart(2, '0') + '-' + nm + '.png' }); };
  const cred = { u: 'TOULOUSE\\Administrateur', p: '' };
  const start = async id => { await p.goto('about:blank'); await p.goto(URL + '#legacy'); await p.waitForFunction(() => window.SIM_APP); await p.evaluate(f => SIM_APP.begin({ level: 'confirme', mode: 'free', seed: 'u1', faultId: f }), id); await p.waitForTimeout(400); cred.p = await p.evaluate(() => SIM.CREDS.find(c => c.who === 'TOULOUSE\\Administrateur').secret); };
  const open = async (dev, app) => {
    await p.evaluate(d => SIM_APP.openDev(d, 'main'), dev); await p.waitForTimeout(500);
    if (await p.$('.logon')) { await p.click('.logon'); await p.waitForTimeout(150); await p.fill('.logon input[type=text]', cred.u); await p.fill('.logon input[type=password]', cred.p); await p.keyboard.press('Enter'); await p.waitForTimeout(1500); }
    if (app) { await p.evaluate(([d, a]) => SIM_APP.run.surfaces[d].desk.open(a), [dev, app]); await p.waitForTimeout(400); }
  };
  const act = () => p.locator('.win.active:visible').last(); const tx = () => act().innerText(); const clk = async (t, o) => { await act().getByRole('button', { name: t, exact: true }).last().click(o); await p.waitForTimeout(250); };
  const tree = async t => { await p.locator('.win.mmc:visible .tvl', { hasText: new RegExp('^' + t.replace(/[.()]/g, '\\$&') + '$') }).first().click(); await p.waitForTimeout(150); };
  const doAct = async t => { await p.locator('.win.mmc:visible .acti', { hasText: t }).first().click(); await p.waitForTimeout(300); };
  const state = () => p.evaluate(() => ({ st: SIM_APP.run.m.state, k: SIM_APP.run.m.result && SIM_APP.run.m.result.kind, r: SIM_APP.run.m.parts[0].rt.status })); const wds = () => p.evaluate(() => SIM_APP.run.W.dev['SRV-WDS'].win.wds || null);
  const bare = () => p.locator('.barescr'); const btxt = () => bare().innerText(); const has = (re, ms) => p.waitForFunction(s => new RegExp(s, 'i').test((document.querySelector('.barescr') || {}).innerText || ''), re, { timeout: ms || 9000 }).then(() => true, () => false);
  const nodes = () => p.$$eval('.map .node .nm', e => e.map(x => x.textContent)); const act16 = a => p.locator('.barescr [data-act=' + a + ']').click();
  /* démarrage réseau jusqu'à l'écran attendu, puis identifiants du technicien */
  const net = async () => { await p.evaluate(() => SIM_APP.openDev('PC-NEUF', 'main')); await p.waitForTimeout(200); await p.click('.barebar [data-act=pxe]'); if (await has('Press ENTER', 7000)) { await p.keyboard.press('Enter'); return true; } return false; };
  const login = async (u, w) => { await p.fill('.barescr input[data-f=user]', u); await p.fill('.barescr input[data-f=pwd]', w); await act16('login'); await p.waitForTimeout(250); };

  /* ---- 1. campagne et carte */
  if (part(1)) {
  await p.goto(URL); await p.waitForFunction(() => window.SIM_APP); await p.waitForTimeout(300);
  await p.evaluate(() => { const q = SIM.game.profile(); for (let i = 1; i <= 15; i++) q.camp.exams[i] = 80; SIM.game.saveProfile(q); SIM_APP.home(); }); await p.waitForTimeout(300); await p.click('.cnavb[data-tab=camp]');
  await p.click('.cpathx .cnode[data-ch="16"]'); await p.waitForTimeout(200); chk('carte du chapitre : titre, mise en place à faire', /Déployer les postes/.test(await p.innerText('.ccard .ctitle')) && (await p.getAttribute('.ccard [data-setup]', 'data-setup')) === 'todo');
  await p.click('.ccard [data-act=ticket]'); await p.waitForSelector('.chmodal'); await shot('chantier'); const nd = await p.innerText('.chmodal'); chk('écran « chantier » : SRV-WDS et PC-NEUF sont les nouveaux équipements', (await p.$$('.chmodal .chdev')).length === 2 && /SRV-WDS/.test(nd) && /PC-NEUF/.test(nd));

  }
  /* ---- 2. mise en place à la souris */
  if (part(2)) {
  await start('wds_mise_en_place'); await shot('carte'); const nn = await nodes(); chk('carte : SRV-WDS et PC-NEUF, sans SRV-DC3', nn.indexOf('SRV-WDS') >= 0 && nn.indexOf('PC-NEUF') >= 0 && nn.indexOf('SRV-DC3') < 0);
  const box = await p.$$eval('.map .node .ic, .map .node .nm, .map .node .sub', els => els.filter(e => e.textContent || e.className.indexOf('ic') >= 0).map(e => { const q = document.createRange(); q.selectNodeContents(e); const r = e.className.indexOf('ic') >= 0 ? e.getBoundingClientRect() : q.getBoundingClientRect(); return { n: e.closest('.node').querySelector('.nm').textContent, x: r.x, y: r.y, r: r.right, b: r.bottom }; }));
  ['SRV-WDS', 'PC-NEUF'].forEach(n => { const m = box.filter(x => x.n === n); chk('carte : ' + n + ' ne recouvre aucun voisin', m.length === 3 && box.every(o => o.n === n || m.every(q => o.x >= q.r || o.r <= q.x || o.y >= q.b || o.b <= q.y))); });
  await open('SRV-WDS'); await p.waitForTimeout(500); await act().getByText('Ajouter des rôles et des fonctionnalités').first().click(); await p.waitForTimeout(300); await clk('Suivant >'); await act().getByText('Services de déploiement Windows').click(); await shot('roles'); await clk('Suivant >'); await clk('Suivant >'); await clk('Installer'); await p.waitForTimeout(1900); await shot('role-installe'); await clk('Terminer');
  chk('rôle WDS installé par l’assistant', !!(await wds())); await p.evaluate(() => SIM_APP.run.surfaces['SRV-WDS'].desk.open('wds')); await p.waitForTimeout(400); await shot('console-vide'); chk('console : serveur non configuré', /ne sont pas configurés/.test(await tx()));
  await clk('Configurer le serveur…'); await clk('Suivant >'); await clk('Suivant >'); await clk('Suivant >'); chk('C:\\RemoteInstall : avertissement sur le volume système', /volume système/.test(await tx())); await shot('volume'); await clk('Non');
  await act().locator('input.w10in').fill('E:\\RemoteInstall'); await clk('Suivant >'); chk('volume E: refusé', /E:/.test(await act().locator('[data-err]').innerText())); await act().locator('input.w10in').fill('D:\\RemoteInstall'); await clk('Suivant >'); await act().getByText('Répondre à tous les ordinateurs clients').click(); await shot('pxe-reponse'); await clk('Suivant >'); await p.waitForTimeout(1800); await clk('Terminer');
  const c0 = await wds(); chk('serveur configuré : D:\\RemoteInstall, répond à tous', c0.init && c0.remInst === 'D:\\RemoteInstall' && c0.answer === 'All');
  const pickFile = async (dirs, f) => { for (const x of dirs) { await act().locator('.lvr', { hasText: x }).first().dblclick(); await p.waitForTimeout(150); } await act().locator('.lvr', { hasText: f }).first().dblclick(); await p.waitForTimeout(350); };
  await tree('Images de démarrage'); await doAct('Ajouter une image de démarrage'); await pickFile(['Win10_22H2', 'sources'], 'install.wim'); chk('install.wim refusé comme image de démarrage', /démarrage/.test(await act().locator('[data-err]').innerText())); await act().locator('.lvr', { hasText: 'boot.wim' }).first().dblclick(); await p.waitForTimeout(300); await shot('boot-metadonnees'); await clk('Ajouter');
  await tree('Images d’installation'); await doAct('Ajouter une image d’installation'); await act().locator('input.w10in').last().fill('Postes'); await clk('Suivant >'); await act().locator('input.w10in').fill('D:\\Sources\\Win10_22H2\\sources\\install.wim'); await clk('Suivant >'); await act().getByText('Windows 10 Famille').click(); await act().getByText('Windows 10 Éducation').click(); await shot('images'); await clk('Suivant >'); await clk('Suivant >'); await p.waitForTimeout(2000); await clk('Terminer');
  await tree('Postes'); await act().locator('.lvr', { hasText: 'Windows 10 Professionnel' }).dblclick(); await p.waitForTimeout(300); await act().getByText('mode sans assistance').click(); await clk('Sélectionner un fichier…'); await pickFile([], 'ImageUnattend.xml'); await shot('proprietes-image'); await clk('OK'); await shot('console-prete');
  const c1 = await wds(); chk('image Windows 10 Professionnel dans « Postes », fichier de réponses copié sous l’image', c1.boot.length === 1 && c1.groups.length === 1 && c1.groups[0].images.length === 1 && /Images\\Postes\\install\\Unattend\\ImageUnattend\.xml$/.test(c1.groups[0].images[0].unattend));
  chk('sans relais : PXE-E16 à l’écran du poste', !(await net()) && /PXE-E16: No valid offer received/.test(await btxt())); await shot('pxe-e16');
  await p.evaluate(() => { const s = SIM.emu.openIos(SIM_APP.run.env, 'SW-T1', { via: 'console', priv: 15 }); ['configure terminal', 'interface vlan 20', 'ip helper-address 10.10.10.40', 'end'].forEach(l => s.exec(l)); });
  chk('avec le relais : le poste trouve SRV-WDS', await net() && await has('Paramètres régionaux')); await shot('winpe'); await act16('next'); await login('TOULOUSE\\dep-mercier', 'faux'); chk('mauvais mot de passe : refusé, l’écran reste', /incorrect/.test(await btxt())); await shot('connexion');
  await login('TOULOUSE\\dep-mercier', 'Depl0y#Poste'); chk('une seule image proposée', /Windows 10 Professionnel/.test(await btxt()) && (await p.$$('.barescr [data-img]')).length === 1); await p.click('.barescr [data-img]'); await shot('choix-image'); await act16('next'); await act16('next'); await p.waitForTimeout(900); await shot('installation');
  chk('installation terminée : poste dans le domaine', await has('toulouse\\.local', 12000)); await shot('fin'); await p.waitForTimeout(1700); const s1 = await state(); chk('mission close et résolue', s1.st === 'done' && s1.k === 'resolved');

  }
  /* ---- 3. pannes */
  if (part(3)) {
  await start('wds_win11'); await net(); chk('Windows 11 : message exact de Microsoft', await has('client functionality is being partly deprecated')); await shot('win11');
  await start('wds_pilote'); await net(); chk('pilote absent : message du client WDS', await has('WdsClient: An error occurred while obtaining an IP address')); await p.keyboard.press('Shift+F10'); await p.waitForTimeout(300); await p.keyboard.type('ipconfig'); await p.keyboard.press('Enter'); await p.waitForTimeout(500); const ic = await btxt(); chk('Maj+F10, ipconfig : aucune carte', /Configuration IP de Windows/.test(ic) && !/Carte Ethernet/.test(ic)); await shot('majf10');
  await open('SRV-WDS', 'wds'); await tree('Pilotes'); await doAct('Ajouter un package de pilotes'); await act().locator('input.w10in').first().fill('D:\\Pilotes\\RTL8125\\WIN10\\64'); await clk('Aller'); await act().locator('.lvr', { hasText: '.inf' }).dblclick(); await p.waitForTimeout(300); await tree('Images de démarrage'); await doAct('Ajouter des packages de pilotes'); await act().locator('.lvr', { hasText: 'Realtek' }).click(); await shot('pilote'); await clk('Ajouter');
  chk('pilote intégré à la souris : le déploiement repasse', await net() && await has('Paramètres régionaux'));
  await start('wds_jonction'); await p.evaluate(() => SIM_APP.openDev('PC-NEUF', 'main')); chk('poste resté hors du domaine', await has('n’appartient à aucun domaine')); await p.click('.barebar [data-act=f10]'); await p.waitForTimeout(300); await p.keyboard.type('type C:\\Windows\\debug\\NetSetup.LOG'); await p.keyboard.press('Enter'); await p.waitForTimeout(600); chk('NetSetup.LOG lu sur le poste', /NetpDoDomainJoin: status: 0x5(2e|4b)/.test(await btxt())); await shot('netsetup');
  await start('wds_option60'); chk('option 60 : adresse affichée, puis PXE-E16', !(await net()) && /Station IP address is 10\.10\.20\.[\s\S]*PXE-E16/.test(await btxt())); await open('SRV-DC1', 'dhcp'); await p.locator('.win.mmc:visible .tvl', { hasText: '10.10.20.0' }).first().dblclick(); await p.waitForTimeout(200); await tree('Options d’étendue'); await shot('option60'); chk('console DHCP : option 060 visible', /060 PXEClient/.test(await tx())); await doAct('Configurer les options'); await act().locator('.chk', { hasText: '060' }).locator('input').click(); await clk('OK'); chk('option retirée à la souris : le poste démarre', await net());
  await start('wds_catalogue'); await open('SRV-WDS', 'wsim'); await act().getByText('Fichier', { exact: true }).first().click(); await p.waitForTimeout(150); await p.getByText('Sélectionner une image Windows…').click(); await p.waitForTimeout(300); await act().locator('.lvr', { hasText: 'copie-reference' }).dblclick(); await p.waitForTimeout(300); await clk('Oui'); await p.waitForTimeout(2000); await shot('wsim-refus'); chk('WSIM refuse la copie de RemoteInstall', /section ressource/.test(await tx())); await clk('OK');
  await p.evaluate(() => SIM_APP.run.surfaces['SRV-WDS'].desk.open('wds')); await p.waitForTimeout(300); await tree('Postes'); await act().locator('.lvr', { hasText: 'FormaTech' }).click({ button: 'right' }); await p.waitForTimeout(200); await p.getByText('Exporter l’image…', { exact: true }).last().click(); await p.waitForTimeout(300); await act().locator('input.w10in').fill('D:\\WSIM\\reference.wim'); await clk('Enregistrer');
  await p.evaluate(() => SIM_APP.run.surfaces['SRV-WDS'].desk.open('wsim')); await p.waitForTimeout(300); await act().getByText('Fichier', { exact: true }).first().click(); await p.waitForTimeout(150); await p.getByText('Sélectionner une image Windows…').click(); await p.waitForTimeout(300); await act().locator('.lvr', { hasText: /^reference\.wim/ }).dblclick(); await p.waitForTimeout(300); await clk('Oui'); await p.waitForTimeout(2200); await shot('wsim-ok'); const s2 = await state(); chk('image exportée, catalogue créé : mission résolue', s2.st === 'done' && s2.k === 'resolved');
  await start('wds_mains_libres'); await net(); chk('mains libres : le poste s’installe sans rien demander', await has('identifiants et image fournis par le serveur')); await shot('mains-libres'); chk('le compte servi par le fichier est affiché', /adm-deploy/.test(await btxt())); chk('mot de passe jamais affiché à l’écran du poste', !/Dpl0y-Adm/.test(await btxt()));

  }
  /* ---- 4. poste nu : physique */
  if (part(4)) {
  await start('wds_relais'); await p.evaluate(() => SIM_APP.openDev('PC-NEUF', 'rig')); await p.waitForTimeout(500); await shot('physique'); chk('vue physique : prise T-115', /T-115/.test(await p.innerText('.frig')));
  await p.evaluate(() => { const r = SIM_APP.run; r.W.dev['PC-NEUF'].ifaces.Ethernet0.cable.plugged = false; r.env.touch('phys'); r.act('PC-NEUF', 'x', { kind: 'physical', mutates: true }); }); await net(); chk('câble débranché : PXE-E12', /PXE-E12/.test(await btxt()));
  await p.click('.frame:visible .btn:has-text("Poste physique")'); await p.waitForTimeout(300); await p.locator('.frig .rpwr').click(); await p.waitForTimeout(300); chk('poste éteint : écran sans signal, démarrage impossible', await p.evaluate(() => !SIM.net.powered(SIM_APP.run.W.dev['PC-NEUF'])) && await p.$eval('.barebar [data-act=pxe]', e => e.disabled));
  await start('dns_svc'); const o = await nodes(); chk('mission d’origine : ni SRV-WDS ni PC-NEUF', o.indexOf('SRV-WDS') < 0 && o.indexOf('PC-NEUF') < 0);

  }
  /* ---- 5. téléphone : le poste neuf se déploie au doigt */
  /* ---- 6. gestes d'un vrai joueur */
  if (part(6)) {
  const wait = ms => p.waitForTimeout(ms || 250); const row = t => act().locator('.lvr', { hasText: t }).first(); const goTo = async path => { const a = act().locator('input').first(); await a.fill(path); await a.press('Enter'); await wait(); };
  /* plan d'adressage pendant la mise en place : l'état de départ, pas la solution */
  const plan = async id => { await start(id); await p.locator('button', { hasText: /^Adressage$/ }).first().click(); await wait(400); return p.innerText('body'); };
  chk('plan d’adressage : un seul relais pendant la mise en place, les deux dans une panne', /helper-address 10\.10\.10\.10(?!, )/.test(await plan('wds_mise_en_place')) && /helper-address 10\.10\.10\.10, 10\.10\.10\.40/.test(await plan('wds_droits')));
  /* lecture par le réseau depuis PC-01, écriture refusée */
  await start('wds_unattend_lisible'); await p.evaluate(() => SIM_APP.openDev('PC-01', 'main')); await wait(600); await p.evaluate(() => SIM_APP.run.surfaces['PC-01'].desk.open('explorer')); await wait(400); await goTo('\\\\SRV-WDS\\REMINST');
  for (const f of ['Images', 'Postes', 'install', 'Unattend', 'ImageUnattend']) { await row(new RegExp('^' + f)).dblclick(); await wait(); } const ta = act().locator('textarea'); chk('PC-01 : le fichier de réponses se lit par \\\\SRV-WDS\\REMINST', /<Username>adm-deploy</.test(await ta.inputValue())); await shot('lisible');
  await ta.click(); await p.keyboard.type('x'); await p.keyboard.press('Control+s'); await wait(); chk('PC-01 : l’enregistrer est refusé', /pas l’autorisation/.test(await tx())); await clk('OK');
  /* recherche AD au clavier, clic droit sur le résultat */
  await open('SRV-DC1', 'aduc'); await act().getByText('Rechercher…').last().click(); await wait(); await p.keyboard.type('adm-deploy'); await p.keyboard.press('Enter'); await wait(); chk('recherche AD : Entrée lance la recherche', await row('adm-deploy').count() === 1);
  await row('adm-deploy').click({ button: 'right' }); await wait(); chk('recherche AD : clic droit, réinitialiser le mot de passe', await p.getByText(/Réinitialiser le mot de passe/).count() > 0); await p.keyboard.press('Escape');
  /* suppression dans l'Explorateur, volume D: visible, menu Démarrer au clavier */
  await start('wds_mains_libres'); await open('SRV-WDS'); await p.locator('.search:visible').last().click(); await wait(); await p.keyboard.type('explorateur'); await wait(); await p.keyboard.press('Enter'); await wait(400); chk('menu Démarrer : Entrée ouvre le premier résultat, D: est visible', /Données \(D:\)/.test(await tx()));
  await goTo('D:\\RemoteInstall\\WdsClientUnattend'); await row('WDSClientUnattend').click({ button: 'right' }); await wait(); await p.getByText('Supprimer', { exact: true }).last().click(); await wait(); await p.getByRole('button', { name: 'Oui' }).click(); await wait(400); chk('Explorateur : fichier supprimé', await row('WDSClientUnattend').count() === 0 && await p.evaluate(() => !SIM.wds.hasFile(SIM_APP.run.W.dev['SRV-WDS'], 'D:\\RemoteInstall\\WdsClientUnattend\\WDSClientUnattend.xml')));
  /* console WDS : sécurité du groupe, sélecteur de fichier */
  await start('wds_droits'); await open('SRV-WDS', 'wds'); await tree('Postes'); await doAct('Sécurité…'); chk('« Sécurité… » ouvre l’onglet Sécurité', /Noms de groupes ou d’utilisateurs/.test(await tx())); await clk('Annuler');
  await tree('Images de démarrage'); await doAct('Ajouter une image de démarrage'); chk('sélecteur : le curseur est dans « Nom du fichier »', await p.evaluate(() => { const i = document.activeElement; return i.tagName === 'INPUT' && i.value === ''; }));
  await row('Win10_22H2').click(); await clk('Ouvrir'); chk('sélecteur : « Ouvrir » entre dans le dossier sélectionné', await row('sources').count() === 1); await row('sources').dblclick(); await wait(); chk('sélecteur : taille des images', /boot\.wim[\s\S]*\d Ko/.test(await tx())); await clk('Annuler');
  /* PC-NEUF tout au clavier : F12, Entrée, identifiants, image, disque */
  await start('wds_droits'); await p.evaluate(() => { const w = SIM_APP.run.W; SIM.steps['wds.grant'](w, { dev: 'SRV-WDS', group: 'Postes', who: 'TOULOUSE\\GG_Deploiement' }); SIM_APP.openDev('PC-NEUF', 'main'); }); await wait(400); await p.locator('.barescr').click(); await p.keyboard.press('F12'); chk('clavier : F12 démarre sur le réseau', await has('Press ENTER', 9000)); await p.keyboard.press('Enter'); await has('Paramètres régionaux', 9000); await p.keyboard.press('Enter'); await wait();
  await p.keyboard.type('TOULOUSE\\dep-mercier'); await p.keyboard.press('Tab'); await p.keyboard.type('Depl0y#Poste'); await p.keyboard.press('Enter'); chk('clavier : identifiants, puis la liste d’images', await has('Windows 10 Professionnel', 4000)); await wait(); for (let i = 0; i < 4; i++) { await p.keyboard.press('Enter'); await wait(); } chk('clavier : jusqu’au poste installé', await has('Ctrl\\+Alt\\+Suppr|DEP-MERCIER1', 16000)); await shot('clavier');
  }

  if (part(5)) {
  const mc = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }); const q = await mc.newPage(); q.setDefaultTimeout(6000); q.on('pageerror', e => errs.push('PAGEERR ' + e.message));
  const shown = re => q.waitForFunction(s => new RegExp(s, 'i').test((document.querySelector('.barescr') || {}).innerText || ''), re, { timeout: 14000 }).then(() => true, () => false);
  const inside = () => q.evaluate(() => [...document.querySelectorAll('.barescr button, .barescr input, .barescr select, .barebar .btn')].filter(e => e.offsetParent).every(e => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1; }));
  await q.goto(URL + '#legacy'); await q.waitForFunction(() => window.SIM_APP); await q.evaluate(() => SIM_APP.begin({ level: 'confirme', mode: 'free', seed: 'u1', faultId: 'wds_relais' })); await q.waitForTimeout(300);
  await q.locator('.tabs .tab', { hasText: 'Toulouse' }).tap(); await q.waitForTimeout(200); chk('téléphone : PC-NEUF rangé dans la zone « Atelier »', await q.evaluate(() => { const e = [...document.querySelectorAll('.pnode')].find(x => x.querySelector('b').textContent === 'PC-NEUF'); return !!e && e.previousElementSibling.textContent === 'Atelier'; }));
  await q.locator('.pnode b', { hasText: /^PC-NEUF$/ }).tap(); await q.locator('.psheet .btn', { hasText: 'regarder l’écran' }).tap(); await q.waitForTimeout(300); await q.tap('.barebar [data-act=pxe]'); chk('téléphone : PXE-E16 lisible', await shown('PXE-E16') && await inside());
  await q.evaluate(() => { const s = SIM.emu.openIos(SIM_APP.run.env, 'SW-T1', { via: 'console', priv: 15 }); ['configure terminal', 'interface vlan 20', 'ip helper-address 10.10.10.40', 'end'].forEach(l => s.exec(l)); });
  await q.tap('.barebar [data-act=pxe]'); await shown('Press ENTER'); await q.locator('.barescr button', { hasText: 'Entrée' }).tap(); chk('téléphone : Windows PE, boutons dans l’écran', await shown('Paramètres régionaux') && await inside());
  await q.tap('.barescr [data-act=next]'); await q.fill('.barescr input[data-f=user]', 'TOULOUSE\\dep-mercier'); await q.fill('.barescr input[data-f=pwd]', 'Depl0y#Poste'); chk('téléphone : connexion dans l’écran', await inside()); await q.tap('.barescr [data-act=login]'); await q.waitForTimeout(250);
  await q.tap('.barescr [data-img]'); await q.tap('.barescr [data-act=next]'); await q.waitForTimeout(150); chk('téléphone : choix du disque dans l’écran', await inside()); await q.tap('.barescr [data-act=next]'); chk('téléphone : poste dans le domaine', await shown('toulouse\\.local')); await q.waitForTimeout(1700); chk('téléphone : mission close', await q.evaluate(() => SIM_APP.run.m.state === 'done' && SIM_APP.run.m.result.kind === 'resolved')); await mc.close();
  }
  chk('aucune erreur de page', errs.length === 0); if (errs.length) console.log(errs.slice(0, 5));
  await b.close(); console.log(ok ? 'OK chapitre 16' : 'ÉCHEC'); process.exit(ok ? 0 : 1);
})().catch(e => { console.log('EXCEPTION ' + e.message.slice(0, 1500)); process.exit(1); });
