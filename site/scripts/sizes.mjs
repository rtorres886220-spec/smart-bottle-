// Prints bundle and model sizes against the budgets (exit 1 if over) and warns when no waitlist endpoint is set.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
const dist = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', 'dist');
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
const files = walk(dist);
const js = files.filter((f) => f.endsWith('.js'));
const jsGz = js.reduce((s, f) => s + zlib.gzipSync(fs.readFileSync(f), { level: 9 }).length, 0);
const size = (f) => fs.statSync(path.join(dist, f)).size;
const hi = size('models/bottle.hi.glb'), lo = size('models/bottle.lo.glb'), hdr = size('env/studio_small_08_1k.hdr');
const oled = ['01_telemetry', '02_fueling', '03_recovery'].reduce((s, n) => s + size(`oled/oled_${n}.png`), 0);
const rows = [
  ['JS gzip (all chunks)', jsGz, 340 * 1024],
  ['bottle.hi.glb', hi, 4.5 * 1024 * 1024],
  ['bottle.lo.glb', lo, 1.75 * 1024 * 1024],
  ['studio HDR', hdr, 1.6 * 1024 * 1024],
  ['OLED faces (3 PNG)', oled, 1024 * 1024],
];
let over = 0;
for (const [k, v, max] of rows) { const ok = v <= max; if (!ok) over++; console.log(`${ok ? 'OK  ' : 'OVER'} ${k.padEnd(22)} ${v.toLocaleString('en-US').padStart(11)} B  (budget ${max.toLocaleString('en-US')} B)`); }
fs.writeFileSync(path.join(dist, 'sizes.json'), JSON.stringify(Object.fromEntries(rows.map(([k, v]) => [k, v])), null, 1));
if (!process.env.WAITLIST_ENDPOINT && !/WAITLIST_ENDPOINT=\S/.test(fs.existsSync('.env') ? fs.readFileSync('.env', 'utf8') : ''))
  console.log('WARN WAITLIST_ENDPOINT is not set: signups are kept only in each visitor\'s browser and never reach you.');
process.exit(over ? 1 : 0);
