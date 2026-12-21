/* ============================================================================
   Graphismes : « complets » ou « légers », pour que le jeu reste fluide sur un PC modeste.
   Réglage (clé `gfx` du stockage du jeu) : 'auto' (défaut), 'full' ou 'light'.
   En automatique, on passe en léger si la machine s'annonce très petite (2 cœurs ou 2 Go au plus, économiseur de données)
   ou si l'écran d'entrée mesure des images trop lentes (retenu pour la session).
   « Léger » : classe `gfx-light` sur <html> (aucune animation décorative, pas de halo animé), scène d'entrée immobile et sans zoom.
   Le décor 3D lui-même ne coûte rien à l'affichage : ce sont des images calculées à l'avance, sans 3D en direct ni flou CSS.
   ============================================================================ */
(function (g) {
'use strict';
const SIM = g.SIM, UI = SIM.ui = SIM.ui || {}, Game = SIM.game, doc = g.document;
const G = UI.gfx = {};
const KEY = 'gfx', SLOW = 'edivn-gfx-lent';
const NAMES = { auto: 'Auto', full: 'Complets', light: 'Légers' };
G.MODES = ['auto', 'full', 'light'];
G.setting = () => { const v = Game.store.get(KEY); return G.MODES.indexOf(v) >= 0 ? v : 'auto'; };
const smallMachine = () => { const n = g.navigator || {}; return (n.hardwareConcurrency > 0 && n.hardwareConcurrency <= 2) || (n.deviceMemory > 0 && n.deviceMemory <= 2) || !!(n.connection && n.connection.saveData); };
let slow = false; try { slow = g.sessionStorage.getItem(SLOW) === '1'; } catch (e) { /* stockage indisponible */ }
G.light = () => { const s = G.setting(); return s === 'light' || (s === 'auto' && (slow || smallMachine())); };
G.apply = () => { if (doc) doc.documentElement.classList.toggle('gfx-light', G.light()); return G.light(); };
G.set = v => { Game.store.set(KEY, G.MODES.indexOf(v) >= 0 ? v : 'auto'); return G.apply(); };
G.next = () => G.MODES[(G.MODES.indexOf(G.setting()) + 1) % G.MODES.length];
G.label = () => { const s = G.setting(); return 'Graphismes : ' + NAMES[s] + (s === 'auto' ? (G.light() ? ' (légers)' : '') : ''); };
/* mesure faite par l'écran d'entrée : n'agit qu'en automatique ; renvoie true s'il faut alléger maintenant */
G.reportSlow = () => { if (G.setting() !== 'auto') return false; slow = true; try { g.sessionStorage.setItem(SLOW, '1'); } catch (e) { /* ignoré */ } return G.apply(); };
if (doc) G.apply();
})(typeof window !== 'undefined' ? window : globalThis);
