#!/usr/bin/env node
/* Assemble le jeu en UN SEUL fichier HTML autonome (hors ligne, aucune dépendance externe).
   Ordre : css/*.css, puis engine → content → emu → ui (ordre alphabétique dans chaque dossier).
   Génère aussi docs/A-VERIFIER.md (registre des détails techniques à confirmer). */
const fs = require('fs'), path = require('path');
const root = __dirname, src = path.join(root, 'src');
const list = (d, ext) => (fs.existsSync(path.join(src, d)) ? fs.readdirSync(path.join(src, d)) : []).filter(f => f.endsWith(ext)).sort().map(f => path.join(src, d, f));
const css = list('css', '.css').map(f => '/* ' + path.basename(f) + ' */\n' + fs.readFileSync(f, 'utf8')).join('\n');
/* Écran d'entrée 3D : assets/entry/ (manifest.json + *.webp, voir docs/ASSETS-ENTREE.md) → module généré `SIM.ui.ENTRY`, jamais écrit dans src/.
   Les calques sont embarqués en data: URI (CSP : img-src data: blob:). Dossier incomplet ou trop lourd : la construction échoue. Dossier absent : l'entrée est simplement désactivée. */
const ENTRY_DIR = path.join(root, 'assets', 'entry'), ENTRY_MAX = 1.6 * 1024 * 1024, ENTRY_MAX_AV = 2.0 * 1024 * 1024;
/* Variantes d'avatar (étape 1 de l'identité) : si manifest.looks existe, assets/entry/av/ contient body_<sweat>, head_<cheveux>_<teint>, arm_<sweat>_<teint>_<i> ;
   les calques d'avatar de base ne sont alors PAS embarqués (le look par défaut est la variante correspondante : aucun doublon).
   Robe du chat : `looks.cat`, un calque `av/cat_<robe>.webp` par robe (boîte `av_boxes.cat`). */
