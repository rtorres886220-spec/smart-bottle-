// Liquid (SITE_PROMPT §9): a lathe fitted to the P8_InnerVessel cavity (profile measured from the mesh by
// ray casts, not hard-coded), fill-plane shader (discard above the plane, back faces drawn as the surface),
// damped-spring wobble from the bottle's angular velocity + device tilt, ≤ 12°, none under reduced motion.
import * as THREE from 'three';
import { LIQUIDS, LiquidId } from './copy';
import { Spring, clamp } from './spring';

export interface VesselProfile { points: THREE.Vector2[]; floor: number; top: number; rBody: number; rNeck: number; derived: boolean; }

/** Inner cavity of the vessel, measured with horizontal rays from the axis (bottle at rest pose). */
export function measureVessel(vessel: THREE.Object3D, root: THREE.Object3D): VesselProfile {
  root.updateMatrixWorld(true);
  const ray = new THREE.Raycaster();
  const meshes: THREE.Mesh[] = [];
  vessel.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh); });
  const cast = (o: THREE.Vector3, d: THREE.Vector3) => {
    ray.set(root.localToWorld(o.clone()), d.clone().transformDirection(root.matrixWorld));
    const h = ray.intersectObjects(meshes, false)[0];
    return h ? root.worldToLocal(h.point.clone()) : null;
  };
  const floorHit = cast(new THREE.Vector3(0, 0.12, 0), new THREE.Vector3(0, -1, 0));
  const floor = floorHit ? floorHit.y : 0.0255;
  const pts: THREE.Vector2[] = [];
  let derived = !!floorHit, top = 0.222;
  for (let y = floor + 0.0015; y <= 0.2225; y += 0.003) {
    const h = cast(new THREE.Vector3(0, y, 0), new THREE.Vector3(1, 0, 0));
    if (!h) { derived = false; continue; }
    pts.push(new THREE.Vector2(Math.hypot(h.x, h.z) * 0.985, y)); top = y;
  }
  if (pts.length < 8) {           // fallback: SCAD values (VESSEL_BODY_ID 62, NECK_ID 52, floor 25.5, top 222 mm)
    derived = false; pts.length = 0;
    for (const [r, y] of [[0.031, 0.0265], [0.031, 0.204], [0.026, 0.21], [0.026, 0.222]]) pts.push(new THREE.Vector2(r * 0.985, y));
    top = 0.222;
  }
  const rBody = Math.max(...pts.map((p) => p.x)), rNeck = pts[pts.length - 1].x;
  const prof = [new THREE.Vector2(0, floor + 0.0004), ...pts, new THREE.Vector2(0, top)];
  return { points: prof, floor, top, rBody, rNeck, derived };
}

const liquidVert = /* glsl */`
varying vec3 vW; varying vec3 vN;
void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`;
const liquidFrag = /* glsl */`
uniform vec3 uP; uniform vec3 uNrm; uniform vec3 uColor; uniform float uAlpha; uniform float uOpacity; uniform float uTime;
varying vec3 vW; varying vec3 vN;
void main() {
  if (dot(vW - uP, uNrm) > 0.0) discard;
  vec3 V = normalize(cameraPosition - vW);
  vec3 col; float a;
  if (gl_FrontFacing) {
    float f = pow(1.0 - abs(dot(V, normalize(vN))), 2.0);
    col = uColor * (0.35 + 0.75 * f); a = uAlpha * (0.55 + 0.45 * f);
  } else {
    float ripple = 0.06 * sin(vW.x * 900.0 + uTime * 2.0) * sin(vW.z * 800.0 - uTime * 1.6);
    col = uColor * (1.1 + ripple) + vec3(0.06); a = min(1.0, uAlpha + 0.3);
  }
  gl_FragColor = vec4(col, a * uOpacity);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const causticFrag = /* glsl */`
