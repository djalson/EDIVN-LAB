/* Lecteurs réseau posés par la GPO (P:, S:, R:) : visibles, utilisables dans cmd et PowerShell, avec les droits du serveur et l'état réel du réseau.
   Et cohérence des tickets : chaque poste de domaine a de quoi ouvrir un dossier partagé à l'écran (lecteur ou raccourci). */
const S = require('./load')(); const T = require('./term')(S);
let bad = 0, n = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('ÉCHEC ' + m); } };
const fresh = () => { const W = S.buildHealthyWorld({ seed: 7 }); return { W, e: T.mk(W) }; };
const shell = (e, d, mode) => { const sh = S.emu.openWinShell(e, d, { mode: mode || 'cmd' }); return c => { const r = sh.exec(c); return { t: r.out.map(x => x.t).join('\n'), cwd: sh.cwd, ok: r.ok }; }; };

{ const { W, e } = fresh(); const c = shell(e, 'PC-01');
  ok(/^S:\s+\\\\SRV-FIC\\Compta/m.test(c('net use').t.replace(/^OK\s+/gm, '')), 'net use : S: est le partage Compta');
  const a = c('dir S:\\').t, b = c('dir \\\\SRV-FIC\\Compta').t; const lines = t => t.split('\n').filter(x => /^\d\d\//.test(x)).join('\n');
  ok(/budget-2026\.xlsx/.test(a) && lines(a) === lines(b), 'dir S:\\ liste la même chose que dir \\\\SRV-FIC\\Compta, dates comprises');
  ok(c('S:').cwd === 'S:\\' && c('cd Factures').cwd === 'S:\\Factures' && c('cd ..').cwd === 'S:\\', 'S: puis cd : le dossier courant suit le lecteur');
  ok(W.observedOk('share:PC-01:\\\\SRV-FIC\\Compta', 0), 'lire S: vaut l’ouverture du partage pour clore un ticket');
  ok(c('echo bonjour > S:\\essai.txt').ok !== false && /bonjour/.test(c('type \\\\SRV-FIC\\Compta\\essai.txt').t) && /essai\.txt/.test(c('dir S:\\').t), 'écrire sur S: écrit sur le serveur');
  ok(!Object.keys(W.d('PC-01')._rt.userFiles || {}).some(k => /essai/.test(k)), 'rien n’est écrit sur le poste');
  ok(/chemin d’accès spécifié est introuvable/.test(c('dir X:').t) && !/volume/.test(c('dir X:').t), 'dir X: : lettre sans lecteur');
  const root = c('dir C:\\').t; ok(/Répertoire de C:\\/.test(root) && !/<DIR> +\.\.?$/m.test(root) && /5 Rép\(s\)/.test(root), 'dir C:\\ : la racine n’a ni « . » ni « .. »');
  const p = shell(e, 'PC-01', 'ps'); ok(/budget-2026\.xlsx/.test(p('Get-ChildItem S:\\').t) && /True/.test(p('Test-Path S:\\Factures').t) && p('Set-Location S:').cwd === 'S:\\', 'PowerShell : Get-ChildItem, Test-Path et Set-Location sur S:');
}
{ const { W, e } = fresh(); const c = shell(e, 'PC-02'); W.d('SRV-FIC').win.shares.find(s => s.name === 'RH').perms = [{ who: 'Tout le monde', access: 'Read' }]; W.touch('acl');
  ok(/Accès refusé/.test(c('echo x > R:\\essai.txt').t) && !/refusé/.test(c('dir R:\\').t), 'partage RH en lecture seule : R: se lit, l’écriture est refusée');
}
{ const { W, e } = fresh(); const c = shell(e, 'PC-01'); W.d('PC-01').ifaces.Ethernet0.cable.plugged = false; W.touch('cable');
  ok(/chemin réseau/.test(c('dir S:\\').t) && /Non disponible +S:/.test(c('net use').t), 'câble débranché : S: ne répond plus, net use le dit indisponible'); W.d('PC-01').ifaces.Ethernet0.cable.plugged = true; W.touch('cable');
  ok(/budget-2026/.test(c('dir S:\\').t), 'câble rebranché : S: répond de nouveau');
}
{ const { W } = fresh(); Object.keys(W.dev).map(id => W.d(id)).filter(d => d.kind === 'win' && d.win.domain && d.user && !d.win.ad).forEach(d => {
  const l = S.emu.win.driveMaps(d).map(m => m.unc).concat((d.win.links || []).map(x => x.path)); ok(l.length > 0, d.id + ' : un dossier partagé est visible à l’écran');
  l.forEach(u => ok(S.ad.shareAccess(W, d.id, u, 'read').ok, d.id + ' : ' + u + ' s’ouvre sur le réseau sain')); }); }
console.log(n + ' contrôles, ' + bad + ' échec(s)'); process.exit(bad ? 1 : 0);
