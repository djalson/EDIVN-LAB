/* Écrans du jeu : barre sur une ligne, carte ajustée à la fenêtre, menu d'équipement entier, illustrations 3D, insignes de grade, aspect d'origine intact. */
const { chromium } = require('playwright');
const URL0 = require('url').pathToFileURL(require('path').join(__dirname, '..', '..', 'dist', 'EDIVN-Lab.html')).href;
(async () => {
  const b = await chromium.launch(); const errs = []; let ok = true; const chk = (n, c) => { console.log((c ? '✓ ' : '✗ ') + n); if (!c) ok = false; };
  const open = async (w, h, hash) => {
    const ctx = await b.newContext({ viewport: { width: w, height: h } }); const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
    await p.addInitScript(() => localStorage.setItem('edivn.gfx', '"full"')); await p.goto(URL0 + (hash || '#sans-entree')); await p.waitForFunction(() => window.SIM_APP); await p.waitForTimeout(300); return { ctx, p };
  };
  const SITES = ['Toulouse', 'Bordeaux', 'Ramonville', 'Labège', 'Colomiers', 'Extérieur'];
  for (const [w, h] of [[1024, 700], [1215, 808], [1366, 768], [1920, 1000]]) {
    const { ctx, p } = await open(w, h); await p.evaluate(() => SIM_APP.begin({ level: 1, mode: 'free', seed: '7', faultId: 'dhcp_scope_off' })); await p.waitForSelector('.map .node'); await p.waitForTimeout(400);
    chk(w + 'x' + h + ' : barre du haut sur une ligne, rien ne dépasse, clôture à la hauteur des autres boutons', await p.evaluate(() => { const g = document.querySelector('.gbar'), hs = [...g.querySelectorAll('.btn')].filter(e => e.offsetHeight).map(e => e.offsetHeight); return g.offsetHeight <= 52 && g.scrollWidth <= g.clientWidth && Math.max(...hs) - Math.min(...hs) <= 2; }));
    let good = true, pops = true;
    for (const s of SITES) {
      await p.click('.stage > .tabs .tab:has-text("' + s + '")'); await p.waitForTimeout(120);
      const g = await p.evaluate(() => {
        const m = document.querySelector('.map'), M = m.getBoundingClientRect(), v = document.querySelector('.view').getBoundingClientRect(), o = getComputedStyle(m).overflowX;
        const out = [...m.querySelectorAll('.node .ic, .node .nm, .node .sub, .siteart')].filter(n => { const r = n.getBoundingClientRect(); return r.left < M.left - 1 || r.right > M.right + 1 || r.top < M.top - 1 || r.bottom > M.bottom + 1; }).map(n => n.className + ' ' + n.textContent);
        return { h: Math.abs(M.height - v.height) < 2, o: o === 'clip' || o === 'hidden', out };
      });
      if (!g.h || !g.o || g.out.length) { good = false; console.log('  ' + s + ' ' + JSON.stringify(g)); }
      const n = await p.$$('.map .node'); await n[n.length - 1].click();
      pops = pops && await p.evaluate(() => { const r = document.querySelector('.pop').getBoundingClientRect(), M = document.querySelector('.map').getBoundingClientRect(); return r.left >= M.left && r.top >= M.top && r.right <= M.right && r.bottom <= M.bottom; });
    }
    chk(w + 'x' + h + ' : les six cartes tiennent dans la zone, sans barre de défilement', good); chk(w + 'x' + h + ' : le menu du dernier équipement reste entier', pops);
    await ctx.close();
  }
  /* illustrations : une par chapitre, par site, par grade ; toutes décodées */
  let { ctx, p } = await open(1366, 768);
  const missing = await p.evaluate(() => { const A = SIM.ui.ART; return SIM.CHAPTERS.concat(SIM.CHAPTERS_EXT || []).map(c => 'ch_' + c.id).concat(Object.keys(SIM.ui.SITES).map(s => 'site_' + s), SIM.prog.TITLES.map((t, i) => 'rk_' + (i + 1))).filter(k => !A[k]); });
  chk('une maquette par chapitre (parcours et sécurisation), une par site, un insigne par grade' + (missing.length ? ' : manque ' + missing.join(', ') : ''), !missing.length);
  chk('toutes les illustrations se décodent', await p.evaluate(async () => { for (const k of Object.keys(SIM.ui.ART)) { const i = new Image(); i.src = SIM.ui.ART[k]; try { await i.decode(); } catch (e) { return false; } if (!i.naturalWidth) return false; } return true; }));
  chk('insigne : le bon grade à chaque palier', await p.evaluate(() => SIM.prog.TITLES.every((t, i) => SIM.ui.prog.rankOf(t[0]) === i + 1 && (t[0] === 1 || SIM.ui.prog.rankOf(t[0] - 1) === i))));
  await p.evaluate(() => { const q = SIM.game.profile(); q.xp = 9000; SIM.game.saveProfile(q); SIM_APP.home(); }); await p.click('[data-act=career]'); await p.waitForSelector('.pgladder');
  chk('carrière : échelle des onze grades, un seul en cours', await p.evaluate(() => document.querySelectorAll('.pgladder li').length === SIM.prog.TITLES.length && document.querySelectorAll('.pgladder .cur').length === 1 && document.querySelector('.pgladder .cur span').textContent === SIM.prog.titleOf(SIM.prog.levelOf(9000).level)));
  await p.click('.pgtab-ach'); chk('succès : secrets toujours masqués, objet éteint tant que non obtenu', await p.evaluate(() => [...document.querySelectorAll('.pgac:not(.on)')].every(e => e.querySelector('.ob3.off')) && /Succès secret/.test(document.querySelector('.pgach').textContent)));
  await ctx.close();
  /* personnalisation : le panneau ne couvre pas la tête */
  for (const [w, h] of [[1024, 768], [1366, 768], [1440, 900], [1920, 1080]]) {
    ({ ctx, p } = await open(w, h)); await p.evaluate(() => { SIM.ui.entry.show(SIM_APP, { edit: true }); }); await p.waitForSelector('.en-custom .en-card'); await p.waitForTimeout(900);
    chk(w + 'x' + h + ' : panneau d’avatar entier, tête du personnage découverte', await p.evaluate(() => { const c = document.querySelector('.en-card').getBoundingClientRect(), t = document.querySelector('.en-head').getBoundingClientRect(); return c.left >= 0 && c.right <= innerWidth && c.bottom <= innerHeight && (t.right <= c.left || t.top >= c.bottom || (Math.min(t.right, c.right) - Math.max(t.left, c.left)) < t.width * 0.12); }));
    await ctx.close();
  }
  /* mises en place : cahier des charges point par point, texte inchangé ; ticket ordinaire non touché ; fiche de chantier entière sur un écran bas */
  ({ ctx, p } = await open(1366, 768)); const list = await p.evaluate(() => { const S = SIM.faults.filter(f => f.kind === 'setup' && (f.ticket.body.match(/^\d+\. /gm) || []).length >= 3).slice(0, 4), sq = t => t.replace(/\s+/g, ''); return S.length > 0 && S.every(f => { SIM_APP.begin({ level: 'confirme', mode: 'free', seed: '7', faultId: f.id }); const b = document.querySelector('.ticket .body'); return b.querySelectorAll('.tkpt').length === f.ticket.body.match(/^\d+\. /gm).length && sq(b.textContent) === sq(SIM.ui.typo(f.ticket.body)); }); });
  chk('mises en place : un point du cahier des charges par ligne, aucun mot changé', list);
  chk('ticket ordinaire : pas de liste', await p.evaluate(() => { SIM_APP.begin({ level: 1, mode: 'free', seed: '7', faultId: 'dhcp_scope_off' }); return !document.querySelector('.ticket .tkpt') && document.querySelector('.ticket .body').textContent.length > 20; }));
  await ctx.close();
  /* aspect d'origine : aucune illustration, bouton de clôture d'origine, carte jamais agrandie */
  ({ ctx, p } = await open(1440, 900, '#legacy')); await p.evaluate(() => SIM_APP.begin({ level: 1, mode: 'free', seed: '7', faultId: 'dhcp_scope_off' })); await p.waitForSelector('.map .node'); await p.waitForTimeout(300);
  chk('#legacy : icônes dessinées, aucune image 3D, carte jamais agrandie', await p.evaluate(() => { const n = document.querySelector('.map .node'); return !document.querySelector('.ic3d, .siteart, .lvchip.rk') && !!n.querySelector('.ic svg') && document.querySelector('.gclose').classList.contains('primary') && n.getBoundingClientRect().width <= n.offsetWidth + 0.5; }));
  await ctx.close();
  console.log(errs.length ? errs.join('\n') : 'erreurs de page : aucune'); await b.close(); console.log(ok && !errs.length ? 'OK' : 'ÉCHEC'); process.exit(ok && !errs.length ? 0 : 1);
})();