uniform float uTime; uniform vec3 uColor; uniform float uOpacity; varying vec2 vUv;
// classic "water turbulence" caustic web (sum of distorted sines), 0..1
float caustic(vec2 uv, float t) {
  vec2 p = mod(uv * 6.28318, 6.28318) - 250.0; vec2 i = p; float c = 1.0; float inten = 0.005;
  for (int n = 0; n < 4; n++) {
    float tt = t * (1.0 - (3.5 / float(n + 1)));
    i = p + vec2(cos(tt - i.x) + sin(tt + i.y), sin(tt - i.y) + cos(tt + i.x));
    c += 1.0 / length(vec2(p.x / (sin(i.x + tt) / inten), p.y / (cos(i.y + tt) / inten)));
  }
  c /= 4.0; c = 1.17 - pow(c, 1.4);
  return clamp(pow(abs(c), 8.0), 0.0, 1.0);
}
void main() {
  float c = caustic(vUv * 2.2, uTime * 0.5 + 23.0);
  float edge = smoothstep(0.5, 0.44, length(vUv - 0.5));
  gl_FragColor = vec4((uColor * 0.05 + vec3(0.6, 0.97, 1.0) * c * 0.9) * edge * uOpacity, 1.0);
}`;
const glowFrag = /* glsl */`
uniform vec3 uColor; uniform float uOpacity; varying vec2 vUv;
void main() { float d = length(vUv - 0.5) * 2.0; float g = exp(-d * d * 6.0) + 0.6 * smoothstep(0.32, 0.28, d); gl_FragColor = vec4(uColor * g * uOpacity, 1.0); }`;
const uvVert = /* glsl */`varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

export class Liquid {
  readonly mesh: THREE.Mesh;
  readonly caustic: THREE.Mesh;
  readonly eye: THREE.Mesh;
  readonly mat: THREE.ShaderMaterial;
  level = new Spring(0.72, 3.2, 0.9);
  kind: LiquidId = 'water';
  private color = new THREE.Color(LIQUIDS.water.color);
  private alpha: number = LIQUIDS.water.alpha;
  private tx = new Spring(0, 5.5, 0.32); private tz = new Spring(0, 5.5, 0.32);   // wobble angles (rad), ~1.5 s settle
  visible = 0;           // 0..1 fade (x-ray / inside)
  eyeLevel = 0;          // spectrometer glow 0..1
  inside = 0;            // caustic surface visible from below (C5)
  wobble = true;
  tiltInput = new THREE.Vector2();   // device tilt (rad), from input.ts
  private lastYaw = 0; private lastRoll = 0;

