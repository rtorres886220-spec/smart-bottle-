# SMART BOTTLE: the object is the interface

A single-page WebGL site whose whole interface is the SmartBottle model (build spec: `../SITE_PROMPT.md`).
There is no page: a bottle in a void, operated by twisting, gripping, pouring and taking it apart.

## Run

```bash
cd site
npm install
npm run models          # SmartBottle.glb -> public/models/bottle.{hi,lo}.glb + manifest.json, renders -> public/img
npm run dev             # http://localhost:5173
npm run build           # dist/ (runs `models` if missing), then prints sizes against the budgets
```

`npm run build` type-checks (`tsc --noEmit`), bundles with Vite, and runs `scripts/sizes.mjs`, which exits 1 if JS (gzip)
or a model tier is over budget.

## Deploy

`dist/` is static and uses relative paths (`base: './'`), so it works from any static host or sub-path
(Netlify, Vercel, GitHub Pages, S3). Serve `.glb` as `model/gltf-binary`. No server code.

Conversion endpoint (owner decision, SITE_PROMPT §17.1): set `VITE_FORM_ENDPOINT` (copy `.env.example` to `.env`, or export it) (any form service that
accepts a POST with an `email` field) and rebuild. While it is empty, the PAIR form is a **demo**: with JavaScript it
shows `PAIRED · DEMO · NOTHING WAS SENT` and makes no request; without JavaScript the form is disabled and labelled.

### claude.ai artifact (§17.2 option B)

```bash
npm run artifact        # dist-artifact/: the same site, shaped for the artifact host
cd ../tests && node site_artifact.js   # serves it the way that host does (skeleton wrap + strict CSP) and checks it
```

The host differs from a static host in five ways, and the artifact build handles each:
- **No `.glb` files:** the models ship as `bottle.{hi,lo}.glb.wasm`. The bytes are the same; the loader only reads bytes.
- **No WASM compile:** the models are built without meshopt (`build_models.mjs --no-meshopt`). The decoder is loaded only
  when a file uses it. The cost is size: hi is 4.40 MB and lo is 3.69 MB, against 2.03 / 1.31 MB with meshopt.
- **No `blob:`/`data:` fetches:** GLB textures are decoded straight from the buffer with `createImageBitmap`
  (`src/gltfImages.ts`, used in both builds). three's default path would `fetch()` a `blob:` URL.
- **Fonts may only be `data:` URIs:** the woff2 faces are inlined, and the stylesheet goes inline in the page.
- **Only a plain `#name` reaches the page:** links are `#grip` and `#anatomy-18`, and both forms are read. Unknown hashes
  (the host's own, e.g. `#sidebar`) are ignored, so the 404 state does not exist in this build.

The host wraps the page in its own `<!doctype>`/`<head>`/`<body>`, so `scripts/artifact.mjs` strips those tags.

## Controls

| Verb | Mouse / trackpad | Touch | Keyboard |
|---|---|---|---|
| Twist the dial (8 detents) | wheel / trackpad scroll; horizontal drag on the cap | two-finger rotate; horizontal swipe on the cap | ← → |
| Jump to a detent | | | 1–8 |
| Open / select (flip button) | click the latch or the cap | tap the cap | Enter, Space |
| Back | | | Esc |
| Orbit | drag the body | one-finger drag | |
| Zoom (clamped) | ctrl + wheel (pinch) | pinch | |
| GRIP / SWEAT scan | press and hold the strips / pad | hold | hold Space, or Enter once |
| Pour | drag a liquid into the neck; drag the lid down to empty | same | 1 water, 2 electrolyte, 3 protein, 0 empty |
| Explode (ANATOMY) | vertical drag | vertical drag | E, ↑ ↓ |
| Part fly-to | click a part | tap a part | Tab to a part, Enter |
| Sound (off by default) | the speaker icon on the screen | tap the icon | M |
| Reset | | | R |
| Wake from OFF | click | tap | any key |

Every verb also has a real `<button>` in the DOM mirror (`index.html`), which is the screen-reader path, the
crawlable content and the no-WebGL page. A keyboard-focused mirror control shows as a chip, and the light ring brightens.

Deep links: `#/`, `#/grip`, `#/sweat`, `#/pour`, `#/anatomy`, `#/anatomy/1` … `#/anatomy/21`, `#/inside`, `#/pair`, `#/off`.
Anything else is the 404 state. `?tier=high|med|low` forces a quality tier; `?test` exposes `window.__sb` for the tests.

## Architecture

```
index.html        fallback page + a11y mirror + crawlable copy (one document for all three)
src/main.ts       boot, quality tiers, dock-charge loader (real byte progress), selective bloom, frame loop
src/state.ts      typed FSM: states, verbs, hash/history, screens, titles, announcements, idle/away
src/input.ts      pointer / touch / wheel / keys / device tilt -> verbs
src/bottle.ts     GLB parts by name, explode clip, lid rig, picking, x-ray, rim highlight, dimming, effects
src/oled.ts       the cap screen as a live CanvasTexture (Inter, tabular numerals, vector glyphs)
src/hud.ts        the projection (§6) and 3D-anchored labels, an orthographic pass in CSS px
src/liquid.ts     vessel profile measured from P8 by ray casts, fill-plane liquid, wobble, x-ray / rim shader
src/rings.ts      #17 / #20 light-blade pattern shader (fill, spin, tick, gaze)
src/rig.ts        camera springs, orbit, zoom, the INSIDE dive path
src/chrome.ts     live title, live favicon, sensor-light cursor
src/a11y.ts       mirror wiring, throttled live region
src/audio.ts      opt-in Web Audio (generated, −18 dBFS)
src/fallback.ts   no-WebGL / failed load / lost context
src/copy.ts       every visible string (word budget is checked in one place)
src/sources.ts    the three liquids in POUR
```

## Tests

```bash
cd site && npm run build
cd ../tests && npm install && node site.js --shots   # screenshots -> tests/out/site/
```

Headless Chromium renders with SwiftShader (software). Its frame rates are **not** performance evidence; real-device
performance is unproven until it is measured on hardware (SITE_PROMPT §15).
