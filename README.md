# Osmolality⁺ launch site

A single scroll-driven page: one three.js scene of the bottle, choreographed through six acts by scroll
(Lenis → GSAP ScrollTrigger → `src/choreo.ts`), ending with the specs and the Reserve form.

## Deploy (Cloudflare Pages)

| Setting | Value |
|---|---|
| Root directory | *(empty: repo root)* |
| Build command | `npm run build` |
| Build output directory | `dist` |
| Environment variables | `BRAND_NAME`, `SITE_URL`, `WAITLIST_ENDPOINT` (below) |

Node 22 (`.nvmrc`). `dist/` is static with relative paths, so any static host works.

## Run

```bash
npm ci
npm run dev        # http://localhost:5173
npm run build      # type-check, build to dist/, check size budgets (exit 1 if over)
npm test           # browser acceptance tests against dist/ (needs Playwright with Chromium)
```

## Settings

Read at build time from `.env` or the host's environment (see `.env.example`):

| Variable | Effect |
|---|---|
| `BRAND_NAME` | Wordmark, title, OG tags. Default `Osmolality+`. |
| `SITE_URL` | Absolute URL ending in `/`, so `og:image` is absolute. Empty = relative path. |
| `WAITLIST_ENDPOINT` | Reserve form POSTs JSON `{ email, source: 'launch_page' }` here. **Empty = the address stays in the visitor's browser and never reaches you.** The build warns while it is empty. |

## Layout

```
index.html            all copy; also the no-JS / no-WebGL page with the 4 renders
src/main.ts           renderer, lights, loading curtain, scroll, drag, overlays, adaptive DPR
src/choreo.ts         the timeline: poses per act, every opacity as a function of scroll progress
src/bottle.ts         parts, explode offsets, OLED crossfade shader, bezel, ring halos
src/form.ts           Reserve form
src/styles.css        tokens and layout
public/models/        bottle.hi.glb (desktop), bottle.lo.glb (phones / low memory), manifest.json (byte sizes)
public/env/           studio HDR lighting
public/oled/          the three cap-screen faces
public/img/           renders for the fallback page and og:image
scripts/sizes.mjs     size budgets
tests/site.cjs        acceptance tests (1440×900 and 390×844)
```

The model, screens and renders are finished assets. Their CAD and build pipeline are in git history before this
version (commit `17a83bb`).

URL flags: `?tier=hi|lo` forces a model tier, `?nogl` the fallback page, `?fixdpr` turns off adaptive DPR,
`?test` exposes `window.__sb` for the tests.
