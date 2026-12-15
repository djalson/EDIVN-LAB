/* ============================================================================
   HSRP (version 1) — redondance de passerelle. Calcul DÉRIVÉ de la configuration et de l'état du câblage.

   Modèle de configuration (routeurs ios-rt, sur l'interface ou la sous-interface) :
     i.hsrp = { '<groupe>': { ip?: 'a.b.c.d', prio?: 0..255 (100 par défaut), preempt?: bool } }

   Calcul :
     • un membre est une (interface, groupe) d'un routeur alimenté dont l'interface est active et adressée ;
     • deux membres appartiennent au même groupe s'ils portent le même numéro et se voient dans le même domaine de diffusion ;
     • l'adresse virtuelle est celle configurée (un membre sans « standby N ip » l'apprend des autres) ;
     • élection : le routeur Active reste Active tant qu'il est présent, sauf si un autre membre a « preempt » et une
       priorité plus forte (à égalité : la plus haute adresse réelle). Sans Active précédent, la plus forte priorité l'emporte.
       Le Standby est le meilleur des autres membres ; les autres sont en Listen ;
     • le routeur Active répond à l'ARP de l'adresse virtuelle avec l'adresse MAC virtuelle 0000.0c07.acXX (XX = groupe).
   L'élection garde la mémoire du routeur Active (d._rt.hsrp) : c'est ce qui rend « preempt » observable.

   Écarts assumés (voir docs/LIMITES.md) : bascule instantanée (pas de minuteurs hello / hold rejoués), pas d'états
   intermédiaires Speak, pas de suivi d'interface (track), pas d'authentification, pas de HSRP version 2, HSRP sur
   routeur uniquement (pas sur les SVI d'un commutateur de niveau 3).
   ============================================================================ */
