// Launch-page checks for site/dist at 1440×900 and 390×844 (headless Chromium, SwiftShader).
// Usage: cd site && npm run build; cd ../tests && node site.js [--shots]
// site/dist is served from disk through Playwright routing (no network). --shots writes act screenshots at 2x to tests/out/site/.
// SwiftShader frame rates are NOT performance evidence.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'site', 'dist');
const OUT = path.join(__dirname, 'out', 'site');
const SHOTS = process.argv.includes('--shots');
const GL_ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const TYPES = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.woff': 'font/woff', '.glb': 'model/gltf-binary', '.json': 'application/json', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.png': 'image/png', '.hdr': 'application/octet-stream' };
const VIEWPORTS = { desktop: { width: 1440, height: 900 }, phone: { width: 390, height: 844 } };
// act -> scroll progress to inspect (mid-act; act 4 where the callouts are fully in; act 6 at the end)
const STOPS = [0.0, 0.25, 0.42, 0.63, 0.82, 1.0];
const BANNED = /DEMO|NOTHING WAS SENT|\bconcept\b|power off|start the tour|hold to scan|demo data/i;

let failed = 0;
function check(label, ok, detail) {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail === undefined ? '' : '  ' + JSON.stringify(detail)}`);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const overlap = (a, b, pad = 0) => a.x < b.x + b.w + pad && b.x < a.x + a.w + pad && a.y < b.y + b.h + pad && b.y < a.y + a.h + pad;

async function open(browser, viewport, { query = 'test&fixdpr', js = true, reduced = false, dsf = 1 } = {}) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: dsf, javaScriptEnabled: js, reducedMotion: reduced ? 'reduce' : 'no-preference' });
  const page = await ctx.newPage();
  const errors = [], requests = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (r) => requests.push(r.method() + ' ' + r.url()));
  await page.route('http://site.test/**', (route) => {
    let rel = decodeURIComponent(new URL(route.request().url()).pathname); if (rel.endsWith('/')) rel += 'index.html';
    const f = path.join(DIST, rel);
    if (!f.startsWith(DIST) || !fs.existsSync(f)) return route.fulfill({ status: 404, body: '' });
    route.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
  });
  await page.goto(`http://site.test/index.html${query ? '?' + query : ''}`);
  return { ctx, page, errors, requests };
}
const ready = (page, ms = 120000) => page.waitForFunction(() => window.__sb && window.__sb.ready, null, { timeout: ms }).then(() => true, () => false);

