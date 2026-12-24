/* ============================================================================
   Cisco IOS — DHCP snooping et Dynamic ARP Inspection (chapitre 17). Règles : src/engine/44-l2sec.js.
   Sorties : documentation Cisco 217055 (snooping) et 222274 (DAI), relevées sur Catalyst ; l'image du lab est plus ancienne,
   les écarts éventuels sont dans docs/A-VERIFIER.md (clés l2sec-*).
   Non gérés (signalés comme tels) : ip dhcp snooping database, ip arp inspection filter / validate / limit / log-buffer, arp access-list, ip verify source.
   ============================================================================ */
(function (g) {
'use strict';
const SIM = g.SIM, U = SIM.U, S = SIM.l2sec, L2 = SIM.l2;
const E = SIM.emu, I = E.ios, H = I.l2h; const def = I.def, D = I.D; const pad = E.padR, padl = E.padL;
const SW = { sw: true };
U.av('l2sec-show-snoop', '« show ip dhcp snooping » et « … binding » : textes de la documentation Cisco 217055 / 222274 (Catalyst récents) ; ordre des lignes et ligne « circuit-id » sur un 2960 en IOS 15.0 à comparer à une capture.');
U.av('l2sec-show-dai', '« show ip arp inspection », « … interfaces » et « … statistics » : tableaux de la documentation Cisco 222274 ; largeur des colonnes à comparer à une capture. Tous les compteurs du tableau (DHCP Permits, ACL Permits, Probe Permits…) ne sont pas affichés.');
U.av('l2sec-syslog', 'Messages %DHCP_SNOOPING-5-DHCP_SNOOPING_UNTRUSTED_PORT et %SW_DAI-4-DHCP_SNOOPING_DENY : texte de la documentation Cisco ; suite du message snooping (message type, MAC sa) reconstituée.');
U.av('l2sec-srcbind', '« ip source binding MAC vlan N IP interface X » : syntaxe de la documentation Cisco ; position de la ligne dans le running-config reconstituée.');

const INVALID = o => { o.l("% Invalid input detected at '^' marker."); o.l(''); };
const mac12 = m => String(m).toUpperCase().replace(/[^0-9A-F]/g, ''); const colon = m => mac12(m).match(/../g).join(':'); const dot = m => mac12(m).toLowerCase().match(/..../g).join('.');
const vtxt = l => (l && l.length ? I.vlanText(l.slice().sort((a, b) => a - b)) : 'none');
const isPhys = (s, o) => { const r = I.curIfs(s); if (!r.length || r.some(x => x.kind !== 'port')) { INVALID(o); return null; } return r; };
const listCmd = (spec, help, key, field) => {
  const get = d => (d[key] = d[key] || {});
  def('C', spec + ' <vlanlist>', help, function (a, rest, o, r) { const l = I.vlanList(a[0]); if (!l) return INVALID(o); const c = get(this.d); c[field] = [...new Set((c[field] || []).concat(l))].sort((x, y) => x - y); this.mut(r, key); }, SW);
  def('C', 'no ' + spec + ' <vlanlist>', help, function (a, rest, o, r) { const l = I.vlanList(a[0]); if (!l) return INVALID(o); const c = get(this.d); c[field] = (c[field] || []).filter(v => l.indexOf(v) < 0); this.mut(r, key); }, SW);
};
/* ------------------------------------------------------------------ configuration globale */
def('C', 'ip dhcp snooping', 'DHCP Snooping', function (a, rest, o, r) { (this.d.snoop = this.d.snoop || {}).on = true; this.mut(r, 'snoop'); }, SW);
def('C', 'no ip dhcp snooping', 'DHCP Snooping', function (a, rest, o, r) { if (this.d.snoop) this.d.snoop.on = false; this.mut(r, 'snoop'); }, SW);
listCmd('ip dhcp snooping vlan', 'DHCP Snooping vlan', 'snoop', 'vlans');
def('C', 'ip dhcp snooping information option', 'DHCP Snooping information option', function (a, rest, o, r) { delete (this.d.snoop = this.d.snoop || {}).opt82; this.mut(r, 'snoop'); }, SW);
def('C', 'no ip dhcp snooping information option', 'DHCP Snooping information option', function (a, rest, o, r) { (this.d.snoop = this.d.snoop || {}).opt82 = false; this.mut(r, 'snoop'); }, SW);
def('C', 'ip dhcp snooping information option allow-untrusted', 'DHCP Snooping information option allow-untrusted', function (a, rest, o, r) { (this.d.snoop = this.d.snoop || {}).allowUntrusted = true; this.mut(r, 'snoop'); }, SW);
def('C', 'no ip dhcp snooping information option allow-untrusted', 'DHCP Snooping information option allow-untrusted', function (a, rest, o, r) { if (this.d.snoop) delete this.d.snoop.allowUntrusted; this.mut(r, 'snoop'); }, SW);
listCmd('ip arp inspection vlan', 'Enable/Disable ARP Inspection on vlans', 'dai', 'vlans');
const srcBind = add => function (a, rest, o, r) {
  const d = this.d; const ref = I.ifRef(d, a[3], false); if (!ref || ref.kind !== 'port') return INVALID(o); const mac = mac12(a[0]); d.srcBind = d.srcBind || [];
  d.srcBind = d.srcBind.filter(x => !(x.mac === mac && x.vlan === a[1] && (add || x.ip === a[2]))); if (add) d.srcBind.push({ mac, vlan: a[1], ip: a[2], port: ref.name }); this.mut(r, 'srcbind');
};
def('C', 'ip source binding <mac> vlan <vlan> <ip> interface <if>', 'IP source binding', srcBind(true), SW);
def('C', 'no ip source binding <mac> vlan <vlan> <ip> interface <if>', 'IP source binding', srcBind(false), SW);
def('C', 'ip dhcp relay information trust-all', 'Received DHCP packets may contain relay info option with zero giaddr', function (a, rest, o, r) { this.d.relayTrustAll = true; this.mut(r, 'relay'); });
def('C', 'no ip dhcp relay information trust-all', 'Received DHCP packets may contain relay info option with zero giaddr', function (a, rest, o, r) { delete this.d.relayTrustAll; this.mut(r, 'relay'); });
D('ip dhcp snooping', 'DHCP Snooping'); D('ip dhcp snooping information', 'DHCP Snooping information'); D('ip arp', 'IP ARP global configuration'); D('ip arp inspection', 'Arp Inspection configuration'); D('ip source', 'IP source'); D('ip dhcp relay', 'DHCP relay agent parameters'); D('ip dhcp relay information', 'Relay agent information option');
/* ------------------------------------------------------------------ interface */
const flag = (spec, help, key) => {
  def('I', spec, help, function (a, rest, o, r) { const l = isPhys(this, o); if (!l) return; l.forEach(x => { x.obj[key] = true; }); this.mut(r, key); }, SW);
  def('I', 'no ' + spec, help, function (a, rest, o, r) { const l = isPhys(this, o); if (!l) return; l.forEach(x => { delete x.obj[key]; }); this.mut(r, key); }, SW);
};
flag('ip dhcp snooping trust', 'DHCP Snooping trust config', 'snoopTrust'); flag('ip arp inspection trust', 'Configure Trust state', 'daiTrust');
def('I', 'ip dhcp snooping limit rate <num>', 'DHCP Snooping limit', function (a, rest, o, r) { const l = isPhys(this, o); if (!l) return; l.forEach(x => { x.obj.snoopRate = a[0]; }); this.mut(r, 'snoop'); }, SW);
def('I', 'no ip dhcp snooping limit rate', 'DHCP Snooping limit', function (a, rest, o, r) { const l = isPhys(this, o); if (!l) return; l.forEach(x => { delete x.obj.snoopRate; }); this.mut(r, 'snoop'); }, SW);
D('ip dhcp snooping limit', 'DHCP Snooping limit');
/* même effet que trust-all, pour un seul VLAN de la passerelle */
[true, false].forEach(on => def('I', (on ? '' : 'no ') + 'ip dhcp relay information trusted', 'Received DHCP packet may contain relay info option with zero giaddr', function (a, rest, o, r) { I.curIfs(this).forEach(x => { if (on) x.obj.relayTrusted = true; else delete x.obj.relayTrusted; }); this.mut(r, 'relay'); }));

/* ------------------------------------------------------------------ running-config */
I.l2secGlobal = function (v) {
  const out = []; const s = v.snoop || {};
  if (s.vlans && s.vlans.length) out.push('ip dhcp snooping vlan ' + vtxt(s.vlans)); if (s.opt82 === false) out.push('no ip dhcp snooping information option'); if (s.allowUntrusted) out.push('ip dhcp snooping information option allow-untrusted'); if (s.on) out.push('ip dhcp snooping');
  if (v.dai && (v.dai.vlans || []).length) out.push('ip arp inspection vlan ' + vtxt(v.dai.vlans)); (v.srcBind || []).forEach(b => out.push('ip source binding ' + colon(b.mac) + ' vlan ' + b.vlan + ' ' + b.ip + ' interface ' + I.shortIf(b.port)));
  if (v.relayTrustAll) out.push('ip dhcp relay information trust-all'); return out;
};
const ifLines0 = H.ifLines;
H.ifLines = (p, n) => ifLines0(p, n).concat(p.daiTrust ? [' ip arp inspection trust'] : [], p.snoopRate ? [' ip dhcp snooping limit rate ' + p.snoopRate] : [], p.snoopTrust ? [' ip dhcp snooping trust'] : []);

/* ------------------------------------------------------------------ show */
const portsShown = d => I.portNames(d).filter(n => d.ports[n].snoopTrust || d.ports[n].snoopRate);
def('UP', 'show ip dhcp snooping', 'DHCP snooping', function (a, rest, o) {
  const d = this.d, s = d.snoop || {}; const v = vtxt(s.vlans); const active = s.on ? vtxt((s.vlans || []).filter(x => d.vlans && d.vlans[x])) : 'none';
  o.l('Switch DHCP snooping is ' + (s.on ? 'enabled' : 'disabled')); o.l('Switch DHCP gleaning is disabled'); o.l('DHCP snooping is configured on following VLANs:'); o.l(v); o.l('DHCP snooping is operational on following VLANs:'); o.l(active); o.l('DHCP snooping is configured on the following L3 Interfaces:'); o.l('');
  o.l('Insertion of option 82 is ' + (S.opt82(d) ? 'enabled' : 'disabled')); if (S.opt82(d)) { o.l('   circuit-id default format: vlan-mod-port'); o.l('   remote-id: ' + dot(U.mac(d.id + 'base')) + ' (MAC)'); }
  o.l('Option 82 on untrusted port is ' + (s.allowUntrusted ? '' : 'not ') + 'allowed'); o.l('Verification of hwaddr field is enabled'); o.l('Verification of giaddr field is enabled'); o.l('DHCP snooping trust/rate is configured on the following Interfaces:'); o.l('');
  o.l('Interface                  Trusted    Allow option    Rate limit (pps)'); o.l('-----------------------    -------    ------------    ----------------');
  portsShown(d).forEach(n => { const p = d.ports[n]; o.l(pad(n, 27) + pad(p.snoopTrust ? 'yes' : 'no', 11) + pad(p.snoopTrust ? 'yes' : 'no', 16) + (p.snoopRate || 'unlimited')); }); o.l('');
}, SW);
def('UP', 'show ip dhcp snooping binding', 'DHCP snooping bindings', function (a, rest, o) {
  const d = this.d; const now = this.W.clock.elapsed; const l = S.bindings(this.W, d).sort((x, y) => x.vlan - y.vlan || (x.mac < y.mac ? -1 : 1)).filter(b => !b.stat);
  o.l('MacAddress          IpAddress        Lease(sec)  Type           VLAN  Interface'); o.l('------------------  ---------------  ----------  -------------  ----  --------------------');
  l.forEach(b => o.l(pad(colon(b.mac), 20) + pad(b.ip, 17) + pad(String(Math.round(b.end - now)), 12) + pad('dhcp-snooping', 15) + pad(String(b.vlan), 6) + b.port)); o.l('Total number of bindings: ' + l.length); o.l('');
  this.env.obs('snoopbind:' + d.id, l.length > 0);
}, SW);
def('UP', 'show ip source binding', 'IP source binding', function (a, rest, o) {
  const d = this.d; const now = this.W.clock.elapsed; const l = S.bindings(this.W, d);
  o.l('MacAddress          IpAddress        Lease(sec)  Type           VLAN  Interface'); o.l('------------------  ---------------  ----------  -------------  ----  --------------------');
  l.forEach(b => o.l(pad(colon(b.mac), 20) + pad(b.ip, 17) + pad(b.stat ? 'infinite' : String(Math.round(b.end - now)), 12) + pad(b.stat ? 'static' : 'dhcp-snooping', 15) + pad(String(b.vlan), 6) + b.port)); o.l('Total number of bindings: ' + l.length); o.l('');
}, SW);
const daiShow = function (s, o, only) {
  const d = s.d; const vl = (only ? [only] : ((d.dai && d.dai.vlans) || [])); const on = v => S.daiOn(d, v); const cnt = v => ((d._rt.l2cnt || {})[v] || { fwd: 0, dai: 0 });
  o.l(''); o.l('Source Mac Validation      : Disabled'); o.l('Destination Mac Validation : Disabled'); o.l('IP Address Validation      : Disabled'); o.l('');
  o.l(' Vlan     Configuration    Operation   ACL Match          Static ACL'); o.l(' ----     -------------    ---------   ---------          ----------'); vl.forEach(v => o.l(' ' + padl(String(v), 4) + '     ' + pad(on(v) ? 'Enabled' : 'Disabled', 17) + (on(v) && d.vlans && d.vlans[v] ? 'Active' : 'Inactive'))); o.l('');
  o.l(' Vlan     ACL Logging      DHCP Logging      Probe Logging'); o.l(' ----     -----------      ------------      -------------'); vl.forEach(v => o.l(' ' + padl(String(v), 4) + '     ' + pad('Deny', 17) + pad('Deny', 18) + 'Off')); o.l('');
  daiStat(d, o, vl, cnt);
};
const daiStat = (d, o, vl, cnt) => { o.l(' Vlan      Forwarded        Dropped     DHCP Drops      ACL Drops'); o.l(' ----      ---------        -------     ----------      ---------'); vl.forEach(v => { const c = cnt(v); o.l(' ' + padl(String(v), 4) + padl(String(c.fwd), 15) + padl(String(c.dai), 15) + padl(String(c.dai), 15) + padl('0', 15)); }); o.l(''); };
def('UP', 'show ip arp inspection', 'ARP Inspection', function (a, rest, o) { daiShow(this, o); }, SW);
def('UP', 'show ip arp inspection vlan <vlan>', 'Selected vlan range', function (a, rest, o) { daiShow(this, o, a[0]); }, SW);
def('UP', 'show ip arp inspection statistics', 'ARP Inspection statistics', function (a, rest, o) { const d = this.d; o.l(''); daiStat(d, o, (d.dai && d.dai.vlans) || [], v => ((d._rt.l2cnt || {})[v] || { fwd: 0, dai: 0 })); }, SW);
def('UP', 'show ip arp inspection interfaces', 'ARP Inspection interface status', function (a, rest, o) {
  const d = this.d; o.l(''); o.l(' Interface        Trust State     Rate (pps)    Burst Interval'); o.l(' ---------------  -----------     ----------    --------------');
  I.portNames(d).forEach(n => { const t = d.ports[n].daiTrust; o.l(' ' + pad(I.shortIf(n), 17) + pad(t ? 'Trusted' : 'Untrusted', 16) + padl(t ? 'None' : '15', 10) + padl(t ? 'N/A' : '1', 18)); }); o.l('');
}, SW);
D('show ip dhcp', 'Show items in the DHCP database'); D('show ip source', 'IP source'); D('show ip arp', 'IP ARP table');
})(typeof globalThis !== 'undefined' ? globalThis : window);
