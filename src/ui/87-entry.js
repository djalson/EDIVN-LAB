/* ============================================================================
   Écran d'entrée : « le bureau de l'administrateur, la nuit », avant l'accueil. Trois parcours :
   - première visite (aucun look enregistré) : écran « Commencer » par-dessus la scène (pseudo, « Jouer », « Personnaliser » : sweat, teint, cheveux avec aperçu en direct), puis cinématique complète (~3,4 s) ;
   - visites suivantes (une fois par session de navigation) : cinématique raccourcie (~1,9 s) avec le look et le pseudo enregistrés ; mouvement réduit : accueil direct ;
   - depuis l'accueil, « Changer d'avatar » rouvre le sélecteur (mode `edit`), sans cinématique.
   « Passer » est un vrai bouton visible dès le premier affichage (avant même le décodage des images) ; Échap fait de même. Passer mémorise le look par défaut.
   Cinématique : le conteneur de trame est translaté et mis à l'échelle pour que le quadrilatère de l'écran principal remplisse la fenêtre ; chaque calque reçoit en plus un facteur d'échelle
   propre selon sa profondeur (les calques proches grandissent plus vite : parallaxe de travelling). La page de l'écran (« Session de <pseudo> », barre de progression, aucun texte de commande)
   grossit avec lui ; l'accueil réel, construit dessous, apparaît en fondu quand l'écran couvre la fenêtre.
   Calques : assets/entry/ (embarqués en data: URI dans UI.ENTRY par build.js). Les variantes d'avatar (`av/`, manifest.looks) ne sont décodées qu'au choix de l'utilisateur (Image.decode()).
   Affichage : par la carte graphique (86c-scene-gl.js, une seule surface) quand WebGL 2 est disponible ; sinon les calques HTML décrits ici, avec les mêmes mouvements.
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
const TL_FULL = { on: 0.1, b0: 0.3, b1: 2.0, z0: 0.15, z1: 3.3, home: 0.25, f0: 2.75, end: 3.35 };
const TL_SHORT = { on: 0.02, b0: 0.05, b1: 0.85, z0: 0.08, z1: 1.75, home: 0.2, f0: 1.4, end: 1.85 };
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
let previewLook = null;   /* look choisi mais pas encore enregistré : l'accueil se prépare avec lui sous l'écran d'entrée */
E.currentLook = () => (previewLook && E.cleanLook(previewLook)) || E.savedLook() || E.defaultLook();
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
    const b = M.av_boxes;
    const layered = (M.looks.hair_layer || []).indexOf(look.hair.split('-')[0]) >= 0;   /* cheveux en mèches : un calque posé sur la tête rasée du teint choisi */
    return { body: 'body_' + look.hoodie, head: 'head_' + (layered ? 'rase' : look.hair) + '_' + look.skin, hair: layered ? 'cheveux_' + look.hair : null, cat: look.cat && b.cat ? 'cat_' + look.cat : null, arms: A.arm.frames.map((f, i) => 'arm_' + look.hoodie + '_' + look.skin + '_' + i), boxes: b };
  }
  return { body: 'avatar_body', head: 'avatar_head', arms: A.arm.frames.map(baseName), boxes: { body: by.avatar_body, head: by.avatar_head, arm: A.arm } };
}
/* seules les pièces du look demandé sont décodées (cache `decoded`) */
E.lookImages = look => { const P = partsOf(look); return Promise.all([E.img(P.body), E.img(P.head), P.cat ? E.img(P.cat) : null, P.hair ? E.img(P.hair) : null].concat(P.arms.map(E.img))).then(r => ({ body: r[0], head: r[1], cat: r[2], hair: r[3], arms: r.slice(4), boxes: P.boxes })); };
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

/* ------------------------------------------------------------------ frappe au clavier : le rythme d'une vraie personne */
/* Des notes de dépannage s'écrivent lettre par lettre ; chaque lettre fait descendre le doigt, la main glisse d'une touche à l'autre et se repose entre deux phrases.
   Ce sont des questions de méthode, jamais une commande ni une sortie de commande. pose(t) renvoie des valeurs continues : le mouvement est fluide quelle que soit la fréquence de l'écran. */
const NOTES = ['Qui est touché ? Depuis quand ?', 'Un seul poste ou tout l’étage ?', 'Qu’est-ce qui a changé hier ?', 'Tester depuis le poste de l’utilisateur', 'Une seule modification à la fois', 'Noter la cause, pas le symptôme'];
function typist() {
  let k = 0, n = 0, mode = 'pause', next = 0.9, keys = [], dx = 0, to = 0, up = 0, last = 0, serial = 0;
  const bump = v => v <= 0 || v >= 1 ? 0 : v < .32 ? ease(v / .32) : 1 - ease((v - .32) / .68);
  return {
    get text() { return NOTES[k].slice(0, n); }, get serial() { return serial; },
    pose(t) {
      const dt = clamp(t - last, 0, 0.1); last = t;
      while (t >= next) {
        const T = NOTES[k];
        if (mode === 'pause') { mode = 'type'; }
        else if (mode === 'type') {
          const ch = T[n]; n++; serial++; keys.push({ t: next, soft: ch === ' ' }); to = ch === ' ' ? -1.5 : (Math.random() * 2 - 1) * 3.6;
          if (n >= T.length) { mode = 'read'; next += 1.5; continue; }
          next += (ch === ' ' ? .13 : /[?.,]/.test(ch) ? .3 : .085) + Math.random() * .085; continue;
        } else if (mode === 'read') { mode = 'erase'; }
        else { n = Math.max(0, n - 1); serial++; if (n % 3 === 0) keys.push({ t: next, soft: true }); to = 5; if (!n) { mode = 'pause'; k = (k + 1) % NOTES.length; next += .55; continue; } next += .024; continue; }
        next += .02;
      }
      keys = keys.filter(q => t - q.t < .2);
      const busy = mode === 'type' || mode === 'erase' ? 1 : 0; up += (busy - up) * (1 - Math.exp(-dt * 9)); dx += (to * busy - dx) * (1 - Math.exp(-dt * 13));
      let press = 0; keys.forEach(q => { press = Math.max(press, bump((t - q.t) / .15) * (q.soft ? .7 : 1)); });
      return { lift: -2.6 * up + 1.5 * press, tap: -3.4 * up + 4.6 * press, dx, key: press, caret: busy || t % 1 < .55 };
    }
  };
}
E.typist = typist;

