/* ============================================================================
   Relevé de fluidité : images par seconde, à l'écran, pendant qu'on joue. Éteint par défaut (aucun coût).
   S'allume avec #fps dans l'adresse, avec le bouton « Images par seconde » de « Outils et options », ou d'office dans une version d'essai (window.EDIVN_FPS = 1).
   Une moyenne cache les saccades : on relève aussi, étape par étape, l'image la plus longue et le nombre d'images de plus de 34 ms (deux rafraîchissements manqués à 60 Hz).
   Le nom de la carte graphique vue par le navigateur révèle une accélération matérielle désactivée (« SwiftShader », « Basic Render »). Rien n'est envoyé : le relevé se copie à la main.
   ============================================================================ */
(function (g) {
'use strict';
const SIM = g.SIM, UI = SIM.ui = SIM.ui || {}, doc = g.document; const F = UI.fps = { on: false };
if (!doc) return;
const h = UI.h, STEPS = ['Écran d’entrée', 'Clic sur Jouer', 'Accueil', 'En jeu']; let box = null, out = null, raf = 0, last = 0, shown = 0, D = {}, win = [], gpu = null;
F.step = () => { const en = doc.querySelector('.en-root'); if (en) return en.classList.contains('en-cine') ? STEPS[1] : STEPS[0]; return doc.querySelector('.screen.home') ? STEPS[2] : STEPS[3]; };
F.gpu = () => {
  if (gpu !== null) return gpu; gpu = 'indisponible';
  try { const c = doc.createElement('canvas').getContext('webgl'); if (c) { const e = c.getExtension('WEBGL_debug_renderer_info'); gpu = String(c.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : c.RENDERER)); const l = c.getExtension('WEBGL_lose_context'); if (l) l.loseContext(); } } catch (e) { /* WebGL coupé */ }
  return gpu;
};
F.soft = () => /swiftshader|llvmpipe|basic render|software|indisponible/i.test(F.gpu());
/* un relevé : { n, sum, max, long, all } ; « 1 % le plus lent » = moyenne des images les plus longues */
F.stats = a => { if (!a || !a.length) return null; const s = a.slice().sort((x, y) => y - x), k = Math.max(1, Math.round(s.length / 100)), sum = l => l.reduce((x, y) => x + y, 0); return { n: s.length, ips: Math.round(1000 * s.length / sum(s)), bas: Math.round(1000 * k / sum(s.slice(0, k))), max: Math.round(s[0]), long: s.filter(x => x > 34).length }; };
F.report = () => {
  const L = ['EDIVN-LAB, relevé de fluidité', 'Carte graphique : ' + F.gpu() + (F.soft() ? ' (pas d’accélération matérielle)' : ''), 'Fenêtre : ' + g.innerWidth + ' × ' + g.innerHeight + ', échelle ' + (g.devicePixelRatio || 1) + ', ' + ((g.navigator && g.navigator.hardwareConcurrency) || '?') + ' cœurs', 'Entrée : ' + (F.mode || 'non vue') + (UI.gfx ? ', ' + UI.gfx.label() : '')];
  STEPS.forEach(k => { const s = F.stats(D[k]); if (s) L.push(k + ' : ' + s.ips + ' images/s, 1 % le plus lent ' + s.bas + ', image la plus longue ' + s.max + ' ms, ' + s.long + ' image' + (s.long > 1 ? 's' : '') + ' de plus de 34 ms sur ' + s.n); });
  return L.join('\n');
};
function tick(now) {
  if (!F.on) return; raf = g.requestAnimationFrame(tick); const d = now - last; last = now; if (d <= 0 || d > 5000) return;
  const k = F.step(), a = D[k] || (D[k] = []); a.push(d); if (a.length > 20000) a.splice(0, 5000); win.push(d); if (win.length > 90) win.shift();
  if (UI.entry && UI.entry.gl !== undefined && doc.querySelector('.en-root')) F.mode = UI.entry.gl ? 'carte graphique' : 'calques HTML';
  if (now - shown > 500) { shown = now; const s = F.stats(win); out.textContent = s.ips + ' images/s · la plus longue ' + s.max + ' ms'; box.classList.toggle('bad', s.ips < 40); }
}
function hidden() { if (F.on) last = g.performance.now(); }
F.start = () => {
  if (F.on) return; F.on = true; D = {}; win = []; last = g.performance.now(); out = h('span.fpsn', '…');
  const copy = h('button.fpsb', { type: 'button', on: { click: () => { const t = F.report(), ok = () => { copy.textContent = 'Copié'; setTimeout(() => { copy.textContent = 'Copier le relevé'; }, 1500); };
    const old = () => { const a = h('textarea', { style: 'position:fixed;opacity:0' }); a.value = t; doc.body.appendChild(a); a.select(); try { doc.execCommand('copy'); ok(); } catch (e) { /* refusé */ } a.remove(); };
    if (g.navigator.clipboard && g.isSecureContext) g.navigator.clipboard.writeText(t).then(ok, old); else old(); } } }, 'Copier le relevé');
  box = h('div.fpsbox', { role: 'group', 'aria-label': 'Relevé de fluidité' }, out, copy, h('button.fpsb', { type: 'button', 'aria-label': 'Fermer le relevé', on: { click: F.stop } }, '×')); doc.body.appendChild(box);
  doc.addEventListener('visibilitychange', hidden); raf = g.requestAnimationFrame(tick);
};
F.stop = () => { if (!F.on) return; F.on = false; g.cancelAnimationFrame(raf); doc.removeEventListener('visibilitychange', hidden); box.remove(); box = null; };
F.toggle = () => { if (F.on) F.stop(); else F.start(); };
F.auto = () => { if (g.EDIVN_FPS || /fps/.test(String(g.location && g.location.hash))) F.start(); };
})(typeof window !== 'undefined' ? window : globalThis);
