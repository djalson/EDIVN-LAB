/* ufw : tests/data/ufw.json contient des suites de commandes jouées avec le vrai ufw 0.36.2 (paquet officiel, noyau remplacé par un bouchon) et
   sa sortie recopiée telle quelle. Le simulateur rejoue chaque suite et doit répondre la même chose, avec le même code retour.
   Neutralisés : espaces de fin de ligne, place des messages d'erreur par rapport à l'aide (sorties séparées). Ne jamais corriger un relevé à la main.
   Puis le moteur : ce que la règle affichée laisse vraiment passer. */
'use strict';
const SIM = require('./load.js')(); const T = require('./term.js')(SIM); const J = require('./data/ufw.json'), LX = SIM.lx;
let n = 0, bad = 0, skip = 0; const ko = m => { bad++; console.log('  ✗ ' + m); };
const norm = t => { const l = t.replace(J.usage, '<USAGE>').split('\n').map(x => x.trimEnd()), first = l.filter(x => /^(ERROR|WARN):/.test(x)); return first.concat(l.filter(x => !/^(ERROR|WARN):/.test(x)).join('\n').replace(/^\n+/, '').split('\n')).join('\n').replace(/\n{2,}/g, '\n\n').replace(/^\n+|\n+$/g, ''); };
const shell = (W, u) => SIM.emu.openLxShell(T.mk(W), 'SRV-LNX', { user: u || 'root', tty: 'pts/0' });
const play = (s, c) => { const r = s.exec(c); let o = r.out.map(x => x.t); if (r.ask) { const q = r.ask.prompt, r2 = s.exec('y'); const l = r2.out.map(x => x.t); o.push(q + (l[0] || '')); o = o.concat(l.slice(1)); } return o.join('\n'); };
for (const suite of J.suites) {
  const W = SIM.buildHealthyWorld({ seed: 1 }), d = W.d('SRV-LNX'); Object.assign(d.ufw, { enabled: false, rules: [], defaultIn: 'deny', defaultOut: 'allow' }); const s = shell(W);
  for (const [c, real, rc] of suite) {
    const got = play(s, c); if (/non gérée par le simulateur/.test(got)) { skip++; if (!rc && !/show|app|dry-run|route|routed/.test(c)) break; continue; }   /* la suite n'aurait plus les mêmes règles */
    n++; if (norm(got) !== norm(real)) { ko(c + '\n     ufw        : ' + norm(real).replace(/\n/g, '\n                  ') + '\n     simulateur : ' + norm(got).replace(/\n/g, '\n                  ')); break; }
  }
}
console.log(n + ' commandes comparées au vrai ufw 0.36.2, ' + skip + ' annoncées « non gérées »');

/* ce que le pare-feu laisse passer */
const W = SIM.buildHealthyWorld({ seed: 1 }), d = W.d('SRV-LNX'), s = shell(W); const v = (port, ip, proto) => LX.ufwVerdict(d, proto || 'tcp', port, ip || '10.10.20.50', { dip: '10.10.10.30', ifn: 'eth0' });
const is = (got, want, m) => { n++; if (got !== want) ko(m + ' : ' + got + ' au lieu de ' + want); }; const reset = () => { d.ufw.rules.length = 0; d.ufw.enabled = true; d.ufw.defaultIn = 'deny'; };
reset(); play(s, 'ufw deny 80/tcp'); is(v(80), 'drop', 'deny'); play(s, 'ufw allow 80/tcp'); is(v(80), 'allow', 'allow après un deny : la règle est remplacée'); play(s, 'ufw limit 80/tcp'); is(v(80), 'allow', 'limit laisse passer');
play(s, 'ufw reject 80/tcp'); is(v(80), 'reject', 'reject'); is(SIM.net.connect(W, 'PC-01', '10.10.10.30', 'tcp', 80).state, 'refused', 'reject : le client voit une connexion refusée');
reset(); play(s, 'ufw allow from 10.10.20.50'); is(v(80), 'allow', 'toute la machine autorisée'); is(v(80, '10.10.20.51'), 'drop', 'une autre machine'); reset(); play(s, 'ufw allow 80,443/tcp'); is(v(443), 'allow', 'liste de ports'); is(v(443, 0, 'udp'), 'drop', 'liste de ports, autre protocole');
reset(); play(s, 'ufw allow 8000:8100/tcp'); is(v(8050), 'allow', 'plage'); is(v(8101), 'drop', 'hors plage'); reset(); play(s, 'ufw allow to 10.10.10.30 port 22 proto tcp'); is(v(22), 'allow', 'adresse de destination'); reset(); play(s, 'ufw allow to 10.10.10.99 port 22 proto tcp'); is(v(22), 'drop', 'autre destination');
reset(); play(s, 'ufw allow out 22/tcp'); is(v(22), 'drop', 'une règle sortante n’ouvre rien en entrée'); reset(); play(s, 'ufw allow in on eth1 to any port 22'); is(v(22), 'drop', 'autre carte'); reset(); play(s, 'ufw allow 22'); play(s, 'ufw --force delete 1'); is(v(22), 'drop', 'il ne reste que la règle IPv6');
reset(); play(s, 'ufw allow from 10.10.20.0/24 to any port 22'); play(s, 'ufw deny 22'); play(s, 'ufw insert 1 deny from 10.10.20.50 to any port 22'); is(v(22), 'drop', 'insert passe devant'); is(v(22, '10.10.20.51'), 'allow', 'l’ordre décide'); is(v(22, '10.10.30.5'), 'drop', 'la règle générale');
const u = shell(W, 'tssr'); is(/ERROR: You need to be root to run this script/.test(play(u, '/usr/sbin/ufw status')), true, 'sans droits');
console.log(n + ' contrôles, ' + bad + ' échec(s)'); process.exit(bad ? 1 : 0);
