// The six-act scroll timeline as pure functions of progress p (0..1): camera, bottle pose, explode amounts,
// OLED screen weights, bezel angle and overlay opacities. main.ts only applies what these return.

export const ACTS: [number, number][] = [[0, 0.16], [0.16, 0.34], [0.34, 0.50], [0.50, 0.74], [0.74, 0.88], [0.88, 1]];

export interface Pose {
  tx: number; ty: number; tz: number;  // camera target (m, model space)
  h: number;                           // visible height at the target (m), desktop
  el: number;                          // camera elevation (deg)
  ry: number; rx: number;              // bottle yaw / tilt (rad)
  sx: number;                          // desktop lens shift (NDC x): + puts the bottle right of centre
  msx: number;                         // phone lens shift (NDC x)
  mh: number;                          // phone visible height inside the upper 56% (m)
  explode: number;                     // all 21 parts, 0..1 of the Explode clip
  base: number;                        // bottom stack #1-#4 only, 0..1
}

const A1: Pose = { tx: 0, ty: 0.125, tz: 0, h: 0.355, el: 8, ry: -0.40, rx: 0.08, sx: 0.16, msx: -0.30, mh: 0.30, explode: 0, base: 0 };
const A2: Pose = { tx: 0, ty: 0.247, tz: 0.004, h: 0.138, el: 42, ry: -0.30, rx: 0.0, sx: 0.08, msx: -0.28, mh: 0.105, explode: 0, base: 0 };
const A3: Pose = { tx: 0.004, ty: 0.162, tz: 0.02, h: 0.215, el: 6, ry: -0.62, rx: 0.03, sx: -0.20, msx: 0, mh: 0.17, explode: 0, base: 0 };
const A4: Pose = { tx: 0, ty: 0.272, tz: 0, h: 0.80, el: 7, ry: -0.40, rx: 0.0, sx: 0.27, msx: 0, mh: 0.74, explode: 1, base: 0 };
const A4x: Pose = { ...A4, explode: 0 };
const A5: Pose = { tx: 0, ty: -0.045, tz: 0, h: 0.215, el: 20, ry: -0.20, rx: 0.0, sx: -0.18, msx: 0, mh: 0.20, explode: 0, base: 1 };
const A5x: Pose = { ...A5, base: 0 };
const A6: Pose = { tx: 0, ty: 0.125, tz: 0, h: 0.355, el: 8, ry: -0.65, rx: 0.05, sx: -0.30, msx: 0, mh: 0.30, explode: 0, base: 0 };

/** (p, pose) keys; between keys the pose is interpolated with a smootherstep. */
const KEYS: [number, Pose][] = [
  [0.00, A1], [0.13, A1],
  [0.20, A2], [0.31, A2],
  [0.38, A3], [0.47, A3],
  [0.53, A4x], [0.565, A4], [0.69, A4],
  [0.735, A4x], [0.75, { ...A5x }],
  [0.79, A5], [0.85, A5],
  [0.875, A5x], [0.93, A6], [1.00, A6],
];

export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (x: number) => { x = clamp(x); return x * x * x * (x * (x * 6 - 15) + 10); };
export const ramp = (p: number, a: number, b: number) => smooth((p - a) / (b - a));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export function pose(p: number): Pose {
  p = clamp(p);
  let i = 0; while (i < KEYS.length - 2 && p > KEYS[i + 1][0]) i++;
  const [p0, a] = KEYS[i], [p1, b] = KEYS[i + 1];
  const t = smooth((p - p0) / Math.max(1e-6, p1 - p0));
  const out = {} as Pose;
  for (const k of Object.keys(a) as (keyof Pose)[]) out[k] = lerp(a[k], b[k], t);
  return out;
}

/** Which act p is in (0..5). */
export const actAt = (p: number) => { for (let i = ACTS.length - 1; i >= 0; i--) if (p >= ACTS[i][0]) return i; return 0; };

/** Copy block visibility for act i: fades over the first/last 3% of its range (act 1 starts visible, act 6 stays). */
export function copyAlpha(i: number, p: number) {
  const [a, b] = ACTS[i]; const f = 0.03;
  const fin = i === 0 ? 1 : ramp(p, a - 0.005, a + f);
  const fout = i === ACTS.length - 1 ? 1 : 1 - ramp(p, b - f, b + 0.005);
  return Math.min(fin, fout);
}

/** OLED screen weights [telemetry, fueling, recovery]: 1 -> 2 -> 3 through act 2, back to 1 for the final act. */
export function oled(p: number): [number, number, number] {
  const to2 = ramp(p, 0.205, 0.235), to3 = ramp(p, 0.265, 0.295), back = ramp(p, 0.88, 0.92);
  let w: [number, number, number] = [1 - to2, to2 * (1 - to3), to3];
  if (back > 0) w = [w[0] + (1 - w[0]) * back, w[1] * (1 - back), w[2] * (1 - back)];
  return w;
}

/** Knurled bezel: +30 deg through act 2. */
export const bezel = (p: number) => (30 * Math.PI / 180) * ramp(p, 0.17, 0.32);

/** Projection beam + circle: on in act 1 and act 2, out as act 2 exits. */
export const projAlpha = (p: number) => 1 - ramp(p, 0.30, 0.335);

/** Act 4 callouts: in once the parts have separated, out before they reassemble. */
export const calloutAlpha = (p: number) => Math.min(ramp(p, 0.555, 0.585), 1 - ramp(p, 0.69, 0.715));
