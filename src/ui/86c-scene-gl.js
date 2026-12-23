/* ============================================================================
   Écran d'entrée, affichage par la carte graphique (WebGL 2) : la scène tient dans UNE seule surface.
   Avant : une quarantaine de calques HTML (images, voyants, poussières, pluie), que le navigateur assemblait à chaque image ; le texte de l'écran, réduit sans lissage,
   perdait des traits pendant le zoom. Ici chaque calque est une texture avec mipmaps (réduction lissée) et une image coûte une cinquantaine de rectangles à la carte graphique.
   `UI.sceneGL.make({ M, base, boxes })` renvoie null si WebGL 2 manque ou s'il est émulé par le processeur : 87-entry.js garde alors ses calques HTML.
   Rien n'est calculé en 3D : ce sont les images rendues d'avance (assets/entry/), déplacées, réduites et éclairées. Aucun texte de commande n'est écrit d'avance.
   ============================================================================ */
(function (g) {
'use strict';
const SIM = g.SIM, UI = SIM.ui = SIM.ui || {}; const doc = g.document;
const GL = UI.sceneGL = {};
const SW = 640, SH = 360;            /* repère virtuel de l'écran principal */
const MAXW = 2200;                   /* les images font 1920 de large : inutile de calculer plus de points */
const MONO = 'ui-monospace, "Cascadia Mono", Consolas, "DejaVu Sans Mono", Menlo, monospace', SANS = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

/* ---- matrices 3x3, rangées par colonnes (format WebGL) ---- */
const mul = (a, b) => { const o = new Float32Array(9); for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) o[c * 3 + r] = a[r] * b[c * 3] + a[3 + r] * b[c * 3 + 1] + a[6 + r] * b[c * 3 + 2]; return o; };
const aff = (sx, sy, tx, ty) => new Float32Array([sx, 0, 0, 0, sy, 0, tx, ty, 1]);
const about = (px, py, s, rad) => { const c = Math.cos(rad) * s, n = Math.sin(rad) * s; return new Float32Array([c, n, 0, -n, c, 0, px - c * px + n * py, py - n * px - c * py, 1]); };
/* rectangle unité -> quadrilatère (même calcul que quadToMatrix3d de 87-entry.js) */
const homog = q => { const m = UI.entry.quadToMatrix3d(q, 1, 1).slice(9, -1).split(',').map(Number); return new Float32Array([m[0], m[1], m[3], m[4], m[5], m[7], m[12], m[13], m[15]]); };
GL.mat = { mul, aff, about, homog };

const VS = '#version 300 es\nin vec2 p; uniform mat3 m; uniform vec4 r; out vec2 uv; out vec2 lo; void main(){ lo = p; uv = r.xy + p * r.zw; vec3 q = m * vec3(p, 1.); gl_Position = vec4(q.xy, 0., q.z); }';
const HEAD = '#version 300 es\nprecision highp float; in vec2 uv; in vec2 lo; out vec4 o; uniform float a; uniform float t; uniform vec4 c; uniform vec4 k; ';
const FS = {
  img: HEAD + 'uniform sampler2D s; void main(){ o = texture(s, uv) * a; }',
  /* page d'écran : bord adouci sur un point (sinon marches d'escalier sur le cadre) */
  page: HEAD + 'uniform sampler2D s; void main(){ vec2 e = fwidth(lo) * 1.2; vec2 q = smoothstep(vec2(0.), e, lo) * smoothstep(vec2(0.), e, 1. - lo); o = texture(s, uv) * a * q.x * q.y; }',
  /* avant-bras : une seule image, déformée en douceur. k = (levée de la main, appui du doigt, glissement, 0) en pixels de l'image ; le bord de la manche, collé au bras, ne bouge pas (sinon un filet noir s'ouvre au coude). */
  arm: HEAD + 'uniform sampler2D s; void main(){ vec2 z = c.xy; vec2 x = uv * z; float w = smoothstep(7., 27., x.x - 4. - (x.y - 11.) * .4), f = smoothstep(50., 69., x.x); vec2 y = x - vec2(k.z * w, k.x * w + k.y * f); if (y.x < 0. || y.y < 0. || y.x > z.x || y.y > z.y) discard; o = texture(s, y / z) * a; }',
  /* point lumineux : coeur net et halo */
  dot: HEAD + 'void main(){ float d = length(lo * 2. - 1.); float e = smoothstep(k.x, k.x * .55, d) + k.y * pow(max(0., 1. - d), 2.2); o = vec4(c.rgb * e * a, 0.); }',
  /* halo autour d\'un écran : k = (marge x, marge y) en fraction du rectangle */
  halo: HEAD + 'void main(){ vec2 q = max(abs(lo - .5) - (.5 - k.xy), 0.) / k.xy; float d = length(q); o = vec4(c.rgb * pow(max(0., 1. - d), 2.) * a, 0.); }',
  flat: HEAD + 'void main(){ o = vec4(mix(c.rgb, k.rgb, lo.x), 1.) * a; }',
  /* pluie dans la fenêtre : trois épaisseurs de traits fins */
  rain: HEAD + 'float h(float n){ return fract(sin(n * 91.7) * 4375.5); } void main(){ float v = 0.; for (int i = 0; i < 3; i++) { float n = 46. + float(i) * 34.; float x = lo.x * n + lo.y * 2.2; float q = floor(x), r = h(q + float(i) * 57.); float y = fract(lo.y * (1.1 + r * .5) - t * (.9 + r * .8) + r * 9.); float w = smoothstep(.5, .1, abs(fract(x) - .5) * 3.2); v += step(.62, r) * w * smoothstep(0., .02, y) * smoothstep(.16, .02, y) * (.5 - float(i) * .12); } o = vec4(vec3(.62, .72, 1.) * v * a, 0.); }',
  steam: HEAD + 'float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 4758.5); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + 1.), f.x), f.y); } void main(){ float y = 1. - lo.y; float x = lo.x - .5 + (n(vec2(y * 3. - t * .5, 1.)) - .5) * .5 * y; float w = .10 + y * .22; float e = exp(-x * x / (w * w)) * smoothstep(0., .12, y) * pow(1. - y, 1.4); e *= .45 + .75 * n(vec2(lo.x * 5., y * 4. - t * .9)); o = vec4(vec3(.88, .84, 1.) * e * a, e * a * .55); }',
  /* écran secondaire : courbes de supervision, calculées point par point, sans chiffres ni légende */
  side: HEAD + 'void main(){ vec3 col = vec3(.051, .039, .141); vec2 g = abs(fract(lo * vec2(8., 6.)) - .5); col += vec3(.10, .085, .19) * smoothstep(.47, .5, max(g.x, g.y)); vec3 C[3] = vec3[3](vec3(.133, .827, .933), vec3(.659, .333, .969), vec3(.941, .671, .988)); for (int i = 0; i < 3; i++) { float f = float(i); float u = lo.x * 6.2 + t * (.5 + f * .17) + f * 2.; float y = .28 + .2 * f + sin(u) * .1 + sin(u * 2.3 + f) * .045; float sl = 6.2 * (cos(u) * .1 + cos(u * 2.3 + f) * .1035) * .75; float d = abs(lo.y - y) / sqrt(1. + sl * sl); float e = fwidth(lo.y) * 1.2; col += C[i] * (smoothstep(.007 + e, .007 - e, d) + .35 * exp(-d * 34.)); } vec2 q = smoothstep(vec2(0.), fwidth(lo) * 1.2, lo) * smoothstep(vec2(0.), fwidth(lo) * 1.2, 1. - lo); o = vec4(col * (.86 + .14 * a), 1.) * q.x * q.y; }'
};

const canvas2 = (w, h) => { const c = doc.createElement('canvas'); c.width = w; c.height = h; return c; };
/* page de l'écran principal : fond de session et barre des tâches */
function panelCanvas() {
  const c = canvas2(1280, 720), x = c.getContext('2d'); x.scale(2, 2);
  let gr = x.createLinearGradient(0, 0, SW, SH); gr.addColorStop(0, '#231466'); gr.addColorStop(.55, '#150d44'); gr.addColorStop(1, '#0b0724'); x.fillStyle = gr; x.fillRect(0, 0, SW, SH);
  gr = x.createRadialGradient(SW * .5, SH * .36, 10, SW * .5, SH * .36, SW * .55); gr.addColorStop(0, 'rgba(124,58,237,.42)'); gr.addColorStop(1, 'rgba(124,58,237,0)'); x.fillStyle = gr; x.fillRect(0, 0, SW, SH);
  x.fillStyle = '#1a1250'; x.fillRect(0, SH - 28, SW, 28); x.fillStyle = 'rgba(140,120,255,.32)'; x.fillRect(0, SH - 29, SW, 1);
  [['#22d3ee', 26], ['rgba(168,85,247,.6)', 48], ['rgba(34,211,238,.45)', 70], ['rgba(240,171,252,.45)', 92]].forEach(t => { x.fillStyle = t[0]; x.fillRect(t[1], SH - 21, 14, 14); });
  x.fillStyle = 'rgba(200,190,255,.35)'; x.fillRect(SW - 66, SH - 18, 44, 8);
  gr = x.createLinearGradient(0, 0, SW * .6, SH); gr.addColorStop(0, 'rgba(255,255,255,.08)'); gr.addColorStop(.45, 'rgba(255,255,255,.015)'); gr.addColorStop(.46, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, SW, SH);
  return c;
}
const fitFont = (x, txt, size, max, font) => { let s = size; do { x.font = font.replace('$', s); s -= 1; } while (s > 9 && x.measureText(txt).width > max); };
/* titre et session : 640 x 150 du repère, à partir de y = 84 */
function titleCanvas(name) {
  const k = 3, c = canvas2(SW * k, 110 * k), x = c.getContext('2d'); x.scale(k, k); x.textAlign = 'center'; x.textBaseline = 'middle';
  if ('letterSpacing' in x) x.letterSpacing = '2.6px';
  x.font = '800 42px ' + MONO; const T = 'EDIVN_LAB';
  x.fillStyle = 'rgba(34,211,238,.6)'; x.fillText(T, SW / 2 + 1.8, 32); x.fillStyle = 'rgba(168,85,247,.85)'; x.fillText(T, SW / 2 - 1.8, 32);
  x.shadowColor = 'rgba(124,58,237,.75)'; x.shadowBlur = 22 * k; x.fillStyle = '#f4f0ff'; x.fillText(T, SW / 2, 32); x.shadowBlur = 0;
  if ('letterSpacing' in x) x.letterSpacing = '0px';
  const a = 'Session de ', all = a + name; let s = 23; do { x.font = '400 ' + s + 'px ' + SANS; s -= 1; } while (s > 11 && x.measureText(all).width > 560);
  const wa = x.measureText(a).width; x.textAlign = 'left'; x.font = x.font; const f = x.font, b = f.replace(/^(400 )?/, '700 '); x.font = b; const wn = x.measureText(name).width, x0 = (SW - wa - wn) / 2;
  x.font = f; x.fillStyle = '#e8e2ff'; x.fillText(a, x0, 84); x.font = b; x.fillStyle = '#22d3ee'; x.fillText(name, x0 + wa, 84);
  return c;
}
/* ligne d'une hauteur de 30 : notes en cours de frappe, ou état de la connexion */
function lineCanvas(c, txt, color, caret) {
  const k = 3, x = c.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, c.width, c.height); x.scale(k, k); x.textBaseline = 'middle';
  if (txt || caret) { fitFont(x, txt || 'M', 17, 500, '500 $px ' + SANS); const w = x.measureText(txt).width, x0 = (SW - w) / 2; x.fillStyle = color; x.fillText(txt, x0, 15); if (caret) { x.fillStyle = '#22d3ee'; x.fillRect(x0 + w + 3, 5, 2.4, 20); } }
  return c;
}

