# Audit graphique

_Généré par `node tests/ui/ui-audit.js` — 2026-12-21 23:45_

99 écrans, 2264 éléments interactifs vérifiés, 29 menus du clic droit, 66 fenêtres d’application.

## 2 anomalie(s)

### Accueil · fenêtre thèmes — élément recouvert

```
button.btn.small « Appliquer » — recouvert par div.actions « Fermer » (471, 771)
button.btn.small « Aperçu de l’animation affichée pour une note de 10 » — recouvert par div.actions « Fermer » (590, 771)
button.btn.small « Appliquer » — recouvert par div.actions « Fermer » (776, 771)
button.btn.small « Aperçu de l’animation affichée pour une note de 10 » — recouvert par div.actions « Fermer » (895, 771)
```

Capture : `tests/.audit/Accueil_fen_tre_th_mes_l_ment_recouvert.png`

### Poste physique · PC-01 — élément recouvert

```
div.rjack.rj45 « Carte réseau Ethernet0 » — recouvert par div.rigplug « Câble réseau, Entrée pour débrancher » (505, 247)
div.rjack.dp « Sortie vidéo » — recouvert par div.rigplug « Câble vidéo, Entrée pour débrancher » (574, 238)
```

Capture : `tests/.audit/Poste_physique_PC_01_l_ment_recouvert.png`
