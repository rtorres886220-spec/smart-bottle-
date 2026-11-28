// Headless checks for the preview page (served under the artifact's strict CSP) and the web kit.
// Usage: cd tests && npm install && node run.js [--shots]   (also runs validate.js on the model files)
// CDN requests are answered from tests/node_modules, so no network is needed; fonts are skipped.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const WEB = path.resolve(__dirname, '..');
const PREVIEW = process.env.SB_PREVIEW_DIR ? path.resolve(process.env.SB_PREVIEW_DIR) : path.join(WEB, 'preview');   // SB_PREVIEW_DIR: test another copy
const KIT = path.join(WEB, 'dist', 'SmartBottle_web_kit');
const NM = path.join(__dirname, 'node_modules');
const MV = path.join(NM, '@google/model-viewer/dist/model-viewer.min.js');
const THREE = path.join(NM, 'three');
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

async function open(browser, root, viewport, { csp = false, delay = null } = {}) {
  const page = await browser.newPage({ viewport });
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error' && !/fonts\.g/.test(m.text())) errors.push(m.text().slice(0, 160)); });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('http://site.test/**', async (route) => {
    const rel = decodeURIComponent(new URL(route.request().url()).pathname);
    const file = path.join(root, rel);
    if (!file.startsWith(root) || !fs.existsSync(file)) return route.fulfill({ status: 404, body: '' });
    if (delay && delay.test(rel)) await new Promise((r) => setTimeout(r, 4000));
    const headers = csp ? { 'content-security-policy': CSP } : {};
    route.fulfill({ status: 200, contentType: TYPES[path.extname(file)] || 'application/octet-stream', headers, body: fs.readFileSync(file) });
  });
  await page.route('https://cdn.jsdelivr.net/**', (route) => {
    const p = new URL(route.request().url()).pathname;
    if (p.includes('@google/model-viewer@3.5.0')) return route.fulfill({ status: 200, contentType: 'application/javascript', body: fs.readFileSync(MV) });
    const m = p.match(/three@0\.160\.0\/(.*)$/);
    if (m) return route.fulfill({ status: 200, contentType: 'application/javascript', body: fs.readFileSync(path.join(THREE, m[1])) });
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

(async () => {
  if (!(await require('./validate')())) failed++;
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    for (const [n, vp] of [['680', { width: 680, height: 800 }], ['390', { width: 390, height: 844 }]]) await previewChecks(browser, n, vp);
    await earlyClick(browser);
    if (fs.existsSync(KIT)) {
      for (const [n, vp] of [['1000', { width: 1000, height: 800 }], ['390', { width: 390, height: 844 }]]) await kitChecks(browser, n, vp);
    } else check('kit folder exists (run python3 pipeline/make_kit.py first)', false, KIT);
  } finally { await browser.close(); }
  console.log(failed ? `\n${failed} check(s) failed` : '\nall checks passed');
  process.exit(failed ? 1 : 0);
})();
