/* ============================================================================
   Sécurité de couche 2 sur commutateur Cisco (chapitre 17) : DHCP snooping et Dynamic ARP Inspection (DAI).
   Règles (documentation Cisco 217055, 222274 et 225929) :
   - tous les ports sont « non approuvés » par défaut ;
   - une réponse de serveur DHCP (OFFER, ACK) reçue sur un port non approuvé est jetée ;
   - le commutateur note chaque bail vu passer (adresse MAC, adresse IP, VLAN, port) : la table des liaisons ;
   - il ajoute l'option 82 à la demande ; un relais qui ne fait pas de snooping la jette (option présente, giaddr nul) ;
   - DAI jette, sur un port non approuvé, toute trame ARP dont le couple MAC / IP n'est pas dans la table
     (ou dans une liaison statique « ip source binding »). Un hôte en adresse fixe est donc bloqué sans liaison.
   État de configuration : d.snoop { on, vlans, opt82 }, d.dai { vlans }, d.srcBind [], port.snoopTrust, port.daiTrust, d.relayTrustAll.
   État d'exécution (perdu au redémarrage, comme sur l'IOS sans agent de base) : d._rt.snoopBind, d._rt.l2cnt.
   Absent du monde sain : les tests en tête coupent court.
   ============================================================================ */
