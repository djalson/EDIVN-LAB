/* ============================================================================
   Active Directory : moindre privilège (chapitre 13).
   - ms-DS-MachineAccountQuota : nombre de comptes ordinateur qu'un utilisateur SANS droit délégué peut créer (10 par défaut).
   - Conteneur par défaut des ordinateurs (redircmp) : là où une jonction crée le compte d'un poste neuf (CN=Computers par défaut).
   - Délégation sur une OU (A.aces) : seul le droit « créer des objets ordinateur » est modélisé (dsacls … /G groupe:CC;computer).
   - Stratégies de mot de passe affinées (PSO, A.psos) : la PSO résultante d'un utilisateur et la stratégie effective qui en découle.
   Le monde sain ne porte aucun de ces champs : les valeurs par défaut s'appliquent et rien ne change pour les chapitres 1 à 11.
   ============================================================================ */
(function (g) {
'use strict';
const SIM = g.SIM, AD = SIM.ad;
const PR = SIM.adPriv = {};
const lc = s => String(s == null ? '' : s).toLowerCase();

PR.DEFAULT_QUOTA = 10;
PR.root = A => 'DC=' + A.domain.split('.').join(',DC=');
PR.quota = A => (typeof A.machineQuota === 'number' ? A.machineQuota : PR.DEFAULT_QUOTA);
PR.computersContainer = A => A.computersContainer || ('CN=Computers,' + PR.root(A));
/* conteneurs où l'on peut créer un objet : les OU de l'annuaire et les deux conteneurs par défaut */
PR.containerExists = (A, dn) => lc(dn) === lc('CN=Computers,' + PR.root(A)) || lc(dn) === lc('CN=Users,' + PR.root(A)) || A.ous.some(o => lc(o.dn) === lc(dn));
PR.aces = A => A.aces || [];
/* un principal nommé dans une ACE (« GG_IT_Support_2 » ou « TOULOUSE\GG_IT_Support_2 ») → identifiant de jeton */
PR.pidOf = (A, who) => AD.pid(A, who);
/* les ACE s'héritent vers les OU enfants (assistant de délégation : « cet objet et tous les objets descendants ») */
const isAncestorOrSelf = (anc, dn) => lc(dn) === lc(anc) || lc(dn).endsWith(',' + lc(anc));
PR.isAdmin = (A, tok) => tok.has(lc(A.netbios) + '\\admins du domaine') || tok.has('builtin\\administrateurs');
PR.hasRight = function (W, A, sam, dn, right) {
  const tok = AD.token(W, A.domain, sam, { A });
  if (PR.isAdmin(A, tok)) return true;
  return PR.aces(A).some(a => a.right === right && isAncestorOrSelf(a.dn, dn) && tok.has(lc(PR.pidOf(A, a.who))));
};
/* comptes ordinateur créés grâce au quota (ms-DS-CreatorSID) */
PR.createdByQuota = (A, sam) => A.computers.filter(c => c.creator && lc(c.creator) === lc(sam)).length;
/* Création d'un compte ordinateur par `sam` dans `dn` (défaut : conteneur par défaut des ordinateurs).
   → { ok, via: 'admin'|'delegation'|'quota', dn } ou { ok:false, code: 'nouser'|'nocontainer'|'quota' } */
PR.canCreateComputer = function (W, A, sam, dn) {
  dn = dn || PR.computersContainer(A);
  const u = AD.userOf(A, sam); if (!u || u.enabled === false) return { ok: false, code: 'nouser', dn };
  if (!PR.containerExists(A, dn)) return { ok: false, code: 'nocontainer', dn };
  const tok = AD.token(W, A.domain, sam, { A });
  if (PR.isAdmin(A, tok)) return { ok: true, via: 'admin', dn };
  if (PR.hasRight(W, A, sam, dn, 'createComputer')) return { ok: true, via: 'delegation', dn };
  if (PR.createdByQuota(A, sam) < PR.quota(A)) return { ok: true, via: 'quota', dn };
  return { ok: false, code: 'quota', dn };
};
/* jonction d'un poste neuf (pas de compte pré-créé) : le compte est créé dans le conteneur par défaut des ordinateurs */
PR.canJoin = (W, A, sam) => PR.canCreateComputer(W, A, sam, PR.computersContainer(A));
PR.createComputer = function (W, A, sam, name, dn) {
  const r = PR.canCreateComputer(W, A, sam, dn); if (!r.ok) return r;
  if (AD.compOf(A, name)) return { ok: false, code: 'exists', dn: r.dn };
  const c = { name, ou: r.dn, enabled: true }; if (r.via === 'quota') c.creator = AD.userOf(A, sam).sam;
  A.computers.push(c); W.touch('adcomputer'); return Object.assign({ obj: c }, r);
};

/* ------------------------------------------------------------------ PSO */
PR.psos = A => A.psos || [];
PR.pso = (A, name) => PR.psos(A).find(p => lc(p.name) === lc(name)) || null;
/* PSO résultante : une PSO appliquée directement à l'utilisateur l'emporte sur celles reçues par ses groupes ;
   sinon, parmi les groupes GLOBAUX dont il est membre (directement ou par imbrication), la plus petite précédence gagne.
   Une PSO appliquée à un groupe de domaine local ou universel ne s'applique pas. */
PR.resultant = function (W, A, sam) {
  const u = AD.userOf(A, sam); if (!u) return null;
  const by = list => list.slice().sort((a, b) => (a.precedence - b.precedence) || (a.name < b.name ? -1 : 1))[0] || null;
  const direct = PR.psos(A).filter(p => (p.appliesTo || []).some(x => lc(x) === lc(u.sam)));
  if (direct.length) return by(direct);
  const tok = AD.token(W, A.domain, u.sam, { A });
  const globals = A.groups.filter(gr => gr.scope === 'Global' && tok.has(lc(A.netbios) + '\\' + lc(gr.name))).map(gr => lc(gr.name));
  return by(PR.psos(A).filter(p => (p.appliesTo || []).some(x => globals.indexOf(lc(x)) >= 0)));
};
/* stratégie effective d'un utilisateur : celle du domaine, remplacée champ par champ par sa PSO résultante */
PR.FIELDS = ['minPwdLen', 'complexity', 'maxPwdAgeDays', 'minPwdAgeDays', 'history', 'lockoutThreshold', 'lockoutDurationMin', 'lockoutWindowMin'];
AD.userPolicy = function (W, A, sam) {
  const pol = AD.passwordPolicy(W, A); const p = PR.resultant(W, A, sam); if (!p) return pol;
  PR.FIELDS.forEach(k => { if (p[k] !== undefined) pol[k] = p[k]; }); pol.pso = p.name; return pol;
};

/* ------------------------------------------------------------------ sondes */
const P = SIM.probes = SIM.probes || {};
const dom = (W, p) => { const dev = AD.byDomain(W, p.domain || 'toulouse.local'); return dev ? dev.win.ad : null; };
/* jonction d'un poste neuf par p.user ; p.via : moyen exigé (« delegation » : un quota relevé ne compte pas) */
P.join = (W, p) => {
  const A = dom(W, p); if (!A) return { ok: false, why: 'domaine inconnu' };
  const r = PR.canJoin(W, A, p.user);
  if (r.ok && p.via && r.via !== p.via) return { ok: false, why: 'jonction possible par ' + r.via + ' (attendu : ' + p.via + ')' };
  return { ok: r.ok, why: r.ok ? 'jonction possible (' + r.via + ', ' + r.dn + ')' : 'jonction refusée (' + r.code + ')' };
};
/* PSO résultante d'un utilisateur : p.expect (nom) et/ou p.minLen (longueur minimale effective) */
P.pso = (W, p) => {
  const A = dom(W, p); if (!A) return { ok: false, why: 'domaine inconnu' };
  const r = PR.resultant(W, A, p.user); const pol = AD.userPolicy(W, A, p.user);
  if (p.expect && (!r || lc(r.name) !== lc(p.expect))) return { ok: false, why: 'PSO résultante : ' + (r ? r.name : 'aucune') };
  if (p.minLen !== undefined && !(pol.minPwdLen >= p.minLen)) return { ok: false, why: 'longueur minimale effective ' + pol.minPwdLen };
  return { ok: true, why: 'PSO résultante : ' + (r ? r.name : 'aucune') };
};
/* mot de passe non expiré d'après la stratégie EFFECTIVE du compte (PSO comprise) : le symptôme « mot de passe expiré » d'une mauvaise PSO gagnante */
P.pwdok = (W, p) => {
  const A = dom(W, p); if (!A) return { ok: false, why: 'domaine inconnu' }; const u = AD.userOf(A, p.user); if (!u) return { ok: false, why: 'compte absent' };
  const pol = AD.userPolicy(W, A, u.sam); const age = AD.pwdAgeDays(W, u); const exp = !u.pwdNeverExpires && pol.maxPwdAgeDays > 0 && age > pol.maxPwdAgeDays;
  return { ok: !exp, why: exp ? 'mot de passe expiré (âge ' + Math.floor(age) + ' j, maximum ' + pol.maxPwdAgeDays + ' j' + (pol.pso ? ', PSO ' + pol.pso : '') + ')' : 'mot de passe valide' };
};
/* objet de l'annuaire présent (OU, groupe, utilisateur) ; p.scope pour un groupe, p.ou pour un utilisateur, p.memberOf */
P.adobj = (W, p) => {
  const A = dom(W, p); if (!A) return { ok: false, why: 'domaine inconnu' };
  if (p.kind === 'ou') { const ok = A.ous.some(o => lc(o.dn) === lc(p.dn)); return { ok, why: ok ? 'OU présente' : 'OU absente : ' + p.dn }; }
  if (p.kind === 'group') { const gr = A.groups.find(x => lc(x.name) === lc(p.name)); if (!gr) return { ok: false, why: 'groupe absent : ' + p.name }; if (p.scope && gr.scope !== p.scope) return { ok: false, why: p.name + ' : étendue ' + gr.scope }; return { ok: true, why: 'groupe présent' }; }
  if (p.kind === 'user') {
    const u = AD.userOf(A, p.name); if (!u) return { ok: false, why: 'compte absent : ' + p.name };
    if (p.ou && lc(u.ou) !== lc(p.ou)) return { ok: false, why: p.name + ' rangé dans ' + u.ou };
    for (const gname of (p.memberOf || [])) { const gr = A.groups.find(x => lc(x.name) === lc(gname)); if (!gr || !(gr.members || []).some(m => lc(m) === lc(u.sam))) return { ok: false, why: p.name + ' n’est pas membre de ' + gname }; }
    for (const gname of (p.notMemberOf || [])) { const gr = A.groups.find(x => lc(x.name) === lc(gname)); if (gr && (gr.members || []).some(m => lc(m) === lc(u.sam))) return { ok: false, why: p.name + ' est membre de ' + gname }; }
    return { ok: true, why: 'compte conforme' };
  }
  return { ok: false, why: 'type d’objet inconnu' };
};
/* conteneur par défaut des ordinateurs (redircmp) */
P.cmpcontainer = (W, p) => { const A = dom(W, p); if (!A) return { ok: false, why: 'domaine inconnu' }; const v = PR.computersContainer(A); return { ok: lc(v) === lc(p.dn), why: v }; };
})(typeof globalThis !== 'undefined' ? globalThis : window);
