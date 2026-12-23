/* ============================================================================
   Fiche d'intervention : ce que le technicien remplit avant de fermer un ticket résolu.
   Le jeu sait déjà noter la MANIÈRE (indices, actions dangereuses, coupures inutiles, clôtures prématurées).
   La fiche note la COMPRÉHENSION : quelle était la cause racine, et quelle correction la traite durablement.
   Aucune dépendance au DOM : testable sous Node (tests/report.js).

   - La bonne réponse est la cause (ou la correction) de la panne jouée. Les autres viennent de src/content/34-decoys.js :
     des pannes qui donnent le même symptôme, ou des soupçons écrits à la main pour ce ticket. Une panne sans entrée
     (scénario importé) se rabat sur ses voisines de catalogue : mêmes compétences, mêmes équipements.
   - Barème : cause mal identifiée −10 par panne (plafond −20), correction mal identifiée −5. Rien en mode guidé.
     La fiche ne fait JAMAIS échouer un ticket réparé : elle ne peut pas faire passer une note validée sous le seuil.
     Elle départage les étoiles, et un « Parfait » exige une fiche juste.
   - Une cause mal identifiée renvoie la panne en révision (src/engine/83-campaign.js) et ne compte pas pour la maîtrise.
   ============================================================================ */
(function (g) {
'use strict';
const SIM = g.SIM, U = SIM.U, F = SIM.fault, Game = SIM.game;
const R = SIM.report = {};
R.CAUSE_COST = 10; R.CAUSE_CAP = 20; R.FIX_COST = 5;
R.CHOICES = 4;

const norm = s => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();
/* Texte d'une proposition : les premières phrases entières, sans les parenthèses longues ni dépasser la longueur utile. Quatre explications de cinq lignes ne se
   comparent pas, et la bonne se repérerait à sa taille ; l'explication complète reste dans le débrief. */
R.BRIEF = 170;
R.brief = function (t) {
  const parts = String(t || '').replace(/ \([^()]{26,}\)/g, '').replace(/\s+/g, ' ').trim().match(/.+?(?:[.!?](?=\s+[A-ZÀ-Ý«0-9])|$)/g) || ['']; let out = parts[0].trim();
  for (const p of parts.slice(1)) { if ((out + ' ' + p.trim()).length > R.BRIEF) break; out += ' ' + p.trim(); }
  return out;
};
/* texte proposé pour une panne instanciée : sa version courte (A(…) de src/content/34-decoys.js) quand elle existe, sinon le début du texte du catalogue */
R.text = function (inst, field) {
  const vars = inst.vars || {}, keys = Object.keys(vars).map(k => (vars[k] || {}).key);
  const a = ((SIM.DECOYS && SIM.DECOYS.short || {})[inst.id] || []).find(x => x[field] && (!x.key || keys.indexOf(x.key) >= 0));
  return a ? F.subst(a[field], vars) : R.brief(inst[field]);
};
/* deux propositions qui disent la même chose avec d'autres mots : le joueur les écarterait ensemble */
const words = t => { const o = new Set(); (norm(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').match(/[a-z0-9][a-z0-9.\/-]{3,}/g) || []).forEach(w => o.add(w.replace(/[.\/-]+$/, '').replace(/(es|s|e)$/, ''))); return o; };
R.alike = function (a, b) { const x = words(a), y = words(b); if (!x.size || !y.size) return false; let n = 0; x.forEach(w => { if (y.has(w)) n++; }); return n / Math.min(x.size, y.size) >= 0.6; };
const samsOf = i => Object.keys(i.vars || {}).map(k => (i.vars[k] || {}).sam).filter(Boolean);
/* variante d'une panne qui parle des mêmes machines et de la même personne que la panne jouée : sinon la bonne réponse se repère au nom du poste du ticket */
function aligned(d, devs, seed, key, sams) {
  const C = SIM.camp, s = seed + '|' + d.id; const has = c => Object.keys(c).some(k => (d.vary[k][c[k]] || {}).key === key);
  let i = key ? null : F.instantiate(d, s), dv = i && C ? C.devsOf(i).filter(x => devs.indexOf(x) >= 0).length : -1;
  if (d.vary && (C || key)) F.variantCombos(d, 24).forEach(c => { if (key && !has(c)) return; const j = F.instantiate(d, s, c); const n = (C ? C.devsOf(j).filter(x => devs.indexOf(x) >= 0).length : 0) + (samsOf(j).some(x => (sams || []).indexOf(x) >= 0) ? 0.5 : 0); if (n > dv) { i = j; dv = n; } });
  return i;
}
/* Fausses réponses préparées pour cette panne (src/content/34-decoys.js) : [{ from, cause, solution }]. Une panne du même ticket n'en fait jamais partie. */
R.decoys = function (inst, excludeIds, seed) {
  const blocks = (SIM.DECOYS && SIM.DECOYS.byId || {})[inst.id] || []; const devs = SIM.camp ? SIM.camp.devsOf(inst) : []; const out = [], seen = {};
  const keys = Object.keys(inst.vars || {}).map(k => (inst.vars[k] || {}).key).filter(Boolean);
  blocks.forEach(b => {
    if (b.when) { const m = b.when.split('='); if (m[1].split('|').indexOf(String(F.subst('{{' + m[0] + '}}', inst.vars))) < 0) return; }
    b.near.forEach(n => {
      const only = n.slice(-1) === '!'; if (only) n = n.slice(0, -1);   /* « ! » : cause seulement */
      const own = n[0] === '#', p = n.split(':'), id = own ? inst.id : p[0], key = own ? n.slice(1) : p[1];
      if (seen[id + ':' + (key || '')] || (own ? keys.indexOf(key) >= 0 : id === inst.id || excludeIds.indexOf(id) >= 0)) return;
      const d = SIM.faults.find(x => x.id === id); if (!d) return; seen[id + ':' + (key || '')] = 1;
      const i = aligned(d, devs, seed, key, samsOf(inst)); if (i) out.push({ from: n, cause: R.text(i, 'cause'), solution: only ? '' : R.text(i, 'solution'), inst: i });
    });
    b.d.forEach(x => out.push({ from: 'main', cause: x[0] ? F.subst(x[0], inst.vars || {}) : '', solution: x[1] ? F.subst(x[1], inst.vars || {}) : '' }));
  });
  return out;
};
/* pannes voisines d'une panne instanciée, de la plus proche à la plus lointaine */
R.neighbours = function (inst, excludeIds, seed) {
  const C = SIM.camp; const mine = (inst.skills || []).filter(s => s !== 'diag'); const devs = C ? C.devsOf(inst) : [];
  const myCh = C ? C.faultChapter(inst.def || inst) : 0;
  const rows = [];
  SIM.faults.forEach(d => {
    if (excludeIds.indexOf(d.id) >= 0 || d.id === inst.id) return;
    if (d.kind === 'setup') return;   /* une mission de mise en place n'a pas de « cause » : jamais proposée comme mauvaise réponse */
    if ((d.track || '') !== ((inst.def || inst).track || '')) return;   /* chaque parcours garde ses propres voisines (docs/CHANTIERS.md) */
    if (/^multi_/.test(d.id) && !/^multi_/.test(inst.id)) return;   /* une chaîne « trois causes cumulées » se repère au premier coup d'œil */
    const i = aligned(d, devs, seed), dv = C ? C.devsOf(i).filter(x => devs.indexOf(x) >= 0).length : 0;
    const shared = (d.skills || []).filter(s => mine.indexOf(s) >= 0).length;
    const ch = C ? C.faultChapter(d) : 0;
    rows.push({ inst: i, later: ch > myCh ? 1 : 0, score: shared * 3 + dv * 2 + (ch === myCh ? 2 : ch < myCh ? 1 : -4) - Math.abs((d.level || 1) - (inst.level || 1)) * 0.5 });
  });
  /* parcours de sécurisation : une cause d'un chapitre à venir ne sert de fausse réponse que s'il n'y a pas assez de pannes déjà au programme */
  const tier = (inst.def || inst).track && rows.filter(r => !r.later).length >= R.CHOICES - 1;
  rows.sort((a, b) => (tier ? a.later - b.later : 0) || b.score - a.score || (a.inst.id < b.inst.id ? -1 : 1));
  return rows.map(r => r.inst);
};
/* Critère de clôture affiché dans le ticket (« Pour clôturer : … ») : celui que la panne déclare (verifyText), sinon le critère par défaut
   du moteur dit en clair — un test réussi depuis le poste du demandeur APRÈS la correction. Ne nomme ni la cause ni la commande. */
const PROOF = [
  [/^http:[^:]+:(https?:\/\/[^*]+)/, m => 'Rouvre ' + m[1] + ' dans le navigateur d’un poste, PC-01 par exemple.'],
  [/^use:([^:]+):screen$/, m => 'Regarde l’écran de ' + m[1] + ' : Windows doit s’afficher.'],
  [/^write:([^:]+):([^:]+):([^*]+)\/\*$/, m => 'Ouvre une session ' + m[2] + ' sur ' + m[1] + ' (mot de passe dans Identifiants) et enregistre un fichier dans ' + m[3] + '.'],
  [/^run:([^:]+):(.+)$/, m => 'Lance ' + m[2] + ' à la main sur ' + m[1] + ' : le fichier attendu doit apparaître.']
];
R.closeText = function (inst) {
  if (inst.verifyText) return inst.verifyText;
  for (const p of inst.verify || []) for (const [re, say] of PROOF) { const m = re.exec(p); if (m) return say(m); }
  const hosts = []; (inst.probes || []).forEach(p => { const h = p.from || p.host || p.client; if (h && hosts.indexOf(h) < 0) hosts.push(h); });
  if (inst.verify && inst.verify.length) return 'Constate le retour à la normale sur l’équipement concerné.';
  const from = hosts.join(' ou '), only = l => (inst.probes || []).filter(p => !p.hidden).every(p => l.indexOf(p.t) >= 0);
  if (hosts.length && only(['gpo', 'gpfetch'])) return 'Rouvre la session sur ' + from + ', puis regarde si les réglages attendus sont là.';
  if (hosts.length && only(['ssh'])) return 'Refais depuis ' + from + ' la connexion SSH qui échouait, jusqu’à l’ouverture de la session.';
  if (hosts.length && only(['vpn', 'vpnuse'])) return 'Reconnecte le VPN depuis ' + from + (inst.probes.some(p => p.t === 'vpnuse') ? ', puis rouvre une ressource de Toulouse.' : '.');
  if (hosts.length && (inst.probes || []).some(p => p.not && !p.hidden)) return 'Refais depuis ' + from + ' l’essai décrit dans le ticket : ce qui doit s’ouvrir s’ouvre, ce qui doit être bloqué l’est.';
  if (hosts.length) return 'Refais depuis ' + from + ' ce qui échouait.';
  return 'Vérifie que ça remarche sur l’équipement concerné.';
};
/* une question : la bonne réponse + (CHOICES − 1) fausses, textes tous différents, ordre tiré par la graine.
   pools : listes de candidats, de la plus crédible à la moins crédible ; on ne passe à la suivante que si la précédente ne suffit pas. */
function question(id, label, help, inst, field, pools, others, rng) {
  const good = R.text(inst, field); const seen = [norm(good)]; const wrong = [];
  const take = (n, strict) => {
    if (wrong.length >= R.CHOICES - 1) return; const t = n.from ? n[field] : R.text(n, field); if (!t || seen.indexOf(norm(t)) >= 0) return;
    if (others.some(o => R.alike(t, o[field]))) return;   /* vraie pour une autre panne du même ticket */
    if (strict && wrong.some(w => R.alike(w.text, t))) return;
    seen.push(norm(t)); wrong.push({ text: t, from: n.from || n.id });
  };
  pools.forEach(p => { if (wrong.length >= R.CHOICES - 1) return; const l = rng.shuffle(typeof p === 'function' ? p() : p); l.forEach(n => take(n, true)); l.forEach(n => take(n)); });
  const opts = rng.shuffle([{ text: good, good: true }].concat(wrong)).map((o, i) => ({ id: 'o' + (i + 1), text: o.text, good: !!o.good }));
  return { id, label, help, part: inst.id, kind: field === 'cause' ? 'cause' : 'fix', options: opts.map(o => ({ id: o.id, text: o.text })), answer: opts.find(o => o.good).id };
}
/* Les questions de la fiche d'une mission terminée et résolue ; null sinon (un ticket abandonné n'a pas de fiche : le débrief donne la cause). */
Game.Mission.prototype.reportSpec = function () {
  if (this._report !== undefined) return this._report;
  if (!this.result || this.result.kind !== 'resolved') return (this._report = null);
  if (this.parts.some(p => (p.def || p).kind === 'setup')) return (this._report = null);   /* mise en place : rien n'était cassé, pas de cause à identifier */
  const rng = U.rng('report|' + this.seed + '|' + this.fault.id); const ids = this.parts.map(p => p.id); const qs = [];
  const multi = this.parts.length > 1;
  this.parts.forEach((pt, i) => {
    let near = null; const nb = (a, b) => () => (near = near || R.neighbours(pt, ids, this.seed)).slice(a, b);
    const pools = [R.decoys(pt, ids, this.seed), nb(0, 9), nb(9)], others = this.parts.filter(p => p !== pt);
    qs.push(question('cause' + i, multi ? 'Cause racine n° ' + (i + 1) : 'Quelle était la cause racine ?', multi ? 'Ce ticket cachait ' + this.parts.length + ' pannes. Laquelle de ces causes en faisait partie ?' : 'Ce qui était réellement cassé, pas le symptôme décrit par le demandeur.', pt, 'cause', pools, others, rng));
    if (!multi) qs.push(question('fix' + i, 'Quelle correction traite cette cause durablement ?', 'La correction qui évite que la panne revienne, pas un contournement.', pt, 'solution', pools, others, rng));
  });
  return (this._report = { questions: qs });
};
/* Dépôt de la fiche : answers = { idQuestion: idOption }. Ajuste la note de la mission (une seule fois). Sans appel, la note reste celle de la réparation. */
Game.Mission.prototype.fileReport = function (answers) {
  const spec = this.reportSpec(); const r = this.result;
  if (!spec || !r || r.report) return r && r.report || null;
  answers = answers || {};
  const rows = spec.questions.map(q => ({ id: q.id, kind: q.kind, part: q.part, label: q.label, chosen: answers[q.id] || null, answer: q.answer, ok: answers[q.id] === q.answer,
    chosenText: (q.options.find(o => o.id === answers[q.id]) || {}).text || null, answerText: q.options.find(o => o.id === q.answer).text }));
  const causeKo = rows.filter(x => x.kind === 'cause' && !x.ok).length, fixKo = rows.filter(x => x.kind === 'fix' && !x.ok).length;
  let pen = this.mode.hintsFree ? 0 : Math.min(R.CAUSE_CAP, causeKo * R.CAUSE_COST) + fixKo * R.FIX_COST;
  const before = r.note;
  /* la fiche ne fait pas échouer un ticket réparé */
  if (before >= Game.PASS) pen = Math.min(pen, before - Game.PASS); else pen = 0;
  r.score.report = -pen; r.note = r.total = Math.max(0, before - pen);
  r.passed = r.kind === 'resolved' && r.note >= Game.PASS; r.stars = r.passed ? Game.starsOf(r.note) : 0;
  r.perfect = r.kind === 'resolved' && r.note === 100 && !causeKo && !fixKo; r.tier = Game.tierOf(r.note);
  r.report = { rows, causeOk: causeKo === 0, fixOk: fixKo === 0, allOk: causeKo === 0 && fixKo === 0, penalty: pen, guided: !!this.mode.hintsFree };
  return r.report;
};
})(typeof globalThis !== 'undefined' ? globalThis : window);