/* ------------------------------------------------------------------ écran d'entrée */
/* opts.edit : sélecteur rouvert depuis l'accueil (pas de cinématique : « Enregistrer » reconstruit l'accueil avec le nouveau look, « Annuler » le laisse tel quel) */
E.show = function (app, opts) {
  opts = opts || {};
  const D = UI.ENTRY, M = D && D.manifest, fr = (M && M.frame) || { w: 1920, h: 1080 };
  const edit = !!opts.edit, hasLooks = E.hasLooks();
  let still = reduced() || (!!UI.gfx && UI.gfx.apply());   /* immobile : mouvement réduit, ou graphismes légers (choisis, ou mesurés trop lents) */
  const saved = E.savedLook(), first = !edit && !saved;     /* première visite : écran « Commencer » */
  const prof = Game.profile();
  let look = edit ? E.currentLook() : (saved || E.defaultLook()), phase = first || edit ? 'start' : 'cine';
  let done = false, raf = 0, scene = null, imgsBase = null, homeBuilt = false, tl = TL_FULL, cine = null, custom = edit && hasLooks;
  E.gl = null; const marks = facts(); const hands = typist(); let gl = null, homeSig = null, preT = 0; const cam = { s: 0, x: 0, y: 0 };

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
  const setWho = () => { who.textContent = cleanName(nameIn.value); if (gl) { gl.setWho(cleanName(nameIn.value)); redraw(); } };
  nameIn.addEventListener('input', setWho);

  /* ---------- pile de calques ---------- */
  const stage = h('div.en-stage', { style: { width: fr.w + 'px', height: fr.h + 'px' } }); const parts = []; const vig = h('div.en-vig');
  const el = h('main.en-root', { role: 'dialog', 'aria-modal': 'true', 'aria-label': edit ? 'Changer d’avatar' : 'EDIVN Lab, écran d’entrée' }, h('div.en-scene', stage), vig, card, edit ? null : bar, edit ? null : foot, edit ? null : skipBtn);
  el.classList.add(phase === 'start' ? 'en-start' : 'en-cine'); if (first) el.classList.add('en-first'); if (edit) el.classList.add('en-edit'); if (still) el.classList.add('en-still');
  el.classList.toggle('en-hasp', hasLooks);
  doc.body.appendChild(el);
  if (!edit) doc.documentElement.classList.add('en-over', 'en-hide');   /* l'accueil, dessous : animations en attente, et masqué jusqu'au fondu (même recouvert, le navigateur l'assemblait à chaque image) */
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
    if (phase !== 'cine') dock(q);
    el.classList.add('en-ready'); if (gl) { gl.resize(vw, vh, g.devicePixelRatio || 1); redraw(); }
  };
  /* « Commencer » sur grand écran : la carte se range sous l'écran principal (le titre est alors affiché sur la dalle), la fenêtre et l'avatar restent visibles.
     Fenêtre trop petite, personnalisation, mobile : la carte garde sa place en haut à gauche. */
  function dock(q) {
    const want = !!(q && !edit && !custom && !portrait && vh >= 640 && vw >= 1000 && el.classList.contains('en-pic'));
    el.classList.toggle('en-dock', want);
    if (!want) { card.style.left = card.style.top = card.style.width = ''; return; }
    const xs = q.quad.map(p => ox + p[0] * sc), ys = q.quad.map(p => oy + p[1] * sc), l = Math.min.apply(null, xs), r = Math.max.apply(null, xs);
    const w = clamp(r - l, 430, 560), top = Math.max.apply(null, ys) + 16;
    card.style.width = w + 'px'; card.style.left = clamp((l + r) / 2 - w / 2, 12, vw - w - 12) + 'px'; card.style.top = top + 'px';
    if (top + card.offsetHeight > vh - (bar.offsetHeight || 40) - 44) { el.classList.remove('en-dock'); card.style.left = card.style.top = card.style.width = ''; }
  }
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
  /* L'accueil se construit d'avance, sous l'écran d'entrée, juste avant que la scène apparaisse : au clic sur « Jouer », il n'y a plus rien à calculer (avant : une image de 170 ms, visible).
     `homeSig` : le look avec lequel il a été bâti ; s'il change, l'accueil est rebâti pendant une pause. Le pseudo, lui, n'apparaît que dans son champ : il suffit de l'y recopier. */
  const sigOf = () => JSON.stringify(look), putName = v => { const n = app.root && app.root.querySelector('.hname'); if (n) n.value = v; };
  function prebuild() {
    if (done || edit || phase !== 'start' || !app || !app.home || homeSig === sigOf()) return; const sg = sigOf(), P0 = Game.profile(), n0 = P0.name;
    previewLook = look; try { app.home(); const sr = app.root && app.root.querySelector('.screen.home'); if (sr) sr.classList.add('posed'); homeSig = sg; } catch (e) { homeSig = null; } P0.name = n0; previewLook = null; if (app.root) app.root.inert = true;
  }
  function prebuildSoon() { if (edit || phase !== 'start') return; clearTimeout(preT); preT = setTimeout(() => { if (g.requestIdleCallback) g.requestIdleCallback(prebuild, { timeout: 800 }); else prebuild(); }, 700); }
  const home = () => {
    if (homeBuilt) return; homeBuilt = true; clearTimeout(preT); if (app && app.root) app.root.inert = false; if (homeSig && homeSig === lastSig && app.root.querySelector('.screen.home')) { putName(Game.profile().name); return; }
    try { app.home(); const sr = app.root && app.root.querySelector('.screen.home'); if (sr) sr.classList.add('posed'); } catch (e) { if (typeof console !== 'undefined') console.error(e); }
  };
  let lastSig = null;   /* look au moment de quitter « Commencer » */
  function cleanup() { clearTimeout(preT); doc.documentElement.classList.remove('en-over', 'en-hide'); cancelAnimationFrame(raf); cancelAnimationFrame(rt); g.removeEventListener('resize', onResize); g.removeEventListener('pointermove', onMove); g.removeEventListener('deviceorientation', onTilt); doc.removeEventListener('visibilitychange', onVis); g.removeEventListener('keydown', onKey, true); }
  /* fast : fondu court (Passer, images indisponibles, mouvement réduit) ; sinon : le fondu a déjà eu lieu pendant la cinématique */
  function leave(o) {
    if (done) return; done = true; phase = 'out'; markSeen(); cleanup(); home(); if (UI.resume && !edit) UI.resume.ask(app);
    if (app && app.root) app.root.inert = false;
    el.classList.remove('en-cine'); el.classList.add('en-leaving');
    const ms = o && o.instant ? 0 : 220; el.style.transition = 'opacity ' + ms + 'ms ease'; el.style.opacity = '0'; el.style.pointerEvents = 'none';
    setTimeout(() => { el.remove(); if (gl) gl.dispose(); }, ms + 30);
  }
  function cancel() { if (done) return; done = true; cleanup(); if (app && app.root) app.root.inert = false; el.remove(); if (gl) gl.dispose(); }
  /* « Passer » : mémorise le look (par défaut ou déjà choisi) et le pseudo, va à l'accueil sans cinématique */
  function skip() {
    if (edit) { cancel(); return; }
    if (phase === 'start') { lastSig = sigOf(); saveIdentity(nameIn.value, look); } leave({});
  }
  /* « Jouer » : enregistre l'identité puis lance la cinématique (complète à la première visite) ; sans images, ou mouvement réduit : fondu direct vers l'accueil */
  function play() {
    if (done || phase !== 'start') return;
    lastSig = sigOf(); saveIdentity(nameIn.value, look);
    if (edit) { done = true; cleanup(); if (app && app.root) app.root.inert = false; home(); el.style.transition = 'opacity .2s'; el.style.opacity = '0'; setTimeout(() => { el.remove(); if (gl) gl.dispose(); }, 230); return; }
    if (still || !scene) { leave({}); return; }
    startCine(false);
  }
  function startCine(short) {
    tl = short ? TL_SHORT : TL_FULL; phase = 'cine'; cine = { t0: 0, wait: true }; stage.style.transition = 'none';
    el.classList.remove('en-start'); el.classList.add('en-cine'); parts.forEach(p => { p.el.style.willChange = 'transform'; });
    setWho(); layout();
    if (doc.activeElement && doc.activeElement !== skipBtn && el.contains(doc.activeElement)) skipBtn.focus({ preventScroll: true });
    if (!raf && !done) raf = requestAnimationFrame(tick);
    /* L'accueil se construit AVANT que la cinématique démarre (déjà fait le plus souvent, voir prebuild ; sinon ≈ 0,2 s de travail du navigateur, qui se verrait en plein zoom) :
       l'interface s'efface d'abord (une image peinte), puis l'accueil est bâti sous le voile, puis le temps de la cinématique commence (cine.t0 est pris à la première image qui suit). */
    requestAnimationFrame(() => setTimeout(() => { if (done) return; home(); markSeen(); cine.wait = false; if (!raf) raf = requestAnimationFrame(tick); }, 0));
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
    prebuildSoon(); E.lookImages(look).then(I => { if (tok !== lookTok || done || !scene) return; applyLook(I); }, () => { /* décodage impossible : on garde l'avatar affiché */ });
  }
  const mkImg = (im, b, cls) => { const n = im.cloneNode(); n.alt = ''; n.draggable = false; Object.assign(n.style, { left: b.x + 'px', top: b.y + 'px', width: b.w + 'px', height: b.h + 'px' }); n.className = 'en-img' + (cls ? ' ' + cls : ''); return n; };
  function applyLook(I) {
    const S = scene, b = I.boxes; if (gl) { gl.setLook(I); redraw(); return; }
    const body = mkImg(I.body, b.body, 'en-body'); S.body.replaceWith(body); S.body = body;
    const head = mkImg(I.head, b.head, 'en-head'); S.head.replaceWith(head); S.head = head;
    const hair = I.hair && b.cheveux ? mkImg(I.hair, b.cheveux, 'en-hair3') : null; if (S.hair) S.hair.remove(); if (hair) S.headG.appendChild(hair); S.hair = hair;
    if (I.cat && b.cat) { const n = mkImg(I.cat, b.cat, 'en-cat'); if (S.cat) S.cat.replaceWith(n); else S.deskG.appendChild(n); S.cat = n; }
    I.arms.forEach((im, i) => { const n = mkImg(im, b.arm, 'en-arm'); n.style.transform = S.armImgs[i].style.transform; S.armImgs[i].replaceWith(n); S.armImgs[i] = n; });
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

  /* carte graphique : une seule surface ; en cas d'échec (pas de WebGL 2, rendu émulé, contexte perdu), les calques HTML prennent le relais */
  function buildGL(I) {
    if (still || !UI.sceneGL || /sans-gl/.test(hash())) return false; const base = {}; ['bg', 'desk', 'fg'].forEach(id => { const l = M.layers.find(x => x.id === id); base[id] = l && imgsBase[baseName(l.file)]; });
    if (!base.bg || !base.desk || !base.fg) return false; try { gl = UI.sceneGL.make({ M, base, boxes: I.boxes, force: /-gl/.test(hash()) }); } catch (e) { gl = null; } if (!gl) return false;
    gl.setLook(I); gl.setWho(cleanName(nameIn.value)); gl.setLine('', false); gl.setStatus('Connexion en cours'); stage.style.display = 'none'; el.querySelector('.en-scene').appendChild(gl.el); el.classList.add('en-isgl'); E.gl = gl;
    gl.el.addEventListener('webglcontextlost', e => { e.preventDefault(); if (done || !gl) return; gl.el.remove(); gl = null; E.gl = null; stage.style.display = ''; el.classList.remove('en-isgl'); scene = null; E.lookImages(look).then(J => { if (!done) build(J, true); }); });
    scene = { gl: true }; return true;
  }
  let lastT = 0, serial = -1;
  function redraw() { if (gl && !raf && scene) drawGL(lastT, 0); }
  function drawGL(t, dt) {
    const A = M.avatar, br = A.breathe, hd = A.head, per = hd.period_s || 7, c = cine && !cine.wait ? cine : null; let z = 1, k = 1;
    if (c) { const u = E.cineU || 0, zz = Math.exp(Math.log(Zend) * u), cx0 = ox + C.x * sc, cy0 = oy + C.y * sc, s1 = sc * zz; cam.s = s1; cam.x = cx0 + (vw / 2 - cx0) * u - s1 * C.x; cam.y = cy0 + (vh / 2 - cy0) * u - s1 * C.y; z = zz; k = 1 - u; }
    else { const e = cam.s && dt ? 1 - Math.exp(-dt * 11) : 1; cam.s += (sc - cam.s) * e; cam.x += (ox - cam.x) * e; cam.y += (oy - cam.y) * e; }
    const H = hands.pose(t), dockd = el.classList.contains('en-dock'); if (!cine) { const n = hands.serial + (H.caret ? .5 : 0); if (n !== serial) { serial = n; gl.setLine(hands.text, H.caret); } }
    const st = cine || custom ? 0 : dockd ? 1 : .35, cs = c ? E.cineS || {} : {};
    gl.draw({ t, cam, C, z, par: { x: cur.x * AMP * k, y: cur.y * AMP * k }, breathe: 1 + (br.scale || .006) * (.5 + .5 * Math.sin(2 * Math.PI * t / (br.period_s || 4.5))),
      head: ((hd.rot_deg || 3) * .7 * (.65 * Math.sin(2 * Math.PI * t / per) + .35 * Math.sin(2 * Math.PI * t / (per * .43) + 1.3)) + (H.key ? .25 * H.key : 0)) * Math.PI / 180,
      hand: H, title: c ? cs.lg : (dockd || cine ? 1 : .35), note: st, barA: c ? cs.bar : 0, bar: cs.p || 0 });
    lastT = t;
  }

  function build(I, noGL) {
    if (!noGL && buildGL(I)) { layout(); requestAnimationFrame(() => { el.classList.add('en-pic'); if (!done) layout(); }); arm(); return; }
    const byId = {}; M.layers.forEach(l => { byId[l.id] = l; });
    const mk = l => { const im = imgsBase[baseName(l.file)].cloneNode(); im.alt = ''; im.draggable = false; Object.assign(im.style, { left: l.x + 'px', top: l.y + 'px', width: l.w + 'px', height: l.h + 'px' }); im.className = 'en-img'; return im; };
    const dDesk = (byId.desk && byId.desk.depth) || 0.45;
    const grp = depth => { const d = h('div.en-grp', { style: { transformOrigin: C.x + 'px ' + C.y + 'px' } }); stage.appendChild(d); parts.push({ el: d, depth, k: clamp(Math.pow(depth / dDesk, 0.7), 0.55, 2.2), last: '' }); return d; };
    const A = M.avatar || {}, ad = (byId.avatar_body && byId.avatar_body.depth) || 0.55;
    /* fond + LED du fond ; bureau + écrans + vapeur ; avatar ; avant-plan. Une LED suit le calque qui la porte (champ « layer » du manifeste, sinon : le bureau si elle est dans sa boîte, sinon le fond). */
    const bgG = grp(byId.bg.depth), deskG = grp(dDesk), avG = grp(ad), fgG = grp(byId.fg.depth);
    bgG.appendChild(mk(byId.bg)); deskG.appendChild(mk(byId.desk));
    const inBox = (l, p) => p.x >= l.x && p.x <= l.x + l.w && p.y >= l.y && p.y <= l.y + l.h;
    (M.leds || []).forEach((L, i) => {
      const host = L.layer === 'bg' ? bgG : L.layer === 'desk' ? deskG : (inBox(byId.desk, L) ? deskG : bgG); const r = L.r || 2.5; const per = L.period_s || 2;
      host.appendChild(h('i.en-led' + (i % 3 ? '.fixe' : ''), { style: { left: (L.x - r) + 'px', top: (L.y - r) + 'px', width: (2 * r) + 'px', height: (2 * r) + 'px', background: L.color, boxShadow: '0 0 ' + (r * 3) + 'px ' + L.color, animationDuration: per + 's', animationDelay: (-(L.phase || 0) * per).toFixed(2) + 's' } }));
    });
    if (M.steam) deskG.appendChild(h('div.en-steam', { style: { left: M.steam.x + 'px', top: M.steam.y + 'px' } }, h('i'), h('i'), h('i')));
    /* écrans : HTML plaqué par matrix3d dans le calque du bureau (ils suivent sa parallaxe) */
    const place = (id, node, w, hh) => { const s = M.screens.find(x => x.id === id); if (!s) return; node.style.width = w + 'px'; node.style.height = hh + 'px'; node.style.transform = quadToMatrix3d(s.quad, w, hh); deskG.appendChild(node); };
    const asp = id => { const s = M.screens.find(x => x.id === id); return s && s.aspect ? s.aspect[1] / s.aspect[0] : 9 / 16; };
    place('main', mainScr, SCR_W, Math.round(SCR_W * asp('main'))); place('side', sideScr, 360, Math.round(360 * asp('side')));
    /* avatar par pièces : corps, tête, avant-bras ; la respiration porte les calques listés dans breathe.layers */
    const br = A.breathe || {}; const brIds = br.layers || ['avatar_body', 'avatar_head'];
    const brG = h('div.en-grp.en-fill', { style: { transformOrigin: ((br.pivot || [0, 0])[0]) + 'px ' + ((br.pivot || [0, 0])[1]) + 'px', willChange: 'transform' } });   /* respiration : couche à part, sinon le corps est rastérisé de nouveau à chaque image */ avG.appendChild(brG);
    const hostFor = id => (brIds.indexOf(id) >= 0 ? brG : avG);
    const body = mkImg(I.body, I.boxes.body, 'en-body'); hostFor('avatar_body').appendChild(body);
    const hd = A.head || {}; const hp = hd.pivot || [0, 0];
    const headG = h('div.en-grp.en-fill', { style: { transformOrigin: hp[0] + 'px ' + hp[1] + 'px', willChange: 'transform' } });   /* rotation de la tête : couche à part */ hostFor('avatar_head').appendChild(headG);
    const head = mkImg(I.head, I.boxes.head, 'en-head'); headG.appendChild(head); const hair = I.hair && I.boxes.cheveux ? mkImg(I.hair, I.boxes.cheveux, 'en-hair3') : null; if (hair) headG.appendChild(hair);
    const ar = A.arm || { frames: [] }; const armImgs = I.arms.map((im, i) => { const n = mkImg(im, I.boxes.arm, 'en-arm'); n.style.willChange = 'transform'; return n; });
    const armHost = hostFor('avatar_arm'); armImgs.forEach(n => armHost.appendChild(n));
    /* chat endormi : calque du bureau (même profondeur, même parallaxe), une image par robe */
    const cat = I.cat && I.boxes.cat ? mkImg(I.cat, I.boxes.cat, 'en-cat') : null; if (cat) deskG.appendChild(cat);
    fgG.appendChild(mk(byId.fg));
    ambience(bgG, deskG);
    parts.forEach(p => { p.el.style.willChange = 'transform'; });
    scene = { brG, headG, body, head, hair, armImgs, hd, br, ar, cat, deskG };
    layout();
    requestAnimationFrame(() => { el.classList.add('en-pic'); if (!done) layout(); });
    drawSide(0); arm();
  }
  /* scène posée : boucle, parallaxe, et cinématique raccourcie aux visites suivantes */
  function arm() {
    if (raf) return; if (!homeSig) prebuild();
    if (phase === 'cine') { if (still) { leave({}); return; } startCine(true); return; }   /* visite suivante : la cinématique raccourcie démarre dès que tout est décodé */
    if (still) return;
    g.addEventListener('pointermove', onMove, { passive: true });
    if ('DeviceOrientationEvent' in g && typeof g.DeviceOrientationEvent.requestPermission !== 'function') g.addEventListener('deviceorientation', onTilt, { passive: true });
    raf = requestAnimationFrame(tick);
  }

  /* ---- ambiance, en CSS seul (compositeur, aucun calcul par image) : pluie derrière la fenêtre, poussières dans la lumière des écrans ---- */
  function ambience(bgG, deskG) {
    if (still) return;
    const w = M.window;
    if (w) { const x = Math.min(w[0][0], w[3][0]), y = Math.min(w[0][1], w[1][1]); bgG.appendChild(h('div.en-rain', { 'aria-hidden': 'true', style: { left: x + 'px', top: y + 'px', width: (Math.max(w[1][0], w[2][0]) - x) + 'px', height: (Math.max(w[2][1], w[3][1]) - y) + 'px' } }, h('i'))); }
    for (let i = 0; i < 8; i++) deskG.appendChild(h('i.en-mote', { 'aria-hidden': 'true', style: { left: (900 + (i * 367) % 960) + 'px', top: (300 + (i * 211) % 380) + 'px', animationDuration: (9 + (i * 7) % 8) + 's', animationDelay: -((i * 13) % 11) + 's' } }));
  }
  /* images trop lentes pendant l'écran « Commencer » : on fige la scène (et le jeu passe en graphismes légers, en automatique) */
  const gaps = []; let measured = false;
  /* plus d'une image sur deux au-delà de 25 ms (moins de 40 images par seconde) : la machine peine */
  function measure(gap) {
    if (measured || !UI.gfx) return; gaps.push(gap); if (gaps.length < 90) return; measured = true;
    const mid = gaps.slice(20).sort((a, b) => a - b)[35];
    if (mid > 25 && gl && gl.lower()) { measured = false; gaps.length = 0; return; }   /* carte graphique lente : d'abord moins de points, puis la scène figée */
    if (mid > 25 && UI.gfx.reportSlow()) { still = true; el.classList.add('en-still'); cancelAnimationFrame(raf); raf = 0; parts.forEach(p => { p.el.style.transform = ''; p.el.style.willChange = 'auto'; }); g.removeEventListener('pointermove', onMove); redraw(); }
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
    const lg0 = el.classList.contains('en-dock') ? 1 : 0.3;   /* carte rangée sous l'écran : le titre y est déjà en pleine lumière */
    lg.style.opacity = ((lg0 + (1 - lg0) * ease((ct - T.on) / 0.45)) * (1 - ease((ct - T.f0) / ((T.end - T.f0) * 0.5)))).toFixed(3);   /* le texte de la page s'efface d'abord : pas de double texte avec l'accueil */
    const p = clamp((ct - T.b0) / (T.b1 - T.b0), 0, 1); barFill.style.transform = 'scaleX(' + p.toFixed(3) + ')';
    const st = p >= 1 ? 'Session ouverte' : 'Connexion en cours'; if (st !== lastSt) { status.textContent = st; lastSt = st; }
    if (!homeBuilt && ct >= T.home) home();
    E.cineS = { lg: +lg.style.opacity, bar: ease((ct - T.on) / 0.3) * (1 - ease((ct - T.f0) / ((T.end - T.f0) * 0.5))), p }; if (gl) { gl.setStatus(st); vig.style.opacity = (1 - Math.min(1, u * 1.6)).toFixed(3); if (portrait) el.style.setProperty('--hs', Math.round(hs0 + (vh * 1.6 - hs0) * Math.min(1, u * 2.5)) + 'px'); } else zoomTo(u, 1 - u);
    if (ct > T.f0 - 0.2 && !shown) { shown = true; doc.documentElement.classList.remove('en-hide'); }   /* l'accueil est peint juste avant de transparaître */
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
  let shown = false, lastSide = 0, odd = false, drawn = 0;
  function tick(now) {
    raf = 0; if (done || !visible) return;
    const s0 = performance.now(); if (!t0) { t0 = now; last = now; }
    const t = (now - t0) / 1000, dt = Math.min(0.1, (now - last) / 1000);
    if (now > last && phase === 'start' && !still) { measure(now - last); if (still) return; }
    /* carte graphique : une image sur deux au-delà de 110 Hz (60 à 100 images par seconde suffisent, et la carte se repose) */
    if (gl && now - drawn < 9) { raf = requestAnimationFrame(tick); return; } drawn = now; last = now;
    /* calques HTML, au repos (ni cinématique ni souris en mouvement), une image sur deux suffit : la respiration et la tête bougent lentement */
    if (!gl && !(cine && !cine.wait) && Math.abs(tgt.x - cur.x) + Math.abs(tgt.y - cur.y) < 0.002) { odd = !odd; if (odd) { raf = requestAnimationFrame(tick); return; } }
    /* parallaxe lissée (souris / inclinaison) */
    const k = 1 - Math.exp(-dt * 5); cur.x += (tgt.x - cur.x) * k; cur.y += (tgt.y - cur.y) * k;
    if (cine && !cine.wait) { if (!cine.t0) cine.t0 = now; stepCine((now - cine.t0) / 1000); if (done) return; }
    else if (!gl) parts.forEach(p => { const v = 'translate3d(' + (-cur.x * AMP * p.depth).toFixed(2) + 'px,' + (-cur.y * AMP * 0.6 * p.depth).toFixed(2) + 'px,0)'; if (v !== p.last) { p.el.style.transform = v; p.last = v; } });
    if (gl) drawGL(t, dt);
    else if (scene) {
      const S = scene, br = S.br, hd = S.hd;
      /* respiration : léger scale du corps et de la tête autour du pivot */
      const bs = 1 + (br.scale || 0.006) * (0.5 + 0.5 * Math.sin(2 * Math.PI * t / (br.period_s || 4.5)));
      const b = 'scale(' + bs.toFixed(5) + ')'; if (b !== S.bLast) { S.brG.style.transform = b; S.bLast = b; }
      /* tête : oscillation de quelques degrés autour du pivot (deux périodes mêlées) ; à 70 % de rot_deg du manifeste : à +3° un filet sombre de 1 px apparaît entre la capuche de la tête et celle du corps */
      const per = hd.period_s || 7, rot = (hd.rot_deg || 3) * 0.7 * (0.65 * Math.sin(2 * Math.PI * t / per) + 0.35 * Math.sin(2 * Math.PI * t / (per * 0.43) + 1.3));
      const r = 'rotate(' + rot.toFixed(3) + 'deg)'; if (r !== S.rLast) { S.headG.style.transform = r; S.rLast = r; }
      /* avant-bras : la main se lève, tape et glisse, en continu (pivot : le coude) */
      const H = hands.pose(t); if (!cine) { const n = hands.serial + (H.caret ? .5 : 0); if (n !== serial) { serial = n; status.textContent = hands.text + (H.caret ? '|' : '\u2007'); lastSt = ''; } }   /* la note s'écrit au rythme du doigt */
      const v = 'translate(0,' + (H.tap * .2).toFixed(2) + 'px) rotate(' + ((H.lift + H.tap) * .55).toFixed(2) + 'deg)'; if (v !== S.aLast) { S.armImgs[0].style.transform = v; S.aLast = v; }
    }
    /* courbes : ~5 images/s */
    if (!gl && t - lastSide > 0.2) { lastSide = t; drawSide(t); }
    const ms = performance.now() - s0; frames.n++; frames.avg += (ms - frames.avg) * 0.05; if (ms > frames.max) frames.max = ms;
    raf = requestAnimationFrame(tick);
  }
  return el;
};

/* ------------------------------------------------------------------ accueil : le même décor, en grand bandeau */
/* Remplit `band` d'un composite canvas des calques (fond, bureau, avatar du look choisi, avant-plan) : une image fixe, dessinée une fois (aucun coût ensuite).
   Le titre de l'accueil se pose sur l'écran principal (variables --sx/--sy/--sw/--sh), le chat du bureau est la mascotte (--cx/--cy/--cw/--ch).
   Retourne false si les calques ne sont pas embarqués. `wire(el)` branche les chats cachés, `fallback()` est appelé si le décodage échoue. */
const BANNER_RATIO = 0.36;   /* hauteur / largeur du recadrage : la fenêtre, l'avatar, l'écran entier et le dessus du bureau */
E.bannerCrop = M => {
  const fr = M.frame || { w: 1920, h: 1080 }, q = (M.screens || []).find(s => s.id === 'main');
  const top = q ? Math.min.apply(null, q.quad.map(p => p[1])) : 224, h = Math.round(fr.w * BANNER_RATIO);
  return { x: 0, y: clamp(Math.round(top - 56), 0, fr.h - h), w: fr.w, h };
};
/* petits chats cachés : la robe d'un des calques du chat endormi */
const catImg = (coat, cls) => h('img' + cls, { src: UI.ENTRY.av && UI.ENTRY.av['cat_' + coat] || '', alt: '', draggable: false });
const catCoats = () => { const L = LOOKS(); return L && L.cat ? L.cat.map(c => c.id) : []; };
const otherCoat = i => { const all = catCoats().filter(c => c !== (E.currentLook() || {}).cat); return all.length ? all[i % all.length] : null; };
const hiddenCat = (id, label, i, style) => h('button.hcatg.hspot', { type: 'button', 'data-cat': id, 'aria-label': label, style }, catImg(otherCoat(i), '.hspot-cat'));
/* la mascotte de l'accueil : le chat choisi à l'entrée (null sans les calques du chat) */
E.mascot = () => { const look = E.currentLook(); return look && look.cat && UI.ENTRY.av && UI.ENTRY.av['cat_' + look.cat] ? catImg(look.cat, '.hcatimg') : null; };

const screenPaint = (ctx, w, hh) => {   /* écran principal : fond de session et barre des tâches ; le titre est du vrai texte posé par-dessus */
  const gr = ctx.createLinearGradient(0, 0, w, hh); gr.addColorStop(0, '#231466'); gr.addColorStop(.55, '#140c40'); gr.addColorStop(1, '#090620'); ctx.fillStyle = gr; ctx.fillRect(0, 0, w, hh);
  const rg = ctx.createRadialGradient(w * .5, hh * .38, 10, w * .5, hh * .38, w * .55); rg.addColorStop(0, 'rgba(124,58,237,.38)'); rg.addColorStop(1, 'rgba(124,58,237,0)'); ctx.fillStyle = rg; ctx.fillRect(0, 0, w, hh);
  ctx.fillStyle = '#1a1250'; ctx.fillRect(0, hh - 28, w, 28); ctx.fillStyle = 'rgba(140,120,255,.32)'; ctx.fillRect(0, hh - 29, w, 1);
  [['#22d3ee', 26], ['rgba(168,85,247,.6)', 48], ['rgba(34,211,238,.45)', 70], ['rgba(240,171,252,.45)', 92]].forEach(t => { ctx.fillStyle = t[0]; ctx.fillRect(t[1], hh - 21, 14, 14); });
  ctx.fillStyle = 'rgba(200,190,255,.35)'; ctx.fillRect(w - 66, hh - 18, 44, 8);
  const sh = ctx.createLinearGradient(0, 0, w * .6, hh); sh.addColorStop(0, 'rgba(255,255,255,.08)'); sh.addColorStop(.45, 'rgba(255,255,255,.015)'); sh.addColorStop(.46, 'rgba(255,255,255,0)'); ctx.fillStyle = sh; ctx.fillRect(0, 0, w, hh);
};
const sidePaint = (ctx, w, hh) => { ctx.fillStyle = '#0d0a24'; ctx.fillRect(0, 0, w, hh); ['#22d3ee', '#a855f7', '#f0abfc'].forEach((col, k) => { ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.beginPath(); for (let x = 0; x <= w; x += 6) { const u = x / w * 6.2 + k * 2; const y = hh * (0.28 + 0.2 * k) + Math.sin(u) * hh * 0.1 + Math.sin(u * 2.3 + k) * hh * 0.045; if (x) ctx.lineTo(x, y); else ctx.moveTo(x, y); } ctx.stroke(); }); };

/* compose la scène dans un contexte 2D, repère de la trame décalé de (c.x, c.y) ; `withCat` : le chat endormi du bureau (sinon il est rendu à part, en bouton) */
const paintScene = (ctx, c, L, I, withCat) => {
  const M = UI.ENTRY.manifest, B = I.boxes, byId = {}; M.layers.forEach(l => { byId[l.id] = l; });
  const put = (im, b) => { if (im && b) ctx.drawImage(im, b.x - c.x, b.y - c.y, b.w, b.h); };
  ['bg', 'desk'].forEach(id => put(L[baseName(byId[id].file)], byId[id]));
  if (withCat) put(I.cat, B.cat);
  put(I.body, B.body); put(I.head, B.head); put(I.hair, B.cheveux); put(I.arms[0], B.arm);   /* même ordre que la scène ; boîtes du manifeste (tête : av_boxes.head) */
  if (byId.fg && L[baseName(byId.fg.file)]) put(L[baseName(byId.fg.file)], byId.fg);
  const scr = (id, w, hh, paint) => { const q = (M.screens || []).find(x => x.id === id); if (!q) return; const Q = q.quad; ctx.save(); ctx.beginPath(); Q.forEach((p, i) => { if (i) ctx.lineTo(p[0] - c.x, p[1] - c.y); else ctx.moveTo(p[0] - c.x, p[1] - c.y); }); ctx.closePath(); ctx.clip();
    ctx.setTransform((Q[1][0] - Q[0][0]) / w, (Q[1][1] - Q[0][1]) / w, (Q[3][0] - Q[0][0]) / hh, (Q[3][1] - Q[0][1]) / hh, Q[0][0] - c.x, Q[0][1] - c.y); paint(ctx, w, hh); ctx.restore(); };
  scr('main', SCR_W, 360, screenPaint); scr('side', 360, 270, sidePaint);
  (M.leds || []).forEach(l => { if (l.x >= c.x && l.x <= c.x + c.w && l.y >= c.y && l.y <= c.y + c.h) { ctx.fillStyle = l.color; ctx.shadowColor = l.color; ctx.shadowBlur = 8; ctx.beginPath(); ctx.arc(l.x - c.x, l.y - c.y, l.r || 2.5, 0, 6.2832); ctx.fill(); } });
  ctx.shadowBlur = 0;
};
/* thème coloré : le décor de l'accueil prend sa teinte (une seule passe au dessin, rien à l'affichage) ; Néon et le thème clair gardent les couleurs du rendu */
const grade = (ctx, w, hh) => {
  const t = UI.themes && UI.themes.current(); if (!t || t.id === 'neon' || t.id === 'paper') return;
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'color'; ctx.globalAlpha = 0.62; const g2 = ctx.createLinearGradient(0, 0, w, 0); g2.addColorStop(0, t.vars['--hv']); g2.addColorStop(1, t.vars['--accent']); ctx.fillStyle = g2; ctx.fillRect(0, 0, w, hh); ctx.restore();
};
const sceneAssets = () => Promise.all([E.load(), E.lookImages(E.currentLook())]);

E.banner = function (band, wire, fallback) {
  if (!E.hasAssets()) return false;
  const M = UI.ENTRY.manifest, c = E.bannerCrop(M), hd = ((M.avatar || {}).head || {}).pivot || [c.x + c.w * 0.26, c.y];
  const main = (M.screens || []).find(s => s.id === 'main'), Q = main ? main.quad : [[957, 224], [1547, 227], [1540, 558], [957, 560]];
  const sx = Math.min(Q[0][0], Q[3][0]), sy = Math.min(Q[0][1], Q[1][1]), sw = Math.max(Q[1][0], Q[2][0]) - sx, sh = Math.max(Q[2][1], Q[3][1]) - sy;
  /* la mascotte de l'accueil dort sur le petit écran : au niveau du bureau, le recadrage du bandeau la coupait */
  const deskCat = (M.av_boxes || {}).cat || { x: 1728, y: 560, w: 155, h: 151 };
  const side = (M.screens || []).find(s => s.id === 'side'), SQ = side ? side.quad : [[1562, 416], [1813, 416], [1807, 613], [1557, 608]];
  const catBox = { x: (SQ[0][0] + SQ[1][0]) / 2 - deskCat.w * 0.38, y: SQ[0][1] - deskCat.h * 0.8, w: deskCat.w, h: deskCat.h };
  const inner = h('div.hb3-in', { style: { aspectRatio: c.w + ' / ' + c.h } });
  const cv = h('canvas.hb3-cv', { width: c.w, height: c.h, 'aria-hidden': 'true' }); inner.appendChild(cv);
  /* chats cachés : positions du manifeste (`cats.c1`, `cats.c2`, en pixels de la trame) ou, à défaut : sur l'appui de la fenêtre, et perché sur l'écran secondaire */
  [['c1', 'Chat caché à la fenêtre', 742, 516], ['c2', 'Chat caché derrière l’écran', 1836, 600]].forEach(([id, label, fx, fy], i) => {
    const P = M.cats && M.cats[id] ? M.cats[id] : { x: fx, y: fy };
    inner.appendChild(hiddenCat(id, label, i, { left: (clamp((P.x - c.x) / c.w, 0.03, 0.97) * 100).toFixed(2) + '%', top: (clamp((P.y - c.y) / c.h, 0.06, 0.9) * 100).toFixed(2) + '%' }));
  });
  band.classList.add('hb3'); band.appendChild(inner);
  /* cadrage « cover » à la main : la boîte interne déborde, elle n'est jamais déformée. Large : l'écran principal reste entier, sous le haut du bandeau. */
  const fit = () => {
    const bw = band.clientWidth, bh = band.clientHeight; if (!bw || !bh) return;
    const s = Math.max(bw / c.w, bh / c.h), W = c.w * s, H = c.h * s, narrow = W > bw * 2;
    inner.style.width = W + 'px'; inner.style.height = H + 'px';
    const left = clamp(narrow ? -(hd[0] - c.x - 260) * s : bw / 2 - W / 2, bw - W, 0), top = clamp(-(sy - c.y - 22) * s, bh - H, 0);   /* bandeau étroit (mobile) : l'avatar entier à gauche, le début de l'écran à droite */
    inner.style.left = left + 'px'; inner.style.top = top + 'px';
    const hero = band.parentNode; if (!hero) return;
    const set = (k, v) => hero.style.setProperty(k, Math.round(v) + 'px');
    set('--sx', left + (sx - c.x) * s); set('--sy', top + (sy - c.y) * s); set('--sw', sw * s); set('--sh', sh * s);
    set('--cx', left + (catBox.x - c.x) * s); set('--cy', top + (catBox.y - c.y) * s); set('--cw', catBox.w * s); set('--ch', catBox.h * s);
  };
  if (g.ResizeObserver) { const ro = new g.ResizeObserver(fit); ro.observe(band); } else g.addEventListener('resize', fit);
  g.requestAnimationFrame(fit);
  wire(band);
  sceneAssets().then(R => {
    paintScene(cv.getContext('2d'), c, R[0], R[1], !E.mascot()); grade(cv.getContext('2d'), c.w, c.h); band.classList.add('hb3-on'); fit(); E.backdrop();
  }, () => { if (fallback) fallback(); });
  return true;
};
/* pied de l'accueil : le dessous du bureau (tour, câbles), avec deux autres chats à trouver ; false : pied dessiné d'origine */
E.floor = function (floor, wire) {
  if (!E.hasAssets() || !catCoats().length) return false;
  const c = { x: 0, y: 760, w: 1920, h: 300 };
  const inner = h('div.hf3-in', { style: { aspectRatio: c.w + ' / ' + c.h } });
  const cv = h('canvas.hb3-cv', { width: c.w, height: c.h, 'aria-hidden': 'true' }); inner.appendChild(cv);
  [['f1', 'Chat caché près de l’unité centrale', 1140, 975, 2], ['f2', 'Chat caché sous le bureau', 1700, 930, 3]].forEach(([id, label, x, y, i]) => {
    inner.appendChild(hiddenCat(id, label, i, { left: ((x - c.x) / c.w * 100).toFixed(2) + '%', top: ((y - c.y) / c.h * 100).toFixed(2) + '%' }));
  });
  floor.classList.add('hf3'); floor.appendChild(inner); wire(floor);
  sceneAssets().then(R => { paintScene(cv.getContext('2d'), c, R[0], R[1], true); grade(cv.getContext('2d'), c.w, c.h); floor.classList.add('hb3-on'); }, () => { /* décodage impossible : pied vide, les chats restent trouvables */ });
  return true;
};
/* fond flouté du décor pour le reste du jeu (variable CSS --da-room) : calculé une seule fois par thème, en tout petit, puis étiré par le navigateur (aucun flou CSS).
   Le flou est fait de copies décalées, superposées à parts égales : 1 ms, contre 100 ms et plus quand les points étaient lus et moyennés en JavaScript.
   Il attend un moment libre : l'accueil s'affiche d'abord. */
let backdropDone = '';
E.backdrop = function () {
  const tid = UI.themes ? UI.themes.saved() : 'neon'; if (backdropDone === tid || !doc || !E.hasAssets()) return; backdropDone = tid;
  const idle = g.requestIdleCallback ? f => g.requestIdleCallback(f, { timeout: 1500 }) : f => setTimeout(f, 200);
  sceneAssets().then(R => idle(() => {
    if (backdropDone !== tid) return;   /* thème changé entre-temps : l'autre demande s'en charge */
    const W = 160, H = 90, mk = () => { const c = doc.createElement('canvas'); c.width = W; c.height = H; return c; }, ctx = c => c.getContext('2d', { willReadFrequently: true });
    let a = mk(), b = mk(); const ax = ctx(a), M = UI.ENTRY.manifest, byId = {}; M.layers.forEach(l => { byId[l.id] = l; });
    ax.imageSmoothingQuality = 'medium'; ax.setTransform(1 / 12, 0, 0, 1 / 12, 0, 0); ['bg', 'desk'].forEach(id => { const l = byId[id]; ax.drawImage(R[0][baseName(l.file)], l.x, l.y, l.w, l.h); }); ax.setTransform(1, 0, 0, 1, 0, 0); grade(ax, W, H);
    [[1, 0], [0, 1], [1, 0], [0, 1]].forEach(d => { const x = ctx(b); [0, -2, -1, 1, 2].forEach((o, n) => { x.globalAlpha = 1 / (n + 1); x.drawImage(a, o * d[0], o * d[1]); }); const t = a; a = b; b = t; });
    doc.documentElement.style.setProperty('--da-room', 'url(' + a.toDataURL('image/png') + ')');
  })).catch(() => { backdropDone = ''; });
};
})(typeof window !== 'undefined' ? window : globalThis);
