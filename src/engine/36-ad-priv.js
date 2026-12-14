/* ============================================================================
   Active Directory : moindre privilège (chapitre « Le moindre privilège »).
   - délégations sur les unités d'organisation (ACE héritées, données à des groupes ou à des comptes) ;
   - quota de jonction (ms-DS-MachineAccountQuota) et conteneur par défaut des ordinateurs (redircmp) ;
   - jonction d'un poste au domaine sous l'identité d'un compte délégué ;
   - stratégies de mot de passe affinées (PSO) : cible, précédence, stratégie résultante ;
   - AdminSDHolder : un compte marqué adminCount = 1 n'hérite plus des délégations.
   Tout symptôme découle de ces états. Aucune sortie n'est écrite à l'avance.
   ============================================================================ */
(function (g) {
'use strict';
const SIM = g.SIM, AD = SIM.ad;
const lc = s => String(s == null ? '' : s).toLowerCase();
const nb = A => A.netbios.toUpperCase();
const P = AD.priv = {};

/* Droits délégables (libellés de l'assistant « Délégation de contrôle », version française à vérifier par capture) */
P.RIGHTS = {
  createComputer: 'Créer des objets Ordinateur',
  joinComputer: 'Joindre un ordinateur au domaine (réinitialiser le mot de passe, écrire le nom DNS et le SPN)',
  resetPassword: 'Réinitialiser les mots de passe utilisateur et forcer le changement de mot de passe lors de la prochaine ouverture de session',
  groupMembers: 'Modifier l’appartenance d’un groupe',
  manageUsers: 'Créer, supprimer et gérer les comptes d’utilisateurs'
};
P.rootDn = A => 'DC=' + A.domain.split('.').join(',DC=');
P.defaultComputers = A => 'CN=Computers,' + P.rootDn(A);
P.computersContainer = A => A.computersContainer || P.defaultComputers(A);
P.quota = A => (A.machineQuota === undefined ? 10 : A.machineQuota);

/* Le compte agit-il avec les pleins pouvoirs du domaine ? (Admins du domaine, Administrateurs intégrés) */
P.isDomainAdmin = function (W, A, actor) {
  const tok = AD.token(W, A.domain, actor);
  return tok.has(lc(nb(A) + '\\admins du domaine')) || tok.has('builtin\\administrateurs');
};
/* Conteneur d'un objet AD (son « ou ») et chaîne de ses parents jusqu'à la racine */
function chain(dn) { const parts = String(dn).split(','); const out = []; for (let i = 0; i < parts.length; i++) { if (/^DC=/i.test(parts[i])) break; out.push(parts.slice(i).join(',')); } return out; }
P.chain = chain;
/* ACE applicables à un conteneur (héritées des parents) pour un jeton donné */
P.aces = function (W, A, containerDn, tok) {
  const ch = chain(containerDn).map(lc);
  return (A.acl || []).filter(e => {
    const at = lc(e.ou); const i = ch.indexOf(at); if (i < 0) return false;
    if (i > 0 && e.inherit === false) return false;
    return tok.has(lc(AD.pid(A, e.who)));
  });
};
/* Le compte « actor » a-t-il le droit « right » sur un objet situé dans « containerDn » ?
   obj (facultatif) : l'objet visé ; si son héritage est coupé (noInherit, posé par AdminSDHolder avec adminCount = 1 sur un compte protégé),
   seules les ACE explicites posées sur lui comptent. Retirer le compte du groupe protégé ne rétablit PAS l'héritage. */
P.can = function (W, A, actor, right, containerDn, obj) {
  if (P.isDomainAdmin(W, A, actor)) return { ok: true, why: 'admins du domaine' };
  const tok = AD.token(W, A.domain, actor);
  if (obj && obj.noInherit) {
    const own = (obj.acl || []).some(e => e.right === right && tok.has(lc(AD.pid(A, e.who))));
    return own ? { ok: true, why: 'ACE explicite' } : { ok: false, why: 'adminsdholder' };
  }
  const hit = P.aces(W, A, containerDn, tok).find(e => e.right === right);
  return hit ? { ok: true, why: 'délégation sur ' + hit.ou + ' à ' + hit.who } : { ok: false, why: 'aucune délégation' };
};

/* ------------------------------------------------------------------ jonction au domaine
   host : identifiant du poste (en groupe de travail) ; actor/pwd : compte qui joint ; opts.ou : OU visée (-OUPath), sinon le conteneur par défaut.
   Retour : { ok, code, ou } ; codes : badcred, nodc, quota (0x216d / 8557), denied (5), exists (2224). */
P.join = function (W, hostId, domain, actor, pwd, opts) {
  opts = opts || {};
  const host = W.d(hostId);
  const dc = AD.locateDC(W, hostId, domain);
  if (!dc.ok) return { ok: false, code: 'nodc', why: dc.err };
  const A = dc.dev.win.ad; const u = AD.userOf(A, actor);
  if (!u || u.pwd !== pwd || u.enabled === false || u.locked) return { ok: false, code: 'badcred' };
  const name = opts.newName || host.name;
  const existing = AD.compOf(A, name);
  if (existing) {
    /* compte pré-créé : il faut le droit de joindre (réinitialiser le compte ordinateur) dans son OU */
    const r = P.can(W, A, actor, 'joinComputer', existing.ou, existing);
    const r2 = r.ok ? r : P.can(W, A, actor, 'createComputer', existing.ou, existing);
    if (!r2.ok && !(existing.creator && lc(existing.creator) === lc(actor))) return { ok: false, code: 'exists', ou: existing.ou };
    if (!opts.dry) { existing.enabled = true; P._bind(W, host, A); } return { ok: true, code: 'reused', ou: existing.ou };
  }
  const ou = opts.ou || P.computersContainer(A);
  const known = lc(ou) === lc(P.defaultComputers(A)) || A.ous.some(o => lc(o.dn) === lc(ou));
  if (!known) return { ok: false, code: 'noou', ou };
  const r = P.can(W, A, actor, 'createComputer', ou);
  if (!r.ok) {
    /* sans délégation de création : le droit « Ajouter des stations de travail au domaine » des utilisateurs authentifiés, limité par le quota,
       et seulement dans le conteneur par défaut (l'appelant ne peut pas choisir une autre OU sans droit de création) */
    if (opts.ou && lc(opts.ou) !== lc(P.computersContainer(A))) return { ok: false, code: 'denied', ou };
    const used = A.computers.filter(c => c.creator && lc(c.creator) === lc(actor)).length;
    if (used >= P.quota(A)) return { ok: false, code: 'quota', ou };
  }
  if (opts.dry) return { ok: true, code: 'created', ou };
  A.computers.push({ name, ou, enabled: true, creator: r.ok ? undefined : actor });
  P._bind(W, host, A);
  return { ok: true, code: 'created', ou };
};
P._bind = function (W, host, A) {
  host.win.domain = A.domain; host.win.secureChannel = true; host.win.workgroup = undefined;
  W.touch('join');
};

/* ------------------------------------------------------------------ PSO
   A.psos : [{ name, precedence, appliesTo: [noms], minPwdLen, maxPwdAgeDays, lockoutThreshold, ... }]
   Règles (Microsoft) : une PSO ne s'applique qu'aux utilisateurs et aux groupes de sécurité GLOBAUX ; une PSO liée directement à l'utilisateur
   l'emporte sur celles qui lui viennent de ses groupes ; à égalité de rang, la plus petite précédence gagne. */
P.groupOf = (A, name) => A.groups.find(x => lc(x.name) === lc(name)) || null;
P.resultantPSO = function (W, A, sam) {
  const psos = A.psos || []; if (!psos.length) return null;
  const tok = AD.token(W, A.domain, sam);
  const direct = [], viaGroup = [];
  for (const p of psos) for (const t of p.appliesTo || []) {
    if (lc(t) === lc(sam)) { direct.push(p); continue; }
    const grp = P.groupOf(A, t); if (!grp) continue;
    if (grp.scope !== 'Global') continue;                    /* lien vers un groupe de domaine local ou universel : ignoré */
    if (tok.has(lc(AD.pid(A, grp.name)))) viaGroup.push(p);
  }
  const pick = l => l.slice().sort((a, b) => a.precedence - b.precedence)[0] || null;
  return pick(direct) || pick(viaGroup);
};
/* Stratégie effective d'un compte : celle du domaine, remplacée par la PSO résultante */
P.userPolicy = function (W, A, sam) {
  const pol = AD.passwordPolicy(W, A); const pso = P.resultantPSO(W, A, sam);
  if (!pso) return Object.assign({ source: 'Default Domain Policy' }, pol);
  const out = Object.assign({}, pol, { source: pso.name });
  ['minPwdLen', 'complexity', 'maxPwdAgeDays', 'minPwdAgeDays', 'history', 'lockoutThreshold', 'lockoutDurationMin', 'lockoutWindowMin'].forEach(k => { if (pso[k] !== undefined) out[k] = pso[k]; });
  return out;
};
/* Un mot de passe est-il accepté pour ce compte ? (longueur et complexité seulement) */
P.pwdAccepted = function (W, A, sam, pwd) {
  const pol = P.userPolicy(W, A, sam); pwd = String(pwd || '');
  if (pwd.length < (pol.minPwdLen || 0)) return { ok: false, why: 'longueur', pol };
  if (pol.complexity) { const cls = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^A-Za-z0-9]/].filter(r => r.test(pwd)).length; if (cls < 3) return { ok: false, why: 'complexité', pol }; }
  return { ok: true, pol };
};