function entryModule() {
  if (!fs.existsSync(ENTRY_DIR)) { console.warn('AVERTISSEMENT : assets/entry/ absent, écran d\'entrée 3D non embarqué (voir docs/ASSETS-ENTREE.md).'); return null; }
  const fail = m => { console.error('ÉCHEC DE CONSTRUCTION : assets/entry/ ' + m); process.exit(4); };
  const mf = path.join(ENTRY_DIR, 'manifest.json'); if (!fs.existsSync(mf)) fail('incomplet : manifest.json manquant.');
  let man; try { man = JSON.parse(fs.readFileSync(mf, 'utf8')); } catch (e) { fail('manifest.json illisible : ' + e.message); }
  const quad = q => Array.isArray(q) && q.length === 4 && q.every(p => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite));
  const box = c => c && ['x', 'y', 'w', 'h'].every(k => Number.isFinite(c[k]));
  const av = man.avatar || {}, looks = man.looks;
  const need = ['bg', 'desk', 'avatar_body', 'avatar_head', 'fg'].filter(id => !(man.layers || []).some(l => l.id === id));
  if (!man.frame || !Array.isArray(man.layers) || need.length) fail('manifest.json incomplet : calques manquants (' + (need.join(', ') || 'frame/layers') + ').');
  if (!av.head || !av.head.pivot || !av.arm || !Array.isArray(av.arm.frames) || !av.arm.frames.length || !av.breathe || !av.breathe.pivot) fail('manifest.json incomplet : avatar.head / avatar.arm (au moins une pose) / avatar.breathe.');
  if (!Array.isArray(man.screens) || !['main', 'side'].every(id => man.screens.some(s => s.id === id && quad(s.quad)))) fail('manifest.json incomplet : écrans main et side avec leur quadrilatère.');
  if (!man.crops || !box(man.crops.mobile) || !box(man.crops.banner)) fail('manifest.json incomplet : crops.mobile et crops.banner.');
  const isAvatar = f => /^avatar_(body|head|arm_\d)\.webp$/.test(String(f));
  const files = new Set(man.layers.map(l => l.file).concat(av.arm.frames)); if (!looks && fs.existsSync(path.join(ENTRY_DIR, 'avatar_head_look.webp'))) files.add('avatar_head_look.webp');
  if (looks) for (const f of Array.from(files)) if (isAvatar(f)) files.delete(f);
  const layers = {}; let total = 0;
  const read = (rel, into, key) => {
    const fp = path.join(ENTRY_DIR, rel); if (!rel || !/\.webp$/.test(rel) || !fs.existsSync(fp)) fail('incomplet : fichier ' + rel + ' manquant.');
    const buf = fs.readFileSync(fp); total += buf.length; into[key] = 'data:image/webp;base64,' + buf.toString('base64');
  };
  for (const f of files) read(String(f), layers, String(f).replace(/\.webp$/, ''));
  let avs = null;
  if (looks) {
    const ids = k => (Array.isArray(looks[k]) ? looks[k] : []).map(x => x && x.id);
    for (const k of ['hoodie', 'skin', 'hair']) if (!ids(k).length || ids(k).some(x => typeof x !== 'string' || !/^[a-z0-9-]+$/.test(x))) fail('manifest.json : looks.' + k + ' absent ou invalide.');
    const d = looks.default || {}; for (const k of ['hoodie', 'skin', 'hair']) if (ids(k).indexOf(d[k]) < 0) fail('manifest.json : looks.default.' + k + ' ne désigne aucun élément de looks.' + k + '.');
    const ab = man.av_boxes || {}; if (!box(ab.body) || !box(ab.head) || !box(ab.arm)) fail('manifest.json : av_boxes.body, .head et .arm (x, y, w, h) requis avec looks.');
    avs = {}; const names = [];
    ids('hoodie').forEach(h => { names.push('body_' + h); ids('skin').forEach(s => { for (let i = 0; i < av.arm.frames.length; i++) names.push('arm_' + h + '_' + s + '_' + i); }); });
    /* looks.hair_layer : coiffures livrées en calque séparé (cheveux_<coiffure>-<couleur>), posé sur la tête rasée du teint choisi */
    const lay = Array.isArray(looks.hair_layer) ? looks.hair_layer : []; if (lay.length && (!box(ab.cheveux) || ids('hair').indexOf('rase') < 0)) fail('manifest.json : looks.hair_layer demande av_boxes.cheveux et la coiffure « rase ».');
    ids('hair').forEach(c => { if (lay.indexOf(c.split('-')[0]) >= 0) names.push('cheveux_' + c); else ids('skin').forEach(s => names.push('head_' + c + '_' + s)); });
    /* robe du chat (optionnelle) : looks.cat [{id,label,hex}], looks.default.cat, av_boxes.cat ; un calque `av/cat_<robe>.webp` par robe */
    if (looks.cat !== undefined) {
      if (!ids('cat').length || ids('cat').some(x => typeof x !== 'string' || !/^[a-z0-9-]+$/.test(x))) fail('manifest.json : looks.cat invalide.');
      if (ids('cat').indexOf(d.cat) < 0) fail('manifest.json : looks.default.cat ne désigne aucune robe de looks.cat.');
      if (!box(ab.cat)) fail('manifest.json : av_boxes.cat (x, y, w, h) requis avec looks.cat.');
      ids('cat').forEach(c => names.push('cat_' + c));
    }
    const missing = names.filter(n => !fs.existsSync(path.join(ENTRY_DIR, 'av', n + '.webp')));
    if (missing.length) fail('incomplet : ' + missing.length + ' fichier(s) annoncé(s) par looks absent(s) de av/ (' + missing.slice(0, 4).join(', ') + (missing.length > 4 ? ', …' : '') + ').');
    names.forEach(n => read('av/' + n + '.webp', avs, n));
  }
  const max = looks ? ENTRY_MAX_AV : ENTRY_MAX;
  if (total > max) fail('trop lourd : ' + (total / 1024 / 1024).toFixed(2) + ' Mo de WebP pour un maximum de ' + (max / 1024 / 1024).toFixed(1).replace('.', ',') + ' Mo.');
  console.log('entrée 3D : ' + files.size + ' calques' + (avs ? ' + ' + Object.keys(avs).length + ' variantes d\'avatar' : '') + ', ' + (total / 1024).toFixed(0) + ' Kio de WebP embarqués');
  return '/* ===== ui/86-entry-data.js (généré depuis assets/entry/) ===== */\n(function (g) { const UI = g.SIM.ui = g.SIM.ui || {}; UI.ENTRY = ' + JSON.stringify({ manifest: man, layers, av: avs }) + '; })(typeof window !== \'undefined\' ? window : globalThis);';
}
/* Illustrations 3D de l'interface (assets/ui/*.webp, rendues par tools/blender/icons.py, dioramas.py et sites.py) → `SIM.ui.ART`. Dossier absent : l'interface garde ses icônes dessinées. */
const ART_DIR = path.join(root, 'assets', 'ui'), ART_MAX = 900 * 1024;
function artModule() {
  if (!fs.existsSync(ART_DIR)) return null;
  const art = {}; let total = 0;
  for (const f of fs.readdirSync(ART_DIR).filter(x => /^[a-z0-9_]+\.webp$/.test(x)).sort()) { const buf = fs.readFileSync(path.join(ART_DIR, f)); total += buf.length; art[f.replace(/\.webp$/, '')] = 'data:image/webp;base64,' + buf.toString('base64'); }
  if (total > ART_MAX) { console.error('ÉCHEC DE CONSTRUCTION : assets/ui/ trop lourd (' + Math.round(total / 1024) + ' Kio pour ' + ART_MAX / 1024 + ' au plus).'); process.exit(4); }
  console.log('illustrations : ' + Object.keys(art).length + ' images, ' + Math.round(total / 1024) + ' Kio');
  return '/* ===== ui/86-art-data.js (généré depuis assets/ui/) ===== */\n(function (g) { const UI = g.SIM.ui = g.SIM.ui || {}; UI.ART = ' + JSON.stringify(art) + '; })(typeof window !== \'undefined\' ? window : globalThis);';
}
const artJs = artModule();
const entryJs = entryModule();
const uiParts = list('ui', '.js').map(f => [path.basename(f), '/* ===== ui/' + path.basename(f) + ' ===== */\n' + fs.readFileSync(f, 'utf8')]);
if (entryJs) uiParts.push(['86-entry-data.js', entryJs]);
if (artJs) uiParts.push(['86-art-data.js', artJs]);
uiParts.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
const jsSrc = ['engine', 'content', 'emu'].map(d => list(d, '.js').map(f => '/* ===== ' + d + '/' + path.basename(f) + ' ===== */\n' + fs.readFileSync(f, 'utf8')).join('\n')).concat([uiParts.map(x => x[1]).join('\n')]).join('\n');
/* Minification du JavaScript (esbuild, dépendance de développement facultative) : le livrable perd ≈ 0,7 Mo. Sans esbuild installé, le code est embarqué tel quel (le jeu est identique). */
let js = jsSrc, jsNote = 'JS non minifié (npm install pour minifier)';
try { const es = require('esbuild'); js = es.transformSync(jsSrc, { minify: true, target: 'es2020', legalComments: 'none' }).code; jsNote = 'JS minifié (esbuild) : ' + Math.round(jsSrc.length / 1024) + ' → ' + Math.round(js.length / 1024) + ' Kio'; } catch (e) { if (e && e.code !== 'MODULE_NOT_FOUND') throw e; }
console.log(jsNote);
const html = `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; connect-src 'none'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'">
<title>EDIVN Lab — Simulateur de pannes</title>
<style>
${css}
</style>
</head>
<body>
<div id="app"></div>
<noscript>Ce simulateur nécessite JavaScript.</noscript>
<script>
'use strict';
${js}
</script>
</body>
</html>
`;
/* Garde de livraison (D-75) : le livrable est UN fichier autonome, hors ligne. Toute ressource externe (script, feuille de style, lien, image distante) arrête la construction.
   Playwright et les tests ne sont donc jamais dans le livrable : ils n'existent que dans tests/ (dépendance de développement). */
