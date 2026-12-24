/* Chapitre 15 par l'interface (docs/CHANTIERS.md) : la mise en place ENTIÈRE est jouée à la souris et au clavier, sans commande de construction.
   1. campagne : le chapitre 15 est annoncé dans le parcours Sécurisation, verrouillé tant que le chapitre précédent n'est pas réussi ;
   2. SRV-DC1 : GPMC (audit avancé, option de priorité, taille du journal, GPO-WEF-Sources), groupe des lecteurs de journaux dans ADUC ;
   3. SRV-FIC : Observateur d'événements › Abonnements (service configuré à la première ouverture, abonnement créé, état d'exécution) ;
   4. redémarrage, compte de test créé puis supprimé, lecture dans Événements transférés : la mission se clôt ;
   5. monde sain : aucune entrée d'audit dans l'éditeur de GPO, pas d'abonnement.
   EDIVN_SHOTS=<dossier> : enregistre des captures. */
const { chromium } = require('playwright'); const path = require('path');
const URL = require('url').pathToFileURL(path.join(__dirname, '..', '..', 'dist', 'EDIVN-Lab.html')).href;
const IDS = '1102,4625,4720,4724,4726-4730,4732,4740,4756,4771', ROOT = 'DC=toulouse,DC=local', DDCP = 'Default Domain Controllers Policy';
const SECU = 'computer|Stratégies/Paramètres Windows/Paramètres de sécurité/', ADV = SECU + 'Configuration avancée de la stratégie d’audit/Stratégies d’audit/';
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }); const p = await ctx.newPage(); p.setDefaultTimeout(15000); const errs = [];
  const watch = q => { q.on('pageerror', e => errs.push('PAGEERR ' + e.message)); q.on('console', m => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text()); }); }; watch(p);
  let ok = true; const chk = (n, c) => { console.log((c ? '✓ ' : '✗ ') + n); if (!c) ok = false; };
  let ns = 0; const shot = async n => { if (process.env.EDIVN_SHOTS) await p.screenshot({ path: path.join(process.env.EDIVN_SHOTS, String(++ns).padStart(2, '0') + '-' + n + '.png') }); };
  const wait = ms => p.waitForTimeout(ms);

  /* ---- 1. campagne */
  await p.goto(URL); await p.waitForFunction(() => window.SIM_APP); await wait(300);
  await p.evaluate(() => { const q = SIM.game.profile(); for (let i = 1; i <= 11; i++) q.camp.exams[i] = 80; SIM.game.saveProfile(q); SIM_APP.home(); }); await wait(300); await p.click('.cnavb[data-tab=camp]');
  const node = p.locator('.cpathx .cnode', { hasText: 'Voir et prouver' });
  chk('chapitre 15 annoncé dans le parcours Sécurisation, verrouillé derrière le précédent', await node.count() === 1 && await node.isDisabled());
  await p.evaluate(() => { const q = SIM.game.profile(); SIM.camp.ext().filter(c => c.n < 15).forEach(c => { q.camp.exams[c.n] = 80; }); SIM.game.saveProfile(q); SIM_APP.home(); }); await wait(300); await p.click('.cnavb[data-tab=camp]');
  chk('chapitre précédent réussi : le chapitre 15 s’ouvre', await node.isEnabled()); await node.click(); await wait(200);
  chk('carte du chapitre : mise en place à faire, examen fermé', /sécurisation · chapitre 15/i.test(await p.textContent('.ccard .ckick')) && /Mise en place/.test(await p.innerText('.ccard .cgo')) && await p.$eval('.ccard [data-act=exam]', e => e.disabled));
  await p.click('.ccard [data-act=ticket]'); await p.waitForSelector('.chmodal'); await p.click('.chmodal .btn.primary'); await p.waitForFunction(() => SIM_APP.run && SIM_APP.run.m); await wait(500);
  chk('ticket complet : cahier des charges et critère de clôture, sans commande de construction', /GPO-WEF-Sources/.test(await p.innerText('.ticket')) && /deux événements/.test(await p.innerText('.ticket .verif')) && !/wecutil|auditpol|gpupdate/.test(await p.innerText('.ticket .verif')));
  chk('l’adresse du collecteur ne sort pas du panneau du ticket', await p.$eval('.ticket', e => e.scrollWidth <= e.clientWidth + 1));

  /* ---- outils */
  await p.evaluate(() => { window.D = d => SIM_APP.run.surfaces[d].desk; window.topMmc = d => D(d).wm.wins.filter(w => w.mmc && !w.closed).pop(); });
  const logon = async dev => {
    await p.evaluate(d => SIM_APP.openDev(d, 'main'), dev); await p.waitForFunction(d => !!D(d) || [...document.querySelectorAll('.logon')].some(x => x.offsetParent), dev); const l = p.locator('.logon:visible'); await wait(500); if (!await l.count()) return;
    await l.first().click(); await wait(200); const pw = await p.evaluate(() => SIM_APP.run.W.dev['SRV-DC1'].win.ad.users.find(u => u.sam === 'Administrateur').pwd);
    await l.locator('input[type=text]').fill('TOULOUSE\\Administrateur'); await l.locator('input[type=password]').fill(pw); await p.keyboard.press('Enter'); await p.waitForFunction(d => !!D(d), dev); await wait(600);
  };
  const win = () => p.locator('.win.active:visible').last();
  const tree = async (dev, key) => { await p.evaluate(([d, k]) => topMmc(d).mmc.tree.select(k, true), [dev, key]); await wait(150); };
  const open = async (dev, app) => { await p.evaluate(([d, a]) => { D(d).open(a); }, [dev, app]); await wait(350); };
  const btn = async t => { await win().locator('.w10btn', { hasText: new RegExp('^' + t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$') }).click(); await wait(150); };
  const box = t => win().locator('label.chk', { hasText: t }).locator('input');
  const editGpo = async name => { await win().locator('.lvr', { hasText: name }).click({ button: 'right' }); await p.locator('text=Modifier…').last().click(); await wait(300); };
  const entry = async (key, label) => { await tree('SRV-DC1', key); await win().locator('.lvr', { hasText: label }).first().dblclick(); await wait(200); };
  const okN = () => p.evaluate(() => { SIM_APP.run.check(); return SIM_APP.run.m.parts[0].rt.probes.filter(x => x.ok).length; });

  /* ---- 2. contrôleur : GPO */
  await logon('SRV-DC1'); await open('SRV-DC1', 'gpmc'); await tree('SRV-DC1', 'c:OU=Domain Controllers,' + ROOT); await editGpo(DDCP);
  for (const [cat, name] of [['Gestion du compte', 'Auditer la gestion des comptes d’utilisateur'], ['Gestion du compte', 'Auditer la gestion des groupes de sécurité'], ['Ouvrir/fermer la session', 'Auditer l’ouverture de session'], ['Connexion de compte', 'Auditer le service d’authentification Kerberos'], ['Changement de stratégie', 'Auditer la modification de la stratégie d’audit']]) {
    await entry(ADV + cat, name); await box('Configurer les événements').check(); await box('Succès').check(); await box('Échec').check(); await btn('OK');
  }
  await tree('SRV-DC1', ADV + 'Gestion du compte'); await shot('audit-avance');
  chk('audit avancé : la valeur se lit dans la liste', (await win().locator('.lvr', { hasText: 'Succès et échec' }).count()) === 2);
  await entry(SECU + 'Stratégies locales/Options de sécurité', 'Audit : force les paramètres'); await box('Définir ce paramètre').check(); await btn('OK');
  chk('option de priorité : ni Activé ni Désactivé choisi → la boîte le demande', /Choisissez Activé ou Désactivé/.test(await win().innerText())); await box('Activé').first().check(); await btn('OK');
  await entry(SECU + 'Journal des événements', 'Taille maximale du journal de sécurité'); await box('Définir ce paramètre').check(); await win().locator('input[type=text]').fill('9999999'); await btn('OK');
  chk('taille du journal : une valeur hors bornes est refusée', /entre 64 et 4194240/.test(await win().innerText())); await win().locator('input[type=text]').fill('4 194 240'); await btn('OK');
  /* le champ reste grisé tant que « Définir » n'est pas coché ; les dossiers intermédiaires se parcourent sans erreur */
  await entry(SECU + 'Journal des événements', 'Taille maximale du journal de sécurité'); await box('Définir ce paramètre').uncheck(); chk('« Définir » décoché : la valeur est grisée', await win().locator('input[type=text]').isDisabled()); await p.keyboard.press('Escape'); await wait(150);
  chk('Échap annule la boîte sans rien changer', await p.evaluate(() => topMmc('SRV-DC1').children.length === 0) && /4194240 kilo-octets/.test(await win().innerText()));
  for (const k of ['computer', 'computer|Stratégies', 'computer|Stratégies/Paramètres Windows']) await tree('SRV-DC1', k); chk('éditeur de GPO : un dossier intermédiaire liste ses sous-dossiers', /Paramètres de sécurité/.test(await win().innerText())); await tree('SRV-DC1', SECU + 'Journal des événements');
  chk('taille du journal affichée en kilo-octets', /4194240 kilo-octets/.test(await win().innerText())); await shot('taille-journal');
  await p.evaluate(() => topMmc('SRV-DC1').close(true)); await wait(150);
  /* GPO-WEF-Sources : créée et liée depuis l'OU */
  await p.evaluate(() => { const w = topMmc('SRV-DC1'); w.mmc.tree.select('c:OU=Domain Controllers,DC=toulouse,DC=local', true); }); await win().locator('text=Créer un objet GPO dans ce domaine').first().click(); await wait(200);
  await win().locator('input[type=text]').fill('GPO-WEF-Sources'); await btn('OK'); await editGpo('GPO-WEF-Sources');
  await entry('computer|Stratégies/Modèles d’administration/Composants Windows/Transfert d’événements', 'Gestionnaire d’abonnements cible'); await box('Activé').check(); await btn('Afficher…');
  await wait(100); await p.keyboard.type('Server=http://srv-fic.toulouse.local:5985/wsman/SubscriptionManager/WEC,Refresh=60'); await p.keyboard.press('Enter'); await wait(200); await shot('gestionnaire-abonnements');
  chk('saisie au clavier, Entrée valide, et le clavier revient à la boîte parente', /Afficher/.test(await p.evaluate(() => document.activeElement.textContent))); await btn('OK');
  chk('Gestionnaire d’abonnements cible : Activé', /Activé/.test(await win().locator('.lvr', { hasText: 'Gestionnaire d’abonnements' }).innerText()));
  await p.evaluate(() => topMmc('SRV-DC1').close(true)); await wait(150);
  await tree('SRV-DC1', 'g:GPO5'); await win().locator('.ttab', { hasText: 'Paramètres' }).click(); await wait(150);
  chk('rapport de la GPO : valeurs lisibles, pas de code interne', /Succès et échec/.test(await win().innerText()) && !/audit\.adv|\bSF\b/.test(await win().innerText())); await shot('rapport-gpo');
  /* groupe des lecteurs de journaux */
  await open('SRV-DC1', 'aduc'); await tree('SRV-DC1', 'CN=Builtin,' + ROOT); await win().locator('.lvr', { hasText: 'Lecteurs des journaux' }).dblclick(); await wait(200); await win().locator('.ttab', { hasText: 'Membres' }).click(); await btn('Ajouter…');
  await win().locator('textarea').fill('service r'); await btn('OK'); await wait(150); chk('ADUC : SERVICE RÉSEAU affiché avec son autorité', /SERVICE RÉSEAU\s+—\s+AUTORITE NT/.test(await win().innerText())); await shot('lecteurs-journaux'); await btn('OK');

  /* ---- 3. collecteur */
  await logon('SRV-FIC'); await open('SRV-FIC', 'eventvwr'); await tree('SRV-FIC', 'subs');
  chk('première ouverture des abonnements : le service doit être configuré', /Collecteur d’événements de Windows/.test(await win().innerText())); await btn('Oui'); await wait(300);
  chk('service Wecsvc démarré, en démarrage automatique différé', await p.evaluate(() => { const s = SIM_APP.run.W.dev['SRV-FIC'].win.svc.Wecsvc; return s.state === 'running' && s.start === 'auto-delayed'; }));
  await p.evaluate(() => { const w = topMmc('SRV-FIC'); w.focus && w.focus(); }); await win().locator('text=Créer un abonnement…').first().click(); await wait(250);
  await btn('OK'); chk('abonnement sans nom refusé', /Entrez un nom/.test(await win().innerText()));
  await win().locator('input[type=text]').first().fill('WEF-DC-Securite'); await btn('OK'); chk('abonnement sans ordinateur source refusé', /au moins un groupe/.test(await win().innerText()));
  await btn('Sélectionner des groupes d’ordinateurs…'); await btn('Ajouter des ordinateurs du domaine…'); 
  await win().locator('textarea').fill('zzz'); await btn('OK'); chk('nom inconnu : refusé', /Aucun objet nommé/.test(await win().innerText())); await btn('OK'); await win().locator('textarea').fill('controleurs'); await btn('OK'); await wait(150);
  chk('sélecteur d’objets : le début du nom suffit, sans accent', /Contrôleurs de domaine/.test(await win().innerText())); await btn('Ajouter des ordinateurs du domaine…'); await win().locator('textarea').fill('srv-'); await btn('OK'); await wait(150);
  chk('plusieurs objets possibles : la liste est proposée', /Noms multiples trouvés/.test(await win().innerText()) && /SRV-DC1/.test(await win().innerText())); await btn('Annuler'); await btn('Annuler'); await btn('OK');
  await btn('Sélectionner des événements…'); await win().locator('input[type=text]').fill(IDS); await btn('OK'); await btn('Avancé…'); await box('Minimiser la latence').check(); await btn('OK');
  chk('résumé de l’abonnement : groupe, ID et latence', /TOULOUSE\\Contrôleurs de domaine/.test(await win().innerText()) && /4727, 4728, 4729, 4730/.test(await win().innerText()) && /Minimiser la latence/.test(await win().innerText())); await shot('abonnement'); await btn('OK');
  chk('abonnement listé, actif, sans source pour l’instant', /WEF-DC-Securite/.test(await win().innerText()) && await p.evaluate(() => SIM_APP.run.W.dev['SRV-FIC'].win.wec.subs[0].ids.length === 13));

  /* ---- 4. application, redémarrage, preuve */
  const term = async (dev, line) => { await p.evaluate(([d, l]) => { const W = SIM_APP.run.W; const s = SIM.emu.openWinShell(SIM_APP.run.env, d, { elevated: true, user: 'Administrateur' }); s.exec('powershell').push.exec(l); }, [dev, line]); await wait(100); };
  await term('SRV-DC1', 'gpupdate /force'); const before = await okN(); await term('SRV-DC1', 'Restart-Computer'); const after = await okN();
  chk('avant le redémarrage du contrôleur il manque un objectif (droit de lecture) ; après, les neuf sont atteints : ' + before + ' puis ' + after, before === 8 && after === 9);
  chk('construction faite, mission pas close : il reste le cahier de tests', await p.evaluate(() => SIM_APP.run.m.state === 'running' && SIM_APP.run.m.parts[0].rt.status === 'fixed'));
  await logon('SRV-DC1'); await open('SRV-DC1', 'aduc'); await tree('SRV-DC1', 'CN=Users,' + ROOT);
  await p.evaluate(() => { const r = SIM_APP.run, A = r.W.dev['SRV-DC1'].win.ad; A.users.push({ sam: 'test.audit', name: 'test.audit', ou: 'CN=Users,DC=toulouse,DC=local', enabled: true, pwd: 'Test-Audit#1' }); r.env.touch('aduser'); topMmc('SRV-DC1').mmc.refresh(); }); await wait(200);
  await win().locator('.lvr', { hasText: 'test.audit' }).click({ button: 'right' }); await p.locator('text=Supprimer').last().click(); await wait(200); await btn('Oui'); await wait(200);
  await p.evaluate(() => { SIM.sched.advance(SIM_APP.run.W, 31); SIM_APP.run.W.touch('tick'); });
  await p.evaluate(() => SIM_APP.openDev('SRV-FIC', 'main')); await wait(400); await tree('SRV-FIC', 'subs'); await win().locator('.lvr', { hasText: 'WEF-DC-Securite' }).click(); await win().locator('text=État d’exécution').first().click(); await wait(200);
  chk('état d’exécution : une source, active', /1 Total, 1 Actif/.test(await win().innerText()) && /srv-dc1\.toulouse\.local\] - Actif/.test(await win().innerText())); await shot('etat-execution'); await btn('Fermer');
  await tree('SRV-FIC', 'Forwarded'); await wait(300); await shot('evenements-transferes');
  chk('Événements transférés : colonne Ordinateur, création et suppression du compte de test', await p.evaluate(() => { const t = document.querySelector('.win.mmc.active') || document.body; return /srv-dc1\.toulouse\.local/.test(t.innerText) && /4720/.test(t.innerText) && /4726/.test(t.innerText); }));
  chk('Événements transférés : le plus récent en tête, même dans la même seconde', await p.evaluate(() => { const t = (document.querySelector('.win.mmc.active') || document.body).innerText; return t.indexOf('4726') >= 0 && t.indexOf('4726') < t.indexOf('4720'); }));
  await wait(600); await p.evaluate(() => SIM_APP.run.check());
  chk('les deux événements lus sur le collecteur : mission close, résolue, 100/100', await p.evaluate(() => { const m = SIM_APP.run.m; return m.state === 'done' && m.result.kind === 'resolved' && m.result.total === 100; }));

  /* ---- 5. monde sain */
  const p2 = await ctx.newPage(); watch(p2); await p2.goto(URL + '#legacy'); await p2.waitForFunction(() => window.SIM_APP);
  await p2.evaluate(() => SIM_APP.begin({ level: 'confirme', mode: 'free', seed: 'u1', faultId: 'gpo_compte' }));
  chk('hors du chapitre : aucune entrée d’audit dans l’éditeur de GPO, gestionnaire d’audit absent', await p2.evaluate(() => { const W = SIM_APP.run.W; return SIM.ui.audit.gpoEntries(W).length === 0 && !SIM.audit.on(W) && !W.dev['SRV-DC1'].win.svc.WinRM; }));

  chk('aucune erreur de page', errs.length === 0); if (errs.length) console.log(errs.slice(0, 5));
  await b.close(); console.log(ok ? 'OK chapitre 15' : 'ÉCHEC'); process.exit(ok ? 0 : 1);
})().catch(e => { console.log('✗ ' + e.message); process.exit(1); });
