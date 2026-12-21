/* Clavier seul, sans souris : fenêtres du jeu, onglets, carte, menus, câblage, sortie d'un terminal. */
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1440, height: 900 } }); const errs = []; let ok = true;
  const chk = (n, c, d) => { console.log((c ? '✓ ' : '✗ ') + n + (c || d === undefined ? '' : ' : ' + JSON.stringify(d))); if (!c) ok = false; };
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  /* repère tout élément qui réagit au clic sans être atteignable au clavier, dans l'habillage du jeu (pas dans les écrans simulés) */
  await p.addInitScript(() => { window.SIM_NO_UNLOAD_PROMPT = 1; window.SIM_NO_EVENTS = 1; const o = EventTarget.prototype.addEventListener; EventTarget.prototype.addEventListener = function (t, f, x) { if (t === 'click' && this.nodeType === 1) this.__c = 1; return o.call(this, t, f, x); }; });
  await p.goto(require('url').pathToFileURL(require('path').join(__dirname, '..', '..', 'dist', 'EDIVN-Lab.html')).href); await p.waitForFunction(() => window.SIM_APP); await p.waitForTimeout(300);
  const mute = () => p.evaluate(() => { const r = []; document.querySelectorAll('#app *').forEach(e => { if (!e.__c || e.tabIndex >= 0 || e.disabled || !e.offsetParent || e.closest('.desk, .term, .logon') || e.matches('.map, .x, .tab, label, .rigplug, .rjack')) return; r.push(e.tagName + '.' + e.className); }); return [...new Set(r)]; });
  const act = f => p.evaluate(f || (() => { const a = document.activeElement; return (a.getAttribute('aria-label') || a.textContent || '').trim(); }));
  await p.evaluate(() => { document.querySelectorAll('.overlay').forEach(o => o.remove()); SIM_APP.begin({ level: 1, mode: 'guided', seed: '7', faultId: 'dhcp_scope_off' }); }); await p.waitForTimeout(400);
  chk('partie : tout élément cliquable est atteignable au clavier', !(await mute()).length, await mute());

  /* fenêtre du jeu */
  await p.locator('.gbar button', { hasText: 'Adressage' }).focus(); await p.keyboard.press('Enter'); await p.waitForSelector('.modal');
  chk('fenêtre : focus dedans, rôle et titre annoncés', await p.evaluate(() => { const m = document.querySelector('.modal'); return m.contains(document.activeElement) && m.getAttribute('role') === 'dialog' && !!m.getAttribute('aria-label'); }));
  for (let i = 0; i < 12; i++) await p.keyboard.press('Tab'); chk('fenêtre : Tab n’en sort pas', await p.evaluate(() => document.querySelector('.modal').contains(document.activeElement)));
  await p.keyboard.press('Escape'); chk('Échap ferme et rend le focus au bouton', !(await p.$('.modal')) && /Adressage/.test(await act()), await act());

  /* onglets */
  await p.locator('.tabs .tab.on').focus(); await p.keyboard.press('ArrowRight'); chk('flèche : onglet suivant ciblé sans l’ouvrir', /Bordeaux/.test(await act()) && await p.evaluate(() => /Toulouse/.test(document.querySelector('.tab.on').textContent)));
  await p.keyboard.press('Enter'); chk('Entrée : onglet ouvert, focus conservé', /Bordeaux/.test(await act()) && await p.evaluate(() => document.querySelector('.tab.on').getAttribute('aria-selected') === 'true' && /Bordeaux/.test(document.querySelector('.tab.on').textContent)));
  await p.keyboard.press('Home'); await p.keyboard.press('Enter');

  /* carte */
  await p.keyboard.press('Tab'); chk('Tab entre dans la carte', await p.evaluate(() => document.activeElement.classList.contains('node')), await act());
  await p.locator('.node[title="PC-01"]').focus(); await p.keyboard.press('Enter'); chk('Entrée sur un équipement : menu ouvert, premier choix ciblé', await p.evaluate(() => document.querySelector('.pop') && document.querySelector('.pop').contains(document.activeElement)));
  await p.keyboard.press('Escape'); chk('Échap : menu fermé, retour sur l’équipement', !(await p.$('.pop')) && await p.evaluate(() => document.activeElement.title === 'PC-01'));
  const seen = await p.evaluate(() => { const e = document.querySelector('.node[title="PC-01"]'); return e.matches(':focus-visible') && getComputedStyle(e.querySelector('.ic')).outlineStyle === 'solid'; }); chk('repère de focus visible', seen);
  await p.keyboard.press(' '); await p.keyboard.press('Tab'); await p.keyboard.press('Enter'); await p.waitForTimeout(300);

  /* poste physique : débrancher puis rebrancher le câble réseau sans souris */
  const plugged = () => p.evaluate(() => Object.values(SIM_APP.run.W.d('PC-01').ifaces).find(i => i.cable).cable.plugged !== false);
  chk('poste physique : tout est atteignable', await p.evaluate(() => document.querySelectorAll('.rig [role=button]').length >= 5) && !(await mute()).length, await mute());
  const was = await plugged(); await p.locator('.rjack.rj45[role=button]').focus(); await p.keyboard.press('Enter'); await p.waitForTimeout(80);
  chk('Entrée sur la prise réseau : menu à côté de la prise', await p.evaluate(() => { const c = document.querySelector('.ctx').getBoundingClientRect(), j = document.querySelector('.rjack.rj45').getBoundingClientRect(); return Math.abs(c.left - j.left) < 60 && Math.abs(c.top - j.top) < 60; }));
  await p.keyboard.press('ArrowDown'); await p.keyboard.press('Enter'); await p.waitForTimeout(200); chk('flèche + Entrée : câble débranché', was && !(await plugged()), [was, await plugged()]);
  chk('la vue se redessine, le focus revient sur la prise', await p.evaluate(() => document.activeElement.classList.contains('rj45')), await act());
  await p.keyboard.press('Enter'); await p.waitForTimeout(80); await p.keyboard.press('ArrowDown'); await p.keyboard.press('Enter'); await p.waitForTimeout(200); chk('et rebranché', await plugged());

  /* baie de brassage, commutateur */
  for (const [d, w] of [['PATCH-T', 'patch'], ['SW-T2', 'rig'], ['IMP-T1', 'rig']]) { await p.evaluate(([x, y]) => SIM_APP.openDev(x, y), [d, w]); await p.waitForTimeout(200); chk(d + ' : tout est atteignable', !(await mute()).length, await mute()); }

  /* terminal : Tab complète, Maj + Tab sort */
  await p.evaluate(() => SIM_APP.openDev('SW-T1', 'main')); await p.waitForTimeout(300); await p.keyboard.press('Enter'); await p.waitForTimeout(300); await p.keyboard.type('sho'); await p.keyboard.press('Tab');
  chk('Tab dans un terminal : complète', /show/.test(await p.locator('.term .tline').last().innerText())); await p.keyboard.press('Shift+Tab'); chk('Maj + Tab : sort du terminal', await p.evaluate(() => !document.activeElement.classList.contains('tin')), await act());
  /* un clic dans nano laisse le clavier à l'éditeur */
  await p.evaluate(() => SIM_APP.openDev('SRV-LNX', 'main')); await p.waitForTimeout(300); for (const t of ['root', await p.evaluate(() => SIM_APP.run.W.d('SRV-LNX').pwds.root), 'nano /tmp/x']) { await p.keyboard.type(t); await p.keyboard.press('Enter'); await p.waitForTimeout(400); }
  await p.locator('.ntext').click(); await p.waitForTimeout(80); await p.keyboard.type('abc'); chk('nano : un clic dans le texte garde la frappe dans l’éditeur', await p.locator('.ntext').inputValue() === 'abc', await p.locator('.ntext').inputValue());
  /* onglet d'équipement : Suppr ferme */
  const n = await p.locator('.tabs .tab').count(); await p.locator('.tabs .tab.on').focus(); await p.keyboard.press('Delete'); chk('Suppr : onglet d’équipement fermé', await p.locator('.tabs .tab').count() === n - 1);
  await p.keyboard.press('Home'); await p.keyboard.press('Delete'); chk('Suppr sur un site : sans effet', await p.locator('.tabs .tab').count() === n - 1);
  await p.evaluate(() => { SIM_APP.run.m.giveUp(); SIM_APP.run.finish(); }); await p.waitForTimeout(400); chk('débrief : tout est atteignable', !(await mute()).length, await mute());
  await p.evaluate(() => { document.querySelectorAll('.overlay').forEach(o => o.remove()); SIM_APP.home(); }); await p.waitForTimeout(300); chk('accueil : tout est atteignable', !(await mute()).length, await mute());
  chk('aucune erreur', !errs.length, errs.slice(0, 5));
  await b.close(); console.log(ok ? 'OK' : 'ÉCHEC'); process.exit(ok ? 0 : 1);
})();
