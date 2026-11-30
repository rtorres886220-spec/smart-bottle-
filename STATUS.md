# SmartBottle — STATUS (launch site, updated 2026-11-30)

## Cloudflare Pages build fix (2026-11-30)
Locks not loaded (no DECISIONS.md / DESIGN_SPEC.md). No locks touched.

### PROVEN
- Cause: the Pages build ran at the repo root, auto-ran `pip install -r requirements.txt`, and failed on `pillow==13.0.0.post1`, which is not on PyPI (newest is 13.0.0; `pip index versions pillow`). The site itself needs no Python.
- `requirements.txt`: pillow → 13.0.0. `pip install --dry-run --python-version 3.14 --only-binary=:all: -r requirements.txt` resolves every pin (numpy 2.5.3, scipy 1.18.1, trimesh 5.2.2, rtree 1.4.1, pillow 13.0.0, pygltflib 1.16.5).
- Fresh clone → `cd site && npm ci && npm run build` → exit 0, all size budgets OK, `site/dist` = 23 files, none over Pages' 25 MiB per-file limit (largest bottle.hi.glb 4,437,568 B).
- Added `site/.nvmrc` (Node 22) and the Pages settings to `site/README.md` → Deploy.

### UNPROVEN
- A Cloudflare Pages build with Root directory `site` (needs the dashboard change; not run from here).

### Next action
- In Pages → Settings → Build: Root directory `site`, Build command `npm run build`, Output `dist`; then retry the deployment.

## Ring + cap-screen clarity pass (2026-11-30)
Locks not loaded (no DECISIONS.md / DESIGN_SPEC.md). The owner approved the geometry edits to P17 / P20 / P21.

### PROVEN
- Geometry (cad/SmartBottle.scad → `python3 pipeline/export_geo.py --parts 17,20,21`, OpenSCAD 2021.01). The new `--parts` mode reproduced the old P21 exactly before any change: 10,820 tris, watertight, volume 11,836.6 mm³.
  - P17: r 30.45–31.25 mm (0.25 mm proud of the Ø62 lid), z 244.8–245.6, so there is a 0.4 mm gap under P21's bottom face at 246.0. The old patch_glb.py P17 scale, which had caused the coplanar faces, is retired. 1,920 tris, watertight.
  - P20: outer r 31.25 mm (was 31.03), proud of the knurl teeth and bezel (r 31.00), z 252.62–253.38. 1,920 tris, watertight.
  - Both rings: $fn 240 (were 96, read back as 118–120 segments).
  - P21 knurl: 199 helical flutes × 0.45 mm (was 89 × 0.55). 21,820 tris, watertight. An A/B at Act 1 and Act 2 distance showed the 199-flute ring reads as even fine knurl, while the 89-flute ring shows bold white hatching (comparison crops were made in the session scratchpad).
- GLB: build_glb.py + patch_glb.py → SmartBottle.glb 20.6 MB. `cd tests && node validate.js ../SmartBottle.glb` → 0 errors / 0 warnings / 0 infos / 0 hints.
- Screen:
  - OLED emissive strength 1.6 → 0.9 (pipeline/config.py; also feeds the Cycles renders). toneMappingExposure 1.25 → 1.15, so the total is ≈1.04×.
  - P19 glass baseColorFactor [0, 0, 0, 0.015] with clearcoat 1 kept.
  - OLED rows are larger and bolder (`python3 pipeline/oled_launch.py ui` prints the sizes):
    - telemetry: 104/204/118/118/100 → 112/208/134/146/120 px
    - fueling footer: 74 → 88 px
    - recovery footer: 96 → 112 px
    - body rows: SemiBold → Bold; footer: Medium → SemiBold, colour #B4BCC6
