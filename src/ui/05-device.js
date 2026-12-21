/* ============================================================================
   Appareil et accès : reconnaît l'écran étroit (html.phone) et l'écran tactile (html.touch), et fournit
   les gestes et l'accès au clavier que le reste de l'interface partage.
   - html.phone : mise en page à une colonne (src/css/44-phone.css), y compris sur une fenêtre étroite d'ordinateur ;
   - html.touch : barre de touches des terminaux, double appui et appui long pour les bureaux simulés ;
   - UI.keyable : rend atteignable au clavier un élément dessiné (carte, onglets, câblage).
   Rien ici ne touche au moteur ni aux pannes.
   ============================================================================ */
(function (g) {
'use strict';
const SIM = g.SIM, UI = SIM.ui;
const D = UI.device = { listeners: [] };
const mq = q => (g.matchMedia ? g.matchMedia(q) : { matches: false });
const PHONE = '(max-width: 760px), (max-height: 480px) and (pointer: coarse)', TOUCH = '(pointer: coarse)';
const mPhone = mq(PHONE), mTouch = mq(TOUCH);
D.phone = () => mPhone.matches;
D.touch = () => mTouch.matches;
D.onChange = fn => { D.listeners.push(fn); return () => { const i = D.listeners.indexOf(fn); if (i >= 0) D.listeners.splice(i, 1); }; };
const apply = () => { const c = document.documentElement.classList; c.toggle('phone', D.phone()); c.toggle('touch', D.touch()); };
const changed = () => { apply(); D.listeners.slice().forEach(f => f()); };
if (typeof document !== 'undefined') {
  apply();
  [mPhone, mTouch].forEach(m => { if (m.addEventListener) m.addEventListener('change', changed); });
}

/* Clavier à l'écran : quand la saisie est dans un terminal, l'application prend la hauteur restante pour que l'invite
   reste visible au-dessus du clavier. Pour un champ de fenêtre, le navigateur fait déjà défiler la page jusqu'au champ. */
const vv = g.visualViewport;
if (vv && typeof document !== 'undefined') {
  const root = document.documentElement;
  const fit = () => {
    const a = document.activeElement; const term = a && a.closest && a.closest('.term');
    const shrunk = term && D.touch() && vv.scale < 1.05 && vv.height < g.innerHeight - 80;
    if (shrunk) { root.style.setProperty('--app-h', Math.round(vv.height) + 'px'); root.classList.add('kbopen'); if (g.scrollY || vv.offsetTop) g.scrollTo(0, 0); } else { root.style.removeProperty('--app-h'); root.classList.remove('kbopen'); }
  };
  vv.addEventListener('resize', fit); document.addEventListener('focusin', () => setTimeout(fit, 60)); document.addEventListener('focusout', () => setTimeout(fit, 60));
}

/* ------------------------------------------------------------------ clavier : éléments dessinés */
/* Entrée ou Espace déclenche le clic de l'élément. Le libellé est celui que lit un lecteur d'écran. */
UI.keyable = function (el, label, role) {
  el.setAttribute('tabindex', '0'); el.setAttribute('role', role || 'button'); if (label) el.setAttribute('aria-label', label);
  el.addEventListener('keydown', e => { if (e.target !== el || (e.key !== 'Enter' && e.key !== ' ')) return; e.preventDefault(); e.stopPropagation(); el.click(); });
  return el;
};
/* Point d'ouverture d'un menu : le pointeur, ou l'élément lui-même quand le clic vient du clavier (coordonnées nulles). */
UI.clickPoint = function (e, el) {
  if (e && (e.clientX || e.clientY)) return { x: e.clientX, y: e.clientY };
  const t = el || (e && (e.currentTarget || e.target)); if (!t || !t.getBoundingClientRect) return { x: 200, y: 200 };
  const r = t.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
};

/* ------------------------------------------------------------------ gestes tactiles sur les bureaux simulés */
/* Un écran tactile n'a ni double-clic ni clic droit fiables d'un navigateur à l'autre : deux appuis rapprochés valent
   un double-clic, un appui long vaut un clic droit. Si le navigateur envoie déjà l'évènement, on n'en ajoute pas. */
if (typeof document !== 'undefined') {
  const ZONE = '.desk, .frig'; const inZone = t => t && t.closest && t.closest(ZONE);
  let last = null, seenDbl = 0, seenCtx = 0, press = null, eat = 0;
  const fire = (type, x, y, button) => { const t = document.elementFromPoint(x, y); if (t) t.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, view: g, clientX: x, clientY: y, button: button || 0, detail: 2 })); };
  document.addEventListener('dblclick', () => { seenDbl = Date.now(); }, true);
  document.addEventListener('contextmenu', () => { seenCtx = Date.now(); }, true);
  document.addEventListener('click', e => {
    if (!D.touch() || !e.isTrusted) return;
    if (eat && Date.now() - eat < 700) { eat = 0; e.preventDefault(); e.stopPropagation(); return; }
    if (!inZone(e.target) || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) { last = null; return; }
    const now = Date.now(), p = last; last = { t: now, x: e.clientX, y: e.clientY };
    if (p && now - p.t < 420 && Math.abs(p.x - e.clientX) < 24 && Math.abs(p.y - e.clientY) < 24) { last = null; const x = e.clientX, y = e.clientY; setTimeout(() => { if (Date.now() - seenDbl > 300) fire('dblclick', x, y); }, 30); }
  }, true);
  const stop = () => { if (press) { clearTimeout(press.id); press = null; } };
  document.addEventListener('touchstart', e => {
    stop(); eat = 0; if (e.touches.length !== 1 || !inZone(e.target) || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.closest('.term')) return;
    const t = e.touches[0]; const x = t.clientX, y = t.clientY, at = Date.now();
    press = { x, y, id: setTimeout(() => { press = null; if (seenCtx >= at) return; eat = Date.now(); fire('contextmenu', x, y, 2); }, 650) };
  }, { capture: true, passive: true });
  document.addEventListener('touchmove', e => { const t = e.touches[0]; if (press && (Math.abs(t.clientX - press.x) > 10 || Math.abs(t.clientY - press.y) > 10)) stop(); }, { capture: true, passive: true });
  document.addEventListener('touchend', () => { if (eat) eat = Date.now(); stop(); }, { capture: true, passive: true });
  document.addEventListener('touchcancel', stop, { capture: true, passive: true });
}
})(typeof globalThis !== 'undefined' ? globalThis : window);
