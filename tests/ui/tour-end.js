/* Tutoriel, interface actuelle : fenêtre lisible à chaque étape (taille, dans l'écran, ne cache pas ce qu'elle montre), puis le ticket
   joué à la souris : croix rouge sur les lecteurs réseau, câble rebranché, partage ouvert, fiche remplie, retour à l'accueil avec les modes.
   Deux passages : ordinateur (1528×720, écran 1920 à 125 %) et téléphone. */
const { chromium, devices } = require('playwright'); const path = require('path');
const URL_ = require('url').pathToFileURL(path.join(__dirname, '..', '..', 'dist', 'EDIVN-Lab.html')).href;
let bad = 0; const chk = (n, c, x) => { console.log((c ? '✓ ' : '✗ ') + n + (c || x === undefined ? '' : ' : ' + JSON.stringify(x))); if (!c) bad++; };
const play = async (b, nom, ctx, tel) => {
  const errs = []; const c = await b.newContext(ctx); const p = await c.newPage(); p.setDefaultTimeout(10000);
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto(URL_); await p.waitForFunction(() => window.SIM_APP); await p.waitForTimeout(500);
  await p.click('.htuto .btn.primary'); await p.waitForSelector('.tcard');
  const pb = [], vus = []; const DEV = tel ? '.pnode:has(b:text-is("PC-01"))' : '.node[title="PC-01"]';
  const step = async () => {
    await p.waitForTimeout(450);
    const r = await p.evaluate(() => {
      const C = document.querySelector('.tcard').getBoundingClientRect(), S = document.querySelector('.tshade').getBoundingClientRect();
      const inter = Math.max(0, Math.min(C.right, S.right) - Math.max(C.left, S.left)) * Math.max(0, Math.min(C.bottom, S.bottom) - Math.max(C.top, S.top));
      return { t: document.querySelector('.tcard h3').textContent, w: C.width, in: C.left >= 0 && C.top >= 0 && C.right <= innerWidth + 1 && C.bottom <= innerHeight + 1, cible: S.width > 1, cache: S.width > 1 ? inter / (S.width * S.height) : 0,
        fs: parseFloat(getComputedStyle(document.querySelector('.tcard p')).fontSize), bt: Math.min(...[...document.querySelectorAll('.tcard .btn')].map(x => x.getBoundingClientRect().height)) };
    });
    vus.push(r.t); if (!r.in) pb.push(r.t + ' : hors de l’écran'); if (r.cache > 0.25 && r.t !== 'Un vrai bureau') pb.push(r.t + ' : cache ' + Math.round(r.cache * 100) + ' % de ce qu’elle montre');
    if (!r.cible && !/Bienvenue|À toi/.test(r.t)) pb.push(r.t + ' : rien de montré'); if (r.w < (tel ? 300 : 420) || r.fs < 15 || r.bt < 40) pb.push(r.t + ' : trop petit ' + JSON.stringify(r)); return r.t;
  };
  for (let i = 0; i < 16 && await p.$('.tcard'); i++) {
    const t = await step();
    if (t === 'Choisis une machine') { await p.click(DEV); await p.waitForFunction(() => /Écran ou/.test(document.querySelector('.tcard h3').textContent)); }
    else if (t === 'Écran ou poste physique') { await p.click('.pop .btn >> nth=0'); await p.waitForFunction(() => /Basculer/.test(document.querySelector('.tcard h3').textContent)); }
    else await p.click('.tcard .tnext');
  }
  chk(nom + ' : 12 étapes vues, dans l’écran, assez grandes, sans cacher ce qu’elles montrent', vus.length === 12 && !pb.length, { n: vus.length, pb });
  /* constater */
  await p.dblclick('.desk .dicon:has-text("Ce PC")'); await p.waitForTimeout(500);
  const pc = await p.innerText('.win'); chk(nom + ' : « Ce PC » montre les deux lecteurs réseau du ticket', /Commun .*\(P:\)/.test(pc) && /Compta .*\(S:\)/.test(pc));
  await p.dblclick('.win .lv >> text=/Compta .*\\(S:\\)/'); await p.waitForTimeout(500);
  chk(nom + ' : réseau coupé, S: ne s’ouvre pas et le ticket reste ouvert', /Restauration des connexions réseau/.test(await p.innerText('.desk')) && await p.evaluate(() => !SIM_APP.run.ended));
  await p.click('.desk button:text-is("OK")');
  /* réparer sur le poste physique, à la souris */
  await p.click('.fbar button:has-text("Poste physique")'); await p.waitForTimeout(500); await p.click('.rigplug.loose'); await p.click('.ctx .ctxi:has-text("Rebrancher le câble réseau")'); await p.waitForTimeout(400);
  chk(nom + ' : câble rebranché, le joueur est guidé vers la preuve', /Dernière étape/.test(await p.evaluate(() => [...document.querySelectorAll('.toast')].map(x => x.textContent).join())));
  await p.click('.fbar button:has-text("Écran")'); await p.waitForTimeout(400); await p.dblclick('.win .lv >> text=/Compta .*\\(S:\\)/'); await p.waitForSelector('.fmodal');
  chk(nom + ' : ouvrir S: clôt le ticket', await p.evaluate(() => SIM_APP.run.m.result.kind === 'resolved'));
  /* fiche : toutes les bonnes réponses */
  for (const q of await p.evaluate(() => SIM_APP.run.m.reportSpec().questions.map(x => ({ id: x.id, a: x.answer })))) { await p.click('.fq[data-q="' + q.id + '"] .fopt[data-o="' + q.a + '"]'); await p.waitForTimeout(150); }
  await p.click('.fgo');
  await p.waitForSelector('.tendm'); await p.waitForTimeout(400);
  const fin = await p.evaluate(() => { const m = document.querySelector('.tendm'); const r = m.getBoundingClientRect(); return { h2: m.querySelector('h2').textContent, modes: [...m.querySelectorAll('.tmode h4')].map(x => x.firstChild.textContent), btn: [...m.querySelectorAll('.tmode .btn')].length, home: !!document.querySelector('.cnavb') && !SIM_APP.run, done: SIM.game.profile().tourDone, dedans: r.left >= 0 && r.right <= innerWidth + 1 && r.top >= 0 && r.bottom <= innerHeight + 1, defile: m.scrollHeight > m.clientHeight + 2, perfect: document.querySelectorAll('.overlay').length }; });
  chk(nom + ' : retour à l’accueil, tutoriel marqué fait, trois modes présentés', fin.h2 === 'Tutoriel terminé' && fin.modes.join() === 'Campagne,Astreinte,Bac à sable' && fin.btn === 3 && fin.home && fin.done && fin.perfect === 1, fin);
  chk(nom + ' : fenêtre de fin entière à l’écran' + (tel ? '' : ', sans défilement'), fin.dedans && (tel || !fin.defile), fin);
  await p.click('.tmode[data-mode=duty] .btn'); await p.waitForTimeout(400); chk(nom + ' : « Voir l’astreinte » ouvre l’onglet Astreinte', await p.evaluate(() => document.querySelector('.cnavb.on').dataset.tab === 'duty' && !document.querySelector('.overlay')));
  chk(nom + ' : la bannière du tutoriel a disparu', !(await p.$('.htuto')));
  /* tutoriel refait puis abandonné : la réponse est donnée, et les modes aussi ; le bouton Campagne lance un ticket du chapitre 1 */
  await p.evaluate(() => SIM_APP.startTour()); await p.waitForSelector('.tcard'); await p.keyboard.press('Escape'); await p.evaluate(() => { SIM_APP.run.m.giveUp(); SIM_APP.run.finish(); }); await p.waitForSelector('.tendm');
  chk(nom + ' : tutoriel abandonné, rien dans l’historique ni dans les notes', await p.evaluate(() => SIM.game.profile().history.length === 1));
  chk(nom + ' : tutoriel abandonné, la panne et la réparation sont expliquées', /interrompu/.test(await p.innerText('.tendm h2')) && /La panne :[\s\S]*La réparation :/.test(await p.innerText('.tendm')));
  await p.click('.tmode[data-mode=camp] .btn'); await p.waitForTimeout(900); chk(nom + ' : « Prendre un ticket » ouvre la campagne (présentation du chapitre 1)', /CHAPITRE 1/i.test(await p.innerText('.modal')));
  chk(nom + ' : aucune erreur de page', !errs.length, errs); await c.close();
};
(async () => {
  const b = await chromium.launch();
  await play(b, 'ordinateur', { viewport: { width: 1528, height: 720 } }, false);
  await play(b, 'téléphone', Object.assign({}, devices['Pixel 7']), true);
  await b.close(); console.log(bad ? bad + ' échec(s)' : 'OK'); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('✗ ' + e.message); process.exit(1); });
