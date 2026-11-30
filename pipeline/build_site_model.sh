#!/usr/bin/env bash
# Builds the launch site's assets from the patched SmartBottle.glb (pipeline/patch_glb.py):
#   site/public/models/bottle.{hi,lo}.glb + manifest.json, env/ (studio HDR), oled/ (3 screen faces), img/ (renders).
# Usage: bash pipeline/build_site_model.sh   (run `npm install` in site/ first)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
P="$ROOT/site/public"
node "$ROOT/site/scripts/build_models.mjs" "$ROOT/SmartBottle.glb" "$P/models"
mkdir -p "$P/env" "$P/oled" "$P/img"
cp "$ROOT/env/studio_small_08_1k.hdr" "$P/env/"
cp "$ROOT"/ui/oled_0[1-3]_*.png "$P/oled/"
# Fallback page / OG images: the web JPEGs of renders 01-04 (single source: preview/img).
cp "$ROOT"/preview/img/0[1-4]_*.jpg "$P/img/"
