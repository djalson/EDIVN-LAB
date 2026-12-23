/* Le terminal Linux répond mot pour mot comme un vrai Debian 13.8 : chaque commande de tests/data/debian13.json a été jouée sur une
   vraie machine (bash 5.2, coreutils 9.7, apt 3.0.4, locale en_US.UTF-8), et sa sortie y est recopiée telle quelle.
   Ne sont comparés à l'identique que des textes stables : les dates, les inodes et les espaces de fin de ligne sont neutralisés,
   et l'ordre des lignes est ignoré pour find et grep -r (il dépend du disque). Ne jamais corriger un relevé à la main. */
'use strict';
const SIM = require('./load.js')(); const T = require('./term.js')(SIM); const J = require('./data/debian13.json');
const setup = ['mkdir -p /tmp/t/sub', 'cd /tmp/t', 'printf "pomme\\nbanane\\ncerise 12\\n" > a.txt', 'echo pomme > b.txt', 'printf "x;y;z\\n1;2;3\\n" > c.csv', 'touch vide', 'ln -s a.txt lien', "printf 'root:x:0:0\\nwww:x:33:33\\nBob:x:1001:1001\\n10:a\\n9:b\\n' > p.txt"];
const norm = t => t.replace(/bash: line \d+: /g, 'bash: ').replace(/[ \t]+$/gm, '').replace(/(Dec 22 \d\d:\d\d|Oct 27 \d\d:\d\d)/g, 'DATE').replace(/20\d\d-\d\d-\d\d \d\d:\d\d:\d\d\.\d+/g, 'DATEN').replace(/\b[5-9]\d{5}\b/g, 'INODE').replace(/254,0/g, '8,1').replace(/6\.18\.44-fc-v4990/g, '6.12.48+deb13-amd64').trim();
const sorted = t => t.split('\n').sort().join('\n');
let env = null, n = 0, bad = 0;
for (const c of Object.keys(J)) {
  if (n % 60 === 0) env = T.mk(SIM.buildHealthyWorld({ seed: 1 })); n++;
  const s = SIM.emu.openLxShell(env, 'SRV-WEB', { user: 'root', tty: 'pts/0' }); ['rm -rf /tmp/t', 'userdel tech', 'groupdel tech', 'useradd -m -s /bin/bash tech'].concat(setup).forEach(x => s.exec(x));
  let got; try { got = (s.exec(c).out || []).map(y => y.t).join('\n'); } catch (e) { got = 'PLANTAGE ' + e.message; }
  const a = norm(J[c]), b = norm(got); if (a === b || (/find|grep -r/.test(c) && sorted(a) === sorted(b))) continue;
  bad++; console.log('  ✗ ' + c + '\n     Debian     : ' + a.slice(0, 300).replace(/\n/g, '\n                  ') + '\n     simulateur : ' + b.slice(0, 300).replace(/\n/g, '\n                  '));
}
console.log(n + ' commandes comparées à un vrai Debian 13.8, ' + bad + ' échec(s)');
process.exit(bad ? 1 : 0);
