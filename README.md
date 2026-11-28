# SmartBottle

Concept 24 oz smart water bottle: parametric OpenSCAD model, a glTF web model with an exploded-view animation,
Blender Cycles showcase renders, and a downloadable web kit.

## Layout

| Path | What it is |
|---|---|
| `cad/SmartBottle.scad` | The only CAD source. `-D part=k` renders part k, `part=24` the material export layout |
| `assets/geo/` | Per-region STLs split from `part=24`, plus `layout.json` (regions, grid, explode offsets echoed by the SCAD) |
| `assets/tex/` | ambientCG 2K maps (Color, NormalGL, Roughness, Metalness) used by the GLB |
| `ui/` | The three 2048 × 2048 OLED screen textures (demo telemetry) |
| `SmartBottle.glb` | The web model: 21 parts, 22 materials, 33 textures, `Explode` clip 0 → 2 s |
| `preview/` | The claude.ai artifact page; the model is split into `.gltf.json` + `.buf.wasm` + `tex/` for the artifact's CSP |
| `story/` | Scroll-story page: fixed three.js canvas, scroll-keyed pose and explode, drag with inertia, idle turntable. Loads the split model and images from its own folder, else from `../preview/` (serve the repo root over HTTP; publish them next to it) |
| `renders/` | Cycles renders (`*_rgba.png` intermediates are not tracked) |
| `kit/` | Sources for the web kit that only live in the kit (README, Three.js example) |
| `dist/` | Built kit and zip (not tracked; `pipeline/make_kit.py`) |
| `pipeline/` | Build scripts; `config.py` holds the shared look constants (emission, glass) |
| `tests/` | Headless Chromium checks and the Khronos glTF validator |
| `env/` | Studio HDRI for the renders |

## Build

Requirements: OpenSCAD 2021.01, Python 3.13 with `pip install -r requirements.txt`, the Inter font
(`SB_FONT_DIR` if not in `/usr/share/fonts/opentype/inter`), Node 22 and Playwright with Chromium for the tests,
and `bpy==5.3.0` for renders.

```bash
pipeline/build_all.sh
```

`build_all.sh` runs SCAD → STLs → screens → GLB → preview files → web images → kit → tests. Each step can also be run
on its own; see the usage line at the top of each script. Two runs give byte-identical STLs and GLB
(`export_geo.py` fixes the triangle order, which OpenSCAD changes from run to run).

Renders take about 35 minutes on CPU:

```bash
python3 pipeline/render_cycles.py SmartBottle.glb env/studio_small_08_1k.hdr renders all 128 100
python3 pipeline/composite.py renders && python3 pipeline/web_images.py && python3 pipeline/make_kit.py
```

## Tests

```bash
cd tests && npm install && node run.js
```

Validates `SmartBottle.glb` and `preview/SmartBottle.gltf.json`, then checks the preview page under the artifact's
strict CSP (680 and 390 px), the story page under the same CSP (1280, 680 and 390 px, plus reduced motion and the repo-root fallback) and the kit
pages (1000 and 390 px). `--only=preview|story|kit` runs one group. CDN libraries are served from `tests/node_modules`,
so no network is needed. `--shots` saves screenshots to `tests/out/`.

## Status

See `STATUS.md` for what is proven, unproven and still open.
