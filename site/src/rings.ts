// #17 / #20 light blades as pattern shaders (SITE_PROMPT §3, §10): state, progress and focus feedback.
// Colour #00E5FF and emission 3.5 come from pipeline/config.py (RING_HEX / RING_EMISSION), not re-tuned.
// Angle is measured in bottle space (via uInvRoot), so quantized GLB node transforms do not matter.
import * as THREE from 'three';

export const RING_HEX = 0x00e5ff;
export const RING_EMISSION = 3.5;
export const ACTION_HEX = 0xff5500;
export const PAIRED_HEX = 0x00ffb0;   // "green-cyan" for PAIRED (§5 C6)

const vert = /* glsl */`
uniform mat4 uInvRoot;
varying float vAng;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vec3 b = (uInvRoot * w).xyz;
  vAng = atan(-b.x, b.z);                       // 0 at the front (+Z), increasing clockwise seen from above
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const frag = /* glsl */`
#define PI 3.14159265
uniform vec3 uColor; uniform vec3 uFillColor;
uniform float uLevel;      // base brightness 0..1 (x emission)
uniform float uFill;       // 0..1 progress arc, clockwise from the front
uniform float uHead;       // angle of the highlight (gaze / tick / spin), radians
uniform float uHeadAmp;    // highlight strength
uniform float uHeadWidth;  // highlight half-width, radians
uniform float uEmission;
uniform float uDim;
varying float vAng;
float adiff(float a, float b) { float d = mod(a - b + PI, 2.0 * PI) - PI; return abs(d); }
void main() {
  float a = mod(vAng + 2.0 * PI, 2.0 * PI);
  float fill = step(a, uFill * 2.0 * PI - 1e-4);
  float head = uHeadAmp * exp(-pow(adiff(a, uHead) / max(uHeadWidth, 1e-3), 2.0));
  vec3 c = uColor * uLevel + uFillColor * fill * 0.9 + uColor * head;
  gl_FragColor = vec4(c * uEmission * uDim, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function ringMaterial(invRoot: THREE.Matrix4) {
  return new THREE.ShaderMaterial({
    name: 'ring-pattern',
    uniforms: {
      uInvRoot: { value: invRoot },
      uColor: { value: new THREE.Color(RING_HEX) },
      uFillColor: { value: new THREE.Color(RING_HEX) },
      uLevel: { value: 0.6 }, uFill: { value: 0 }, uHead: { value: 0 }, uHeadAmp: { value: 0 }, uHeadWidth: { value: 0.5 },
      uEmission: { value: RING_EMISSION }, uDim: { value: 1 },
    },
    vertexShader: vert, fragmentShader: frag, toneMapped: true,
  });
}

export type RingMode = 'breath' | 'fill' | 'spin' | 'pulse' | 'off' | 'wake' | 'steady';

/** Drives both rings from the state machine. */
export class Rings {
  mode: RingMode = 'steady';
  level = 0; levelGoal = 0.6;
  fill = 0; fillGoal = 0;
  color = new THREE.Color(RING_HEX); colorGoal = new THREE.Color(RING_HEX);
  gaze = 0; gazeAmp = 0;               // #17 looks toward the pointer (the enclosed #12 lens can't be seen)
  private tickT = -1; private lastTick = -10; private spin = 0;
  focus = 0;                           // a11y focus emphasis 0..1
  constructor(public mats: THREE.ShaderMaterial[], public lidMat: THREE.ShaderMaterial | null) {}

  /** Detent tick: a soft local bump, at most ~3 per second (§2 keeps: no flashing > 3 Hz). */
  tick(now: number) { if (now - this.lastTick > 0.34) { this.tickT = now; this.lastTick = now; } }

  update(dt: number, t: number, reduced: boolean) {
    const k = 1 - Math.exp(-dt * 6);
    let base = this.levelGoal;
    if (this.mode === 'breath') base = this.levelGoal * (0.55 + 0.45 * (0.5 + 0.5 * Math.sin(t * Math.PI * 2 * 0.2)));   // 0.2 Hz
    if (this.mode === 'pulse') base = this.levelGoal * (0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * Math.PI * 2 * 0.25)));
    if (this.mode === 'off') base = 0.03;
    this.level += (base - this.level) * k;
    this.fill += (this.fillGoal - this.fill) * (this.mode === 'fill' ? 1 : k);
    this.color.lerp(this.colorGoal, k);
    if (this.mode === 'spin' || this.mode === 'wake') this.spin += dt * (reduced ? 0 : 4.2);
    const tickAge = t - this.tickT;
    const tick = this.tickT > 0 && tickAge < 0.5 ? Math.exp(-tickAge * 9) : 0;
    for (const m of this.mats) {
      const u = m.uniforms;
      u.uLevel.value = this.level + this.focus * 0.35;
      u.uFill.value = this.fill;
      u.uColor.value.copy(this.color);
      u.uFillColor.value.copy(this.color);
      if (this.mode === 'spin') { u.uHead.value = this.spin; u.uHeadAmp.value = 1.2; u.uHeadWidth.value = 0.45; }
      else if (tick > 0.01) { u.uHead.value = 0; u.uHeadAmp.value = 1.4 * tick; u.uHeadWidth.value = 0.35; }
      else { u.uHeadAmp.value = 0; }
    }
    if (this.lidMat && this.mode !== 'spin' && tick <= 0.01) {
      const u = this.lidMat.uniforms;
      u.uHead.value = this.gaze; u.uHeadAmp.value = this.gazeAmp; u.uHeadWidth.value = 0.32;
    }
  }
}
