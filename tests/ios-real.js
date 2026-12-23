/* Commandes Cisco réelles : aucune ne doit être traitée d'erreur de saisie.
   tests/data/ios15-commands.json liste, par appareil et par mode, des commandes d'IOS 15 (2960, 3560, 2911) essayées une par une.
   Le terminal peut les exécuter ou répondre « non gérée par le simulateur », jamais « Invalid input », « Incomplete command » ou « Ambiguous command ».
   L'autre face compte autant : une vraie faute de frappe, ou une commande absente de la plateforme, reste refusée. */
'use strict';
const SIM = require('./load.js')(); const T = require('./term.js')(SIM);
const fails = []; let n = 0; const ok = (c, m) => { n++; if (!c) { fails.push(m); console.log('✗ ' + m); } };
const env = T.mk(SIM.buildHealthyWorld({ seed: 1 }));
const text = r => (r.out || []).map(x => x.t).join('\n');
const open = (dev, pre, e) => { const s = SIM.emu.openIos(e || env, dev, { via: 'console' }); s.exec('enable'); s.priv = 15; s.mode = 'P'; s.ask = null; (pre || []).forEach(c => s.exec(c)); return s; };
const REFUS = /Invalid input|Incomplete command|Ambiguous|Unrecognized|Unknown command/;

let modeled = 0, noted = 0;
require('./data/ios15-commands.json').forEach(g => g.cmds.forEach(c => {
  const o = text(open(g.dev, g.pre).exec(c));
  if (/non gérée|n’est pas géré/.test(o)) noted++; else modeled++;
  ok(!REFUS.test(o), g.dev + ' [' + (g.pre.join(' ; ') || 'privilégié') + '] « ' + c + ' » est réelle mais refusée : ' + o.split('\n').filter(x => REFUS.test(x))[0]);
}));
console.log(n + ' commandes réelles essayées : ' + modeled + ' exécutées, ' + noted + ' annoncées comme non gérées');

/* fautes de frappe et commandes d'une autre plateforme : toujours refusées */
const WRONG = {
  'SW-T2|': ['show vlna', 'show ip interfaces brief', 'show standby', 'show interfaces f0/99', 'pign 10.0.0.1', 'clear foo', 'debug foo', 'write foo'],
  'SW-T2|conf t': ['interface f0/99', 'vlan 5000', 'ip routing', 'interface loopbak 0', 'enable sekret x', 'spaning-tree mode rapid-pvst', 'ip ssh foo'],
  'SW-T2|conf t;interface f0/5': ['switchport trunk encapsulation dot1q', 'ip address 10.0.0.1 255.255.255.0', 'switchport mode acces1', 'switchport port-security violation foo', 'standby 1 ip 10.0.0.1', 'duplex foo'],
  'R-LB3|': ['show vlan brief', 'show ip rout e', 'show ip interfac bref', 'show interfaces g0/9'],
  'R-LB3|conf t': ['interface f0/1', 'vlan 10', 'router foo', 'ip route 10.0.0.0', 'ip nat inside src list 1 interface g0/0 overload'],
  'R-LB3|conf t;interface g0/0': ['switchport mode access', 'ip adress 10.0.0.1 255.255.255.0', 'no shutdow1'],
  'R-LB3|conf t;ip access-list extended TEST-A': ['permit foo any any', 'permit gre any', 'permit tcp any eq any', 'permit tcp any any eq foo', 'permit 256 any any', 'allow ip any any'],
  'R-LB3|conf t;ip access-list standard TEST-S': ['permit tcp any any', 'permit gre any any'],
  'R-LB3|conf t;ip dhcp pool TEST-D': ['network 10.0.0.0 /40', 'gateway 10.0.0.1']
};
Object.keys(WRONG).forEach(k => { const [dev, pre] = k.split('|'); WRONG[k].forEach(c => { const o = text(open(dev, pre ? pre.split(';') : []).exec(c)); ok(REFUS.test(o) && !/non gérée|n’est pas géré/.test(o), dev + ' [' + (pre || 'privilégié') + '] « ' + c + ' » doit rester refusée : ' + o.split('\n')[0]); }); });
ok(/IP addresses may not be configured on L2 links/.test(text(open('SW-T1', ['conf t', 'interface f0/5']).exec('ip address 10.0.0.1 255.255.255.0'))), '3560 : « ip address » sur un port de commutation cite les liaisons L2');

