/* ============================================================================
   Cisco IOS — HSRP : commandes d'interface « standby … », « show standby » et sa forme courte « brief », lignes de « show running-config »
   et messages %HSRP-5-STATECHANGE. Toute sortie est calculée depuis le moteur (src/engine/43-hsrp.js).
   Non reproduits (volontairement, pour ne rien inventer) : « standby … timers »,
   « standby … track », « standby … authentication », « preempt delay »…
   Ces commandes existent sur un vrai IOS : le terminal le dit (« commande réelle non gérée par le simulateur », sans effet
   sur la configuration) au lieu de répondre « Invalid input » — voir docs/LIMITES.md.
   ============================================================================ */
(function (g) {
'use strict';
const SIM = g.SIM, U = SIM.U;
const E = SIM.emu; const L = E.L; const I = E.ios; const def = I.def, D = I.D;
const H = SIM.hsrp;
const pad = E.padR;

/* ------------------------------------------------------------------ configuration d'interface */
const grpCfg = (i, grp, create) => { if (!i.hsrp) { if (!create) return null; i.hsrp = {}; } if (!i.hsrp[grp]) { if (!create) return null; i.hsrp[grp] = {}; } return i.hsrp[grp]; };
const clean = (i, grp) => { if (i.hsrp && i.hsrp[grp] && !Object.keys(i.hsrp[grp]).length) delete i.hsrp[grp]; if (i.hsrp && !Object.keys(i.hsrp).length) delete i.hsrp; };
const each = (s, r, fn) => { I.curIfs(s).forEach(x => fn(x.obj)); s.mut(r, 'hsrp'); };

const setIp = (grp, ip) => function (a, rest, o, r) { each(this, r, i => { grpCfg(i, grp(a), true).ip = ip(a); }); };
def('I', 'standby <grp> ip <ip>', 'Enable HSRP IPv4 and set the virtual IP address', setIp(a => a[0], a => a[1]), { rt: true });
def('I', 'standby ip <ip>', 'Enable HSRP IPv4 and set the virtual IP address', setIp(() => 0, a => a[0]), { rt: true });
def('I', 'standby <grp> priority <byte>', 'Priority level', function (a, rest, o, r) { each(this, r, i => { const c = grpCfg(i, a[0], true); if (a[1] === 100) delete c.prio; else c.prio = a[1]; clean(i, a[0]); }); }, { rt: true });
def('I', 'standby <grp> preempt', 'Overthrow lower priority Active routers', function (a, rest, o, r) { each(this, r, i => { grpCfg(i, a[0], true).preempt = true; }); }, { rt: true });

const unset = (field) => function (a, rest, o, r) { each(this, r, i => { const c = grpCfg(i, a[0], false); if (c) { delete c[field]; clean(i, a[0]); } }); };
def('I', 'no standby <grp> ip', 'Enable HSRP IPv4 and set the virtual IP address', unset('ip'), { rt: true });
def('I', 'no standby <grp> ip <ip>', 'Enable HSRP IPv4 and set the virtual IP address', unset('ip'), { rt: true });
def('I', 'no standby <grp> priority', 'Priority level', unset('prio'), { rt: true });
def('I', 'no standby <grp> priority <byte>', 'Priority level', unset('prio'), { rt: true });
def('I', 'no standby <grp> preempt', 'Overthrow lower priority Active routers', unset('preempt'), { rt: true });
def('I', 'no standby <grp>', 'group number', function (a, rest, o, r) { each(this, r, i => { if (i.hsrp) { delete i.hsrp[a[0]]; clean(i, a[0]); } }); }, { rt: true });
D('standby', 'HSRP interface configuration commands'); D('no standby', 'HSRP interface configuration commands');

/* « standby version {1|2} » : propre à l'interface ; changer de version réinitialise les groupes de l'interface (guide Cisco). */
const setVer = ver => function (a, rest, o, r) {
  I.curIfs(this).forEach(x => { const had = x.obj.hsrpVersion === 2 ? 2 : 1; if (had === ver) return; if (ver === 2) x.obj.hsrpVersion = 2; else delete x.obj.hsrpVersion; H.reinit(this.d, x.name); });
  this.mut(r, 'hsrp');
};
def('I', 'standby version 1', 'Set HSRP version 1 (groups 0-255, virtual MAC 0000.0C07.ACxx)', setVer(1), { rt: true });
def('I', 'standby version 2', 'Set HSRP version 2 (groups 0-4095, virtual MAC 0000.0C9F.Fxxx)', setVer(2), { rt: true });
def('I', 'no standby version', 'Return to HSRP version 1', setVer(1), { rt: true });

/* Commandes HSRP réelles que le simulateur ne modélise pas : elles ne sont PAS invalides sur un vrai IOS, le terminal ne doit donc
   pas répondre « Invalid input ». Message explicite, aucune modification de la configuration. */
const unsup = function (a, rest, o) { o.l(U.av('hsrp-unsupported', 'Commande réelle non gérée par le simulateur : elle existe sur un vrai IOS mais n’a aucun effet ici (minuteurs, suivi d’interface, authentification, délai de préemption, nom de groupe, adresse MAC virtuelle). Voir docs/LIMITES.md.'), 'w'); };
['standby use-bia *rest', 'standby mac-refresh *rest', 'standby delay *rest', 'standby bfd *rest', 'standby timers *rest', 'standby authentication *rest',
 'standby <grp> timers *rest', 'standby <grp> track *rest', 'standby <grp> authentication *rest', 'standby <grp> name *rest', 'standby <grp> mac-address *rest',
 'standby <grp> follow *rest', 'standby <grp> use-bia *rest', 'standby <grp> preempt delay *rest', 'standby <grp> preempt delay'].forEach(sp => {
  def('I', sp, 'HSRP : commande non gérée par le simulateur', unsup);
  def('I', 'no ' + sp, 'HSRP : commande non gérée par le simulateur', unsup);
});

/* lignes de « show running-config » (après l'adresse de l'interface) */
I.rcIfHooks = I.rcIfHooks || [];
I.rcIfHooks.push(function (i) {
  const out = []; const hs = i.hsrp || {}; if (i.hsrpVersion === 2) out.push(' standby version 2');
  Object.keys(hs).map(Number).sort((x, y) => x - y).forEach(gp => {
    const c = hs[gp]; const p = gp === 0 ? ' standby ' : ' standby ' + gp + ' ';
    if (c.ip) out.push(p + 'ip ' + c.ip);
    if (c.prio !== undefined && c.prio !== 100) out.push(p + 'priority ' + c.prio);
    if (c.preempt) out.push(p + 'preempt');
  });
  return out;
});

/* ------------------------------------------------------------------ show standby brief */
const shortIf = n => I.shortIf(n);
const showBrief = (self, o, filter) => {
  const d = self.d, W = self.W; self.env.obs('show:' + d.id + ':standby-brief', true);   /* la vérification d'une panne HSRP est la lecture de l'état, pas un ping */
  const rows = H.rolesOf(W, d).filter(r => !filter || ((!filter.iface || r.member.iface === filter.iface) && (filter.grp === undefined || r.member.grp === filter.grp)))
    .sort((x, y) => I.portOrder(x.member.iface, y.member.iface) || x.member.grp - y.member.grp);
  if (!rows.length) return;
  o.l('                     P indicates configured to preempt.'); o.l('                     |');
  o.l('Interface   Grp  Pri P State   Active          Standby         Virtual IP');
  rows.forEach(r => {
    const m = r.member; const c = m.cfg || {};
    const who = x => !x ? 'unknown' : (x.dev === d.id && x.iface === m.iface ? 'local' : x.ip);
    const act = r.state === 'Init' ? 'unknown' : who(r.active), sby = r.state === 'Init' ? 'unknown' : who(r.standby);
    o.l(pad(shortIf(m.iface), 12) + pad(m.grp, 5) + pad(H.prioOf(c), 4) + (c.preempt ? 'P ' : '  ') + pad(r.state, 8) + pad(act, 16) + pad(sby, 16) + (r.vip || 'unknown'));
  });
};
def('UP', 'show standby brief', 'Brief output', function (a, rest, o) { showBrief(this, o, null); }, { rt: true });
def('UP', 'show standby all brief', 'Brief output (all groups, including inactive ones)', function (a, rest, o) { showBrief(this, o, null); }, { rt: true });
def('UP', 'show standby <if> brief', 'Brief output', function (a, rest, o) { showBrief(this, o, { iface: a[0] }); }, { rt: true });
def('UP', 'show standby <if> <grp> brief', 'Brief output', function (a, rest, o) { showBrief(this, o, { iface: a[0], grp: a[1] }); }, { rt: true });
D('show standby', 'HSRP information');
/* ------------------------------------------------------------------ show standby (détaillé)
   Lignes et libellés : Cisco IOS FHRP Command Reference (« show standby ») et note technique Cisco 10583 (dépannage HSRP). */
U.av('ios-standby-timers', '« show standby » : les délais affichés (prochain hello, expiration du voisin) sont tirés de l’horloge du jeu dans les bornes réelles (hello 3 s, hold 10 s) ; ils ne pilotent pas la bascule, qui est immédiate dans le simulateur.');
const age = sec => { sec = Math.max(0, Math.floor(sec)); const d = Math.floor(sec / 86400), hh = Math.floor(sec / 3600) % 24; if (d >= 7) return Math.floor(d / 7) + 'w' + (d % 7) + 'd'; if (d) return d + 'd' + U.pad2(hh) + 'h'; return U.pad2(hh) + ':' + U.pad2(Math.floor(sec / 60) % 60) + ':' + U.pad2(sec % 60); };
const showFull = (self, o, filter) => {
  const d = self.d, W = self.W; self.env.obs('show:' + d.id + ':standby-brief', true);   /* même preuve que la forme courte */
  const rows = H.rolesOf(W, d).filter(r => (!filter.iface || r.member.iface === filter.iface) && (filter.grp === undefined || r.member.grp === filter.grp))
    .sort((x, y) => I.portOrder(x.member.iface, y.member.iface) || x.member.grp - y.member.grp);
  const ms = (tag, max) => (parseInt(U.hash8(d.id + tag + Math.floor(W.clock.elapsed)).slice(0, 6), 16) % Math.round(max * 1000) / 1000).toFixed(3);
  rows.forEach(r => {
    const m = r.member, c = m.cfg || {}, rt = (d._rt.hsrp || {})[m.iface + '#' + m.grp] || {}, init = r.state === 'Init', v = m.ver === 2 ? 2 : 1, tag = m.iface + m.grp;
    const mac = H.vmacDotted(m.grp, v), isMe = x => x && x.dev === d.id && x.iface === m.iface;
    const other = x => (init || !x ? 'unknown' : isMe(x) ? 'local' : x.ip + ', priority ' + H.prioOf(x.cfg || {}) + ' (expires in ' + (7 + +ms(tag + 'x', 3)).toFixed(3) + ' sec)');
    o.l(m.iface + ' - Group ' + m.grp + (v === 2 ? ' (version 2)' : ''));
    o.l('  State is ' + r.state + (init && !SIM.net.l3up(W, d).some(x => x.name === m.iface) ? ' (interface down)' : ''));
    o.l('    ' + (rt.changes || 0) + ' state change' + (rt.changes === 1 ? '' : 's') + ', last state change ' + (rt.changes ? age(W.clock.elapsed - (rt.since || 0)) : 'never'));
    o.l('  Virtual IP address is ' + (r.vip || 'unknown'));
    o.l('  Active virtual MAC address is ' + (init || !r.active ? 'unknown' : mac) + (r.state === 'Active' ? ' (MAC In Use)' : ' (MAC Not In Use)'));
    o.l('    Local virtual MAC address is ' + mac + ' (v' + v + ' default)');
    o.l('  Hello time 3 sec, hold time 10 sec'); if (r.state === 'Active' || r.state === 'Standby') o.l('    Next hello sent in ' + ms(tag, 2.9) + ' secs');
    o.l('  Preemption ' + (c.preempt ? 'enabled' : 'disabled'));
    o.l('  Active router is ' + other(r.active)); o.l('  Standby router is ' + other(r.standby));
    const p = H.prioOf(c); o.l('  Priority ' + p + (p === 100 ? ' (default 100)' : ' (configured ' + p + ')'));
    o.l('  Group name is "hsrp-' + shortIf(m.iface) + '-' + m.grp + '" (default)');
  });
};
def('UP', 'show standby', 'HSRP information', function (a, rest, o) { showFull(this, o, {}); }, { rt: true });
def('UP', 'show standby all', 'HSRP information (all groups, including inactive ones)', function (a, rest, o) { showFull(this, o, {}); }, { rt: true });
def('UP', 'show standby <if>', 'HSRP information', function (a, rest, o) { showFull(this, o, { iface: a[0] }); }, { rt: true });
def('UP', 'show standby <if> <grp>', 'HSRP information', function (a, rest, o) { showFull(this, o, { iface: a[0], grp: a[1] }); }, { rt: true });
['show standby delay *rest', 'show standby neighbors *rest'].forEach(sp => def('UP', sp, 'HSRP information', function (a, rest, o) { o.l(U.av('ios-standby-bare', 'Commande réelle non gérée par le simulateur. Utilise « show standby » ou « show standby brief ».'), 'w'); o.l(''); }, { rt: true }));

/* ------------------------------------------------------------------ messages HSRP émis par le moteur → console */
const flush0 = I.IosShell.prototype.flushPend;
I.IosShell.prototype.flushPend = function (res) {
  const q = this.d._rt.hsrpOut;
  if (q && q.length) {
    q.forEach(m => { const ts = new Date(m.t); this.pend.push(L('*' + E.syslogTs(ts) + '.' + String(ts.getUTCMilliseconds()).padStart(3, '0') + ': ' + m.msg, 'o')); });
    this.d._rt.hsrpOut = [];
  }
  return flush0.call(this, res);
};
})(typeof globalThis !== 'undefined' ? globalThis : window);
