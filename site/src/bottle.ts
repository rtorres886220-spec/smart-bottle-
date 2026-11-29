// GLB part registry, explode clip, picking, lid rig, x-ray, rim highlight, dimming and part effects.
// Materials stay as shipped in the GLB (SITE_PROMPT §10) except: #17/#20 get the ring pattern shader (same
// colour and emission), #18 gets the live screen as emissiveMap at the GLB's 1.6, #19 gets polygonOffset (§14.4).
import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { Spring } from './spring';
import { ringMaterial, Rings } from './rings';
import { Liquid, measureVessel, rimMaterial } from './liquid';

export const LID_PARTS = [12, 13, 14, 15, 16, 17, 18, 19, 20, 21];   // flip / unscrew together; #9–#11 stay on the neck
const CAP_PARTS = new Set([14, 17, 18, 19, 20, 21]);
export const FACET0 = -22.5;  // detent 0 faces this facet: facets are centred at 22.5° + k·45° (BIA strips at ±22.5°, pad at 67.5°)

export type Region = 'cap' | 'button' | 'strips' | 'pad' | 'body' | 'dock';
export interface Hit { part: number; region: Region; uv?: THREE.Vector2; point: THREE.Vector3; mesh: THREE.Mesh; }

export class Bottle {
  readonly root = new THREE.Group();          // yaw (dial), tilt (pour-out), drop (pair bounce)
  model: THREE.Object3D | null = null;
  readonly parts = new Map<number, THREE.Object3D>();
  readonly meshPart = new Map<THREE.Mesh, number>();
  readonly meshes: THREE.Mesh[] = [];
  readonly pickables: THREE.Mesh[] = [];
  readonly invRoot = new THREE.Matrix4();
  rings!: Rings;
  oledMat!: THREE.MeshStandardMaterial;
  liquid!: Liquid;
  private mixer!: THREE.AnimationMixer;
  private action!: THREE.AnimationAction;
  private duration = 2;
  private lidSpin = new THREE.Group(); private hingeA = new THREE.Group(); private hingeB = new THREE.Group();
  private xray: { mats: THREE.Material[]; overlay: THREE.Mesh[] }[] = [];
  private rims = new Map<number, THREE.Mesh[]>();
  private baseOpacity = new Map<THREE.Material, number>();
  private transmissive: THREE.MeshPhysicalMaterial[] = [];
  private stripFx: THREE.ShaderMaterial | null = null;
  private drops: THREE.Points | null = null; private dropSeeds: Float32Array | null = null;
  readonly opacity = new Map<number, number>();
  readonly opacityGoal = new Map<number, number>();
  rimGoal = new Map<number, number>();
  // springs driven by the state machine
  readonly explode = new Spring(0, 5, 1);
  readonly yaw = new Spring(THREE.MathUtils.degToRad(-FACET0), 20, 0.85);   // dial snap ≤ 250 ms
  readonly lid = new Spring(0, 7, 0.7);
  readonly unscrew = new Spring(0, 3.2, 1);
  readonly tilt = new Spring(0, 6, 0.8);
  readonly drop = new Spring(0, 12, 0.32);    // LSR bounce
  readonly xrayK = new Spring(0, 9, 1);       // 400 ms cross-fade
  stripProg = 0; padProg = 0;
  knurlSpin = 0;
  // loader parts (S0)
  readonly silhouette = new THREE.Group();
  dockArc: THREE.ShaderMaterial;
  private dockArcMesh: THREE.Mesh;
  private glow: THREE.Mesh;
  glowLevel = 0;
  transmissionOn = false;

