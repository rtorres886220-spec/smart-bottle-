// SITE_PROMPT §16 acceptance tests for the WebGL site (site/dist), at 1440×900 and 390×844.
// Usage: cd site && npm run build; cd ../tests && npm install && node site.js [--shots]
// Offline: site/dist is served from disk through Playwright routing; every library is bundled.
// Headless Chromium renders with SwiftShader, so frame-rate numbers here are NOT performance proof (§15).
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'site', 'dist');
const OUT = path.join(__dirname, 'out', 'site');
const SHOTS = process.argv.includes('--shots');
const AXE = path.join(__dirname, 'node_modules', 'axe-core', 'axe.min.js');
const GL_ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const TYPES = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.woff': 'font/woff', '.glb': 'model/gltf-binary', '.json': 'application/json', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.png': 'image/png' };
const VIEWPORTS = { desktop: { width: 1440, height: 900 }, phone: { width: 390, height: 844 } };
const CAPACITY = /\b585\b|\b710\b|19\.8|\b24\s?oz\b|\bmL\b|\bfl\.?\s?oz\b|capacity/i;
const TELEMETRY_NUMBER = /\d[\d,.]*\s*(%|°F|kJ|mg\/L|ms\b|g\b|ppm)/;

let failed = 0; const results = [];
function check(label, ok, detail) {
  if (!ok) failed++;
  results.push({ label, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail === undefined ? '' : '  ' + JSON.stringify(detail)}`);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function open(browser, viewport, { hash = '#/', reduced = false, query = 'test', dsf = 1, js = true } = {}) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: dsf, reducedMotion: reduced ? 'reduce' : 'no-preference', javaScriptEnabled: js });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    window.__titles = [];
    setInterval(() => { const t = document.title; if (window.__titles[window.__titles.length - 1] !== t) window.__titles.push(t); }, 25);
  });
  await page.route('http://site.test/**', (route) => {
    let rel = decodeURIComponent(new URL(route.request().url()).pathname); if (rel.endsWith('/')) rel += 'index.html';
    const f = path.join(DIST, rel);
    if (!f.startsWith(DIST) || !fs.existsSync(f)) return route.fulfill({ status: 404, body: '' });
    route.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
  });
  await page.goto(`http://site.test/index.html${query ? '?' + query : ''}${hash}`);
  return { ctx, page, errors };
}
const ready = (page, ms = 60000) => page.waitForFunction(() => window.__sb && window.__sb.ready, null, { timeout: ms }).then(() => true, () => false);
const sb = (page, fn, arg) => page.evaluate(fn, arg);
const shot = async (page, name) => { if (!SHOTS) return; fs.mkdirSync(OUT, { recursive: true }); await page.screenshot({ path: path.join(OUT, name + '.png') }); };
async function waitFor(page, fn, arg, ms = 15000) { try { await page.waitForFunction(fn, arg, { timeout: ms, polling: 100 }); return true; } catch { return false; } }

const screens = new Map(); const labelTexts = new Set();
async function collect(page) {
  const s = await sb(page, () => window.__sb.screen());
  screens.set(s.id, s);
  for (const k of await sb(page, () => window.__sb.labelText())) labelTexts.add(k);
  return s;
}

async function suite(browser, name, viewport) {
  console.log(`\n--- ${name} ${viewport.width}×${viewport.height}`);
  const { ctx, page, errors } = await open(browser, viewport);
  const ok = await ready(page);
  // 1. load, parts by name, no errors, no page scroll
  const parts = ok ? await sb(page, () => window.__sb.parts()) : [];
  check(`${name} 1 ready + all 21 parts by name`, ok && parts.length === 21 && parts.every((p, i) => p === i + 1), { parts: parts.length });
  check(`${name} 1 27 meshes`, ok && (await sb(page, () => window.__sb.meshes())) === 27);
  const scroll = await sb(page, () => ({ h: document.scrollingElement.scrollHeight - innerHeight, x: document.documentElement.scrollWidth - innerWidth }));
  check(`${name} 1 no page scroll, overflowX 0`, scroll.h === 0 && scroll.x === 0, scroll);
  // 2. S0 reached 100 % and S1; OLED texture non-empty; emissive 1.6
  const s0 = await sb(page, () => ({ p: window.__sb.loadP(), charging: window.__titles.filter((t) => /^Charging \d+%$/.test(t)), state: window.__sb.state }));
  check(`${name} 2 dock charge reached 100% then S1`, s0.p === 1 && s0.charging.length > 0 && s0.state === 'S1', { p: s0.p, titles: s0.charging.slice(-3), state: s0.state });
  const oled = await sb(page, () => ({ sum: window.__sb.oledSum(), em: window.__sb.emissive(), aniso: window.__sb.aniso() }));
  check(`${name} 2 OLED CanvasTexture non-empty, emissive 1.6`, oled.sum > 0 && Math.abs(oled.em - 1.6) < 1e-6, oled);
  await collect(page);
  // 9. projection visible at HOME or the screen itself ≥ 220 px
  await sleep(1500);
  const holo = await sb(page, () => window.__sb.holo());
  check(`${name} 9 HOME: projection visible or OLED ≥ 220 px`, holo.opacity > 0.9 || holo.oled >= 220, holo);
  await shot(page, `${name}-01-home`);
  const calls = await sb(page, () => window.__sb.calls);
  check(`${name} §15 S1 scene draw calls ≤ 60`, calls.scene > 0 && calls.scene <= 60, calls);

  // 3. keyboard only: every detent, enter each chapter, GRIP and SWEAT by single activation, hash + history.back()
  const expect = [['S1', '#/'], ['C1', '#/grip'], ['C2', '#/sweat'], ['C3', '#/pour'], ['C4', '#/anatomy'], ['C5', '#/inside'], ['C6', '#/pair'], ['C7', '#/off']];
  for (let d = 2; d <= 8; d++) {
    await page.keyboard.press(String(d));
    const prev = await waitFor(page, (dd) => window.__sb.state === 'S1' && window.__sb.detent === dd, d - 1, 8000);
    await collect(page);
    if (d === 2) await shot(page, `${name}-02-preview`);
    await page.keyboard.press('Enter');
    const [st, hash] = expect[d - 1];
    const entered = await waitFor(page, ([s, h]) => window.__sb.state === s && location.hash === h, [st, hash], 8000);
    check(`${name} 3 detent ${d}: preview, Enter -> ${st} ${hash}`, prev && entered, await sb(page, () => [window.__sb.state, location.hash]));
    await sleep(900); await collect(page);
    if (st === 'C1' || st === 'C2') {
      await page.keyboard.press('Enter');   // single activation (WCAG 2.5.1)
      const want = st === 'C1' ? 'cns' : 'sweat';
      const done = await waitFor(page, (w) => window.__sb.screen().id === w, want, 9000);
      check(`${name} 3 ${st} completes by single activation`, done, await sb(page, () => window.__sb.screen().id));
      await collect(page);
    }
    await shot(page, `${name}-0${d + 1}-${hash.replace('#/', '')}`);
    if (st === 'C7') {
      check(`${name} OFF: title —`, await waitFor(page, () => document.title === '—', null, 3000));
      await page.keyboard.press('a');
      check(`${name} OFF: any key wakes`, await waitFor(page, () => window.__sb.state === 'S1', null, 5000));
      continue;
    }
    await page.evaluate(() => history.back());
    const back = await waitFor(page, () => window.__sb.state === 'S1' && location.hash === '#/', null, 8000);
    check(`${name} 3 history.back() from ${hash} -> #/ S1`, back, await sb(page, () => [window.__sb.state, location.hash]));
    await sleep(400);
  }
  // C3 extras: pour protein -> recovery window; C4 part screens (copy + DEMO checks)
  await page.keyboard.press('4'); await page.keyboard.press('Enter');
  await waitFor(page, () => window.__sb.state === 'C3', null, 5000);
  for (const k of ['1', '2', '3']) { await page.keyboard.press(k); await waitFor(page, () => !/reading/.test(window.__sb.screen().id), null, 6000); await sleep(1400); await collect(page); }
  check(`${name} POUR protein -> RECOVERY WINDOW`, (await sb(page, () => window.__sb.screen())).label === 'RECOVERY WINDOW');
  await shot(page, `${name}-pour-protein`);
  await page.keyboard.press('Escape');

  // 5. wheel: 3 × 120 with an inertial tail after each -> exactly 3 detents
  await waitFor(page, () => window.__sb.state === 'S1', null, 5000);
  await page.keyboard.press('Escape'); await sleep(300);
  const d0 = await sb(page, () => window.__sb.detent);
  await page.mouse.move(viewport.width / 2, viewport.height / 2);
  for (let i = 0; i < 3; i++) {
    await page.mouse.wheel(0, 120);
    for (let k = 0; k < 10; k++) { await page.mouse.wheel(0, 14 - k); await sleep(20); }
    await sleep(450);
  }
  const d1 = await sb(page, () => window.__sb.detent);
  check(`${name} 5 wheel 3×120 + inertia -> exactly 3 detents`, d1 === (d0 + 3) % 8, { from: d0, to: d1 });
  await page.keyboard.press('Escape');

  // 8. context lost -> LOST SIGNAL; restore -> same state
  await page.keyboard.press('2'); await page.keyboard.press('Enter');
  await waitFor(page, () => window.__sb.state === 'C1', null, 5000);
  await sb(page, () => window.__sb.loseContext());
  const lost = await waitFor(page, () => window.__sb.lost(), null, 5000);
  await shot(page, `${name}-lost-signal`);
  await sb(page, () => window.__sb.restoreContext());
  const restored = await waitFor(page, () => !window.__sb.lost() && window.__sb.state === 'C1' && location.hash === '#/grip', null, 10000);
  await sleep(800);
  check(`${name} 8 LOST SIGNAL shown, restore keeps state`, lost && restored, await sb(page, () => [window.__sb.lost(), window.__sb.state]));
  check(`${name} 8 renders after restore (OLED non-empty)`, (await sb(page, () => window.__sb.oledSum())) > 0);
  await page.keyboard.press('Escape');

  // memory: 20 state cycles, measured after one warm-up pass (first visits upload GPU resources once)
  for (let i = 2; i <= 7; i++) { await page.keyboard.press(String(i)); await page.keyboard.press('Enter'); await sleep(700); await page.keyboard.press('Escape'); await sleep(200); }
  await sleep(1000);
  const m0 = await sb(page, () => window.__sb.mem());
  for (let i = 0; i < 20; i++) { await page.keyboard.press(String((i % 6) + 2)); await page.keyboard.press('Enter'); await sleep(120); await page.keyboard.press('Escape'); await sleep(80); }
  await sleep(1500);
  const m1 = await sb(page, () => window.__sb.mem());
  check(`${name} §15 20 cycles: geometries/textures stable, heap growth ≤ 10 MB`, m1.geometries <= m0.geometries + 2 && m1.textures <= m0.textures + 2 && (m1.heap - m0.heap) <= 10 * 1024 * 1024, { before: m0, after: m1 });

  // idle / thirst (§5), simulated 61 s of no input
  await page.keyboard.press('Escape'); await sleep(300);
  await sb(page, () => window.__sb.setIdle(61000));
  const thirsty = await waitFor(page, () => window.__sb.screen().id === 'thirst' && /HYDRATE/.test(document.title), null, 5000);
  await collect(page); await shot(page, `${name}-thirst`);
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowLeft');
  check(`${name} IDLE: HYDRATE? after 60 s, refills on input`, thirsty && await waitFor(page, () => window.__sb.screen().id !== 'thirst', null, 4000));

  // 404
  await page.evaluate(() => { location.hash = '#/nowhere'; });
  check(`${name} 404: unknown hash -> empty bottle`, await waitFor(page, () => window.__sb.state === 'E404' && window.__sb.screen().id === '404', null, 5000));
  await collect(page); await shot(page, `${name}-404`);

  // PAIR demo submit
  await page.evaluate(() => { location.hash = '#/pair'; });
  await waitFor(page, () => window.__sb.state === 'C6', null, 5000); await sleep(1500);
  const formVisible = await sb(page, () => { const f = document.getElementById('pair-form'); const r = f.getBoundingClientRect(); return f.classList.contains('pinned') && r.width > 100 && r.top >= 0 && r.bottom <= innerHeight; });
  await page.fill('#pair-email', 'test@example.com');
  await page.press('#pair-email', 'Enter');
  const paired = await waitFor(page, () => /paired/.test(window.__sb.screen().id), null, 6000);
  await collect(page); await shot(page, `${name}-paired`);
  check(`${name} C6 form pinned on screen, submit -> PAIRED (demo, nothing sent)`, formVisible && paired, await sb(page, () => window.__sb.screen().id));

  const warn = await sb(page, () => window.__sb.warnings());
  check(`${name} §6 every OLED line fit the circle at ≥ 54 px type`, warn.length === 0, warn.slice(0, 3));
  check(`${name} 1 0 console errors`, errors.length === 0, errors.slice(0, 5));
  await ctx.close();

  // 4. deep link #/anatomy/18
  {
    const { ctx, page, errors } = await open(browser, viewport, { hash: '#/anatomy/18' });
    await ready(page);
    const near = await waitFor(page, () => { const t = window.__sb.camTarget(), c = window.__sb.partCenter(18); return Math.hypot(t[0] - c[0], t[1] - c[1], t[2] - c[2]) < 0.02 && window.__sb.explode() > 1.99; }, null, 30000);
    await sleep(1200);
    const r = await sb(page, () => { const t = window.__sb.camTarget(), c = window.__sb.partCenter(18); const others = window.__sb.parts().filter((n) => n !== 18).map((n) => window.__sb.opacity(n)); return { dist: Math.hypot(t[0] - c[0], t[1] - c[1], t[2] - c[2]), maxOther: Math.max(...others), explode: window.__sb.explode() }; });
    check(`${name} 4 deep link #/anatomy/18: target within 2 cm, others ≤ 0.2, explode clamped < 2`, near && r.dist < 0.02 && r.maxOther <= 0.2 && r.explode < 2, r);
    await collect(page); await shot(page, `${name}-anatomy-18`);
    check(`${name} 4 0 console errors`, errors.length === 0, errors.slice(0, 3));
    await ctx.close();
  }
  // 6. reduced motion: no camera tween > 250 ms, wobble 0
  {
    const { ctx, page, errors } = await open(browser, viewport, { reduced: true });
    await ready(page);
    const tweens = [];
    for (const k of ['2', '4', '5']) {
      await page.keyboard.press(k); await sleep(300); tweens.push(await sb(page, () => window.__sb.lastTween()));
      await page.keyboard.press('Enter'); await sleep(600); tweens.push(await sb(page, () => window.__sb.lastTween()));
      if (k === '4') { await page.keyboard.press('2'); await sleep(800); }
      await page.keyboard.press('Escape'); await sleep(300);
    }
    await page.keyboard.press('4'); await page.keyboard.press('Enter'); await page.keyboard.press('1'); await sleep(1500);
    const wob = await sb(page, () => window.__sb.wobble());
    check(`${name} 6 reduced motion: tweens ≤ 250 ms, wobble 0`, Math.max(...tweens) <= 0.25 && wob === 0, { tweens, wob });
    check(`${name} 6 0 console errors`, errors.length === 0, errors.slice(0, 3));
    await ctx.close();
  }
}

async function axe(page) {
  await page.addScriptTag({ path: AXE });
  return page.evaluate(async () => {
    const r = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } });
    return r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes.length}`);
  });
}

(async () => {
  if (!fs.existsSync(path.join(DIST, 'index.html'))) { console.error('site/dist missing: cd site && npm run build'); process.exit(2); }
  const browser = await chromium.launch({ args: GL_ARGS });
  for (const [name, vp] of Object.entries(VIEWPORTS)) await suite(browser, name, vp);

  // 10. DEMO DATA on every screen with telemetry numbers; no capacity anywhere (screens, labels, mirror)
  const missing = [...screens.values()].filter((s) => !s.off && !s.demo && TELEMETRY_NUMBER.test([s.hero, s.unit, ...(s.rows || []).flat()].join(' '))).map((s) => s.id);
  check('10 DEMO DATA on every screen showing telemetry numbers', missing.length === 0, { missing, screens: screens.size });
  const allText = [...screens.values()].flatMap((s) => [s.label, s.hero, s.unit, ...(s.rows || []).flat(), ...(s.foot || [])]).filter(Boolean).join(' | ') + ' | ' + [...labelTexts].join(' | ');
  {
    const { ctx, page } = await open(browser, VIEWPORTS.desktop);
    await ready(page);
    const mirror = await sb(page, () => document.getElementById('mirror').textContent);
    check('10 no capacity figure in screens, labels or mirror', !CAPACITY.test(allText) && !CAPACITY.test(mirror), { hit: (allText + mirror).match(CAPACITY) });
    // §2.4 ≤ 300 words of visible copy: every screen variant the machine can draw + every HUD label string
    const all = await sb(page, () => window.__sb.allCopy());
    const words = all.strings.reduce((a, t) => a + t.split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w)).length, 0);
    check('§2.4 visible copy ≤ 300 words (all screen variants + labels)', words <= 300, { words, strings: all.strings.length, screens: all.screens });
    check('10 no capacity figure in any screen variant', !CAPACITY.test(all.strings.join(' | ')));
    // 11. axe on the mirror (WebGL mode)
    const v = await axe(page);
    check('11 axe: 0 serious/critical (WebGL mode, mirror)', v.length === 0, v);
    await ctx.close();
  }
  await browser.close();

  // 7. WebGL disabled -> fallback page with 4 renders + form, 0 errors; 11. axe on it
  {
    const b2 = await chromium.launch({ args: ['--disable-webgl', '--disable-3d-apis'] });
    for (const [name, vp] of Object.entries(VIEWPORTS)) {
      const { ctx, page, errors } = await open(b2, vp, { query: '' });
      await page.waitForFunction(() => document.documentElement.classList.contains('no-gl'), null, { timeout: 15000 }).catch(() => {});
      await page.waitForLoadState('networkidle');
      for (const img of await page.$$('#mirror img')) await img.scrollIntoViewIfNeeded();
      await sleep(300);
      const r = await sb(page, () => ({
        nogl: document.documentElement.classList.contains('no-gl'),
        imgs: [...document.querySelectorAll('#mirror img')].filter((i) => i.complete && i.naturalWidth > 0 && i.getBoundingClientRect().height > 50).length,
        form: (() => { const f = document.querySelector('#pair-form input'); const r = f.getBoundingClientRect(); return r.width > 100 && getComputedStyle(f).visibility !== 'hidden'; })(),
        ox: document.documentElement.scrollWidth - innerWidth,
      }));
      check(`${name} 7 no WebGL: fallback, 4 renders, form, no overflow`, r.nogl && r.imgs === 4 && r.form && r.ox === 0, r);
      if (SHOTS) { await page.evaluate(() => scrollTo(0, 0)); await page.screenshot({ path: path.join(OUT, `${name}-fallback.png`), fullPage: false }); }
      check(`${name} 7 0 console errors`, errors.length === 0, errors.slice(0, 3));
      if (name === 'desktop') { const v = await axe(page); check('11 axe: 0 serious/critical (fallback page)', v.length === 0, v); }
      await ctx.close();
    }
    // JS off: the same document is the page
    const { ctx, page } = await open(b2, VIEWPORTS.phone, { query: '', js: false });
    const r = await sb(page, () => document.querySelectorAll('#mirror img').length);
    const vis = await page.isVisible('#pair-form input');
    check('7 JS off: renders + form in the document', r === 4 && vis, { imgs: r, form: vis });
    await ctx.close(); await b2.close();
  }

  // 12. bundle + model sizes within §15
  try { const out = execFileSync('node', [path.join(ROOT, 'site', 'scripts', 'sizes.mjs')], { encoding: 'utf8' }); console.log(out.trim()); check('12 bundle + model sizes within budget', true); }
  catch (e) { console.log(String(e.stdout || e)); check('12 bundle + model sizes within budget', false); }

  console.log(`\n${results.length - failed}/${results.length} checks passed`);
  if (SHOTS) fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(results, null, 1));
  process.exit(failed ? 1 : 0);
})();
