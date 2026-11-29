#!/usr/bin/env bash
# Full rebuild except the Cycles renders: SCAD -> STLs -> screens -> GLB -> preview files -> web images -> kit -> tests.
# Renders (about 35 min on CPU) are a separate step:
#   python3 pipeline/render_cycles.py SmartBottle.glb env/studio_small_08_1k.hdr renders all 128 100
#   python3 pipeline/composite.py renders && python3 pipeline/web_images.py && python3 pipeline/make_kit.py
set -euo pipefail
cd "$(dirname "$0")/.."
python3 pipeline/export_geo.py
python3 pipeline/oled_ui.py ui
python3 pipeline/oled_launch.py ui
python3 pipeline/build_glb.py
python3 pipeline/patch_glb.py
rm -rf preview/tex && python3 pipeline/glb2ext.py SmartBottle.glb preview
python3 pipeline/web_images.py
python3 pipeline/make_kit.py
(cd tests && node run.js)