async function webgl(browser, name, vp) {
  const dsf = SHOTS ? 2 : 1;
  const { ctx, page, errors, requests } = await open(browser, vp, { dsf });
  const ok = await ready(page);
  check(`${name}: WebGL mode ready`, ok && (await page.evaluate(() => window.__sb.mode)) === 'webgl', await page.evaluate(() => window.__sb && window.__sb.mode));
  if (!ok) { await ctx.close(); return; }
  await sleep(700);
  check(`${name}: loading curtain removed`, await page.evaluate(() => document.getElementById('curtain').hidden));
  const text = await page.evaluate(() => document.body.innerText);
  check(`${name}: no prototype/disclaimer/gimmick strings`, !BANNED.test(text), (text.match(BANNED) || [])[0]);
  check(`${name}: one button on the page (Reserve)`, (await page.evaluate(() => [...document.querySelectorAll('button')].map((b) => b.textContent.trim()))).join() === 'Reserve');
  check(`${name}: scroll cue shown at the top`, await page.evaluate(() => getComputedStyle(document.querySelector('.scroll-cue')).opacity === '1'));

  for (let i = 0; i < 6; i++) {
    await page.evaluate((p) => window.__sb.goTo(p), STOPS[i]);
    await sleep(1600);
    const r = await page.evaluate(() => window.__sb.rects());
    const W = vp.width, H = vp.height;
    const vis = r.copy.map((c) => c.o);
    check(`${name} act ${i + 1}: only its copy block is visible`, vis[i] > 0.95 && vis.every((o, k) => k === i || o < 0.02), vis.map((o) => +o.toFixed(2)));
    const c = r.copy[i];
    check(`${name} act ${i + 1}: copy inside the viewport`, c.x >= 0 && c.x + c.w <= W + 0.5 && c.y >= 63 && c.y + c.h <= H + 0.5, c);
    const full = [0, 3, 5].includes(i);   // acts 2, 3, 5 are deliberate close-ups: the body runs out of frame
    if (vp.width < 900) {
      check(`${name} act ${i + 1}: copy in the lower 44%`, Math.abs(c.y - H * 0.56) < 2, { top: c.y, expected: H * 0.56 });
      if (full) check(`${name} act ${i + 1}: whole bottle between the header and the copy`, r.bottle.y >= 60 && r.bottle.y + r.bottle.h <= H * 0.56 + 6, r.bottle);
    } else if (full) {
      const textBox = await page.evaluate((k) => { const els = [...document.querySelectorAll('.act')[k].querySelectorAll('.copy > *')]; const rs = els.map((e) => e.getBoundingClientRect()); return { x: Math.min(...rs.map((q) => q.x)), y: Math.min(...rs.map((q) => q.y)), w: Math.max(...rs.map((q) => q.right)) - Math.min(...rs.map((q) => q.x)), h: Math.max(...rs.map((q) => q.bottom)) - Math.min(...rs.map((q) => q.y)) }; }, i);
      check(`${name} act ${i + 1}: copy clear of the bottle`, !overlap(textBox, r.bottle, 8), { text: textBox, bottle: r.bottle });
    }
    if (i <= 1) check(`${name} act ${i + 1}: OLED projection on`, r.proj.o > 0.95);
    else check(`${name} act ${i + 1}: OLED projection off`, r.proj.o < 0.01);
    if (i === 3) {
      const co = r.callouts;
      check(`${name} act 4: 6 callouts visible`, co.length === 6 && co.every((q) => q.o > 0.95), co.map((q) => +q.o.toFixed(2)));
      check(`${name} act 4: callouts on screen`, co.every((q) => q.x >= 0 && q.x + q.w <= W && q.y >= 64 && q.y + q.h <= (vp.width < 900 ? H * 0.56 + 4 : H)), co);
      check(`${name} act 4: callouts do not overlap`, co.every((a, k) => co.every((b, m) => m <= k || !overlap(a, b, 2))));
      if (vp.width >= 900) check(`${name} act 4: callouts clear of the copy`, co.every((q) => !overlap(q, c, 8)));
    } else check(`${name} act ${i + 1}: callouts hidden`, r.callouts.every((q) => q.o < 0.01));
    if (SHOTS) { fs.mkdirSync(OUT, { recursive: true }); await page.screenshot({ path: path.join(OUT, `${name}_act${i + 1}.png`) }); }
  }
  check(`${name}: scroll cue gone after scrolling`, await page.evaluate(() => document.querySelector('.scroll-cue').classList.contains('gone')));
  check(`${name}: no horizontal overflow`, await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));

  // drag-inspect eases back to the scroll pose
  await page.evaluate(() => window.__sb.goTo(0.06)); await sleep(800);
  await page.evaluate(() => window.__sb.drag(220));
  const y0 = await page.evaluate(() => window.__sb.yaw());
  await sleep(5000);
  const y1 = await page.evaluate(() => window.__sb.yaw());
  check(`${name}: drag turns the bottle and eases back`, Math.abs(y0) > 1.5 && Math.abs(y1) < 0.2, { y0, y1 });
  // real pointer drag on the bottle
  const b = (await page.evaluate(() => window.__sb.rects())).bottle;
  await page.mouse.move(b.x + b.w / 2, b.y + b.h * 0.55); await page.mouse.down(); await page.mouse.move(b.x + b.w / 2 + 120, b.y + b.h * 0.55, { steps: 6 });
  const y2 = await page.evaluate(() => window.__sb.yaw()); await page.mouse.up();
  check(`${name}: pointer drag on the bottle rotates it`, Math.abs(y2) > 0.5, { y2 });

  // waitlist (no endpoint configured in this build)
  await page.evaluate(() => window.__sb.goTo(1)); await sleep(1500);
  const before = requests.length;
  await page.fill('#email', 'not-an-email'); await page.click('#reserve-form button');
  check(`${name}: invalid email rejected`, (await page.textContent('.form-msg')).includes('valid email'));
  await page.fill('#email', 'name@domain.com'); await page.click('#reserve-form button'); await sleep(200);
  check(`${name}: reserve shows the confirmation`, (await page.textContent('.form-msg')) === 'You’re on the early-access list.');
  check(`${name}: no request without an endpoint; address kept locally`, requests.slice(before).length === 0 && (await page.evaluate(() => JSON.parse(localStorage.getItem('waitlist') || '[]').length)) === 1);
  check(`${name}: 0 console errors`, errors.length === 0, errors.slice(0, 5));
  await ctx.close();
}

