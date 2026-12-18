/* ============================================================================
   Écran d'entrée : « le bureau de l'administrateur, la nuit », avant l'accueil. Trois parcours :
   - première visite (aucun look enregistré) : écran « Commencer » par-dessus la scène (pseudo, « Jouer », « Personnaliser » : sweat, teint, cheveux avec aperçu en direct), puis cinématique complète (~5 s) ;
   - visites suivantes (une fois par session de navigation) : cinématique raccourcie (~2,5 s) avec le look et le pseudo enregistrés ; mouvement réduit : accueil direct ;
   - depuis l'accueil, « Changer d'avatar » rouvre le sélecteur (mode `edit`), sans cinématique.
   « Passer » est un vrai bouton visible dès le premier affichage (avant même le décodage des images) ; Échap fait de même. Passer mémorise le look par défaut.
   Cinématique : le conteneur de trame est translaté et mis à l'échelle pour que le quadrilatère de l'écran principal remplisse la fenêtre ; chaque calque reçoit en plus un facteur d'échelle
   propre selon sa profondeur (les calques proches grandissent plus vite : parallaxe de travelling). La page de l'écran (« Session de <pseudo> », barre de progression, aucun texte de commande)
   grossit avec lui ; l'accueil réel, construit dessous, apparaît en fondu quand l'écran couvre la fenêtre.
   Calques : assets/entry/ (embarqués en data: URI dans UI.ENTRY par build.js). Les variantes d'avatar (`av/`, manifest.looks) ne sont décodées qu'au choix de l'utilisateur (Image.decode()).
   Les écrans sont du vrai HTML plaqué sur les quadrilatères du manifeste (CSS matrix3d). Aucune sortie de commande n'est écrite à l'avance (règle du dépôt).
   Ne s'affiche pas : navigator.webdriver (tests automatisés), #legacy, #sans-entree, déjà vue dans cette session (sessionStorage). #entree la force.
   Le même module fournit le recadrage du bandeau de l'accueil (UI.entry.banner), qui montre le look choisi.
   ============================================================================ */