  constructor() {
    this.root.name = 'bottle-root';
    const dark = new THREE.MeshStandardMaterial({ color: 0x16181c, metalness: 0.6, roughness: 0.45 });
    const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.0395, 0.0395, 0.208, 8), dark); shell.position.y = 0.118;
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.031, 0.031, 0.035, 32), dark); lid.position.y = 0.2395;
    const dock = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.011, 32), dark); dock.position.y = -0.0055;
    this.silhouette.add(shell, lid, dock); this.silhouette.name = 'silhouette';
    this.root.add(this.silhouette);
    this.dockArc = ringMaterial(this.invRoot);
    const arc = new THREE.TorusGeometry(0.0462, 0.0008, 8, 160); arc.rotateX(Math.PI / 2);
    this.dockArcMesh = new THREE.Mesh(arc, this.dockArc); this.dockArcMesh.position.y = 0.0004; this.dockArcMesh.name = 'dock-led-arc';
    this.root.add(this.dockArcMesh);
    const g = new THREE.CircleGeometry(0.11, 48); g.rotateX(-Math.PI / 2);
    this.glow = new THREE.Mesh(g, new THREE.ShaderMaterial({
      name: 'coil-glow', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uLevel: { value: 0 }, uColor: { value: new THREE.Color(0x00e5ff) } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform float uLevel; uniform vec3 uColor; varying vec2 vUv; void main(){ float d = length(vUv-0.5)*2.0; float g = smoothstep(1.0, 0.38, d) * smoothstep(0.30, 0.42, d); gl_FragColor = vec4(uColor * g * uLevel * 0.55, 1.0); }',
    }));
    this.glow.position.y = -0.0108; this.glow.name = 'coil-glow';
    this.root.add(this.glow);
  }

  attach(gltf: GLTF, maxAniso: number) {
    const model = gltf.scene.getObjectByName('SmartBottle') ?? gltf.scene;
    this.model = model;
    this.root.add(gltf.scene);
    gltf.scene.traverse((o) => { const p = o.userData?.part; if (typeof p === 'number') this.parts.set(p, o); });
    // lid rig: spin/lift group (axis-centred) -> hinge at the back top edge -> parts; identity at rest,
    // so the Explode clip's translations (bound by node name) stay exact.
    const H = new THREE.Vector3(0, 0.246, -0.031);
    model.add(this.lidSpin); this.lidSpin.add(this.hingeA); this.hingeA.add(this.hingeB);
    this.hingeA.position.copy(H); this.hingeB.position.copy(H).negate();
    for (const n of LID_PARTS) { const o = this.parts.get(n); if (o) this.hingeB.add(o); }
    this.mixer = new THREE.AnimationMixer(gltf.scene);
    const clip = gltf.animations.find((a) => a.name === 'Explode') ?? gltf.animations[0];
    this.duration = clip.duration;
    this.action = this.mixer.clipAction(clip);
    this.action.setLoop(THREE.LoopOnce, 1); this.action.clampWhenFinished = true;   // §14.1
    this.action.play(); this.action.paused = true; this.action.time = 0; this.mixer.update(0);

    const ringMats: THREE.ShaderMaterial[] = []; let lidRing: THREE.ShaderMaterial | null = null;
    gltf.scene.traverse((o) => {
      const m = o as THREE.Mesh; if (!m.isMesh) return;
      let p: THREE.Object3D | null = m; while (p && typeof p.userData?.part !== 'number') p = p.parent;
      const part = p ? (p.userData.part as number) : 0;
      this.meshes.push(m); this.meshPart.set(m, part);
      if (part === 17 || part === 20) {
        const rm = ringMaterial(this.invRoot); m.material = rm; ringMats.push(rm); if (part === 17) lidRing = rm;
        return;
      }
      const mat = (m.material as THREE.Material).clone() as THREE.MeshPhysicalMaterial;   // per-part, so dimming one part never dims another
      m.material = mat;
      for (const k of ['map', 'emissiveMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap'] as const) { const t = (mat as any)[k] as THREE.Texture | null; if (t) t.anisotropy = maxAniso; }
      this.baseOpacity.set(mat, mat.opacity);
      if (part === 19) { mat.polygonOffset = true; mat.polygonOffsetFactor = -1; mat.polygonOffsetUnits = -1; }
      if (/AMOLED/.test(mat.name)) this.oledMat = mat;
      if ((mat as THREE.MeshPhysicalMaterial).transmission > 0) { mat.userData.transmission = mat.transmission; this.transmissive.push(mat); }
      if (!mat.transparent) this.pickables.push(m);        // #19 glass is excluded, so a tap on the screen hits #18 (§14.4)
    });
    this.rings = new Rings(ringMats, lidRing);
    for (const n of this.parts.keys()) { this.opacity.set(n, 1); this.opacityGoal.set(n, 1); }
    this.setTransmission(false);
    // x-ray overlays for the shell and the vessel (§9)
    for (const n of [5, 8]) {
      const node = this.parts.get(n)!; const entry = { mats: [] as THREE.Material[], overlay: [] as THREE.Mesh[] };
      node.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh || m.userData.overlay) return; entry.mats.push(m.material as THREE.Material); const ov = new THREE.Mesh(m.geometry, rimMaterial(n === 5 ? 0.15 : 0.1)); ov.userData.overlay = true; ov.visible = false; ov.renderOrder = 3; m.add(ov); entry.overlay.push(ov); });
      this.xray.push(entry);
    }
    // GRIP: current lines along both strips
    const strips = this.parts.get(6);
    if (strips) {
      this.stripFx = new THREE.ShaderMaterial({
        name: 'strip-current', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
        uniforms: { uInvRoot: { value: this.invRoot }, uProg: { value: 0 }, uTime: { value: 0 } },
        vertexShader: 'uniform mat4 uInvRoot; varying float vY; void main(){ vec4 w = modelMatrix*vec4(position,1.0); vY = (uInvRoot*w).y; gl_Position = projectionMatrix*viewMatrix*w; }',
        fragmentShader: 'uniform float uProg; uniform float uTime; varying float vY; void main(){ float b = pow(0.5+0.5*sin(vY*260.0 - uTime*16.0), 8.0); float reach = smoothstep(0.0, 0.01, (0.096 + uProg*0.106) - vY); gl_FragColor = vec4(vec3(0.0,0.9,1.0) * (0.25 + 1.8*b) * reach * min(uProg*4.0, 1.0) * 2.2, 1.0); }',
      });
      strips.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh || m.userData.overlay) return; const ov = new THREE.Mesh(m.geometry, this.stripFx!); ov.userData.overlay = true; ov.visible = false; m.add(ov); });
    }
    // SWEAT: droplets wicking into the pad (bottle space)
    const N = 56, pos = new Float32Array(N * 3); this.dropSeeds = new Float32Array(N * 4);
    for (let i = 0; i < N; i++) this.dropSeeds.set([Math.random(), Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random()], i * 4);
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.drops = new THREE.Points(dg, new THREE.PointsMaterial({ color: 0x9fe8ff, size: 0.0014, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, map: dotTexture() }));
    this.drops.name = 'sweat-drops'; this.drops.frustumCulled = false; this.root.add(this.drops);
    // liquid fitted to the measured vessel cavity
    this.root.updateMatrixWorld(true);
    const prof = measureVessel(this.parts.get(8)!, this.root);
    this.liquid = new Liquid(prof, this.root);
    this.silhouette.visible = false;
  }

  setTransmission(on: boolean) {
    // The clear-PC lenses (#4 lens, #12) are enclosed when assembled and opaque; their transmission pass
    // re-renders the scene, so it only runs while they can be seen (x-ray, anatomy, inside). Look unchanged.
    if (on === this.transmissionOn) return;
    this.transmissionOn = on;
    for (const m of this.transmissive) m.transmission = on ? m.userData.transmission : 0;
  }

  get explodeTime() { return this.action ? this.action.time : 0; }

  /** Rim highlight on a part (ANATOMY hover/focus). Overlays are made on first use. */
  private rimMeshes(n: number) {
    let r = this.rims.get(n); if (r) return r;
    r = []; const node = this.parts.get(n); if (!node) return r;
    node.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh || m.userData.overlay) return; const ov = new THREE.Mesh(m.geometry, rimMaterial(0.55)); ov.userData.overlay = true; ov.renderOrder = 4; ov.visible = false; m.add(ov); r!.push(ov); });
    this.rims.set(n, r); return r;
  }

  pick(ray: THREE.Raycaster): Hit | null {
    const h = ray.intersectObjects(this.pickables, false)[0];
    if (!h) return null;
    const mesh = h.object as THREE.Mesh; const part = this.meshPart.get(mesh) ?? 0;
    const region: Region = part === 15 || part === 16 ? 'button' : CAP_PARTS.has(part) || (part >= 12 && part <= 13) ? 'cap'
      : part === 6 ? 'strips' : part === 7 ? 'pad' : part <= 2 ? 'dock' : 'body';
    return { part, region, uv: h.uv?.clone(), point: h.point.clone(), mesh };
  }

  private restCenter = new Map<number, THREE.Vector3>();
  /** Where part n's centre ends up at explode t (0..1), in world space: rest centre + its Explode offset (the clip is linear). */
  partCenterAt(n: number, t: number, out = new THREE.Vector3()) {
    const o = this.parts.get(n); if (!o) return out.set(0, 0, 0);
    let c = this.restCenter.get(n);
    if (!c) {
      const keep = this.action.time; this.action.time = 0; this.mixer.update(0); this.root.updateMatrixWorld(true);
      c = this.root.worldToLocal(new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3()));
      this.restCenter.set(n, c); this.action.time = keep; this.mixer.update(0); this.root.updateMatrixWorld(true);
    }
    const off = (o.userData.explode_offset_m as number) ?? 0;
    return this.root.localToWorld(out.copy(c).add(new THREE.Vector3(0, off * t, 0)));
  }

  partCenter(n: number, out = new THREE.Vector3()) {
    const o = this.parts.get(n); if (!o) return out.set(0, 0, 0);
    return new THREE.Box3().setFromObject(o).getCenter(out);
  }
  partSize(n: number) { const o = this.parts.get(n); if (!o) return 0.05; const s = new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3()); return Math.max(s.x, s.y, s.z); }

  update(dt: number, t: number, reduced: boolean) {
    for (const s of [this.explode, this.yaw, this.lid, this.unscrew, this.tilt, this.drop, this.xrayK]) s.step(dt);
    this.root.rotation.set(0, this.yaw.x, this.tilt.x);
    this.root.position.y = this.drop.x;
    this.root.updateMatrixWorld();
    this.invRoot.copy(this.root.matrixWorld).invert();
    const g = this.glow.material as THREE.ShaderMaterial; g.uniforms.uLevel.value = this.glowLevel; this.glow.visible = this.glowLevel > 0.003;
    if (!this.model) return;
    const te = Math.min(Math.max(this.explode.x, 0) * this.duration, this.duration - 0.001);   // §14.1
    this.action.time = te; this.mixer.update(0);
    // lid: flip open about the back hinge; unscrew = spin + lift + slide aside
    const u = Math.max(0, this.unscrew.x);
    this.hingeA.rotation.x = -THREE.MathUtils.degToRad(58) * Math.max(0, this.lid.x);
    this.lidSpin.rotation.y = -u * Math.PI * 3;
    this.lidSpin.position.set(u > 0.6 ? (u - 0.6) / 0.4 * 0.11 : 0, u * 0.07, 0);
    const knurl = this.parts.get(21); if (knurl) knurl.rotation.y = this.knurlSpin;
    // x-ray cross-fade (400 ms)
    const k = Math.min(Math.max(this.xrayK.x, 0), 1);
    for (const e of this.xray) {
      const dim = this.dimOf(e === this.xray[0] ? 5 : 8);
      for (const m of e.mats) { const want = k > 0.002 || dim < 0.999; if (m.transparent !== want) { m.transparent = want; m.depthWrite = !want; m.needsUpdate = true; } m.opacity = (this.baseOpacity.get(m) ?? 1) * (1 - k) * this.dimOf(e === this.xray[0] ? 5 : 8); }
      for (const o of e.overlay) { o.visible = k > 0.002; (o.material as THREE.ShaderMaterial).uniforms.uOpacity.value = k; }
    }
    this.setTransmission(k > 0.01 || this.explode.x > 0.02 || u > 0.02);
    // dimming (anatomy focus) + rim
    const a = 1 - Math.exp(-dt * 8);
    for (const [n, goal] of this.opacityGoal) {
      const cur = this.opacity.get(n)!; const next = cur + (goal - cur) * a; this.opacity.set(n, Math.abs(next - goal) < 0.002 ? goal : next);
    }
    for (const m of this.meshes) {
      const n = this.meshPart.get(m)!; if (n === 5 || n === 8) continue;
      const o = this.opacity.get(n) ?? 1;
      const mat = m.material as THREE.Material;
      if ((mat as THREE.ShaderMaterial).isShaderMaterial) { const sm = mat as THREE.ShaderMaterial; if (sm.uniforms.uDim) sm.uniforms.uDim.value = o; continue; }
      const base = this.baseOpacity.get(mat) ?? 1; const want = o < 0.999 || base < 1;
      if (mat.transparent !== want) { mat.transparent = want; mat.needsUpdate = true; }
      mat.opacity = base * o; mat.depthWrite = o > 0.99 && base >= 1;
    }
    for (const [n, goal] of this.rimGoal) {
      const r = this.rimMeshes(n);
      for (const ov of r) { const u2 = (ov.material as THREE.ShaderMaterial).uniforms.uOpacity; u2.value += (goal - u2.value) * a; ov.visible = u2.value > 0.01; }
    }
    // GRIP current lines
    if (this.stripFx) {
      this.stripFx.uniforms.uProg.value = this.stripProg; this.stripFx.uniforms.uTime.value = reduced ? 0 : t;
      this.parts.get(6)?.traverse((o) => { if (o.userData.overlay) o.visible = this.stripProg > 0.001; });
    }
    // SWEAT droplets: start 8–26 mm off the pad, wick into it as the hold progresses
    if (this.drops && this.dropSeeds) {
      const mat = this.drops.material as THREE.PointsMaterial; mat.opacity = Math.min(this.padProg * 3, 1) * (this.padProg < 1 ? 1 : 0.4);
      this.drops.visible = this.padProg > 0.001;
      if (this.drops.visible) {
        const pos = this.drops.geometry.getAttribute('position') as THREE.BufferAttribute; const s = this.dropSeeds;
        const a0 = THREE.MathUtils.degToRad(67.5), nx = Math.sin(a0), nz = Math.cos(a0), tx = Math.cos(a0), tz = -Math.sin(a0);
        for (let i = 0; i < pos.count; i++) {
          const [d0, sx, sy, ph] = [s[i * 4], s[i * 4 + 1], s[i * 4 + 2], s[i * 4 + 3]];
          const local = Math.min(Math.max((this.padProg * 1.4 - ph * 0.4), 0), 1);
          const dist = 0.0385 + (0.008 + d0 * 0.018) * (1 - local);
          const spread = 0.012 * (1 - local * 0.8);
          pos.setXYZ(i, nx * dist + tx * sx * spread, 0.195 + sy * spread * 0.9 + (reduced ? 0 : Math.sin(t * 2 + ph * 6) * 0.0006), nz * dist + tz * sx * spread);
        }
        pos.needsUpdate = true;
      }
    }
  }

  /** Inside the vessel the studio reflections would glare; the walls dim to the inside light (C5). */
  insideLook(k: number) {
    this.parts.get(8)?.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; if (m && 'envMapIntensity' in m && !(o.userData.overlay)) m.envMapIntensity = 1 - 0.9 * k; });
  }

  dimOf(n: number) { return this.opacity.get(n) ?? 1; }

  setDockProgress(p: number, level = 0.5) {
    const u = this.dockArc.uniforms; u.uFill.value = p; u.uLevel.value = 0.08; u.uFillColor.value.setHex(0x00e5ff); u.uEmission.value = 3.5 * level;
    this.dockArcMesh.visible = level > 0.002;
  }

  /** Shader variants used later, compiled during S0 so no state change stalls (§8). */
  warmup(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
    const hidden: THREE.Object3D[] = [];
    this.root.traverse((o) => { if (!o.visible) { hidden.push(o); o.visible = true; } });
    for (const n of [1, 2, 3, 4, 6, 7]) this.rimMeshes(n);
    this.root.traverse((o) => { if (!o.visible) { hidden.push(o); o.visible = true; } });
    const trans = this.transmissionOn;
    for (const on of [false, true]) {
      this.setTransmission(on);
      for (const m of this.meshes) { const mat = m.material as THREE.Material; if (!(mat as THREE.ShaderMaterial).isShaderMaterial) { mat.transparent = on; mat.needsUpdate = true; } }
      renderer.compile(scene, camera);
    }
    for (const m of this.meshes) { const mat = m.material as THREE.Material; if (!(mat as THREE.ShaderMaterial).isShaderMaterial) { mat.transparent = (this.baseOpacity.get(mat) ?? 1) < 1; mat.needsUpdate = true; } }
    this.setTransmission(!trans); this.setTransmission(trans);
    renderer.compile(scene, camera);
    for (const o of hidden) o.visible = false;
  }
}

function dotTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!;
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.4, 'rgba(255,255,255,0.6)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