/* mode réel mais non modélisé : les lignes suivantes ne sont pas des erreurs, et on en sort sans quitter le mode de configuration */
{ const e = T.mk(SIM.buildHealthyWorld({ seed: 1 })); const s = open('R-LB3', ['conf t'], e); const before = JSON.stringify(s.d.routes || []);
  ok(/non gérée/.test(text(s.exec('router rip'))), '« router rip » est annoncée comme non gérée');
  ['version 2', 'network 10.0.0.0', 'no auto-summary'].forEach(c => ok(/router rip/.test(text(s.exec(c))), '« ' + c + ' » : la réponse nomme le mode non géré'));
  s.exec('exit'); ok(s.prompt() === 'R-LB3(config)#', '« exit » ferme seulement le mode non géré'); ok(REFUS.test(text(s.exec('version 2'))) || !/router rip/.test(text(s.exec('network 10.0.0.0'))), 'après « exit », les lignes sont de nouveau analysées');
  s.exec('router rip'); s.exec('hostname R-LB3'); ok(!/router rip/.test(text(s.exec('blabla'))), 'une commande globale gérée ferme aussi le mode non géré');
  s.exec('router rip'); s.exec('end'); ok(s.prompt() === 'R-LB3#', '« end » revient au mode privilégié'); s.exec('conf t'); ok(REFUS.test(text(s.exec('blabla'))), 'le mode non géré ne survit pas à « end »');
  ok(JSON.stringify(s.d.routes || []) === before, 'aucune route modifiée'); }

/* « no » + commande complète : la valeur est acceptée, comme sur IOS */
{ const s = open('R-LB3', ['conf t', 'interface g0/0', 'ip ospf hello-interval 5'], T.mk(SIM.buildHealthyWorld({ seed: 1 }))); const i = s.d.ifaces['GigabitEthernet0/0']; ok(i.ospfHello === 5, 'hello-interval 5 posé'); ok(!REFUS.test(text(s.exec('no ip ospf hello-interval 5'))) && i.ospfHello === undefined, '« no ip ospf hello-interval 5 » rétablit la valeur par défaut'); ok(REFUS.test(text(s.exec('no shutdown abc'))), '« no shutdown abc » reste une erreur'); }

/* depuis un sous-mode, une commande globale réelle mais non modélisée est reconnue, comme les commandes globales gérées */
{ const s = open('R-LB3', ['conf t', 'interface g0/0'], T.mk(SIM.buildHealthyWorld({ seed: 1 }))); ok(/non gérée/.test(text(s.exec('router rip'))) && s.prompt() === 'R-LB3(config)#', '« router rip » depuis une interface');
  const v = open('SW-T2', ['conf t', 'interface f0/5'], T.mk(SIM.buildHealthyWorld({ seed: 1 }))); ok(REFUS.test(text(v.exec('blabla'))) && v.prompt() === 'SW-T2(config-if)#', 'une faute dans un sous-mode y reste'); }

/* formes corrigées qui agissent vraiment */
{ const e = T.mk(SIM.buildHealthyWorld({ seed: 1 })); const s = open('R-LB3', ['conf t', 'ip dhcp pool ESSAI', 'network 10.99.0.0 /24'], e);
  const p = s.d.dhcp.pools.find(x => x.name === 'ESSAI'); ok(p && p.net === '10.99.0.0' && p.mask === '255.255.255.0', 'DHCP : « network 10.99.0.0 /24 » pose le masque 255.255.255.0');
  s.exec('exit'); s.exec('no ip domain lookup'); ok(/no ip domain[ -]lookup/.test(text(s.exec('do show running-config'))), '« no ip domain lookup » est enregistrée'); s.exec('ip domain lookup'); ok(!/no ip domain[ -]lookup/.test(text(s.exec('do show running-config'))), '« ip domain lookup » l’annule');
  const i = s.d.ifaces['GigabitEthernet0/0']; const ip = i.ip, mask = i.mask; s.exec('interface g0/0'); s.exec('no ip address 9.9.9.9 255.0.0.0'); ok(i.ip === ip, '« no ip address » avec une autre adresse ne retire rien'); s.exec('no ip address ' + ip + ' ' + mask); ok(!i.ip, '« no ip address A.B.C.D masque » retire l’adresse'); s.exec('end');
  const all = text(s.exec('show ip interface')); ok(Object.keys(s.d.ifaces).every(x => all.indexOf(x + ' is ') >= 0), '« show ip interface » seul liste toutes les interfaces');
  ok(/Global CDP information/.test(text(s.exec('show cdp'))), '« show cdp » donne les minuteries'); }

console.log(fails.length ? fails.length + ' échec(s) sur ' + n : '0 échec sur ' + n + ' contrôles'); process.exit(fails.length ? 1 : 0);
