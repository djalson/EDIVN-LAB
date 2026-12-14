/* Écran d'entrée 3D + bandeau d'accueil : pas d'entrée pour un navigateur piloté / #legacy / #sans-entree, entrée forcée par #entree,
   calques, écrans projetés (matrix3d), bascule carte plate, clavier, sortie vers l'accueil (une seule fois par session), reduced-motion,
   images indisponibles, coût de la boucle d'animation, pause onglet caché, bandeau de l'accueil et chats cachés. Chromium via Playwright (PW_CHROME pour un autre exécutable). */
const { chromium } = require('playwright');
const URL0 = require('url').pathToFileURL(require('path').join(__dirname, '..', '..', 'dist', 'EDIVN-Lab.html')).href;
(async () => {
  const b = await chromium.launch(); const errs = []; let ok = true; const chk = (n, c) => { console.log((c ? '✓ ' : '✗ ') + n); if (!c) ok = false; };
  const open = async (hash, o) => {
    o = o || {}; const ctx = await b.newContext({ viewport: { width: o.w || 1440, height: o.h || 900 }, reducedMotion: o.reduce ? 'reduce' : 'no-preference' });
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    if (o.human !== false) await p.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => false }));
    if (o.noDecode) await p.addInitScript(() => { Image.prototype.decode = () => Promise.reject(new Error('x')); });
    await p.goto(URL0 + (hash || '')); return { ctx, p };
  };
  /* 1. pas d'entrée : navigateur piloté, #legacy, #sans-entree */
  let s = await open('', { human: false }); await s.p.waitForFunction(() => window.SIM_APP); chk('navigateur piloté (webdriver) : accueil direct, pas d’entrée', !!(await s.p.$('.screen.home')) && !(await s.p.$('.en-root'))); await s.ctx.close();
  s = await open('#legacy'); await s.p.waitForFunction(() => window.SIM_APP); chk('#legacy : accueil direct', !!(await s.p.$('.screen.home')) && !(await s.p.$('.en-root'))); await s.ctx.close();
  s = await open('#sans-entree'); await s.p.waitForFunction(() => window.SIM_APP); chk('#sans-entree : accueil direct', !!(await s.p.$('.screen.home')) && !(await s.p.$('.en-root'))); await s.ctx.close();
  /* 2. entrée à 1440x900 */
  s = await open(''); let p = s.p; await p.waitForFunction(() => window.SIM_APP); chk('entrée affichée avant l’accueil', !!(await p.$('.en-root')) && !(await p.$('.screen.home')));
  chk('bouton « Entrer » : vrai <button>, focalisé au chargement', await p.evaluate(() => document.activeElement && document.activeElement.tagName === 'BUTTON' && /Entrer/.test(document.activeElement.textContent)));
  await p.waitForSelector('.en-pic', { timeout: 8000 }); await p.waitForTimeout(400);
  chk('calques : 5 groupes de parallaxe, fond, bureau, avatar (corps, tête, 4 avant-bras), avant-plan', await p.evaluate(() => document.querySelectorAll('.en-grp:not(.en-fill)').length === 4 && document.querySelectorAll('.en-img').length >= 9));
  chk('écrans en HTML plaqués par matrix3d (principal + secondaire)', await p.evaluate(() => [...document.querySelectorAll('.en-scr')].every(e => /^matrix3d\(/.test(e.style.transform)) && document.querySelectorAll('.en-scr').length === 2));
  chk('textes : accroche, sous-titre, 3 repères, pied de page, tutoriel', await p.evaluate(() => { const t = document.querySelector('.en-card').innerText + document.querySelector('.en-foot').innerText; return /Le ticket est flou, la panne est réelle\./.test(t) && /À toi de la trouver\./.test(t) && /Simulateur de pannes d’infrastructure pour la formation TSSR/.test(t) && /187 pannes de base, dont 157 se combinent aux niveaux avancés/.test(t) && /11 chapitres de campagne/.test(t) && /sans installation/.test(t) && /Projet personnel conçu pendant une formation TSSR option cybersécurité/.test(t) && /Revoir le tutoriel/.test(t); }));
  chk('1440x900 : texte principal lisible sur l’écran 3D (≥ 10 px), carte plate masquée, barre des trois repères visible', await p.evaluate(() => document.querySelector('.en-root').classList.contains('en-mapped') && SIM.ui.entry.minTextPx >= 10 && getComputedStyle(document.querySelector('.en-card')).display === 'none' && getComputedStyle(document.querySelector('.en-bar3')).display !== 'none' && document.querySelectorAll('.en-bar3 li').length === 3 && /187 pannes de base, dont 157 se combinent aux niveaux avancés/.test(document.querySelector('.en-bar3').innerText)));
  chk('écran projeté : bouton et lien atteints par elementFromPoint à travers la matrix3d', await p.evaluate(() => ['.en-scr-main .en-go', '.en-scr-main .en-tour'].every(sel => { const e = document.querySelector(sel), r = e.getBoundingClientRect(), t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!t && e.contains(t) && r.width > 40 && r.height > 12; })));
  chk('page projetée : titre ≥ 44 px, corps ≥ 13 px, bouton ≥ 40 px de haut (repère virtuel 640x360)', await p.evaluate(() => { const px = (sel, prop) => parseFloat(getComputedStyle(document.querySelector(sel))[prop]); const sizes = ['.en-scr-main .en-hook', '.en-scr-main .en-sub', '.en-scr-main .en-tour', '.en-scr-main .en-bar', '.en-scr-main .en-wbody', '.en-scr-main .en-line'].map(s => px(s, 'fontSize')); return px('.en-scr-main .en-stitle', 'fontSize') >= 44 && sizes.every(v => v >= 13) && px('.en-scr-main .en-go', 'height') >= 40 && document.querySelector('.en-scr-main').offsetWidth === 640 && document.querySelector('.en-scr-main').offsetHeight === 360; }));
  chk('pas de défilement horizontal', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.body.scrollWidth <= innerWidth));
  await p.mouse.move(100, 100); await p.waitForTimeout(700); const t1 = await p.evaluate(() => document.querySelector('.en-grp').style.transform); await p.mouse.move(1300, 800); await p.waitForTimeout(900); const t2 = await p.evaluate(() => document.querySelector('.en-grp').style.transform);
  chk('parallaxe : le fond bouge avec la souris', t1 !== t2 && /translate3d/.test(t2));
  const typed = []; for (let i = 0; i < 14; i++) { typed.push(await p.evaluate(() => document.querySelector('.en-typed').textContent)); await p.waitForTimeout(350); }
  chk('terminal : tape des commandes (ping, ipconfig /all, nslookup) puis les efface, aucune sortie', typed.some(x => x.length > 0) && typed.some(x => x === '') && typed.every(x => /^(p|pi|pin|ping|ping .*|i.*|ipconfig.*|n.*|nslookup.*)?$/.test(x)) && !(await p.evaluate(() => /Reply|Réponse|TTL|Adresse IPv4/.test(document.querySelector('.en-scr-main').innerText))));
  const st = await p.evaluate(() => ({ n: SIM.ui.entry.stats.n, avg: SIM.ui.entry.stats.avg })); console.log('  boucle : ' + st.n + ' images, coût moyen ' + st.avg.toFixed(2) + ' ms');
  chk('boucle d’animation < 4 ms par image', st.n > 30 && st.avg < 4);
  await p.evaluate(() => { Object.defineProperty(document, 'hidden', { get: () => true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }); await p.waitForTimeout(150); const n0 = await p.evaluate(() => SIM.ui.entry.stats.n); await p.waitForTimeout(500); const n1 = await p.evaluate(() => SIM.ui.entry.stats.n);
  chk('onglet caché : la boucle est en pause', n1 - n0 <= 1);
  await p.evaluate(() => { Object.defineProperty(document, 'hidden', { get: () => false, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }); await p.waitForTimeout(300);
  chk('onglet de nouveau visible : la boucle reprend', (await p.evaluate(() => SIM.ui.entry.stats.n)) > n1 + 3);
  await p.keyboard.press('Tab'); chk('clavier : Tab atteint « Revoir le tutoriel » avec un focus visible', await p.evaluate(() => document.activeElement.classList.contains('en-tour') && document.activeElement.matches(':focus-visible')));
  await p.keyboard.press('Shift+Tab'); await p.keyboard.press('Enter'); await p.waitForTimeout(700);
  chk('Entrée au clavier : entrée retirée, accueil affiché', !(await p.$('.en-root')) && !!(await p.$('.screen.home')));
  chk('accueil : bandeau 3D (canvas), titre, mascotte, nom du technicien, thème', !!(await p.$('.hband.hb3 canvas')) && !!(await p.$('.hhero h1')) && !!(await p.$('.hcat')) && !!(await p.$('.hname')) && !!(await p.$('.hthemetop')));
  await p.evaluate(() => SIM_APP.home()); await p.waitForTimeout(300); chk('retour à l’accueil : l’entrée ne revient pas', !(await p.$('.en-root')));
  await p.reload(); await p.waitForFunction(() => window.SIM_APP); await p.waitForTimeout(300); chk('rechargement dans la session : pas de seconde entrée', !(await p.$('.en-root')) && !!(await p.$('.screen.home')));
  /* bandeau de l'accueil et chats cachés */
  await p.waitForSelector('.hb3-on', { timeout: 8000 });
  chk('bandeau : 2 chats cachés cliquables sur le bandeau + 2 sur le faux plancher, compteur', (await p.$$('.hband .hcatg')).length === 2 && (await p.$$('.hfloor .hcatg')).length === 2 && /Chats cachés : 0\/4/.test(await p.innerText('.hcount')));
  await p.click('.hband .hcatg >> nth=0', { force: true }); await p.waitForTimeout(200);
  chk('chat du bandeau : trouvé, compteur 1/4, mémorisé (cats)', /Chats cachés : 1\/4/.test(await p.innerText('.hcount')) && await p.evaluate(() => (SIM.game.store.get('cats') || []).length === 1));
  chk('bandeau : pas de défilement horizontal', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await s.ctx.close();
  /* 3. tutoriel depuis l'entrée */
  s = await open(''); p = s.p; await p.waitForSelector('.en-pic'); await p.click('.en-scr-main .en-tour'); await p.waitForTimeout(1500);
  chk('« Revoir le tutoriel » : lance le tutoriel, entrée retirée', !!(await p.$('.tcard')) && !(await p.$('.en-root'))); await s.ctx.close();
  /* 4. 2560x1440 : texte projeté sur l'écran 3D, bouton cliquable dans la perspective */
  s = await open('', { w: 2560, h: 1440 }); p = s.p; await p.waitForSelector('.en-pic'); await p.waitForTimeout(300);
  chk('2560x1440 : texte lisible sur l’écran 3D (≥ 11 px), carte plate masquée', await p.evaluate(() => document.querySelector('.en-root').classList.contains('en-mapped') && SIM.ui.entry.minTextPx >= 11 && getComputedStyle(document.querySelector('.en-card')).display === 'none'));
  await p.click('.en-scr-main .en-go'); await p.waitForTimeout(700); chk('bouton projeté sur l’écran : cliquable, mène à l’accueil', !!(await p.$('.screen.home'))); await s.ctx.close();
  /* 5. mobile portrait, sans défilement, avatar (tête et épaules) visible au-dessus de la carte */
  for (const [w, hh] of [[390, 844], [412, 915], [360, 640]]) {
    s = await open('', { w, h: hh }); p = s.p; await p.waitForSelector('.en-pic'); await p.waitForTimeout(300);
    chk(w + 'x' + hh + ' : portrait, carte plate dans l’écran, sans défilement', await p.evaluate(() => { const r = document.querySelector('.en-card').getBoundingClientRect(), f = document.querySelector('.en-foot').getBoundingClientRect(); return document.querySelector('.en-root').classList.contains('en-portrait') && r.top > 120 && r.bottom <= innerHeight && f.bottom <= innerHeight && document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight; }));
    chk(w + 'x' + hh + ' : tête et épaules de l’avatar entièrement visibles, au-dessus de la carte', await p.evaluate(() => { const st = document.querySelector('.en-stage').style.transform.match(/translate\(([-\d.]+)px,\s*([-\d.]+)px\) scale\(([\d.]+)\)/), ox = +st[1], oy = +st[2], k = +st[3], hd = SIM.ui.ENTRY.manifest.avatar.head.pivot, ct = document.querySelector('.en-card').getBoundingClientRect().top; const X = hd[0] * k + ox, Y = hd[1] * k + oy; /* pivot de la tête = base du cou ; la tête s'étend ~150 px de trame au-dessus, les épaules ~100 px de chaque côté */ return X - 100 * k > 0 && X + 100 * k < innerWidth && Y - 150 * k > 0 && Y + 60 * k < ct; }));
    await s.ctx.close();
  }
  /* 5 bis. paysage bas : avatar à gauche, carte à droite, sans chevauchement */
  s = await open('', { w: 844, h: 390 }); p = s.p; await p.waitForSelector('.en-pic'); await p.waitForTimeout(300);
  chk('844x390 : carte à droite, tête de l’avatar à gauche de la carte, sans défilement', await p.evaluate(() => { const st = document.querySelector('.en-stage').style.transform.match(/translate\(([-\d.]+)px,\s*([-\d.]+)px\) scale\(([\d.]+)\)/), ox = +st[1], k = +st[3], hd = SIM.ui.ENTRY.manifest.avatar.head.pivot, c = document.querySelector('.en-card').getBoundingClientRect(); return document.querySelector('.en-root').classList.contains('en-short') && hd[0] * k + ox + 90 * k < c.left && c.right <= innerWidth && c.bottom <= innerHeight && document.documentElement.scrollHeight <= innerHeight; })); await s.ctx.close();
  /* 5 ter. bascule : écran projeté dès 1366x768 et 1280x720, carte plate sur un petit écran (800x600) */
  for (const [w, hh, want] of [[1366, 768, true], [1280, 720, true], [1920, 1080, true], [800, 600, false]]) {
    s = await open('', { w, h: hh }); p = s.p; await p.waitForSelector('.en-pic'); await p.waitForTimeout(200);
    chk(w + 'x' + hh + ' : ' + (want ? 'écran projeté' : 'carte plate') + ', bouton « Entrer » focalisé', await p.evaluate(wt => document.querySelector('.en-root').classList.contains('en-mapped') === wt && document.activeElement.classList.contains('en-go') && !!document.activeElement.closest(wt ? '.en-scr-main' : '.en-card') && (wt || document.querySelector('.en-scr-main').inert === true), want));
    await s.ctx.close();
  }
  /* 6. reduced-motion : scène figée, pas de parallaxe ni de boucle */
  s = await open('', { reduce: true }); p = s.p; await p.waitForSelector('.en-pic'); await p.mouse.move(1000, 700); await p.waitForTimeout(600);
  chk('prefers-reduced-motion : aucune boucle, aucune parallaxe, LED et vapeur sans animation', await p.evaluate(() => SIM.ui.entry.stats.n === 0 && !document.querySelector('.en-grp').style.transform && getComputedStyle(document.querySelector('.en-led')).animationName === 'none')); await s.ctx.close();
  /* 7. images indisponibles : la carte plate reste utilisable */
  s = await open('', { noDecode: true }); p = s.p; await p.waitForSelector('.en-nopic'); chk('images en échec : carte plate visible et bouton utilisable', await p.evaluate(() => getComputedStyle(document.querySelector('.en-card')).display !== 'none' && document.querySelector('.en-go').offsetWidth > 0));
  await p.click('.en-card .en-go'); await p.waitForTimeout(600); chk('… et mène à l’accueil (bandeau de repli pixel-art)', !!(await p.$('.screen.home')) && !!(await p.$('.hband svg'))); await s.ctx.close();
  /* 8. homographie : les quatre coins du rectangle tombent sur le quadrilatère */
  s = await open('#legacy', { human: false }); p = s.p; await p.waitForFunction(() => window.SIM_APP);
  chk('quadToMatrix3d : coins du rectangle envoyés sur le quadrilatère (< 0,01 px)', await p.evaluate(() => { const q = [[1073.5, 353.5], [1457.7, 353.4], [1451.9, 568.3], [1072.2, 568]], m = SIM.ui.entry.quadToMatrix3d(q, 520, 292.5); const a = m.slice(9, -1).split(',').map(Number); const ap = (x, y) => { const w = a[3] * x + a[7] * y + a[15]; return [(a[0] * x + a[4] * y + a[12]) / w, (a[1] * x + a[5] * y + a[13]) / w]; }; return [[0, 0], [520, 0], [520, 292.5], [0, 292.5]].every((c, i) => { const r = ap(c[0], c[1]); return Math.hypot(r[0] - q[i][0], r[1] - q[i][1]) < 0.01; }); }));
  await s.ctx.close();
  console.log(errs.join('\n') || 'no errors'); await b.close(); console.log(ok && !errs.length ? 'OK' : 'ÉCHEC'); process.exit(ok && !errs.length ? 0 : 1);
})();
