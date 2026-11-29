// The claude.ai artifact build (site: npm run artifact) served as that host serves it: wrapped in its skeleton, under a strict
// CSP (no WASM, no self-hosted fonts, no data:/blob: fetch). Checks load, fonts, routing, console, CSP. Shots -> out/site-artifact/.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', 'site', 'dist-artifact');
const OUT = path.join(__dirname, 'out', 'site-artifact');
const CSP = "default-src 'self'; script-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com https://cdn.jsdelivr.net/npm/ https://unpkg.com; " +
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com data:; img-src 'self' data: blob:; connect-src 'self'; worker-src 'self' blob:";
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.json': 'application/json', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const SKEL = (b) => `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><style>:root{color-scheme:light;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}body{margin:0;font:14px system-ui}img{max-width:100%}[hidden]{display:none!important}</style></head><body>${b}</body></html>`;
let fails = 0; const check = (l, ok, d) => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${l}${d === undefined ? '' : '  ' + JSON.stringify(d)}`); };
const ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
async function open(browser, viewport, hash = '', query = '', extra = {}) {
  const ctx = await browser.newContext({ viewport, ...extra });
  const page = await ctx.newPage(); const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });
  page.on('pageerror', (e) => errors.push('pageerror ' + e.message));
  await page.addInitScript(() => { window.__csp = []; document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(e.violatedDirective + ' ' + e.blockedURI)); });
  await page.route('http://art.test/**', (route) => {
    const rel = decodeURIComponent(new URL(route.request().url()).pathname); const file = path.join(ROOT, rel === '/' ? 'index.html' : rel);
    if (!file.startsWith(ROOT) || !fs.existsSync(file)) return route.fulfill({ status: 404, body: '' });
    let body = fs.readFileSync(file); if (file.endsWith('index.html')) body = SKEL(body.toString());
    route.fulfill({ status: 200, contentType: TYPES[path.extname(file)] || 'application/octet-stream', headers: { 'content-security-policy': CSP }, body });
  });
  await page.goto(`http://art.test/index.html${query}${hash}`);
  return { ctx, page, errors };
}
const until = (page, fn, arg, ms = 60000) => page.waitForFunction(fn, arg, { timeout: ms }).then(() => true, () => false);
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ args: ARGS });
  for (const [name, vp, extra] of [['desktop', { width: 1440, height: 900 }, {}], ['phone', { width: 390, height: 844 }, { hasTouch: true, isMobile: true }]]) {
    // plain load, exactly as a viewer gets it (no ?test)
    const { ctx, page, errors } = await open(browser, vp, '', '', extra);
    const gl = await until(page, () => document.documentElement.classList.contains('gl') && !/LOADING|CHARG/i.test(document.title) && document.title.length > 0, null);
    await page.waitForTimeout(4000);
    const info = await page.evaluate(() => ({ title: document.title, lang: document.documentElement.lang, cls: document.documentElement.className, font: document.fonts.check('700 64px Inter'), csp: window.__csp, overflowX: document.documentElement.scrollWidth - innerWidth, canvas: !!document.querySelector('canvas'), noGl: document.documentElement.classList.contains('no-gl') }));
    check(`[${name}] WebGL mode, not fallback`, gl && info.canvas && !info.noGl, info.cls);
    check(`[${name}] Inter loaded from inlined data: URIs under strict font-src`, info.font);
    check(`[${name}] lang set`, info.lang === 'en', info.lang);
    check(`[${name}] no CSP violations`, info.csp.length === 0, info.csp);
    check(`[${name}] no horizontal overflow`, info.overflowX <= 0, info.overflowX);
    await page.screenshot({ path: path.join(OUT, `${name}-home.png`) });
    check(`[${name}] 0 console errors (plain load)`, errors.length === 0, errors);
    console.log(`      title: ${info.title}`);
    await ctx.close();
    // routing + state, with ?test hooks
    const t = await open(browser, vp, '', '?test', extra);
    const ready = await until(t.page, () => window.__sb && window.__sb.ready, null);
    check(`[${name}] ready (test hooks)`, ready, await t.page.evaluate(() => window.__sb && [window.__sb.state, window.__sb.tier]));
    await t.page.keyboard.press('ArrowRight'); await t.page.waitForTimeout(600); await t.page.keyboard.press('Enter');
    const grip = await until(t.page, () => window.__sb.state === 'C1' && location.hash === '#grip', null, 8000);
    check(`[${name}] → Enter writes plain #grip`, grip, await t.page.evaluate(() => [window.__sb.state, location.hash]));
    await t.page.waitForTimeout(2500); await t.page.screenshot({ path: path.join(OUT, `${name}-grip.png`) });
    await t.page.evaluate(() => { location.hash = '#sidebar'; }); await t.page.waitForTimeout(800);
    check(`[${name}] host #sidebar ignored (stays C1, no 404)`, await t.page.evaluate(() => window.__sb.state) === 'C1', await t.page.evaluate(() => window.__sb.state));
    await t.page.evaluate(() => history.back()); await t.page.waitForTimeout(400); await t.page.evaluate(() => history.back());
    check(`[${name}] history.back() → home`, await until(t.page, () => window.__sb.state === 'S1', null, 8000), await t.page.evaluate(() => [window.__sb.state, location.hash]));
    check(`[${name}] 0 console errors (routing run)`, t.errors.length === 0, t.errors);
    await t.ctx.close();
    // deep link
    const d = await open(browser, vp, '#anatomy-18', '?test', extra);
    const deep = await until(d.page, () => window.__sb && window.__sb.ready && window.__sb.state === 'C4', null);
    await d.page.waitForTimeout(3500);
    check(`[${name}] deep link #anatomy-18 → C4`, deep, await d.page.evaluate(() => [window.__sb && window.__sb.state, location.hash, document.title]));
    await d.page.screenshot({ path: path.join(OUT, `${name}-anatomy18.png`) });
    check(`[${name}] 0 console errors (deep link)`, d.errors.length === 0, d.errors);
    await d.ctx.close();
  }
  await browser.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