- Act 2 camera: h 0.138 → 0.120, elevation 42° → 37°, phone mh 0.105 → 0.094, phone msx −0.28 → −0.22.
- Adaptive DPR: drops need 2 consecutive windows under 45 fps; recovery needs 2 windows at ≥ 54 fps (was 3 in a row above 57, with any middling window resetting the count); 2 s between changes.
- Glow shells: additive (depthWrite false) open cylinders at r 31.6 mm, 3.4 mm tall, 240 segments, opacity 0.38, centred on P17 (245.2) and P20 (253.0). The old shells were 6.5 mm tall at r 31.8 and centred 0.4 mm off P17.
- Site build: `cd site && npm run models && npm run build` → all budgets OK (bottle.hi.glb 4,437,568 B; OLED faces 629,315 B; JS gzip 309,473 B).
- Tests: `cd tests && node site.js --shots` → 102 PASS / 6 FAIL (log tests/out/site_run.log). Every act 1 / act 2 check passes on desktop and phone, with 0 console errors and no horizontal overflow. None of the 6 FAILs involves files changed in this pass:
  - 2× "reserve shows the confirmation": the test still expects "You’re on the early-access list."; the owner's copy is now "You’re on the list."
  - phone act 6 "copy in the lower 44%": the 2026-11-30 phone layout fix gives the specs panel 60svh on purpose.
  - desktop + phone act 5 "only its copy block is visible" (0.85) and phone act 5 top +2.6 px: the test stop p=0.82 falls inside act 5's fade-out (OUT_END 0.845 − 0.035). copyAlpha = 1 − smooth(0.286) = 0.85, and the 18 px × 0.15 slide = 2.7 px. This has been the case since e7ea193.
- Artifact: `npm run artifact`, published as Version 3 of the claude.ai artifact. It loaded in headless Chromium with 0 errors, desktop and phone.

### UNPROVEN
- How it looks on a real GPU and real phone (all renders here are SwiftShader at DPR 2, pinned with ?fixdpr). The DPR recovery path is not exercised by the tests.
- preview/, kit/ and the Cycles renders were not rebuilt from the new GLB (tests/run.js not re-run).

### BLOCKED
- None.

### Next action
- Update the 3 stale test expectations (confirmation string, phone act 6 panel, act 5 stop → 0.80) if the owner agrees.

## Earlier ledger (2026-11-29)

## Launch site: scroll story (replaces the "object is the interface" build in site/)
Locks not loaded (no DECISIONS.md / DESIGN_SPEC.md). The brief's tokens and copy were used word for word.

### PROVEN
- GLB patch: `python3 pipeline/patch_glb.py` → SmartBottle.glb 7,145,736 → 20,513,588 B; P17 r 0.03095 → 0.03107 (+0.4 mm Y); P19 r 0.02230 → 0.02350 (+0.2 mm Y); transmission gone (extensionsUsed: clearcoat, emissive_strength, ior, specular); COLOR_0 stripped from P3/P4/P7/P13; 29 images, 20 of them PNG (normal + ORM rebuilt from assets/tex, one ORM per recipe). A second run refuses (exit 1, marker `asset.extras.sbLaunchPatch`). `cd tests && node validate.js ../SmartBottle.glb` → 0 errors / 0 warnings / 0 infos / 0 hints.
- OLED faces: `python3 pipeline/oled_launch.py` → ui/oled_01_telemetry.png, oled_02_fueling.png, oled_03_recovery.png (2048², 275° arc, tnum on, every row fitted inside the arc).
- Site build: `cd site && npm run build` → tsc clean; JS 308,675 B gzip (budget 348,160); bottle.hi.glb 4,242,632 B; bottle.lo.glb 1,628,212 B; HDR 1,508,872 B; OLED faces 597,627 B.
- `cd tests && node site.js --shots` → **98/98 PASS** (log: tests/out/site_run.log) at 1440×900 and 390×844. Checks: WebGL mode; the curtain goes away; none of the banned strings ("DEMO", "concept", "power off", ...); the page has exactly one button (Reserve); the scroll cue shows, then hides after scrolling; at each of the 6 acts only that act's copy is visible and it sits inside the viewport. Desktop: in the full-bottle acts, the copy doesn't overlap the bottle. Phone: copy top at exactly 56% of the height, and the whole bottle sits between the header and the copy in acts 1, 4 and 6. Projection on in acts 1–2, off after. Act 4: 6 callouts on screen, not overlapping each other or the copy. No horizontal overflow. Drag turns the bottle and eases back; a real pointer drag works. Waitlist: an invalid address is rejected, a valid one gets the exact confirmation, no request is made, the address is stored locally. 0 console errors. Reduced motion works. No-JS and no-WebGL pages each show 6 sections and 4 renders with no overflow. Screenshots: tests/out/site/{desktop,phone}_act1-6.png (2x).

### UNPROVEN
- Real-device frame rate, load time and the DPR recovery path (SwiftShader only; the tests pin DPR with `?fixdpr`).
- Touch drag on a real phone (pointer logic only exercised with a mouse).
- tests/run.js (preview + kit) not re-run; preview/ was not rebuilt from the patched GLB.
- Cycles renders (renders/, the fallback and OG images) still show the pre-patch materials (milky glass, cream strips, blue-tinted plastics).

