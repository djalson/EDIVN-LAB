/* Débrief : le bouton principal mène au bon endroit selon le mode et le résultat, et chaque bouton fait ce qu'il annonce. */
const { chromium } = require('playwright'); const path = require('path');
let bad = 0; const chk = (n, c, x) => { console.log((c ? '✓ ' : '✗ ') + n + (c || x === undefined ? '' : ' : ' + JSON.stringify(x))); if (!c) bad++; };
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1528, height: 720 } }); p.setDefaultTimeout(10000); const errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto(require('url').pathToFileURL(path.join(__dirname, '..', '..', 'dist', 'EDIVN-Lab.html')).href); await p.waitForFunction(() => window.SIM_APP);
  await p.evaluate(() => { const g = SIM.game.profile(); g.tourDone = true; SIM.game.saveProfile(g); SIM.ui.themes.celebrate = () => {}; });
  const fin = async (tab, opts, ok) => {
    await p.evaluate(t => { document.querySelectorAll('.overlay').forEach(x => x.remove()); SIM_APP.homeTab = t; SIM_APP.home(); }, tab);
    await p.evaluate(o => SIM_APP.begin(o), opts); await p.waitForTimeout(300);
    await p.evaluate(ok => { const r = SIM_APP.run; if (ok) r.m._finish('resolved', r.m.status()); else r.m.giveUp(); r.ended = true; const s = ok && r.m.reportSpec(); const a = {}; if (s) s.questions.forEach(q => { a[q.id] = q.answer; }); r.finalize(s ? a : undefined); }, ok);
    await p.waitForSelector('.dhero');
    return p.evaluate(() => ({ main: [...document.querySelectorAll('.dhact > .btn')].map(x => x.textContent), sec: [...document.querySelectorAll('.dhact2 .btn')].map(x => x.textContent), deborde: [...document.querySelectorAll('.dhact .btn')].some(x => x.scrollWidth > x.clientWidth + 1 || x.getBoundingClientRect().right > document.querySelector('.dhero').getBoundingClientRect().right) }));
  };
  const S = { level: 1, mode: 'guided', seed: '4242' };
  let r = await fin('sandbox', S, true); const s0 = await p.evaluate(() => SIM_APP.run.m.seed);
  chk('bac à sable, réussi : « Ticket suivant » en premier, rejouer et accueil à côté', r.main.join() === 'Ticket suivant ▶' && r.sec.includes('Rejouer cet incident') && r.sec.includes('Retour à l’accueil') && !r.deborde, r);
  await p.click('.dhact > .btn'); await p.waitForSelector('.gbar'); chk('« Ticket suivant » lance un autre incident, même difficulté et même mode', await p.evaluate(s => SIM_APP.run.m.seed !== s && SIM_APP.run.m.lv.level === 1 && SIM_APP.run.m.mode.id === 'guided', s0));
  r = await fin('sandbox', S, false); chk('bac à sable, abandonné : « Rejouer cet incident » en premier', r.main.join() === 'Rejouer cet incident' && r.sec.includes('Ticket suivant ▶') && !r.deborde, r);
  await p.click('.dhact > .btn'); await p.waitForSelector('.gbar'); chk('« Rejouer » relance exactement le même incident', await p.evaluate(s => SIM_APP.run.m.seed === s, s0));
  await fin('sandbox', S, true); await p.click('.dhact2 .btn:text-is("Retour à l’accueil")'); await p.waitForSelector('.cnavb'); chk('« Retour à l’accueil » ramène au bac à sable', await p.evaluate(() => document.querySelector('.cnavb.on').dataset.tab === 'sandbox'));
  r = await fin('duty', await p.evaluate(() => SIM.ui.prog.dailyOpts()), true); chk('astreinte, ticket du jour réussi : retour à l’astreinte, pas de « ticket suivant »', r.main.join() === 'Retour à l’astreinte' && !r.sec.some(x => /suivant/.test(x)) && !r.deborde, r);
  await p.click('.dhact > .btn'); await p.waitForSelector('.cnavb'); chk('« Retour à l’astreinte » ouvre l’onglet Astreinte', await p.evaluate(() => document.querySelector('.cnavb.on').dataset.tab === 'duty'));
  chk('aucune erreur de page', !errs.length, errs); await b.close(); console.log(bad ? bad + ' échec(s)' : 'OK'); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('✗ ' + e.message); process.exit(1); });
