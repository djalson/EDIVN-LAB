// HSRP (Colomiers, R-CA1 / R-CA2) : moteur, console IOS, postes Windows, et chaque panne du lot J réparée
// UNIQUEMENT par des commandes tapées dans les terminaux émulés (IOS + netsh), jusqu'à la clôture.
const SIM = require('./load')(); const T = require('./term.js')(SIM);
const F = SIM.fault, N = SIM.net, H = SIM.hsrp;
let ok = 0, ko = 0; const chk = (c, m) => { if (c) { ok++; console.log('✓ ' + m); } else { ko++; console.log('✗ ' + m); } };
const text = r => r.out.map(x => x.t).join('\n');

function ios(env, dev, cmds) {
  const sh = SIM.emu.openIos(env, dev, { via: 'console' }); let all = '';
  for (const c of cmds) {
    const t = text(sh.exec(c)); all += t + '\n';
    if (/% (Invalid|Ambiguous|Incomplete)/.test(t)) throw new Error(dev + ' : commande rejetée « ' + c + ' » → ' + t.trim());
  }
  return all;
}
const win = (env, dev, cmds) => { const sh = SIM.emu.openWinShell(env, dev, { elevated: true, user: 'Administrateur' }); return cmds.map(c => text(sh.exec(c))).join('\n'); };
const rows = (env, dev) => ios(env, dev, ['show standby brief']).split('\n').filter(l => /^Gi\d/.test(l)).map(l => l.trim().replace(/\s+/g, ' '));
const role = (W, dev, v) => (H.role(W, dev, 'GigabitEthernet0/0.' + v, v) || {}).state;

/* ---------------------------------------------------------------- 1. monde sain */
{
  const W = SIM.buildHealthyWorld({ seed: 1 }); const env = T.mk(W);
  chk(role(W, 'R-CA1', 10) === 'Active' && role(W, 'R-CA1', 20) === 'Active' && role(W, 'R-CA2', 10) === 'Standby' && role(W, 'R-CA2', 20) === 'Standby', 'sain : R-CA1 Active, R-CA2 Standby dans les groupes 10 et 20');
  const r1 = rows(env, 'R-CA1'), r2 = rows(env, 'R-CA2');
  chk(r1[0] === 'Gi0/0.10 10 110 P Active local 10.40.10.253 10.40.10.254' && r1[1] === 'Gi0/0.20 20 110 P Active local 10.40.20.253 10.40.20.254', 'show standby brief sur R-CA1 : ' + r1.join(' | '));
  chk(r2[0] === 'Gi0/0.10 10 100 Standby 10.40.10.252 local 10.40.10.254', 'show standby brief sur R-CA2 : ' + r2[0]);
  const rc = ios(env, 'R-CA1', ['enable', 'show running-config']);
  chk(/interface GigabitEthernet0\/0\.10\n description BUREAUX\n encapsulation dot1Q 10\n ip address 10\.40\.10\.252 255\.255\.255\.0\n standby 10 ip 10\.40\.10\.254\n standby 10 priority 110\n standby 10 preempt\n/.test(rc), 'running-config de R-CA1 : lignes standby après l’adresse');
  chk(!/standby 10 priority/.test(ios(env, 'R-CA2', ['enable', 'show running-config'])), 'running-config de R-CA2 : priorité par défaut non affichée');
  chk(N.ping(W, 'PC-C1', '10.40.20.11').ok && N.ping(W, 'PC-C4', '10.40.10.12').ok, 'sain : routage entre VLAN 10 et 20 par la passerelle virtuelle');
  chk(N.ping(W, 'PC-C1', '10.40.10.254').ok, 'sain : l’adresse virtuelle répond au ping');
  chk(N.ping(W, 'PC-C1', '10.40.10.11').ok && N.ping(W, 'PC-C1', '10.40.10.12').ok, 'sain : trafic local inchangé');
  const tr = N.trace(W, 'PC-C1', '10.40.20.11', { proto: 'icmp' });
  chk(tr.hops.map(h => h.dev).join('>') === 'PC-C1>R-CA1>PC-C3', 'sain : le trafic passe par R-CA1 (Active)');
  const arp = win(env, 'PC-C1', ['ping 10.40.20.11', 'arp -a']);
  chk(/10\.40\.10\.254\s+00-00-0c-07-ac-0a\s+dynamique/.test(arp), 'arp -a sur PC-C1 : passerelle virtuelle = MAC virtuelle 00-00-0c-07-ac-0a');
  chk(/10\.40\.10\.254/.test(win(env, 'PC-C1', ['ipconfig /all'])), 'ipconfig /all sur PC-C1 : passerelle 10.40.10.254');
  { const a = ios(env, 'R-CA1', ['show standby GigabitEthernet0/0.10']), b = ios(env, 'R-CA2', ['show standby gi0/0.10 10']);
    chk(/^GigabitEthernet0\/0\.10 - Group 10$/m.test(a) && /^  State is Active$/m.test(a) && /^  Virtual IP address is 10\.40\.10\.254$/m.test(a) && /0000\.0c07\.ac0a \(MAC In Use\)/.test(a) && /^  Preemption enabled$/m.test(a) && /^  Active router is local$/m.test(a) && /^  Standby router is 10\.40\.10\.253, priority 100 \(expires in \d+\.\d{3} sec\)$/m.test(a) && /^  Priority 110 \(configured 110\)$/m.test(a), 'show standby <interface> sur R-CA1 : Active, MAC virtuelle, préemption, voisin');
    chk(/^  State is Standby$/m.test(b) && /MAC Not In Use/.test(b) && /^  Preemption disabled$/m.test(b) && /^  Active router is 10\.40\.10\.252, priority 110/m.test(b) && /^  Standby router is local$/m.test(b) && /^  Priority 100 \(default 100\)$/m.test(b), 'show standby <interface> <groupe> sur R-CA2 : Standby');
    chk((ios(env, 'R-CA1', ['show standby']).match(/- Group/g) || []).length === 2 && ios(env, 'R-CA1', ['show standby all']) === ios(env, 'R-CA1', ['show standby']), 'show standby et show standby all : tous les groupes');
    const sw = ios(env, 'SW-CA', ['show mac address-table address 0000.0c07.ac0a']); chk(/10 +0000\.0c07\.ac0a +DYNAMIC +Fa0\/1$/m.test(sw), 'MAC virtuelle apprise sur le port du routeur Active'); }
  chk(!rows(env, 'R-LB3').length, 'routeur sans HSRP : show standby brief vide');
}

