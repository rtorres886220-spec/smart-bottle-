# SmartBottle — STATUS (pass 9 + audits, updated 2026-11-28)

## Audit findings → fixes
| # | Finding (how found) | Fix | Verified by |
|---|---|---|---|
| 1 | Built-in part overlaps: #5/#6 14.5 mm³, #5/#7 15.4, #14/#15 9.4, #15/#16 0.42 (pairwise manifold3d intersection of all 21 local STLs) | BIA_EMBED 0.02→0, PAD_EMBED 1.05→1.0, BUTTON_EMBED 0.05→0, accent depth +0.05→+ACCENT_EMBED(0) | Re-intersect: 0.027 / 0.002 / 0.000 / 0.000 mm³ (tessellation noise); `openscad -D QA_LID=true` with [14,15],[15,16] added → volume 0.0 |
| 2 | GLB mesh P13_LidPCB_1 not watertight, 8 open faces (trimesh after vertex merge); cause: `area_faces>1e-9` filter in build_glb.py | Drop only index-collapsed faces; zero-area faces borrow neighbour normal | All 27 GLB primitives watertight |
| 3 | gltf-validator info UNUSED_MESH_TANGENT | Tangents written only for normal-mapped materials | Validator 0 errors / 0 warnings / 0 infos / 0 hints |
| 4 | #5 DLC effective metallic 0.770 vs spec 0.78 (JPEG bleed in ORM B channel) | metal_factor 0.78/0.987 | Decoded texture × factor = 0.781; roughness 0.435 (spec 0.42–0.46) |
| 5 | Preview: Exploded button left parts assembled (currentTime = duration wraps to 0 on looping clip) | Clamp to duration − 0.001 | Playwright: currentTime 1.999 desktop + phone |
| 6 | Preview: exploded stack cropped (camera kept assembled target) | Target 0.27 m, radius 1.95 m, max orbit 3 m | Screenshot shows dock → bezel |
| 7 | Preview: "Â·" mojibake, no viewport meta | Added charset + viewport; hint hidden < 720 px | Playwright text check; 0 console errors; overflowX 0 at 390 px |
| 8 | STATUS claim "pad 0.8 mm proud" was actually 0.75 (0.05 embed) | Fixed by #1 | Pad now exactly 1.8 − 1.0 = 0.8 |
| 9 | Live preview showed a blank 3D model: the artifact's security policy blocks fetch() of data: URIs, and the glTF stored its mesh buffer and textures as data:/blob: (reproduced in Playwright with a strict CSP: the fetch was refused and the load timed out) | `web/pipeline/split_ext.py` writes the buffer to SmartBottle.buf.wasm (the server refused .bin) and the textures to tex/t00–t32 as separate same-origin files | Validator 0/0/0/0; Playwright with the same CSP: load event, 0 console errors; published as v3 |
| 10 | OLED screen blurry and unreadable in the web viewer (user report): the screen covers ~300 px, the small text lines were too fine, emissive strength 2.8 clipped under ACES, and the close-up camera was held back by the default minimum zoom | oled_ui.py type enlarged with a fit check per row and a tighter glow; viewer sets emissive to 1.2 at load; min-camera-orbit 0.12 m; Cap close-up camera at 24° / 0.16 m (0.27 m when the viewer is portrait); shots 01 and 02 re-rendered | Playwright with a strict CSP: model loads, emissiveStrength 1.2, 0 errors, overflowX 0 at desktop and 390 px; screenshots are readable; validator 0/0/0/0; only tex t29 changed; published as v4/v5 |
| 11 | At full-bottle zoom the screen covers ~90 px (user screenshot, 648×466 viewer), too few pixels for any texture to be readable | Corner copy of the cap screen in the viewer (200 px desktop, 84 px under 520 px); tap opens it full size; hidden when the camera is under 0.4 m | Playwright at 680 px and 390 px with a strict CSP: visible at home view, dialog opens, hidden after Cap close-up, shown after Reset, 0 errors, overflowX 0; published as v6 |
| 12 | User: screen blurry, cyan halos #17/#20 missing, camera too steep | #19 refractive sapphire (transmission 1, IOR 1.77) replaced with non-refractive architectural glass: GLB alpha BLEND 0.12, roughness 0.02, clearcoat 1, no transmission; Cycles mix(Transparent, Glossy r0.01) by 0.1+0.9×LayerWeight(0.08).Fresnel. #18 emission 2.8→1.6 (GLB, Cycles, viewer override removed); baked arc bloom and text glow removed from oled_ui.py; viewer texture anisotropy 16×. #17/#20 emission 4.5→3.5. Viewer Cap close-up 66°→45° elevation (rings were on the side wall, hidden from 66°). Cycles: DOF explicitly off, 100% res, cap 2048×2048; render-only 0.02 mm lift of #19 (delta_location) because its underside is coplanar with the #18 top at 254.2 mm and, once transparent, rays crossing that plane hit #18's stretched side wall (vertical streaks; bisected: gone with glass hidden, still there with pure Transparent, gone with lift). GLB/SCAD geometry unchanged (patch_glass.py edits materials + one texture only) | gltf-validator 0/0/0/0; viewer reports glass BLEND a0.12, AMOLED 1.6, rings 3.5, emissiveMap anisotropy 16; Playwright 680/390 px strict CSP 0 errors, overflowX 0, inset flow passes; Cycles 01 1600×2000 + 02 2048×2048, 128 spp, 20 m 23 s, log shows sapphire-arch + GLASS LIFT; published as v7 (1795796656-9e9e) |
| 13 | Code audit 2026-11-28 (ruff, eslint, OpenSCAD warnings, file/reference scan, headless checks): no version control; build inputs and tests only in a temporary scratchpad; kit page in quirks mode; Exploded ignored before load; Three.js labels and picking; Cycles box/bevel leaking through shared materials; outdated page copy; dead code and duplicated constants | See "Code audit fixes" below | tests/run.js 40 checks (2 validator, 2×7 preview, 2 early click, 2×11 kit); commits 69faee2..HEAD. Note: the Phase 1 commit message says 37 checks; the count at that commit was 38 |

