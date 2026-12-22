/* ============================================================================
   Illustrations 3D de l'interface (assets/ui, embarquées dans UI.ART par build.js) : équipements, chapitres, sites, niveaux, modes, coupes.
   UI.artImg(nom, classes) : une <img> décorative (texte alternatif vide), ou null avec #legacy ou sans l'image ; l'appelant garde alors son dessin d'origine.
   ============================================================================ */
(function (g) {
'use strict';
const UI = g.SIM.ui = g.SIM.ui || {};
UI.artImg = function (name, cls, attrs) {
  const doc = g.document; if (!doc || !UI.ART || !UI.ART[name] || !doc.documentElement.classList.contains('v3ui')) return null;
  return UI.h('img' + (cls || ''), Object.assign({ src: UI.ART[name], alt: '', draggable: false, decoding: 'async' }, attrs || {}));
};
})(typeof window !== 'undefined' ? window : globalThis);
