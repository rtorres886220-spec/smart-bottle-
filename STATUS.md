# SmartBottle — STATUS (pass 9 + audit, 2026-11-27)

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
| 9 | Live preview showed a blank 3D model: the artifact's security policy blocks fetch() of data: URIs, and the glTF stored its mesh buffer and textures as data:/blob: (reproduced in Playwright with a strict CSP: the fetch was refused and the load timed out) | `web/pipeline/split_ext.py` writes the buffer to SmartBottle.buf.wasm (the server refused .bin) and the textures to tex/t00–t32 as separate same-origin files | Validator 0/0/0/0; Playwright with the same CSP: load event, 0 console errors; published as v3 |
| 10 | OLED screen blurry and unreadable in the web viewer (user report): the screen covers ~300 px, the small text lines were too fine, emissive strength 2.8 clipped under ACES, and the close-up camera was held back by the default minimum zoom | oled_ui.py type enlarged with a fit check per row and a tighter glow; viewer sets emissive to 1.2 at load; min-camera-orbit 0.12 m; Cap close-up camera at 24° / 0.16 m (0.27 m when the viewer is portrait); shots 01 and 02 re-rendered | Playwright with a strict CSP: model loads, emissiveStrength 1.2, 0 errors, overflowX 0 at desktop and 390 px; screenshots are readable; validator 0/0/0/0; only tex t29 changed; published as v4/v5 |
| 11 | At full-bottle zoom the screen covers ~90 px (user screenshot, 648×466 viewer), too few pixels for any texture to be readable | Corner copy of the cap screen in the viewer (200 px desktop, 84 px under 520 px); tap opens it full size; hidden when the camera is under 0.4 m | Playwright at 680 px and 390 px with a strict CSP: visible at home view, dialog opens, hidden after Cap close-up, shown after Reset, 0 errors, overflowX 0; published as v6 |
| 12 | User: screen blurry, cyan halos #17/#20 missing, camera too steep | #19 refractive sapphire (transmission 1, IOR 1.77) replaced with non-refractive architectural glass: GLB alpha BLEND 0.12, roughness 0.02, clearcoat 1, no transmission; Cycles mix(Transparent, Glossy r0.01) by 0.1+0.9×LayerWeight(0.08).Fresnel. #18 emission 2.8→1.6 (GLB, Cycles, viewer override removed); baked arc bloom and text glow removed from oled_ui.py; viewer texture anisotropy 16×. #17/#20 emission 4.5→3.5. Viewer Cap close-up 66°→45° elevation (rings were on the side wall, hidden from 66°). Cycles: DOF explicitly off, 100% res, cap 2048×2048; render-only 0.02 mm lift of #19 (delta_location) because its underside is coplanar with the #18 top at 254.2 mm and, once transparent, rays crossing that plane hit #18's stretched side wall (vertical streaks; bisected: gone with glass hidden, still there with pure Transparent, gone with lift). GLB/SCAD geometry unchanged (patch_glass.py edits materials + one texture only) | gltf-validator 0/0/0/0; viewer reports glass BLEND a0.12, AMOLED 1.6, rings 3.5, emissiveMap anisotropy 16; Playwright 680/390 px strict CSP 0 errors, overflowX 0, inset flow passes; Cycles 01 1600×2000 + 02 2048×2048, 128 spp, 20 m 23 s, log shows sapphire-arch + GLASS LIFT; published as v7 (1795796656-9e9e) |
| 8 | STATUS claim "pad 0.8 mm proud" was actually 0.75 (0.05 embed) | Fixed by #1 | Pad now exactly 1.8 − 1.0 = 0.8 |

## PROVEN
- All 21 parts + material export compile locally (`openscad -D part=k`), rc 0, watertight (trimesh); CGAL parts report "Simple: yes".
- openscad-web design CDLFamPoSIDsOpvi synced via check_model: bbox 90×90×267.9, volume 384,206.8 mm³ vs local per-part sum 384,206.4.
- web/SmartBottle.glb (sha256 a1bb12be…71ce, 7,480,104 B): 33 textures, 22 materials, 46,932 tris, 2 s explode anim.
- Renders re-run from that GLB (bpy 5.3.0, 128 spp + OIDN, 70%): mean abs pixel diff vs pre-audit 0.02–0.15 / 255.
- web/SmartBottle.glb after pass 12 (sha256 ad54b45f…c315, 7,145,864 B), produced by pipeline/patch_glass.py from the v6 GLB.
- Preview https://claude.ai/artifact/CKh9GAFGmbWFLT7tWb85JQ v6: loads in headless Chromium (model-viewer 3.5.0 served locally because jsdelivr is blocked in this sandbox), all 4 buttons and zoom dialog work.

- web/dist/SmartBottle_web_kit.zip (11,151,014 B, 24 files): GLB ad54b45f…, model-viewer index.html, Three.js 0.160 three_example.html, README. Headless Chromium at 1000 and 390 px via $S/glass/kit.js: both pages load, explode reaches 2.0 s / 1.0, picking returns '#8 Inner Vessel', 0 errors, overflowX 0.

## UNPROVEN
- Web kit on the user's machine with real CDN access (CDN routed to local copies in tests).
- Live artifact page in a real browser/GPU (tested here only in headless Chromium/SwiftShader against local files).
- Anisotropy 16× is set through a model-viewer private symbol (no public API); silently skipped if a future model-viewer changes it.
- #20 location conflict: user describes #20 as an inner ring around the sapphire edge; the model has it on the outer bezel wall (r 30.3–31.0 mm, z 252.6–253.4). Not moved; awaiting user decision.
- openscad-web assembly `manifold:false` — union of touching parts (contact faces); every individual part is manifold.

## FAKE (labelled demo data)
- All telemetry values on the 3 OLED screens.

## Deviations (unchanged from pass 9)
- Arc 12 → 7:30 (225°) vs "78%"; height +1.9 mm; latch top 243.8; darker lid/latch/pad tints; Blender box tile ×10 vs GLB 30 mm; bevel shader-only; ambientCG textures.

## Locks touched
- Locks not loaded (no DECISIONS.md / DESIGN_SPEC.md). Interface overlaps removed were 0.02–0.05 mm, not specified dimensions.

## Next action
- Open v7 on a real device; decide #20 location (outer wall as modeled vs inner ring at sapphire edge as described) and ring strength in the viewer (3.5 reads pale cyan under ACES).