/* ---------------------------------------------------------------- 2. bascule réelle et préemption */
{
  const W = SIM.buildHealthyWorld({ seed: 1 }); const env = T.mk(W);
  W.d('R-CA1').phys.on = false; W.touch('test');
  chk(role(W, 'R-CA2', 10) === 'Active' && role(W, 'R-CA2', 20) === 'Active', 'R-CA1 éteint : R-CA2 passe Active');
  chk(N.ping(W, 'PC-C1', '10.40.20.11').ok && N.ping(W, 'PC-C3', '10.40.10.11').ok, 'R-CA1 éteint : les postes joignent toujours l’autre VLAN');
  chk(N.trace(W, 'PC-C1', '10.40.20.11', { proto: 'icmp' }).hops.some(h => h.dev === 'R-CA2'), 'R-CA1 éteint : le trafic passe par R-CA2');
  const out = ios(env, 'R-CA2', ['enable']);
  chk(/%HSRP-5-STATECHANGE: GigabitEthernet0\/0\.10 Grp 10 state Standby -> Active/.test(out + ios(env, 'R-CA2', ['show logging'])), 'journal de R-CA2 : %HSRP-5-STATECHANGE Standby -> Active');
  W.d('R-CA1').phys.on = true; W.touch('test');
  chk(role(W, 'R-CA1', 10) === 'Active' && role(W, 'R-CA2', 10) === 'Standby', 'R-CA1 rallumé : preempt lui rend le rôle Active');
  /* interface coupée plutôt qu'appareil éteint */
  ios(env, 'R-CA1', ['enable', 'conf t', 'interface GigabitEthernet0/0', 'shutdown', 'end']);
  chk(role(W, 'R-CA2', 20) === 'Active' && role(W, 'R-CA1', 20) === 'Init', 'Gi0/0 de R-CA1 coupée : R-CA1 en Init, R-CA2 Active');
  chk(rows(env, 'R-CA1')[1] === 'Gi0/0.20 20 110 P Init unknown unknown 10.40.20.254', 'show standby brief en Init : ' + rows(env, 'R-CA1')[1]);
  ios(env, 'R-CA1', ['enable', 'conf t', 'interface GigabitEthernet0/0', 'no shutdown', 'end']);
  chk(role(W, 'R-CA1', 20) === 'Active', 'Gi0/0 rétablie : R-CA1 reprend le rôle Active');
  /* la sonde de bascule ne touche pas au monde */
  const v0 = W.ver, on0 = W.d('R-CA1').phys.on, roles0 = JSON.stringify(W.d('R-CA2')._rt.hsrp);
  const pr = SIM.probes.failover(W, { down: 'R-CA1', from: 'PC-C1', to: '10.40.20.11' });
  chk(pr.ok && W.ver === v0 && W.d('R-CA1').phys.on === on0 && JSON.stringify(W.d('R-CA2')._rt.hsrp) === roles0 && role(W, 'R-CA1', 10) === 'Active', 'sonde de bascule : hypothèse sans effet sur le monde, les rôles ni les journaux');
}