  constructor(readonly prof: VesselProfile, parent: THREE.Object3D) {
    const geo = new THREE.LatheGeometry(prof.points, 48);
    this.mat = new THREE.ShaderMaterial({
      name: 'liquid', vertexShader: liquidVert, fragmentShader: liquidFrag,
      uniforms: { uP: { value: new THREE.Vector3() }, uNrm: { value: new THREE.Vector3(0, 1, 0) }, uColor: { value: this.color.clone() }, uAlpha: { value: this.alpha }, uOpacity: { value: 0 }, uTime: { value: 0 } },
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
    });
    this.mesh = new THREE.Mesh(geo, this.mat); this.mesh.name = 'liquid'; this.mesh.renderOrder = 2;
    parent.add(this.mesh);
    const disc = new THREE.CircleGeometry(prof.rBody, 48); disc.rotateX(Math.PI / 2);   // faces down (seen from inside)
    this.caustic = new THREE.Mesh(disc, new THREE.ShaderMaterial({ name: 'caustic', vertexShader: uvVert, fragmentShader: causticFrag, uniforms: { uTime: { value: 0 }, uColor: { value: this.color.clone() }, uOpacity: { value: 0 } }, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    this.caustic.name = 'caustic'; parent.add(this.caustic);
    const eyeGeo = new THREE.CircleGeometry(0.016, 32); eyeGeo.rotateX(-Math.PI / 2);
    this.eye = new THREE.Mesh(eyeGeo, new THREE.ShaderMaterial({ name: 'eye', vertexShader: uvVert, fragmentShader: glowFrag, uniforms: { uColor: { value: new THREE.Color(0x00e5ff) }, uOpacity: { value: 0 } }, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.eye.position.y = 0.0246; this.eye.name = 'spectrometer-eye'; parent.add(this.eye);
  }

  get levelY() { return this.prof.floor + clamp(this.level.x, 0, 1) * (this.prof.top - this.prof.floor); }

  setKind(k: LiquidId) { this.kind = k; }

  update(dt: number, t: number, root: THREE.Object3D, reduced: boolean) {
    this.level.step(dt);
    const L = LIQUIDS[this.kind];
    const k = 1 - Math.exp(-dt * 4);
    this.color.lerp(new THREE.Color(L.color), k); this.alpha += (L.alpha - this.alpha) * k;
    // wobble: driven by yaw/roll velocity of the bottle and device tilt; clamped to 12°
    const yaw = root.rotation.y, roll = root.rotation.z;
    const wy = dt > 0 ? (yaw - this.lastYaw) / dt : 0, wr = dt > 0 ? (roll - this.lastRoll) / dt : 0;
    this.lastYaw = yaw; this.lastRoll = roll;
    const on = this.wobble && !reduced;
    const max = THREE.MathUtils.degToRad(12);
    if (on) { this.tx.v += -wy * 0.05 + 0; this.tz.v += wr * 0.05; this.tx.to(clamp(this.tiltInput.x, -max, max)); this.tz.to(clamp(this.tiltInput.y, -max, max)); }
    else { this.tx.set(0); this.tz.set(0); }
    this.tx.step(dt); this.tz.step(dt);
    this.tx.x = clamp(this.tx.x, -max, max); this.tz.x = clamp(this.tz.x, -max, max);
    const n = new THREE.Vector3(Math.sin(this.tx.x), 1, Math.sin(this.tz.x)).normalize();
    const u = this.mat.uniforms;
    root.updateMatrixWorld();
    u.uP.value.copy(root.localToWorld(new THREE.Vector3(0, this.levelY, 0)));
    u.uNrm.value.copy(n);
    u.uColor.value.copy(this.color); u.uAlpha.value = this.alpha; u.uTime.value = t;
    u.uOpacity.value = this.visible * (1 - this.inside);
    this.mesh.visible = u.uOpacity.value > 0.003;
    const cu = (this.caustic.material as THREE.ShaderMaterial).uniforms;
    cu.uTime.value = reduced ? 0 : t; cu.uColor.value.copy(this.color); cu.uOpacity.value = this.inside;
    this.caustic.visible = this.inside > 0.003;
    this.caustic.position.y = this.levelY;
    const eu = (this.eye.material as THREE.ShaderMaterial).uniforms;
    eu.uOpacity.value = this.eyeLevel;
    this.eye.visible = this.eyeLevel > 0.003;
  }

  get wobbleDeg() { return THREE.MathUtils.radToDeg(Math.max(Math.abs(this.tx.x), Math.abs(this.tz.x))); }
}

const xrayVert = /* glsl */`
varying vec3 vW; varying vec3 vN;
void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`;
const xrayFrag = /* glsl */`
uniform vec3 uColor; uniform float uOpacity; uniform float uMaxAlpha; varying vec3 vW; varying vec3 vN;
void main() {
  vec3 V = normalize(cameraPosition - vW);
  float f = pow(1.0 - abs(dot(V, normalize(vN))), 2.5);
  gl_FragColor = vec4(uColor * (0.25 + 1.6 * f), (0.02 + (uMaxAlpha - 0.02) * f) * uOpacity);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** Fresnel rim: x-ray shell (α ≤ 0.15, §9) and the ANATOMY hover rim highlight. */
export function rimMaterial(maxAlpha = 0.15, color = 0x00e5ff) {
  return new THREE.ShaderMaterial({
    name: 'rim', vertexShader: xrayVert, fragmentShader: xrayFrag,
    uniforms: { uColor: { value: new THREE.Color(color) }, uOpacity: { value: 0 }, uMaxAlpha: { value: maxAlpha } },
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
  });
}
