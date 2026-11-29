// Camera: springs on position + look target (never two tweens at once: a new pose re-targets the springs),
// user orbit (yaw free, pitch 10°–60°), clamped pinch zoom, and the C5 dive as a spring-driven path.
import * as THREE from 'three';
import { Spring, Spring3, clamp } from './spring';

export interface Pose { target: [number, number, number]; az: number; el: number; radius?: number; fit?: [number, number]; fov?: number; }

export class Rig {
  readonly cam: THREE.PerspectiveCamera;
  readonly pos = new Spring3([0, 0.3, 1.2], 8.5, 1);
  readonly look = new Spring3([0, 0.12, 0], 8.5, 1);
  readonly fov = new Spring(24, 5, 1);
  pose: Pose = { target: [0, 0.12, 0], az: 0, el: 16, fit: [0.34, 0.12] };
  readonly user = { az: 0, el: 0, zoom: 1 };
  reduced = false;
  portrait = false;
  private path: { pos: THREE.CatmullRomCurve3; look: THREE.CatmullRomCurve3; p: Spring } | null = null;
  private tweenStart = -1;
  lastTween = 0;        // seconds the last pose change took to settle (tests: reduced motion ≤ 0.25)
  private w = 1; private h = 1;

  constructor(aspect: number) {
    this.cam = new THREE.PerspectiveCamera(24, aspect, 0.004, 20);
  }

  resize(w: number, h: number) {
    this.w = w; this.h = h; this.portrait = h > w;
    this.cam.aspect = w / h;
    // subject sits left of centre on landscape, low on portrait: the projection (§6) gets the free side
    if (this.portrait) this.cam.setViewOffset(w, h, 0, -0.21 * h, w, h);
    else this.cam.setViewOffset(w, h, 0.15 * w, 0, w, h);
    this.cam.updateProjectionMatrix();
  }

  radius(p = this.pose) {
    if (p.radius) return p.radius;
    const [fh, fw] = p.fit ?? [0.3, 0.1];
    const t = Math.tan(THREE.MathUtils.degToRad((p.fov ?? 24) / 2));
    const usableW = this.portrait ? 1 : 0.62;   // landscape keeps the right side for the projection
    const usableH = this.portrait ? 0.55 : 1;
    return Math.max(fh / (2 * t * usableH), fw / (2 * t * this.cam.aspect * usableW));
  }

  goal(p = this.pose) {
    const elIn = p.el >= 10 && p.el <= 60;
    const el = THREE.MathUtils.degToRad(elIn ? clamp(p.el + this.user.el, 10, 60) : p.el);
    const az = THREE.MathUtils.degToRad(p.az + this.user.az);
    const r = this.radius(p) * this.user.zoom;
    const t = new THREE.Vector3(...p.target);
    return { pos: t.clone().add(new THREE.Vector3(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)).multiplyScalar(r)), look: t };
  }

  setPose(p: Pose, opts: { instant?: boolean; keepUser?: boolean } = {}) {
    this.pose = p;
    if (!opts.keepUser) { this.user.az = 0; this.user.el = 0; this.user.zoom = 1; }
    this.fov.to(p.fov ?? 24);
    const g = this.goal();
    this.pos.to(g.pos.toArray()); this.look.to(g.look.toArray());
    if (opts.instant || this.reduced) { this.pos.set(g.pos.toArray()); this.look.set(g.look.toArray()); this.fov.set(p.fov ?? 24); this.lastTween = 0; this.tweenStart = -1; }
    else this.tweenStart = performance.now();
  }

  /** Orbit / zoom by the visitor; re-targets the springs without counting as a state tween. */
  nudge(daz: number, del: number, zoomMul = 1) {
    this.user.az += daz; this.user.el = clamp(this.user.el + del, -40, 40);
    this.user.zoom = clamp(this.user.zoom * zoomMul, 0.32, 1.35);
    if (this.path) return;
    const g = this.goal(); this.pos.to(g.pos.toArray()); this.look.to(g.look.toArray());
  }

  /** C5: down through the neck into the liquid (on) or back out (off). */
  dive(on: boolean) {
    if (on) {
      const cur = new THREE.Vector3(...this.pos.x), curL = new THREE.Vector3(...this.look.x);
      const P = [cur, new THREE.Vector3(0, 0.42, 0.12), new THREE.Vector3(0, 0.31, 0.004), new THREE.Vector3(0, 0.215, 0.002), new THREE.Vector3(0.002, 0.14, 0.004), new THREE.Vector3(0.004, 0.072, 0.006), new THREE.Vector3(0, 0.046, 0.012)];
      const L = [curL, new THREE.Vector3(0, 0.235, 0), new THREE.Vector3(0, 0.2, 0), new THREE.Vector3(0, 0.1, 0), new THREE.Vector3(0, 0.03, 0), new THREE.Vector3(0, 0.024, -0.004), new THREE.Vector3(0, 0.2, -0.01)];
      this.path = { pos: new THREE.CatmullRomCurve3(P, false, 'centripetal'), look: new THREE.CatmullRomCurve3(L, false, 'centripetal'), p: new Spring(0, 2.1, 1).to(1) };
      if (this.reduced) this.path.p.set(1);
      this.tweenStart = this.reduced ? -1 : performance.now(); if (this.reduced) this.lastTween = 0;
    } else if (this.path) {
      this.path.p.omega = 4.5; this.path.p.to(0); if (this.reduced) this.path.p.set(0);
      this.tweenStart = this.reduced ? -1 : performance.now(); if (this.reduced) this.lastTween = 0;
    }
  }
  get diving() { return !!this.path; }
  get diveP() { return this.path ? this.path.p.x : 0; }

  update(dt: number) {
    this.fov.step(dt);
    if (this.path) {
      const p = clamp(this.path.p.step(dt), 0, 1);
      const pos = this.path.pos.getPoint(p), look = this.path.look.getPoint(p);
      this.cam.position.copy(pos); this.cam.lookAt(look);
      if (p > 0.55) {   // drag looks around inside
        const e = new THREE.Euler(THREE.MathUtils.degToRad(this.user.el * 1.5), THREE.MathUtils.degToRad(this.user.az * 1.5), 0, 'YXZ');
        this.cam.quaternion.multiply(new THREE.Quaternion().setFromEuler(e));
      }
      this.cam.fov = 24 + (72 - 24) * clamp((p - 0.3) / 0.5, 0, 1);
      this.cam.near = p > 0.3 ? 0.0008 : 0.004;
      if (this.path.p.target === 0 && p < 0.002) { this.pos.set(pos.toArray()); this.look.set(look.toArray()); this.path = null; this.setPose(this.pose, { keepUser: true }); }
      else if (this.tweenStart > 0 && this.path.p.settled) { this.lastTween = (performance.now() - this.tweenStart) / 1000; this.tweenStart = -1; }
      this.cam.updateProjectionMatrix();
      return;
    }
    this.pos.step(dt); this.look.step(dt);
    this.cam.position.set(...(this.pos.x as [number, number, number]));
    this.cam.lookAt(new THREE.Vector3(...this.look.x));
    this.cam.fov = this.fov.x; this.cam.near = 0.004;
    this.cam.updateProjectionMatrix();
    if (this.tweenStart > 0 && this.pos.dist() < 5e-4 && this.look.dist() < 5e-4) { this.lastTween = (performance.now() - this.tweenStart) / 1000; this.tweenStart = -1; }
  }

  get size() { return [this.w, this.h]; }
}