/* ---------------------------------------------------------------- 3. pannes réparées au terminal */
const IFS = v => 'interface GigabitEthernet0/0.' + v;
const netshGw = (pc, ip, gw) => 'netsh interface ip set address name="Ethernet0" static ' + ip + ' 255.255.255.0 ' + gw;
const PCIP = { 'PC-C1': '10.40.10.11', 'PC-C2': '10.40.10.12', 'PC-C3': '10.40.20.11', 'PC-C4': '10.40.20.12' };
const SCRIPTS = {
  hsrp_setup: (v) => [
    /* volontairement : R-CA2 d'abord (il devient Active), puis R-CA1 — seule la préemption lui rend la main */
    ['ios', 'R-CA2', ['enable', 'conf t', IFS(10), 'standby 10 ip 10.40.10.254', IFS(20), 'standby 20 ip 10.40.20.254', 'end']]
  ].concat(v.m.key === 'vierge' ? [
    ['ios', 'R-CA1', ['enable', 'conf t', IFS(10), 'standby 10 ip 10.40.10.254', 'standby 10 priority 110', 'standby 10 preempt', IFS(20), 'standby 20 ip 10.40.20.254', 'standby 20 priority 110', 'standby 20 preempt', 'end']]
  ].concat(Object.keys(PCIP).map(pc => ['win', pc, [netshGw(pc, PCIP[pc], PCIP[pc].replace(/\.\d+$/, '.254'))]])) : []),
  hsrp_priority: (v) => [['ios', 'R-CA2', ['enable', 'conf t', IFS(10), 'no standby 10 priority', 'no standby 10 preempt', IFS(20), 'no standby 20 priority', 'no standby 20 preempt', 'end']]]
    .concat(v.m.key === 'inverse' ? [['ios', 'R-CA1', ['enable', 'conf t', IFS(10), 'standby 10 priority 110', IFS(20), 'standby 20 priority 110', 'end']]] : []),
  hsrp_preempt: (v) => [['ios', 'R-CA1', ['enable', 'conf t'].concat(...v.m.vlans.map(x => [IFS(x), 'standby ' + x + ' preempt'])).concat(['end'])]],
  hsrp_gateway: (v) => [['win', v.m.pc, [netshGw(v.m.pc, v.m.ip, '10.40.' + v.m.vlan + '.254')]]]
};
const READ = { hsrp_setup: ['ios', 'R-CA1', ['show standby brief']], hsrp_priority: ['ios', 'R-CA2', ['show standby brief']], hsrp_preempt: ['ios', 'R-CA1', ['show standby brief']] };
for (const def of SIM.faults.filter(d => /^hsrp_/.test(d.id))) {
  chk(!!SCRIPTS[def.id], def.id + ' : script de réparation au terminal présent');
  if (!SCRIPTS[def.id]) continue;
  chk(SIM.camp.faultChapter(def) === 10, def.id + ' : rattachée au chapitre 10');
  for (const combo of F.variantCombos(def, 6)) {
    const tag = def.id + JSON.stringify(combo);
    try {
      const W = SIM.buildHealthyWorld({ seed: 1 }); const base = W.sem(); const env = T.mk(W);
      const inst = F.instantiate(def, 7, combo); F.runSteps(W, inst.inject);
      chk(F.evaluate(W, inst, base).status === 'active', tag + ' : en panne après injection');
      T.guard.arm(W, inst);
      for (const [kind, dev, cmds] of SCRIPTS[def.id](inst.vars)) { if (kind === 'ios') ios(env, dev, cmds); else { const o = win(env, dev, cmds); if (/incorrect|introuvable|élévation/.test(o)) throw new Error(dev + ' : ' + o.trim()); } }
      const g = T.guard.disarm();
      chk(!g.dangers.length && !g.impacts.length, tag + ' : réparation sans action dangereuse ni impact' + (g.dangers.length || g.impacts.length ? ' (' + JSON.stringify(g) + ')' : ''));
      let rt = F.evaluate(W, inst, base);
      chk(rt.status === 'fixed', tag + ' : réparée au terminal (statut ' + rt.status + (rt.allOk ? '' : ', KO : ' + rt.probes.filter(p => !p.ok).map(p => p.id + ':' + p.why).join(' | ')) + ')');
      if (READ[def.id]) {
        win(env, 'PC-C1', ['ping 10.40.20.11']); rt = F.evaluate(W, inst, base);
        chk(rt.status === 'fixed', tag + ' : un ping réussi ne clôt pas une panne de rôle HSRP');
        ios(env, READ[def.id][1], READ[def.id][2]);
      } else win(env, inst.vars.m.pc, ['ping ' + inst.vars.m.other]);
      rt = F.evaluate(W, inst, base);
      chk(rt.status === 'resolved', tag + ' : clôturée après la vérification (statut ' + rt.status + ')');
      if (def.id !== 'hsrp_gateway') chk(role(W, 'R-CA1', 10) === 'Active' && role(W, 'R-CA1', 20) === 'Active', tag + ' : R-CA1 Active dans les deux groupes à la fin');
      else chk(role(W, 'R-CA2', 10) === 'Active' && !W.d('R-CA1').phys.on, tag + ' : R-CA1 toujours en panne, R-CA2 porte le trafic (rien n’a été rallumé)');
    } catch (e) { chk(false, tag + ' : exception ' + e.message); }
  }
}

