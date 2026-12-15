/* ============================================================================
   Cisco IOS — HSRP : commandes d'interface « standby … », « show standby brief », lignes de « show running-config »
   et messages %HSRP-5-STATECHANGE. Toute sortie est calculée depuis le moteur (src/engine/43-hsrp.js).
   Non reproduits (volontairement, pour ne rien inventer) : « show standby » détaillé (minuteurs, compteurs),
   « standby version 2 », « standby … track », « standby … authentication », « standby … timers » — voir docs/LIMITES.md.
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
def('I', 'standby <byte> ip <ip>', 'Enable HSRP IPv4 and set the virtual IP address', setIp(a => a[0], a => a[1]), { rt: true });
def('I', 'standby ip <ip>', 'Enable HSRP IPv4 and set the virtual IP address', setIp(() => 0, a => a[0]), { rt: true });
def('I', 'standby <byte> priority <byte>', 'Priority level', function (a, rest, o, r) { each(this, r, i => { const c = grpCfg(i, a[0], true); if (a[1] === 100) delete c.prio; else c.prio = a[1]; clean(i, a[0]); }); }, { rt: true });
def('I', 'standby <byte> preempt', 'Overthrow lower priority Active routers', function (a, rest, o, r) { each(this, r, i => { grpCfg(i, a[0], true).preempt = true; }); }, { rt: true });

const unset = (field) => function (a, rest, o, r) { each(this, r, i => { const c = grpCfg(i, a[0], false); if (c) { delete c[field]; clean(i, a[0]); } }); };
def('I', 'no standby <byte> ip', 'Enable HSRP IPv4 and set the virtual IP address', unset('ip'), { rt: true });
def('I', 'no standby <byte> ip <ip>', 'Enable HSRP IPv4 and set the virtual IP address', unset('ip'), { rt: true });
def('I', 'no standby <byte> priority', 'Priority level', unset('prio'), { rt: true });
def('I', 'no standby <byte> priority <byte>', 'Priority level', unset('prio'), { rt: true });
def('I', 'no standby <byte> preempt', 'Overthrow lower priority Active routers', unset('preempt'), { rt: true });
def('I', 'no standby <byte>', 'group number', function (a, rest, o, r) { each(this, r, i => { if (i.hsrp) { delete i.hsrp[a[0]]; clean(i, a[0]); } }); }, { rt: true });
D('standby', 'HSRP interface configuration commands'); D('no standby', 'HSRP interface configuration commands');

/* lignes de « show running-config » (après l'adresse de l'interface) */
I.rcIfHooks = I.rcIfHooks || [];
I.rcIfHooks.push(function (i) {
  const out = []; const hs = i.hsrp || {};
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
def('UP', 'show standby brief', 'Brief output', function (a, rest, o) {
  const d = this.d, W = this.W; this.env.obs('show:' + d.id + ':standby-brief', true);   /* la vérification d'une panne HSRP est la lecture de l'état, pas un ping */
  const rows = H.rolesOf(W, d).sort((x, y) => I.portOrder(x.member.iface, y.member.iface) || x.member.grp - y.member.grp);
  if (!rows.length) return;
  o.l('                     P indicates configured to preempt.'); o.l('                     |');
  o.l('Interface   Grp  Pri P State   Active          Standby         Virtual IP');
  rows.forEach(r => {
    const m = r.member; const c = m.cfg || {};
    const who = x => !x ? 'unknown' : (x.dev === d.id && x.iface === m.iface ? 'local' : x.ip);
    const act = r.state === 'Init' ? 'unknown' : who(r.active), sby = r.state === 'Init' ? 'unknown' : who(r.standby);
    o.l(pad(shortIf(m.iface), 12) + pad(m.grp, 5) + pad(H.prioOf(c), 4) + (c.preempt ? 'P ' : '  ') + pad(r.state, 8) + pad(act, 16) + pad(sby, 16) + (r.vip || 'unknown'));
  });
}, { rt: true });
D('show standby', 'HSRP information');
def('UP', 'show standby', 'HSRP information', function (a, rest, o) { o.l(U.av('ios-standby-bare', 'Commande réelle non gérée par le simulateur : show standby (sortie détaillée). Utilise « show standby brief ».'), 'w'); o.l(''); }, { rt: true });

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
