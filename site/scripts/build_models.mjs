// Site model tiers from the patched SmartBottle.glb (pipeline/patch_glb.py). Called by pipeline/build_site_model.sh.
// Encoded once from the lossless PNG normal/ORM maps (no JPEG generation loss): base colour WebP q86/78, normal + ORM
// WebP q95 (hi) / q88 (lo). Lossless WebP was measured at 13.2 MB (hi) / 6.0 MB (lo), 4x the budget. Meshopt geometry.
// The OLED emissive map (#18) is replaced at runtime by the three ui/oled_0*.png faces, so it ships at 256 / 128 px.
// No join/flatten/instance/palette/simplify: part names, the node tree and the Explode clip must survive.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { textureCompress, meshopt, prune, dedup } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const noMeshopt = args.includes('--no-meshopt');   // artifact tier: no WASM decoder needed
const [src, outDir] = args.filter((a) => !a.startsWith('--'));
await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const tiers = { hi: { c: 1024, o: 1024, e: 256, q: 86, ll: { quality: 95 } }, lo: { c: 1024, o: 512, e: 128, q: 78, ll: { quality: 88 } } };
fs.mkdirSync(outDir, { recursive: true });
const manifest = {};
for (const [name, t] of Object.entries(tiers)) {
  const doc = await io.read(src);
  await doc.transform(
    dedup(), prune({ keepAttributes: true, keepExtras: true }),
    textureCompress({ encoder: sharp, targetFormat: 'webp', quality: t.q, effort: 80, slots: /^baseColor/, resize: [t.c, t.c] }),
    textureCompress({ encoder: sharp, targetFormat: 'webp', effort: 80, ...t.ll, slots: /^normal/, resize: [t.c, t.c] }),
    textureCompress({ encoder: sharp, targetFormat: 'webp', effort: 80, ...t.ll, slots: /^(metallicRoughness|occlusion)/, resize: [t.o, t.o] }),
    textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 90, effort: 80, slots: /^emissive/, resize: [t.e, t.e] }),
    ...(noMeshopt ? [] : [meshopt({ encoder: MeshoptEncoder, level: 'medium' })]),
  );
  const file = path.join(outDir, `bottle.${name}.glb`);
  await io.write(file, doc);
  const names = doc.getRoot().listNodes().map((n) => n.getName()).filter((n) => /^P\d+_/.test(n));
  manifest[name] = fs.statSync(file).size;
  console.log(`${file}  ${fs.statSync(file).size} B  parts=${names.length}  anims=${doc.getRoot().listAnimations().map((a) => a.getName())}`);
}
// Byte counts for the dock-charge loader: real progress even when the host gzips the transfer.
fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify(manifest));
