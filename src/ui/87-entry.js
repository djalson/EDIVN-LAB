/* ============================================================================
   Écran d'entrée : « le bureau de l'administrateur, la nuit », affiché une fois au démarrage, avant l'accueil.
   Calques WebP (assets/entry/, embarqués en data: URI dans UI.ENTRY par build.js) empilés dans une trame 1920x1080 mise à l'échelle « cover » à la main,
   parallaxe douce (souris, ou inclinaison de l'appareil sans demande de permission), avatar animé par pièces (tête, respiration, avant-bras),
   LED du manifeste, vapeur de la tasse (CSS). Les écrans sont du vrai HTML plaqué sur les quadrilatères du manifeste (CSS matrix3d).
   Le terminal de l'écran TAPE seulement des commandes puis les efface : aucune sortie n'y est écrite à l'avance (règle du dépôt).
   Repli : la page s'affiche tout de suite (fond + carte HTML) ; si les images échouent ou si l'écran 3D est trop petit pour être lu, la carte plate suffit.
   Ne s'affiche pas : navigator.webdriver (tests automatisés), #legacy, #sans-entree, ou déjà vue dans cette session (sessionStorage). #entree la force.
   Le même module fournit le recadrage `crops.banner` du manifeste au bandeau de l'accueil (UI.entry.banner).
   ============================================================================ */
