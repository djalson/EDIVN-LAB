/* Fin de chaque situation : une fois la panne corrigée, refaire ce que le ticket décrit clôt le ticket, et un test sans rapport ne le clôt pas.
   Défaut d'origine (relecture du 23/12) : un ping suffisait à clore une panne SSH, une GPO ou un droit Linux, alors que le vrai essai (enregistrer un
   fichier, lancer la sauvegarde, rejouer l'attaque devant Snort) était refusé.
   Les situations dont la preuve se lit sur une console précise (verifyText propre) sont jouées par tests/chantier-*.js, ios-parcours.js et hsrp.js.
   Usage : node tests/closing.js [--part=i/n] */
'use strict';
const SIM = require('./load.js')(); const T = require('./term.js')(SIM); const F = SIM.fault, R = SIM.report;
const [part, of] = ((process.argv.find(a => /^--part=/.test(a)) || '--part=0/1').slice(7)).split('/').map(Number);
let n = 0, bad = 0, played = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('  ✗ ' + m); } };
const PWD = { tssr: 'Tssr-2026!', tech: 'T3ch#2026', admin: 'Cisco#2026' }; SIM.CREDS && SIM.CREDS.forEach(c => { if (/Debian|IOS|Cisco/i.test(c.scope)) PWD[c.who] = c.secret; });
const shell = (W, e, h, user) => W.d(h).win ? SIM.emu.openWinShell(e, h, { mode: 'cmd' }) : SIM.emu.openLxShell(e, h, { user: user || 'root', tty: 'tty9' });
const urls = t => (t.match(/https?:\/\/[^\s»,)<]+/g) || []).map(u => u.replace(/[.;:]+$/, ''));
/* le geste de la personne, pour chaque sorte de plainte */
const gesture = (W, p) => {
  const h = p.from || p.host || p.client, lx = h && W.dev[h] && !W.d(h).win; const ping = x => 'ping ' + (lx ? '-c 1 ' : '') + x;
  if (p.t === 'http') return [h, 'curl ' + (p.ignoreTls ? '-k ' : '') + p.url];
  if (p.t === 'share') return [h, 'dir ' + p.unc];
  if (p.t === 'ping') return [h, ping(p.to)];
  if (p.t === 'resolve') return [h, 'nslookup ' + p.name];
  if (p.t === 'ptr') return [h, 'nslookup ' + p.ip];
  if (p.t === 'ssh') return [h, 'ssh ' + (p.user || 'tssr') + '@' + p.to, 'root', PWD[p.user || 'tssr']];
  if (p.t === 'connect') return [h, +p.port === 445 ? 'dir \\\\' + p.to + '\\Commun' : [80, 443, 8080].includes(+p.port) ? 'curl -k http' + (+p.port === 443 ? 's' : '') + '://' + p.to + (+p.port === 8080 ? ':8080' : '') + '/' : ping(p.to)];
  if (p.t === 'gpo' || p.t === 'gpfetch') return [h, 'gpupdate /force'];
  if (p.t === 'lxaccess' && p.mode === 'w') return [p.dev, 'touch ' + p.path + '/essai.txt', p.user];
  if (p.t === 'cronjob') return [p.dev, '/opt/scripts/backup.sh'];
  if (p.t === 'snort' && p.flow && p.flow.proto === 'icmp') return [p.flow.from, ping(p.flow.to)];
  return null;
};
const play = (W, e, g) => { let r = shell(W, e, g[0], g[2]).exec(g[1]); for (let k = 0; k < 3 && r && r.ask && r.ask.cb; k++) r = r.ask.cb(/yes\/no/.test(r.ask.prompt) ? 'yes' : g[3] || ''); };
const STRICT = ['ssh', 'ptr', 'gpo', 'gpfetch', 'lxaccess', 'cronjob', 'snort'];

SIM.faults.filter(d => d.kind !== 'setup').filter((d, k) => k % of === part).forEach(d => {
  const seen = new Set(); F.variantCombos(d, 24).forEach(c => {
    const i = F.instantiate(d, 's', c); const key = i.ticket.body + JSON.stringify(i.probes) + JSON.stringify(i.fix || i.fixes); if (seen.has(key)) return; seen.add(key);
    const name = d.id + (Object.keys(c).length ? ' ' + JSON.stringify(c) : ''); const own = i.verifyText && !/^snort_/.test(d.id);
    /* la personne qui écrit et la machine où l'on vérifie : la même */
    const f = i.ticket.from || '', pc = /Martin/.test(f) ? 'PC-01' : /Durand/.test(f) ? 'PC-02' : null; const hosts = i.probes.map(p => p.from || p.host || p.client).filter(Boolean);
    if (pc && !(i.verify && i.verify.length) && hosts.length) ok(hosts.includes(pc), name + ' : écrit par ' + f + ', mais vérifié ailleurs (' + hosts.join(', ') + ')');
    ok(!/équipement concerné/.test(R.closeText(i)), name + ' : « ' + R.closeText(i) + ' » ne dit pas quoi refaire');
    if (own) return;
    const W = SIM.buildHealthyWorld({ seed: 's' }); const e = T.mk(W); const base = W.sem(); F.runSteps(W, i.inject, { inst: i });
    const cited = (i.verify || []).map(v => /^http:[^:]+:(https?:[^*]+)/.exec(v)).filter(Boolean).map(m => ['PC-01', 'curl ' + m[1]]);
    const G = i.probes.filter(p => !p.hidden).map(p => gesture(W, p)).filter(g => g && W.dev[g[0]]).concat(cited); if (!G.length) return; played++;
    G.forEach(g => play(W, e, g)); ok(F.evaluate(W, i, base).status === 'active', name + ' : le ticket n’est plus ouvert avant toute correction');
    F.applyFix(W, i); ok(F.evaluate(W, i, base).status === 'fixed', name + ' : clos sans aucune vérification');
    if (i.probes.every(p => STRICT.includes(p.t))) { ['PC-ADM', 'PC-01', 'PCEXT'].forEach(h => play(W, e, [h, 'ping ' + (h === 'PCEXT' ? '8.8.8.8' : '10.10.10.30')])); ok(F.evaluate(W, i, base).status === 'fixed', name + ' : un simple ping suffit à clore'); }
    G.forEach(g => play(W, e, g)); let st = F.evaluate(W, i, base); if (st.status !== 'resolved') { G.forEach(g => play(W, e, g)); st = F.evaluate(W, i, base); }
    ok(st.status === 'resolved', name + ' : « ' + R.closeText(i) + ' » ne clôt pas le ticket (' + st.status + ' après ' + G.map(g => g[0] + '> ' + g[1]).join(' ; ') + ')');
  });
});
console.log(played + ' situations rejouées, ' + n + ' contrôles, ' + bad + ' échec' + (bad > 1 ? 's' : ''));
process.exit(bad ? 1 : 0);
