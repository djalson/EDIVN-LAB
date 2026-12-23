/* Images de la vitrine (README, aperçu des liens) : refaites depuis dist/EDIVN-Lab.html, donc à relancer après tout changement visuel.
   node tools/vitrine.js            tout refaire
   node tools/vitrine.js images     captures fixes seulement
   node tools/vitrine.js demo       docs/img/demo.gif seulement (ffmpeg nécessaire)
   Les comptes saisis sont ceux du laboratoire fictif, affichés dans le jeu. */
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
const root = path.join(__dirname, '..'), img = f => path.join(root, 'docs', 'img', f);
const url = require('url').pathToFileURL(path.join(root, 'dist', 'EDIVN-Lab.html')).href + '#sans-entree';
const want = process.argv[2] || 'tout';

const page = async (b, w, h) => {
  const p = await (await b.newContext({ viewport: { width: w, height: h } })).newPage();
  p.on('pageerror', e => { console.error('Erreur de page : ' + e.message); process.exitCode = 1; });
  await p.goto(url); await p.waitForFunction(() => window.SIM_APP && document.querySelector('.screen.home')); await p.waitForTimeout(1500); return p;
};
const begin = (p, faultId, seed) => p.evaluate(([f, s]) => SIM_APP.begin({ level: 1, mode: 'free', seed: s, faultId: f }), [faultId, seed]);
const logon = async (p, user, secret) => {
  const l = p.locator('.logon:visible'); await l.first().click(); await p.waitForTimeout(400);
  await p.keyboard.type(user, { delay: 45 }); await p.keyboard.press('Tab'); await p.keyboard.type(secret, { delay: 45 }); await p.keyboard.press('Enter');
};
const cred = (p, who, scope) => p.evaluate(([w, s]) => SIM.CREDS.find(c => c.who.split('\\').pop() === w && c.scope.indexOf(s) >= 0).secret, [who, scope]);

async function images(b) {
  const jpg = (p, f) => p.screenshot({ path: img(f), type: 'jpeg', quality: 86 });
  let p = await page(b, 1440, 860); await jpg(p, 'accueil.jpg');
  await begin(p, 'ad_disabled', 'vitrine'); await p.waitForTimeout(3500); await jpg(p, 'carte.jpg');
  await p.evaluate(() => SIM_APP.openDev('PC-01', 'main')); await p.waitForTimeout(700);
  await p.evaluate(() => SIM_APP.run.surfaces['PC-01'].desk.open('cmd')); await p.waitForTimeout(400);
  for (const c of ['ipconfig', 'ping -n 2 srv-dc1']) { await p.keyboard.type(c); await p.keyboard.press('Enter'); await p.waitForTimeout(2600); }
  await jpg(p, 'poste.jpg');
  await p.evaluate(() => SIM_APP.openDev('PATCH-T', 'patch')); await p.waitForTimeout(900); await jpg(p, 'baie.jpg');
  p = await page(b, 1200, 630); await p.screenshot({ path: img('og-edivn.png') });
  /* bannière du dépôt : l'accueil en fond, les chiffres lus dans le jeu */
  const n = await p.evaluate(() => [SIM.faults.filter(SIM.mainDraw).length, SIM.CHAPTERS.length + SIM.CHAPTERS_EXT.length]);
  p = await page(b, 1280, 640); const bg = (await p.screenshot({ type: 'jpeg', quality: 80 })).toString('base64');
  const shot = f => 'data:image/jpeg;base64,' + fs.readFileSync(img(f)).toString('base64');
  await p.setContent(`<style>*{margin:0;box-sizing:border-box}body{width:1280px;height:640px;overflow:hidden;font-family:Inter,"DejaVu Sans",sans-serif;color:#fff;background:#0a0818}
    .f{position:absolute;inset:-20px;background:url(data:image/jpeg;base64,${bg}) center/cover;filter:blur(9px) brightness(.42)}.t{position:absolute;left:64px;top:84px;width:640px}
    h1{font-size:76px;letter-spacing:-1px}h2{font-size:29px;font-weight:500;color:#cfc4ff;margin:6px 0 26px}p{font-size:27px;font-weight:600;line-height:1.4}p b{color:#4fe3f0}
    .k{display:flex;flex-wrap:wrap;gap:12px;margin-top:32px}.k span{padding:9px 18px;border-radius:20px;background:#7c3aed;font-size:21px;font-weight:600}.b{position:absolute;left:64px;bottom:44px;font-size:21px;color:#cfd3ea}
    img{position:absolute;width:500px;border-radius:12px;border:2px solid #8b5cf6;box-shadow:0 18px 50px #000b}</style><div class="f"></div>
    <img src="${shot('carte.jpg')}" style="right:44px;top:62px"><img src="${shot('poste.jpg')}" style="right:64px;top:280px">
    <div class="t"><h1>EDIVN Lab</h1><h2>Simulateur de pannes d’infrastructure</h2><p>Le ticket est flou, la panne est réelle.<br><b>À toi de la trouver.</b></p>
    <div class="k"><span>Windows / AD</span><span>Linux</span><span>Cisco IOS</span><span>pfSense</span><span>${n[0]} pannes</span><span>${n[1]} chapitres</span></div></div>
    <div class="b">Jeu sérieux · formation TSSR · un seul fichier HTML, hors ligne</div>`);
  await p.waitForTimeout(400); await p.screenshot({ path: img('social-preview.png') });
}

