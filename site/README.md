# Launch site

A single scroll-driven page: one three.js r160 scene of the patched `SmartBottle.glb`, choreographed through six acts by
scroll (Lenis smooth scroll → GSAP ScrollTrigger progress → `src/choreo.ts`). There are no visible controls apart from two
header links and the Reserve form. When the page is idle, the bottle turns slowly back and forth. Visitors can drag the
bottle to look at it from another angle; it eases back to the scroll pose once they scroll again or let go for 1.6 s.

## Run

```bash
cd site
npm install
npm run models          # SmartBottle.glb -> public/models/bottle.{hi,lo}.glb + manifest.json; also env/, oled/, img/
npm run dev             # http://localhost:5173
npm run build           # tsc + vite build -> dist/, then sizes against budgets (exit 1 if over)
```

Settings, read at build time from `site/.env` or the shell (see `.env.example`):

| Variable | Effect |
|---|---|
| `BRAND_NAME` | Wordmark, title, OG tags. Default `SMART BOTTLE` (placeholder). |
| `SITE_URL` | Absolute URL ending in `/`, so `og:image` is absolute. Empty = relative path; crawlers may ignore it. |
| `WAITLIST_ENDPOINT` | Reserve form posts JSON `{ email, source: 'launch_page' }` here. **Empty = the address is kept only in the visitor's own browser (localStorage) and never reaches you.** The build prints a warning while it is empty. |

## Deploy

`dist/` is static and uses relative paths. Serve `.glb` as `model/gltf-binary` and `.hdr` as `application/octet-stream`.

Cloudflare Pages (Git integration), Settings → Build:

| Setting | Value |
|---|---|
| Root directory | `site` |
| Build command | `npm run build` |
| Build output directory | `dist` |
| Env vars | `BRAND_NAME`, `SITE_URL`, `WAITLIST_ENDPOINT` as above |

The root directory must be `site`. Left at the repo root, Pages finds `requirements.txt` (the CAD/render pipeline) and
runs `pip install` before anything else; the site does not use Python. `site/.nvmrc` pins Node 22.

## The six acts (`src/choreo.ts`)

| Act | Scroll | What moves |
|---|---|---|
| 1 Hero | 0–16% | 3/4 pose on the dock (rx 0.08, ry −0.40), micro-drift, cyan beam to the round OLED projection |
| 2 Crown | 16–34% | 42° macro on the cap; bezel turns +30°; screen fades telemetry → fueling → recovery; beam fades out |
| 3 Grip | 34–50% | Close on the body facet: titanium BIA strips and the thumb pad |
| 4 Anatomy | 50–74% | All 21 parts separate along the `Explode` clip, 6 callouts with SVG leaders, then reassemble |
| 5 Base | 74–88% | Parts #1–#4 open (clip offsets × 1.6) under a slightly raised camera |
| 6 Specs | 88–100% | Bottle back on the dock (ry −0.65) beside the spec list and the Reserve form |

On phones (< 900 px) the bottle is framed between the header and the top of the copy panel (upper 56%); the copy sits in
the lower 44% over the gradient mask.

## Files

```
index.html        all copy (single source; also the no-JS / no-WebGL page with the 4 renders)
src/main.ts       renderer, lights, loading curtain, Lenis + ScrollTrigger, drag, overlays, adaptive DPR
src/choreo.ts     the timeline: poses per act and every opacity / weight as a pure function of progress
src/bottle.ts     parts, explode offsets, OLED crossfade shader, bezel, additive ring halos
src/form.ts       Reserve form
src/styles.css    tokens and layout
scripts/          build_models.mjs (model tiers), sizes.mjs (budgets + endpoint warning)
```

`?tier=hi|lo` forces a model tier, `?nogl` forces the fallback page, `?test` is used by the tests (`window.__sb`),
`?fixdpr` turns off adaptive DPR.

## Tests

```bash
cd site && npm run build
cd ../tests && npm install && node site.js --shots    # screenshots -> tests/out/site/
```

Headless Chromium renders with SwiftShader, so its frame rates are not evidence of real-device performance.
