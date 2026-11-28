// Khronos glTF validator over the shipped GLB and the split preview glTF. Exit 1 on any error or warning.
const validator = require('gltf-validator');
const fs = require('fs');
const path = require('path');

const WEB = path.resolve(__dirname, '..');
const FILES = process.argv.slice(2).length ? process.argv.slice(2) : [path.join(WEB, 'SmartBottle.glb'), path.join(WEB, 'preview', 'SmartBottle.gltf.json')];

async function validate(file) {
  const dir = path.dirname(file);
  const report = await validator.validateBytes(new Uint8Array(fs.readFileSync(file)), {
    uri: path.basename(file),
    externalResourceFunction: (uri) => Promise.resolve(new Uint8Array(fs.readFileSync(path.join(dir, decodeURIComponent(uri))))),
  });
  const i = report.issues;
  return { file: path.relative(WEB, file), errors: i.numErrors, warnings: i.numWarnings, infos: i.numInfos, hints: i.numHints,
    first: i.messages.slice(0, 3).map((m) => `${m.code} ${m.pointer || ''}`) };
}

module.exports = async function run() {
  let ok = true;
  for (const f of FILES) {
    const r = await validate(f);
    const pass = r.errors === 0 && r.warnings === 0;
    ok = ok && pass;
    console.log(`${pass ? 'PASS' : 'FAIL'}  glTF validator ${r.file}  ${JSON.stringify(r)}`);
  }
  return ok;
};

if (require.main === module) module.exports().then((ok) => process.exit(ok ? 0 : 1));