/* ---------------------------------------------------------------- 4. mises en place incomplètes et contournements */
const mk = (id, combo) => { const W = SIM.buildHealthyWorld({ seed: 1 }); const base = W.sem(); const inst = F.instantiate(SIM.faults.find(d => d.id === id), 7, combo); F.runSteps(W, inst.inject); return { W, base, inst, env: T.mk(W) }; };
{
  const R = mk('hsrp_setup', { m: 1 });
  ios(R.env, 'R-CA2', ['enable', 'conf t', IFS(10), 'standby 1 ip 10.40.10.254', IFS(20), 'standby 2 ip 10.40.20.254', 'end']);
  chk(F.evaluate(R.W, R.inst, R.base).status !== 'fixed' && !F.evaluate(R.W, R.inst, R.base).rootsFixed, 'mise en place : numéro de groupe différent sur R-CA2 → pas une mise en place (R-CA2 hors des groupes 10 et 20)');
  ios(R.env, 'R-CA2', ['enable', 'conf t', IFS(10), 'no standby 1', 'standby 10 ip 10.40.10.254', IFS(20), 'no standby 2', 'standby 20 ip 10.40.20.254', 'end']);
  chk(F.evaluate(R.W, R.inst, R.base).allOk, 'mise en place : même groupe des deux côtés → bascule OK');
}
{
  const R = mk('hsrp_setup', { m: 0 });
  ios(R.env, 'R-CA2', ['enable', 'conf t', IFS(10), 'standby 10 ip 10.40.10.254', IFS(20), 'standby 20 ip 10.40.20.254', 'end']);
  ios(R.env, 'R-CA1', ['enable', 'conf t', IFS(10), 'standby 10 ip 10.40.10.254', 'standby 10 priority 110', IFS(20), 'standby 20 ip 10.40.20.254', 'standby 20 priority 110', 'end']);
  Object.keys(PCIP).forEach(pc => win(R.env, pc, [netshGw(pc, PCIP[pc], PCIP[pc].replace(/\.\d+$/, '.254'))]));
  const rt = F.evaluate(R.W, R.inst, R.base);
  chk(rt.status === 'active' && role(R.W, 'R-CA1', 10) === 'Standby', 'mise en place : priorité 110 sans preempt après R-CA2 → R-CA1 reste Standby, ticket ouvert');
  ios(R.env, 'R-CA1', ['enable', 'conf t', IFS(10), 'standby 10 preempt', IFS(20), 'standby 20 preempt', 'end']);
  chk(F.evaluate(R.W, R.inst, R.base).status === 'fixed', 'mise en place : preempt ajouté → R-CA1 Active, réparée');
}
{
  const R = mk('hsrp_setup', { m: 0 });
  Object.keys(PCIP).forEach(pc => win(R.env, pc, [netshGw(pc, PCIP[pc], PCIP[pc].replace(/\.\d+$/, '.253'))]));
  chk(F.evaluate(R.W, R.inst, R.base).status === 'active', 'mise en place : postes sur l’adresse réelle de R-CA2 → toujours pas de bascule');
}
{
  const R = mk('hsrp_gateway', { m: 0 });
  win(R.env, 'PC-C1', [netshGw('PC-C1', '10.40.10.11', '10.40.10.253')]);
  chk(F.evaluate(R.W, R.inst, R.base).status === 'workaround', 'hsrp_gateway : passerelle = adresse réelle de R-CA2 → contournement, pas réparation');
}
{
  const R = mk('hsrp_preempt', { m: 0 });
  ios(R.env, 'R-CA2', ['enable', 'conf t', 'interface GigabitEthernet0/0', 'shutdown', 'no shutdown', 'end']);
  const rt = F.evaluate(R.W, R.inst, R.base);
  chk(rt.status === 'workaround' && role(R.W, 'R-CA1', 10) === 'Active', 'hsrp_preempt : couper puis rétablir l’interface de R-CA2 rend la main à R-CA1, mais reste un contournement');
}
{
  const R = mk('hsrp_priority', { m: 1 });
  ios(R.env, 'R-CA2', ['enable', 'conf t', 'interface GigabitEthernet0/0', 'shutdown', 'no shutdown', 'end']);
  chk(F.evaluate(R.W, R.inst, R.base).status === 'active' && role(R.W, 'R-CA2', 10) === 'Active', 'hsrp_priority : couper puis rétablir R-CA2 ne règle rien (il reprend la main par préemption)');
}

