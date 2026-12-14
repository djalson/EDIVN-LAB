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
const ENTRY_DIR = path.join(root, 'assets', 'entry'), ENTRY_MAX = 1.6 * 1024 * 1024;
function entryModule() {
  if (!fs.existsSync(ENTRY_DIR)) { console.warn('AVERTISSEMENT : assets/entry/ absent, écran d\'entrée 3D non embarqué (voir docs/ASSETS-ENTREE.md).'); return null; }
  const fail = m => { console.error('ÉCHEC DE CONSTRUCTION : assets/entry/ ' + m); process.exit(4); };
  const mf = path.join(ENTRY_DIR, 'manifest.json'); if (!fs.existsSync(mf)) fail('incomplet : manifest.json manquant.');
  let man; try { man = JSON.parse(fs.readFileSync(mf, 'utf8')); } catch (e) { fail('manifest.json illisible : ' + e.message); }
  const quad = q => Array.isArray(q) && q.length === 4 && q.every(p => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite));
  const box = c => c && ['x', 'y', 'w', 'h'].every(k => Number.isFinite(c[k]));
  const av = man.avatar || {};
  const need = ['bg', 'desk', 'avatar_body', 'avatar_head', 'fg'].filter(id => !(man.layers || []).some(l => l.id === id));
  if (!man.frame || !Array.isArray(man.layers) || need.length) fail('manifest.json incomplet : calques manquants (' + (need.join(', ') || 'frame/layers') + ').');
  if (!av.head || !av.head.pivot || !av.arm || !Array.isArray(av.arm.frames) || av.arm.frames.length !== 4 || !av.breathe || !av.breathe.pivot) fail('manifest.json incomplet : avatar.head / avatar.arm (4 poses) / avatar.breathe.');
  if (!Array.isArray(man.screens) || !['main', 'side'].every(id => man.screens.some(s => s.id === id && quad(s.quad)))) fail('manifest.json incomplet : écrans main et side avec leur quadrilatère.');
  if (!man.crops || !box(man.crops.mobile) || !box(man.crops.banner)) fail('manifest.json incomplet : crops.mobile et crops.banner.');
  const files = new Set(man.layers.map(l => l.file).concat(av.arm.frames)); if (fs.existsSync(path.join(ENTRY_DIR, 'avatar_head_look.webp'))) files.add('avatar_head_look.webp');
  const layers = {}; let total = 0;
  for (const f of files) {
    const fp = path.join(ENTRY_DIR, String(f)); if (!f || !/\.webp$/.test(f) || !fs.existsSync(fp)) fail('incomplet : fichier ' + f + ' manquant.');
    const buf = fs.readFileSync(fp); total += buf.length; layers[f.replace(/\.webp$/, '')] = 'data:image/webp;base64,' + buf.toString('base64');
  }
  if (total > ENTRY_MAX) fail('trop lourd : ' + (total / 1024 / 1024).toFixed(2) + ' Mo de WebP pour un maximum de 1,6 Mo.');
  console.log('entrée 3D : ' + files.size + ' calques, ' + (total / 1024).toFixed(0) + ' Kio de WebP embarqués');
  return '/* ===== ui/86-entry-data.js (généré depuis assets/entry/) ===== */\n(function (g) { const UI = g.SIM.ui = g.SIM.ui || {}; UI.ENTRY = ' + JSON.stringify({ manifest: man, layers }) + '; })(typeof window !== \'undefined\' ? window : globalThis);';
}
const entryJs = entryModule();
const uiParts = list('ui', '.js').map(f => [path.basename(f), '/* ===== ui/' + path.basename(f) + ' ===== */\n' + fs.readFileSync(f, 'utf8')]);
if (entryJs) { uiParts.push(['86-entry-data.js', entryJs]); uiParts.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)); }
const js = ['engine', 'content', 'emu'].map(d => list(d, '.js').map(f => '/* ===== ' + d + '/' + path.basename(f) + ' ===== */\n' + fs.readFileSync(f, 'utf8')).join('\n')).concat([uiParts.map(x => x[1]).join('\n')]).join('\n');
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
  const state = ['# État du build', '', '- fichier : `dist/EDIVN-Lab.html`', '- taille : ' + octets + ' octets', '- sha256 : `' + sha + '`', '- fichiers source assemblés : ' + nsrc, '- pannes de base : ' + SIMb.faults.length, '- compétences : ' + Object.keys(SIMb.skills).length, '- variantes retirées du tirage : ' + (SIMb.RETIRED_VARIANTS || []).length, ''].join('\n');
  fs.writeFileSync(path.join(root, 'docs', 'ETAT-DU-BUILD.md'), state); console.log('docs/ETAT-DU-BUILD.md : ' + octets + ' octets, ' + SIMb.faults.length + ' pannes');
} catch (e) { console.error('état du build non généré :', e.message); }
/* registre « à vérifier » */
try {
  const SIM = require('./tests/load.js')();
  const reg = Object.assign({}, SIM.AVREG || {});
  /* entrées déclarées côté interface (non chargée sous Node) */
  for (const f of fs.readdirSync(path.join(root, 'src', 'ui'))) { const src = fs.readFileSync(path.join(root, 'src', 'ui', f), 'utf8'); const re = /SIM\.AVREG\['([^']+)'\]\s*=\s*'((?:[^'\\]|\\.)*)';/g; let m; while ((m = re.exec(src))) reg[m[1]] = m[2].replace(/\\'/g, "'"); }
  const keys = Object.keys(reg).sort();
  const md = '# Registre « à vérifier »\n\nDétails techniques (Event ID, formats de sortie, libellés, chemins…) reconstitués de mémoire d\'expert et **non confirmés par une capture**. Un faux détail réaliste étant pire qu\'un détail absent, chaque entrée est à confronter à une machine réelle ou à une capture avant diffusion.\n\n' + keys.map(k => '- **' + k + '** — ' + reg[k]).join('\n') + '\n';
  fs.mkdirSync(path.join(root, 'docs'), { recursive: true });
  fs.writeFileSync(path.join(root, 'docs', 'A-VERIFIER.md'), md);
  console.log('docs/A-VERIFIER.md :', keys.length, 'entrées');
} catch (e) { console.error('registre non généré :', e.message); }
