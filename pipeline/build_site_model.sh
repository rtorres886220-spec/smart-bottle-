#!/usr/bin/env bash
# Builds site/public/models/bottle.{hi,lo}.glb from the untouched SmartBottle.glb (SITE_PROMPT §13).
# Usage: bash pipeline/build_site_model.sh   (run `npm install` in site/ first)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
node "$ROOT/site/scripts/build_models.mjs" "$ROOT/SmartBottle.glb" "$ROOT/site/public/models"
# Fallback page / OG images: the web JPEGs of renders 01-04 (single source: preview/img).
mkdir -p "$ROOT/site/public/img" && cp "$ROOT"/preview/img/0[1-4]_*.jpg "$ROOT/site/public/img/"