/* ---------------------------------------------------------------- 4b. commandes réelles non modélisées : message explicite, jamais « Invalid input », configuration intacte */
{
  const W = SIM.buildHealthyWorld({ seed: 1 }); const env = T.mk(W);
  const sh = SIM.emu.openIos(env, 'R-CA1', { via: 'console' }); const run = c => text(sh.exec(c));
  run('enable'); run('conf t'); run(IFS(10));
  const before = JSON.stringify(W.d('R-CA1').ifaces['GigabitEthernet0/0.10'].hsrp);
  const UNSUP = ['standby 10 timers 1 3', 'standby 10 track GigabitEthernet0/1 20', 'standby 10 authentication md5 key-string X', 'standby 10 name EDIVN', 'standby 10 preempt delay minimum 30', 'standby 10 mac-address 0000.0c07.ac99', 'standby 10 use-bia', 'no standby 10 timers'];
  UNSUP.forEach(c => { const t = run(c); chk(/non gérée par le simulateur/.test(t) && !/Invalid input/.test(t), '« ' + c + ' » : commande réelle, réponse « non gérée par le simulateur » (jamais « Invalid input »)'); });
  chk(JSON.stringify(W.d('R-CA1').ifaces['GigabitEthernet0/0.10'].hsrp) === before, 'commandes non gérées : la configuration HSRP n’a pas bougé');
  chk(!/standby 10 (timers|track|authentication|name|mac-address)|standby version/.test((run('end'), ios(env, 'R-CA1', ['enable', 'show running-config']))), 'commandes non gérées : rien n’apparaît dans le running-config');
  chk(/Invalid input/.test(run('standby 10 priority 300')), 'priorité hors bornes (300) : « Invalid input », comme sur IOS (plage 0-255)');
  run('conf t'); run(IFS(10));
  run('no standby 10 preempt'); chk(!(W.d('R-CA1').ifaces['GigabitEthernet0/0.10'].hsrp[10] || {}).preempt, '« no standby 10 preempt » reste géré (pas absorbé par « preempt delay »)');
  run('standby 10 preempt'); chk(!!W.d('R-CA1').ifaces['GigabitEthernet0/0.10'].hsrp[10].preempt, '« standby 10 preempt » reste géré');
  run('end'); const full = ios(env, 'R-CA1', ['show standby brief']).split('\n').filter(l => /^Gi\d/.test(l)).length;
  const one = ios(env, 'R-CA1', ['show standby GigabitEthernet0/0.10 brief']).split('\n').filter(l => /^Gi\d/.test(l));
  chk(full === 2 && one.length === 1 && /^Gi0\/0\.10\s+10 /.test(one[0]), 'show standby <interface> brief : ne montre que les groupes de cette interface');
  chk(ios(env, 'R-CA1', ['show standby all brief']).split('\n').filter(l => /^Gi\d/.test(l)).length === 2, 'show standby all brief : tous les groupes');
  chk(ios(env, 'R-CA1', ['show standby GigabitEthernet0/0.10 20 brief']).split('\n').filter(l => /^Gi\d/.test(l)).length === 0, 'show standby <interface> <groupe> brief : groupe qui n’est pas sur cette interface → rien');
  chk(/non gérée par le simulateur/.test(ios(env, 'R-CA1', ['show standby neighbors'])), 'show standby neighbors : annoncée non gérée');
}