const EXTERNE = [[/<script[^>]+\ssrc\s*=/i, '<script src=…>'], [/<link[^>]+rel\s*=\s*["']?stylesheet/i, '<link rel="stylesheet">'], [/<link[^>]+href\s*=\s*["']?https?:/i, '<link href="http…">'], [/@import\s+(url\()?["']?https?:/i, '@import http…'], [/<(img|iframe|source|video|audio)[^>]+\ssrc\s*=\s*["']?https?:/i, 'ressource distante (img/iframe/…)']];
const externes = EXTERNE.filter(([re]) => re.test(html)).map(x => x[1]);
if (externes.length) { console.error('ÉCHEC DE CONSTRUCTION : ressource externe dans le livrable (' + externes.join(', ') + '). Le livrable doit rester un fichier autonome hors ligne.'); process.exit(3); }
fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
const out = path.join(root, 'dist', 'EDIVN-Lab.html');
fs.writeFileSync(out, html);
const octets = fs.statSync(out).size;
console.log('écrit', out, octets + ' octets (' + (octets / 1024).toFixed(0) + ' Kio)');
/* État du build (D-33) : rejoué à chaque livraison, repris dans PASSATION.md */
try {
  const SIMb = require('./tests/load.js')(); const sha = require('crypto').createHash('sha256').update(fs.readFileSync(out)).digest('hex');
  const nsrc = ['css', 'engine', 'content', 'emu', 'ui'].reduce((n, d) => n + (fs.existsSync(path.join(src, d)) ? fs.readdirSync(path.join(src, d)).length : 0), 0);
  const state = ['# État du build', '', '- fichier : `dist/EDIVN-Lab.html`', '- taille : ' + octets + ' octets', '- sha256 : `' + sha + '`', '- fichiers source assemblés : ' + nsrc, '- pannes de base : ' + SIMb.faults.filter(SIMb.mainDraw).length, '- missions du parcours de sécurisation (pilote, hors tirages) : ' + SIMb.faults.filter(f => !SIMb.mainDraw(f)).length, '- compétences : ' + Object.keys(SIMb.skills).length, '- variantes retirées du tirage : ' + (SIMb.RETIRED_VARIANTS || []).length, ''].join('\n');
  fs.writeFileSync(path.join(root, 'docs', 'ETAT-DU-BUILD.md'), state); console.log('docs/ETAT-DU-BUILD.md : ' + octets + ' octets, ' + SIMb.faults.filter(SIMb.mainDraw).length + ' pannes + ' + SIMb.faults.filter(f => !SIMb.mainDraw(f)).length + ' missions de sécurisation (pilote)');
} catch (e) { console.error('état du build non généré :', e.message); }
/* registre « à vérifier » */
try {
  const SIM = require('./tests/load.js')();
  const reg = Object.assign({}, SIM.AVREG || {});
  /* entrées déclarées côté interface (non chargée sous Node) */
  for (const f of fs.readdirSync(path.join(root, 'src', 'ui'))) { const src = fs.readFileSync(path.join(root, 'src', 'ui', f), 'utf8'); const re = /SIM\.AVREG\['([^']+)'\]\s*=\s*'((?:[^'\\]|\\.)*)';/g; let m; while ((m = re.exec(src))) reg[m[1]] = m[2].replace(/\\'/g, "'"); }
  /* U.av(…) écrit DANS une fonction : il ne s'enregistre qu'à l'exécution, le registre ne le voyait donc pas. Lecture des sources ; « … » = la suite dépend du contexte.
     Les avis de couche jeu (« non gérée par le simulateur ») ne sont pas des détails techniques : écartés. */
  for (const dir of ['engine', 'content', 'emu', 'ui']) for (const f of fs.readdirSync(path.join(root, 'src', dir)).filter(x => x.endsWith('.js')).sort()) {
    const src = fs.readFileSync(path.join(root, 'src', dir, f), 'utf8'); const re = /U\.av\(\s*'([^']+)'\s*,\s*(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)")?\s*(\))?/g; let m;
    while ((m = re.exec(src))) {
      const raw = m[2] !== undefined ? m[2] : m[3]; if (reg[m[1]] !== undefined || /non gérée? par|géré par le simulateur|sans effet dans le simulateur/.test(raw || '')) continue;
      reg[m[1]] = raw === undefined ? '(texte composé dans ' + f + ')' : raw.replace(/\\n/g, ' ').replace(/\\(.)/g, '$1').trim() + (m[4] ? '' : ' …') + ' (' + f + ')';
    }
  }
  const keys = Object.keys(reg).sort();
  const md = '# Registre « à vérifier »\n\nDétails techniques (Event ID, formats de sortie, libellés, chemins…) reconstitués de mémoire d\'expert et **non confirmés par une capture**. Un faux détail réaliste étant pire qu\'un détail absent, chaque entrée est à confronter à une machine réelle ou à une capture avant diffusion.\n\n' + keys.map(k => '- **' + k + '** — ' + reg[k]).join('\n') + '\n';
  fs.mkdirSync(path.join(root, 'docs'), { recursive: true });
  fs.writeFileSync(path.join(root, 'docs', 'A-VERIFIER.md'), md);
  console.log('docs/A-VERIFIER.md :', keys.length, 'entrées');
} catch (e) { console.error('registre non généré :', e.message); }
