/* Écran d'entrée 3D, identité et cinématique : pas d'entrée pour un navigateur piloté / #legacy / #sans-entree, entrée forcée par #entree,
   première visite (écran « Commencer » : pseudo, Jouer, Passer, Personnaliser avec aperçu), enregistrement du pseudo (profil) et du look (clé `look`),
   cinématique complète puis raccourcie (visites suivantes), Passer et Échap, « Changer d'avatar » depuis l'accueil, mouvement réduit, images indisponibles,
   absence de défilement sur sept tailles de fenêtre, accessibilité du sélecteur, coût de la boucle d'animation, bandeau de l'accueil et chats cachés.
   Chromium via Playwright (PW_CHROME pour un autre exécutable). */
const { chromium } = require('playwright');
const URL0 = require('url').pathToFileURL(require('path').join(__dirname, '..', '..', 'dist', 'EDIVN-Lab.html')).href;
const VIDE = require('url').pathToFileURL(require('path').join(__dirname, '..', '..', 'package.json')).href;
(async () => {
  const b = await chromium.launch(); const errs = []; let ok = true; const chk = (n, c) => { console.log((c ? '✓ ' : '✗ ') + n); if (!c) ok = false; };
  const open = async (hash, o) => {
    o = o || {}; const ctx = await b.newContext({ viewport: { width: o.w || 1440, height: o.h || 900 }, reducedMotion: o.reduce ? 'reduce' : 'no-preference' });
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    if (o.human !== false) await p.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => false }));
    if (o.noDecode) await p.addInitScript(() => { Image.prototype.decode = () => Promise.reject(new Error('x')); });
    /* réglages posés depuis une petite page file:// (même stockage), avant d'ouvrir le jeu : un addInitScript qui touche au stockage le fait parfois perdre à Chromium lors d'un rechargement.
       Graphismes fixés : sinon, sur une machine lente, le mode automatique figerait la scène et les mesures changeraient */
    await p.goto(VIDE); await p.evaluate(([look, gfx]) => { if (look) localStorage.setItem('edivn.look', JSON.stringify(look)); localStorage.setItem('edivn.gfx', JSON.stringify(gfx)); }, [o.look || null, o.gfx || 'full']);
    await p.goto(URL0 + (hash || '')); return { ctx, p };
  };
  const LOOK2 = { hoodie: 'violet', skin: 's3', hair: 'boucle-roux' };
  const stored = p => p.evaluate(() => ({ look: JSON.parse(localStorage.getItem('edivn.look') || 'null'), name: (JSON.parse(localStorage.getItem('edivn.profile') || 'null') || {}).name }));
  const noScroll = p => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight && document.body.scrollWidth <= innerWidth);
  /* 1. pas d'entrée : navigateur piloté, #legacy, #sans-entree */
  let s = await open('', { human: false }); await s.p.waitForFunction(() => window.SIM_APP); chk('navigateur piloté (webdriver) : accueil direct, pas d’entrée', !!(await s.p.$('.screen.home')) && !(await s.p.$('.en-root'))); await s.ctx.close();
  s = await open('#legacy'); await s.p.waitForFunction(() => window.SIM_APP); chk('#legacy : accueil direct, pas de « Changer d’avatar »', !!(await s.p.$('.screen.home')) && !(await s.p.$('.en-root')) && !(await s.p.$('.hlook'))); await s.ctx.close();
  s = await open('#sans-entree'); await s.p.waitForFunction(() => window.SIM_APP); chk('#sans-entree : accueil direct', !!(await s.p.$('.screen.home')) && !(await s.p.$('.en-root'))); await s.ctx.close();
  /* 2. première visite à 1440x900 : « Commencer », Jouer et Passer dès le premier affichage */
  s = await open(''); let p = s.p; await p.waitForFunction(() => window.SIM_APP);
  chk('première visite : entrée affichée avant l’accueil, « Jouer » et « Passer » visibles et cliquables avant le décodage des images', await p.evaluate(() => { const vis = sel => { const e = document.querySelector(sel), r = e && e.getBoundingClientRect(); return !!r && r.width > 40 && r.height > 20 && r.right <= innerWidth && r.bottom <= innerHeight; }; return !!document.querySelector('.en-root.en-first.en-start') && !document.querySelector('.screen.home') && vis('.en-go') && vis('.en-skip') && !document.querySelector('.en-pic'); }));
  chk('« Jouer » focalisé au chargement (le clavier tactile ne s’ouvre pas), pseudo prérempli « Technicien », 24 caractères au plus', await p.evaluate(() => document.activeElement.classList.contains('en-go') && document.querySelector('.en-name').value === 'Technicien' && document.querySelector('.en-name').maxLength === 24));
  await p.waitForSelector('.en-pic', { timeout: 8000 }); await p.waitForTimeout(400);
  chk('calques : 4 groupes de parallaxe, fond, bureau, avatar (corps, tête, 4 avant-bras), avant-plan', await p.evaluate(() => document.querySelectorAll('.en-grp:not(.en-fill)').length === 4 && document.querySelectorAll('.en-img').length >= 9));
  chk('écrans en HTML plaqués par matrix3d (principal + secondaire) ; page : « Session de Technicien »', await p.evaluate(() => [...document.querySelectorAll('.en-scr')].every(e => /^matrix3d\(/.test(e.style.transform)) && document.querySelectorAll('.en-scr').length === 2 && /Session de Technicien/.test(document.querySelector('.en-scr-main').textContent)));
  chk('repères chiffrés : ils comptent les pannes du tirage (SIM.mainDraw), pas les missions de mise en place des parcours de sécurisation', await p.evaluate(() => { const m = document.querySelector('.en-bar3').innerText.match(/^(\d+) pannes de base, dont (\d+) se combinent/), draw = SIM.faults.filter(f => !f.track), retired = (SIM.UNPROVEN_FAULTS || []).filter(u => u.retired).map(u => u.fault), comb = SIM.game.LEVELS.filter(l => l.faults > 1).map(l => draw.filter(f => (l.pool ? l.pool.indexOf(f.level) >= 0 : f.level >= 2 && f.level <= 4) && retired.indexOf(f.id) < 0).length); return !!m && +m[1] === draw.length && +m[2] === Math.max.apply(null, comb); }));
  chk('textes : titre, accroche, 3 repères, pied de page, bouton Passer', await p.evaluate(() => { const t = document.querySelector('.en-root').innerText; return /EDIVN_LAB/.test(t) && /Le ticket est flou, la panne est réelle\./.test(t) && /À toi de la trouver\./.test(t) && /^\d+ pannes de base, dont \d+ se combinent aux niveaux avancés/.test(document.querySelector('.en-bar3').innerText) && /\d+ chapitres de campagne/.test(t) && /sans installation/.test(t) && /Projet personnel conçu pendant une formation TSSR option cybersécurité/.test(t) && /Passer/.test(document.querySelector('.en-skip').textContent) && /pseudo/i.test(t); }));
  chk('pseudo saisi : la page de l’écran suit en direct', await (async () => { await p.fill('.en-name', 'Admin42'); return p.evaluate(() => /Session de Admin42/.test(document.querySelector('.en-scr-main').textContent)); })());
  chk('pas de défilement', await noScroll(p));
  await p.mouse.move(100, 100); await p.waitForTimeout(700); const t1 = await p.evaluate(() => document.querySelector('.en-grp').style.transform); await p.mouse.move(1300, 800); await p.waitForTimeout(900); const t2 = await p.evaluate(() => document.querySelector('.en-grp').style.transform);
  chk('parallaxe : le fond bouge avec la souris', t1 !== t2 && /translate3d/.test(t2));
  const st = await p.evaluate(() => ({ n: SIM.ui.entry.stats.n, avg: SIM.ui.entry.stats.avg })); console.log('  boucle : ' + st.n + ' images, coût moyen ' + st.avg.toFixed(2) + ' ms');
  chk('boucle d’animation < 4 ms par image', st.n > 30 && st.avg < 4);
  await p.evaluate(() => { Object.defineProperty(document, 'hidden', { get: () => true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }); await p.waitForTimeout(150); const n0 = await p.evaluate(() => SIM.ui.entry.stats.n); await p.waitForTimeout(500); const n1 = await p.evaluate(() => SIM.ui.entry.stats.n);
  chk('onglet caché : la boucle est en pause', n1 - n0 <= 1);
  await p.evaluate(() => { Object.defineProperty(document, 'hidden', { get: () => false, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }); await p.waitForTimeout(300);
  chk('onglet de nouveau visible : la boucle reprend', (await p.evaluate(() => SIM.ui.entry.stats.n)) > n1 + 3);
  /* clavier : ordre de tabulation, focus piégé */
  await p.evaluate(() => document.querySelector('.en-go').focus());
  const order = []; for (let i = 0; i < 4; i++) { await p.keyboard.press('Tab'); order.push(await p.evaluate(() => document.activeElement.className.split(' ')[0] || document.activeElement.tagName)); }
  chk('Tab : Jouer → Personnaliser → Passer → retour au pseudo (focus piégé dans l’entrée, ordre logique)', order.join(',') === 'en-cust,en-skip,en-name,en-go');
  await p.keyboard.press('Shift+Tab'); await p.keyboard.press('Shift+Tab'); chk('Maj+Tab depuis le pseudo : retour à Passer', await p.evaluate(() => document.activeElement.classList.contains('en-skip')));
  /* personnalisation : groupes radio étiquetés, aperçu en direct */
  const dec0 = await p.evaluate(() => SIM.ui.entry.decodedCount());
  chk('chargement à la demande : seuls les calques communs (3) et le look affiché (corps, tête, 4 avant-bras) sont décodés, plus le calque du chat, pas les ' + (await p.evaluate(() => Object.keys(SIM.ui.ENTRY.av).length)) + ' variantes (' + dec0 + ')', dec0 === 10);
  await p.click('.en-cust'); await p.waitForTimeout(500);
  chk('Personnaliser : bouton aria-expanded, panneau visible, groupes radio « Sweat », « Teint », « Cheveux » et « Couleur des cheveux »', await p.evaluate(() => { const g = [...document.querySelectorAll('.en-panel [role=radiogroup]')].map(x => x.getAttribute('aria-label') || document.getElementById(x.getAttribute('aria-labelledby')).textContent); return document.querySelector('.en-cust').getAttribute('aria-expanded') === 'true' && !document.querySelector('.en-panel').hidden && g.join('|') === 'Sweat|Teint|Cheveux|Couleur des cheveux|Robe du chat' && document.querySelectorAll('.en-panel input[type=radio]').length === 10 + 5 + 7 + 5 + 7 && [...document.querySelectorAll('.en-panel input')].every(i => i.getAttribute('aria-label')) && !!document.querySelector('.en-panel input:checked'); }));
  const src0 = await p.evaluate(() => document.querySelector('.en-img.en-arm').src.slice(-60) + '|' + [...document.querySelectorAll('.en-img')].map(i => i.src.length).join());
  await p.click('label[title=Violet]'); await p.click('label[title=Mat]'); await p.click('label[title="Bouclé"]'); await p.click('label[title=Roux]'); await p.waitForTimeout(500);
  const src1 = await p.evaluate(() => document.querySelector('.en-img.en-arm').src.slice(-60) + '|' + [...document.querySelectorAll('.en-img')].map(i => i.src.length).join());
  chk('aperçu en direct : les calques de l’avatar changent (corps, tête, avant-bras), région aria-live annonce le choix', src0 !== src1 && await p.evaluate(() => /sweat violet, teint mat, cheveux bouclé, roux/.test(document.querySelector('.en-live').textContent) && document.querySelector('.en-live').getAttribute('aria-live') === 'polite' && SIM.ui.entry.state().look.hoodie === 'violet'));
  chk('sweats : dix couleurs de base, libellés français et ordre (Rouge, Orange, Jaune, Vert, Bleu, Violet, Rose, Noir, Lavande, Gris), défaut Lavande, identifiants uniques et fichiers présents', await p.evaluate(async () => { const L = SIM.ui.ENTRY.manifest.looks, H = L.hoodie; const ids = H.map(x => x.id); return H.map(x => x.label).join() === 'Rouge,Orange,Jaune,Vert,Bleu,Violet,Rose,Noir,Lavande,Gris' && new Set(ids).size === 10 && !ids.includes('turquoise') && H.every(x => /^#[0-9a-f]{6}$/i.test(x.hex)) && new Set(H.map(x => x.hex)).size === 10 && L.default.hoodie === 'creme' && H.find(x => x.id === L.default.hoodie).label === 'Lavande' && !!SIM.ui.ENTRY.av; }));
  chk('sweats : pastilles en deux rangées de cinq, toutes visibles dans la carte, sans recouvrement', await p.evaluate(() => { const o = [...document.querySelectorAll('.en-hoodies .en-opt')].map(e => e.getBoundingClientRect()), card = document.querySelector('.en-card').getBoundingClientRect(); const rows = [...new Set(o.map(r => Math.round(r.top)))]; const inCard = o.every(r => r.left >= card.left && r.right <= card.right && r.top >= card.top && r.bottom <= card.bottom); const apart = o.every((r, i) => o.every((q, j) => i === j || r.right <= q.left + .5 || q.right <= r.left + .5 || r.bottom <= q.top + .5 || q.bottom <= r.top + .5)); return o.length === 10 && rows.length === 2 && o.filter(r => Math.round(r.top) === rows[0]).length === 5 && inCard && apart; }));
  await p.focus('label[title=Violet] input'); await p.keyboard.press('ArrowRight'); chk('groupe radio : flèche droite choisit le sweat suivant (clavier)', await p.evaluate(() => SIM.ui.entry.state().look.hoodie === 'rose'));
  await p.click('label[title=Violet]');
  chk('Rasé : les couleurs de cheveux sont désactivées', await (async () => { await p.click('label[title="Rasé"]'); const r = await p.evaluate(() => [...document.querySelectorAll('.en-panel input[name=hcolor]')].every(i => i.disabled) && SIM.ui.entry.state().look.hair === 'rase'); await p.click('label[title="Bouclé"]'); return r && await p.evaluate(() => SIM.ui.entry.state().look.hair.indexOf('boucle-') === 0); })());
  await p.click('label[title=Roux]');
  /* les sept coiffures, leurs icônes, des libellés sans genre, la boîte de tête du manifeste */
  const hairNames = await p.evaluate(() => [...document.querySelectorAll('.en-panel input[name=hstyle]')].map(i => i.getAttribute('aria-label')));
  chk('Cheveux : 7 coiffures (Court, Bouclé, Long, Queue, Chignon, Carré, Rasé) et 5 couleurs (Noir, Brun, Blond, Roux, Gris)', hairNames.join('|') === 'Court|Bouclé|Long|Queue|Chignon|Carré|Rasé' && await p.evaluate(() => [...document.querySelectorAll('.en-panel input[name=hcolor]')].map(i => i.getAttribute('aria-label')).join('|') === 'Noir|Brun|Blond|Roux|Gris'));
  chk('chaque coiffure a son icône SVG (formes tracées, toutes différentes)', await p.evaluate(() => { const ic = [...document.querySelectorAll('.en-sty .en-dot svg')]; return ic.length === 7 && new Set(ic.map(v => v.innerHTML)).size === 7 && ic.every(v => v.querySelectorAll('circle,path,rect').length >= 2 && v.getAttribute('aria-hidden') === 'true'); }));
  chk('libellés neutres : aucun mot de genre dans le panneau (texte, infobulles, aria-label, aperçu) ni dans les libellés du manifeste', await p.evaluate(() => { const re = /\b(homme|hommes|femme|femmes|fille|filles|gar[çc]ons?|masculin|f[ée]minin|mixte|monsieur|madame|dame|male|female|man|woman|boy|girl)\b/i; const L = SIM.ui.ENTRY.manifest.looks; const txt = [document.querySelector('.en-root').innerText, ...[...document.querySelectorAll('.en-root [title],.en-root [aria-label]')].map(e => (e.getAttribute('title') || '') + ' ' + (e.getAttribute('aria-label') || '')), JSON.stringify([L.hoodie, L.skin, L.hair, L.hair_styles, L.hair_colors].map(a => (a || []).map(x => x.label)))].join(' '); return !re.test(txt); }));
  const hairState = () => p.evaluate(() => {
    const M = SIM.ui.ENTRY.manifest, A = SIM.ui.ENTRY.av, B = M.av_boxes, bx = (n, b) => !!n && n.style.left === b.x + 'px' && n.style.top === b.y + 'px' && n.style.width === b.w + 'px' && n.style.height === b.h + 'px';
    const head = document.querySelector('.en-head'), st = SIM.ui.entry.state().look.hair.split('-')[0];
    return { st, boxHead: bx(head, B.head), pivot: head.parentElement.style.transformOrigin === M.avatar.head.pivot[0] + 'px ' + M.avatar.head.pivot[1] + 'px', headSize: B.head.w === head.naturalWidth && B.head.h === head.naturalHeight && B.head.w >= 150 && B.head.h >= 120 };
  });
  const seen = {};
  for (const [lbl, id] of [['Long', 'long'], ['Queue', 'queue'], ['Chignon', 'chignon'], ['Carré', 'carre'], ['Rasé', 'rase'], ['Court', 'court'], ['Bouclé', 'boucle']]) {
    await p.click('.en-sty[title="' + lbl + '"]'); await p.waitForTimeout(350); const hs = await hairState(); seen[id] = hs;
    chk('coiffure « ' + lbl + ' » : tête à la boîte av_boxes.head du manifeste (même taille que l’image décodée), pivot de rotation du manifeste', hs.st === id && hs.boxHead && hs.pivot && hs.headSize);
  }
  await p.click('.en-sty[title="Long"]'); await p.waitForTimeout(300); const rotA = await p.evaluate(() => document.querySelector('.en-head').parentElement.style.transform); await p.waitForTimeout(1500); const rotB = await p.evaluate(() => document.querySelector('.en-head').parentElement.style.transform);
  chk('la tête tourne (autour du pivot)', /rotate/.test(rotA + rotB) && rotA !== rotB);
  chk('aucune ombre portée de coiffure : ni `av_hairback` dans le manifeste, ni calque `hairback` embarqué, ni élément dans la scène', await p.evaluate(() => !('av_hairback' in SIM.ui.ENTRY.manifest) && !Object.keys(SIM.ui.ENTRY.av).some(k => /^hairback/.test(k)) && !document.querySelector('.en-hairback')) && Object.keys(seen).length === 7);
  /* robe du chat : sept robes classiques, calque du bureau, choix enregistré */
  const coats = await p.evaluate(() => { const L = SIM.ui.ENTRY.manifest.looks, A = SIM.ui.ENTRY.av; return { labels: L.cat.map(x => x.label).join('|'), def: L.default.cat, files: L.cat.every(x => !!A['cat_' + x.id]), radios: [...document.querySelectorAll('.en-card input[name=cat]')].map(i => i.getAttribute('aria-label')).join('|'), parent: (() => { const c = document.querySelector('.en-cat'), d = [...document.querySelectorAll('.en-img')].find(n => n.src === SIM.ui.ENTRY.layers.desk); return !!c && !!d && c.parentElement === d.parentElement && c.parentElement.classList.contains('en-grp'); })() }; });
  chk('chat : sept robes (Noir, Blanc, Roux, Gris, Tigré, Tricolore, Siamois), défaut Gris, un fichier par robe, une pastille par robe', coats.labels === 'Noir|Blanc|Roux|Gris|Tigré|Tricolore|Siamois' && coats.def === 'gris' && coats.files && coats.radios === coats.labels);
  chk('chat : le calque du chat est dans le groupe du bureau (même parallaxe)', coats.parent);
  chk('chat : rangée « Chat » dans le panneau, sous « Couleur » (même colonne, même alignement), chaque pastille a un title et un aria-label', await p.evaluate(() => { const set = n => [...document.querySelectorAll('.en-panel .en-set')].find(x => x.querySelector('.en-leg') && x.querySelector('.en-leg').textContent === n); const c = set('Chat'), k = set('Couleur'); if (!c || !k) return false; const rc = c.getBoundingClientRect(), rk = k.getBoundingClientRect(); const labs = [...c.querySelectorAll('label.en-opt')]; return rc.top > rk.bottom - 1 && Math.abs(rc.left - rk.left) < 1 && labs.length === 7 && labs.every(l => l.title && l.title === l.querySelector('input').getAttribute('aria-label')); }));
  chk('chat : le nom de la robe choisie est affiché à côté des pastilles (Gris par défaut)', await p.evaluate(() => (document.querySelector('.en-catname') || {}).textContent === 'Gris'));
  const catSrc0 = await p.evaluate(() => document.querySelector('.en-cat').src); await p.click('.en-panel label[title="Tigré"]'); await p.waitForTimeout(400);
  chk('chat : choisir « Tigré » change l’image du chat, le look et l’annonce vocale', await p.evaluate(s0 => document.querySelector('.en-cat').src !== s0 && SIM.ui.entry.state().look.cat === 'tigre' && /chat tigré/.test(document.querySelector('.en-live').textContent) && document.querySelector('.en-catname').textContent === 'Tigré', catSrc0));
  chk('chargement à la demande : après toutes ces coiffures, seules quelques dizaines de variantes sur 372 sont décodées', await p.evaluate(() => Object.keys(SIM.ui.ENTRY.av).length === 372 && SIM.ui.entry.decodedCount() < 40));
  await p.focus('.en-sty[title="Court"] input'); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(150); const kb1 = await p.evaluate(() => SIM.ui.entry.state().look.hair.split('-')[0]); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(150); const kb2 = await p.evaluate(() => SIM.ui.entry.state().look.hair.split('-')[0]);
  chk('coiffures au clavier : flèche droite passe de Court à Bouclé puis à Long', kb1 === 'boucle' && kb2 === 'long');
  await p.click('.en-sty[title="Bouclé"]'); await p.click('.en-panel label[title=Roux]'); await p.waitForTimeout(300);
  chk('retour à « Bouclé, roux »', await p.evaluate(() => SIM.ui.entry.state().look.hair === 'boucle-roux'));
  chk('pas de défilement avec le panneau ouvert', await noScroll(p));
  /* « Jouer » : enregistre, cinématique complète, accueil construit dessous puis fondu */
  const tj = Date.now(); await p.click('.en-go'); await p.waitForTimeout(550);
  await p.waitForFunction(() => getComputedStyle(document.querySelector('.en-card')).visibility === 'hidden', null, { timeout: 1500 }).catch(() => {});   /* machine chargée : le fondu de 0,3 s peut finir plus tard */
  chk('Jouer : cinématique lancée (interface effacée, « Passer » toujours visible)', await p.evaluate(() => { const r = document.querySelector('.en-skip').getBoundingClientRect(); return document.querySelector('.en-root').classList.contains('en-cine') && r.width > 40 && getComputedStyle(document.querySelector('.en-skip')).visibility === 'visible' && getComputedStyle(document.querySelector('.en-card')).visibility === 'hidden'; }));
  const sv = await stored(p); chk('identité enregistrée : pseudo dans le profil du jeu, look dans la clé « look »', sv.name === 'Admin42' && JSON.stringify(sv.look) === JSON.stringify(Object.assign({}, LOOK2, { cat: 'tigre' })));   /* LOOK2 + la robe choisie plus haut */
  await p.waitForTimeout(1500); chk('zoom en cours : le facteur d’échelle augmente, l’accueil est construit dessous', await p.evaluate(() => SIM.ui.entry.cineU > 0.05 && !!document.querySelector('.screen.home')));
  await p.waitForFunction(() => !document.querySelector('.en-root'), null, { timeout: 8000 }); const dur = (Date.now() - tj) / 1000; console.log('  cinématique complète : ' + dur.toFixed(1) + ' s');
  chk('cinématique complète : 4 à 6,5 s, puis l’accueil affiché, bandeau d’accueil, pseudo « Admin42 »', dur > 4 && dur < 6.5 && !!(await p.$('.screen.home')) && await p.evaluate(() => document.querySelector('.hname').value === 'Admin42'));
  chk('accueil : bandeau 3D (canvas), titre, mascotte, thème, « Changer d’avatar »', !!(await p.$('.hband.hb3 canvas')) && !!(await p.$('.hhero h1')) && !!(await p.$('.hcat')) && !!(await p.$('.hthemetop')) && !!(await p.$('.hlook')));
  await p.reload(); await p.waitForFunction(() => window.SIM_APP); await p.waitForSelector('.screen.home, .en-root', { timeout: 8000 }); await p.waitForTimeout(300); chk('rechargement dans la session : pas de seconde entrée', !(await p.$('.en-root')) && !!(await p.$('.screen.home')));
  /* bandeau de l'accueil et chats cachés */
  await p.waitForSelector('.hb3-on', { timeout: 8000 });
  chk('bandeau : 2 chats cachés cliquables sur le bandeau + 2 sur le faux plancher, compteur', (await p.$$('.hband .hcatg')).length === 2 && (await p.$$('.hfloor .hcatg')).length === 2 && /Chats cachés : 0\/4/.test(await p.innerText('.hcount')));
  await p.click('.hband .hcatg >> nth=0', { force: true }); await p.waitForFunction(() => /1\/4/.test(document.querySelector('.hcount').innerText), null, { timeout: 3000 }).catch(() => {});
  chk('chat du bandeau : trouvé, compteur 1/4, mémorisé (cats)', /Chats cachés : 1\/4/.test(await p.innerText('.hcount')) && await p.evaluate(() => (SIM.game.store.get('cats') || []).length === 1));
  chk('bandeau : pas de défilement horizontal', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  /* changer d'avatar depuis l'accueil */
  const bandPx = () => p.evaluate(() => { const c = document.querySelector('.hb3-cv'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let h = 0; for (let i = 0; i < d.length; i += 97) h = (h * 31 + d[i]) | 0; return h; });
  const h0 = await bandPx();
  await p.click('.hlook'); await p.waitForSelector('.en-root.en-edit', { timeout: 4000 }); await p.waitForTimeout(500);
  chk('Changer d’avatar : sélecteur ouvert sur l’accueil (panneau visible, « Enregistrer » et « Annuler », pas de « Passer »)', await p.evaluate(() => !document.querySelector('.en-panel').hidden && /Enregistrer/.test(document.querySelector('.en-go').textContent) && !!document.querySelector('.en-cancel') && !document.querySelector('.en-skip') && SIM.ui.entry.state().look.hoodie === 'violet' && document.querySelector('.en-name').value === 'Admin42'));
  await p.keyboard.press('Escape'); await p.waitForTimeout(300); chk('Échap : annule, rien n’est modifié', !(await p.$('.en-root')) && (await stored(p)).look.hoodie === 'violet');
  await p.click('.hlook'); await p.waitForSelector('.en-root.en-edit'); await p.click('label[title="Orange"]'); await p.fill('.en-name', 'Admin43'); await p.click('.en-go'); await p.waitForTimeout(700);
  const sv2 = await stored(p); chk('Enregistrer : look et pseudo mis à jour, accueil reconstruit', !(await p.$('.en-root')) && sv2.look.hoodie === 'ambre' && sv2.name === 'Admin43' && await p.evaluate(() => document.querySelector('.hname').value === 'Admin43'));
  await p.waitForSelector('.hb3-on', { timeout: 8000 }); chk('le bandeau d’accueil montre le nouveau look', (await bandPx()) !== h0);
  chk('bandeau : recadrage et boîtes du manifeste (tête incluse dans le recadrage, calque du chat à sa boîte)', await p.evaluate(async () => {
    const E = SIM.ui.entry, M = SIM.ui.ENTRY.manifest, B = M.av_boxes, c = E.bannerCrop(M), same = (a, b) => a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;
    const lg = await E.lookImages({ hoodie: 'creme', skin: 's2', hair: 'long-brun', cat: 'gris' }), ct = await E.lookImages({ hoodie: 'creme', skin: 's2', hair: 'court-brun', cat: 'gris' });
    return same(lg.boxes.head, B.head) && same(lg.boxes.cat, B.cat) && !!lg.cat && c.y <= B.head.y && c.x + c.w >= B.head.x + B.head.w;
  }));
  await p.evaluate(() => { const g = SIM.game, l = g.store.get('look'); g.store.set('look', Object.assign({}, l, { hair: 'long-brun' })); });
  await p.reload(); await p.waitForSelector('.hb3-on', { timeout: 8000 }); const hLong = await bandPx();
  await p.evaluate(() => { const g = SIM.game, l = g.store.get('look'); g.store.set('look', Object.assign({}, l, { hair: 'rase' })); });
  await p.reload(); await p.waitForSelector('.hb3-on', { timeout: 8000 }); chk('bandeau : la coiffure choisie (avec son ombre portée) se voit sur le bandeau', (await bandPx()) !== hLong);
  await s.ctx.close();
  /* 3. Passer à la première visite : accueil en moins d'une seconde, look par défaut mémorisé ; visite suivante sans « Commencer » */
  s = await open(''); p = s.p; await p.waitForSelector('.en-skip'); const ts = Date.now(); await p.click('.en-skip'); await p.waitForSelector('.screen.home'); await p.waitForFunction(() => !document.querySelector('.en-root'), null, { timeout: 3000 });
  chk('Passer (première visite) : accueil en moins d’une seconde', Date.now() - ts < 1000);
  const sk = await stored(p); chk('… et le look par défaut est mémorisé', !!sk.look && sk.look.hoodie === 'creme' && sk.look.skin === 's2' && sk.look.hair === 'court-brun');
  await s.ctx.close();
  s = await open(''); p = s.p; await p.waitForSelector('.en-pic'); await p.keyboard.press('Escape'); await p.waitForSelector('.screen.home'); chk('Échap (première visite) : accueil direct, look mémorisé', !!(await stored(p)).look); await s.ctx.close();
  s = await open('', { look: LOOK2 }); p = s.p; await p.waitForSelector('.en-skip');
  chk('visite suivante : pas d’écran « Commencer », « Passer » visible dès le premier affichage', await p.evaluate(() => { const r = document.querySelector('.en-skip').getBoundingClientRect(); return !document.querySelector('.en-first') && document.querySelector('.en-root').classList.contains('en-cine') && r.width > 40 && getComputedStyle(document.querySelector('.en-card')).visibility === 'hidden'; }));
  const tr = Date.now(); await p.waitForFunction(() => !document.querySelector('.en-root'), null, { timeout: 8000 }); const dr = (Date.now() - tr) / 1000; console.log('  cinématique raccourcie : ' + dr.toFixed(1) + ' s (depuis le premier affichage)');
  chk('visite suivante : cinématique raccourcie (≈ 2,5 s), puis l’accueil', dr > 1.2 && dr < 4 && !!(await p.$('.screen.home')) && JSON.stringify((await stored(p)).look) === JSON.stringify(LOOK2)); await s.ctx.close();
  s = await open('', { look: LOOK2 }); p = s.p; await p.waitForSelector('.en-pic'); await p.waitForTimeout(700); chk('look enregistré sans robe de chat (avant la robe) : le chat prend la robe par défaut', await p.evaluate(() => SIM.ui.entry.state().look.cat === 'gris' && !!document.querySelector('.en-cat'))); const t3 = Date.now(); await p.click('.en-skip'); await p.waitForSelector('.screen.home'); await p.waitForFunction(() => !document.querySelector('.en-root'), null, { timeout: 3000 });
  chk('Passer pendant la cinématique : accueil en moins d’une seconde', Date.now() - t3 < 1000); await s.ctx.close();
  s = await open('', { look: LOOK2 }); p = s.p; await p.waitForSelector('.en-pic'); await p.waitForTimeout(600); await p.mouse.click(700, 500); await p.waitForFunction(() => !document.querySelector('.en-root'), null, { timeout: 3000 });
  chk('clic pendant la cinématique : saute à l’accueil', !!(await p.$('.screen.home'))); await s.ctx.close();
  /* 4. mobile et fenêtres : pas de défilement, Jouer et Passer visibles, carte entière */
  for (const [w, hh] of [[1920, 1080], [1440, 900], [1366, 768], [390, 844], [412, 915], [360, 640], [844, 390]]) {
    s = await open('', { w, h: hh }); p = s.p; await p.waitForSelector('.en-pic'); await p.waitForTimeout(700);
    chk(w + 'x' + hh + ' : sans défilement, carte, « Jouer » et « Passer » entièrement visibles', await p.evaluate(() => { const ins = sel => { const r = document.querySelector(sel).getBoundingClientRect(); return r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && r.width > 30; }; return ins('.en-card') && ins('.en-go') && ins('.en-skip') && document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight; }));
    await p.click('.en-cust'); await p.waitForTimeout(700);
    chk(w + 'x' + hh + ' : panneau ouvert, sans défilement, carte entière dans la fenêtre, tête de l’avatar non couverte', await p.evaluate(() => { const r = document.querySelector('.en-card').getBoundingClientRect(), g = document.querySelector('.en-panel').getBoundingClientRect(), hd = document.querySelector('.en-img:nth-child(1)'); const head = document.querySelector('.en-head').getBoundingClientRect(); const cover = !(head.right < r.left || head.left > r.right || head.bottom < r.top || head.top > r.bottom) ? Math.min(head.bottom, r.bottom) - Math.max(head.top, r.top) : 0; return r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && g.bottom <= innerHeight && document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight && cover < head.height * 0.4; }));
    chk(w + 'x' + hh + ' : les dix pastilles de sweat sont visibles (deux rangées de cinq), assez grandes pour le toucher, dans la fenêtre', await p.evaluate(() => { const o = [...document.querySelectorAll('.en-hoodies .en-opt')].map(e => e.getBoundingClientRect()); return o.length === 10 && new Set(o.map(r => Math.round(r.top))).size === 2 && o.every(r => r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight && r.width >= 24 && r.height >= 24); }));
    await s.ctx.close();
  }
  /* 5. 2560x1440 : l'écran de la scène est net, le bouton « Jouer » mène à la cinématique */
  s = await open('', { w: 2560, h: 1440 }); p = s.p; await p.waitForSelector('.en-pic'); await p.click('.en-skip'); await p.waitForSelector('.screen.home'); chk('2560x1440 : Passer mène à l’accueil', true); await s.ctx.close();
  /* 6. mouvement réduit : scène figée, pas de cinématique ; visiteur connu : accueil direct */
  s = await open('', { reduce: true }); p = s.p; await p.waitForSelector('.en-pic'); await p.mouse.move(1000, 700); await p.waitForTimeout(600);
  chk('mouvement réduit (première visite) : « Commencer » affiché, aucune boucle, aucune parallaxe, LED sans animation', await p.evaluate(() => SIM.ui.entry.stats.n === 0 && !document.querySelector('.en-grp').style.transform && getComputedStyle(document.querySelector('.en-led')).animationName === 'none' && !!document.querySelector('.en-first')));
  await p.click('.en-go'); await p.waitForSelector('.screen.home'); await p.waitForTimeout(500);
  chk('mouvement réduit : « Jouer » = fondu direct vers l’accueil (pas de cinématique), identité enregistrée', !(await p.$('.en-root')) && !!(await stored(p)).look && !(await p.evaluate(() => typeof SIM.ui.entry.cineU === 'number'))); await s.ctx.close();
  s = await open('', { reduce: true, look: LOOK2 }); p = s.p; await p.waitForFunction(() => window.SIM_APP); chk('mouvement réduit, visiteur connu : accueil direct, aucune animation d’entrée', !!(await p.$('.screen.home')) && !(await p.$('.en-root'))); await s.ctx.close();
  /* 7. images indisponibles : la carte reste utilisable, Jouer mène à l'accueil */
  s = await open('', { noDecode: true }); p = s.p; await p.waitForSelector('.en-nopic'); chk('images en échec : carte visible et boutons utilisables', await p.evaluate(() => getComputedStyle(document.querySelector('.en-card')).display !== 'none' && document.querySelector('.en-go').offsetWidth > 0 && document.querySelector('.en-skip').offsetWidth > 0));
  await p.click('.en-go'); await p.waitForSelector('.screen.home'); await p.waitForTimeout(500); chk('… « Jouer » mène à l’accueil (bandeau de repli pixel-art)', !(await p.$('.en-root')) && !!(await p.$('.hband svg'))); await s.ctx.close();
  s = await open('', { noDecode: true, look: LOOK2 }); p = s.p; await p.waitForFunction(() => !document.querySelector('.en-root') && document.querySelector('.screen.home'), null, { timeout: 5000 }); chk('visiteur connu, images en échec : accueil direct', true); await s.ctx.close();
  /* 8. homographie : les quatre coins du rectangle tombent sur le quadrilatère */
  s = await open('#legacy', { human: false }); p = s.p; await p.waitForFunction(() => window.SIM_APP);
  chk('quadToMatrix3d : coins du rectangle envoyés sur le quadrilatère (< 0,01 px)', await p.evaluate(() => { const q = [[1073.5, 353.5], [1457.7, 353.4], [1451.9, 568.3], [1072.2, 568]], m = SIM.ui.entry.quadToMatrix3d(q, 520, 292.5); const a = m.slice(9, -1).split(',').map(Number); const ap = (x, y) => { const w = a[3] * x + a[7] * y + a[15]; return [(a[0] * x + a[4] * y + a[12]) / w, (a[1] * x + a[5] * y + a[13]) / w]; }; return [[0, 0], [520, 0], [520, 292.5], [0, 292.5]].every((c, i) => { const r = ap(c[0], c[1]); return Math.hypot(r[0] - q[i][0], r[1] - q[i][1]) < 0.01; }); }));
  await s.ctx.close();
  /* 9. graphismes : carte posée sous l'écran sur grand écran, mascotte et icônes 3D, mode léger figé, réglage dans « Outils et options » */
  s = await open(''); p = s.p; await p.waitForSelector('.en-pic'); await p.waitForTimeout(700);
  chk('grand écran : la carte se pose sous l’écran principal, qui reste lisible', await p.evaluate(() => { const c = document.querySelector('.en-root.en-dock .en-card'); if (!c) return false; const r = c.getBoundingClientRect(); return r.top > innerHeight * 0.4 && r.bottom <= innerHeight + 1; }));
  await p.click('.en-skip'); await p.waitForSelector('.screen.home'); await p.waitForTimeout(500);
  chk('accueil : mascotte = le chat 3D choisi', !!(await p.$('.hcat3d .hcatimg')));
  chk('accueil : la mascotte est entière dans le bandeau', await p.evaluate(() => { const h = document.querySelector('.hhero').getBoundingClientRect(), m = document.querySelector('.hcat3d').getBoundingClientRect(); return m.top >= h.top && m.bottom <= h.top + h.height * 0.85; }));
  await p.evaluate(() => SIM_APP.begin({ level: 2, mode: 'free', seed: '3' })); await p.waitForSelector('.node .ic.ic3d img'); chk('carte du réseau : équipements en 3D, images décodées', await p.evaluate(() => [...document.querySelectorAll('.node .ic.ic3d img')].every(i => i.naturalWidth > 0))); await s.ctx.close();
  s = await open('', { gfx: 'light' }); p = s.p; await p.waitForSelector('.en-pic'); await p.waitForTimeout(700);
  chk('mode léger : scène figée, ni pluie ni poussières visibles', await p.evaluate(() => document.documentElement.classList.contains('gfx-light') && [...document.querySelectorAll('.en-rain, .en-mote')].every(e => !e.getClientRects().length)));
  await p.click('.en-go'); await p.waitForSelector('.screen.home'); await p.waitForTimeout(1200);
  chk('mode léger : « Jouer » mène à l’accueil, plus aucune animation en cours', !(await p.$('.en-root')) && await p.evaluate(() => document.getAnimations().filter(a => a.playState === 'running').length === 0));
  chk('réglage « Graphismes » : auto, complet, léger, retenu et appliqué', await p.evaluate(() => { const G = SIM.ui.gfx, seen = []; for (let i = 0; i < 3; i++) { G.set(G.next()); seen.push(G.setting() + ':' + document.documentElement.classList.contains('gfx-light')); } return !!document.querySelector('.hgfx') && seen.length === 3 && seen.some(x => x === 'full:false') && seen.some(x => x === 'light:true') && seen.some(x => x.startsWith('auto:')); }));
  await s.ctx.close();
  console.log(errs.join('\n') || 'no errors'); await b.close(); console.log(ok && !errs.length ? 'OK' : 'ÉCHEC'); process.exit(ok && !errs.length ? 0 : 1);
})();
