// GLB textures without blob: URLs. GLTFLoader turns each embedded image into a blob: URL and fetch()es it, which a
// strict CSP (the claude.ai artifact host: no data:/blob: fetches) refuses, so every texture fails. This plugin decodes
// the image bytes straight from the buffer view with createImageBitmap, with the options ImageBitmapLoader uses, so
// the textures are the same and no URL is involved. Where createImageBitmap is missing, three's own path is kept.
import * as THREE from 'three';
import type { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export function blobFreeImages(loader: GLTFLoader) {
  if (typeof createImageBitmap === 'undefined') return loader;
  return loader.register((parser: any) => {
    const original = parser.loadImageSource.bind(parser);
    parser.loadImageSource = (sourceIndex: number, texLoader: unknown) => {
      const def = parser.json.images[sourceIndex];
      if (def.bufferView === undefined) return original(sourceIndex, texLoader);
      const cached = parser.sourceCache[sourceIndex];
      if (cached) return cached.then((t: THREE.Texture) => t.clone());
      const p = parser.getDependency('bufferView', def.bufferView)
        .then((view: ArrayBuffer) => createImageBitmap(new Blob([view], { type: def.mimeType }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }))
        .then((bmp: ImageBitmap) => { const t = new THREE.Texture(bmp); t.needsUpdate = true; t.userData.mimeType = def.mimeType; return t; })
        .catch((err: unknown) => { console.error('GLB texture decode failed', sourceIndex, err); throw err; });
      parser.sourceCache[sourceIndex] = p;
      return p;
    };
    return { name: 'blob_free_images' } as any;
  });
}
