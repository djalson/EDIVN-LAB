/* ============================================================================
   Audit Windows et centralisation des journaux (chapitre 15).
   1. Stratégie d'audit : 59 sous-catégories (auditpol), stratégies de base (9 catégories) et avancées portées par les GPO,
      option « Audit : force les paramètres de sous-catégorie… » ; politique EFFECTIVE calculée à chaque application des GPO.
   2. Journal Sécurité : un événement n'est écrit que si sa sous-catégorie est auditée ; les changements de l'annuaire
      (compte créé, membre ajouté…) produisent leur événement, quel que soit l'outil utilisé ; taille maximale = durée gardée.
   3. Transfert d'événements (WEF, abonnement initié par la source) : gestionnaire d'abonnements reçu par GPO, contact du collecteur
      (nom, port 5985, WinRM, Wecsvc), source autorisée, droit de lecture de SERVICE RÉSEAU, filtre d'ID, délai de livraison.
   Rien n'existe dans le monde sain : tout dépend de `win.audit` (source) et `win.wec` (collecteur), posés par le chapitre 15.
   Sources techniques et points non vérifiés : docs/A-VERIFIER.md (clés audit-*), docs/LIMITES.md.
   ============================================================================ */
(function (g) {
'use strict';
const SIM = g.SIM, U = SIM.U, N = SIM.net, AD = SIM.ad, WIN = SIM.win, F = SIM.fault, S = SIM.steps, P = SIM.probes;
const AU = SIM.audit = {};
const lc = s => String(s == null ? '' : s).toLowerCase();
/* comparaison de noms saisis : apostrophe droite ou typographique, casse et espaces multiples indifférents */
AU.norm = s => lc(s).replace(/[’‘`]/g, '\'').replace(/\s+/g, ' ').trim();

/* ------------------------------------------------------------------ catalogue des sous-catégories */
/* [clé, nom affiché par auditpol, nom dans l'éditeur de GPO, valeur par défaut d'un contrôleur (S, F, SF ou '')] ; ordre : celui d'auditpol */
AU.CATS = [
  { key: 'systeme', name: 'Système', gpo: 'Système', basic: 'Auditer les événements système', subs: [
    ['extension', 'Extension système de sécurité', 'Auditer l’extension du système de sécurité', ''], ['integrite', 'Intégrité du système', 'Auditer l’intégrité du système', 'SF'], ['ipsecpilote', 'Pilote IPSEC', 'Auditer le pilote IPSEC', ''],
    ['autressys', 'Autres événements système', 'Auditer d’autres événements système', 'SF'], ['etatsecu', 'Modification de l’état de la sécurité', 'Auditer la modification de l’état de la sécurité', 'S']] },
  { key: 'session', name: 'Ouverture/Fermeture de session', gpo: 'Ouvrir/fermer la session', basic: 'Auditer les événements de connexion', subs: [
    ['ouvrir', 'Ouvrir la session', 'Auditer l’ouverture de session', 'SF'], ['fermer', 'Fermer la session', 'Auditer la fermeture de session', 'S'], ['verrouillage', 'Verrouillage du compte', 'Auditer le verrouillage du compte', 'S'],
    ['ipsecprinc', 'Mode principal IPsec', 'Auditer le mode principal IPsec', ''], ['ipsecrapide', 'Mode rapide IPsec', 'Auditer le mode rapide IPsec', ''], ['ipsecetendu', 'Mode étendu IPsec', 'Auditer le mode étendu IPsec', ''],
    ['speciale', 'Ouverture de session spéciale', 'Auditer l’ouverture de session spéciale', 'S'], ['autressession', 'Autres événements d’ouverture/fermeture de session', 'Auditer d’autres événements d’ouverture/fermeture de session', ''], ['nps', 'Serveur NPS', 'Auditer le serveur NPS (Network Policy Server)', 'SF'],
    ['revendications', 'Revendications utilisateur/de périphérique', 'Auditer les revendications utilisateur/de périphérique', ''], ['appartenance', 'Appartenance à un groupe', 'Auditer l’appartenance à un groupe', ''], ['droitsacces', 'Droits d’accès', 'Auditer les droits d’accès', '']] },
  { key: 'objets', name: 'Accès aux objets', gpo: 'Accès à l’objet', basic: 'Auditer l’accès aux objets', subs: [
    ['fichiers', 'Système de fichiers', 'Auditer le système de fichiers', ''], ['registre', 'Registre', 'Auditer le Registre', ''], ['noyau', 'Objet de noyau', 'Auditer l’objet de noyau', ''], ['sam', 'SAM', 'Auditer SAM', ''],
    ['certif', 'Services de certification', 'Auditer les services de certification', ''], ['appli', 'Généré par application', 'Auditer l’application générée', ''], ['handle', 'Manipulation de handle', 'Auditer la manipulation de handle', ''], ['partage', 'Partage de fichiers', 'Auditer le partage de fichiers', ''],
    ['rejetfiltrage', 'Rejet de paquet par la plateforme de filtrage', 'Auditer le rejet de paquet par la plateforme de filtrage', ''], ['connexionfiltrage', 'Connexion de la plateforme de filtrage', 'Auditer la connexion de la plateforme de filtrage', ''],
    ['autresobjets', 'Autres événements d’accès à l’objet', 'Auditer d’autres événements d’accès à l’objet', ''], ['partagedetail', 'Partage de fichiers détaillé', 'Auditer le partage de fichiers détaillé', ''], ['amovible', 'Stockage amovible', 'Auditer le stockage amovible', ''], ['centralisee', 'Stratégie centralisée intermédiaire', 'Auditer la stratégie d’accès centralisée intermédiaire', '']] },
  { key: 'privilege', name: 'Utilisation de privilège', gpo: 'Utilisation de privilège', basic: 'Auditer l’utilisation des privilèges', subs: [
    ['privnonsens', 'Utilisation de privilèges non sensibles', 'Auditer l’utilisation de privilèges non sensibles', ''], ['autrespriv', 'Autres événements d’utilisation de privilèges', 'Auditer d’autres événements d’utilisation de privilèges', ''], ['privsens', 'Utilisation de privilèges sensibles', 'Auditer l’utilisation de privilèges sensibles', '']] },
  { key: 'suivi', name: 'Suivi détaillé', gpo: 'Suivi détaillé', basic: 'Auditer le suivi des processus', subs: [
    ['creationproc', 'Création du processus', 'Auditer la création du processus', ''], ['finproc', 'Fin du processus', 'Auditer la fin du processus', ''], ['dpapi', 'Activité DPAPI', 'Auditer l’activité DPAPI', ''], ['rpc', 'Événements RPC', 'Auditer les événements RPC', ''],
    ['pnp', 'Événements Plug-and-Play', 'Auditer l’activité Plug-and-Play', ''], ['jeton', 'Événements de jeton ajusté à droite', 'Jeton d’audit ajusté à droite', '']] },
  { key: 'strategie', name: 'Changement de stratégie', gpo: 'Changement de stratégie', basic: 'Auditer les modifications de stratégie', subs: [
    ['modifaudit', 'Modification de la stratégie d’audit', 'Auditer la modification de la stratégie d’audit', 'S'], ['modifauth', 'Modification de la stratégie d’authentification', 'Auditer la modification de stratégie d’authentification', 'S'], ['modifautor', 'Modification de la stratégie d’autorisation', 'Auditer la modification de la stratégie d’autorisation', ''],
    ['mpssvc', 'Modification de la stratégie de niveau règle MPSSVC', 'Auditer la modification de la stratégie de niveau règle MPSSVC', ''], ['modiffiltrage', 'Modification de la stratégie de plateforme de filtrage', 'Auditer la modification de la stratégie de plateforme de filtrage', ''], ['autresstrat', 'Autres événements de modification de stratégie', 'Auditer d’autres événements de modification de stratégie', '']] },
  { key: 'comptes', name: 'Gestion des comptes', gpo: 'Gestion du compte', basic: 'Auditer la gestion des comptes', subs: [
    ['cptordi', 'Gestion des comptes d’ordinateur', 'Auditer la gestion des comptes d’ordinateur', 'S'], ['grpsecu', 'Gestion des groupes de sécurité', 'Auditer la gestion des groupes de sécurité', 'S'], ['grpdistrib', 'Gestion des groupes de distribution', 'Auditer la gestion des groupes de distribution', ''],
    ['grpappli', 'Gestion des groupes d’applications', 'Auditer la gestion des groupes d’applications', ''], ['autrescpt', 'Autres événements de gestion des comptes', 'Auditer d’autres événements de gestion des comptes', ''], ['cptuser', 'Gestion des comptes d’utilisateur', 'Auditer la gestion des comptes d’utilisateur', 'S']] },
  { key: 'ds', name: 'Accès DS', gpo: 'Accès DS', basic: 'Auditer l’accès au service d’annuaire', subs: [
    ['dsacces', 'Accès au service d’annuaire', 'Auditer l’accès au service d’annuaire', 'S'], ['dsmodif', 'Modification du service d’annuaire', 'Auditer les modifications du service d’annuaire', ''], ['dsreplic', 'Réplication du service d’annuaire', 'Auditer la réplication du service d’annuaire', ''], ['dsreplicdet', 'Réplication du service d’annuaire détaillé', 'Auditer la réplication du service d’annuaire détaillé', '']] },
  { key: 'connexion', name: 'Connexion de compte', gpo: 'Connexion de compte', basic: 'Auditer les événements de connexion aux comptes', subs: [
    ['kerbticket', 'Opérations de ticket du service Kerberos', 'Auditer les opérations de ticket du service Kerberos', 'S'], ['autrescnx', 'Autres événements d’ouverture de session', 'Auditer d’autres événements d’ouverture de session', ''], ['kerbauth', 'Service d’authentification Kerberos', 'Auditer le service d’authentification Kerberos', 'S'], ['validation', 'Validation des informations d’identification', 'Auditer la validation des informations d’identification', 'S']] }
];
AU.SUBS = [].concat(...AU.CATS.map(c => c.subs.map(s => ({ key: s[0], name: s[1], gpo: s[2], def: s[3], cat: c.key }))));
AU.sub = k => AU.SUBS.find(s => s.key === k) || null;
AU.VAL = v => ({ SF: 'Succès et échec', S: 'Succès', F: 'Échec' }[v] || 'Pas d’audit');
U.av('audit-subcat-names', 'auditpol en français : les catégories Système, Ouverture/Fermeture de session, Accès aux objets, Utilisation de privilège et le début de Suivi détaillé viennent d’une capture (Server 2022 FR) ; les noms de Changement de stratégie, Gestion des comptes, Accès DS, Connexion de compte et la fin de Suivi détaillé sont reconstitués.');
U.av('audit-defaut-dc', 'Politique d’audit d’un contrôleur sans GPO d’audit : tableau « Windows Default » de Microsoft (Audit Policy Recommendations), complété par « Succès » pour les comptes d’ordinateur, les groupes de sécurité, l’accès DS et la connexion de compte (valeurs usuelles d’un contrôleur, à relever par auditpol /get /category:* sur un Server 2022 neuf).');

/* option « Audit : force les paramètres de sous-catégorie… » */
AU.FORCE_LABEL = 'Audit : force les paramètres de sous-catégorie de stratégie d’audit (Windows Vista ou version ultérieure) à se substituer aux paramètres de catégorie de stratégie d’audit';
/* ID d'événement → sous-catégorie ; 1102 est toujours écrit (il ne dépend d'aucune sous-catégorie) */
const EV_SUB = { 4624: 'ouvrir', 4625: 'ouvrir', 4634: 'fermer', 4771: 'kerbauth', 4740: 'cptuser', 4719: 'modifaudit', 4720: 'cptuser', 4722: 'cptuser', 4724: 'cptuser', 4725: 'cptuser', 4726: 'cptuser',
  4727: 'grpsecu', 4728: 'grpsecu', 4729: 'grpsecu', 4730: 'grpsecu', 4731: 'grpsecu', 4732: 'grpsecu', 4733: 'grpsecu', 4734: 'grpsecu', 4754: 'grpsecu', 4756: 'grpsecu', 4757: 'grpsecu', 4758: 'grpsecu' };
AU.EV_SUB = EV_SUB;

/* ------------------------------------------------------------------ présence */
AU.has = d => !!(d && d.win && d.win.audit);
AU.on = function (W) { for (const id in W.dev) if (AU.has(W.dev[id])) return true; return false; };
AU.fqdn = d => d.name.toLowerCase() + (d.win && d.win.domain ? '.' + d.win.domain.toLowerCase() : '');
const now = W => W.clock.elapsed;
const setting = (d, id) => { const s = d._rt.gp && d._rt.gp.computer && d._rt.gp.computer.settings[id]; return s ? s.value : undefined; };
AU.setting = setting;

/* ------------------------------------------------------------------ 1. politique effective */
/* base = politique locale (défauts, puis auditpol /set) ; settings = paramètres d'ordinateur reçus des GPO.
   - des paramètres AVANCÉS sont reçus : la politique en place est d'abord effacée, puis seuls les paramètres avancés s'appliquent
     (Microsoft, « Advanced security auditing FAQ ») ; une sous-catégorie que personne ne définit n'est donc plus auditée ;
   - option « force » Désactivée ET stratégie de base définie : la catégorie écrase toutes ses sous-catégories ;
   - seulement des stratégies de base : elles s'appliquent par catégorie, sauf si l'option est explicitement Activée. */
AU.compute = function (settings, base) {
  const val = id => (settings[id] ? settings[id].value : undefined); const out = {}; const force = val('audit.force');
  const adv = AU.SUBS.filter(s => val('audit.adv.' + s.key) !== undefined); const cats = AU.CATS.filter(c => val('audit.basic.' + c.key) !== undefined);
  AU.SUBS.forEach(s => { out[s.key] = adv.length ? '' : (base && base[s.key] !== undefined ? base[s.key] : s.def); });
  adv.forEach(s => { out[s.key] = val('audit.adv.' + s.key); });
  if (cats.length && (force === 0 || (!adv.length && force !== 1))) cats.forEach(c => c.subs.forEach(s => { out[s[0]] = val('audit.basic.' + c.key); }));
  return out;
};
AU.refresh = function (W, d) {
  if (!AU.has(d)) return; const st = (d._rt.gp && d._rt.gp.computer && d._rt.gp.computer.settings) || {};
  d._rt.auditEff = AU.compute(st, d.win.audit.local);
  d._rt.logKB = st['evtlog.security.maxKB'] ? st['evtlog.security.maxKB'].value : (d.win.audit.logKB || AU.DEFAULT_KB);
};
AU.effective = function (d) { if (!d._rt.auditEff) d._rt.auditEff = AU.compute((d._rt.gp && d._rt.gp.computer && d._rt.gp.computer.settings) || {}, d.win.audit && d.win.audit.local); return d._rt.auditEff; };
/* auditpol /set : change la politique en place ; la prochaine application des GPO la recalcule */
AU.setLocal = function (W, d, key, v) {
  const e = AU.effective(d); e[key] = v; d.win.audit.local = d.win.audit.local || {}; d.win.audit.local[key] = v;
  AU.emit(W, d, 4719, { sub: AU.sub(key).name });
};
AU.audited = (d, id, failure) => { if (id === 1102) return true; const k = EV_SUB[id]; if (!k) return true; return (AU.effective(d)[k] || '').indexOf(failure ? 'F' : 'S') >= 0; };

/* ------------------------------------------------------------------ 2. journal Sécurité */
/* taille d'usine : 128 Mo relevés sur un contrôleur Server 2022 (capture) ; débit d'écriture d'un contrôleur audité : hypothèse du simulateur */
AU.DEFAULT_KB = 131072; AU.MAX_KB = 4194240; AU.KB_PER_HOUR = 40960;
SIM.AVREG['audit-debit-journal'] = 'Journal Sécurité : le simulateur suppose qu’un contrôleur audité écrit 40 Mo par heure (20 Mo = 30 min, 128 Mo = 3 h 12, 4 194 240 Ko = 4 jours) ; le débit réel dépend de l’activité et se mesure sur place.';
AU.logKB = d => (d._rt.logKB !== undefined ? d._rt.logKB : (d.win.audit && d.win.audit.logKB) || AU.DEFAULT_KB);
AU.keepHours = d => AU.logKB(d) / AU.KB_PER_HOUR;
const SEC = 'evt:Sécurité', FWD = 'evt:ForwardedEvents', PLUG = 'evt:Forwarding';
const SRC_AUDIT = 'Microsoft-Windows-Security-Auditing', SRC_LOG = 'Microsoft-Windows-Eventlog', SRC_PLUG = 'Microsoft-Windows-Eventlog-ForwardingPlugin';
AU.CH = { SEC, FWD, PLUG };
const logs = (d, ch) => { d._rt.logs = d._rt.logs || {}; return (d._rt.logs[ch] = d._rt.logs[ch] || []); };
AU.trim = function (W, d) { if (!AU.has(d) || !d._rt.logs || !d._rt.logs[SEC]) return; const min = W.clock.base + now(W) * 1000 - AU.keepHours(d) * 3600000; d._rt.logs[SEC] = d._rt.logs[SEC].filter(e => e.t >= min); };

/* textes : 4724, 4727, 4728, 4729, 4730 et la structure « Sujet / Membre / Groupe » viennent de captures ; les autres sont construits sur le même modèle */
U.av('audit-evt-textes', 'Événements 4720, 4722, 4725, 4726, 4719, 4731 à 4734, 4754 à 4758 et 1102 : première ligne et rubriques reconstituées sur le modèle des captures 4724, 4727 à 4730.');
const T = {
  4719: 'La stratégie d’audit du système a été modifiée.', 4720: 'Un compte d’utilisateur a été créé.', 4722: 'Un compte d’utilisateur a été activé.', 4724: 'Une tentative de réinitialisation de mot de passe d’un compte a été effectuée.', 4725: 'Un compte d’utilisateur a été désactivé.', 4726: 'Un compte d’utilisateur a été supprimé.',
  4727: 'Un groupe global dont la sécurité est activée a été créé.', 4728: 'Un membre a été ajouté à un groupe global dont la sécurité est activée.', 4729: 'Un membre a été supprimé d’un groupe global dont la sécurité est activée.', 4730: 'Un groupe global dont la sécurité est activée a été supprimé.',
  4731: 'Un groupe local dont la sécurité est activée a été créé.', 4732: 'Un membre a été ajouté à un groupe local dont la sécurité est activée.', 4733: 'Un membre a été supprimé d’un groupe local dont la sécurité est activée.', 4734: 'Un groupe local dont la sécurité est activée a été supprimé.',
  4754: 'Un groupe universel dont la sécurité est activée a été créé.', 4756: 'Un membre a été ajouté à un groupe universel dont la sécurité est activée.', 4757: 'Un membre a été supprimé d’un groupe universel dont la sécurité est activée.', 4758: 'Un groupe universel dont la sécurité est activée a été supprimé.',
  1102: 'Le journal d’audit a été effacé.'
};
/* o : { actor, target (compte), member, group, sub } */
AU.text = function (A, id, o) {
  const nb = A.netbios; const line = (k, v) => '\t' + k + ' :\t\t' + v; const actor = o.actor || 'Administrateur'; const bg = o.group && A.groups.find(x => x.name === o.group), gnb = bg && bg.builtin ? 'BUILTIN' : nb;
  const L = [T[id] || '', '', 'Sujet :', line('ID de sécurité', nb + '\\' + actor), line('Nom du compte', actor), line('Domaine du compte', nb), line('ID d’ouverture de session', '0x' + U.hash8(actor + id).slice(0, 6).toUpperCase())];
  if (o.member) L.push('', 'Membre :', line('ID de sécurité', o.member.indexOf('\\') >= 0 ? o.member : nb + '\\' + o.member));
  if (o.group) L.push('', 'Groupe :', line('ID de sécurité', gnb + '\\' + o.group), line('Nom du groupe', o.group), line('Domaine du groupe', gnb));
  if (o.target) L.push('', (id === 4720 ? 'Nouveau compte' : 'Compte cible') + ' :', line('ID de sécurité', nb + '\\' + o.target), line('Nom du compte', o.target), line('Domaine du compte', nb));
  if (o.sub) L.push('', 'Modification de la stratégie d’audit :', line('Sous-catégorie', o.sub));
  if (id !== 1102 && id !== 4719) L.push('', 'Informations supplémentaires :', line('Privilèges', '-'));
  return L.join('\n');
};
const domA = (W, d) => (d.win.ad ? d.win.ad : (AD.byDomain(W, d.win.domain) || { win: {} }).win.ad);
/* auteur de l'action en cours : compte de la console (W._actor, posé par les terminaux), sinon la session du serveur */
AU.actor = (W, d) => W._actor || (d._rt.session && d._rt.session.user) || 'Administrateur';
AU.emit = function (W, d, id, o, ageSec) {
  if (!AU.has(d) || !AU.audited(d, id, false)) return false; const A = domA(W, d);
  W.log(d.id, SEC, { id, level: 'Succès de l’audit', source: id === 1102 ? SRC_LOG : SRC_AUDIT, msg: AU.text(A, id, Object.assign({ actor: AU.actor(W, d) }, o)) }, ageSec || 0); return true;
};
AU.clearLog = function (W, d) { logs(d, SEC); d._rt.logs[SEC] = []; d._rt.secN = 0; AU.emit(W, d, 1102, {}); };
/* les événements d'ouverture de session du moteur AD (4624, 4625, 4740, 4771) passent par la politique d'audit */
const evSec0 = AD.evSec;
AD.evSec = (W, devId, id, level, msg) => { const d = W.dev[devId]; if (AU.has(d) && !AU.audited(d, id, /échec/i.test(level))) return null; return evSec0(W, devId, id, level, msg); };

/* annuaire : photographie des comptes et des groupes, comparée à chaque changement d'état */
const GID = { Global: [4727, 4728, 4729, 4730], DomainLocal: [4731, 4732, 4733, 4734], Universal: [4754, 4756, 4757, 4758] };
const photo = A => { const o = { u: {}, g: {} }; A.users.forEach(u => { o.u[u.sam] = [u.enabled !== false, u.pwd]; }); A.groups.forEach(gr => { o.g[gr.name] = { s: gr.scope, m: (gr.members || []).slice() }; }); return o; };
AU.diff = function (W, d) {
  const A = d.win.ad; if (!A) return; const cur = photo(A), old = d._rt.adPhoto; d._rt.adPhoto = cur; if (!old || W._quiet) return;
  const ev = (id, o) => AU.emit(W, d, id, o);
  W._made = W._made || {}; Object.keys(cur.u).forEach(k => { if (!old.u[k]) W._made['users[' + k + ']'] = 1; }); Object.keys(cur.g).forEach(k => { if (!old.g[k]) W._made['groups[' + k + ']'] = 1; });   /* objets créés par le joueur : les supprimer n'est pas une perte */
  Object.keys(cur.u).forEach(k => { const a = old.u[k], b = cur.u[k]; if (!a) { ev(4720, { target: k }); if (b[0]) ev(4722, { target: k }); return; } if (a[1] !== b[1]) ev(4724, { target: k }); if (a[0] !== b[0]) ev(b[0] ? 4722 : 4725, { target: k }); });
  Object.keys(old.u).forEach(k => { if (!cur.u[k]) ev(4726, { target: k }); });
  Object.keys(cur.g).forEach(k => {
    const a = old.g[k], b = cur.g[k], ids = GID[b.s] || GID.Global; if (!a) ev(ids[0], { group: k }); const am = a ? a.m : [];
    b.m.filter(m => am.indexOf(m) < 0).forEach(m => ev(ids[1], { group: k, member: m }));
    am.filter(m => b.m.indexOf(m) < 0 && !(old.u[m] && !cur.u[m])).forEach(m => ev(ids[2], { group: k, member: m }));
  });
  Object.keys(old.g).forEach(k => { if (!cur.g[k]) ev((GID[old.g[k].s] || GID.Global)[3], { group: k }); });
};

/* ------------------------------------------------------------------ 3. transfert d'événements */
WIN.SVC_DISPLAY.WinRM = 'Gestion à distance de Windows (Gestion WSM)';
WIN.SVC_DISPLAY.Wecsvc = U.av('audit-svc-wecsvc', 'Collecteur d’événements de Windows');
/* WinRM écoute en HTTP sur 5985 (le service est absent du monde sain : rien n'y change) */
const listen0 = WIN.listening;
WIN.listening = function (W, d, proto, port, ifn) { if (proto === 'tcp' && +port === 5985 && d.win) return WIN.svcRunning(d, 'WinRM') && !(d.win.winrm && d.win.winrm.listener === false); return listen0(W, d, proto, port, ifn); };

AU.READERS = 'Lecteurs des journaux d\'événements';      /* groupe intégré : apostrophe droite, comme Windows l'enregistre et comme on la tape */
AU.NS = 'AUTORITE NT\\SERVICE RÉSEAU';
AU.isNS = s => ['autorite nt\\service réseau', 'service réseau', 'nt authority\\network service', 'network service'].indexOf(AU.norm(s)) >= 0;
AU.readersGroup = A => (A ? A.groups.find(x => AU.norm(x.name) === AU.norm(AU.READERS)) || null : null);
AU.nsMember = A => { const gr = AU.readersGroup(A); return !!gr && (gr.members || []).some(AU.isNS); };
/* SERVICE RÉSEAU lit-il le journal Sécurité ? Par le groupe : son jeton est construit au démarrage de la machine (un redémarrage du seul
   service WinRM ne suffit pas) ; par le descripteur du journal (wevtutil sl … /ca:) : effet immédiat. */
SIM.AVREG['audit-ns-redemarrage'] = 'Droit de SERVICE RÉSEAU reçu par le groupe Lecteurs des journaux d’événements : pris en compte au redémarrage du serveur source (constaté dans le compte rendu du TP et sur Server Fault, question 769282 : redémarrer WinRM ne suffit pas) ; la documentation Microsoft ne précise rien.';
AU.canReadSecurity = d => !!d._rt.nsReader || /\(A;;0x[0-9a-f]*[1357bdf];;;(NS|S-1-5-20)\)/i.test((d.win.audit && d.win.audit.ca) || '');
AU.onBoot = function (W, d) {
  if (AU.has(d)) d._rt.nsReader = AU.nsMember(domA(W, d));
  if (d.win.svc.WinRM || d.win.svc.Wecsvc) ['WinRM', 'Wecsvc'].forEach(k => { const s = d.win.svc[k]; if (s) s.state = /^auto/.test(s.start) ? 'running' : 'stopped'; });
  if (d._rt.wef) d._rt.wef.next = 0;
};

/* « Server=http://hôte:5985/wsman/SubscriptionManager/WEC,Refresh=60 » */
AU.parseMgr = function (v) { const m = String(v || '').trim().match(/^Server=(https?):\/\/([^:\/,\s]+)(?::(\d+))?\/wsman\/SubscriptionManager\/WEC(?:,Refresh=(\d+))?$/i); if (!m) return null; return { scheme: lc(m[1]), host: m[2], port: m[3] ? +m[3] : (lc(m[1]) === 'https' ? 5986 : 5985), refresh: m[4] ? Math.max(1, +m[4]) : 900, url: String(v).trim().replace(/^Server=/i, '').replace(/,Refresh=.*$/i, '') }; };
const LAT = { MinLatency: 30, Normal: 900, MinBandwidth: 21600, Custom: 900 };
AU.LAT = LAT;
/* qui a le droit de s'abonner : ordinateurs nommés, « Ordinateurs du domaine » (les contrôleurs n'en font PAS partie : leur groupe principal
   est « Contrôleurs de domaine ») ou « Contrôleurs de domaine » */
AU.G_COMP = 'Ordinateurs du domaine'; AU.G_DC = 'Contrôleurs de domaine';
AU.allowed = function (W, sub, d) {
  const A = domA(W, d); const c = A && AD.compOf(A, d.name); if (!c) return false;
  return (sub.sources || []).some(x => { const n = AU.norm(String(x).split('\\').pop()); if (n === AU.norm(AU.G_COMP)) return !c.dc; if (n === AU.norm(AU.G_DC)) return !!c.dc; return n.replace(/\$$/, '') === lc(d.name); });
};
AU.sub4 = (d, id) => ((d.win.wec && d.win.wec.subs) || []).find(s => lc(s.id) === lc(id)) || null;
AU.matches = (sub, e) => !sub.ids || !sub.ids.length || sub.ids.indexOf(e.id) >= 0;

/* contact du collecteur par la source → { ok, dev } ou { ok:false, code, url, msg } */
U.av('audit-evt-forwarding', 'Journal Microsoft-Windows-Forwarding/Operational de la source : numéros 100, 102 et 105 et sens documentés par Microsoft (textes anglais) ; traductions françaises reconstituées.');
SIM.AVREG['audit-wecsvc-arrete'] = 'Collecteur dont le service Wecsvc est arrêté alors que WinRM répond : le simulateur affiche l’erreur 2150859027 (« URL HTTP demandée non disponible »), documentée par Microsoft pour un Wecsvc qui ne peut pas s’inscrire sur cette URL (KB 4494462) ; code exact du service arrêté à relever.';
const MSG105 = {
  refused: ['2150858770', 'Le client ne peut pas se connecter à la destination spécifiée dans la demande. Vérifiez que le service s’exécute sur la destination et qu’il accepte les demandes.'],
  timeout: ['2150859046', 'WinRM ne peut pas terminer l’opération. Vérifiez que le nom d’ordinateur spécifié est valide, que l’ordinateur est accessible sur le réseau et qu’une exception de pare-feu est activée pour le service WinRM.'],
  wec: ['2150859027', 'Le client WinRM a envoyé une demande à un serveur HTTP et a reçu une réponse indiquant que l’URL HTTP demandée n’était pas disponible. Cette réponse est généralement renvoyée par un serveur HTTP qui ne prend pas en charge le protocole Gestion des services Web.'],
  dns: [null, 'Le client WinRM ne peut pas traiter la demande, car le nom du serveur ne peut pas être résolu.'], ip: [null, 'Le client WinRM ne peut pas traiter la demande. L’authentification par défaut peut être utilisée avec une adresse IP dans les conditions suivantes : le transport est HTTPS ou la destination figure dans la liste TrustedHosts, et des informations d’identification explicites sont fournies.'], url: [null, 'L’adresse du gestionnaire d’abonnements n’est pas valide.']
};
AU.contact = function (W, d, mgr) {
  if (!mgr) return { ok: false, code: 'url' };
  if (U.isIP(mgr.host)) return { ok: false, code: 'ip' };   /* HTTP + adresse IP : pas de Kerberos possible, WinRM refuse */
  const r = N.resolve(W, d.id, mgr.host, { noCache: true }); if (!r.ok) return { ok: false, code: 'dns' };
  const c = N.connect(W, d.id, r.ip, 'tcp', mgr.port); if (c.state !== 'open') return { ok: false, code: c.state === 'refused' ? 'refused' : 'timeout' };
  const t = W.dev[c.dstDev]; if (mgr.port !== 5985 || mgr.scheme !== 'http') return { ok: false, code: 'wec' };
  if (!t || !t.win || !t.win.wec || !WIN.svcRunning(t, 'Wecsvc')) return { ok: false, code: 'wec' };
  return { ok: true, dev: t };
};
const plug = (W, d, id, level, msg) => W.log(d.id, PLUG, { id, level, source: SRC_PLUG, msg });
/* un passage du redirecteur d'une source : contact du collecteur à l'échéance, réception des abonnements, livraison des événements */
AU.forward = function (W, d) {
  const v = setting(d, 'wef.submgr'); const st = d._rt.wef = d._rt.wef || { next: 0, state: null, subs: {} };
  if (v === undefined || !WIN.svcRunning(d, 'WinRM')) { st.state = null; st.subs = {}; st.next = 0; return; }
  const mgr = AU.parseMgr(v); const t = now(W);
  if (st.mgr !== v) { st.mgr = v; st.next = 0; }
  const fresh = t >= st.next;   /* échéance du contact périodique */
  if (fresh) {
    st.next = t + (mgr ? mgr.refresh : 900); const c = AU.contact(W, d, mgr);
    if (!c.ok) {
      const key = c.code + '|' + v; if (st.err !== key || t - (st.errAt || 0) >= 900) { const m = MSG105[c.code]; plug(W, d, 105, 'Avertissement', 'Le redirecteur rencontre un problème de communication avec le gestionnaire d’abonnements à l’adresse ' + (mgr ? mgr.url : v) + '.' + (m[0] ? ' Le code d’erreur est ' + m[0] + ' et' : '') + ' le message d’erreur est : ' + m[1]); st.err = key; st.errAt = t; }
      st.state = c.code; st.dev = null;
    } else {
      st.err = null; st.state = 'ok'; st.dev = st.was = c.dev.id; const seen = {};
      (c.dev.win.wec.subs || []).filter(s => s.enabled !== false && AU.allowed(W, s, d)).forEach(s => {
        seen[s.id] = 1; const can = AU.canReadSecurity(d); const prev = st.subs[s.id];
        if (!prev || prev.can !== can) {
          plug(W, d, can ? 100 : 102, can ? 'Information' : 'Erreur', can ? 'L’abonnement ' + s.id + ' a été créé avec succès.' : 'L’abonnement ' + s.id + ' ne peut pas être créé. Le code d’erreur est 5004.');
          st.subs[s.id] = { can, from: prev && prev.can ? prev.from : (s.existing ? -Infinity : W.clock.base + t * 1000), at: t };
        }
      });
      Object.keys(st.subs).forEach(k => { if (!seen[k]) delete st.subs[k]; });
    }
  }
  if (st.state !== 'ok') return;
  const col = W.dev[st.dev], evs = logs(d, SEC), nowMs = W.clock.base + t * 1000; let link = fresh || undefined;
  const up = () => (link === undefined ? (link = AU.contact(W, d, mgr).ok) : link);   /* hors échéance, le réseau n'est testé que s'il y a quelque chose à envoyer */
  Object.keys(st.subs).forEach(k => {
    const s = AU.sub4(col, k), b = st.subs[k]; if (!s || !b.can) return; if (fresh) b.last = t;
    const f = (s.ids || []).join(); if (b.f === undefined) b.f = f; else if (b.f !== f) { b.f = f; b.from = Math.max(b.from, nowMs); }   /* filtre changé : le passé n'est pas renvoyé */
    evs.forEach(e => {
      if (e._quiet || e.t < b.from || nowMs - e.t < (LAT[s.mode] || 900) * 1000 || !AU.matches(s, e)) return; e.fw = e.fw || []; if (e.fw.indexOf(k) >= 0 || !up()) return; e.fw.push(k); b.last = t;
      logs(col, FWD).push({ t: e.t, id: e.id, level: e.level, source: e.source, msg: e.msg, host: AU.fqdn(d), live: 1 });
    });
  });
  Object.keys(st.subs).forEach(k => { if (!(st.subs[k].hello) && st.subs[k].can && up()) { st.subs[k].hello = 1; logs(col, FWD).push({ t: nowMs, id: 111, level: 'Information', source: 'Microsoft-Windows-EventForwarder', msg: '', host: AU.fqdn(d) }); } });
};
/* état d'un abonnement vu du collecteur : une ligne par source connue */
AU.status = function (W, col, sub) {
  const out = []; const en = sub.enabled !== false; const svc = WIN.svcRunning(col, 'Wecsvc');
  for (const id of Object.keys(W.dev)) {
    const d = W.dev[id]; const w = d._rt && d._rt.wef; if (!w || w.was !== col.id) continue;
    const s = w.subs[sub.id]; if (!s) continue;
    const link = w.state === 'ok'; out.push({ host: AU.fqdn(d), state: !en ? 'Disabled' : link && s.can ? 'Active' : 'Inactive', err: s.can ? 0 : 5004, last: s.last });
  }
  return { state: !svc ? 'Inactive' : en ? 'Active' : 'Disabled', sources: out };
};

/* ------------------------------------------------------------------ boucle : à chaque changement d'état */
AU.sync = function (W) {
  if (W._auBusy || !AU.on(W)) return; W._auBusy = true;
  try {
    for (const id of Object.keys(W.dev)) { const d = W.dev[id]; if (AU.has(d) && d.win.ad) AU.diff(W, d); }
    for (const id of Object.keys(W.dev)) { const d = W.dev[id]; if (!AU.has(d)) continue; AU.trim(W, d); AU.forward(W, d); d._rt.secN = logs(d, SEC).length; }
  } finally { W._auBusy = false; }
};
const touch0 = SIM.World.prototype.touch;
SIM.World.prototype.touch = function (why) {
  if (why === 'evtclear' && AU.on(this)) for (const id of Object.keys(this.dev)) { const d = this.dev[id]; if (AU.has(d) && d._rt.logs && d._rt.logs[SEC] && !d._rt.logs[SEC].length && d._rt.secN) AU.clearLog(this, d); }
  AU.sync(this); return touch0.call(this, why);
};
const gp0 = AD.applyGP;
AD.applyGP = function (W, hostId, sam, opts) { const r = gp0(W, hostId, sam, opts); const d = W.dev[hostId]; if (AU.has(d) && r && r.ok) { AU.refresh(W, d); if (d._rt.wef) d._rt.wef.next = 0; } return r; };
const reboot0 = S.reboot;
S.reboot = function (W, s) { const d = W.d(s.dev); if (AU.has(d)) d._rt.nsReader = AU.nsMember(domA(W, d)); const r = reboot0(W, s); if (d.win && (AU.has(d) || d.win.wec)) { AU.onBoot(W, d); W.touch('reboot'); } return r; };
/* injection et corrections scriptées : l'état change sans auteur, aucun événement d'annuaire n'est fabriqué */
const run0 = F.runSteps;
F.runSteps = function (W, steps, ctx) { const q = W._quiet; W._quiet = true; try { return run0(W, steps, ctx); } finally { W._quiet = q; } };

/* ------------------------------------------------------------------ étapes */
/* événement passé (récit d'une panne) : { dev, id, ageSec, actor, target, member, group, from (poste), fwd: collecteur, only: 'fwd', live: partira au prochain contact } */
/* 4625 sur un contrôleur = ouverture de session RÉSEAU (type 3) refusée par lui, ici en NTLM ; un échec Kerberos y laisserait un 4771 */
const text4625 = (W, A, s) => {
  const line = (k, v) => '\t' + k + ' :\t\t' + v; const from = s.from || 'PC-02', ip = W.dev[from] && N.l3up(W, W.dev[from])[0];
  return ['Échec d’ouverture de session d’un compte.', '', line('Type d’ouverture de session', 3), '', 'Compte pour lequel l’ouverture de session a échoué :', line('Nom du compte', s.target), line('Domaine du compte', A.netbios), '', 'Informations sur l’échec :', line('Raison de l’échec', 'Nom d’utilisateur inconnu ou mot de passe incorrect.'), line('État', '0xC000006D'), line('Sous-état', '0xC000006A'), '', 'Informations sur le réseau :', line('Nom de la station de travail', from), line('Adresse du réseau source', ip ? ip.ip : '-'), '', 'Informations détaillées sur l’authentification :', line('Package d’authentification', 'NTLM')].join('\n');
};
S['audit.ev'] = function (W, s) {
  const d = W.d(s.dev), A = domA(W, d); let e;
  if (s.id === 4625) e = { id: 4625, level: 'Audit des échecs', source: SRC_AUDIT, msg: text4625(W, A, s) };
  else e = { id: s.id, level: 'Succès de l’audit', source: s.id === 1102 ? SRC_LOG : SRC_AUDIT, msg: AU.text(A, s.id, s) };
  const n = s.n || 1; for (let i = 0; i < n; i++) {
    const age = Math.max(0, s.ageSec - i * (s.every || 2));
    if (s.only !== 'fwd') W.log(s.dev, SEC, Object.assign(s.live ? {} : { _quiet: 1 }, e), age);
    if (s.fwd) W.log(s.fwd, FWD, Object.assign({ host: AU.fqdn(d) }, e), age);
  }
};
S['audit.member.del'] = (W, s) => { const A = W.d(s.dev).win.ad; const gr = A.groups.find(x => AU.norm(x.name) === AU.norm(s.group)); gr.members = gr.members.filter(m => AU.norm(m) !== AU.norm(s.member)); };
/* paramètre d'une GPO : { gpo, id, value } ; value null = non défini. Sert aussi à l'éditeur de GPO et aux tests */
AU.gpoSet = function (A, name, id, value) { const gp = A.gpos.find(x => lc(x.name) === lc(name)); if (!gp) throw new Error('GPO inconnue : ' + name); gp.settings = (gp.settings || []).filter(x => x.id !== id); if (value !== null) gp.settings.push({ scope: 'computer', id, value, label: AU.label(id) }); };
S['audit.gpo'] = (W, s) => AU.gpoSet(W.d(s.dev || 'SRV-DC1').win.ad, s.gpo, s.id, s.value);
S['audit.sub'] = (W, s) => { const x = AU.sub4(W.d(s.dev), s.id); if (!x) throw new Error('abonnement inconnu : ' + s.id); Object.assign(x, U.clone(s.set)); };
S['audit.local'] = (W, s) => { const d = W.d(s.dev); s.subs.forEach(k => { AU.effective(d)[k] = s.val; }); };
/* le monde de référence a déjà tourné : tout ce qui est journalisé et reçu vieillit de `sec` secondes */
S['audit.age'] = function (W, s) { AU.sync(W); for (const id of Object.keys(W.dev)) { const d = W.dev[id]; if (!d.win || !d._rt.logs) continue; if (AU.has(d) || d.win.wec) Object.keys(d._rt.logs).forEach(ch => d._rt.logs[ch].forEach(e => { e.t -= s.sec * 1000; })); const w = d._rt.wef; if (w) Object.keys(w.subs).forEach(k => { w.subs[k].from -= s.sec * 1000; }); } };
AU.label = function (id) {
  if (id === 'audit.force') return AU.FORCE_LABEL; if (id === 'evtlog.security.maxKB') return 'Taille maximale du journal de sécurité'; if (id === 'wef.submgr') return 'Configurer le Gestionnaire d’abonnements cible';
  const b = /^audit\.basic\.(.+)$/.exec(id), a = /^audit\.adv\.(.+)$/.exec(id); if (b) return (AU.CATS.find(c => c.key === b[1]) || {}).basic; if (a) return (AU.sub(a[1]) || {}).gpo; return id;
};

/* ------------------------------------------------------------------ sondes */
/* politique effective : p.subs (clés) auditées au moins « p.val » (défaut SF) */
P['audit.pol'] = (W, p) => { const d = W.d(p.dev); if (!AU.has(d)) return { ok: false, why: 'pas d’audit' }; const e = AU.effective(d); const ko = p.subs.filter(k => (p.val || 'SF').split('').some(c => (e[k] || '').indexOf(c) < 0)); return { ok: !ko.length, why: ko.length ? 'non auditées comme demandé : ' + ko.map(k => AU.sub(k).name + ' = ' + AU.VAL(e[k])).join(', ') : 'politique conforme' }; };
P['audit.gpval'] = (W, p) => { const v = setting(W.d(p.dev), p.id); const ok = p.eq !== undefined ? v === p.eq : p.ne !== undefined ? v !== p.ne : v !== undefined; return { ok, why: AU.label(p.id).slice(0, 60) + ' = ' + v }; };
P['audit.keep'] = (W, p) => { const d = W.d(p.dev); if (!AU.has(d)) return { ok: false, why: 'pas d’audit' }; const hh = AU.keepHours(d); return { ok: hh >= p.hours, why: 'le journal garde ' + hh.toFixed(1) + ' h (' + AU.logKB(d) + ' Ko)' }; };
/* même exigence que audit.pol, mais portée par une GPO (auditpol /set ne compte pas) */
P['audit.gpcover'] = (W, p) => { const d = W.d(p.dev); const st = (d._rt.gp && d._rt.gp.computer && d._rt.gp.computer.settings) || {}; const e = AU.compute(st, {}); const ko = p.subs.filter(k => e[k] !== 'SF' || setting(d, 'audit.adv.' + k) === undefined); return { ok: AU.has(d) && !ko.length, why: ko.length ? 'pas réglées par GPO : ' + ko.map(k => AU.sub(k).name).join(', ') : 'audit avancé par GPO' }; };
P['audit.gpkeep'] = (W, p) => { const v = setting(W.d(p.dev), 'evtlog.security.maxKB'); return { ok: v !== undefined && v / AU.KB_PER_HOUR >= p.hours, why: 'taille par GPO : ' + v }; };
P['audit.reader'] = (W, p) => { const d = W.d(p.dev); const ok = AU.has(d) && AU.canReadSecurity(d); return { ok, why: ok ? 'SERVICE RÉSEAU lit le journal Sécurité' : 'SERVICE RÉSEAU ne lit pas le journal Sécurité' + (AU.nsMember(domA(W, d)) ? ' (groupe en attente d’un redémarrage)' : '') }; };
P['audit.collector'] = (W, p) => { const d = W.d(p.dev); const a = ['WinRM', 'Wecsvc'].filter(k => !WIN.svcRunning(d, k)); const m = p.auto ? ['WinRM', 'Wecsvc'].filter(k => !/^auto/.test((d.win.svc[k] || {}).start || '')) : []; return { ok: !!d.win.wec && !a.length && !m.length, why: a.length ? 'arrêté : ' + a.join(', ') : m.length ? 'ne démarre pas tout seul : ' + m.join(', ') : 'collecteur prêt' }; };
P['audit.contact'] = (W, p) => { const d = W.d(p.dev); const v = setting(d, 'wef.submgr'); if (v === undefined) return { ok: false, why: 'aucun gestionnaire d’abonnements reçu' }; const c = AU.contact(W, d, AU.parseMgr(v)); const ok = c.ok && (!p.to || c.dev.id === p.to); return { ok, why: ok ? 'collecteur joint' : 'collecteur non joint (' + (c.code || 'autre serveur') + ')' }; };
/* abonnement : p.ids tous demandés, p.noIds absents, p.mode, source p.src autorisée */
P['audit.sub'] = (W, p) => {
  const s = AU.sub4(W.d(p.dev), p.id); if (!s) return { ok: false, why: 'abonnement absent' }; if (s.enabled === false) return { ok: false, why: 'abonnement désactivé' };
  if (p.src && !AU.allowed(W, s, W.d(p.src))) return { ok: false, why: p.src + ' n’est pas une source autorisée' };
  if (p.ids && !(s.ids && s.ids.length)) return { ok: false, why: 'aucun filtre d’ID' }; const miss = (p.ids || []).filter(i => s.ids.indexOf(i) < 0); if (miss.length) return { ok: false, why: 'ID absents du filtre : ' + miss.join(', ') };
  const tooMany = (p.noIds || []).filter(i => s.ids.indexOf(i) >= 0); if (tooMany.length) return { ok: false, why: 'ID à exclure : ' + tooMany.join(', ') };
  if (p.mode && s.mode !== p.mode) return { ok: false, why: 'optimisation ' + s.mode }; return { ok: true, why: 'abonnement conforme' };
};
/* bout en bout : p.src livre l'événement p.ev (défaut 4728) dans p.dev */
P['audit.flow'] = (W, p) => {
  const d = W.d(p.src), col = W.d(p.dev); const v = setting(d, 'wef.submgr'); const c = v === undefined ? { ok: false, code: 'aucun gestionnaire' } : AU.contact(W, d, AU.parseMgr(v));
  if (!WIN.svcRunning(d, 'WinRM')) return { ok: false, why: 'WinRM arrêté sur la source' }; if (!c.ok || c.dev.id !== col.id) return { ok: false, why: 'collecteur non joint (' + (c.code || 'autre serveur') + ')' };
  const ids = p.evs || [4728]; const subs = (col.win.wec.subs || []).filter(s => s.enabled !== false && AU.allowed(W, s, d)); if (!subs.length) return { ok: false, why: 'aucun abonnement pour cette source' }; if (!AU.canReadSecurity(d)) return { ok: false, why: 'journal Sécurité illisible (5004)' };
  const ko = ids.filter(i => !subs.some(s => AU.matches(s, { id: i }))); if (ko.length) return { ok: false, why: 'non demandés par l’abonnement : ' + ko.join(', ') }; return { ok: true, why: 'livraison possible' };
};
P['audit.acct'] = (W, p) => { const A = AD.byDomain(W, 'toulouse.local').win.ad; const u = AD.userOf(A, p.user); if (!u) { const known = Object.keys(W.dev).some(id => { const l = W.dev[id]._rt.logs; return l && (l[FWD] || []).some(e => String(e.msg).includes(p.user)); }); return { ok: !known, why: known ? 'compte supprimé (preuve perdue)' : 'compte jamais créé' }; } if (p.disabled && u.enabled !== false) return { ok: false, why: 'compte toujours actif' }; const inG = (p.notIn || []).filter(n => { const gr = A.groups.find(x => lc(x.name) === lc(n)); return gr && gr.members.some(m => lc(m) === lc(u.sam)); }); return { ok: !inG.length, why: inG.length ? 'encore membre de ' + inG.join(', ') : 'ok' }; };
})(typeof globalThis !== 'undefined' ? globalThis : window);