/* Démonstration : le service DHCP est arrêté sur le contrôleur, PC-02 n'a plus d'adresse. Une image par étape visible, avec sa durée. */
async function demo(b) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vitrine-')); const list = []; const p = await page(b, 1280, 720); p.setDefaultTimeout(6000); let pos = [640, 420];
  await p.evaluate(() => { const c = document.createElement('div'); c.id = 'souris'; c.innerHTML = '<svg width="22" height="30" viewBox="0 0 22 30"><path d="M2 2v22l6-5 4 9 4-2-4-9h8z" fill="#fff" stroke="#000" stroke-width="1.6"/></svg>'; c.style.cssText = 'position:fixed;z-index:999999;pointer-events:none;left:640px;top:420px'; document.body.appendChild(c); });
  const snap = async ms => { const f = path.join(dir, String(list.length).padStart(4, '0') + '.png'); await p.screenshot({ path: f }); list.push([f, ms]); };
  const move = async (x, y) => { for (let i = 1; i <= 5; i++) { const k = i / 5, e = k * k * (3 - 2 * k), a = pos[0] + (x - pos[0]) * e, c = pos[1] + (y - pos[1]) * e; await p.evaluate(q => { const s = document.getElementById('souris').style; s.left = q[0] + 'px'; s.top = q[1] + 'px'; }, [a, c]); await p.mouse.move(a, c); await snap(70); } pos = [x, y]; };
  const to = async l => { const r = await l.boundingBox(); await move(r.x + Math.min(r.width / 2, 90), r.y + r.height / 2); };
  const click = async (l, o) => { await to(l); await p.mouse.click(pos[0], pos[1], o || {}); await p.waitForTimeout(350); };
  const type = async t => { for (let i = 0; i < t.length; i += 3) { await p.keyboard.type(t.slice(i, i + 3)); await snap(110); } };
  const win = () => p.locator('.win.active').last();

  await snap(1500); await to(p.locator('.hbtn, .btn.primary', { hasText: 'Prendre un ticket' }).first()); await snap(250);
  await begin(p, 'dhcp_svc', 'vitrine2'); await p.waitForTimeout(3500); await snap(2200);
  const pc = await p.evaluate(() => SIM_APP.run.m.parts[0].vars.c.host);
  await p.evaluate(d => SIM_APP.openDev(d, 'main'), pc); await p.waitForTimeout(700); await snap(500);
  await to(p.locator('.dicon:visible', { hasText: 'Invite de commandes' })); await p.mouse.dblclick(pos[0], pos[1]); await p.waitForTimeout(500); await snap(300);
  await type('ipconfig'); await p.keyboard.press('Enter'); await p.waitForTimeout(700); await snap(2600);
  /* contrôleur : console Services */
  await p.evaluate(() => SIM_APP.openDev('SRV-DC1', 'main')); await p.waitForTimeout(600); await snap(400);
  const l = p.locator('.logon:visible').first(); await l.click(); await p.waitForTimeout(400); await type('tssr'); await p.keyboard.press('Tab'); await type(await cred(p, 'tssr', 'Domaine')); await p.keyboard.press('Enter');
  await p.waitForFunction(() => !!SIM_APP.run.surfaces['SRV-DC1'].desk); await p.waitForTimeout(1600); await snap(700);
  await p.evaluate(() => { const k = SIM_APP.run.surfaces['SRV-DC1'].desk; k.wm.closeAll(); k.open('services'); }); await p.waitForTimeout(400); await snap(700);
  await click(win().locator('button', { hasText: /^Oui$/ })); await p.waitForTimeout(400); await snap(700);
  const row = win().locator('.lvr', { hasText: 'Serveur DHCP' }).first(); await row.scrollIntoViewIfNeeded(); await click(row); await snap(900);
  await click(row, { button: 'right' }); await snap(500); await click(p.locator('.ctx .ctxi', { hasText: /^Démarrer/ }).last()); await p.waitForTimeout(1500); await snap(1500);
  /* retour au poste : nouvelle adresse */
  await p.evaluate(d => SIM_APP.openDev(d, 'main'), pc); await p.waitForTimeout(500);
  await p.evaluate(d => { const k = SIM_APP.run.surfaces[d].desk; k.wm.closeAll(); k.openTerminal('cmd', true, undefined, 'tssr'); }, pc); await p.waitForTimeout(400); await snap(400);
  await type('ipconfig /renew'); await p.keyboard.press('Enter');
  for (let i = 0; i < 40 && !/10\.10\.20\.\d/.test(await win().locator('.term').innerText()); i++) await p.waitForTimeout(40);
  await snap(2600);
  /* la nouvelle adresse vaut vérification : le jeu ouvre la fiche tout seul */
  /* fiche : les bonnes réponses, lues dans la panne */
  await p.waitForSelector('.frep'); await p.waitForTimeout(1300); await snap(1300);
  const good = await p.evaluate(() => SIM_APP.run.m.reportSpec().questions.map(q => [q.id, q.answer]));
  for (const [q, o] of good) { await click(p.locator('.fq[data-q="' + q + '"] .fopt[data-o="' + o + '"]')); await snap(900); }
  await click(p.locator('.frep .fgo')); for (let i = 0; i < 9; i++) { await p.waitForTimeout(180); await snap(200); } await snap(2500);
  const txt = path.join(dir, 'liste.txt'); fs.writeFileSync(txt, list.map(x => "file '" + x[0] + "'\nduration " + x[1] / 1000).join('\n') + "\nfile '" + list[list.length - 1][0] + "'\n");
  cp.execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', txt, '-vsync', 'vfr', '-vf', 'scale=800:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=160:stats_mode=diff[c];[b][c]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle', img('demo.gif')]);
  fs.rmSync(dir, { recursive: true }); console.log('demo.gif : ' + list.length + ' images, ' + (list.reduce((a, x) => a + x[1], 0) / 1000).toFixed(0) + ' s, ' + (fs.statSync(img('demo.gif')).size / 1e6).toFixed(1) + ' Mo');
}

(async () => {
  const b = await chromium.launch();
  try { if (want !== 'demo') await images(b); if (want !== 'images') await demo(b); } finally { await b.close(); }
})();
