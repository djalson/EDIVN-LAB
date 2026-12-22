/* Téléphone (390×844 puis 844×390, écran tactile) : une colonne, tout atteignable au doigt, saisie d'un clavier virtuel
   (texte composé sans touche annoncée), double appui, appui long, éditeurs, retour à la mise en page large. */
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const errs = []; let ok = true;
  const chk = (n, c, d) => { console.log((c ? '✓ ' : '✗ ') + n + (c || d === undefined ? '' : ' : ' + JSON.stringify(d))); if (!c) ok = false; };
  const url = require('url').pathToFileURL(require('path').join(__dirname, '..', '..', 'dist', 'EDIVN-Lab.html')).href;
  const open = async (w, h) => { const c = await b.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }); const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); }); await p.addInitScript(() => { window.SIM_NO_UNLOAD_PROMPT = 1; window.SIM_NO_EVENTS = 1; }); await p.goto(url); await p.waitForFunction(() => window.SIM_APP); await p.waitForTimeout(400); return p; };
  /* tout élément cliquable visible doit tenir dans l'écran, ou dans un conteneur qui défile */
  const outside = p => p.evaluate(() => { const bad = []; document.querySelectorAll('button, a[href], input, select, textarea, [role=button], [role=tab]').forEach(e => { const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2 || getComputedStyle(e).visibility === 'hidden' || e.classList.contains('tin')) return; if (r.left >= -1 && r.right <= innerWidth + 1) return; let q = e.parentElement; while (q && q !== document.body) { if (/auto|scroll/.test(getComputedStyle(q).overflowX)) return; q = q.parentElement; } bad.push(e.className + ' ' + Math.round(r.left) + '-' + Math.round(r.right)); }); return bad.concat(document.documentElement.scrollWidth > innerWidth ? ['page ' + document.documentElement.scrollWidth] : []); });
  const p = await open(390, 844); const cdp = await p.context().newCDPSession(p);
  const ime = t => cdp.send('Input.insertText', { text: t });                 /* arrive comme un clavier virtuel : évènement input seul, aucune touche */
  const begin = f => p.evaluate(id => { document.querySelectorAll('.overlay').forEach(o => o.remove()); SIM_APP.begin({ level: 1, mode: 'guided', seed: '7', faultId: id }); }, f);
  const dev = (d, w) => p.evaluate(([x, y]) => SIM_APP.openDev(x, y), [d, w || 'main']);
  const term = f => p.evaluate(s => { const t = [...document.querySelectorAll('.term')].filter(x => x.offsetParent).pop(); return s === 'line' ? t.querySelector('.tline').innerText : t.querySelector('.tout').innerText; }, f);
  const key = async n => { await p.locator('.term .kbk[aria-label="' + n + '"]').last().tap(); await p.waitForTimeout(80); };
  const line = async t => { await ime(t); await p.keyboard.press('Enter'); await p.waitForTimeout(350); };

  await p.evaluate(() => SIM_APP.home()); await p.waitForTimeout(300); chk('accueil : rien ne dépasse', !(await outside(p)).length, await outside(p));
  for (let i = 0; i < await p.locator('.cnavb').count(); i++) { await p.locator('.cnavb').nth(i).tap(); await p.waitForTimeout(250); const o = await outside(p); chk('accueil, onglet ' + (i + 1) + ' : rien ne dépasse', !o.length, o); }

  await begin('dhcp_scope_off'); await p.waitForTimeout(400);
  chk('partie : le ticket s’affiche d’abord, sur toute la largeur', await p.evaluate(() => { const r = document.querySelector('.side').getBoundingClientRect(); return r.width === innerWidth && document.querySelector('.tabs .tab.on').textContent === 'Ticket'; }));
  chk('« Clôturer », « Indice » et « Autres outils » dans l’écran', await p.evaluate(() => ['.gclose', '.gmore'].every(s => { const r = document.querySelector(s).getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.height >= 34; })));
  chk('partie : rien ne dépasse', !(await outside(p)).length, await outside(p));
  await p.tap('.gmore'); chk('outils : Abandonner, Identifiants, Adressage', await p.evaluate(() => ['Abandonner', 'Identifiants', 'Adressage'].every(t => document.querySelector('.gtools').innerText.includes(t))) && !(await outside(p)).length);
  await p.locator('.gtools button', { hasText: 'Adressage' }).tap(); await p.waitForTimeout(200); chk('fenêtre du jeu : dans l’écran, menu refermé', await p.evaluate(() => { const r = document.querySelector('.modal').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && !document.querySelector('.gbar.open'); }));
  await p.locator('.modal .actions .btn').first().tap();
  await p.locator('.tabs .tab', { hasText: 'Toulouse' }).tap(); await p.waitForTimeout(150);
  chk('carte : liste des 15 équipements, par zone, avec leurs liaisons', await p.evaluate(() => document.querySelectorAll('.pnode').length === 15 && document.querySelectorAll('.pzone').length >= 5 && /Relié à/.test(document.querySelector('.plist').innerText)));
  await p.locator('.pnode b', { hasText: /^SW-T1$/ }).tap(); await p.waitForTimeout(120); chk('appui sur un équipement : menu en bas d’écran', await p.evaluate(() => { const r = document.querySelector('.psheet .pop').getBoundingClientRect(); return Math.abs(r.bottom - innerHeight) < 2 && r.width === innerWidth; }));
  await p.locator('.psheet .btn', { hasText: 'câble console' }).tap(); await p.waitForTimeout(400);
  chk('console ouverte, menu refermé, barre de touches visible', !(await p.$('.psheet')) && await p.evaluate(() => { const r = document.querySelector('.term .kbar').getBoundingClientRect(); return r.height > 30 && r.bottom <= innerHeight + 1; }));

  /* clavier virtuel : IOS */
  await p.locator('.term').last().tap(); await p.keyboard.press('Enter'); await p.waitForTimeout(400);
  await line('en'); await line(await p.evaluate(() => SIM_APP.run.W.d('SW-T1').enablePwd)); chk('texte composé : « en » exécuté', /#\s*$/.test(await term('line')), await term('line'));
  await ime('sh'); await ime('ow ip inte'); await key('Tabulation'); chk('Tab de la barre : complète la commande', /#show ip interface\s+$/.test(await term('line')), await term('line'));
  await ime('?'); await p.waitForTimeout(100); chk('« ? » du clavier virtuel : aide Cisco, ligne conservée', /brief/.test(await term('out')) && /show ip interface/.test(await term('line')));
  await p.evaluate(() => document.execCommand('delete')); await p.evaluate(() => { for (let i = 0; i < 10; i++) document.execCommand('delete'); }); chk('effacement sans touche annoncée', /show ip\s*$/.test(await term('line')), await term('line'));
  await p.evaluate(() => { for (let i = 0; i < 12; i++) document.execCommand('delete'); }); chk('effacement au-delà du début : sans effet, sans erreur', /#\s*$/.test(await term('line')), await term('line'));
  await cdp.send('Input.imeSetComposition', { text: 'sho', selectionStart: 3, selectionEnd: 3 }); await cdp.send('Input.imeSetComposition', { text: 'show', selectionStart: 4, selectionEnd: 4 }); await cdp.send('Input.insertText', { text: 'show' }); chk('mot en cours de composition : pas de lettres en double', /#show\s*$/.test(await term('line')), await term('line'));
  await ime(' running-config'); await p.keyboard.press('Enter'); await p.waitForTimeout(300); chk('pagination', /--More--/.test(await term('line')));
  await key('Espace'); await ime('q'); await p.waitForTimeout(200); chk('Espace puis « q » : la pagination avance puis s’arrête', /#\s*$/.test(await term('line')), await term('line'));
  await key('Commande précédente'); chk('flèche haut de la barre : historique', /show running-config/.test(await term('line')));
  await key('Ctrl + C'); chk('Ctrl + C de la barre : ligne vidée', /#\s*$/.test(await term('line')));

  /* bureau Windows : double appui, appui long, fenêtres */
  await dev('PC-01'); await p.waitForTimeout(300); const ic = await p.locator('.dicon', { hasText: 'Invite de commandes' }).boundingBox(); const cx = ic.x + ic.width / 2, cy = ic.y + 20;
  await p.touchscreen.tap(cx, cy); await p.waitForTimeout(90); await p.touchscreen.tap(cx, cy); await p.waitForTimeout(500);
  chk('double appui sur une icône : une seule fenêtre, en plein écran', await p.evaluate(() => { const w = SIM_APP.run.surfaces['PC-01'].desk.wm.wins; return w.length === 1 && w[0].maxed; }), await p.evaluate(() => SIM_APP.run.surfaces['PC-01'].desk.wm.wins.length));
  await line('ipconfig'); chk('cmd : ipconfig', /IPv4|DHCP|Carte Ethernet/i.test(await term('out')));
  await ime('echo it’s'); await p.keyboard.press('Enter'); await p.waitForTimeout(200); chk('apostrophe typographique du clavier ramenée au signe simple', /\nit's/.test(await term('out')));
  await p.evaluate(() => SIM_APP.run.surfaces['PC-01'].desk.wm.closeAll());
  await p.evaluate(([x, y]) => { const t = document.elementFromPoint(x, y); const o = { bubbles: true, cancelable: true, touches: [new Touch({ identifier: 1, target: t, clientX: x, clientY: y })] }; t.dispatchEvent(new TouchEvent('touchstart', o)); }, [250, 600]); await p.waitForTimeout(800); await p.evaluate(() => document.querySelector('.desk').dispatchEvent(new TouchEvent('touchend', { bubbles: true }))); chk('appui long sur le bureau : menu contextuel dans l’écran', await p.evaluate(() => { const c = document.querySelector('.ctx'); if (!c) return false; const r = c.getBoundingClientRect(); return r.right <= innerWidth && r.bottom <= innerHeight; }));
  await p.evaluate(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));

  /* consoles d'administration */
  await dev('SRV-DC1'); await p.waitForTimeout(200);
  await p.evaluate(() => { const s = SIM_APP.run.surfaces['SRV-DC1']; const l = document.querySelector('.logon'); if (l && l.offsetParent) l.click(); return !!s; }); await p.waitForTimeout(200);
  const lg = await p.evaluate(() => { const c = (SIM_APP.run.W.d('SRV-DC1').win || {}); return !!c && !!document.querySelector('.logon input[type=password]'); }); chk('ouverture de session : champs dans l’écran', lg && !(await outside(p)).length, await outside(p));

  /* Debian : connexion, nano, vi */
  await dev('SRV-LNX'); await p.waitForTimeout(300); await p.locator('.term').last().tap(); await line('root'); const pw = await p.evaluate(() => SIM_APP.run.W.d('SRV-LNX').pwds.root); await line(pw); await p.waitForTimeout(500);
  chk('Debian : connecté au clavier virtuel', /root@srv-lnx/.test(await term('line')), await term('line'));
  await line('nano /tmp/essai.txt'); await p.waitForTimeout(300); await ime('bonjour'); await p.locator('.nkey', { hasText: 'Write Out' }).tap(); await p.waitForTimeout(150); await p.keyboard.press('Enter'); await p.waitForTimeout(150);
  await p.locator('.nkey', { hasText: 'Exit' }).tap(); await p.waitForTimeout(250); await line('cat /tmp/essai.txt'); chk('nano : raccourcis du pied touchables, fichier enregistré', /\nbonjour/.test(await term('out')));
  await line('nano /tmp/essai.txt'); await p.waitForTimeout(250); await key('Ctrl'); await ime('x'); await p.waitForTimeout(250); chk('Ctrl armé dans la barre, puis lettre : Ctrl + X quitte nano', /root@srv-lnx/.test(await term('line')), await term('line'));
  await line('vi /tmp/essai.txt'); await p.waitForTimeout(250); await ime('A'); await ime(' monde'); await key('Échap'); await p.waitForFunction(() => !/-- INSERT --/.test(document.querySelector('.vi').innerText)); await ime(':wq'); await p.keyboard.press('Enter'); await p.waitForTimeout(300); await line('cat /tmp/essai.txt'); chk('vi : insertion, Échap, :wq', /\nbonjour monde/.test(await term('out')), (await term('out')).slice(-300));
  await p.setViewportSize({ width: 390, height: 844 });

  /* poste physique, baie, imprimante */
  for (const [d, w] of [['PC-01', 'rig'], ['SW-T2', 'rig'], ['PATCH-T', 'patch'], ['IMP-T1', 'main'], ['pfsense-tls', 'main']]) { await dev(d, w); await p.waitForTimeout(200); const o = await outside(p); chk(d + ' (' + w + ') : rien ne dépasse', !o.length, o); }
  await dev('SW-T2', 'rig'); await p.locator('.rpc.plugged').filter({ visible: true }).first().tap(); await p.waitForTimeout(150); chk('port du commutateur : menu dans l’écran', await p.evaluate(() => { const r = document.querySelector('.ctx').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; }));
  await p.evaluate(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));

  /* indice : ramène au ticket, où il s'affiche */
  await p.locator('.gbar .btn', { hasText: 'Indice' }).tap(); await p.waitForTimeout(200); chk('un indice demandé ramène au ticket', await p.evaluate(() => document.querySelector('.main.pticket') && document.querySelectorAll('.hintbox').length === 1 && document.querySelector('.hintbox').offsetParent !== null));
  /* rotation puis écran large */
  await p.setViewportSize({ width: 844, height: 390 }); await p.waitForTimeout(250); chk('téléphone couché : même disposition, rien ne dépasse', await p.evaluate(() => document.documentElement.classList.contains('phone')) && !(await outside(p)).length, await outside(p));
  await p.setViewportSize({ width: 1024, height: 768 }); await p.waitForTimeout(250); chk('tablette couchée : deux colonnes, carte revenue', await p.evaluate(() => !document.documentElement.classList.contains('phone') && Math.abs(document.querySelector('.side').getBoundingClientRect().right - document.querySelector('.view').getBoundingClientRect().left) < 2 && !document.querySelector('.gmore').offsetParent && !!document.querySelector('.map .node') && !document.querySelector('.pnode') && ![...document.querySelectorAll('.tabs .tab')].some(t => t.textContent === 'Ticket')) && !(await outside(p)).length, await outside(p));
  await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(250);
  /* la panne réparée au doigt, dans la vraie console : appui long sur l'étendue, « Activer », puis bail renouvelé et ticket clos */
  await dev('SRV-DC1'); await p.waitForTimeout(300); await p.evaluate(() => { const l = document.querySelector('.logon'); if (l && !document.querySelector('.logon input')) l.click(); }); await p.waitForTimeout(200);
  const [who, sec] = await p.evaluate(() => { const c = SIM.CREDS.find(x => /Domaine/.test(x.scope)); return [c.who, c.secret]; });
  await p.fill('.logon input[type=text]', who); await p.fill('.logon input[type=password]', sec); await p.keyboard.press('Enter'); await p.waitForFunction(() => { const s = SIM_APP.run.surfaces['SRV-DC1']; return s.desk && !document.querySelector('.logon input'); }, null, { timeout: 8000 });
  await p.waitForTimeout(1200); await p.evaluate(() => { const d = SIM_APP.run.surfaces['SRV-DC1'].desk; d.wm.closeAll(); d.open('dhcp'); }); await p.waitForTimeout(400);
  chk('console DHCP debout : arbre au-dessus, contenu dessous, sur toute la largeur', await p.evaluate(() => { const l = document.querySelector('.mmcleft').getBoundingClientRect(), m = document.querySelector('.mmcmid').getBoundingClientRect(); return l.width > 370 && m.width > 370 && m.top >= l.bottom - 1; }));
  const hold = async t => { const bx = await p.locator(t).first().boundingBox(); const x = bx.x + Math.min(120, bx.width / 2), y = bx.y + bx.height / 2; await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); await p.waitForTimeout(900); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await p.waitForTimeout(150); };
  await hold('.tvr:has-text("Étendue")'); const menus = await p.locator('.ctx').count(); chk('appui long sur l’étendue : un seul menu, encore ouvert après le relâcher', menus === 1, menus);
  await p.locator('.ctxi', { hasText: /^Activer/ }).first().tap(); await p.waitForTimeout(300); chk('étendue activée au doigt', await p.evaluate(() => SIM_APP.run.W.d('SRV-DC1').win.dhcp.scopes.every(s => s.active !== false && s.state !== 'inactive')));
  await dev('PC-01'); await p.evaluate(() => SIM_APP.run.surfaces['PC-01'].desk.open('cmd', undefined, { elevated: true })); await p.waitForTimeout(300); await line('ipconfig /renew'); await p.waitForTimeout(1500); chk('bail obtenu depuis PC-01', /10\.10\.20\.\d+/.test(await term('out')), (await term('out')).slice(-200));
  /* la fiche d'intervention, répondue au doigt */
  await p.waitForSelector('.frep .fopt', { timeout: 15000 }).catch(() => {}); await p.waitForTimeout(400); chk('panne réparée : la fiche s’ouvre et rien ne dépasse', !!(await p.$('.frep')) && !(await outside(p)).length, await outside(p));
  for (let i = 0; i < 6 && await p.locator('.fq.cur .fopt').count() && await p.locator('.fgo').isDisabled(); i++) { await p.locator('.fq.cur .fopt').first().tap(); await p.waitForTimeout(120); }
  chk('fiche : bouton de clôture dans l’écran', await p.evaluate(() => { const b = document.querySelector('.fgo'), r = b.getBoundingClientRect(); return !b.disabled && r.bottom <= innerHeight && r.right <= innerWidth; })); await p.locator('.fgo').tap(); await p.waitForTimeout(700); chk('débrief : rien ne dépasse', !!(await p.$('.screen')) && !(await outside(p)).length, await outside(p));
  /* interface web du pare-feu : menus et formulaires dans la largeur */
  await p.evaluate(() => { document.querySelectorAll('.overlay').forEach(o => o.remove()); SIM_APP.begin({ level: 1, mode: 'free', seed: '4', faultId: 'phys_mon' }); }); await dev('PC-ADM'); await p.evaluate(() => SIM_APP.run.surfaces['PC-ADM'].desk.open('browser', 'https://10.10.0.1/')); await p.waitForTimeout(900);
  if (await p.$('.bwarn')) { await p.tap('.bwarn button:has-text("Paramètres avancés")'); await p.tap('.bwarn a:has-text("Continuer")'); await p.waitForTimeout(700); }
  await p.fill('.pfw-login input[type=text]', 'admin'); await p.fill('.pfw-login input[type=password]', 'pfSense#2026'); await p.tap('.pfw-login button'); await p.waitForTimeout(800);
  await p.tap('.pfw-mi:has-text("Firewall")'); await p.waitForTimeout(100); chk('pare-feu : menu déroulé dans l’écran', await p.evaluate(() => { const r = document.querySelector('.pfw-mi.open .pfw-dd').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.width > 300; }));
  await p.tap('.pfw-mi.open .pfw-dd a:has-text("Rules")'); await p.waitForTimeout(700); chk('pare-feu : règles, la page ne déborde pas', await p.evaluate(() => { const m = document.querySelector('.pfw-main'); return /Rules/.test(m.innerText) && m.scrollWidth <= m.clientWidth + 1; }) && !(await outside(p)).length, await outside(p));
  /* contrat « Sans plan » et campagne : la liste respecte le périmètre */
  await p.evaluate(() => { document.querySelectorAll('.overlay').forEach(o => o.remove()); SIM_APP.home(); }); await p.waitForTimeout(300);
  const small = await open(320, 640); await small.evaluate(() => SIM_APP.begin({ level: 1, mode: 'free', seed: '3' })); await small.waitForTimeout(400); chk('petit téléphone (320 px) : rien ne dépasse', !(await outside(small)).length, await outside(small));
  chk('aucune erreur', !errs.length, errs.slice(0, 5));
  await b.close(); console.log(ok ? 'OK' : 'ÉCHEC'); process.exit(ok ? 0 : 1);
})();