/* `force` : accepte aussi un rendu par le processeur (tests, #entree-gl) */
GL.make = function (o) {
  if (!doc) return null;
  const cv = canvas2(16, 16); cv.className = 'en-gl'; cv.setAttribute('aria-hidden', 'true');
  let x = null; try { x = cv.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'default', failIfMajorPerformanceCaveat: !o.force }); } catch (e) { x = null; }
  if (!x) return null;
  /* failIfMajorPerformanceCaveat ne suffit pas : Chromium accorde parfois un WebGL émulé par le processeur, plus lent que les calques HTML. Le nom du moteur le trahit. */
  const nameOf = () => { const e = x.getExtension('WEBGL_debug_renderer_info'); return String(x.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : x.RENDERER) || ''); };
  if (!o.force && /swiftshader|llvmpipe|softpipe|basic render|software/i.test(nameOf())) { const e = x.getExtension('WEBGL_lose_context'); if (e) e.loseContext(); return null; }
  const M = o.M, P = {}, S = { t: 0 }, tex = {}; let lost = false, vw = 1, vh = 1, scale = 1;
  const prog = fs => {
    const mk = (type, src) => { const s = x.createShader(type); x.shaderSource(s, src); x.compileShader(s); return s; }, p = x.createProgram(), v = mk(x.VERTEX_SHADER, VS), f = mk(x.FRAGMENT_SHADER, fs);
    x.attachShader(p, v); x.attachShader(p, f); x.bindAttribLocation(p, 0, 'p'); x.linkProgram(p);
    if (!x.getProgramParameter(p, x.LINK_STATUS)) throw new Error(x.getShaderInfoLog(f) || x.getProgramInfoLog(p) || 'programme');
    const u = {}; ['m', 'r', 'a', 't', 'c', 'k'].forEach(n => { u[n] = x.getUniformLocation(p, n); }); return { p, u };
  };
  try { Object.keys(FS).forEach(k => { P[k] = prog(FS[k]); }); } catch (e) { if (typeof console !== 'undefined') console.warn('scène WebGL : ' + e.message); return null; }
  const vb = x.createBuffer(); x.bindBuffer(x.ARRAY_BUFFER, vb); x.bufferData(x.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), x.STATIC_DRAW); x.enableVertexAttribArray(0); x.vertexAttribPointer(0, 2, x.FLOAT, false, 0, 0);
  x.enable(x.BLEND); x.blendFunc(x.ONE, x.ONE_MINUS_SRC_ALPHA); x.pixelStorei(x.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  const aniso = x.getExtension('EXT_texture_filter_anisotropic');
  const put = (name, src) => {
    const T = tex[name] || (tex[name] = x.createTexture()); x.bindTexture(x.TEXTURE_2D, T); x.texImage2D(x.TEXTURE_2D, 0, x.RGBA, x.RGBA, x.UNSIGNED_BYTE, src); x.generateMipmap(x.TEXTURE_2D);
    x.texParameteri(x.TEXTURE_2D, x.TEXTURE_MIN_FILTER, x.LINEAR_MIPMAP_LINEAR); x.texParameteri(x.TEXTURE_2D, x.TEXTURE_MAG_FILTER, x.LINEAR); x.texParameteri(x.TEXTURE_2D, x.TEXTURE_WRAP_S, x.CLAMP_TO_EDGE); x.texParameteri(x.TEXTURE_2D, x.TEXTURE_WRAP_T, x.CLAMP_TO_EDGE);
    if (aniso) x.texParameterf(x.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4);
  };
  const L = {}; M.layers.forEach(l => { L[l.id] = l; }); let B = o.boxes, has = {};
  ['bg', 'desk', 'fg'].forEach(id => put(id, o.base[id])); put('panel', panelCanvas()); const lineC = canvas2(SW * 3, 90), statC = canvas2(SW * 3, 90); put('line', lineC); put('stat', statC);
  let who = null, line = '', stat = '';
  const api = { el: cv, canvas: cv };
  api.setWho = n => { if (n !== who) { who = n; put('title', titleCanvas(n)); } };
  api.setLine = (txt, caret) => { const s = txt + '|' + caret; if (s !== line) { line = s; put('line', lineCanvas(lineC, txt, '#cfc6f5', caret)); } };
  api.setStatus = s => { if (s !== stat) { stat = s; put('stat', lineCanvas(statC, s, '#b9b0e6', false)); } };
  api.setLook = I => { B = I.boxes; has = {}; [['body', I.body], ['head', I.head], ['hair', I.hair], ['cat', I.cat], ['arm', I.arms[0]]].forEach(e => { if (e[1]) { put(e[0], e[1]); has[e[0]] = true; } }); };
  api.resize = (w, h, dpr) => { vw = w; vh = h; const k = Math.min(dpr || 1, MAXW / w, 2) * scale; const W = Math.max(1, Math.round(w * k)), H = Math.max(1, Math.round(h * k)); if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; } };
  api.lower = () => { if (scale < .8) return false; scale = .7; api.resize(vw, vh, g.devicePixelRatio || 1); return true; };
  api.dispose = () => { lost = true; Object.keys(tex).forEach(k => x.deleteTexture(tex[k])); const e = x.getExtension('WEBGL_lose_context'); if (e) e.loseContext(); };
  api.isLost = () => lost || x.isContextLost();
  api.name = nameOf;

  const quads = {}; (M.screens || []).forEach(s => { quads[s.id] = homog(s.quad); }); const winM = M.window ? homog(M.window) : null;
  const deskBox = L.desk, inDesk = p => p.x >= deskBox.x && p.x <= deskBox.x + deskBox.w && p.y >= deskBox.y && p.y <= deskBox.y + deskBox.h;
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
  const leds = (M.leds || []).map((l, i) => ({ x: l.x, y: l.y, r: l.r || 2.5, c: rgb(l.color), per: l.period_s || 2, ph: l.phase || 0, bg: l.layer === 'bg' || (l.layer !== 'desk' && !inDesk(l)), blink: i % 3 === 0 }));
  const motes = []; for (let i = 0; i < 14; i++) motes.push({ x: 880 + (i * 367) % 980, y: 260 + (i * 211) % 420, s: .5 + ((i * 7) % 5) / 8, p: i * 1.7, r: 1.6 + (i % 3) * .7 });
  const FULL = new Float32Array([0, 0, 1, 1]); let cur = null, proj = null;
  const quad = (pr, m, a, opt) => {
    const q = P[pr]; if (cur !== q) { x.useProgram(q.p); cur = q; if (q.u.t) x.uniform1f(q.u.t, S.t); }
    x.uniformMatrix3fv(q.u.m, false, mul(proj, m)); x.uniform4fv(q.u.r, (opt && opt.r) || FULL); if (q.u.a) x.uniform1f(q.u.a, a); if (opt && opt.c && q.u.c) x.uniform4fv(q.u.c, opt.c); if (opt && opt.k && q.u.k) x.uniform4fv(q.u.k, opt.k);
    if (opt && opt.t) x.bindTexture(x.TEXTURE_2D, tex[opt.t]); x.drawArrays(x.TRIANGLE_STRIP, 0, 4);
  };
  const rect = b => aff(b.w, b.h, b.x, b.y), img = (n, m, b) => quad('img', mul(m, rect(b)), 1, { t: n });
  const glow = (m, px, py, r, c, a, core, halo) => quad('dot', mul(m, aff(2 * r, 2 * r, px - r, py - r)), a, { c: [c[0], c[1], c[2], 1], k: [core, halo, 0, 0] });

  /* s : { t, cam: {s, x, y}, C, z, par: {x, y}, breathe, head (rad), hand: {lift, tap, dx, key}, title, bar, note, still } */
  api.draw = s => {
    if (api.isLost()) return false; S.t = s.t % 3600; x.viewport(0, 0, cv.width, cv.height); cur = null; Object.keys(P).forEach(k => { if (P[k].u.t) { x.useProgram(P[k].p); x.uniform1f(P[k].u.t, S.t); } });
    proj = mul(new Float32Array([2 / vw, 0, 0, 0, -2 / vh, 0, -1, 1, 1]), aff(s.cam.s, s.cam.s, s.cam.x, s.cam.y));
    const dD = L.desk.depth || .45, G = d => { const k = Math.max(.55, Math.min(2.2, Math.pow(d / dD, .7))), r = Math.pow(s.z, k - 1); return mul(aff(1, 1, -s.par.x * d, -s.par.y * .6 * d), about(s.C.x, s.C.y, r, 0)); };
    const near = 1 - Math.min(1, Math.max(0, (s.z - 1) / 1.6));     /* effets fins effacés quand la caméra approche */
    const bg = G(L.bg.depth), desk = G(dD), av = G((L.avatar_body && L.avatar_body.depth) || .55), fg = G(L.fg.depth);
    img('bg', bg, L.bg);
    if (winM && near > 0) quad('rain', mul(bg, winM), .36 * near);
    leds.forEach(l => { if (l.bg) led(bg, l, s); });
    /* halo des écrans sur le mur, puis le bureau */
    img('desk', desk, L.desk);
    leds.forEach(l => { if (!l.bg) led(desk, l, s); });
    [['main', .30], ['side', .20]].forEach(e => { if (quads[e[0]]) quad('halo', mul(mul(desk, quads[e[0]]), aff(1.28, 1.42, -.14, -.21)), e[1], { c: [.43, .31, 1, 1], k: [.14 / 1.28, .21 / 1.42, 0, 0] }); });
    if (has.cat && B.cat) img('cat', desk, B.cat);
    if (quads.side) quad('side', mul(desk, quads.side), 1);
    if (quads.main) {
      const q = mul(desk, quads.main), at = (y, h) => mul(q, aff(1, h / SH, 0, y / SH));
      quad('page', q, 1, { t: 'panel' });
      if (s.title > 0) quad('img', at(82, 110), s.title, { t: 'title' });
      if (s.note > 0) quad('img', at(200, 30), s.note, { t: 'line' });
      if (s.barA > 0) {
        const b = (px, py, w, h, c1, c2, a) => quad('flat', mul(q, aff(w / SW, h / SH, px / SW, py / SH)), a * s.barA, { c: c1, k: c2 });
        b(193, 203, 254, 14, [.29, .24, .55, 1], [.29, .24, .55, 1], 1); b(195, 205, 250, 10, [.043, .027, .125, 1], [.043, .027, .125, 1], 1);
        if (s.bar > 0) b(196, 206, 248 * s.bar, 8, [.486, .227, .929, 1], [.133, .827, .933, 1], 1); quad('img', at(224, 30), s.barA, { t: 'stat' });
      }
    }
    if (M.steam && near > 0) quad('steam', mul(desk, aff(62, 96, M.steam.x - 26, M.steam.y - 92)), .42 * near);
    if (near > 0) motes.forEach(p => { const a = .5 + .5 * Math.sin(s.t * .35 * p.s + p.p); glow(desk, p.x + Math.sin(s.t * .21 * p.s + p.p) * 26, p.y - ((s.t * 7 * p.s + p.p * 40) % 130) + 60, p.r * 3, [.8, .78, 1], .42 * a * near, .45, .5); });
    /* avatar : corps et tête respirent, la tête tourne un peu, la main tape */
    const A = M.avatar, bp = A.breathe.pivot, hp = A.head.pivot, bm = mul(av, about(bp[0], bp[1], s.breathe, 0)), hm = mul(bm, about(hp[0], hp[1], 1, s.head));
    if (has.body) img('body', bm, B.body);
    if (has.head) img('head', hm, B.head); if (has.hair && B.cheveux) img('hair', hm, B.cheveux);
    if (has.arm) {
      const b = B.arm, m = 10, H = s.hand;
      if (H.key > 0 && near > 0) glow(av, b.x + 72 + H.dx, b.y + 41, 20, [.45, .62, 1], .8 * H.key * near, .02, .9);      /* la touche s'éclaire sous le doigt */
      quad('arm', mul(av, aff(b.w + 2 * m, b.h + 2 * m, b.x - m, b.y - m)), 1, { t: 'arm', r: [-m / b.w, -m / b.h, 1 + 2 * m / b.w, 1 + 2 * m / b.h], c: [b.w, b.h, 0, 0], k: [H.lift, H.tap, H.dx, 0] });
    }
    img('fg', fg, L.fg);
    return true;
  };
  const led = (m, l, s) => { const on = l.blink ? ((s.t / l.per + l.ph) % 1 < .5 ? 1 : .22) : 1; glow(m, l.x, l.y, l.r * 4, l.c, on, .26, .55); };
  return api;
};
})(typeof window !== 'undefined' ? window : globalThis);
