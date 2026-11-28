// Headless checks for the preview page (served under the artifact's strict CSP) and the web kit.
// Usage: cd tests && npm install && node run.js [--shots] [--only=preview|story|kit]   (also runs validate.js on the model files)
// CDN requests are answered from tests/node_modules, so no network is needed; fonts are skipped.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const WEB = path.resolve(__dirname, '..');
const PREVIEW = process.env.SB_PREVIEW_DIR ? path.resolve(process.env.SB_PREVIEW_DIR) : path.join(WEB, 'preview');   // SB_PREVIEW_DIR: test another copy
const KIT = path.join(WEB, 'dist', 'SmartBottle_web_kit');
// story/ is served with preview/ behind it, so the page uses the same split model files and images (as when published).
const STORY = [path.join(WEB, 'story'), path.join(WEB, 'preview')];
const NM = path.join(__dirname, 'node_modules');
const MV = path.join(NM, '@google/model-viewer/dist/model-viewer.min.js');
const ONLY = (process.argv.find((a) => a.startsWith('--only=')) || '').slice(7);   // --only=story|preview|kit
const want = (g) => !ONLY || ONLY === g;
const SHOTS = process.argv.includes('--shots') ? path.join(__dirname, 'out') : null;
// Same policy shape as the claude.ai artifact host: no data:/blob: fetches, CDN scripts from jsDelivr only.
const CSP = "default-src 'self'; script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net/npm/; " +
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; img-src 'self' data: blob:; connect-src 'self'; worker-src 'self' blob:";
const TYPES = { '.html': 'text/html', '.jpg': 'image/jpeg', '.png': 'image/png', '.json': 'application/json',
  '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };

let failed = 0;
function check(label, ok, detail) {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail === undefined ? '' : '  ' + JSON.stringify(detail)}`);
}

async function open(browser, root, viewport, { csp = false, delay = null, reducedMotion = null } = {}) {
  const roots = [].concat(root);
  const page = await browser.newPage({ viewport, reducedMotion: reducedMotion || 'no-preference' });
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error' && !/fonts\.g/.test(m.text())) errors.push(m.text().slice(0, 160)); });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('http://site.test/**', async (route) => {
    const rel = decodeURIComponent(new URL(route.request().url()).pathname);
    const file = roots.map((r) => path.join(r, rel)).find((f) => roots.some((r) => f.startsWith(r)) && fs.existsSync(f) && fs.statSync(f).isFile());
    if (!file) return route.fulfill({ status: 404, body: '' });
    if (delay && delay.test(rel)) await new Promise((r) => setTimeout(r, 4000));
    const headers = csp ? { 'content-security-policy': CSP } : {};
    route.fulfill({ status: 200, contentType: TYPES[path.extname(file)] || 'application/octet-stream', headers, body: fs.readFileSync(file) });
  });
  await page.route('https://cdn.jsdelivr.net/**', (route) => {
    const p = new URL(route.request().url()).pathname;
    if (p.includes('@google/model-viewer@3.5.0')) return route.fulfill({ status: 200, contentType: 'application/javascript', body: fs.readFileSync(MV) });
    const m = p.match(/\/npm\/(three@0\.160\.0|gsap@3\.12\.5|lenis@1\.1\.22)\/(.*)$/);
    if (m) return route.fulfill({ status: 200, contentType: 'application/javascript', body: fs.readFileSync(path.join(NM, m[1].split('@')[0], m[2])) });
    return route.abort();
  });
  await page.route('https://fonts.**', (route) => route.abort());
  return { page, errors };
}

const mvLoaded = (page) => page.evaluate(() => new Promise((resolve) => {
  const mv = document.getElementById('mv');
  if (mv.loaded) resolve(true); else { mv.addEventListener('load', () => resolve(true)); setTimeout(() => resolve(false), 60000); }
}));
const overflowX = (page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
const shot = async (page, name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, name + '.png') }); } };

async function previewChecks(browser, name, viewport) {
  const { page, errors } = await open(browser, PREVIEW, viewport, { csp: true });
  await page.goto('http://site.test/index.html');
  check(`[preview ${name}] standards mode`, (await page.evaluate(() => document.compatMode)) === 'CSS1Compat');
  check(`[preview ${name}] model loads under strict CSP`, await mvLoaded(page));
  const mats = await page.evaluate(() => {
    const mv = document.getElementById('mv');
    const sym = Object.getOwnPropertySymbols(mv).find((s) => s.description === 'scene');
    const aniso = [];
    if (sym) mv[sym].traverse((o) => [].concat(o.material || []).forEach((m) => { if (m.emissiveMap) aniso.push(m.emissiveMap.anisotropy); }));
    const get = (re) => mv.model.materials.find((m) => re.test(m.name));
    const g = get(/Sapphire/), o = get(/AMOLED/), b = get(/light blade/);
    return { glass: [g.getAlphaMode(), +g.pbrMetallicRoughness.baseColorFactor[3].toFixed(3)], oled: o.emissiveStrength, ring: b.emissiveStrength, aniso };
  });
  check(`[preview ${name}] materials (glass BLEND 0.12, OLED 1.6, ring 3.5, OLED anisotropy 16)`,
    mats.glass[0] === 'BLEND' && mats.glass[1] === 0.12 && mats.oled === 1.6 && mats.ring === 3.5 && mats.aniso.length > 0 && mats.aniso.every((a) => a === 16), mats);
  await page.waitForTimeout(1000);
  await shot(page, `preview_${name}_home`);
  const insetHome = await page.isVisible('#inset');
  await page.click('#inset'); await page.waitForTimeout(400);
  const dlg = await page.evaluate(() => document.getElementById('zoom').open);
  await page.mouse.click(5, 5); await page.waitForTimeout(300);
  await page.click('#b-cap'); await page.waitForTimeout(3500);
  await shot(page, `preview_${name}_cap`);
  const insetCap = await page.isVisible('#inset');
  await page.click('#b-reset'); await page.waitForTimeout(3500);
  const insetReset = await page.isVisible('#inset');
  check(`[preview ${name}] screen inset: shown, opens, hides in close-up, returns on reset`, insetHome && dlg && !insetCap && insetReset, { insetHome, dlg, insetCap, insetReset });
  await page.click('#b-exp'); await page.waitForTimeout(2500);
  const t = await page.evaluate(() => document.getElementById('mv').currentTime);
  await shot(page, `preview_${name}_exploded`);
  check(`[preview ${name}] Exploded reaches the end of the clip`, t >= 1.99, t);
  check(`[preview ${name}] no horizontal overflow`, (await overflowX(page)) <= 0);
  check(`[preview ${name}] no console errors`, errors.length === 0, errors);
  await page.close();
}

async function earlyClick(browser) {
  // Click Exploded while the model is still downloading: the explode must still happen once it loads.
  const { page, errors } = await open(browser, PREVIEW, { width: 680, height: 800 }, { csp: true, delay: /SmartBottle\.gltf\.json$/ });
  await page.goto('http://site.test/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#b-exp');
  await page.click('#b-exp');
  await mvLoaded(page); await page.waitForTimeout(2500);
  const r = await page.evaluate(() => [document.getElementById('mv').currentTime, document.getElementById('b-exp').getAttribute('aria-pressed')]);
  check('[preview] Exploded clicked before load still explodes after load', r[0] >= 1.99 && r[1] === 'true', r);
  check('[preview] no console errors (early click)', errors.length === 0, errors);
  await page.close();
}

async function kitChecks(browser, name, viewport) {
  const { page, errors } = await open(browser, KIT, viewport);
  await page.goto('http://site.test/index.html');
  check(`[kit ${name}] index.html standards mode`, (await page.evaluate(() => document.compatMode)) === 'CSS1Compat');
  check(`[kit ${name}] index.html model loads`, await mvLoaded(page));
  await page.click('#b-exp'); await page.waitForTimeout(2500);
  const t = await page.evaluate(() => document.getElementById('mv').currentTime);
  check(`[kit ${name}] index.html Exploded reaches the end of the clip`, t >= 1.99, t);

  await page.goto('http://site.test/three_example.html');
  check(`[kit ${name}] three_example standards mode`, (await page.evaluate(() => document.compatMode)) === 'CSS1Compat');
  await page.waitForSelector('body[data-parts]', { state: 'attached', timeout: 60000 });
  check(`[kit ${name}] three_example loads 27 part meshes`, (await page.getAttribute('body', 'data-parts')) === '27');
  check(`[kit ${name}] three_example has no global test hook`, await page.evaluate(() => !('__sb' in window)));
  await page.click('#b-exp');
  const exploded = await page.waitForSelector('body[data-explode="1"]', { state: 'attached', timeout: 6000 }).then(() => true, () => false);
  await shot(page, `kit_${name}_three_exploded`);
  check(`[kit ${name}] three_example explodes`, exploded);
  await page.click('#b-cap');
  await page.waitForSelector('body[data-explode="0"]', { state: 'attached', timeout: 6000 }).catch(() => {});
  await page.waitForTimeout(3500);
  const box = await page.locator('canvas').boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2); await page.waitForTimeout(300);
  const pick = await page.textContent('#pick');
  await shot(page, `kit_${name}_three_cap`);
  check(`[kit ${name}] tapping the screen names the screen, not the glass`, pick === '#18 Display Module', pick);
  const buttons = await page.$$eval('.ui button', (bs) => bs.map((b) => b.textContent));
  check(`[kit ${name}] three_example buttons (no duplicate Reset)`, JSON.stringify(buttons) === JSON.stringify(['Assembled', 'Exploded', 'Cap close-up']), buttons);
  check(`[kit ${name}] no horizontal overflow`, (await overflowX(page)) <= 0);
  check(`[kit ${name}] no console errors`, errors.length === 0, errors);
  await page.close();
}

// ---------- story/ (scroll-keyed viewer) ----------
const state = (page) => page.evaluate(() => Object.fromEntries(Object.entries(document.getElementById('gl').dataset).map(([k, v]) => [k, isNaN(+v) ? v : +v])));
async function waitState(page, pred, timeout = 30000) {
  // SwiftShader frame rates vary, so poll the page's own state instead of sleeping a fixed time
  const t0 = Date.now(); let s;
  while (Date.now() - t0 < timeout) { s = await state(page); if (pred(s)) return [true, s]; await page.waitForTimeout(150); }
  return [false, s];
}
const scrollTo = (page, i, p) => page.evaluate(([i, p]) => {
  const el = document.querySelectorAll('main > section')[i];
  const a = el.getBoundingClientRect().top + scrollY, b = Math.max(a, a + el.offsetHeight - innerHeight);
  window.scrollTo(0, Math.round(a + p * (b - a)));
}, [i, p]);
const near = (a, b, tol) => Math.abs(a - b) <= tol;
const H_VIS = 2 * 1.12 * Math.tan(12 * Math.PI / 180);   // visible height at the model (camera 1.12 m, FOV 24 deg)

async function storyChecks(browser, name, viewport) {
  const { page, errors } = await open(browser, STORY, viewport, { csp: true });
  await page.goto('http://site.test/index.html');
  check(`[story ${name}] standards mode, lang=en`, (await page.evaluate(() => [document.compatMode, document.documentElement.lang].join())) === 'CSS1Compat,en');
  const loaded = await page.waitForSelector('#gl[data-ready="1"]', { state: 'attached', timeout: 60000 }).then(() => true, () => false);
  check(`[story ${name}] model loads under strict CSP`, loaded);
  if (!loaded) { check(`[story ${name}] no console errors`, false, errors); await page.close(); return; }

  let [ok, s] = await waitState(page, (s) => s.section === 0 && s.eLid < .01 && s.eBase < .01 && s.eVessel < .01 && near(s.focus, .12295, .002));
  const hud = await page.textContent('#hud');
  await shot(page, `story_${name}_0_overview`);
  check(`[story ${name}] Overview: assembled, pivot at mid-height, HUD shows yaw/pitch/roll`, ok && /YAW \d{3}° · PITCH \d{3}° · ROLL \d{3}°/.test(hud), { s, hud });

  // Fling. SwiftShader renders this scene at ~3 fps and Playwright waits a frame per input event, so a real-speed
  // drag is dispatched inside the page: 10 moves of 20 px, 8 ms apart, released while still moving.
  const drag = (stillMs) => page.evaluate(([stillMs]) => new Promise((done) => {
    const c = document.getElementById('gl'), x = +c.dataset.cx, y = +c.dataset.cy;
    const ev = (type, px, py) => c.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 7, pointerType: 'mouse', button: 0, buttons: type === 'pointerup' ? 0 : 1, clientX: px, clientY: py }));
    ev('pointerdown', x, y);
    let i = 0; const t0 = performance.now();
    const step = () => {
      while (performance.now() - t0 < i * 8) { /* busy-wait keeps the 8 ms spacing even when frames are slow */ }
      ev('pointermove', x + 20 * (i + 1), y + 2 * (i + 1));
      if (++i < 10) return step();
      const end = performance.now(); while (performance.now() - end < stillMs) { /* hold still */ }
      ev('pointerup', x + 200, y + 20); done();
    };
    step();
  }), [stillMs]);
  await drag(0);
  const [spun, s0] = await waitState(page, (s) => s.omega > 1, 5000);
  const [slowed, s1] = spun ? await waitState(page, (s) => s.omega < 0.6 * s0.omega) : [false, s0];
  check(`[story ${name}] fling spins (|w| > 1 rad/s) and friction slows it`, spun && slowed, { w0: s0.omega, w: s1.omega });
  await page.focus('#gl'); await page.keyboard.press('r');
  await drag(120);
  await page.waitForTimeout(400);
  const wStill = (await state(page)).omega;
  check(`[story ${name}] drag held still 120 ms before release gives w = 0`, wStill === 0, wStill);
  await page.focus('#gl'); await page.keyboard.press('r');

  await scrollTo(page, 1, .5);
  [ok, s] = await waitState(page, (s) => s.section === 1 && near(s.eLid, 1, .003) && near(s.eVessel, 1, .003) && near(s.eBase, 1, .003));
  check(`[story ${name}] Anatomy p=.5: lid, vessel and base fully exploded`, ok, s);
  const stackH = s.s * ((0.2569 + 0.35898 * s.eLid) - (-0.011 - 0.064 * s.eBase)) / H_VIS;
  if (name === '1280') {
    // render on demand: once the scene settles (Anatomy has no idle spin) the page stops drawing
    let still = false, r0 = (await state(page)).renders; const t0 = Date.now();
    while (!still && Date.now() - t0 < 40000) { await page.waitForTimeout(1500); const r1 = (await state(page)).renders; still = r1 === r0; r0 = r1; }
    check(`[story ${name}] settled scene stops rendering`, still, { renders: r0 });
  }
  check(`[story ${name}] Anatomy: auto-fit keeps the exploded stack in frame (height <= 0.86 H)`, stackH <= 0.86 * 1.005, { s: s.s, stackH: +stackH.toFixed(4) });
  await shot(page, `story_${name}_1_anatomy_50`);
  await scrollTo(page, 1, .86);
  await waitState(page, (s) => near(s.p, .86, .01) && s.eLid < .99, 6000);
  await page.waitForTimeout(1500);
  const labs = await page.$$eval('.lab', (ls) => ls.map((l) => { const r = l.getBoundingClientRect(); return [l.textContent, +getComputedStyle(l).opacity, Math.round(r.left), Math.round(r.right)]; }));
  await shot(page, `story_${name}_1_anatomy_86`);
  check(`[story ${name}] Anatomy p=.86: all six callouts shown and inside the viewport`,
    labs.length === 6 && labs.every((l) => l[1] > .95 && l[2] >= 0 && l[3] <= viewport.width), labs);

  await scrollTo(page, 2, .5);
  [ok, s] = await waitState(page, (s) => s.section === 2 && near(s.focus, .25, .002) && s.eLid < .01);
  await page.waitForTimeout(2500);   // idle angle snaps to the nearest full turn
  s = await state(page);
  const scr = await page.$eval('#screen', (e) => +getComputedStyle(e).opacity);
  await shot(page, `story_${name}_2_cap`);
  check(`[story ${name}] Cap: pivot on the display (focus .250), screen copy shown`, ok && scr > .9, { s, scr });
  await page.mouse.click(s.cx, s.cy); await page.waitForTimeout(300);
  const pick = await page.textContent('#pick');
  check(`[story ${name}] tapping the screen names the screen, not the glass`, pick === '#18 Display Module', pick);

  await scrollTo(page, 3, .5);
  [ok, s] = await waitState(page, (s) => s.section === 3 && near(s.eBase, 1, .02) && s.eLid < .01);
  await shot(page, `story_${name}_3_base`);
  check(`[story ${name}] Base: base stack dropped (eBase 1), lid closed`, ok, s);
  await scrollTo(page, 4, .5);
  [ok, s] = await waitState(page, (s) => s.section === 4 && s.eBase < .01 && near(s.focus, .12295, .002));
  await shot(page, `story_${name}_4_specs`);
  check(`[story ${name}] Specs: assembled`, ok, s);
  check(`[story ${name}] no horizontal overflow`, (await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) <= 0);
  check(`[story ${name}] no console errors`, errors.length === 0, errors);
  await page.close();
}

async function storyRepoLayout(browser) {
  // Served from the repo root, story/ has no model files of its own: it must fall back to ../preview/.
  const { page, errors } = await open(browser, WEB, { width: 1280, height: 800 }, { csp: true });
  await page.goto('http://site.test/story/index.html');
  const loaded = await page.waitForSelector('#gl[data-ready="1"]', { state: 'attached', timeout: 60000 }).then(() => true, () => false);
  const img = await page.$eval('#screen img', (i) => new Promise((r) => (i.complete && i.naturalWidth ? r(i.naturalWidth) : setTimeout(() => r(i.naturalWidth), 3000))));
  check('[story repo layout] model and screen image load from ../preview/', loaded && img > 0, { loaded, img });
  const other = errors.filter((e) => !/404/.test(e));
  check('[story repo layout] no console errors besides the first-choice 404s', other.length === 0, other);
  await page.close();
}

async function storyReduced(browser) {
  const { page, errors } = await open(browser, STORY, { width: 680, height: 800 }, { csp: true, reducedMotion: 'reduce' });
  await page.goto('http://site.test/index.html');
  await page.waitForSelector('#gl[data-ready="1"]', { state: 'attached', timeout: 60000 });
  const a = (await state(page)).idle; await page.waitForTimeout(3000); const b = (await state(page)).idle;
  const lenis = await page.evaluate(() => document.documentElement.classList.contains('lenis'));
  check('[story reduced motion] no idle spin, no Lenis', a === b && !lenis, { a, b, lenis });
  check('[story reduced motion] no console errors', errors.length === 0, errors);
  await page.close();
}

(async () => {
  if (want('preview') && !(await require('./validate')())) failed++;
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    if (want('preview')) {
      for (const [n, vp] of [['680', { width: 680, height: 800 }], ['390', { width: 390, height: 844 }]]) await previewChecks(browser, n, vp);
      await earlyClick(browser);
    }
    if (want('story')) {
      for (const [n, vp] of [['1280', { width: 1280, height: 800 }], ['680', { width: 680, height: 800 }], ['390', { width: 390, height: 844 }]]) await storyChecks(browser, n, vp);
      await storyReduced(browser);
      await storyRepoLayout(browser);
    }
    if (!want('kit')) { /* skipped */ } else if (fs.existsSync(KIT)) {
      for (const [n, vp] of [['1000', { width: 1000, height: 800 }], ['390', { width: 390, height: 844 }]]) await kitChecks(browser, n, vp);
    } else check('kit folder exists (run python3 pipeline/make_kit.py first)', false, KIT);
  } finally { await browser.close(); }
  console.log(failed ? `\n${failed} check(s) failed` : '\nall checks passed');
  process.exit(failed ? 1 : 0);
})();
