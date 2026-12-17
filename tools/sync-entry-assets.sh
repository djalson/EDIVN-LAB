#!/bin/sh
# Remplace assets/entry/ par le contenu d'un dossier de calques (manifest.json + *.webp, et av/ pour les variantes d'avatar), puis vérifie par une construction.
# Usage : tools/sync-entry-assets.sh /home/user/blend/out_v4   (ou .../out_v3_placeholder, ou l'ancien .../out sans variantes)
# Avec des variantes (manifest.looks + dossier av/) : les calques d'avatar de base (avatar_body, avatar_head, avatar_arm_*) ne sont pas copiés,
# car ils doivent être identiques à la variante du look par défaut (un écart est signalé, la variante fait foi). Plafond de poids vérifié par build.js (2,0 Mo avec variantes, 1,6 Mo sans).
set -e
SRC="$1"
[ -n "$SRC" ] && [ -f "$SRC/manifest.json" ] || { echo "usage : $0 <dossier contenant manifest.json et les *.webp (et av/)>" >&2; exit 2; }
ls "$SRC"/*.webp >/dev/null 2>&1 || { echo "aucun .webp dans $SRC" >&2; exit 2; }
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; DST="$ROOT/assets/entry"
HAS_AV=0; [ -d "$SRC/av" ] && grep -q '"looks"' "$SRC/manifest.json" && HAS_AV=1
if [ "$HAS_AV" = 1 ]; then
  DEF="$(node -e 'const m=require(process.argv[1]);const d=m.looks.default;process.stdout.write([d.hoodie,d.skin,d.hair].join(" "))' "$SRC/manifest.json")"
  set -- $DEF; DH="$1"; DS="$2"; DC="$3"
  chk() { [ -f "$SRC/$1" ] && [ -f "$SRC/av/$2" ] && ! cmp -s "$SRC/$1" "$SRC/av/$2" && echo "AVERTISSEMENT : $1 diffère de av/$2 (look par défaut) ; la variante av/ est utilisée." >&2 || true; }
  chk avatar_body.webp "body_$DH.webp"; chk avatar_head.webp "head_${DC}_$DS.webp"
  for i in 0 1 2 3; do chk "avatar_arm_$i.webp" "arm_${DH}_${DS}_$i.webp"; done
fi
mkdir -p "$DST"; find "$DST" -mindepth 1 -delete
cp "$SRC"/manifest.json "$DST"/
for f in "$SRC"/*.webp; do
  b="$(basename "$f")"
  if [ "$HAS_AV" = 1 ]; then case "$b" in avatar_body.webp|avatar_head.webp|avatar_arm_[0-9].webp) continue;; esac; fi
  cp "$f" "$DST"/
done
[ "$HAS_AV" = 1 ] && { mkdir -p "$DST/av"; cp "$SRC"/av/*.webp "$DST/av/"; }
echo "copié : $(find "$DST" -type f | wc -l) fichiers, $(du -sk "$DST" | cut -f1) Kio dans $DST"
cd "$ROOT" && node build.js | grep -i "entrée 3D"