## Code audit fixes (2026-11-28)
- Repo: git in web/ (commits 44c6917 snapshot → Phase 0 69faee2 → Phase 1 8a17aa6 → Phases 2-4 f91e2eb → renders and v8 publish). Pushed to github.com/rtorres886220-spec/smart-bottle- (main).
- Build inputs in the repo: assets/tex (4 maps × 8 ambientCG sets), assets/geo (27 STLs + layout.json), tests/.
- Deterministic build: export_geo.py (SCAD part=24 → ordered STLs + echoed layout/explode offsets) → build_glb.py. Two OpenSCAD runs → byte-identical STLs; two builds → identical GLB sha f0eac662….
- Pre-change rebuild check: build_glb.py on the old STLs reproduced the v7 GLB with 0 differences (nodes, materials, 33 images, all buffers, animation), also after the build_glb.py refactor.
- New GLB vs v7: positions/normals equal, UV noise ≤ 9.3e-6, 28 of ~60k tangent corners flipped handedness at degenerate-UV vertices (P5 20, P7 2, P13 6); validator 0/0/0/0.
- Pages: doctype + lang; Exploded-before-load replays after load; one load handler; copy corrected (7.1 MB, 45° elevated, emission 3.5, non-refractive glass, no glow, ~585 mL vs 24 oz spec, full-res renders).
- three_example: glass not pickable (tap on screen → "#18 Display Module"), labels split ("#2 LSR Base"), no "_1" suffix, Reset duplicate and window.__sb removed, drag cancels fly-to, DPR on resize.
- Cycles: per-part material copies (gold box only on #4/#13, bevel only on #7; #12 lens no longer box-projected); GLB normal strengths kept (0.10–0.25) instead of a forced 0.2.
- Removed: 10 unused materials, 19 unused SCAD variables (27 STLs re-exported identical), patch_glass.py, split.py, studio_viewer.html, test_viewer.html, amoled_ui.png, previews/.
- Single sources: cad/SmartBottle.scad (/home/user/SmartBottle.scad is a symlink), pipeline/config.py (emission, glass), explode offsets and grid from SCAD echo.

## Story page (2026-11-28, branch claude/zen-thompson-4hjsuw)
New `story/index.html`: three 0.160.0 + GSAP 3.12.5/ScrollTrigger + Lenis 1.1.22. Five sections (Overview, Anatomy, Cap & Display, Base & Sensors, Specs) with
scroll-keyed x/y/scale/rotation/pivot, a 3-stack explode (base −, vessel +, lid +) read from the Explode clip's end keyframes (checked against the
node extras at load), six callouts, hand-rolled drag rotation with inertia, idle turntable with snap, HUD, glow follow, background-word parallax.
Emission and glass values are untouched (GLB / config.py only).
- Deviations from the build prompt, each found while checking: (1) Lenis 1.1.22 (newest 1.1.x); (2) the auto-fit is gated by a `fit` channel that is 1 only in
  Anatomy (an unconditional fit would cap the 3.6× Cap close-up at 1.53); (3) phones fit the stack to 0.66 H (not 0.86) with Anatomy y −.12H, because the
  copy panel covered the lid callouts; (4) Base & Sensors uses rx +.45 and eBase 1 (the planned −.55 / .6 showed only the dock underside, so the coil was hidden);
  (5) the fling test asserts that friction slows the spin rather than decay under 0.1 rad/s, because SwiftShader renders at ~3 fps and dt is capped at 50 ms;
  (6) test fling events are dispatched inside the page, because Playwright input arrives ~1 s apart at that frame rate; (7) getCoalescedEvents is secure-context only,
  so on http the page falls back to the plain event.