async function fallbacks(browser) {
  for (const [name, vp] of Object.entries(VIEWPORTS)) {
    for (const mode of ['no-js', 'no-webgl']) {
      const { ctx, page, errors } = await open(browser, vp, mode === 'no-js' ? { js: false, query: '' } : { query: 'nogl' });
      await page.waitForLoadState('load'); await sleep(300);
      const info = await page.evaluate(() => ({
        imgs: [...document.querySelectorAll('.fb img')].filter((i) => i.complete && i.naturalWidth > 0 && i.getBoundingClientRect().width > 0).length,
        sections: [...document.querySelectorAll('.act .copy')].filter((c) => c.getBoundingClientRect().height > 0 && getComputedStyle(c).visibility !== 'hidden').length,
        h1: !!document.querySelector('h1'), overflow: document.documentElement.scrollWidth > innerWidth,
        callouts: document.querySelectorAll('.callouts li').length,
      }));
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await sleep(400);
      const imgs2 = await page.evaluate(() => [...document.querySelectorAll('.fb img')].filter((i) => i.complete && i.naturalWidth > 0).length);
      check(`${name} ${mode}: 6 copy sections, 4 renders, no overflow`, info.sections === 6 && Math.max(info.imgs, imgs2) === 4 && info.h1 && !info.overflow, { ...info, imgs2 });
      if (mode === 'no-webgl') check(`${name} ${mode}: 0 console errors`, errors.length === 0, errors);
      if (SHOTS) { fs.mkdirSync(OUT, { recursive: true }); await page.evaluate(() => window.scrollTo(0, 0)); await page.screenshot({ path: path.join(OUT, `${name}_${mode}.png`), fullPage: false }); }
      await ctx.close();
    }
  }
}

(async () => {
  if (!fs.existsSync(path.join(DIST, 'index.html'))) { console.error('site/dist missing: cd site && npm run build'); process.exit(2); }
  const browser = await chromium.launch({ args: GL_ARGS });
  for (const [name, vp] of Object.entries(VIEWPORTS)) await webgl(browser, name, vp);
  // reduced motion still loads and scrubs
  { const { ctx, page, errors } = await open(browser, VIEWPORTS.desktop, { reduced: true });
    const ok = await ready(page); await page.evaluate(() => window.__sb.goTo(0.63)); await sleep(600);
    const r = ok && await page.evaluate(() => window.__sb.rects());
    check('reduced motion: loads, act 4 reachable, 0 errors', ok && r.copy[3].o > 0.95 && errors.length === 0, errors); await ctx.close(); }
  await fallbacks(browser);
  await browser.close();
  console.log(failed ? `\n${failed} check(s) FAILED` : '\nall checks passed');
  process.exit(failed ? 1 : 0);
})();
