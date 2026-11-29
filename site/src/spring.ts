// Physical motion (SITE_PROMPT §8): damped springs, never linear easing.
// omega = natural frequency (rad/s), zeta = damping ratio (1 = critical, < 1 underdamped).
export class Spring {
  x: number; v = 0; target: number;
  constructor(x = 0, public omega = 8, public zeta = 1) { this.x = x; this.target = x; }
  set(x: number) { this.x = x; this.target = x; this.v = 0; return this; }
  to(t: number) { this.target = t; return this; }
  step(dt: number) {
    // fixed sub-steps keep the integration stable when a frame is long
    let left = Math.min(dt, 0.1);
    while (left > 1e-6) {
      const h = Math.min(left, 1 / 240);
      const a = -this.omega * this.omega * (this.x - this.target) - 2 * this.zeta * this.omega * this.v;
      this.v += a * h; this.x += this.v * h; left -= h;
    }
    return this.x;
  }
  get settled() { return Math.abs(this.x - this.target) < 1e-4 && Math.abs(this.v) < 1e-3; }
}

export class Spring3 {
  readonly s: [Spring, Spring, Spring];
  constructor(x: number[] = [0, 0, 0], omega = 8, zeta = 1) { this.s = [0, 1, 2].map((i) => new Spring(x[i], omega, zeta)) as [Spring, Spring, Spring]; }
  set(x: ArrayLike<number>) { this.s.forEach((s, i) => s.set(x[i])); return this; }
  to(x: ArrayLike<number>) { this.s.forEach((s, i) => s.to(x[i])); return this; }
  step(dt: number) { this.s.forEach((s) => s.step(dt)); return this; }
  tune(omega: number, zeta: number) { this.s.forEach((s) => { s.omega = omega; s.zeta = zeta; }); return this; }
  get x() { return [this.s[0].x, this.s[1].x, this.s[2].x]; }
  get settled() { return this.s.every((s) => s.settled); }
  dist() { return Math.hypot(...this.s.map((s) => s.x - s.target)); }
}

export const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** Frame-rate-independent exponential approach. */
export const approach = (x: number, target: number, rate: number, dt: number) => target + (x - target) * Math.exp(-rate * dt);