## Story page smoothness audit (2026-11-28)
Fixes in `story/index.html`:
- Model never loaded when story/ was served from the repo (no model files in story/): it now tries `SmartBottle.gltf.json`, then `../preview/`; same for the cap image; file:// shows how to serve it.
- Drawing buffer and overlays sized from the canvas (100lvh), not innerHeight, so a phone toolbar showing or hiding no longer reallocates the WebGL buffer mid-scroll; buffer is set only when size or ratio changes.
- Render on demand: the scene is drawn only when a transform, explode, glow or size changed (settled Anatomy draws nothing).
- Shaders compiled (`compileAsync`) and all 33 textures uploaded (`initTexture`) before the model is shown; canvas fades in.
- Pixel ratio capped at 2x and ~3.7 MP; steps down by 0.125 (floor 1x) when frame times spread above the display interval.
- Removed per-frame cost: backdrop-filter on phone copy panels, animated blur on callout labels, unchanged style writes (cached), per-frame allocations (keyframes into reused objects), a mid-frame offsetWidth read, and the non-passive window touchmove listener that could hold touch scrolling.
- HUD now follows the model every frame (was 30 Hz); text still refreshes at 30 Hz.
- Scroll source is Lenis' sub-pixel value; scroll snap-back uses px/s (was px/frame); quaternions renormalised; follow rate 11/s with Lenis lerp 0.1 (was 7.5 and 0.085) to cut the double-smoothing lag.
- Import map moved before any module fetch; three modules preloaded; GSAP/Lenis deferred; background word centred (its wrapper had no height, so it sat at the top).

## PROVEN
- tests/run.js: 87/87 pass (40 earlier + 47 story checks; new: settled scene stops rendering, story served from the repo root loads model and image from ../preview/). Command: `cd tests && node run.js` → "all checks passed". Story checks at 1280/680/390 px under the
  artifact CSP: standards mode + lang, load, Overview assembled with HUD, fling spins (|w| 20.4) and slows, still drag → w 0, Anatomy fully exploded and stack ≤ 0.86 H
  (1280: 0.861 at the 0.5% tolerance), six callouts visible in the viewport at p .86, Cap pivot .250 + screen copy, tap on the screen → "#18 Display Module", Base eBase 1,
  Specs assembled, no overflow, 0 console errors; reduced motion: no idle spin, no Lenis. Screenshots (`--shots`) inspected at all three widths.
- Per-frame main-thread cost, before (9dd031f) vs after, Chrome CDP Performance counters with WebGL draw calls stubbed so headless runs at 60 fps, 1280x800, 6 s per phase
  (probe script in the session scratchpad, not committed): settled Anatomy 1.00 → 0 layouts/frame, 1.00 → 0 style recalcs/frame, 1.53 → 0.12 ms script/frame;
  scrolling 1.00 → 0.87 layouts/frame, 1.45 → 1.32 ms script/frame, 2.6 → 2.2 ms task/frame.
