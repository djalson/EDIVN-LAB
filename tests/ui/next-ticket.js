/* Fin d'un ticket hors campagne, interface actuelle : réussi, le bouton principal mène au ticket suivant (même niveau, même mode) ;
   raté, il propose de le rejouer ; un ticket unique (ticket du jour) n'a pas de suivant. L'accueil reste à un clic. */
const { chromium } = require('playwright'); const path = require('path');
const URL_ = require('url').pathToFileURL(path.join(__dirname, '..', '..', 'dist', 'EDIVN-Lab.html')).href;
let bad = 0; const chk = (n, c, x) => { console.log((c ? '✓ ' : '✗ ') + n + (c || x === undefined ? '' : ' : ' + JSON.stringify(x))); if (!c) bad++; };
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1440, height: 800 } }); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(URL_); await p.waitForFunction(() => window.SIM_APP);
  const end = (opts, win) => p.evaluate(async ({ opts, win }) => {
    const wait = ms => new Promise(r => setTimeout(r, ms)); SIM_APP.begin(Object.assign({ report: false, profile: { name: 'T', done: {}, skills: {}, badges: [], history: [], best: {} } }, opts)); await wait(120); const run = SIM_APP.run;
    if (win) { const inst = run.m.parts[0]; SIM.fault.runSteps(run.W, inst.fix, { inst }); run.check(); run.W.observe(SIM.fault.defaultVerify(inst)[0].replace(/\*/g, 'test'), true); run.check(); } else { run.m.giveUp(); run.finish(); }
    await wait(500); return { main: (document.querySelector('.dhact .dgo') || {}).textContent, all: [...document.querySelectorAll('.dhact button')].map(x => x.textContent), kind: run.m.result && run.m.result.kind };
  }, { opts, win });
  const F = { level: 2, mode: 'free', seed: '4243', faultId: 'dhcp_scope_off' };
  const won = await end(F, true); chk('réussi : « Ticket suivant » d’abord, puis rejouer et accueil', won.kind === 'resolved' && /^Ticket suivant/.test(won.main) && won.all.includes('Rejouer cet incident') && won.all.includes('Retour à l’accueil'), won);
  await p.keyboard.press('Escape'); await p.waitForTimeout(400); await p.click('.dhact .dgo'); await p.waitForTimeout(400);
  const nx = await p.evaluate(() => { const m = SIM_APP.run.m; return { seed: m.seed, level: m.lv.level, mode: m.mode.id, state: m.state }; });
  chk('le clic ouvre un autre ticket, même niveau et même mode', nx.state === 'running' && nx.seed !== '4243' && nx.level === 2 && nx.mode === 'free', nx);
  const ko = await end(F, false); chk('raté : « Rejouer cet incident » d’abord, ticket suivant proposé', ko.main === 'Rejouer cet incident' && ko.all.some(x => /^Ticket suivant/.test(x)), ko);
  const day = await end({ level: 2, mode: 'free', seed: '77', daily: true }, false); chk('ticket du jour : pas de ticket suivant', !day.all.some(x => /^Ticket suivant/.test(x)) && day.all.includes('Retour à l’accueil'), day);
  const jour = await end({ level: 2, mode: 'free', seed: '4243', faultId: 'dhcp_scope_off', daily: true }, true); chk('ticket du jour réussi : retour à l’accueil d’abord, rejouer ensuite', jour.main === 'Retour à l’accueil' && jour.all.includes('Rejouer cet incident'), jour);
  const large = await p.evaluate(() => { const H = document.querySelector('.dhero').getBoundingClientRect(); return [...document.querySelectorAll('.dhact .btn')].filter(x => x.scrollWidth > x.clientWidth + 1 || x.getBoundingClientRect().right > H.right).map(x => x.textContent); }); chk('les boutons tiennent dans le bandeau', !large.length, large);
  await p.click('.dhact button:text-is("Retour à l’accueil")'); await p.waitForTimeout(500); chk('l’accueil s’affiche', await p.evaluate(() => /campagne/i.test(document.body.innerText) && /astreinte/i.test(document.body.innerText)));
  chk('aucune erreur de page', !errs.length, errs); await b.close(); console.log(bad ? '✗ ' + bad + ' échec(s)' : 'next-ticket : tout passe'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
