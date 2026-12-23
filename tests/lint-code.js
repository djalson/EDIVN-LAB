/* Contrôle statique du code (ESLint) : une variable jamais déclarée, une clé en double, un code mort.
   Une faute de ce type ne se voit qu'au moment où la commande concernée est tapée ; ici, tout src/ est lu en quelques secondes.
   Les noms globaux du navigateur sont donnés un par un : « name », « status » ou « top » existent partout et masqueraient un oubli. */
let ESLint; try { ({ ESLint } = require('eslint')); } catch (e) {
  if (process.env.CI) { console.log('ERREUR : eslint absent, lance « npm ci »'); process.exit(1); }
  console.log('eslint n’est pas installé (npm install) : contrôle sauté, 0 défaut relevé'); process.exit(0);
}
const path = require('path'), ROOT = path.join(__dirname, '..');
const names = s => Object.fromEntries(s.split(' ').map(k => [k, 'readonly']));
const BROWSER = 'window document console setTimeout clearTimeout setInterval clearInterval requestAnimationFrame cancelAnimationFrame localStorage navigator location globalThis performance Blob URL Image matchMedia getComputedStyle innerWidth innerHeight AudioContext Event MouseEvent KeyboardEvent CustomEvent HTMLElement Node MutationObserver ResizeObserver IntersectionObserver TextDecoder TextEncoder FileReader File DOMParser';
const NODE = 'require module process __dirname __filename Buffer global console setTimeout clearTimeout setInterval clearInterval setImmediate URL performance globalThis';
const RULES = {}; ['no-undef', 'no-dupe-keys', 'no-dupe-else-if', 'no-duplicate-case', 'no-unreachable', 'no-const-assign', 'no-func-assign', 'no-self-assign', 'no-self-compare', 'no-redeclare', 'use-isnan', 'valid-typeof', 'no-unsafe-negation', 'no-unsafe-optional-chaining',
  'no-constant-binary-expression', 'no-loss-of-precision', 'no-sparse-arrays', 'no-empty-pattern', 'no-misleading-character-class', 'getter-return'].forEach(r => { RULES[r] = 'error'; });
(async () => {
  const run = (what, globals) => new ESLint({ cwd: ROOT, overrideConfigFile: true, overrideConfig: [{ files: ['**/*.js'], languageOptions: { ecmaVersion: 2023, sourceType: 'script', globals: names(globals) }, rules: RULES }] }).lintFiles([what]);
  const res = (await run('src', BROWSER)).concat(await run('build.js', NODE));
  const bad = []; res.forEach(f => f.messages.forEach(m => bad.push('✗ ' + path.relative(ROOT, f.filePath) + ':' + m.line + ' ' + m.message + ' (' + m.ruleId + ')')));
  bad.forEach(x => console.log(x)); console.log(res.length + ' fichiers lus, ' + bad.length + ' défaut relevé'); process.exit(bad.length ? 1 : 0);
})();
