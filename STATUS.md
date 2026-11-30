# STATUS — v1.0.0 (2026-11-30)

Locks not loaded (no DECISIONS.md / DESIGN_SPEC.md). No locks touched.

## PROVEN
- The repo holds only the launch site (merged in PR #4, `dd85079`). The old CAD, model pipeline, Pass 9 preview page and kit are in history at `17a83bb`.
- Fresh clone → `npm ci && npm run build`: exit 0, 22 files in `dist/`, all size budgets OK (bottle.hi.glb 4,437,568 B; bottle.lo.glb 1,822,852 B; JS gzip 309,470 B; HDR 1,508,872 B; OLED faces 629,315 B).
- The models are byte-identical (`cmp`) to the earlier pipeline build. The screens, renders and HDR are git renames of the originals.
- `node tests/site.cjs --shots` on that build: **108 PASS / 0 FAIL**, "all checks passed", headless Chromium (SwiftShader) at 1440×900 and 390×844. Covers WebGL load, all 6 acts (copy placement, bottle framing, projection, callouts), drag, the Reserve form, reduced motion, no-JS and no-WebGL pages, 0 console errors and no overflow. The desktop act 1 and phone act 6 screenshots were checked by eye.

## UNPROVEN
- A Cloudflare Pages deploy with Root directory empty, Build command `npm run build` and Output `dist`.
- Load time and frame rate on real phones and laptops (SwiftShader frame rates are not evidence).

## BLOCKED
- None.

## FAKE
- Readings on the cap screen are modeled examples. The page says so in its footer note.

## Next action
- Set `WAITLIST_ENDPOINT` in Cloudflare, deploy, then open the live URL on a real phone and laptop.