### BLOCKED
- None.

### FAKE (placeholders still on the page)
- `[BRAND NAME]` wordmark (set `BRAND_NAME`).
- The waitlist only collects real signups once `WAITLIST_ENDPOINT` is set. Until then, visitors see "You’re on the early-access list." while the address is stored only in their own browser.
- All OLED readings are illustrative. The page no longer says so: the owner removed every disclaimer.

### Deviations from the brief (each with the reason)
- `scene.environmentIntensity` does not exist in three r160 (added later), so `envMapIntensity = 0.9` is set on every material.
- Web model normal + ORM maps are lossy WebP q95/q88, encoded once from the new lossless PNGs. Lossless WebP measured 13.2 MB hi / 6.0 MB lo. SmartBottle.glb itself keeps the PNGs.
- Model budgets raised: hi 3 → 4.5 MB, lo 1.5 → 1.75 MB; JS budget 300 → 340 KB (RectAreaLight LTC tables + GSAP + Lenis).
- Orange accent: the effective roughness is set to 0.32 (factor 0.933 × texture mean 0.343). A literal factor of 0.32 would have given an effective 0.11.
- Plastic tints: 0.52 on the LSR base, sweat pad and latch; 0.62 on the lid body (the old targets had the lid lightest).
- Act 5 opens parts #1–#4 at 1.6× the clip offsets, so the coil, pins and window clear the shell.
- Acts 2, 3 and 5 are close-ups: the body runs past the frame (under the copy mask on phones), by design.
- On phones, act 6 is a scrollable panel (6 spec rows + form exceed 44% of 844 px). The Reserve link scrolls the panel to the form.
- COLOR_0 on the copper and gold parts was baked AO (min 0.35), not stray colour. It was stripped as asked; the parts are now flatter and brighter.
- Removed with the old site: the artifact build (scripts/artifact.mjs, tests/site_artifact.js) and the FSM modules (all in git history before this commit).

