#!/bin/sh
# Remplace assets/entry/ par le contenu d'un dossier de calques (manifest.json + *.webp), puis vérifie par une construction.
# Usage : tools/sync-entry-assets.sh /home/user/blend/out   (ou .../out_placeholder)
set -e
SRC="$1"
[ -n "$SRC" ] && [ -f "$SRC/manifest.json" ] || { echo "usage : $0 <dossier contenant manifest.json et les *.webp>" >&2; exit 2; }
ls "$SRC"/*.webp >/dev/null 2>&1 || { echo "aucun .webp dans $SRC" >&2; exit 2; }
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; DST="$ROOT/assets/entry"
rm -rf "$DST"; mkdir -p "$DST"
cp "$SRC"/manifest.json "$SRC"/*.webp "$DST"/
echo "copié : $(ls "$DST" | wc -l) fichiers, $(du -sk "$DST" | cut -f1) Kio dans $DST"
cd "$ROOT" && node build.js | grep -i "entrée 3D"