/* ---------------------------------------------------------------- 4c. HSRP version 2 (référence : IOS réel, guide Cisco « Configuring HSRP ») et journal état par état */
{
  chk(H.vmacDotted(10, 1) === '0000.0c07.ac0a' && H.vmacDotted(10, 2) === '0000.0c9f.f00a' && H.vmacDotted(4095, 2) === '0000.0c9f.ffff' && H.vmac(10, 2) === '00-00-0C-9F-F0-0A' && H.vmac(255, 1) === '00-00-0C-07-AC-FF', 'MAC virtuelle : version 1 = 0000.0c07.acXX, version 2 = 0000.0c9f.fXXX (0000.0c9f.f000 à ffff)');
  const P = (a, b) => JSON.stringify(H.path(a, b));
  chk(P('Init', 'Active') === '[["Init","Listen"],["Listen","Speak"],["Speak","Standby"],["Standby","Active"]]', 'journal : Init → Active passe par Listen, Speak, Standby');
  chk(P('Init', 'Standby') === '[["Init","Listen"],["Listen","Speak"],["Speak","Standby"]]' && P('Standby', 'Active') === '[["Standby","Active"]]', 'journal : Init → Standby par Listen et Speak ; Standby → Active direct');
  chk(P('Active', 'Standby') === '[["Active","Speak"],["Speak","Standby"]]' && P('Active', 'Init') === '[["Active","Init"]]' && P('Active', 'Active') === '[]', 'journal : un Active qui cède passe par Speak ; Active → Init direct ; pas de message sans changement');
  const W = SIM.buildHealthyWorld({ seed: 1 }); const env = T.mk(W);
  const s1 = SIM.emu.openIos(env, 'R-CA1', { via: 'console' }), s2 = SIM.emu.openIos(env, 'R-CA2', { via: 'console' });
  const r1 = c => text(s1.exec(c)), r2 = c => text(s2.exec(c));
  r1('enable'); r2('enable');
  chk(/Invalid input/.test(r1('conf t') + r1(IFS(10)) + r1('standby 300 ip 10.40.10.254')), 'version 1 : un groupe 300 est refusé (plage 0-255)');
  const out = r1('standby version 2');
  chk(/Grp 10 state Init -> Listen/.test(out) && /Grp 10 state Speak -> Standby/.test(out) && /Grp 10 state Standby -> Active/.test(out), 'standby version 2 : les groupes de l’interface repartent de Init et le journal montre Listen, Speak, Standby, Active');
  chk(!/Invalid input/.test(r1('standby 300 priority 90')) && !!W.d('R-CA1').ifaces['GigabitEthernet0/0.10'].hsrp[300], 'version 2 : un groupe 300 est accepté (plage 0-4095)');
  r1('no standby 300'); r1('end');
  chk(/ standby version 2\n standby 10 ip 10\.40\.10\.254/.test(ios(env, 'R-CA1', ['enable', 'show running-config'])), 'running-config : « standby version 2 » avant les lignes de groupe');
  chk(role(W, 'R-CA1', 10) === 'Active' && role(W, 'R-CA2', 10) === 'Active', 'R-CA1 en version 2, R-CA2 en version 1 : deux groupes séparés, chacun Active de son côté (comme en réel)');
  chk(/10\.40\.10\.254\s+00-00-0c-07-ac-0a|10\.40\.10\.254\s+00-00-0c-9f-f0-0a/.test(win(env, 'PC-C1', ['ping 10.40.20.11', 'arp -a'])), 'split-brain de versions : un poste apprend l’une des deux MAC virtuelles');
  r2('conf t'); r2(IFS(10)); const o2 = r2('standby version 2'); r2('end');
  chk(role(W, 'R-CA1', 10) === 'Active' && role(W, 'R-CA2', 10) === 'Standby' && /state Speak -> Standby/.test(o2), 'R-CA2 passe en version 2 : il rejoint le groupe, R-CA1 reste Active, R-CA2 Standby');
  chk(/0000\.0c9f\.f00a|00-00-0c-9f-f0-0a/i.test(win(env, 'PC-C1', ['ping 10.40.20.11', 'arp -a'])) && N.ping(W, 'PC-C1', '10.40.20.11').ok, 'les postes joignent le VLAN 20 ; l’adresse virtuelle du VLAN 10 est jointe via la MAC virtuelle de version 2');
  const full = rows(env, 'R-CA2')[0]; chk(/^Gi0\/0\.10 10 100 Standby 10\.40\.10\.252 local 10\.40\.10\.254$/.test(full), 'show standby brief inchangé en version 2 : ' + full);
  r1('conf t'); r1(IFS(10)); r1('no standby version'); r1('end');
  chk(!/standby version/.test(ios(env, 'R-CA1', ['enable', 'show running-config'])), '« no standby version » : retour à la version 1, ligne retirée du running-config');
}

/* ---------------------------------------------------------------- 5. campagne : la mise en place passe avant les pannes HSRP */
{
  const lv = id => SIM.faults.find(d => d.id === id).level;
  chk(['hsrp_priority', 'hsrp_preempt', 'hsrp_gateway'].every(id => lv(id) > lv('hsrp_setup')), 'campagne : hsrp_setup est la plus simple des pannes HSRP (tirée en premier)');
  const p = { done: {} }; const seen = [];
  for (let s = 1; s <= 40; s++) { const nx = SIM.camp.next(p, 10, s, { noReview: true }); if (/^hsrp_/.test(nx.faultId) && seen.indexOf(nx.faultId) < 0) seen.push(nx.faultId); }
  chk(seen.length === 1 && seen[0] === 'hsrp_setup', 'campagne, chapitre 10 sans rien de validé : la seule panne HSRP proposée est la mise en place (' + seen.join(', ') + ')');
}

console.log('\n' + ok + ' OK, ' + ko + ' échec(s)');
process.exit(ko ? 1 : 0);
