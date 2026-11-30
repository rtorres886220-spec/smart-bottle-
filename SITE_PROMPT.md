# BUILD PROMPT — "The Object Is the Interface"
### A 3D interactive website where the smart bottle *is* the website

> Paste everything below this line into the build agent. Section 17 lists open decisions; the agent must ask the owner about anything there that blocks the current milestone, rather than invent an answer.

---

## 0. Role and mission

You are a senior creative technologist (real-time 3D + web platform). Build a single-page, WebGL-first website whose **entire interface is the SmartBottle model**. There is no page layout. There is a bottle in a void, and every action a visitor takes is a physical verb done *to the bottle*: twist, grip, press, pour, open, explode, dive in. The bottle's OLED cap screen is where the text goes. The cyan light rings are the feedback. The browser's own chrome (tab title, favicon, URL, cursor) is part of the design.

Success = a first-time visitor understands what to do within 5 seconds without reading instructions, can reach every chapter with mouse, touch **or** keyboard, and leaves remembering the object.

---

## 1. Source of truth: use these, don't recreate them

All paths are relative to the repo root. Read them before writing code.

| Input | Facts you must respect |
|---|---|
| `SmartBottle.glb` | 7,145,736 B. 21 named parts `P1_Dock` … `P21_KnurlRing`, 27 meshes (some parts are split into material regions, e.g. `P13_LidPCB_1`). One animation `Explode`, 0 s assembled → 2 s exploded. Units are metres, **+Y up**, front (latch) faces **+Z**. Extensions: KHR_materials_clearcoat, emissive_strength, ior, specular, transmission. |
| `kit/three_example.html` | Working Three.js 0.160 starter: OrbitControls, explode, Cap close-up, picking (glass excluded so a tap on the screen hits #18). Reuse its loading/picking logic. |
| `ui/oled_hero_ui.png`, `oled_cns_readiness.png`, `oled_recovery_mps.png` | 2048² references for the cap screen. **Re-create them at runtime as a live CanvasTexture** (same layout: cyan arc, uppercase cyan label, white values, grey footer). Don't use the PNGs as static textures. |
| `pipeline/config.py` | Look constants (single source): ring `#00E5FF`, ring emission 3.5, OLED emission 1.6, glass `#E6EAEE` alpha 0.12 roughness 0.02. If the site needs a different value, change it in config.py and rebuild the GLB. Don't fork it. |
| `cad/SmartBottle.scad` | Part names, functions and dimensions (comments per part). The 8-facet octagonal chassis (79 mm across corners) is the basis of the 8-detent dial in §4. |
| `renders/`, `preview/img/` | Cycles renders, used for the no-WebGL fallback page and the OG image only. |
| `env/studio_small_08_1k.hdr` | Studio HDRI, used for reflections only, never shown as a background. |
| `STATUS.md` | Hard-won lessons (see §14 "Known traps"). Open decisions there are still open. |

**Model facts the site must not contradict**
- Concept product. **Every telemetry number is demo data** (STATUS: FAKE).
- Capacity is unresolved: the model holds ~585 mL and the spec says 24 oz (710 mL). **State no capacity anywhere** until the owner decides.
- No logos on the model (SCAD spec). Branding, if any, lives on the OLED or in the browser chrome.

---

## 2. The concept: rules it breaks, rules it keeps

### Rules it breaks (all mandatory)
1. **No page.** No header, nav bar, hero section, cards, grid, footer or scrollable document. One fixed full-viewport `<canvas>`. `document.scrollingElement.scrollHeight === innerHeight` at all times.
2. **No buttons.** The bottle's physical controls are the only controls: knurl ring (#21), flip button (#15/#16), sweat pad (#7), BIA electrode strips (#6), lid. The one exception is the conversion input in §5 C7.
3. **Scrolling doesn't scroll.** The wheel and trackpad **twist the knurl ring**, which is the navigation dial.
4. **No paragraphs in the layout.** Visible copy lives on the OLED, in its projection (§6), as 3D text in the scene, or in the browser chrome. Total visible copy across the site is ≤ 300 words.
5. **The loader is the product charging.** The bottle sits on its dock (#1), the Qi2 coil (#3) glows, and the dock LED fills with **real byte progress**. There's no spinner and no percentage text in the DOM.
6. **The cursor is a sensor light.** On fine pointers the system cursor is hidden and replaced by a 6 px cyan dot. The sensor lens (#12) tracks it like an eye.
7. **The browser chrome is UI.** The tab title shows live telemetry, the favicon is a live hydration ring, and the URL hash is the state.
8. **The site has a body.** It cools, warms, gets thirsty and can be **switched off** (detent 8). It reacts to real elapsed time and to the visitor being away.
9. **Your phone is the bottle.** On mobile, DeviceOrientation tilts the liquid. On iOS, ask for the permission on the first user gesture and never before.

### Rules it keeps (non-negotiable; breaking one = not done)
1. **Back/forward work.** Every state is a URL hash and uses `history.pushState`, and deep links load straight into that state after the dock-charge intro (skippable).
2. **Every verb has a keyboard path** with a visible focus state (the light ring is the focus ring).
3. **`prefers-reduced-motion`**: no camera flights, dives or sloshing. Use 200 ms crossfades. Sound never autoplays.
4. **No WebGL, a failed GLB load or a lost context** each get a working fallback (§11).
5. **Readable text.** Any text the visitor needs to read renders at ≥ 12 CSS px cap height on screen, or it gets projected (§6).
6. **No flashing faster than 3 Hz.** No full-screen flashes.

---

## 3. Part → role map (the bottle *is* the sitemap)

| # | Part (GLB name) | Concept function (from SCAD) | Role on the site |
|---|---|---|---|
| 1 | Dock | Charging dock | Loader; "home" seat; PAIR chapter landing |
| 2 | LSR Base | Silicone bumper | Landing bounce when the bottle re-seats (soft impact sound, if sound is on) |
| 3 | Qi2 Coil | Wireless charging / NFC | Load-progress glow; PAIR "tap to connect" metaphor |
| 4 | Spectrometer | Reads the liquid | POUR chapter: pulses and "reads" whatever is poured in |
| 5 | Outer Shell | Faceted 8-sided chassis | Drag to rotate; the active facet always turns to face the camera |
| 6 | BIA Strips | Bioimpedance electrodes | GRIP chapter: press-and-hold scan |
| 7 | Sweat Pad | Thumb sweat sensor | SWEAT chapter: press-and-hold read |
| 8 | Inner Vessel | Holds the liquid | Liquid simulation; INSIDE chapter |
| 9–11 | Neck Ring, Seal Collar, O-Ring | Seal | The "unscrew" sequence when the lid opens |
| 12 | Sensor Lens | Lid optical sensor | The "eye": tracks the pointer |
| 13 | Lid PCB | Electronics | ANATOMY detail: credits / tech colophon |
| 14–16 | Lid Body, Flip Button, Button Accent | Latch | **Primary action** (Select / Open / Confirm). The orange accent is the only orange on the site. |
| 17, 20 | Lid / Display Light Rings | Status light | State, progress and focus feedback |
| 18–19 | Display Module, Display Glass | AMOLED + cover | All text UI (live CanvasTexture) |
| 21 | Knurl Ring | Twist ring | **The dial**: chapter navigation |

---

## 4. Navigation: the dial

- The knurl ring has **8 detents at 45°**, one per octagon facet. Turning the ring rotates the whole bottle so that chapter's facet faces the camera, and the OLED shows the chapter name.
- Detents: `1 HOME · 2 GRIP · 3 SWEAT · 4 POUR · 5 ANATOMY · 6 INSIDE · 7 PAIR · 8 OFF`.
- **Wheel / trackpad:** accumulate `deltaY` (plus `deltaX`). One detent per 120 units of accumulated delta, then lock for 250 ms after each snap so trackpad inertia doesn't skip chapters.
- **Drag:** a horizontal drag on the lid/ring region twists the dial. A drag on the body orbits the camera within limits (yaw free, pitch 10°–60°).
- **Touch:** a two-finger rotate gesture twists the dial, a horizontal swipe on the cap twists the dial, a one-finger drag on the body orbits, and pinch zoom is clamped.
- **Keyboard:** ←/→ twist one detent, `1`–`8` jump to a detent, Enter/Space presses the flip button (enter the chapter), Esc backs out one level, `R` resets, `M` toggles sound.
- Each detent fires a short ring tick (light + optional click sound) and a **haptic** `navigator.vibrate(8)` where supported.
- Entering a chapter is a **flip-button press** (click #15, Enter, or tap the cap). Turning the dial alone only previews.

---

## 5. States (a finite state machine, not pages)

Implement **one typed state machine**. Each state declares: camera pose, bottle pose, explode time `t ∈ [0,2]`, liquid level and type, x-ray on/off, OLED screen, ring colour and pattern, URL hash, tab title, and the a11y announcement text. Transitions are springs (§8).

| State | Hash | What happens |
|---|---|---|
| **S0 DOCKED** | (any; first load) | The bottle is seated on the dock, the coil glows, and the dock LED arc fills with real GLB/texture byte progress. A low-poly silhouette shows within 1 s while full materials stream in. On completion the ring "wakes" (0 → 100% sweep) and the state goes to S1 or the deep-linked state. Tab title: `Charging 43%`. |
| **S1 HOME** | `#/` | The bottle stands in the void, breathing ring light at 0.2 Hz. The lens tracks the pointer and the OLED shows LIVE TELEMETRY (§7). The affordance is one ring segment pulsing toward the twist direction and the OLED footer reading `TWIST ↻`. Nothing else. |
| **C1 GRIP** | `#/grip` | The camera frames the BIA strips. Hold on the strips (or hold Space) for **2.0 s**: cyan current lines travel along both strips, the ring fills clockwise, and the OLED counts up into the **CNS READINESS** screen (`GRIP CNS 96%`, `HRV: 74 ms`). Releasing early aborts with the OLED reading `HOLD STEADY`. |
| **C2 SWEAT** | `#/sweat` | The camera frames the thumb pad. Hold for **1.5 s**: droplet particles wick into the pad and the OLED shows `SWEAT Na+: 1,140 mg/L`. |
| **C3 POUR** | `#/pour` | The lid flips open (button press animates #15, #14–#9 lift partway) and **x-ray mode** turns on (§9). Three liquid sources float beside the bottle: WATER, ELECTROLYTE, PROTEIN. Drag one into the neck, or press `1`/`2`/`3`. The vessel fills, the spectrometer (#4) pulses and the OLED reads the composition (PROTEIN → **RECOVERY WINDOW** screen: `PROTEIN 34 g`, `LEU: 3.2g`, `MPS: HIT`). Dragging the lid downward tilts the bottle and pours the liquid out. |
| **C4 ANATOMY** | `#/anatomy`, `#/anatomy/{n}` | The `Explode` clip plays, driven by vertical drag or `E`. The 21 parts levitate as a vertical index. Hover or focus a part to rim-highlight it and show a 3D label: `#18 DISPLAY MODULE` plus one line of concept function taken from the SCAD comments (no invented specs). Click a part to fly the camera to it and dim the others to 15%. `#/anatomy/18` deep-links there. Tab cycles through parts in stack order. |
| **C5 INSIDE** | `#/inside` | The knurl ring and lid unscrew, then the camera dives through the neck into the vessel. Inside: the liquid surface overhead with caustic light, the spectrometer lens glowing below like an eye, and three lines of concept copy floating in the liquid. Twisting the dial back or pressing Esc surfaces the camera. Reduced motion replaces the dive with a crossfade to the interior view. |
| **C6 PAIR** | `#/pair` | The bottle drops onto the dock (LSR bounce), the Qi2 coil glows and the ring spins. This is the **conversion moment** (open decision §17.1). The one visible DOM form element is pinned to the projected OLED/projection plane (§6) each frame. Submitting lights the full ring green-cyan, and the OLED reads `PAIRED`. |
| **C7 OFF** | `#/off` | The site powers down: OLED off, rings dim to 3%, bloom off, tab title `—`, favicon dark, cursor dot dimmed. Twisting the dial or pressing any key wakes it with a power-on sequence. |
| **IDLE / THIRST** | (overlay) | After 60 s with no input, the liquid lowers 5% every 10 s (down to 20%), the OLED reads `HYDRATE?` and the ring pulses slowly. Any input refills it with a spring. |
| **AWAY** | (overlay, on `visibilitychange`) | While the tab is hidden, the title temperature rises 1 °F per 30 s of **real** time, from 39 °F up to 72 °F (`41°F · warming`). On return the OLED shows `41°F — GONE 2 MIN` for 3 s, then cools back. |
| **404** | unknown hash | An empty bottle with the OLED reading `0 mL — NOTHING HERE · TWIST HOME`. |
| **LOST SIGNAL** | (overlay) | On `webglcontextlost`, a DOM message styled like the OLED: `SIGNAL LOST — TAP TO RECONNECT`. Restore on `webglcontextrestored` without a reload if possible. |

---

## 6. The cap screen (#18) and the readability rule

- **Live CanvasTexture**, 1024 × 1024, drawn every state change (and ≤ 10 fps while a number animates). It is applied as the `emissiveMap` of the DisplayModule material with emissiveIntensity **1.6** (config.py) and anisotropy `renderer.capabilities.getMaxAnisotropy()`.
- **Font: Inter**, self-hosted woff2, with tabular numerals. Await `document.fonts.load` before the first draw.
- **Layout grammar** (copied from the existing screens): cyan arc gauge around the edge, uppercase tracked cyan label, a large white value, cyan key + white value rows, a grey footer. Each line holds at most 6 words.
- **Projection rule (replaces the old corner inset, STATUS #11):** each frame, compute the screen's projected diameter in CSS px. When it is **< 220 px** and the current state carries required text, render the same CanvasTexture onto a larger billboarded plane floating above the cap, connected by a faint cyan light cone, and fade the projection in and out over 200 ms. It is a hologram, not a DOM overlay.
- A **persistent `DEMO DATA` mark** sits in the OLED footer whenever numbers are shown.

---

## 7. Live telemetry (all demo data, all labelled)

- HOME screen: `LIVE TELEMETRY`, `39°F | -14.2 kJ`, `SWEAT Na+: 1,140 mg/L`, `GUT LOAD: 78% CLEAR`, `64oz GOAL • 45%`. Values drift slightly (±1–2%) on a slow noise function so the screen feels alive.
- Every health-type phrase is shown as a **concept**, never as a claim. Required wording somewhere visible in each chapter: `CONCEPT · DEMO DATA`. No "measures", "diagnoses", "clinically", or accuracy figures.
- Real signals the site may use honestly: elapsed time, time away, local time of day (night → dimmer ring), pointer speed (shown as "SWEAT RATE" only in the obviously playful IDLE readout).

---

## 8. Motion system

- All motion is **physical**: use critically damped or slightly underdamped springs, never linear easing. Camera moves settle in ≤ 1.2 s, the dial snap in ≤ 250 ms, and rotation inertia decays with a ~0.92 per-60 Hz-frame factor.
- The `Explode` clip is driven by time: `action.time = t; mixer.update(0)`. Clamp `t` to `2 − 0.001` (see §14).
- Never run two camera tweens at once. A new transition re-targets the current spring; it doesn't queue.
- Pre-warm shaders (`renderer.compile(scene, camera)`) during S0 so no state change stalls on first use.

---

## 9. Liquid and x-ray

- **Liquid mesh:** a closed cylinder fitted to the inner cavity of `P8_InnerVessel` (derive its radius and height from the mesh bounds, don't hard-code them). Use a **fill-plane shader**: discard fragments above a plane, and render back faces as the liquid top surface.
- **Wobble:** the plane normal follows world-up through a damped spring driven by the bottle's angular velocity, plus device tilt on mobile. Amplitude ≤ 12°, settling in ~1.5 s. Reduced motion means no wobble.
- **Liquids** (proposed colours, owner to confirm): WATER `#9FE8FF` at α 0.35, ELECTROLYTE `#00E5FF` at α 0.45, PROTEIN `#E8D9C4` at α 0.85.
- **X-ray mode** (POUR, INSIDE): the Outer Shell and Inner Vessel cross-fade to a fresnel-rim transparent material (cyan rim, α ≤ 0.15) so the liquid and the spectrometer show through. Cross-fade over 400 ms.

---

## 10. Visual language (seed for DESIGN_SPEC.md once the owner approves)

| Token | Value | Source |
|---|---|---|
| Void | `#000000`, with a faint radial `#0A0C0F` behind the bottle | renders |
| Signal (light, active, focus) | `#00E5FF` | config.py RING_HEX |
| Action (primary action only) | `#FF5500` (button accent) | build_glb.py accent target |
| Text primary | near-white `#F5F7FA` | OLED screens |
| Text label | `#00E5FF`, uppercase, tracking +8% | OLED screens |
| Text tertiary | cool grey ~`#A9B0BA` | OLED footer |
| Type | Inter, tabular numerals | oled_ui.py |
| Ring emission / OLED / glass | 3.5 / 1.6 / α 0.12 | config.py |
| Tone mapping | ACES Filmic, with **selective bloom** on emissive parts only (#17, #18, #20) so the rings read cyan, not pale | STATUS open decision |
| Cursor | 6 px `#00E5FF` dot, 30% trailing droplet | — |
| Materials | As shipped in the GLB. Don't re-tune them in the site. | build_glb.py |

---

## 11. Browser chrome, fallbacks, SEO

- **Title:** live and updated ≤ 1/s, e.g. `39°F · 45% · SMART BOTTLE`. AWAY and OFF behave as in §5. The brand name is a placeholder (§17.3).
- **Favicon:** a 32×32 canvas showing the hydration arc, swapped as a data-URL `<link rel=icon>` ≤ 1/s. This is progressive enhancement; Safari may not update it.
- **Meta:** `theme-color #000`, an OG/Twitter image from `renders/01_Hero_Full_Body.png`, a description, and `lang=en`.
- **No-WebGL / failed load fallback:** a static, fully styled HTML page with renders 01–04, the chapter copy from the a11y mirror, and the conversion form. It works with JavaScript off (it's the `<noscript>` content and the default DOM before the canvas mounts).
- **Crawlable content:** the a11y mirror (§12) is real HTML in the initial document, so search engines see every chapter.

---

## 12. Accessibility

- **DOM mirror:** a visually hidden (not `display:none`) `<main>` with one `<section>` per chapter, using real headings, the chapter copy, and a real `<button>` for every verb (Twist next/prev, Enter, Hold scan, Pour water/electrolyte/protein, Explode, Part 1–21, Power). Focusing a mirror button highlights the matching part with the ring.
- **Live region:** `aria-live="polite"` announces OLED changes, throttled to ≤ 1 per 2 s.
- **Holds:** every press-and-hold also accepts a single activation via keyboard or the mirror button (WCAG 2.5.1 pointer gestures), with the same animation.
- **Contrast:** OLED text against black ≥ 7:1. Focus is always visible (ring highlight plus the mirror's own focus outline when it is in use).
- **axe-core:** 0 serious or critical violations.

---

## 13. Tech stack and architecture

- **Vite + TypeScript + three@0.160.0** (the version the kit and `tests/` already pin and validate). Post-processing uses three's `EffectComposer`, a selective `UnrealBloomPass` and `OutputPass`. Add no framework. Any extra dependency (e.g. troika-three-text for SDF labels) is pinned to an **exact version verified on npm** before use.
- **Build-time model optimisation** with `@gltf-transform/cli`: meshopt compression and KTX2 (or WebP) textures, outputting **two tiers**: `bottle.hi.glb` (2K textures) and `bottle.lo.glb` (1K textures). The source GLB stays untouched; optimisation is a pipeline step (`pipeline/build_site_model.sh`) so it rebuilds from `SmartBottle.glb`.
- **Quality tiers** (High / Med / Low), chosen from the first 60 frame times plus `devicePixelRatio` and renderer info: DPR cap 2 / 1.5 / 1; bloom on / on (half-res) / off; liquid wobble on / on / static; texture tier hi / hi / lo. Drop a tier automatically if the 2 s average frame time exceeds 22 ms.
- **Modules:**
  ```
  site/
    index.html            # fallback content + a11y mirror + canvas mount
    src/main.ts           # boot, tier detection, loader (S0)
    src/state.ts          # typed FSM: states, transitions, hash sync
    src/input.ts          # pointer/touch/wheel/keys/orientation → verbs
    src/bottle.ts         # GLB, part registry by name, explode, picking
    src/oled.ts           # CanvasTexture screens + projection plane
    src/liquid.ts         # fill-plane shader, wobble spring, x-ray
    src/rings.ts          # light ring patterns/feedback
    src/chrome.ts         # title, favicon, history, cursor
    src/audio.ts          # opt-in Web Audio (generated, no files)
    src/a11y.ts           # DOM mirror wiring, live region
    src/fallback.ts       # no-WebGL / context-lost paths
  ```
- **Verbs**, the only API between input and state: `TWIST(±n)`, `SELECT`, `BACK`, `HOLD_START(part)`, `HOLD_END(part)`, `POUR(liquid)`, `TILT(vec)`, `EXPLODE(t)`, `FOCUS_PART(n)`, `POWER`.
- **Sound** (off by default; `M` or the OLED speaker icon toggles it): generated in Web Audio with no files. Detent click, ring hum, liquid pour noise, dock thunk. Master volume ≤ −18 dBFS.
- **Hosting:** a static `site/dist/` deployable to any static host. If the owner picks claude.ai artifact hosting instead (§17.2), follow the CSP rules in §14.

---

## 14. Known traps (from this repo's history; don't relearn them)

1. A looping `Explode` clip at `t = duration` wraps to 0, so the bottle snaps back assembled. Set `LoopOnce` + `clampWhenFinished` or clamp `t ≤ 2 − 0.001` (STATUS #5).
2. At full-bottle zoom the OLED covers ~90 px and is unreadable. Hence the projection rule in §6 (STATUS #10–11).
3. OLED emission above 1.6 clips under ACES and blurs the text. Use anisotropy 16× (STATUS #10, #12).
4. The display glass #19 is non-refractive (alpha BLEND 0.12). **Exclude it from raycasts** or taps on the screen hit nothing useful (kit three_example). Its underside is coplanar with #18's top, so use `polygonOffset` or a 0.02 mm visual lift if you see streaks (STATUS #12).
5. Ring emission 3.5 reads pale cyan under ACES (STATUS open decision). Selective bloom is the site-side answer. Don't change the GLB value without the owner.
6. Under claude.ai artifact CSP, `fetch()` of `data:`/`blob:` URIs is blocked and `.bin` was refused. Use split same-origin files (`preview/` shows the working pattern: `.gltf.json` + `.buf.wasm` + `tex/`) (STATUS #9).
7. The exploded stack is tall (dock → bezel ≈ 0.36 m of offset). The ANATOMY camera must frame target ≈ 0.27 m at radius ≈ 1.95 m or the stack crops (STATUS #6).

---

## 15. Performance budgets (targets; report measured values with the command used)

| Metric | Target |
|---|---|
| JS (gzip, all chunks) | ≤ 300 KB |
| Model + textures transferred | hi tier ≤ 3 MB, lo tier ≤ 1.5 MB |
| First frame showing the docked silhouette | ≤ 1.0 s after HTML on desktop cable |
| Fully interactive (S1) | ≤ 3.5 s on emulated Fast 4G, mid-tier CPU 4× slowdown |
| Frame rate | 60 fps desktop integrated GPU; ≥ 45 fps mid-range phone (e.g. iPhone 12 / Pixel 6 class) |
| Draw calls in S1 | ≤ 60 |
| Long frames during any transition | none > 50 ms after warm-up |
| Memory | no growth > 10 MB across 20 state cycles (dispose geometries/textures you replace) |

Headless Chromium uses SwiftShader, so its frame numbers **don't count as proof**. Mark real-device performance **UNPROVEN** until it's measured on hardware.

---

## 16. Acceptance tests (extend `tests/run.js`; all run offline with local copies of the libraries)

At 1440 × 900 and 390 × 844:
1. The page loads, all 21 parts are found by name, 0 console errors, no page scroll, `overflowX = 0`.
2. S0 progress reaches 100% and S1 is entered. The OLED CanvasTexture is non-empty (pixel sum > 0) and the emissive intensity is 1.6.
3. **Keyboard only:** visit all 8 detents, enter each chapter, and complete GRIP and SWEAT via single activation. The hash updates each time and `history.back()` returns to the previous state.
4. The deep link `#/anatomy/18` ends with the camera target within 2 cm of P18's world centre and the other parts' opacity ≤ 0.2.
5. Wheel: 3 × 120 deltaY → exactly 3 detents (no skip with an inertial delta burst).
6. `prefers-reduced-motion: reduce` → no camera tween longer than 250 ms, and liquid wobble amplitude 0.
7. With WebGL disabled (`--disable-webgl` / `--disable-3d-apis`), the fallback page shows 4 renders plus the conversion form with 0 errors.
8. Forced `webglcontextlost` shows the LOST SIGNAL overlay, and a restore returns to the same state.
9. At the HOME default camera, either the projection plane is visible or the OLED projected diameter is ≥ 220 px.
10. `DEMO DATA` is present on every screen that shows numbers, and no capacity figure appears in any visible or mirror text.
11. axe-core reports 0 serious/critical violations on the DOM mirror and the fallback.
12. The build prints bundle and model sizes, and both are within §15.

Save screenshots of every state to `tests/out/site/` (deviceScaleFactor 2 for the ones a person will look at).

---

## 17. Open decisions (ask the owner before the milestone that needs them; don't guess)

1. **What does the site convert to?** Pre-order/waitlist email, portfolio contact ("hire the maker"), or web-kit download. This drives C6 PAIR and the fallback form. Needed by M5.
2. **Hosting:** a static host (Netlify/Vercel/GitHub Pages) or a claude.ai artifact (CSP split files, §14.6). Needed by M1.
3. **Product name** for the title, OLED and OG tags. **Decided 2026-11-30: Hygieia** (DECISIONS.md), shown as the custom white "Membrane" wordmark (brand/). Was `SMART BOTTLE`.
4. **Capacity claim:** resize the model to 710 mL, or relabel to ~585 mL. Until decided, no capacity appears on the site.
5. **Liquid colours** (§9) and ring brightness (STATUS open decision).

---

## 18. Milestones (each one is shippable; stop and show screenshots after M1)

- **M1, Core object:** S0 dock-charge loader with real progress, S1 HOME, lens tracking, live OLED + projection rule, title/favicon, fallback page, quality tiers. **Stop for owner review.**
- **M2, Dial:** the 8-detent dial on wheel/drag/touch/keys, the FSM, hash/history/deep links, the DOM mirror + live region, OFF state.
- **M3, Anatomy:** explode as the sitemap, part labels from the SCAD, fly-to, Tab order.
- **M4, Body:** liquid + x-ray, POUR, GRIP and SWEAT holds, IDLE/THIRST, AWAY.
- **M5, Inside + Pair:** the dive, the conversion moment (needs §17.1), 404, LOST SIGNAL, opt-in audio.
- **M6, Hardening:** perf budgets, the full §16 suite green, model optimisation pipeline, README.

---

## 19. Out of scope

A backend or database (the conversion posts to a third-party form endpoint chosen by the owner), real sensor data, e-commerce/checkout, CMS, analytics without a consent prompt, WebXR, and any change to `SmartBottle.glb` geometry or `cad/` beyond what an owner decision requires.

---

## 20. Deliverables and reporting

- `site/` (source), `site/README.md` (run, build, deploy, controls map), `pipeline/build_site_model.sh`, tests added to `tests/`.
- Commit per milestone with a message that lists what was verified and with which command.
- End every session by updating `STATUS.md` with this ledger: **PROVEN** (with command + output or file path) / **UNPROVEN** / **BLOCKED** (and what system could unblock it) / **FAKE** (the demo telemetry, placeholder brand) / **locks touched** / **next action**.
- Never call a milestone "done" while any of its checks is unproven. Call it "implemented, unproven" and say what's missing.