(function (g) {
'use strict';
const SIM = g.SIM, U = SIM.U, N = SIM.net;
const H = SIM.hsrp = {};

U.av('hsrp-show-brief', 'Mise en page de « show standby brief » (ligne « P indicates configured to preempt. », colonnes Interface / Grp / Pri / P / State / Active / Standby / Virtual IP, mots local et unknown) : reconstituée de mémoire pour IOS 15.x (2911), à comparer à la capture D1.');
U.av('hsrp-syslog', 'Message %HSRP-5-STATECHANGE (« <interface> Grp <n> state <ancien> -> <nouveau> ») : formulation reconstituée de mémoire ; le simulateur ne montre pas les états intermédiaires Listen / Speak. À comparer à la capture D3.');
U.av('hsrp-runcfg', 'Place des lignes « standby » dans « show running-config » (après l’adresse IP de l’interface) et absence de « standby version 1 » : à comparer à une capture.');
U.av('hsrp-novip', 'Groupe sans adresse virtuelle connue (aucun membre n’a « standby N ip ») : le simulateur le laisse en Init ; comportement exact d’IOS à confirmer.');

const DEF_PRIO = 100;
H.prioOf = c => (c && c.prio !== undefined ? c.prio : DEF_PRIO);
H.vmac = grp => '00-00-0C-07-AC-' + (grp & 255).toString(16).toUpperCase().padStart(2, '0');
H.vmacDotted = grp => '0000.0c07.ac' + (grp & 255).toString(16).padStart(2, '0');
const better = (a, b) => (H.prioOf(a.cfg) - H.prioOf(b.cfg)) || (U.ip2n(a.ip) - U.ip2n(b.ip));   // > 0 : a l'emporte sur b
const mkey = m => m.dev + '|' + m.iface + '|' + m.grp;
const rtKey = (iface, grp) => iface + '#' + grp;

/* Interfaces configurées pour HSRP sur un appareil : [{iface, grp, cfg}] */
H.configured = function (d) {
  const out = [];
  if (!d || d.kind !== 'ios-rt') return out;
  for (const n of Object.keys(d.ifaces || {})) {
    const hs = d.ifaces[n].hsrp; if (!hs) continue;
    for (const k of Object.keys(hs)) out.push({ iface: n, grp: +k, cfg: hs[k] });
  }
  return out;
};

/* Calcul pur (aucun effet de bord) : prev = rôles précédents {mkey: 'Active'|…} */
function compute(W, prevOf) {
  const members = [];
  const byDev = {};
  for (const id of Object.keys(W.dev)) {
    const d = W.dev[id]; const conf = H.configured(d); if (!conf.length) continue;
    byDev[id] = conf;
    if (!N.powered(d)) continue;
    const up = N.l3up(W, d);
    for (const c of conf) {
      const l = up.find(x => x.name === c.iface); if (!l) continue;
      members.push({ dev: id, iface: c.iface, grp: c.grp, cfg: c.cfg, ip: l.ip, mask: l.mask });
    }
  }
  /* regroupement : même numéro de groupe et même domaine de diffusion */
  const parent = members.map((m, i) => i);
  const find = i => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  members.forEach((m, i) => {
    const ends = N.l2Endpoints(W, W.dev[m.dev], m.iface);
    const seen = new Set(ends.map(e => e.dev + '|' + e.iface));
    members.forEach((o, j) => { if (j > i && o.grp === m.grp && seen.has(o.dev + '|' + o.iface)) parent[find(j)] = find(i); });
  });
  const clusters = {};
  members.forEach((m, i) => { (clusters[find(i)] = clusters[find(i)] || []).push(m); });
  const roles = {};          // mkey → { state, active: membre|null, standby: membre|null, vip, member }
  const vips = {};           // dev|iface → [{ vip, grp }] (seul l'Active répond)
  Object.keys(clusters).forEach(k => {
    const ms = clusters[k];
    const withVip = ms.filter(m => m.cfg.ip);
    const vip = withVip.length ? withVip.slice().sort(better).reverse()[0].cfg.ip : null;
    if (!vip) { ms.forEach(m => { roles[mkey(m)] = { state: 'Init', active: null, standby: null, vip: null, member: m }; }); return; }
    const ranked = ms.slice().sort((a, b) => better(b, a));
    const prevActs = ms.filter(m => prevOf(m) === 'Active').sort((a, b) => better(b, a));
    let act;
    if (prevActs.length) {
      act = prevActs[0];
      const challenger = ranked.find(m => m !== act && m.cfg.preempt && better(m, act) > 0);
      if (challenger) act = challenger;
    } else act = ranked[0];
    const sby = ranked.find(m => m !== act) || null;
    ms.forEach(m => {
      const state = m === act ? 'Active' : m === sby ? 'Standby' : 'Listen';
      roles[mkey(m)] = { state, active: act, standby: sby, vip, member: m };
    });
    const vk = act.dev + '|' + act.iface; (vips[vk] = vips[vk] || []).push({ vip, grp: act.grp });
  });
  /* membres configurés mais inactifs (interface coupée, appareil éteint) */
  Object.keys(byDev).forEach(id => byDev[id].forEach(c => {
    const k = id + '|' + c.iface + '|' + c.grp;
    if (!roles[k]) roles[k] = { state: 'Init', active: null, standby: null, vip: c.cfg.ip || null, member: { dev: id, iface: c.iface, grp: c.grp, cfg: c.cfg, ip: null } };
  }));
  return { roles, vips, devs: byDev };
}

/* ------------------------------------------------------------------ état mis en cache + journalisation */
H.emit = function (W, devId, msg) {
  W.log(devId, 'syslog', { msg, sev: 5 });
  const d = W.dev[devId]; (d._rt.hsrpOut = d._rt.hsrpOut || []).push({ msg, t: W.nowOf(devId).getTime() });
};
const prevFromRt = W => m => { const d = W.dev[m.dev]; const r = d && d._rt && d._rt.hsrp && d._rt.hsrp[rtKey(m.iface, m.grp)]; return r ? r.state : null; };

H.state = function (W) {
  if (W._hsrpHypo) return W._hsrpHypo;
  if (W._hsrp && W._hsrp.ver === W.ver) return W._hsrp;
  if (W._hsrpBusy) return W._hsrp || { ver: -1, roles: {}, vips: {}, devs: {} };
  W._hsrpBusy = true;
  try {
    const st = compute(W, prevFromRt(W));
    st.ver = W.ver;
    /* mémoire des rôles (sur l'appareil, sauvegardée avec le monde) et journal des changements */
    const first = !W._hsrp;
    Object.keys(st.roles).forEach(k => {
      const r = st.roles[k]; const m = r.member; const d = W.dev[m.dev];
      d._rt.hsrp = d._rt.hsrp || {};
      const rk = rtKey(m.iface, m.grp); const old = d._rt.hsrp[rk];
      if (!old) { d._rt.hsrp[rk] = { state: r.state, since: W.clock.elapsed - (first ? 3600 * 26 : 0), changes: r.state === 'Init' ? 0 : 1 }; return; }
      if (old.state === r.state) return;
      d._rt.hsrp[rk] = { state: r.state, since: W.clock.elapsed, changes: (old.changes || 0) + 1 };
      if (N.powered(d)) H.emit(W, m.dev, '%HSRP-5-STATECHANGE: ' + m.iface + ' Grp ' + m.grp + ' state ' + old.state + ' -> ' + r.state);
    });
    W._hsrp = st;
    return st;
  } finally { W._hsrpBusy = false; }
};

/* Calcul « et si cet appareil tombait ? » : sans effet sur le monde, ni sur la mémoire des rôles, ni sur les journaux.
   fn est appelée pendant que l'hypothèse est en place ; son résultat est renvoyé. */
H.whatIf = function (W, downId, fn) {
  const d = W.d(downId); const had = Object.prototype.hasOwnProperty.call(d, 'phys'); const ph = d.phys; const saved = W._hsrpHypo;
  H.state(W);                                              // rôles courants à jour avant l'hypothèse
  d.phys = Object.assign({}, ph || {}, { on: false });
  try {
    W._hsrpHypo = null;
    const st = compute(W, prevFromRt(W)); st.ver = -1; W._hsrpHypo = st;
    return fn();
  } finally { if (had) d.phys = ph; else delete d.phys; W._hsrpHypo = saved; }
};

/* ------------------------------------------------------------------ vues utilisées par le moteur réseau et la console */
/* L'appareil est-il Active pour l'adresse virtuelle `ip` (sur l'interface `iface` si elle est donnée) ? → {name, vip, mac} | null */
H.answers = function (W, d, iface, ip) {
  if (!d || d.kind !== 'ios-rt') return null;
  const st = H.state(W); if (!st.devs[d.id]) return null;
  for (const k of Object.keys(st.vips)) {
    const bar = k.indexOf('|'); if (k.slice(0, bar) !== d.id) continue;
    const ifn = k.slice(bar + 1); if (iface && ifn !== iface) continue;
    const v = st.vips[k].find(x => x.vip === ip); if (v) return { name: ifn, ip, vip: true, mac: H.vmac(v.grp) };
  }
  return null;
};
H.ownsVip = (W, d, ip) => H.answers(W, d, null, ip);
H.role = function (W, devId, iface, grp) { return H.state(W).roles[devId + '|' + iface + '|' + grp] || null; };
H.rolesOf = function (W, d) {
  const st = H.state(W); return H.configured(d).map(c => st.roles[d.id + '|' + c.iface + '|' + c.grp]).filter(Boolean);
};

/* Surveillance des changements : le calcul est relancé à chaque mutation pour que l'élection garde son historique. */
H.attach = function (W) {
  if (W._hsrpAttached) return; W._hsrpAttached = true;
  H.state(W);
  W.onChange(() => { H.state(W); });
};
})(typeof globalThis !== 'undefined' ? globalThis : window);
