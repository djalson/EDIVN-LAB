/* Neutralisation des balayages terminal (D-70, D-97) : chaque contrôle doit virer au rouge quand on le prive de ce qu'il vérifie.
   1. couverture : une panne retirée du balayage → « non couverte » ; 2. recette cassée : une panne dont la réparation n'est plus rejouée → échec.
   Les balayages sont lancés tels quels, avec leurs crochets SWEEP_SKIP / SWEEP_BREAK (variables d'environnement, jamais utilisées par la batterie). */
'use strict';
const { spawn } = require('child_process'); const path = require('path');
let bad = 0; const ck = (ok, msg) => { if (!ok) { bad++; console.log('✗ ' + msg); } else console.log('✓ ' + msg); };
const run = (file, env) => new Promise(done => { const c = spawn('node', [path.join(__dirname, file)], { env: Object.assign({}, process.env, env) }); let out = ''; c.stdout.on('data', x => { out += x; }); c.stderr.on('data', x => { out += x; }); c.on('close', code => done({ code, out })); });
/* contrôles indépendants, menés deux par deux : [fichier, variables, jugement] */
const jobs = [];
for (const [file, id, label] of [['cli-sweep-ios.js', 'ec_negotiation', 'IOS'], ['cli-sweep-lx.js', 'lx_svc_stopped', 'Linux']]) {
  jobs.push([file, {}, r => ck(r.code === 0 && / 0 échec\(s\)/.test(r.out), label + ' : balayage nominal au vert')]);
  jobs.push([file, { SWEEP_SKIP: id }, r => ck(r.code !== 0 && new RegExp('non couverte par le balayage ' + label + ' : ' + id).test(r.out), label + ' : neutralisation de la couverture (' + id + ' retirée → « non couverte », code ≠ 0)')]);
  jobs.push([file, { SWEEP_BREAK: id }, r => ck(r.code !== 0 && new RegExp('✗ ' + id + '#').test(r.out), label + ' : neutralisation de la recette (' + id + ' non réparée → échec, code ≠ 0)')]);
}
/* garde-fou du barème (D-109) : lx_fstab se répare par un redémarrage ; sans needsReboot il coûterait un impact, et le balayage doit le dire */
jobs.push(['cli-sweep-lx.js', { PENALTY_BREAK: 'lx_fstab' }, r => ck(r.code !== 0 && /✗ lx_fstab#\d+ : malus sur un chemin déclaré : impact reboot/.test(r.out), 'Linux : neutralisation du barème (lx_fstab sans needsReboot → malus d’impact détecté, code ≠ 0)')]);
(async () => {
  const worker = async () => { while (jobs.length) { const [file, env, judge] = jobs.shift(); judge(await run(file, env)); } };
  await Promise.all([worker(), worker()]);
  console.log(bad ? bad + ' échec(s)' : '0 échec'); process.exit(bad ? 1 : 0);
})();