/* ------------------------------------------------------------------ étapes de scénario */
const S = SIM.steps = SIM.steps || {};
const adOf = (W, domain) => AD.byDomain(W, domain).win.ad;
S['ad.quota'] = (W, s) => { adOf(W, s.domain).machineQuota = s.value; W.touch('adquota'); };
S['ad.redircmp'] = (W, s) => { adOf(W, s.domain).computersContainer = s.dn || undefined; W.touch('redircmp'); };
S['ad.acl.add'] = (W, s) => { const A = adOf(W, s.domain); A.acl = A.acl || []; if (!A.acl.some(e => lc(e.ou) === lc(s.ou) && lc(e.who) === lc(s.who) && e.right === s.right)) A.acl.push({ ou: s.ou, who: s.who, right: s.right }); W.touch('adacl'); };
S['ad.acl.del'] = (W, s) => { const A = adOf(W, s.domain); A.acl = (A.acl || []).filter(e => !(lc(e.ou) === lc(s.ou) && (!s.who || lc(e.who) === lc(s.who)) && (!s.right || e.right === s.right))); W.touch('adacl'); };
S['ad.pso.set'] = (W, s) => { const A = adOf(W, s.domain); const p = (A.psos || []).find(x => lc(x.name) === lc(s.name)); if (!p) throw new Error('PSO inconnue ' + s.name); p[s.field] = s.value; W.touch('pso'); };
S['ad.join'] = (W, s) => { const r = P.join(W, s.dev, s.domain, s.actor, s.pwd, { ou: s.ou }); if (!r.ok) throw new Error('jonction refusée : ' + r.code); };