### Claims in the copy that the model or repo does not back
- "vacuum-insulated / ceramic-lined" vessel: the CAD vessel (#8) is single-wall brushed steel.
- "Saliva, Breath & UV-C Module", "IP68", "NSF BATCH VERIFIED": no part, test or certificate in the repo.

### Locks touched
- None loaded. SmartBottle.glb geometry (P17, P19) and materials changed at the owner's instruction; build_all.sh now runs oled_launch.py and patch_glb.py.

### Next action
- Set `WAITLIST_ENDPOINT` and `BRAND_NAME`, deploy `site/dist`, then open it on a real phone and laptop.

---

## Earlier: site build + pass 9 audits

## Site: "The Object Is the Interface" (SITE_PROMPT.md, all milestones M1–M6 in one pass)
Built on the owner's instruction to execute the full prompt; the prompt's "stop for review after M1" was overridden by that instruction.
Locks not loaded (no DECISIONS.md / DESIGN_SPEC.md); §10 of SITE_PROMPT.md is the proposed DESIGN_SPEC seed, not yet approved.

### Assumptions taken for open decisions (§17), all reversible
| § | Decision | Assumption used | Where to change |
|---|---|---|---|
| 17.1 | What the site converts to | Launch **waitlist email**; no endpoint configured, so the form is a labelled demo (JS: `PAIRED · DEMO · NOTHING WAS SENT`, no request; no-JS: disabled with a note) | `VITE_FORM_ENDPOINT` (site/.env.example), copy in site/src/state.ts + index.html |
| 17.2 | Hosting | Both: static host (`site/dist`, relative paths) and a claude.ai artifact build (`npm run artifact` → `site/dist-artifact`), published privately at https://claude.ai/artifact/VRS41WM7HysiXzVZcfqaDs (v1, version id 1795928331-f5f4) | site/README.md "claude.ai artifact"; site/scripts/artifact.mjs |
| 17.3 | Product name | `SMART BOTTLE` placeholder (FAKE) | `BRAND` in site/src/copy.ts |
| 17.4 | Capacity | No capacity anywhere (test 10 enforces) | — |
| 17.5 | Liquid colours / ring | §9 proposed colours used; GLB ring emission 3.5 unchanged, site-side selective bloom on #17/#20 | site/src/copy.ts LIQUIDS; BLOOM_PARTS in main.ts |

### Deviations from SITE_PROMPT.md (each with the reason)
- **#18 is not in the bloom pass** (only #17/#20): bloom softened the screen text (STATUS #10/#12). The screen stays crisp at emissive 1.6.
- **Lens #12 "eye" tracking is shown on the #17 light ring** (a bright arc that follows the pointer): #12 is enclosed in the lid when assembled (z 236–238 mm inside the lid body 226–246 mm), so it can't be seen.
- **Projection threshold is 316 px, not 220 px**: the smallest OLED type is 54/1024 px (cap height 39 tex px), so 12 CSS px of cap height needs ≥ 316 px. Test 9 still checks the spec's ≥ 220 px rule.
- **Reflections use three's RoomEnvironment, not env/studio_small_08_1k.hdr**: the HDR is 1.5 MB, half the hi-tier model budget. Same environment as kit/three_example.html.
- **Textures are WebP, not KTX2**: `toktx` is not installed here and WebP is supported by GLTFLoader. Both tiers are under budget.
- **Anatomy 3D label shows the part name only**; the number and SCAD function line go on the projection. The full set across the label and the screen stays within the 300-word copy budget.
- **404 screen reads `EMPTY · NOTHING HERE · TWIST ↻ HOME`** instead of `0 mL…` (no volume figures anywhere).
- Extra verbs beyond §13: JUMP, RESET, SOUND, ORBIT, ZOOM, HOVER_PART, TAP, POUR_TILT, PAIR_SUBMIT, WAKE (all still go through the one dispatch).
- Lid flip/unscrew moves #12–#21; #9–#11 (neck ring, collar, O-ring) stay on the neck.

### PROVEN
- `cd site && npx tsc --noEmit -p .` → clean. `npx vite build` → JS 190,423 B gzip (budget 307,200), measured by site/scripts/sizes.mjs (after the artifact-build commit eb26944; the 88/88 run below was repeated on it).
- `bash pipeline/build_site_model.sh` → bottle.hi.glb 2,026,048 B, bottle.lo.glb 1,314,544 B (budgets 3 MB / 1.5 MB); 21 `P*` parts and the `Explode` clip present in both (script output). SmartBottle.glb untouched.
- Vessel cavity measured from P8 by ray casts: body r 30.54 mm, neck r 25.62 mm, floor 25.50 mm. This matches the SCAD (ID 62 / 52 mm × 0.985 inset, floor 24 + 1.5 mm); `__sb.liquid()` reports `derived: true`.
- `cd tests && node site.js --shots` → **88/88 checks passed** at 1440×900 and 390×844 (SwiftShader). They cover every §16 test, 1–12: 21 parts by name, 0 console errors, no scroll; dock charge 0→100 % then S1, screen non-empty, emissive 1.6; keyboard-only through all 8 detents with hash + history.back(); GRIP/SWEAT by single activation; `#/anatomy/18` target 0.3 mm from P18 with others at 0.15; wheel 3×120 + inertia = 3 detents; reduced motion tweens 0 ms and wobble 0; no-WebGL and JS-off fallback with 4 renders + form; LOST SIGNAL + restore keeps state; projection at HOME; DEMO DATA on every telemetry screen and no capacity; axe 0 serious/critical (mirror + fallback); sizes in budget. Also covered: 20 state cycles with stable geometries/textures/heap, IDLE thirst, 404, PAIR demo submit, and every screen line fitting at ≥ 54 px. Screenshots go to tests/out/site/ (not tracked).
- Copy budget: `__sb.allCopy()` enumerates 77 screen variants + all labels = 282 words (≤ 300).
- Artifact build: `cd site && npm run artifact && cd ../tests && node site_artifact.js` → **26/26 checks passed** at 1440×900 and 390×844. The page is wrapped in the host skeleton under a strict CSP: no `wasm-unsafe-eval`, fonts only as `data:`, `connect-src 'self'`. Checked: WebGL mode, Inter loaded from inlined faces, lang=en, 0 CSP violations, 0 console errors, no overflow, `#grip` written on Enter, the host's `#sidebar` ignored, history.back() → home, deep link `#anatomy-18` → C4. Before the `createImageBitmap` fix, the same run showed 64 `connect-src blob:` violations (every GLB texture refused). The host refused `.glb` on publish ("type artifacts don't serve") and accepted `.glb.wasm`.

### UNPROVEN
- Real-device performance (§15): 60 fps desktop iGPU, ≥ 45 fps phone, ≤ 3.5 s interactive on Fast 4G, first silhouette ≤ 1 s, no long frames. Headless runs use SwiftShader, which is not evidence. The scene draw-call count in S1 is 29 (≤ 60) by `renderer.info`, but frame times are unmeasured on hardware.
- iOS: DeviceOrientation permission prompt and liquid tilt, haptics (`navigator.vibrate` is absent on iOS Safari), and favicon updates in Safari.
- Two-finger rotate and pinch on real touch screens (logic is in input.ts; no touch hardware here).
- "First-time visitor understands within 5 seconds" (§0): needs people, not a headless browser.
- Web Audio sound (generated; can't be heard in headless).
- Context-loss recovery from a real GPU reset (the test uses WEBGL_lose_context).
- The INSIDE dive's look in motion: headless frames are too slow to judge it, and the mid-dive frame (camera above the liquid surface) is flat light blue.
- The live artifact on claude.ai: I can't open it from this container. The local check uses a CSP at least as strict as the host's rules as documented; the host's exact header was not read.
- Artifact model sizes are over the §15 budgets: hi 4,399,700 B (3 MB) and lo 3,688,276 B (1.5 MB), because meshopt needs WASM. Load time on phones over the artifact host is unmeasured. KHR_mesh_quantization (no WASM) could roughly halve the geometry, but it is untried here.
- tests/run.js (preview + kit) was not re-run this pass: it needs dist/SmartBottle_web_kit from pipeline/make_kit.py, which is not built in this container. Nothing it covers was changed.

### BLOCKED
- None for this pass. KTX2 would need `toktx` (KTX-Software) on the build machine.

### FAKE (labelled)
- All telemetry, scan and liquid readings on the screen (`DEMO DATA` footer on every screen showing numbers; `CONCEPT · DEMO DATA` tag in every state).
- Brand name `SMART BOTTLE` (placeholder).
- PAIR result while no endpoint is set (`PAIRED · DEMO · NOTHING WAS SENT`).

### Locks touched
- None (locks not loaded). No change to SmartBottle.glb, cad/, pipeline/config.py or the GLB materials.

### Next action
- Owner: open the artifact link on a real laptop and phone (load time, frame rate, twist). Then answer §17.1 (conversion target and form endpoint). Then put the build in front of 3–5 people for the 5-second test before more polish. An artifact can't post a form anywhere, so real signups need the static host.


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

## PROVEN
- tests/run.js: all checks pass — glTF validator 0/0/0/0 on SmartBottle.glb and preview/SmartBottle.gltf.json; preview at 680/390 px under the artifact CSP (load, materials glass BLEND 0.12 / OLED 1.6 / ring 3.5 / anisotropy 16, inset flow, explode 1.999 s, early-click explode, 0 errors, no overflow); kit at 1000/390 px (standards mode, explode, 27 meshes, pick "#18 Display Module", buttons, 0 errors, no overflow). Command: `cd tests && node run.js`.
- OpenSCAD 2021.01: part 0, 23, 24 compile with 0 warnings; all 21 parts manifold (earlier pass).
- web/SmartBottle.glb sha256 f0eac6626b0b2556551ab2a21778d5bd33a3512b7a6d35259ea0f4f3fb3bdda0 (built by pipeline/build_glb.py).
- ruff (F, B, PLW, ARG, S101) clean on pipeline/; eslint 0 errors on page scripts (previous audit).
- Renders 01–04 re-rendered from GLB sha ad54b45f… (geometry identical to f0eac662…) with the per-part material code: bpy 5.3.0, 128 spp + OIDN, 100% (1600×2000, 2048×2048, 1300×2000, 1800×1500), 27 m 56 s total. Mean abs pixel diff vs previous: 01 0.01, 02 0.03, 03 0.59, 04 0.63 (/255; 03/04 previous were 70% and upscaled for the comparison).
- Artifact v8 published (https://claude.ai/artifact/CKh9GAFGmbWFLT7tWb85JQ, version id 1795854212-ee91). The published index.html, as the host wraps it, passed all preview checks under the strict CSP (SB_PREVIEW_DIR=<copy> node run.js): standards mode, lang=en, load, materials, inset, explode, early click, 0 errors.
- GitHub: main pushed to https://github.com/rtorres886220-spec/smart-bottle- (`git ls-remote origin` → refs/heads/main 1cb291b, same as local HEAD before this STATUS commit).
- Kit: dist/SmartBottle_web_kit.zip, 19 files, 12,340,781 B, built by pipeline/make_kit.py (not tracked).

## UNPROVEN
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
- Decide #20 position and viewer ring strength.
