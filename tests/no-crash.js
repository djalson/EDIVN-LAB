/* Aucune commande ne doit faire planter un terminal (« Erreur interne de l'émulateur »).
   Balayage : toutes les machines × tous les shells, sur le monde sain puis sur chaque panne (3 variantes au plus).
   On ne juge pas le texte de la réponse, seulement l'absence d'exception. Trouvé par l'audit du 21/12 : ip route add sans « dev »,
   applets AD sur une machine sans les outils, Test-Connection sans cible, show interfaces description. */
'use strict';
const SIM = require('./load.js')(); const T = require('./term.js')(SIM); const F = SIM.fault, E = SIM.emu;
const seen = new Map();
function run(sh, line, tag) {
  try {
    const r = sh.exec(line);
    if (r.stream) { r.stream.next(); r.stream.stop(); }
    if (r.ask) { sh.exec(''); sh.ask = null; }
  } catch (e) { const k = ((e.stack || '').split('\n')[1] || '').trim() + ' ' + e.message; if (!seen.has(k)) seen.set(k, tag + ' :: ' + line); }
}
/* IOS : toutes les formes « show » du registre réel, les trous <…> remplis avec des valeurs plausibles et absurdes */
const IOS = [];
E.ios.defs.filter(d => /^show/.test(d.spec)).forEach(d => { const s = d.spec.replace(/\*rest/g, '').trim(); if (/<[^>]+>/.test(s)) ['fa0/1', 'g0/0', 'g0/1', 'vlan 10', 'po1', '1', '10', 'abc'].forEach(v => IOS.push(s.replace(/<[^>]+>/g, v))); else IOS.push(s); });
/* PowerShell : chaque applet, seule puis avec des arguments quelconques */
const PS = E.win.psIndex().cmdlets.map(c => c.name);
const PSARGS = ['', ' x', ' -Identity x', ' -Name x', ' -Filter *', ' -Identity alice', ' *'];
const CMD = ['ipconfig /all', 'ping -n 1 SRV-DC1', 'nslookup SRV-DC1', 'tracert -d 8.8.8.8', 'netstat -ano', 'arp -a', 'route print', 'route add', 'route delete', 'gpresult /r', 'net use', 'net use Z:', 'net share', 'net user', 'net view', 'net', 'sc', 'sc query', 'netsh', 'netsh interface ip set address', 'whoami /all', 'icacls', 'type', 'dir', 'cd', 'nltest', 'w32tm', 'runas', 'redircmp', 'dsacls'];
const LX = ['ip', 'ip a', 'ip r', 'ip route add', 'ip route add default', 'ip route add default via 10.0.0.1', 'ip route replace default via 10.10.10.1', 'ip route del default', 'ip addr add 10.0.0.1/24', 'ip addr del', 'ip link set', 'ip link set dev eth0 up', 'ss -tulpn', 'systemctl', 'systemctl status', 'journalctl', 'cat', 'ls /etc', 'grep', 'find', 'chmod', 'chown', 'ufw', 'setfacl', 'getfacl', 'mysql -e', 'dig', 'curl', 'nginx', 'named-checkzone', 'apache2ctl', 'usermod', 'apt install', 'crontab', 'du', 'df -h', 'tail', 'head', 'sed', 'awk', 'sort', 'cut', 'tee'];
const worlds = [{ tag: 'sain' }];
for (const def of SIM.faults) { if (SIM.isRetiredFault && SIM.isRetiredFault(def.id)) continue; for (const combo of F.variantCombos(def, 3)) worlds.push({ tag: def.id + ' ' + JSON.stringify(combo), def, combo }); }
for (const w of worlds) {
  const W = SIM.buildHealthyWorld({ seed: 1 });
  if (w.def) { const inst = F.instantiate(w.def, 7, w.combo); F.runSteps(W, inst.inject, { inst }); }
  const env = T.mk(W);
  for (const d of Object.keys(W.dev)) {
    const kind = W.dev[d].kind;
    if (/^ios/.test(kind)) { const sh = E.openIos(env, d, { via: 'console' }); run(sh, 'enable', w.tag); sh.priv = 15; for (const c of IOS) { sh.mode = 'P'; sh.ask = null; run(sh, c, w.tag + ' ' + d); } }
    else if (kind === 'win' && (!w.def || /PC-01|SRV-DC1|SRV-FIC/.test(d))) {
      const cmd = E.openWinShell(env, d, { mode: 'cmd' }); for (const c of CMD) run(cmd, c, w.tag + ' ' + d);
      const ps = E.openWinShell(env, d, { mode: 'ps', elevated: true }); for (const c of PS) for (const a of (w.def ? [''] : PSARGS)) run(ps, c + a, w.tag + ' ' + d);
    } else if (kind === 'linux') { for (const c of LX) { const sh = E.openLxShell(env, d, { user: 'root' }); run(sh, c, w.tag + ' ' + d); } }
  }
}
console.log(worlds.length + ' situations (saine + pannes)');
for (const [k, v] of seen) console.log('✗ ' + k + '\n    ex. ' + v);
console.log(seen.size ? seen.size + ' plantage(s)' : 'OK : 0 plantage');
process.exit(seen.size ? 1 : 0);