(function (g) {
'use strict';
const SIM = g.SIM, U = SIM.U, N = SIM.net;
const S = SIM.l2sec = {};
const has = (l, v) => (l || []).indexOf(v) >= 0;

S.snoopOn = (sw, v) => !!(sw.snoop && sw.snoop.on && has(sw.snoop.vlans, v));
S.daiOn = (sw, v) => !!(sw.dai && has(sw.dai.vlans, v));
S.opt82 = sw => !(sw.snoop && sw.snoop.opt82 === false);
S.any = function (W, what) {
  /* appelé à chaque saut : seule la liste des commutateurs est gardée (les équipements ne changent qu'à la construction du monde) */
  const ids = Object.keys(W.dev); const c = W._l2sec && W._l2sec.n === ids.length ? W._l2sec : (W._l2sec = { n: ids.length, sw: ids.filter(id => W.dev[id].kind === 'ios-sw') });
  return c.sw.some(id => { const d = W.dev[id]; return d && !!(what === 'snoop' ? d.snoop && d.snoop.on && (d.snoop.vlans || []).length : d.dai && (d.dai.vlans || []).length); });
};
/* confiance d'un port (un membre d'EtherChannel suit son interface Port-channel) */
S.trusted = function (sw, port, key) { const p = sw.ports[port] || {}; const po = p.chan && sw.ports['Port-channel' + p.chan.group]; return !!(p[key] || (po && po[key])); };
const U_MAC = m => String(m || '').toUpperCase().replace(/[^0-9A-F]/g, '');
S.hex = U_MAC;
S.macOf = function (d, ifn) { const i = (d.ifaces && d.ifaces[ifn]) || (d.svi && d.svi[ifn]); return U_MAC((i && i.mac) || U.mac(d.id + ifn)); };
const list = path => { const l = []; for (let n = path; n; n = n.up) l.unshift(n); return l; };   // du départ vers l'arrivée

/* ------------------------------------------------------------------ DHCP snooping */
/* demande du client vers l'arrivée e : { drop } ou { opt82 } */
S.request = function (W, e) {
  let opt82 = false;
  for (const n of list(e.path)) {
    const sw = W.dev[n.sw]; if (!S.snoopOn(sw, n.vlan) || S.trusted(sw, n.port, 'snoopTrust')) continue;
    if (opt82 && !(sw.snoop && sw.snoop.allowUntrusted)) return { drop: { sw: sw.id, port: n.port, why: 'opt82' } };
    if (S.opt82(sw) && sw.id !== e.dev) opt82 = true;
  }
  return { opt82 };
};
/* réponse du serveur (ou du relais) srv:srvIf vers le client : premier port non approuvé qui la jette, ou null */
S.offerBlocked = function (W, srv, srvIf, client, ifn) {
  const back = N.l2Endpoints(W, srv, srvIf).find(x => x.dev === client.id && x.iface === ifn); if (!back) return null;
  for (const n of list(back.path)) { const sw = W.dev[n.sw]; if (S.snoopOn(sw, n.vlan) && !S.trusted(sw, n.port, 'snoopTrust')) return { sw: sw.id, port: n.port, vlan: n.vlan, mac: S.macOf(srv, srvIf), why: 'untrusted' }; }
  return null;
};
/* offre jetée sur un port non approuvé : compteur et message du commutateur (une seule fois par essai du client) */
S.sayDrop = function (W, b) { S.count(W.dev[b.sw], b.vlan, 'dhcp'); W.log(b.sw, 'syslog', { msg: '%DHCP_SNOOPING-5-DHCP_SNOOPING_UNTRUSTED_PORT: DHCP_SNOOPING drop message on untrusted port, message type: DHCPOFFER, MAC sa: ' + b.mac.toLowerCase().replace(/(.{4})(?=.)/g, '$1.') }); };
S.learn = function (W, client, ifn, r) {
  if (!r.path || !S.any(W, 'snoop')) return; const mac = S.macOf(client, ifn);
  for (const n of list(r.path)) { const sw = W.dev[n.sw]; if (!S.snoopOn(sw, n.vlan) || S.trusted(sw, n.port, 'snoopTrust')) continue; (sw._rt.snoopBind = sw._rt.snoopBind || {})[mac + '|' + n.vlan] = { mac, ip: r.ip, vlan: n.vlan, port: n.port, end: W.clock.elapsed + (r.leaseSec || 691200) }; }
};
S.forget = function (W, client, ifn) { const mac = S.macOf(client, ifn); for (const id of Object.keys(W.dev)) { const b = W.dev[id]._rt && W.dev[id]._rt.snoopBind; if (b) Object.keys(b).forEach(k => { if (b[k].mac === mac) delete b[k]; }); } };
/* liaisons vivantes d'un commutateur (dynamiques, puis statiques) */
S.bindings = (W, sw) => { const b = sw._rt.snoopBind || {}; return Object.keys(b).map(k => b[k]).filter(x => S.snoopOn(sw, x.vlan) && x.end > W.clock.elapsed).concat((sw.srcBind || []).map(x => Object.assign({ stat: true }, x, { mac: U_MAC(x.mac) }))); };

/* ------------------------------------------------------------------ DAI */
/* une trame ARP « ip est à mac » passe-t-elle le long du chemin ? null, ou le premier port qui la jette */
S.arpDrop = function (W, path, mac, ip) {
  for (const n of list(path)) {
    const sw = W.dev[n.sw]; if (!S.daiOn(sw, n.vlan) || S.trusted(sw, n.port, 'daiTrust')) continue;
    if (!S.bindings(W, sw).some(b => b.mac === mac && b.ip === ip && b.vlan === n.vlan && b.port === n.port)) return { sw: sw.id, port: n.port, vlan: n.vlan, mac, ip };
  }
  return null;
};
/* résolution ARP de ip (portée par e) depuis node:ifn : la question ET la réponse doivent passer */
S.arpBlocked = function (W, node, ifn, e, ip) {
  const me = N.l3up(W, node).find(x => x.name === ifn); const q = S.arpDrop(W, e.path, S.macOf(node, ifn), me ? me.ip : ''); if (q) return q;
  const t = W.dev[e.dev]; const back = N.l2Endpoints(W, t, e.iface).find(x => x.dev === node.id && x.iface === ifn); return back ? S.arpDrop(W, back.path, S.macOf(t, e.iface), ip) : null;
};
/* compteurs et messages : tenus par l'horloge (79c-incidents.js), jamais par une sonde */
S.count = function (sw, vlan, key, n) { const c = sw._rt.l2cnt = sw._rt.l2cnt || {}; const v = c[vlan] = c[vlan] || { fwd: 0, dai: 0, dhcp: 0 }; v[key] += n || 1; };
})(typeof globalThis !== 'undefined' ? globalThis : window);
