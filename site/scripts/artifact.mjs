// Turns dist-artifact/ (vite build --mode artifact) into a claude.ai artifact page (SITE_PROMPT §14.6, §17.2 option B):
// the host wraps the page in its own <!doctype>/<head>/<body>, so those tags go; the stylesheet (with the woff2 faces
// already inlined as data: URIs) goes inline; the title moves to the top, where the host reads it.
import fs from 'node:fs';
import path from 'node:path';
const dir = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', 'dist-artifact');
const idx = path.join(dir, 'index.html');
let html = fs.readFileSync(idx, 'utf8');
const strip = [/<!doctype html>\s*/i, /<html[^>]*>\s*/i, /<\/html>\s*/i, /<head>\s*/i, /<\/head>\s*/i, /<body[^>]*>\s*/i, /<\/body>\s*/i,
  /<meta charset[^>]*>\s*/i, /<meta name="viewport"[^>]*>\s*/i, /<title>[^<]*<\/title>\s*/i, /<meta name="theme-color"[^>]*>\s*/i];
for (const re of strip) html = html.replace(re, '');
html = html.replace(/<meta (property="og:|name="twitter:)[^>]*>\s*/g, '');
html = html.replace("document.documentElement.classList.add('js', 'booting');",
  "document.documentElement.lang = document.documentElement.lang || 'en'; document.documentElement.classList.add('js', 'booting');");
const link = html.match(/<link rel="stylesheet"[^>]*href="\.\/assets\/([^"]+\.css)"[^>]*>/);
if (!link) throw new Error('stylesheet link not found');
const cssFile = path.join(dir, 'assets', link[1]);
let css = fs.readFileSync(cssFile, 'utf8');
css = css.replace(/,\s*url\([^)]*\.woff\)\s*format\(["']woff["']\)/g, '');   // woff2 (inlined) is enough
if (/url\((?!data:)/.test(css)) throw new Error('stylesheet still references a file: ' + css.match(/url\((?!data:)[^)]*\)/)[0]);
html = html.replace(link[0], () => `<style>${css}</style>`);
html = '<title>Smart Bottle 3D</title>\n' + html;
fs.writeFileSync(idx, html);
fs.rmSync(cssFile);
for (const f of fs.readdirSync(path.join(dir, 'assets'))) if (/\.woff2?$/.test(f)) fs.rmSync(path.join(dir, 'assets', f));
fs.rmSync(path.join(dir, 'sizes.json'), { force: true });
// the host serves no .glb; .wasm is a served binary type, and main.ts asks for this name in artifact mode
for (const t of ['hi', 'lo']) fs.renameSync(path.join(dir, 'models', `bottle.${t}.glb`), path.join(dir, 'models', `bottle.${t}.glb.wasm`));
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
for (const f of walk(dir)) console.log(`${String(fs.statSync(f).size).padStart(9)}  ${path.relative(dir, f)}`);
