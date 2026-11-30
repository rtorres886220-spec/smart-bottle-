// The patched SmartBottle.glb in the scene: parts by name, explode offsets from the Explode clip, the crossfading OLED,
// the knurled bezel, and thin additive halos on the #17 / #20 light blades (no post-processing, so edges stay sharp).
import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';

const HALO_VS = /* glsl */`
varying float vY; varying float vRim;
void main() {
  vY = uv.y;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vec3 n = normalize(mat3(modelMatrix) * normal);
  vec3 v = normalize(cameraPosition - wp.xyz);
  vRim = 1.0 - abs(dot(n, v));
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
const HALO_FS = /* glsl */`
uniform vec3 uColor; uniform float uOpacity;
varying float vY; varying float vRim;
void main() {
  float d = (vY - 0.5) * 2.0;
  float a = exp(-d * d * 5.0) * (0.35 + 0.65 * vRim);
  gl_FragColor = vec4(uColor * a * uOpacity, 1.0);
}`;

export class Bottle {
  root: THREE.Group;              // pivot (yaw/tilt); the model hangs under it
  model: THREE.Object3D;
  parts = new Map<string, THREE.Object3D>();
  private delta = new Map<string, THREE.Vector3>();   // node -> fully exploded translation
  private oledW = { value: new THREE.Vector3(1, 0, 0) };
  meshes: THREE.Mesh[] = [];
  readonly pivotY = 0.125;
  /** Act 5 base opening uses the clip's #1-#4 offsets times this, so the coil, pins and window clear the shell. */
  baseGain = 1.6;

  constructor(gltf: GLTF, env: THREE.Texture, oled: THREE.Texture[], maxAniso: number) {
    this.model = gltf.scene;
    this.root = new THREE.Group(); this.root.position.y = this.pivotY;
    this.model.position.y = -this.pivotY; this.root.add(this.model);

    this.model.traverse((o) => {
      if (/^P\d+_/.test(o.name) && !this.parts.has(o.name)) this.parts.set(o.name, o);
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      this.meshes.push(m);
      for (const mat of (Array.isArray(m.material) ? m.material : [m.material]) as THREE.MeshStandardMaterial[]) {
        mat.envMap = env; mat.envMapIntensity = 0.9;                 // r160 has no scene.environmentIntensity
        for (const t of [mat.map, mat.normalMap, mat.roughnessMap, mat.metalnessMap, mat.aoMap]) if (t) t.anisotropy = Math.min(8, maxAniso);
        if (mat.name.startsWith('AMOLED')) this.oledShader(mat, oled);
        if (mat.transparent) mat.depthWrite = false;
      }
    });

    // explode deltas: the clip runs from the assembled pose (0) to the exploded one (end)
    const clip = gltf.animations.find((a) => a.name === 'Explode');
    for (const tr of clip?.tracks ?? []) {
      const [node, prop] = tr.name.split('.');
      if (prop !== 'position') continue;
      const v = tr.values, n = v.length;
      this.delta.set(node, new THREE.Vector3(v[n - 3] - v[0], v[n - 2] - v[1], v[n - 1] - v[2]));
    }

    // soft glow shells hugging the blades (r 31.25 mm, 0.8 mm tall): 0.35 mm outside, 3.4 mm tall, Gaussian falloff
    this.halo('P17_LidLightRing', 0.2452, 0.0316);
    this.halo('P20_DisplayLightRing', 0.2530, 0.0316);
  }

  private oledShader(mat: THREE.MeshStandardMaterial, oled: THREE.Texture[]) {
    mat.roughness = 0.02;
    mat.emissiveMap = oled[0];
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uO1 = { value: oled[0] }; sh.uniforms.uO2 = { value: oled[1] }; sh.uniforms.uO3 = { value: oled[2] };
      sh.uniforms.uOW = this.oledW;
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D uO1; uniform sampler2D uO2; uniform sampler2D uO3; uniform vec3 uOW;')
        .replace('#include <emissivemap_fragment>', `
          vec3 oledC = texture2D(uO1, vEmissiveMapUv).rgb * uOW.x + texture2D(uO2, vEmissiveMapUv).rgb * uOW.y + texture2D(uO3, vEmissiveMapUv).rgb * uOW.z;
          totalEmissiveRadiance *= oledC;`);
    };
    mat.needsUpdate = true;
  }

  private halo(name: string, y: number, r: number) {
    const node = this.parts.get(name); if (!node) return;
    const mat = new THREE.ShaderMaterial({
      vertexShader: HALO_VS, fragmentShader: HALO_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uColor: { value: new THREE.Color(0x00e5ff) }, uOpacity: { value: 0.38 } },
    });
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.0034, 240, 1, true), mat);
    mesh.position.y = y; mesh.renderOrder = 10; mesh.name = name + '_halo';
    node.add(mesh);
  }

  setOled(w: [number, number, number]) { this.oledW.value.set(w[0], w[1], w[2]); }

  /** explode: all parts; base: #1-#4 only (with baseGain). */
  setExplode(explode: number, base: number) {
    for (const [name, d] of this.delta) {
      const node = this.parts.get(name); if (!node) continue;
      const n = +name.slice(1, name.indexOf('_'));
      const k = n <= 4 ? Math.max(explode, base * this.baseGain) : explode;
      node.position.copy(d).multiplyScalar(k);
    }
  }

  setBezel(rad: number) { const k = this.parts.get('P21_KnurlRing'); if (k) k.rotation.y = rad; }

  private local = new Map<string, THREE.Vector3>();
  /** World-space centre of a part's bounding box (local centre cached once, then moved with the node). */
  partCenter(name: string, out: THREE.Vector3) {
    const o = this.parts.get(name); if (!o) return out.set(0, 0, 0);
    let c = this.local.get(name);
    if (!c) {
      // in node space: quantized meshes carry their own transform under the part node
      const box = new THREE.Box3(); o.updateMatrixWorld(true); const inv = o.matrixWorld.clone().invert();
      o.traverse((m) => {
        const mesh = m as THREE.Mesh; if (!mesh.isMesh || m.name.endsWith('_halo')) return;
        mesh.geometry.computeBoundingBox(); box.union(mesh.geometry.boundingBox!.clone().applyMatrix4(inv.clone().multiply(mesh.matrixWorld)));
      });
      c = box.getCenter(new THREE.Vector3()); this.local.set(name, c);
    }
    return o.localToWorld(out.copy(c));
  }
}
