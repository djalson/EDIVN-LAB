/* ============================================================================
   HSRP — sondes de validation des pannes et étape d'injection « redémarrage ».
   Les sondes lisent l'état DÉRIVÉ du moteur (src/engine/43-hsrp.js) : jamais d'état figé par un scénario.
   ============================================================================ */
(function (g) {
'use strict';
const SIM = g.SIM, N = SIM.net;
const P = SIM.probes = SIM.probes || {};
const S = SIM.steps = SIM.steps || {};
const H = SIM.hsrp;

/* rôle HSRP de (dev, iface, grp) : Active par défaut */
P.hsrprole = (W, p) => {
  const r = H.role(W, p.dev, p.iface, p.grp); const want = p.state || 'Active';
  return { ok: !!r && r.state === want, why: r ? r.state : 'groupe ' + p.grp + ' non configuré' };
};
/* `better` a une priorité HSRP strictement plus forte que `than` dans le groupe `grp` (même nom d'interface) */
P.hsrpprio = (W, p) => {
  const c = d => { const i = W.d(d).ifaces[p.iface]; return i && i.hsrp && i.hsrp[p.grp]; };
  const a = c(p.better), b = c(p.than);
  if (!a || !b) return { ok: false, why: 'groupe ' + p.grp + ' absent' };
  const pa = H.prioOf(a), pb = H.prioOf(b);
  return { ok: pa > pb, why: p.better + ' ' + pa + ' / ' + p.than + ' ' + pb };
};
/* Test de bascule : si `down` tombait maintenant, `from` joindrait-il encore `to` ? (hypothèse sans effet sur le monde) */
P.failover = (W, p) => {
  const r = H.whatIf(W, p.down, () => N.ping(W, p.from, p.to));
  return { ok: r.ok, why: r.ok ? 'bascule OK' : 'sans ' + p.down + ' : ' + N.describeFail(r.trace) };
};

/* Redémarrage d'un routeur (coupure puis remise sous tension) : l'élection HSRP voit les deux changements. */
S['hsrp.reload'] = (W, s) => {
  const d = W.d(s.dev); d.phys = d.phys || {};
  d.phys.on = false; W.touch('hsrp.reload');
  d.phys.on = true; W.touch('hsrp.reload');
};
})(typeof globalThis !== 'undefined' ? globalThis : window);
