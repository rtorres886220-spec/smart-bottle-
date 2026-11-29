// Prints bundle and model sizes against the SITE_PROMPT §15 budgets. Exit 1 if over.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
const dist = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', 'dist');
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
const files = walk(dist);
const js = files.filter((f) => f.endsWith('.js'));
const jsGz = js.reduce((s, f) => s + zlib.gzipSync(fs.readFileSync(f), { level: 9 }).length, 0);
const size = (f) => fs.statSync(path.join(dist, f)).size;
const hi = size('models/bottle.hi.glb'), lo = size('models/bottle.lo.glb');
const rows = [
  ['JS gzip (all chunks)', jsGz, 300 * 1024],
  ['bottle.hi.glb', hi, 3 * 1024 * 1024],
  ['bottle.lo.glb', lo, 1.5 * 1024 * 1024],
];
let over = 0;
for (const [k, v, max] of rows) { const ok = v <= max; if (!ok) over++; console.log(`${ok ? 'OK  ' : 'OVER'} ${k.padEnd(22)} ${v.toLocaleString('en-US').padStart(11)} B  (budget ${max.toLocaleString('en-US')} B)`); }
fs.writeFileSync(path.join(dist, 'sizes.json'), JSON.stringify(Object.fromEntries(rows.map(([k, v]) => [k, v])), null, 1));
process.exit(over ? 1 : 0);