- Earlier suite (unchanged): glTF validator 0/0/0/0 on SmartBottle.glb and preview/SmartBottle.gltf.json; preview at 680/390 px under the artifact CSP (load, materials glass BLEND 0.12 / OLED 1.6 / ring 3.5 / anisotropy 16, inset flow, explode 1.999 s, early-click explode, 0 errors, no overflow); kit at 1000/390 px (standards mode, explode, 27 meshes, pick "#18 Display Module", buttons, 0 errors, no overflow). Command: `cd tests && node run.js`.
- OpenSCAD 2021.01: part 0, 23, 24 compile with 0 warnings; all 21 parts manifold (earlier pass).
- web/SmartBottle.glb sha256 f0eac6626b0b2556551ab2a21778d5bd33a3512b7a6d35259ea0f4f3fb3bdda0 (built by pipeline/build_glb.py).
- ruff (F, B, PLW, ARG, S101) clean on pipeline/; eslint 0 errors on page scripts (previous audit).
- Renders 01–04 re-rendered from GLB sha ad54b45f… (geometry identical to f0eac662…) with the per-part material code: bpy 5.3.0, 128 spp + OIDN, 100% (1600×2000, 2048×2048, 1300×2000, 1800×1500), 27 m 56 s total. Mean abs pixel diff vs previous: 01 0.01, 02 0.03, 03 0.59, 04 0.63 (/255; 03/04 previous were 70% and upscaled for the comparison).
- Artifact v8 published (https://claude.ai/artifact/CKh9GAFGmbWFLT7tWb85JQ, version id 1795854212-ee91). The published index.html, as the host wraps it, passed all preview checks under the strict CSP (SB_PREVIEW_DIR=<copy> node run.js): standards mode, lang=en, load, materials, inset, explode, early click, 0 errors.
- GitHub: main pushed to https://github.com/rtorres886220-spec/smart-bottle- (`git ls-remote origin` → refs/heads/main 1cb291b, same as local HEAD before this STATUS commit).
- Kit: dist/SmartBottle_web_kit.zip, 19 files, 12,340,781 B, built by pipeline/make_kit.py (not tracked).

## UNPROVEN
- Story page on a real GPU and phone: actual frame rate, whether the GPU-side fixes (render on demand, no backdrop blur, pixel cap, adaptive ratio, buffer not resized on toolbar change, shader warm-up) remove visible jank, feel of the follow/inertia values, touch drag vs. scroll. Headless SwiftShader cannot measure GPU smoothness (~3 fps with draws on).
- Story page published as a private artifact, https://claude.ai/artifact/RBn4jB2i34KistQ4U2jCKy (v1, version id 1795874925-ee44; page + split model, 33 textures, cap image). Not yet opened on a real browser/phone.
- Story keyframe values are tuned against headless screenshots only.
- Live artifact and kit on a real browser/GPU with the real CDN (tested in headless Chromium/SwiftShader with local library copies).
- Anisotropy 16× uses a model-viewer private symbol; silently skipped if a future model-viewer changes it.
- tests/package.json pins model-viewer 3.5.0 next to three 0.160.0 with legacy-peer-deps; model-viewer's bundle carries its own three, so the peer range does not apply (checked: same bundle bytes as earlier tests).

## BLOCKED
- None.

## FAKE (labelled demo data)
- All telemetry values on the 3 OLED screens.

## Deviations (unchanged)
- Arc 12 → 7:30 (225°) vs "78%"; height +1.9 mm; latch top 243.8; darker lid/latch/pad tints; Blender box tile ×10 (100 mm) vs GLB 30 mm; bevel shader-only; ambientCG textures.
- Cycles normal-map strength now follows the GLB (0.10–0.25); pass-9 task 3.3 had asked for 0.2 on box parts. To restore: set the NORMAL_MAP strength to 0.2 in the box branch of render_cycles.py.

## Open decisions (owner)
- #20 position: outer bezel wall as modelled (r 30.3–31.0, z 252.6–253.4) or inner ring at the sapphire edge as described.
- Ring brightness in the viewer: 3.5 reads pale cyan under ACES; recommendation 1.6 in the viewer only.
- #11 O-ring material: currently Plastic012A matte polymer; the removed dedicated option was DEFAULT silicone O-ring #3A3D42, metallic 0, roughness 0.6.
- Capacity: model holds ~585 mL (19.8 fl oz) vs the 24 oz (710 mL) spec; relabelled, not resized.
- Lid band in shot 02 reads lighter grey than the concept.

## Locks touched
- Locks not loaded (no DECISIONS.md / DESIGN_SPEC.md). No specified dimension changed; SCAD edits removed unused variables only (geometry re-export identical).

## Next action
- Serve the repo root (`python3 -m http.server` in the repo, open /story/) on a real browser and phone, check smoothness and tune the feel; then decide #20 position and viewer ring strength.