(function (g) {
'use strict';
const SIM = g.SIM, UI = SIM.ui = SIM.ui || {}, h = UI.h, Game = SIM.game; const doc = g.document;
const E = UI.entry = {};
const FLAG = 'edivn-entree-vue';
const LOOK_KEY = 'look';
const AMP = 26;               /* amplitude de la parallaxe, en pixels de la trame, pour depth = 1 */
const OVERSCAN = 1.03;        /* la trame déborde un peu : la parallaxe ne découvre jamais le bord du fond */
const SCR_W = 640;            /* repère virtuel de l'écran principal : 640 x 360 (16:9) */
const MOB_W = 1000;           /* mobile portrait : largeur de la trame montrée (avatar entier + début de l'écran), en pixels de la trame */
const MOB_X = 240;            /* … à partir de cette abscisse de la trame */
const NAME_MAX = 24, NAME_DEFAULT = 'Technicien';
/* chronologie de la cinématique, en secondes : écran allumé (on), barre de connexion (b0→b1), zoom (z0→z1), construction de l'accueil (home), fondu vers l'accueil (f0→end) */
const TL_FULL = { on: 0.55, b0: 0.9, b1: 2.7, z0: 0.7, z1: 4.4, home: 0.25, f0: 4.0, end: 5.0 };
const TL_SHORT = { on: 0.05, b0: 0.1, b1: 1.0, z0: 0.15, z1: 1.95, home: 0.2, f0: 1.7, end: 2.45 };
const HAIR_HEX = { noir: '#1a1620', brun: '#5a3a28', blond: '#d8b36a', roux: '#b5532a', gris: '#aaa6b4' };

const hash = () => String((g.location && g.location.hash) || '');
const reduced = () => { try { return !!g.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
const seen = () => { try { return g.sessionStorage.getItem(FLAG) === '1'; } catch (e) { return false; } };
const markSeen = () => { try { g.sessionStorage.setItem(FLAG, '1'); } catch (e) { /* stockage indisponible : l'entrée se remontrera au prochain démarrage */ } };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = x => { x = clamp(x, 0, 1); return x * x * x * (x * (6 * x - 15) + 10); };   /* smootherstep */

/* ------------------------------------------------------------------ identité : look (sweat, teint, cheveux) et pseudo */
const LOOKS = () => (UI.ENTRY && UI.ENTRY.manifest && UI.ENTRY.manifest.looks && UI.ENTRY.av) ? UI.ENTRY.manifest.looks : null;
E.hasLooks = () => !!LOOKS();
const KEYS_ALL = ['hoodie', 'skin', 'hair', 'cat'];   /* « cat » (robe du chat) n'existe que si le manifeste porte looks.cat */
const keysOf = () => { const L = LOOKS(); return KEYS_ALL.filter(k => L && Array.isArray(L[k])); };
E.defaultLook = () => { const L = LOOKS(), o = {}; if (!L) return null; keysOf().forEach(k => { o[k] = L.default[k]; }); return o; };
/* look reconstruit champ par champ : un identifiant inconnu (stockage édité, anciennes variantes) retombe sur le défaut */
E.cleanLook = raw => { const L = LOOKS(); if (!L) return null; const d = E.defaultLook(), o = {}; keysOf().forEach(k => { o[k] = raw && typeof raw === 'object' && L[k].some(x => x.id === raw[k]) ? raw[k] : d[k]; }); return o; };
/* look enregistré (clé `look` du stockage du jeu) ; null = première visite */
E.savedLook = () => { if (!LOOKS()) return null; const r = Game.store.get(LOOK_KEY); return r && typeof r === 'object' && !Array.isArray(r) ? E.cleanLook(r) : null; };
E.currentLook = () => E.savedLook() || E.defaultLook();
const cleanName = v => String(v === undefined || v === null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX) || NAME_DEFAULT;
const saveIdentity = (name, look) => {
  const p = Game.profile(); p.name = cleanName(name); Game.saveProfile(p);
  if (look && LOOKS()) Game.store.set(LOOK_KEY, E.cleanLook(look));
};
E.saveIdentity = saveIdentity;
const labelOf = (k, id) => { const L = LOOKS(), e = L && L[k].find(x => x.id === id); return e ? String(e.label) : id; };
/* coiffures : l'ordre et les libellés viennent de looks.hair_styles, les couleurs de looks.hair_colors ; « rasé » n'a pas de couleur (solo).
   Chaque coiffure liste ses variantes de couleur (identifiants de looks.hair). Repli : déduit des identifiants « style-couleur ». */
const cap1 = t => String(t).charAt(0).toUpperCase() + String(t).slice(1);
function hairModel() {
  const L = LOOKS(), styles = [], by = {}, cl = {};
  const add = (id, label) => { if (!by[id]) { by[id] = { id, label, colors: [] }; styles.push(by[id]); } return by[id]; };
  (L.hair_styles || []).forEach(x => { if (x && x.id) add(String(x.id), String(x.label || x.id)); });
  (L.hair_colors || []).forEach(x => { if (x && x.id) cl[x.id] = x; });
  L.hair.forEach(e => {
    const p = String(e.id).split('-'), st = e.style || p[0], col = e.color || (p.length > 1 ? p[1] : null), S = add(st, String(e.label).split(',')[0].trim());
    if (col) S.colors.push({ id: e.id, color: col, label: cap1((cl[col] && cl[col].label) || col), hex: HAIR_HEX[col] || (cl[col] && cl[col].hex) || e.hex || '#888' }); else S.solo = e.id;
  });
  return styles.filter(s => s.solo || s.colors.length);
}
/* style d'une coiffure (identifiant de looks.hair) : sert à choisir le calque d'ombre portée */
const styleIdOf = id => { const L = LOOKS(), e = L && L.hair.find(x => x.id === id); return e ? (e.style || String(e.id).split('-')[0]) : null; };

/* #legacy et #sans-entree : jamais. #entree : toujours. Sinon : pas pour un navigateur piloté (tests), pas deux fois dans la session,
   et pas du tout pour un visiteur connu qui demande moins de mouvement (la cinématique serait le seul contenu de l'entrée). */
E.shouldShow = () => {
  if (!doc) return false;
  if (/legacy|sans-entree/.test(hash())) return false;
  if (/^#entree/.test(hash())) return true;
  if (g.navigator && g.navigator.webdriver) return false;
  if (seen()) return false;
  if (reduced() && E.savedLook()) return false;
  return true;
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
const baseName = f => String(f).replace(/^.*\//, '').replace(/\.webp$/, '');
E.hasAssets = () => !!(UI.ENTRY && UI.ENTRY.manifest && UI.ENTRY.layers);
const dataOf = name => (UI.ENTRY.av && UI.ENTRY.av[name]) || UI.ENTRY.layers[name];
const decoded = {};   /* nom → promesse d'Image décodée (une seule fois par calque) */
E.img = name => decoded[name] || (decoded[name] = new Promise((ok, ko) => {
  const src = E.hasAssets() && dataOf(name); if (!src) { ko(new Error('calque absent : ' + name)); return; }
  const im = new Image(); im.decoding = 'async'; im.src = src;
  (typeof im.decode === 'function' ? im.decode() : new Promise((res, rej) => { im.onload = res; im.onerror = () => rej(new Error('image')); })).then(() => ok(im), e => { delete decoded[name]; ko(e); });
}));
/* calques communs (fond, bureau, avant-plan ; avec des variantes d'avatar, l'avatar n'en fait pas partie) */
let loading = null;
E.load = () => loading || (loading = new Promise((ok, ko) => {
  if (!E.hasAssets()) { ko(new Error('calques absents')); return; }
  const names = Object.keys(UI.ENTRY.layers), out = {};
  Promise.all(names.map(n => E.img(n).then(im => { out[n] = im; }))).then(() => ok(out), e => { loading = null; ko(e); });
}));
/* pièces de l'avatar pour un look : identifiants de calques, boîtes (trame 1920x1080) ; sans variantes, les calques d'origine */
function partsOf(look) {
  const M = UI.ENTRY.manifest, A = M.avatar || {}, by = {}; M.layers.forEach(l => { by[l.id] = l; });
  if (look && LOOKS()) {
    const b = M.av_boxes, hbf = (M.av_hairback || {})[styleIdOf(look.hair)];   /* ombre de la coiffure sur la capuche : seulement pour les styles qui en ont une */
    return { body: 'body_' + look.hoodie, head: 'head_' + look.hair + '_' + look.skin, hairback: hbf && b.hairback ? baseName(hbf) : null, cat: look.cat && b.cat ? 'cat_' + look.cat : null, arms: [0, 1, 2, 3].map(i => 'arm_' + look.hoodie + '_' + look.skin + '_' + i), boxes: b };
  }
  return { body: 'avatar_body', head: 'avatar_head', hairback: null, arms: A.arm.frames.map(baseName), boxes: { body: by.avatar_body, head: by.avatar_head, arm: A.arm } };
}
/* seules les pièces du look demandé sont décodées (cache `decoded`) ; hairback : null pour les coiffures sans ombre portée */
E.lookImages = look => { const P = partsOf(look); return Promise.all([E.img(P.body), E.img(P.head), P.hairback ? E.img(P.hairback) : null, P.cat ? E.img(P.cat) : null].concat(P.arms.map(E.img))).then(r => ({ body: r[0], head: r[1], hairback: r[2], cat: r[3], arms: r.slice(4), boxes: P.boxes })); };
E.decodedCount = () => Object.keys(decoded).length;

/* ------------------------------------------------------------------ textes */
const facts = () => {
  let n = 187, comb = 157, ch = 11;
  try {
    const draw = f => !SIM.mainDraw || SIM.mainDraw(f);   /* les missions de mise en place des parcours de sécurisation ne sont ni des pannes de base ni combinables */
    n = SIM.faults.filter(draw).length; ch = (SIM.CHAPTERS || []).length || ch;
    const retired = (SIM.UNPROVEN_FAULTS || []).filter(u => u.retired).map(u => u.fault);
    const pools = SIM.game.LEVELS.filter(l => l.faults > 1).map(l => SIM.faults.filter(f => draw(f) && (l.pool ? l.pool.indexOf(f.level) >= 0 : f.level >= 2 && f.level <= 4) && retired.indexOf(f.id) < 0).length);
    if (pools.length) comb = Math.max.apply(null, pools);
  } catch (e) { /* valeurs par défaut */ }
  return [n + ' pannes de base, dont ' + comb + ' se combinent aux niveaux avancés', ch + ' chapitres de campagne', 'Jouable dans le navigateur, sans installation'];
};
const HOOK = ['Le ticket est flou, la panne est réelle. ', 'À toi de la trouver.'];
const FOOT = 'Projet personnel conçu pendant une formation TSSR option cybersécurité';

/* ------------------------------------------------------------------ écran d'entrée */
/* opts.edit : sélecteur rouvert depuis l'accueil (pas de cinématique : « Enregistrer » reconstruit l'accueil avec le nouveau look, « Annuler » le laisse tel quel) */
E.show = function (app, opts) {
  opts = opts || {};
  const D = UI.ENTRY, M = D && D.manifest, fr = (M && M.frame) || { w: 1920, h: 1080 };
  const edit = !!opts.edit, still = reduced(), hasLooks = E.hasLooks();
  const saved = E.savedLook(), first = !edit && !saved;     /* première visite : écran « Commencer » */
  const prof = Game.profile();
  let look = edit ? E.currentLook() : (saved || E.defaultLook()), phase = first || edit ? 'start' : 'cine';
  let done = false, raf = 0, scene = null, imgsBase = null, homeBuilt = false, tl = TL_FULL, cine = null, custom = edit && hasLooks;
  const marks = facts();
  const quick = !!opts.quick;

  /* ---------- carte « Commencer » ---------- */
  const nameIn = h('input.en-name#en-name', { type: 'text', value: prof.name, maxlength: NAME_MAX, autocomplete: 'off', spellcheck: false, enterkeyhint: 'go' });
  const goBtn = h('button.en-go', { type: 'button', on: { click: e => { e.stopPropagation(); play(); } } }, h('span', edit ? 'Enregistrer' : 'Jouer'), h('i', { 'aria-hidden': 'true' }, '▶'));
  const custBtn = h('button.en-cust', { type: 'button', 'aria-expanded': 'false', 'aria-controls': 'en-panel', on: { click: () => setCustom(!custom, true) } }, 'Personnaliser');
  const cancelBtn = h('button.en-cust.en-cancel', { type: 'button', on: { click: () => cancel() } }, 'Annuler');
  const live = h('p.en-live', { 'aria-live': 'polite' });
  const panel = h('div.en-panel#en-panel', { hidden: true });
  const mainCol = h('div.en-main',
    h('h1.en-title#en-t', h('span.en-glitch', { 'data-t': edit ? 'AVATAR' : 'EDIVN_LAB' }, edit ? 'AVATAR' : 'EDIVN_LAB')),
    edit ? null : h('p.en-hook', HOOK[0], h('b', HOOK[1])),
    h('div.en-field', h('label', { htmlFor: 'en-name' }, 'Pseudo'), nameIn),
    h('div.en-actions', goBtn, hasLooks && !edit ? custBtn : null, edit ? cancelBtn : null),
    edit ? null : h('ul.en-marks', marks.map(t => h('li', t))));
  const card = h('section.en-card', { 'aria-labelledby': 'en-t' }, mainCol, hasLooks ? panel : null);
  const bar = h('ul.en-bar3', marks.map(t => h('li', t)));
  const foot = h('footer.en-foot', FOOT);
  const skipBtn = h('button.en-skip', { type: 'button', on: { click: () => skip() } }, 'Passer');

  /* ---------- page de l'écran principal (repère 640x360) : session de <pseudo> et barre de connexion ---------- */
  const who = h('b.en-who', prof.name), barFill = h('i'), status = h('p.en-lg-st', 'Connexion en cours');
  const lg = h('div.en-lg', h('div.en-lg-logo', h('span.en-glitch', { 'data-t': 'EDIVN_LAB' }, 'EDIVN_LAB')), h('p.en-lg-who', 'Session de ', who), h('div.en-lg-bar', barFill), status);
  const mainScr = h('div.en-scr.en-scr-main', { 'aria-hidden': 'true' }, lg, h('div.en-task', h('i.en-start'), h('i'), h('i'), h('i'), h('b'), h('em')));
  const sideCv = h('canvas', { width: 360, height: 270 });
  const sideScr = h('div.en-scr.en-scr-side', { 'aria-hidden': 'true' }, sideCv);
  const setWho = () => { who.textContent = cleanName(nameIn.value); };
  nameIn.addEventListener('input', setWho);

  /* ---------- pile de calques ---------- */
  const stage = h('div.en-stage', { style: { width: fr.w + 'px', height: fr.h + 'px' } }); const parts = []; const vig = h('div.en-vig');
  const el = h('main.en-root', { role: 'dialog', 'aria-modal': 'true', 'aria-label': edit ? 'Changer d’avatar' : 'EDIVN Lab, écran d’entrée' }, h('div.en-scene', stage), vig, card, edit ? null : bar, edit ? null : foot, edit ? null : skipBtn);
  el.classList.add(phase === 'start' ? 'en-start' : 'en-cine'); if (first) el.classList.add('en-first'); if (edit) el.classList.add('en-edit'); if (still) el.classList.add('en-still');
  el.classList.toggle('en-hasp', hasLooks);
  doc.body.appendChild(el);
  if (app && app.root) app.root.inert = true;   /* le jeu dessous (construit pendant la cinématique) n'est ni focalisable ni lu tant que l'entrée est ouverte */

  /* ---------- panneau de personnalisation : groupes radio (sweat, teint, cheveux), pastilles et vignettes ---------- */
  const radios = [];   /* { k, value, input } */
  const radio = (name, value, label, cls, style, onPick) => {
    const inp = h('input', { type: 'radio', name, value, 'aria-label': label, checked: false, on: { change: () => onPick(value) } });
    radios.push({ name, value, input: inp });
    const sty = /en-sty/.test(cls || ''), dot = h('span.en-dot', { style: style || {} });
    if (sty) dot.appendChild(hairIcon(value));
    return h('label.en-opt' + (cls || ''), { title: label }, inp, dot, sty ? h('em', label) : null);
  };
  /* pictogramme d'une coiffure (SVG tracé ici) : tête vue de face et cheveux, sans aucun trait de genre ; viewBox 40x30, tête de centre (20, 17.5) */
  const HAIR_ICON = {
    court: [['path', { d: 'M9.6 17.5 A10.4 10.4 0 0 1 30.4 17.5 Q25 11.5 20 12.2 Q15 11.5 9.6 17.5 Z' }]],
    rase: [[15, 12], [20, 9.8], [25, 12], [12.6, 15.6], [27.4, 15.6], [20, 13.6]].map(c => ['circle', { cx: c[0], cy: c[1], r: 1.25 }]),
    boucle: [[11.5, 16.5], [13.8, 10.8], [20, 8], [26.2, 10.8], [28.5, 16.5], [17, 9], [23, 9]].map(c => ['circle', { cx: c[0], cy: c[1], r: 4.4 }]),
    long: [['path', { d: 'M9.2 17.5 A10.8 10.8 0 0 1 30.8 17.5 L31.4 28.6 L26.2 28.6 L26 18.4 Q20 12 14 18.4 L13.8 28.6 L8.6 28.6 Z' }]],
    queue: [['path', { d: 'M9.6 17.5 A10.4 10.4 0 0 1 30.4 17.5 Q25 11.5 20 12.2 Q15 11.5 9.6 17.5 Z' }], ['path', { d: 'M28.4 11.2 Q39.4 10.2 37.6 22 Q36.8 28 31.2 28.6 Q34.4 21.4 27.8 16.4 Z' }], ['rect', { x: 26.6, y: 10, width: 4.4, height: 3.8, rx: 1.4, fill: '#22d3ee' }]],
    chignon: [['path', { d: 'M9.6 17.5 A10.4 10.4 0 0 1 30.4 17.5 Q25 11.5 20 12.2 Q15 11.5 9.6 17.5 Z' }], ['circle', { cx: 20, cy: 5.4, r: 4.5 }]],
    carre: [['path', { d: 'M9.2 17.5 A10.8 10.8 0 0 1 30.8 17.5 L31.2 24 Q30.6 25.6 27.6 25.2 L26.2 18.6 Q20 12 13.8 18.6 L12.4 25.2 Q9.4 25.6 8.8 24 Z' }]]
  };
  const hairIcon = st => {
    const NS = 'http://www.w3.org/2000/svg', mk = (t, a) => { const n = doc.createElementNS(NS, t); Object.keys(a).forEach(k => n.setAttribute(k, a[k])); return n; };
    const sv = mk('svg', { viewBox: '0 0 40 30', 'aria-hidden': 'true', focusable: 'false' }); sv.appendChild(mk('circle', { cx: 20, cy: 17.5, r: 9.6, fill: '#8f84c9' }));
    (HAIR_ICON[st] || HAIR_ICON.boucle).forEach(d => { const a = Object.assign({ fill: '#efeaff' }, d[1]); sv.appendChild(mk(d[0], a)); });
    return sv;
  };
  let gid = 0;
  const group = (title, name, kids, cls, aria) => { const id = 'en-g' + (++gid); return h('div.en-set' + (cls || ''), { role: 'radiogroup', 'aria-labelledby': aria ? null : id, 'aria-label': aria || null }, h('span.en-leg', { id, 'aria-hidden': aria ? 'true' : null }, title), h('div.en-row', kids)); };
  let hairStyles = null, colorGroup = null, catEl = null, catName = null;
  const pick = (k, id) => { const n = Object.assign({}, look); n[k] = id; setLook(n); };
  const hairStyleOf = id => hairStyles.find(s => s.solo === id || s.colors.some(c => c.id === id)) || hairStyles[0];
  function buildPanel() {
    const L = LOOKS(); hairStyles = hairModel();
    const sw = k => L[k].map(o => radio(k, o.id, o.label, '.en-sw', { background: o.hex }, v => pick(k, v)));
    const styleRadios = hairStyles.map(s => radio('hstyle', s.id, s.label, '.en-sty.en-st-' + s.id, null, v => {
      const st = hairStyles.find(x => x.id === v), cur = hairStyleOf(look.hair), col = cur.colors.find(c => c.id === look.hair);
      pick('hair', st.solo || (st.colors.find(c => col && c.color === col.color) || st.colors.find(c => c.color === 'brun') || st.colors[0]).id);
    }));
    const colorRadios = (hairStyles.find(s => s.colors.length) || { colors: [] }).colors.map(c => radio('hcolor', c.color, c.label, '.en-sw', { background: c.hex }, v => {
      const st = hairStyleOf(look.hair); const t = st.colors.length ? st : hairStyles.find(s => s.colors.length); pick('hair', (t.colors.find(x => x.color === v) || t.colors[0]).id);
    }));
    colorGroup = group('Couleur', 'hcolor', colorRadios, '', 'Couleur des cheveux');
    panel.append(group('Sweat', 'hoodie', sw('hoodie'), '.en-hoodies'), group('Teint', 'skin', sw('skin')), group('Cheveux', 'hstyle', styleRadios, '.en-hair'), colorGroup);
    if (L.cat) {   /* robe du chat endormi : dernière ligne du panneau, sous « Couleur » ; le nom de la robe choisie s'affiche à droite des pastilles */
      catEl = group('Chat', 'cat', sw('cat'), '.en-cats', 'Robe du chat'); catName = h('span.en-catname', { 'aria-hidden': 'true' }); catEl.querySelector('.en-row').appendChild(catName); panel.append(catEl);
    }
    panel.append(live);
    syncPanel();
  }
  function syncPanel() {
    if (!hairStyles) return; const st = hairStyleOf(look.hair), col = st.colors.find(c => c.id === look.hair);
    radios.forEach(r => { r.input.checked = r.name === 'hoodie' ? r.value === look.hoodie : r.name === 'skin' ? r.value === look.skin : r.name === 'cat' ? r.value === look.cat : r.name === 'hstyle' ? r.value === st.id : (col ? r.value === col.color : false); if (r.name === 'hcolor') r.input.disabled = !st.colors.length; });
    colorGroup.classList.toggle('off', !st.colors.length);
    if (catName) { const co = LOOKS().cat.find(o => o.id === look.cat); catName.textContent = co ? co.label : ''; }
  }
  const summary = () => 'Aperçu : sweat ' + labelOf('hoodie', look.hoodie).toLowerCase() + ', teint ' + labelOf('skin', look.skin).toLowerCase() + ', cheveux ' + labelOf('hair', look.hair).toLowerCase() + (look.cat ? ', chat ' + labelOf('cat', look.cat).toLowerCase() : '') + '.';
  if (hasLooks) buildPanel();

  /* ---------- disposition : cadrage « cover », mobile dédié, caméra de la personnalisation ---------- */
  let sc = 1, ox = 0, oy = 0, vw = 0, vh = 0, portrait = false, hs0 = 0, ctLast = 0, C = { x: 0, y: 0 }, Zend = 1;
  const layout = () => {
    vw = el.clientWidth || g.innerWidth; vh = el.clientHeight || g.innerHeight;
    portrait = vw / vh < 0.9; el.classList.toggle('en-portrait', portrait); el.classList.toggle('en-short', vh < 560 && !portrait);
    if (portrait) {
      /* mobile : l'avatar (tête, épaules, chaise) et le début de l'écran occupent le haut, la carte la moitié basse sur un voile ; l'image est calée sur la zone libre au-dessus de la carte */
      const ct = card.offsetHeight ? (ctLast = card.offsetTop) : ctLast, hs = clamp(ct + 0.09 * vh, 0.3 * vh, 0.7 * vh);
      if (custom && (phase === 'start' || cine)) {
        /* personnalisation : cadrage serré sur l'avatar (tête, sweat, bras) dans la zone au-dessus de la feuille */
        const A = (M.av_boxes || {}), hb = A.head || { x: 360, y: 387, w: 231, h: 320 }, bb = A.body || { x: 290, y: 547, w: 474, h: 533 };
        const top = hb.y - 12, span = Math.min(bb.y + bb.h, hb.y + 470) - top, free = Math.max(120, ct - 12);
        sc = Math.min(vw * 0.95 / bb.w, free / span, 0.9);
        ox = clamp(vw / 2 - (bb.x + bb.w * 0.52) * sc, vw - fr.w * sc, 0); oy = Math.min(0, 6 - top * sc);
        hs0 = Math.min(ct + 20, oy + fr.h * sc);
      } else {
        sc = Math.min(vw / MOB_W * OVERSCAN, 0.64);
        ox = clamp(-MOB_X * sc, vw - fr.w * sc, 0); oy = Math.min(0, hs - fr.h * sc); hs0 = Math.min(hs, oy + fr.h * sc);
      }
      el.style.setProperty('--ct', ct + 'px'); el.style.setProperty('--hs', Math.round(hs0) + 'px');
    } else {
      sc = Math.max(vw / fr.w, vh / fr.h) * OVERSCAN;
      /* centré ; on garde plutôt le haut de la trame (mur vide en haut), le sol en bas est sacrifié en premier */
      ox = clamp(vw / 2 - fr.w / 2 * sc, vw - fr.w * sc, 0); oy = clamp(-(fr.h * sc - vh) * (vh < 560 ? 0.45 : 0.3), vh - fr.h * sc, 0);
    }
    /* cible de la cinématique : centre du quadrilatère de l'écran principal, échelle pour qu'il couvre la fenêtre */
    const q = M && M.screens && M.screens.find(s => s.id === 'main');
    if (q) {
      const Q = q.quad; C = { x: (Q[0][0] + Q[1][0] + Q[2][0] + Q[3][0]) / 4, y: (Q[0][1] + Q[1][1] + Q[2][1] + Q[3][1]) / 4 };
      const qw = (Math.hypot(Q[1][0] - Q[0][0], Q[1][1] - Q[0][1]) + Math.hypot(Q[2][0] - Q[3][0], Q[2][1] - Q[3][1])) / 2, qh = (Math.hypot(Q[3][0] - Q[0][0], Q[3][1] - Q[0][1]) + Math.hypot(Q[2][0] - Q[1][0], Q[2][1] - Q[1][1])) / 2;
      Zend = Math.max(vw / (qw * sc), vh / (qh * sc)) * 1.04;
    }
    if (phase !== 'cine' || !cine) stage.style.transform = 'translate(' + ox.toFixed(1) + 'px,' + oy.toFixed(1) + 'px) scale(' + sc.toFixed(4) + ')';
    el.classList.add('en-ready');
  };
  layout();
  let rt = 0; const onResize = () => { cancelAnimationFrame(rt); rt = requestAnimationFrame(() => { layout(); }); };
  g.addEventListener('resize', onResize);

  /* ---------- panneau ouvert / fermé ---------- */
  function setCustom(on, focus) {
    if (!hasLooks) return; custom = on; el.classList.toggle('en-custom', on); panel.hidden = !on; custBtn.setAttribute('aria-expanded', on ? 'true' : 'false');
    custBtn.textContent = on ? 'Terminer' : 'Personnaliser';
    layout(); if (on && focus) { const c = panel.querySelector('input:checked') || panel.querySelector('input'); if (c) c.focus(); }
  }
  if (custom) { el.classList.add('en-custom'); panel.hidden = false; layout(); }

  /* ---------- sortie ---------- */
  const home = () => { if (homeBuilt) return; homeBuilt = true; if (app && app.root) app.root.inert = false; try { app.home(); } catch (e) { if (typeof console !== 'undefined') console.error(e); } };
  function cleanup() { cancelAnimationFrame(raf); cancelAnimationFrame(rt); g.removeEventListener('resize', onResize); g.removeEventListener('pointermove', onMove); g.removeEventListener('deviceorientation', onTilt); doc.removeEventListener('visibilitychange', onVis); g.removeEventListener('keydown', onKey, true); }
  /* fast : fondu court (Passer, images indisponibles, mouvement réduit) ; sinon : le fondu a déjà eu lieu pendant la cinématique */
  function leave(o) {
    if (done) return; done = true; phase = 'out'; markSeen(); cleanup(); home();
    if (app && app.root) app.root.inert = false;
    el.classList.remove('en-cine'); el.classList.add('en-leaving');
    const ms = o && o.instant ? 0 : 220; el.style.transition = 'opacity ' + ms + 'ms ease'; el.style.opacity = '0'; el.style.pointerEvents = 'none';
    setTimeout(() => el.remove(), ms + 30);
  }
  function cancel() { if (done) return; done = true; cleanup(); if (app && app.root) app.root.inert = false; el.remove(); }
  /* « Passer » : mémorise le look (par défaut ou déjà choisi) et le pseudo, va à l'accueil sans cinématique */
  function skip() {
    if (edit) { cancel(); return; }
    if (phase === 'start') saveIdentity(nameIn.value, look); leave({});
  }
  /* « Jouer » : enregistre l'identité puis lance la cinématique (complète à la première visite) ; sans images, ou mouvement réduit : fondu direct vers l'accueil */
  function play() {
    if (done || phase !== 'start') return;
    saveIdentity(nameIn.value, look);
    if (edit) { done = true; cleanup(); if (app && app.root) app.root.inert = false; home(); el.style.transition = 'opacity .2s'; el.style.opacity = '0'; setTimeout(() => el.remove(), 230); return; }
    if (still || !scene) { leave({}); return; }
    startCine(false);
  }
  function startCine(short) {
    tl = short ? TL_SHORT : TL_FULL; phase = 'cine'; cine = { t0: 0 }; stage.style.transition = 'none';
    el.classList.remove('en-start'); el.classList.add('en-cine'); parts.forEach(p => { p.el.style.willChange = 'auto'; });
    setWho(); layout();
    if (doc.activeElement && doc.activeElement !== skipBtn && el.contains(doc.activeElement)) skipBtn.focus({ preventScroll: true });
    if (!raf && !done) raf = requestAnimationFrame(tick);
  }
  const focusables = () => Array.prototype.filter.call(el.querySelectorAll('button, input'), n => !n.disabled && !n.hidden && !n.closest('[hidden]') && n.getClientRects().length && g.getComputedStyle(n).visibility !== 'hidden');
  function onKey(e) {
    if (done) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); skip(); return; }
    if (e.key === 'Tab') {   /* focus piégé dans l'entrée */
      const f = focusables(); if (!f.length) { e.preventDefault(); return; }
      const a = doc.activeElement, i = f.indexOf(a);
      if (e.shiftKey && (i <= 0)) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && (i === f.length - 1 || i < 0)) { e.preventDefault(); f[0].focus(); }
      return;
    }
    if (e.key === 'Enter' && phase === 'start' && (e.target === doc.body || e.target === nameIn)) { e.preventDefault(); play(); }
  }
  g.addEventListener('keydown', onKey, true);
  el.addEventListener('click', e => { if (phase === 'cine' && !done && e.target !== skipBtn) skip(); });
  E.skip = skip; E.play = play; E.leave = () => leave({}); E.el = el; E.state = () => ({ phase, look: Object.assign({}, look), custom });
  { const b = phase === 'start' ? goBtn : skipBtn; try { b.focus({ preventScroll: true }); } catch (e) { b.focus(); } }   /* « Jouer » (ou « Enregistrer ») au clavier d'emblée ; pas le champ : le clavier tactile ne s'ouvre pas tout seul */

  /* ---------- aperçu en direct : le look choisi est décodé à la demande, puis les pièces de l'avatar sont remplacées ---------- */
  let lookTok = 0;
  function setLook(next) {
    look = E.cleanLook(next); syncPanel(); live.textContent = summary();
    const tok = ++lookTok;
    E.lookImages(look).then(I => { if (tok !== lookTok || done || !scene) return; applyLook(I); }, () => { /* décodage impossible : on garde l'avatar affiché */ });
  }
  const mkImg = (im, b, cls) => { const n = im.cloneNode(); n.alt = ''; n.draggable = false; Object.assign(n.style, { left: b.x + 'px', top: b.y + 'px', width: b.w + 'px', height: b.h + 'px' }); n.className = 'en-img' + (cls ? ' ' + cls : ''); return n; };
  /* ombre portée de la coiffure : entre le corps et la tête, immobile (elle ne suit que la respiration, portée par le même groupe que le corps) ; absente pour les styles sans ombre */
  function setHairback(im, box) {
    const S = scene, n = im && box ? mkImg(im, box, 'en-hairback') : null;
    if (S.hairback && n) S.hairback.replaceWith(n); else if (S.hairback) S.hairback.remove(); else if (n) S.headG.parentNode.insertBefore(n, S.headG);
    S.hairback = n;
  }
  function applyLook(I) {
    const S = scene, b = I.boxes;
    const body = mkImg(I.body, b.body, 'en-body'); S.body.replaceWith(body); S.body = body;
    const head = mkImg(I.head, b.head, 'en-head'); S.head.replaceWith(head); S.head = head;
    setHairback(I.hairback, b.hairback);
    if (I.cat && b.cat) { const n = mkImg(I.cat, b.cat, 'en-cat'); if (S.cat) S.cat.replaceWith(n); else S.deskG.appendChild(n); S.cat = n; }
    I.arms.forEach((im, i) => { const n = mkImg(im, b.arm, 'en-arm'); n.style.visibility = S.armImgs[i].style.visibility; S.armImgs[i].replaceWith(n); S.armImgs[i] = n; });
  }

  /* ---------- construction de la scène quand les calques sont décodés ; sinon la carte seule reste utilisable ---------- */
  const fail = () => { el.classList.add('en-nopic'); if (phase === 'cine') leave({}); };
  Promise.all([E.load(), E.lookImages(look)]).then(r => { if (done) return; imgsBase = r[0]; build(r[1]); }, fail);

  /* parallaxe : cible (souris ou inclinaison), valeur lissée */
  const tgt = { x: 0, y: 0 }, cur = { x: 0, y: 0 };
  function onMove(e) { tgt.x = clamp((e.clientX / (vw || 1)) * 2 - 1, -1, 1); tgt.y = clamp((e.clientY / (vh || 1)) * 2 - 1, -1, 1); }
  function onTilt(e) { if (e.gamma === null || e.gamma === undefined) return; tgt.x = clamp(e.gamma / 22, -1, 1); tgt.y = clamp(((e.beta || 45) - 45) / 22, -1, 1); }
  const frames = { n: 0, avg: 0, max: 0 }; E.stats = frames;
  let t0 = 0, last = 0, visible = !doc.hidden;
  function onVis() { visible = !doc.hidden; if (visible && !raf && !done && (scene && (!still || cine))) raf = requestAnimationFrame(tick); }
  doc.addEventListener('visibilitychange', onVis);

  function build(I) {
    const byId = {}; M.layers.forEach(l => { byId[l.id] = l; });
    const mk = l => { const im = imgsBase[baseName(l.file)].cloneNode(); im.alt = ''; im.draggable = false; Object.assign(im.style, { left: l.x + 'px', top: l.y + 'px', width: l.w + 'px', height: l.h + 'px' }); im.className = 'en-img'; return im; };
    const dDesk = (byId.desk && byId.desk.depth) || 0.45;
    const grp = depth => { const d = h('div.en-grp', { style: { transformOrigin: C.x + 'px ' + C.y + 'px' } }); stage.appendChild(d); parts.push({ el: d, depth, k: clamp(Math.pow(depth / dDesk, 0.7), 0.55, 2.2), last: '' }); return d; };
    const A = M.avatar || {}, ad = (byId.avatar_body && byId.avatar_body.depth) || 0.55;
    /* fond + LED du fond ; bureau + écrans + vapeur ; avatar ; avant-plan. Une LED suit le calque qui la porte (champ « layer » du manifeste, sinon : le bureau si elle est dans sa boîte, sinon le fond). */
    const bgG = grp(byId.bg.depth), deskG = grp(dDesk), avG = grp(ad), fgG = grp(byId.fg.depth);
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
    /* avatar par pièces : corps, tête, avant-bras ; la respiration porte les calques listés dans breathe.layers */
    const br = A.breathe || {}; const brIds = br.layers || ['avatar_body', 'avatar_head'];
    const brG = h('div.en-grp.en-fill', { style: { transformOrigin: ((br.pivot || [0, 0])[0]) + 'px ' + ((br.pivot || [0, 0])[1]) + 'px' } }); avG.appendChild(brG);
    const hostFor = id => (brIds.indexOf(id) >= 0 ? brG : avG);
    const body = mkImg(I.body, I.boxes.body, 'en-body'); hostFor('avatar_body').appendChild(body);
    const hairback = I.hairback && I.boxes.hairback ? mkImg(I.hairback, I.boxes.hairback, 'en-hairback') : null; if (hairback) hostFor('avatar_body').appendChild(hairback);   /* corps → ombre de la coiffure → tête */
    const hd = A.head || {}; const hp = hd.pivot || [0, 0];
    const headG = h('div.en-grp.en-fill', { style: { transformOrigin: hp[0] + 'px ' + hp[1] + 'px' } }); hostFor('avatar_head').appendChild(headG);
    const head = mkImg(I.head, I.boxes.head, 'en-head'); headG.appendChild(head);
    const ar = A.arm || { frames: [] }; const armImgs = I.arms.map((im, i) => { const n = mkImg(im, I.boxes.arm, 'en-arm'); n.style.visibility = i ? 'hidden' : 'visible'; return n; });
    const armHost = hostFor('avatar_arm'); armImgs.forEach(n => armHost.appendChild(n));
    /* chat endormi : calque du bureau (même profondeur, même parallaxe), une image par robe */
    const cat = I.cat && I.boxes.cat ? mkImg(I.cat, I.boxes.cat, 'en-cat') : null; if (cat) deskG.appendChild(cat);
    fgG.appendChild(mk(byId.fg));
    parts.forEach(p => { p.el.style.willChange = 'transform'; });
    scene = { brG, headG, body, head, hairback, armImgs, hd, br, ar, cat, deskG };
    layout();
    requestAnimationFrame(() => el.classList.add('en-pic'));
    drawSide(0);
    if (phase === 'cine') { if (still) { leave({}); return; } startCine(true); return; }   /* visite suivante : la cinématique raccourcie démarre dès que tout est décodé */
    if (still) return;
    g.addEventListener('pointermove', onMove, { passive: true });
    if ('DeviceOrientationEvent' in g && typeof g.DeviceOrientationEvent.requestPermission !== 'function') g.addEventListener('deviceorientation', onTilt, { passive: true });
    raf = requestAnimationFrame(tick);
  }

  /* ---- cinématique : le conteneur de trame est translaté / mis à l'échelle pour que le quadrilatère de l'écran principal remplisse la fenêtre ;
     chaque calque reçoit en plus Z^(k-1) autour du centre de l'écran (k selon la profondeur : les proches grandissent plus vite, les lointains moins) ---- */
  function zoomTo(u, par) {
    const z = Math.exp(Math.log(Zend) * u), s = sc * z;
    const cx0 = ox + C.x * sc, cy0 = oy + C.y * sc, wx = cx0 + (vw / 2 - cx0) * u, wy = cy0 + (vh / 2 - cy0) * u;
    stage.style.transform = 'translate(' + (wx - s * C.x).toFixed(1) + 'px,' + (wy - s * C.y).toFixed(1) + 'px) scale(' + s.toFixed(4) + ')';
    parts.forEach(p => { const r = Math.pow(z, p.k - 1); p.el.style.transform = 'translate3d(' + (-cur.x * AMP * p.depth * par).toFixed(2) + 'px,' + (-cur.y * AMP * 0.6 * p.depth * par).toFixed(2) + 'px,0) scale(' + r.toFixed(4) + ')'; });
    if (portrait) el.style.setProperty('--hs', Math.round(hs0 + (vh * 1.6 - hs0) * Math.min(1, u * 2.5)) + 'px');
    vig.style.opacity = (1 - Math.min(1, u * 1.6)).toFixed(3);
  }
  let lastSt = '';
  function stepCine(ct) {
    const T = tl, u = ease((ct - T.z0) / (T.z1 - T.z0));
    lg.style.opacity = ((0.3 + 0.7 * ease((ct - T.on) / 0.45)) * (1 - ease((ct - T.f0) / ((T.end - T.f0) * 0.5)))).toFixed(3);   /* le texte de la page s'efface d'abord : pas de double texte avec l'accueil */
    const p = clamp((ct - T.b0) / (T.b1 - T.b0), 0, 1); barFill.style.width = (p * 100).toFixed(1) + '%';
    const st = p >= 1 ? 'Session ouverte' : 'Connexion en cours'; if (st !== lastSt) { status.textContent = st; lastSt = st; }
    if (!homeBuilt && ct >= T.home) home();
    zoomTo(u, 1 - u);
    el.style.opacity = (1 - ease((ct - T.f0) / (T.end - T.f0))).toFixed(3);
    E.cineT = ct; E.cineU = u;
    if (ct >= T.end) leave({ instant: true });
    return 1 - u;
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


  /* ---- boucle d'animation (< 4 ms par image, en pause quand l'onglet est caché) : avatar, courbes, parallaxe ou cinématique ---- */
  let armState = { mode: 'rest', until: 1.2, frame: 0, nextFrame: 0 };
  let lastSide = 0;
  function tick(now) {
    raf = 0; if (done || !visible) return;
    const s0 = performance.now(); if (!t0) { t0 = now; last = now; }
    const t = (now - t0) / 1000, dt = Math.min(0.1, (now - last) / 1000); last = now;
    /* parallaxe lissée (souris / inclinaison) */
    const k = 1 - Math.exp(-dt * 5); cur.x += (tgt.x - cur.x) * k; cur.y += (tgt.y - cur.y) * k;
    if (cine) { if (!cine.t0) cine.t0 = now; stepCine((now - cine.t0) / 1000); if (done) return; }
    else parts.forEach(p => { const v = 'translate3d(' + (-cur.x * AMP * p.depth).toFixed(2) + 'px,' + (-cur.y * AMP * 0.6 * p.depth).toFixed(2) + 'px,0)'; if (v !== p.last) { p.el.style.transform = v; p.last = v; } });
    if (scene) {
      const S = scene, br = S.br, hd = S.hd;
      /* respiration : léger scale du corps et de la tête autour du pivot */
      const bs = 1 + (br.scale || 0.006) * (0.5 + 0.5 * Math.sin(2 * Math.PI * t / (br.period_s || 4.5)));
      const b = 'scale(' + bs.toFixed(5) + ')'; if (b !== S.bLast) { S.brG.style.transform = b; S.bLast = b; }
      /* tête : oscillation de quelques degrés autour du pivot (deux périodes mêlées) ; à 70 % de rot_deg du manifeste : à +3° un filet sombre de 1 px apparaît entre la capuche de la tête et celle du corps */
      const per = hd.period_s || 7, rot = (hd.rot_deg || 3) * 0.7 * (0.65 * Math.sin(2 * Math.PI * t / per) + 0.35 * Math.sin(2 * Math.PI * t / (per * 0.43) + 1.3));
      const r = 'rotate(' + rot.toFixed(3) + 'deg)'; if (r !== S.rLast) { S.headG.style.transform = r; S.rLast = r; }
      /* avant-bras : 4 poses à ~6 images/s, par rafales irrégulières séparées de pauses */
      const A = armState;
      if (t > A.until) {
        if (A.mode === 'rest') { A.mode = 'type'; A.until = t + 1 + Math.random() * 2.5; A.nextFrame = t; } else { A.mode = 'rest'; A.until = t + 0.8 + Math.random() * 3.2; setArm(S, 0); }
      }
      if (A.mode === 'type' && t >= A.nextFrame) { let f; do { f = 1 + Math.floor(Math.random() * (S.armImgs.length - 1 || 1)); } while (f === A.frame && S.armImgs.length > 2); if (Math.random() < 0.18) f = 0; setArm(S, f); A.nextFrame = t + (1 / (S.ar.fps || 6)) * (0.8 + Math.random() * 0.5); }
    }
    /* courbes : ~5 images/s */
    if (t - lastSide > 0.2) { lastSide = t; drawSide(t); }
    const ms = performance.now() - s0; frames.n++; frames.avg += (ms - frames.avg) * 0.05; if (ms > frames.max) frames.max = ms;
    raf = requestAnimationFrame(tick);
  }
  function setArm(S, f) { if (armState.frame === f) return; S.armImgs[armState.frame].style.visibility = 'hidden'; S.armImgs[f].style.visibility = 'visible'; armState.frame = f; }
  return el;
};

/* ------------------------------------------------------------------ bandeau de l'accueil : recadrage `crops.banner` du même décor */
/* Remplit `band` d'un composite canvas des calques recadrés (fond, bureau, avatar du look choisi, avant-plan) et de zones cliquables pour les chats cachés.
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
  Promise.all([E.load(), E.lookImages(E.currentLook())]).then(R => {
    const L = R[0], I = R[1], B = I.boxes;
    const ctx = cv.getContext('2d'); const byId = {}; M.layers.forEach(l => { byId[l.id] = l; });
    const put = (im, b) => { if (im && b) ctx.drawImage(im, b.x - c.x, b.y - c.y, b.w, b.h); };
    ['bg', 'desk'].forEach(id => put(L[baseName(byId[id].file)], byId[id]));
    put(I.cat, B.cat); put(I.body, B.body); put(I.hairback, B.hairback); put(I.head, B.head); put(I.arms[0], B.arm);   /* même ordre que la scène ; boîtes du manifeste (tête : av_boxes.head) */
    if (byId.fg && L[baseName(byId.fg.file)]) put(L[baseName(byId.fg.file)], byId.fg);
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