/* ------------------------------------------------------------------ sondes */
const PR = SIM.probes = SIM.probes || {};
/* adjoin : le compte « actor » peut-il joindre un poste neuf au domaine ? simulé sur une copie : aucun objet créé */
PR.adjoin = (W, p) => {
  const A = adOf(W, p.domain);
  const r = P.join(W, p.dev, p.domain, p.actor, p.pwd || (AD.userOf(A, p.actor) || {}).pwd, { ou: p.ou, newName: p.name, dry: true });
  return { ok: r.ok, why: r.ok ? 'jonction possible (' + r.ou + ')' : r.code + (r.ou ? ' (' + r.ou + ')' : '') };
};
/* adright : le compte a-t-il ce droit sur cet objet (ou ce conteneur) ? not: true pour « ne doit pas l'avoir » */
PR.adright = (W, p) => {
  const A = adOf(W, p.domain);
  const obj = p.user ? AD.userOf(A, p.user) : p.computer ? AD.compOf(A, p.computer) : null;
  const r = P.can(W, A, p.actor, p.right, obj ? obj.ou : p.ou, obj);
  return { ok: r.ok, why: r.why };
};
/* adace : une ACE précise existe-t-elle ? (racine : délégation donnée au bon groupe, pas à une personne) */
PR.adace = (W, p) => { const A = adOf(W, p.domain); const ok = (A.acl || []).some(e => lc(e.ou) === lc(p.ou) && lc(e.who) === lc(p.who) && e.right === p.right); return { ok, why: ok ? 'ACE présente' : 'ACE absente' }; };
/* pwdpol : stratégie résultante d'un compte ; expect : { champ: valeur } et/ou source attendue */
PR.pwdpol = (W, p) => {
  const A = adOf(W, p.domain); const pol = P.userPolicy(W, A, p.user);
  if (p.source && lc(pol.source) !== lc(p.source)) return { ok: false, why: 'stratégie appliquée : ' + pol.source };
  for (const k of Object.keys(p.expect || {})) if (pol[k] !== p.expect[k]) return { ok: false, why: k + ' = ' + pol[k] + ' (' + pol.source + ')' };
  if (p.min) for (const k of Object.keys(p.min)) if (!(pol[k] >= p.min[k])) return { ok: false, why: k + ' = ' + pol[k] + ' (' + pol.source + ')' };
  return { ok: true, why: pol.source };
};
})(typeof globalThis !== 'undefined' ? globalThis : window);
