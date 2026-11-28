# SmartBottle web kit

Interactive 3D model of the 24 oz smart bottle concept, ready to drop into a web build.

## Run it

Browsers block loading a `.glb` straight from disk, so serve the folder:

```bash
cd SmartBottle_web_kit
python3 -m http.server 8000
```

Then open:
- http://localhost:8000/index.html: full showcase page (model-viewer 3.5.0): orbit, zoom, Assembled / Exploded / Cap close-up / Reset, screen inset, render gallery.
- http://localhost:8000/three_example.html: minimal Three.js 0.160 starter: OrbitControls, animated explode, Cap close-up, tap a part to see its name (the see-through glass is skipped, so tapping the screen names #18).

Both pages load their 3D library from cdn.jsdelivr.net, so they need internet access.

## Files

| File | What it is |
|---|---|
| `SmartBottle.glb` | The model: 21 named parts (`P1_Dock` … `P21_KnurlRing`), PBR materials, embedded textures, one animation `Explode` (0 s assembled → 2 s exploded) |
| `index.html` | model-viewer showcase page |
| `three_example.html` | Three.js integration example |
| `img/` | JPEGs used by `index.html` |
| `renders_full/` | Blender Cycles PNG renders at full resolution (01 1600×2000, 02 2048×2048, 03 1300×2000, 04 1800×1500) |
| `screens/` | The 3 OLED UI textures, 2048×2048 PNG |
| `source/SmartBottle.scad` | Parametric OpenSCAD source (`-D part=k` renders part k) |

## Model facts

- Units are metres, +Y is up, and the front (latch) faces +Z in glTF.
- Explode: drive the `Explode` clip's time from 0 to 2 s.
  - In model-viewer: `mv.animationName = 'Explode'; mv.pause(); mv.currentTime = t`.
  - In Three.js: `action.time = t; mixer.update(0)`.
- Extensions used: KHR_materials_clearcoat, emissive_strength, ior, specular, transmission. Three.js r150+ and model-viewer 3.x support all of them.
- Validated with the Khronos glTF validator: 0 errors and 0 warnings.

## Limits (concept model, not production)

- All telemetry on the screens is demo data.
- Lid parts 9–21 were modeled for looks. The threads are plain rings, and there is no battery or wiring.
- The vessel is single-wall and holds about 585 mL, not a true 24 oz.
- Textures are from ambientCG (CC0).