(function (g) {
'use strict';
const SIM = g.SIM, UI = SIM.ui = SIM.ui || {}, h = UI.h; const doc = g.document;
const E = UI.entry = {};
const FLAG = 'edivn-entree-vue';
const AMP = 26;               /* amplitude de la parallaxe, en pixels de la trame, pour depth = 1 */
const OVERSCAN = 1.03;        /* la trame déborde un peu : la parallaxe ne découvre jamais le bord du fond */
const MIN_PX = 10;            /* texte principal projeté sur l'écran 3D : en dessous de ce corps à l'écran, on bascule sur la carte plate */
const MAP_MINFONT = 18;       /* corps du texte principal de la page d'écran (accroche), en pixels virtuels (voir 34-entry.css) ; le reste est à 14 px virtuels ou plus */
const SCR_W = 640;            /* repère virtuel de l'écran principal : 640 x 360 (16:9) */
const MOB_W = 1000;           /* mobile portrait : largeur de la trame montrée (avatar entier + début de l'écran), en pixels de la trame */
const MOB_X = 240;            /* … à partir de cette abscisse de la trame (le crops.mobile du manifeste n'est pas utilisé : il est calculé ici d'après la hauteur de la carte) */
const CMDS = ['ping 192.168.1.1', 'ipconfig /all', 'nslookup intranet'];   /* commandes seulement : jamais de sortie */

const hash = () => String((g.location && g.location.hash) || '');
const reduced = () => { try { return !!g.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
const seen = () => { try { return g.sessionStorage.getItem(FLAG) === '1'; } catch (e) { return false; } };
const markSeen = () => { try { g.sessionStorage.setItem(FLAG, '1'); } catch (e) { /* stockage indisponible : l'entrée se remontrera au prochain démarrage */ } };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* #legacy et #sans-entree : jamais. #entree : toujours. Sinon : pas pour un navigateur piloté (tests), pas deux fois dans la session. */
E.shouldShow = () => {
  if (!doc) return false;
  if (/legacy|sans-entree/.test(hash())) return false;
  if (/^#entree/.test(hash())) return true;
  if (g.navigator && g.navigator.webdriver) return false;
  return !seen();
};

/* ------------------------------------------------------------------ géométrie : quadrilatère → rectangle (homographie) */
/* Matrice CSS matrix3d qui envoie le rectangle (0,0)-(w,h) sur le quadrilatère q (HG, HD, BD, BG, en pixels), à poser avec transform-origin: 0 0. */
function quadToMatrix3d(q, w, hh) {
  const src = [[0, 0], [w, 0], [w, hh], [0, hh]], A = [], B = [];
  for (let i = 0; i < 4; i++) {
    const x = src[i][0], y = src[i][1], u = q[i][0], v = q[i][1];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); B.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); B.push(v);
  }
  const n = 8;
  for (let i = 0; i < n; i++) {
    let p = i; for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r;
    const ta = A[i]; A[i] = A[p]; A[p] = ta; const tb = B[i]; B[i] = B[p]; B[p] = tb;
    for (let r = i + 1; r < n; r++) { const f = A[r][i] / A[i][i]; for (let c = i; c < n; c++) A[r][c] -= f * A[i][c]; B[r] -= f * B[i]; }
  }
  const x = new Array(n);
  for (let i = n - 1; i >= 0; i--) { let s = B[i]; for (let c = i + 1; c < n; c++) s -= A[i][c] * x[c]; x[i] = s / A[i][i]; }
  const a = x[0], b = x[1], c = x[2], d = x[3], e = x[4], f = x[5], gg = x[6], hh2 = x[7];
  return 'matrix3d(' + [a, d, 0, gg, b, e, 0, hh2, 0, 0, 1, 0, c, f, 0, 1].map(v => +v.toFixed(8)).join(',') + ')';
}
E.quadToMatrix3d = quadToMatrix3d;
const quadWidth = q => (Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]) + Math.hypot(q[2][0] - q[3][0], q[2][1] - q[3][1])) / 2;

/* ------------------------------------------------------------------ calques : chargement asynchrone, mis en cache */
let loading = null;
E.hasAssets = () => !!(UI.ENTRY && UI.ENTRY.manifest && UI.ENTRY.layers);
E.load = () => loading || (loading = new Promise((ok, ko) => {
  if (!E.hasAssets()) { ko(new Error('calques absents')); return; }
  const D = UI.ENTRY, imgs = {};
  Promise.all(Object.keys(D.layers).map(n => {
    const im = new Image(); im.decoding = 'async'; im.src = D.layers[n]; imgs[n] = im;
    return typeof im.decode === 'function' ? im.decode() : new Promise((res, rej) => { im.onload = res; im.onerror = () => rej(new Error('image')); });
  })).then(() => ok(imgs), e => { loading = null; ko(e); });
}));
const baseName = f => String(f).replace(/^.*\//, '').replace(/\.webp$/, '');

/* ------------------------------------------------------------------ textes */
const facts = () => {
  let n = 187, comb = 157, ch = 11;
  try {
    n = SIM.faults.length; ch = (SIM.CHAPTERS || []).length || ch;
    const retired = (SIM.UNPROVEN_FAULTS || []).filter(u => u.retired).map(u => u.fault);
    const pools = SIM.game.LEVELS.filter(l => l.faults > 1).map(l => SIM.faults.filter(f => (l.pool ? l.pool.indexOf(f.level) >= 0 : f.level >= 2 && f.level <= 4) && retired.indexOf(f.id) < 0).length);
    if (pools.length) comb = Math.max.apply(null, pools);
  } catch (e) { /* valeurs par défaut */ }
  return [n + ' pannes de base, dont ' + comb + ' se combinent aux niveaux avancés', ch + ' chapitres de campagne', 'Jouable dans le navigateur, sans installation'];
};
const HOOK = ['Le ticket est flou, la panne est réelle. ', 'À toi de la trouver.'];
const SUB = 'Simulateur de pannes d’infrastructure pour la formation TSSR';
const FOOT = 'Projet personnel conçu pendant une formation TSSR option cybersécurité';

/* ------------------------------------------------------------------ écran d'entrée */
E.show = function (app) {
  const D = UI.ENTRY, M = D && D.manifest, fr = (M && M.frame) || { w: 1920, h: 1080 };
  const still = reduced(); let done = false, raf = 0, imgs = null, scene = null;
  const marks = facts();
  const title = cls => h('h1' + (cls || ''), h('span.en-glitch', { 'data-t': 'EDIVN_LAB' }, 'EDIVN_LAB'));
  const hook = () => h('p.en-hook', HOOK[0], h('b', HOOK[1]));
  const list = () => h('ul.en-marks', marks.map(t => h('li', t)));
  const go = () => leave(() => app.home());
  const tour = () => leave(() => app.startTour());
  const goBtn = () => h('button.en-go', { type: 'button', on: { click: go } }, h('span', 'Entrer'), h('i', { 'aria-hidden': 'true' }, '▶'));
  const tourBtn = () => h('button.en-tour', { type: 'button', on: { click: tour } }, 'Revoir le tutoriel');

  /* carte plate : mêmes textes, toujours utilisable (mobile, écran 3D trop petit, images indisponibles) */
  const card = h('section.en-card', title('.en-title'), hook(), h('p.en-sub', SUB), list(), h('div.en-actions', goBtn(), tourBtn()));
  const foot = h('footer.en-foot', FOOT);
  /* barre des trois repères chiffrés : en HTML net sous l'écran projeté (la carte plate, elle, les porte déjà) */
  const bar = h('ul.en-bar3', marks.map(t => h('li', t)));

  /* page de l'écran principal, dessinée dans un repère de 640x360 (corps ≥ 14 px, titre 52 px, bouton 50 px de haut) puis plaquée en perspective */
  const typed = h('span.en-typed'), prompt = h('span.en-prompt', 'C:\\Users\\poste14>');
  const sHook = hook(); sHook.lastChild.appendChild(h('i.en-cur.en-cur-h'));
  const dots = () => [h('i'), h('i'), h('i')];
  const mainScr = h('div.en-scr.en-scr-main', { 'aria-hidden': 'true' },
    h('div.en-scr-grid',
      h('div.en-scr-l', title('.en-stitle'), sHook, h('p.en-sub', SUB), h('div.en-actions', goBtn(), tourBtn())),
      h('div.en-scr-r',
        h('div.en-win.en-ticket', h('div.en-bar', dots(), h('span', 'Ticket 0412 — Plus d’internet depuis ce matin')), h('div.en-wbody', h('p', 'Demandeur : utilisateur du poste 14'))),
        h('div.en-win.en-term', h('div.en-bar', dots(), h('span', 'Invite de commandes')), h('div.en-wbody', h('div.en-line', prompt, typed, h('i.en-cur')))))),
    h('div.en-task', h('i.en-start'), h('i'), h('i'), h('i'), h('b'), h('em')));
  const sideCv = h('canvas', { width: 360, height: 270 });
  const sideScr = h('div.en-scr.en-scr-side', { 'aria-hidden': 'true' }, sideCv);

  /* pile de calques */
  const stage = h('div.en-stage', { style: { width: fr.w + 'px', height: fr.h + 'px' } }); const parts = []; const vig = h('div.en-vig');
  const el = h('main.en-root', { 'aria-label': 'EDIVN Lab, écran d’entrée' }, h('div.en-scene', stage), vig, card, bar, foot);
  doc.body.appendChild(el);

  /* ---- disposition : cadrage « cover », bascule carte plate / écran projeté ---- */
  let sc = 1, ox = 0, oy = 0, mapped = false, vw = 0, vh = 0, portrait = false;
  const layout = () => {
    vw = el.clientWidth || g.innerWidth; vh = el.clientHeight || g.innerHeight;
    portrait = vw / vh < 0.9; el.classList.toggle('en-portrait', portrait); el.classList.toggle('en-short', vh < 560 && !portrait);
    if (portrait) {
      /* mobile : l'avatar (tête, épaules, chaise) et le début de l'écran occupent le haut, la carte plate la moitié basse sur un voile ; l'image est calée en bas sur la zone libre au-dessus de la carte */
      const ct = card.offsetTop, hs = clamp(ct + 0.09 * vh, 0.34 * vh, 0.7 * vh);
      sc = Math.min(vw / MOB_W * OVERSCAN, 0.64);
      ox = clamp(-MOB_X * sc, vw - fr.w * sc, 0); oy = Math.min(0, hs - fr.h * sc);
      el.style.setProperty('--ct', ct + 'px'); el.style.setProperty('--hs', Math.round(Math.min(hs, oy + fr.h * sc)) + 'px');
    } else {
      sc = Math.max(vw / fr.w, vh / fr.h) * OVERSCAN;
      /* centré ; on garde plutôt le haut de la trame (mur vide en haut : c'est là que se pose le texte), le sol en bas est sacrifié en premier */
      ox = clamp(vw / 2 - fr.w / 2 * sc, vw - fr.w * sc, 0); oy = clamp(-(fr.h * sc - vh) * (vh < 560 ? 0.45 : 0.3), vh - fr.h * sc, 0);
    }
    stage.style.transform = 'translate(' + ox.toFixed(1) + 'px,' + oy.toFixed(1) + 'px) scale(' + sc.toFixed(4) + ')';
    const q = M && M.screens && M.screens.find(s => s.id === 'main');
    const px = q ? quadWidth(q.quad) * sc / SCR_W * MAP_MINFONT : 0;      /* corps du texte principal (l'accroche), tel qu'il sera vu sur l'écran 3D */
    const inView = !!q && q.quad.every(p => { const X = ox + p[0] * sc, Y = oy + p[1] * sc; return X >= 6 && X <= vw - 6 && Y >= 6 && Y <= vh - 6; });
    const m = !!scene && !portrait && vw >= 900 && px >= MIN_PX && inView;
    if (m !== mapped || !el.classList.contains('en-ready')) { mapped = m; el.classList.toggle('en-mapped', m); el.classList.toggle('en-flat', !m); mainScr.setAttribute('aria-hidden', m ? 'false' : 'true'); mainScr.inert = !m; }
    el.classList.add('en-ready');
    E.minTextPx = px;
  };
  layout();
  let rt = 0; const onResize = () => { cancelAnimationFrame(rt); rt = requestAnimationFrame(() => { layout(); focusGo(); }); };
  g.addEventListener('resize', onResize);
  /* le focus va au bouton « Entrer » visible ; s'il est déjà dans la partie affichée (écran projeté ou carte plate), on n'y touche pas */
  const focusGo = () => { const part = mapped ? '.en-scr-main' : '.en-card', a = doc.activeElement; if (a && a !== doc.body && a.closest && a.closest(part) && el.contains(a)) return; const b = el.querySelector(part + ' .en-go'); if (b) { try { b.focus({ preventScroll: true }); } catch (e) { b.focus(); } } };
  focusGo();

  /* ---- sortie : zoom léger + fondu de 400 ms, l'accueil se construit dessous ---- */
  function leave(then) {
    if (done) return; done = true; markSeen(); cleanup();
    try { then(); } catch (e) { if (typeof console !== 'undefined') console.error(e); }
    if (still) { el.remove(); return; }
    el.classList.add('en-leaving'); setTimeout(() => el.remove(), 440);
  }
  function cleanup() { cancelAnimationFrame(raf); cancelAnimationFrame(rt); g.removeEventListener('resize', onResize); g.removeEventListener('pointermove', onMove); g.removeEventListener('deviceorientation', onTilt); doc.removeEventListener('visibilitychange', onVis); g.removeEventListener('keydown', onKey); }
  const onKey = e => { if (done || (e.key !== 'Enter' && e.key !== ' ') || e.target !== doc.body) return; e.preventDefault(); go(); };
  g.addEventListener('keydown', onKey);
  E.leave = () => leave(() => app.home());   /* pour les tests */
  E.el = el;

  /* ---- images : décodage asynchrone, apparition en fondu ; en cas d'échec la carte plate reste ---- */
  E.load().then(L => { if (done) return; imgs = L; build(); }, () => { el.classList.add('en-nopic'); });

  /* parallaxe : cible (souris ou inclinaison), valeur lissée */
  const tgt = { x: 0, y: 0 }, cur = { x: 0, y: 0 };
  function onMove(e) { tgt.x = clamp((e.clientX / (vw || 1)) * 2 - 1, -1, 1); tgt.y = clamp((e.clientY / (vh || 1)) * 2 - 1, -1, 1); }
  function onTilt(e) { if (e.gamma === null || e.gamma === undefined) return; tgt.x = clamp(e.gamma / 22, -1, 1); tgt.y = clamp(((e.beta || 45) - 45) / 22, -1, 1); }
  const frames = { n: 0, avg: 0, max: 0 }; E.stats = frames;
  let t0 = 0, last = 0, visible = !doc.hidden;
  function onVis() { visible = !doc.hidden; if (visible && !raf && !still && !done && scene) raf = requestAnimationFrame(tick); }
  doc.addEventListener('visibilitychange', onVis);

  function build() {
    const byId = {}; M.layers.forEach(l => { byId[l.id] = l; });
    const mk = (l, extra) => { const im = imgs[baseName(l.file)].cloneNode(); im.alt = ''; im.draggable = false; Object.assign(im.style, { left: l.x + 'px', top: l.y + 'px', width: l.w + 'px', height: l.h + 'px' }); im.className = 'en-img' + (extra ? ' ' + extra : ''); return im; };
    const grp = (depth, ...kids) => { const d = h('div.en-grp', ...kids); stage.appendChild(d); const p = { el: d, depth, last: '' }; parts.push(p); return d; };
    const A = M.avatar || {}, ad = (byId.avatar_body && byId.avatar_body.depth) || 0.55;
    /* fond + LED du fond ; bureau + écrans + vapeur ; avatar ; avant-plan. Une LED suit le calque qui la porte (champ « layer » du manifeste, sinon : le bureau si elle est dans sa boîte, sinon le fond). */
    const bgG = grp(byId.bg.depth), deskG = grp(byId.desk.depth), avG = grp(ad), fgG = grp(byId.fg.depth);
    bgG.appendChild(mk(byId.bg)); deskG.appendChild(mk(byId.desk));
    const inBox = (l, p) => p.x >= l.x && p.x <= l.x + l.w && p.y >= l.y && p.y <= l.y + l.h;
    (M.leds || []).forEach(L => {
      const host = L.layer === 'bg' ? bgG : L.layer === 'desk' ? deskG : (inBox(byId.desk, L) ? deskG : bgG); const r = L.r || 2.5; const per = L.period_s || 2;
      host.appendChild(h('i.en-led', { style: { left: (L.x - r) + 'px', top: (L.y - r) + 'px', width: (2 * r) + 'px', height: (2 * r) + 'px', background: L.color, boxShadow: '0 0 ' + (r * 3) + 'px ' + L.color, animationDuration: per + 's', animationDelay: (-(L.phase || 0) * per).toFixed(2) + 's' } }));
    });
    if (M.steam) deskG.appendChild(h('div.en-steam', { style: { left: M.steam.x + 'px', top: M.steam.y + 'px' } }, h('i'), h('i'), h('i')));
    /* écrans : HTML plaqué par matrix3d dans le calque du bureau (ils suivent sa parallaxe) */
    const place = (id, node, w, hh) => { const s = M.screens.find(x => x.id === id); if (!s) return; node.style.width = w + 'px'; node.style.height = hh + 'px'; node.style.transform = quadToMatrix3d(s.quad, w, hh); deskG.appendChild(node); };
    const asp = id => { const s = M.screens.find(x => x.id === id); return s && s.aspect ? s.aspect[1] / s.aspect[0] : 9 / 16; };
    place('main', mainScr, SCR_W, Math.round(SCR_W * asp('main'))); place('side', sideScr, 360, Math.round(360 * asp('side')));
    /* avatar par pièces : corps, tête (+ tête tournée), avant-bras ; la respiration porte les calques listés dans breathe.layers */
    const br = A.breathe || {}; const brIds = br.layers || ['avatar_body', 'avatar_head'];
    const brG = h('div.en-grp.en-fill', { style: { transformOrigin: ((br.pivot || [0, 0])[0]) + 'px ' + ((br.pivot || [0, 0])[1]) + 'px' } }); avG.appendChild(brG);
    const hostFor = id => (brIds.indexOf(id) >= 0 ? brG : avG);
    hostFor('avatar_body').appendChild(mk(byId.avatar_body));
    const hd = A.head || {}; const hp = hd.pivot || [0, 0];
    const headG = h('div.en-grp.en-fill', { style: { transformOrigin: hp[0] + 'px ' + hp[1] + 'px' } }); hostFor('avatar_head').appendChild(headG);
    headG.appendChild(mk(byId.avatar_head)); let lookImg = null;
    const lk = byId.avatar_head_look || (imgs.avatar_head_look && Object.assign({ file: 'avatar_head_look.webp' }, byId.avatar_head));
    if (lk && imgs[baseName(lk.file)]) { lookImg = mk(lk, 'en-look'); headG.appendChild(lookImg); }
    const ar = A.arm || { frames: [] }; const armImgs = ar.frames.map(f => mk({ file: f, x: ar.x, y: ar.y, w: ar.w, h: ar.h }, 'en-arm'));
    const armHost = hostFor('avatar_arm'); armImgs.forEach((im, i) => { im.style.visibility = i ? 'hidden' : 'visible'; armHost.appendChild(im); });
    fgG.appendChild(mk(byId.fg));
    parts.forEach(p => { p.el.style.willChange = 'transform'; });
    scene = { brG, headG, lookImg, armImgs, hd, br, ar };
    layout(); focusGo();
    requestAnimationFrame(() => el.classList.add('en-pic'));
    drawSide(0);
    if (still) { typed.textContent = CMDS[1]; return; }
    g.addEventListener('pointermove', onMove, { passive: true });
    if ('DeviceOrientationEvent' in g && typeof g.DeviceOrientationEvent.requestPermission !== 'function') g.addEventListener('deviceorientation', onTilt, { passive: true });
    raf = requestAnimationFrame(tick);
  }

  /* ---- courbes de l'écran secondaire : dessinées, sans chiffres ni légendes ---- */
  const cx = sideCv.getContext && sideCv.getContext('2d');
  function drawSide(t) {
    if (!cx) return; const w = sideCv.width, hh = sideCv.height;
    cx.fillStyle = '#0d0a24'; cx.fillRect(0, 0, w, hh);
    cx.strokeStyle = 'rgba(120,100,220,.22)'; cx.lineWidth = 1; cx.beginPath();
    for (let i = 1; i < 6; i++) { cx.moveTo(0, i * hh / 6); cx.lineTo(w, i * hh / 6); } for (let i = 1; i < 8; i++) { cx.moveTo(i * w / 8, 0); cx.lineTo(i * w / 8, hh); } cx.stroke();
    const cols = ['#22d3ee', '#a855f7', '#f0abfc'];
    cols.forEach((col, k) => {
      cx.strokeStyle = col; cx.lineWidth = 3; cx.shadowColor = col; cx.shadowBlur = 8; cx.beginPath();
      for (let x = 0; x <= w; x += 6) { const u = x / w * 6.2 + t * (0.5 + k * 0.17) + k * 2; const y = hh * (0.28 + 0.2 * k) + Math.sin(u) * hh * 0.1 + Math.sin(u * 2.3 + k) * hh * 0.045; if (x) cx.lineTo(x, y); else cx.moveTo(x, y); }
      cx.stroke();
    });
    cx.shadowBlur = 0;
  }

  /* ---- boucle d'animation (< 4 ms par image, en pause quand l'onglet est caché) ---- */
  let armState = { mode: 'rest', until: 1.2, frame: 0, nextFrame: 0 }, lookState = { on: false, until: 6 + Math.random() * 6 }, cmd = { i: 0, t: 0 };
  let lastType = '', lastSide = 0;
  function tick(now) {
    raf = 0; if (done || !visible) return;
    const s0 = performance.now(); if (!t0) { t0 = now; last = now; }
    const t = (now - t0) / 1000, dt = Math.min(0.1, (now - last) / 1000); last = now;
    /* parallaxe lissée */
    const k = 1 - Math.exp(-dt * 5); cur.x += (tgt.x - cur.x) * k; cur.y += (tgt.y - cur.y) * k;
    parts.forEach(p => { const v = 'translate3d(' + (-cur.x * AMP * p.depth).toFixed(2) + 'px,' + (-cur.y * AMP * 0.6 * p.depth).toFixed(2) + 'px,0)'; if (v !== p.last) { p.el.style.transform = v; p.last = v; } });
    if (scene) {
      const S = scene, br = S.br, hd = S.hd;
      /* respiration : léger scale du corps et de la tête autour du pivot */
      const bs = 1 + (br.scale || 0.006) * (0.5 + 0.5 * Math.sin(2 * Math.PI * t / (br.period_s || 4.5)));
      const b = 'scale(' + bs.toFixed(5) + ')'; if (b !== S.bLast) { S.brG.style.transform = b; S.bLast = b; }
      /* tête : oscillation de quelques degrés autour du pivot (deux périodes mêlées, pas de mouvement mécanique) ; à 70 % de rot_deg du manifeste : à +3° un filet sombre de 1 px apparaît entre la capuche de la tête et celle du corps */
      const per = hd.period_s || 7, rot = (hd.rot_deg || 3) * 0.7 * (0.65 * Math.sin(2 * Math.PI * t / per) + 0.35 * Math.sin(2 * Math.PI * t / (per * 0.43) + 1.3));
      const r = 'rotate(' + rot.toFixed(3) + 'deg)'; if (r !== S.rLast) { S.headG.style.transform = r; S.rLast = r; }
      /* de temps en temps la tête se tourne vers la caméra (si le calque existe) */
      if (S.lookImg && t > lookState.until) { lookState.on = !lookState.on; lookState.until = t + (lookState.on ? 2.2 : 9 + Math.random() * 9); S.lookImg.classList.toggle('on', lookState.on); S.headG.firstChild.style.opacity = lookState.on ? '0' : '1'; }
      /* avant-bras : 4 poses à ~6 images/s, par rafales irrégulières séparées de pauses */
      const A = armState;
      if (t > A.until) {
        if (A.mode === 'rest') { A.mode = 'type'; A.until = t + 1 + Math.random() * 2.5; A.nextFrame = t; } else { A.mode = 'rest'; A.until = t + 0.8 + Math.random() * 3.2; setArm(S, 0); }
      }
      if (A.mode === 'type' && t >= A.nextFrame) { let f; do { f = 1 + Math.floor(Math.random() * (S.armImgs.length - 1 || 1)); } while (f === A.frame && S.armImgs.length > 2); if (Math.random() < 0.18) f = 0; setArm(S, f); A.nextFrame = t + (1 / (S.ar.fps || 6)) * (0.8 + Math.random() * 0.5); }
    }
    /* terminal : tape une commande, attend, l'efface, passe à la suivante */
    const c = CMDS[cmd.i % CMDS.length]; const tt = t - cmd.t; const typeT = c.length * 0.085, hold = 1.7, eraseT = c.length * 0.03;
    let txt; if (tt < typeT) txt = c.slice(0, Math.floor(tt / 0.085)); else if (tt < typeT + hold) txt = c; else if (tt < typeT + hold + eraseT) txt = c.slice(0, c.length - Math.floor((tt - typeT - hold) / 0.03)); else if (tt < typeT + hold + eraseT + 0.6) txt = ''; else { cmd.i++; cmd.t = t; txt = ''; }
    if (txt !== lastType) { typed.textContent = txt; lastType = txt; }
    /* courbes : ~5 images/s */
    if (t - lastSide > 0.2) { lastSide = t; drawSide(t); }
    const ms = performance.now() - s0; frames.n++; frames.avg += (ms - frames.avg) * 0.05; if (ms > frames.max) frames.max = ms;
    raf = requestAnimationFrame(tick);
  }
  function setArm(S, f) { if (armState.frame === f) return; S.armImgs[armState.frame].style.visibility = 'hidden'; S.armImgs[f].style.visibility = 'visible'; armState.frame = f; }
  if (still) typed.textContent = CMDS[1];
  return el;
};

/* ------------------------------------------------------------------ bandeau de l'accueil : recadrage `crops.banner` du même décor */
/* Remplit `band` d'un composite canvas des calques recadrés (fond, bureau, avatar, avant-plan) et de zones cliquables pour les chats cachés.
   Retourne false si les calques ne sont pas embarqués. `wire(el)` branche les chats, `fallback()` est appelé si le décodage échoue. */
/* Recadrage du bandeau : calculé ici d'après l'écran et l'avatar (le `crops.banner` du manifeste est ignoré : il coupait le haut de l'écran).
   Toute la largeur de la trame, depuis un peu sous le haut de l'écran principal : mur vide en haut (le titre de l'accueil s'y pose), tête, épaules et écran dessous. */
const BANNER_RATIO = 0.1943;   /* hauteur / largeur du recadrage (≈ 5,15:1) ; la hauteur du bandeau suit (35-home.css : 19,4 vw) */
E.bannerCrop = M => {
  const fr = M.frame || { w: 1920, h: 1080 }, q = (M.screens || []).find(s => s.id === 'main');
  const top = q ? Math.min.apply(null, q.quad.map(p => p[1])) : 224, h = Math.round(fr.w * BANNER_RATIO);
  return { x: 0, y: clamp(Math.round(top + 30), 0, fr.h - h), w: fr.w, h };
};
E.banner = function (band, wire, fallback) {
  if (!E.hasAssets()) return false;
  const M = UI.ENTRY.manifest, c = E.bannerCrop(M), A = M.avatar || {}, hd = (A.head || {}).pivot || [c.x + c.w * 0.35, c.y];
  const main = (M.screens || []).find(s => s.id === 'main'); const mx = main ? main.quad.reduce((a, p) => a + p[0], 0) / 4 : hd[0];
  const focusMid = clamp(((hd[0] + mx) / 2 - c.x) / c.w, 0, 1), focusHead = clamp((hd[0] + 40 - c.x) / c.w, 0, 1), focusY = 0.55;   /* bandeau plus court que le recadrage (écrans larges) : on sacrifie le haut de l'écran avant les épaules */
  const inner = h('div.hb3-in', { style: { aspectRatio: c.w + ' / ' + c.h } });
  const cv = h('canvas.hb3-cv', { width: c.w, height: c.h, 'aria-hidden': 'true' }); inner.appendChild(cv);
  /* chats cachés : positions du manifeste (`cats.c1`, `cats.c2`, en pixels de la trame) ou, à défaut, deux endroits discrets du décor : sous l'écran principal, et derrière l'écran secondaire (hors du bloc « Technicien » à droite) */
  const spots = [['c1', 'Chat caché sur le bureau', 860, 585], ['c2', 'Chat caché derrière l’écran', 1590, 452]];
  spots.forEach(([id, label, fx, fy]) => {
    const P = M.cats && M.cats[id] ? M.cats[id] : { x: fx, y: fy };
    const p = [clamp((P.x - c.x) / c.w, 0.03, 0.97), clamp((P.y - c.y) / c.h, 0.06, 0.9)];
    inner.appendChild(h('button.hcatg.hspot', { type: 'button', 'data-cat': id, 'aria-label': label, style: { left: (p[0] * 100).toFixed(2) + '%', top: (p[1] * 100).toFixed(2) + '%' } }, UI.pixel('cat', 2)));
  });
  band.classList.add('hb3'); band.appendChild(inner);
  /* cadrage « cover » à la main, centré sur l'avatar et l'écran : la boîte interne déborde, elle n'est jamais déformée */
  const fit = () => {
    const bw = band.clientWidth, bh = band.clientHeight; if (!bw || !bh) return;
    const s = Math.max(bw / c.w, bh / c.h), W = c.w * s, H = c.h * s, focusX = W > bw * 2 ? focusHead : focusMid;   /* bandeau étroit (mobile) : on garde l'avatar plutôt que le milieu */
    inner.style.width = W + 'px'; inner.style.height = H + 'px';
    inner.style.left = clamp(W > bw * 2 ? -(hd[0] - c.x - 260) * s : bw / 2 - focusX * W, bw - W, 0) + 'px';   /* bandeau étroit : l'avatar entier à gauche, le début de l'écran à droite */ inner.style.top = clamp(bh * 0.5 - focusY * H, bh - H, 0) + 'px';
  };
  fit(); if (g.ResizeObserver) { const ro = new g.ResizeObserver(fit); ro.observe(band); } else g.addEventListener('resize', fit);
  wire(band);
  E.load().then(L => {
    const ctx = cv.getContext('2d'); const order = ['bg', 'desk', 'avatar_body', 'avatar_head']; const byId = {}; M.layers.forEach(l => { byId[l.id] = l; });
    order.forEach(id => { const l = byId[id]; if (l && L[baseName(l.file)]) ctx.drawImage(L[baseName(l.file)], l.x - c.x, l.y - c.y, l.w, l.h); });
    if (A.arm && A.arm.frames && L[baseName(A.arm.frames[0])]) ctx.drawImage(L[baseName(A.arm.frames[0])], A.arm.x - c.x, A.arm.y - c.y, A.arm.w, A.arm.h);
    if (byId.fg && L[baseName(byId.fg.file)]) ctx.drawImage(L[baseName(byId.fg.file)], byId.fg.x - c.x, byId.fg.y - c.y, byId.fg.w, byId.fg.h);
    /* écrans allumés : l'écran principal (titre et fenêtres) et l'écran secondaire (courbes), en approximation affine du quadrilatère (assez fidèle : écrans quasi frontaux) */
    const scr = (id, w, hh, paint) => { const q = (M.screens || []).find(x => x.id === id); if (!q) return; const Q = q.quad; ctx.save(); ctx.beginPath(); Q.forEach((p, i) => { if (i) ctx.lineTo(p[0] - c.x, p[1] - c.y); else ctx.moveTo(p[0] - c.x, p[1] - c.y); }); ctx.closePath(); ctx.clip();
      ctx.setTransform((Q[1][0] - Q[0][0]) / w, (Q[1][1] - Q[0][1]) / w, (Q[3][0] - Q[0][0]) / hh, (Q[3][1] - Q[0][1]) / hh, Q[0][0] - c.x, Q[0][1] - c.y); paint(w, hh); ctx.restore(); };
    scr('main', SCR_W, 360, (w, hh) => {   /* même repère 640x360 que la page de l'entrée ; ici sans le titre (celui de l'accueil est à côté) : barres d'accroche, fenêtres du ticket et du terminal */
      const gr = ctx.createLinearGradient(0, 0, w, hh); gr.addColorStop(0, '#1b1155'); gr.addColorStop(1, '#0a0722'); ctx.fillStyle = gr; ctx.fillRect(0, 0, w, hh);
      [[28, 120, 250, 12, .26], [28, 146, 200, 10, .18], [28, 170, 226, 10, .18], [28, 216, 118, 34, .32]].forEach(r => { ctx.fillStyle = 'rgba(168,85,247,' + r[4] + ')'; ctx.fillRect(r[0], r[1], r[2], r[3]); });
      ctx.fillStyle = '#1d1456'; ctx.fillRect(392, 56, 224, 76); ctx.fillStyle = '#31267a'; ctx.fillRect(392, 56, 224, 20); ctx.fillStyle = 'rgba(230,224,255,.55)'; ctx.fillRect(402, 94, 170, 7); ctx.fillRect(402, 110, 120, 7);
      ctx.fillStyle = '#07051a'; ctx.fillRect(392, 150, 224, 120); ctx.fillStyle = '#31267a'; ctx.fillRect(392, 150, 224, 20);
      ctx.font = '14px ui-monospace, Consolas, "DejaVu Sans Mono", monospace'; ctx.fillStyle = '#86efac'; ctx.fillText('C:\\Users\\poste14>', 400, 194); ctx.fillStyle = '#c9f5ff'; ctx.fillText('ipconfig /all', 400, 212);
    });
    scr('side', 360, 270, (w, hh) => { ctx.fillStyle = '#0d0a24'; ctx.fillRect(0, 0, w, hh); ['#22d3ee', '#a855f7', '#f0abfc'].forEach((col, k) => { ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.beginPath(); for (let x = 0; x <= w; x += 6) { const u = x / w * 6.2 + k * 2; const y = hh * (0.28 + 0.2 * k) + Math.sin(u) * hh * 0.1; if (x) ctx.lineTo(x, y); else ctx.moveTo(x, y); } ctx.stroke(); }); });
    (M.leds || []).forEach(l => { if (l.x >= c.x && l.x <= c.x + c.w && l.y >= c.y && l.y <= c.y + c.h) { ctx.fillStyle = l.color; ctx.shadowColor = l.color; ctx.shadowBlur = 8; ctx.beginPath(); ctx.arc(l.x - c.x, l.y - c.y, l.r || 2.5, 0, 6.2832); ctx.fill(); } });
    ctx.shadowBlur = 0; band.classList.add('hb3-on'); fit();
  }, () => { if (fallback) fallback(); });
  return true;
};
})(typeof window !== 'undefined' ? window : globalThis);
