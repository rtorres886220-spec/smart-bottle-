// Pointer / touch / wheel / keys / device orientation -> verbs (SITE_PROMPT §4, §13). Nothing else talks to the state machine.
import type { Hit } from './bottle';
import type { LiquidId } from './copy';
import type { StateId, Verb } from './state';

export interface InputHost {
  el: HTMLElement;
  state(): StateId;
  pick(x: number, y: number): Hit | null;
  iconAt(x: number, y: number, hit: Hit | null): boolean;          // speaker icon on the screen or its projection
  sourceAt(x: number, y: number): LiquidId | null;
  dragSource(id: LiquidId, x: number, y: number): void;
  dropSource(id: LiquidId, x: number, y: number): boolean;
  pointer(x: number, y: number, speed: number): void;
  dispatch(v: Verb): void;
  firstGesture(): void;
  /** Fine-pointer hover over the canvas (hit may be null): drives the pointer hint. */
  hover(hit: Hit | null, x: number, y: number, src: LiquidId | null): void;
  /** '?' opens the help sheet; while it is open the bottle ignores keys. */
  help(): void; blocked(): boolean;
}

const WHEEL_DETENT = 120, WHEEL_LOCK = 250;
const DRAG_DETENT = 70;   // px of horizontal drag on the cap per detent
const ROTATE_DETENT = 30; // degrees of two-finger rotation per detent

export class Input {
  private wheelAcc = 0; private wheelLockUntil = 0; private swallow = false; private lastWheelT = 0; private lastWheelMag = 0;
  private down: { id: number; x: number; y: number; t: number; hit: Hit | null; mode: string; acc: number; src: LiquidId | null; ex0: number; lx: number; ly: number; held: boolean } | null = null;
  private touches = new Map<number, { x: number; y: number }>();
  private gesture: { angle: number; dist: number; acc: number } | null = null;
  private spaceAt = 0;
  private last = { x: 0, y: 0, t: 0 }; speed = 0;
  private gestured = false;
  explodeGoal = 0;   // tracked so vertical drag in ANATOMY is relative

  constructor(private h: InputHost) {
    const el = h.el;
    el.addEventListener('wheel', (e) => this.wheel(e), { passive: false });
    el.addEventListener('pointerdown', (e) => this.pdown(e));
    addEventListener('pointermove', (e) => this.pmove(e), { passive: true });
    addEventListener('pointerup', (e) => this.pup(e));
    addEventListener('pointercancel', (e) => this.pup(e, true));
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('keydown', (e) => this.key(e));
    addEventListener('keyup', (e) => this.keyup(e));
    addEventListener('deviceorientation', (e) => this.orient(e));
  }

  private gesture1() { if (this.gestured) return; this.gestured = true; this.h.firstGesture(); }

  // ------------------------------------------------------------ wheel = the knurl ring
  private wheel(e: WheelEvent) {
    e.preventDefault();
    const scale = e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? 800 : 1;
    if (e.ctrlKey) { this.h.dispatch({ v: 'ZOOM', k: Math.exp(e.deltaY * scale * 0.002) }); return; }   // trackpad pinch
    const d = (Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX) * scale;
    const now = performance.now(), mag = Math.abs(d), gap = now - this.lastWheelT;
    // after a snap, an inertial tail (continuous, non-growing deltas) is swallowed until the wheel goes quiet
    if (this.swallow && (gap > 140 || mag > this.lastWheelMag * 1.6 + 4)) this.swallow = false;
    this.lastWheelT = now; this.lastWheelMag = mag;
    if (now < this.wheelLockUntil || this.swallow) { this.wheelAcc = 0; return; }
    if (gap > 400) this.wheelAcc = 0;
    this.wheelAcc += d;
    if (Math.abs(this.wheelAcc) >= WHEEL_DETENT) {
      this.h.dispatch({ v: 'TWIST', n: Math.sign(this.wheelAcc) });
      this.wheelAcc = 0; this.wheelLockUntil = now + WHEEL_LOCK; this.swallow = true;
    }
  }

  // ------------------------------------------------------------ pointer
  private pdown(e: PointerEvent) {
    this.gesture1();
    if (e.pointerType === 'touch') this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.touches.size === 2) {   // two-finger rotate twists the dial; pinch zooms
      const [a, b] = [...this.touches.values()];
      this.gesture = { angle: Math.atan2(b.y - a.y, b.x - a.x), dist: Math.hypot(b.x - a.x, b.y - a.y), acc: 0 };
      if (this.down?.held) this.h.dispatch({ v: 'HOLD_END', part: this.down.hit?.region === 'pad' ? 'pad' : 'strips' });
      this.down = null; return;
    }
    if (!e.isPrimary) return;
    const hit = this.h.pick(e.clientX, e.clientY);
    const st = this.h.state();
    if (st !== 'C7') this.h.dispatch({ v: 'WAKE' });   // any press counts as activity (refills a thirsty bottle)
    this.h.hover(null, e.clientX, e.clientY, null);
    const src = st === 'C3' ? this.h.sourceAt(e.clientX, e.clientY) : null;
    this.down = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), hit, mode: '', acc: 0, src, ex0: this.explodeGoal, lx: e.clientX, ly: e.clientY, held: false };
    try { this.h.el.setPointerCapture(e.pointerId); } catch { /* synthetic events */ }
    if (hit && ((st === 'C1' && hit.region === 'strips') || (st === 'C2' && hit.region === 'pad'))) {
      this.down.held = true; this.h.dispatch({ v: 'HOLD_START', part: hit.region as 'strips' | 'pad' });
    }
  }

  private pmove(e: PointerEvent) {
    const now = performance.now();
    const dt = Math.max(now - this.last.t, 1);
    const inst = Math.hypot(e.clientX - this.last.x, e.clientY - this.last.y) / dt * 1000;
    this.speed += (Math.min(inst, 5000) - this.speed) * 0.1;
    this.last = { x: e.clientX, y: e.clientY, t: now };
    this.h.pointer(e.clientX, e.clientY, this.speed);
    if (this.touches.has(e.pointerId)) this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.gesture && this.touches.size >= 2) {
      const [a, b] = [...this.touches.values()];
      const ang = Math.atan2(b.y - a.y, b.x - a.x), dist = Math.hypot(b.x - a.x, b.y - a.y);
      let da = (ang - this.gesture.angle) * 180 / Math.PI; if (da > 180) da -= 360; if (da < -180) da += 360;
      this.gesture.acc += da; this.gesture.angle = ang;
      if (Math.abs(this.gesture.acc) >= ROTATE_DETENT) { this.h.dispatch({ v: 'TWIST', n: Math.sign(this.gesture.acc) }); this.gesture.acc = 0; }
      if (dist > 0 && this.gesture.dist > 0) this.h.dispatch({ v: 'ZOOM', k: this.gesture.dist / dist });
      this.gesture.dist = dist; return;
    }
    const d = this.down;
    if (!d) {   // hover (fine pointers, over the canvas only: the UI layer handles its own)
      if (e.pointerType === 'touch') return;
      if (e.target !== this.h.el) { this.h.hover(null, e.clientX, e.clientY, null); return; }
      const st = this.h.state(); const hit = this.h.pick(e.clientX, e.clientY);
      if (st === 'C4') this.h.dispatch({ v: 'HOVER_PART', n: hit ? hit.part : 0 });
      this.h.hover(hit, e.clientX, e.clientY, st === 'C3' ? this.h.sourceAt(e.clientX, e.clientY) : null);
      return;
    }
    if (e.pointerId !== d.id) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    const st = this.h.state();
    if (!d.mode && Math.hypot(dx, dy) > 6) {
      const capish = d.hit && (d.hit.region === 'cap' || d.hit.region === 'button');
      if (d.src) d.mode = 'source';
      else if (d.held) d.mode = 'hold';
      else if (st === 'C3' && capish && dy > Math.abs(dx)) d.mode = 'pourtilt';
      else if (capish && Math.abs(dx) > Math.abs(dy)) d.mode = 'twist';
      else if (st === 'C4' && Math.abs(dy) > Math.abs(dx)) d.mode = 'explode';
      else d.mode = 'orbit';
    }
    const mx = e.clientX - d.lx, my = e.clientY - d.ly; d.lx = e.clientX; d.ly = e.clientY;
    switch (d.mode) {
      case 'twist': d.acc += mx; if (Math.abs(d.acc) >= DRAG_DETENT) { this.h.dispatch({ v: 'TWIST', n: Math.sign(d.acc) }); d.acc -= Math.sign(d.acc) * DRAG_DETENT; } break;
      case 'explode': { this.explodeGoal = Math.max(0, Math.min(1, d.ex0 - dy / 320)); this.h.dispatch({ v: 'EXPLODE', t: this.explodeGoal }); break; }
      case 'pourtilt': this.h.dispatch({ v: 'POUR_TILT', a: Math.max(0, dy) / 220 }); break;
      case 'source': this.h.dragSource(d.src!, e.clientX, e.clientY); break;
      case 'orbit': this.h.dispatch({ v: 'ORBIT', dx: -mx * 0.3, dy: my * 0.22 }); break;
    }
  }

  private pup(e: PointerEvent, cancel = false) {
    this.touches.delete(e.pointerId);
    if (this.touches.size < 2) this.gesture = null;
    const d = this.down; if (!d || e.pointerId !== d.id) return;
    this.down = null;
    if (d.held) this.h.dispatch({ v: 'HOLD_END', part: d.hit?.region === 'pad' ? 'pad' : 'strips' });
    if (d.mode === 'pourtilt') this.h.dispatch({ v: 'POUR_TILT', a: 0 });
    if (d.mode === 'source') { this.h.dropSource(d.src!, e.clientX, e.clientY); return; }
    if (cancel || d.mode || performance.now() - d.t > 600) return;
    // tap
    if (this.h.iconAt(e.clientX, e.clientY, d.hit)) { this.h.dispatch({ v: 'SOUND' }); return; }
    const st = this.h.state();
    if (d.src) { this.h.dispatch({ v: 'POUR', liquid: d.src }); return; }
    if (st === 'C4') { if (d.hit) this.h.dispatch({ v: 'FOCUS_PART', n: d.hit.part, fly: true }); return; }
    if (d.held) return;
    if (st === 'C7') { this.h.dispatch({ v: 'WAKE' }); return; }
    if (d.hit) this.h.dispatch({ v: 'TAP', region: d.hit.region });
  }

  // ------------------------------------------------------------ keys
  private key(e: KeyboardEvent) {
    const t = e.target as HTMLElement;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) { if (e.key === 'Escape') t.blur(); return; }
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (this.h.blocked()) return;
    if (e.key === '?') { e.preventDefault(); this.h.help(); return; }
    const onButton = t && (t.tagName === 'BUTTON' || t.tagName === 'A');
    if (onButton && (e.key === 'Enter' || e.key === ' ')) return;   // native activation of the mirror control
    this.gesture1();
    const st = this.h.state(); const k = e.key;
    if (st === 'C7') { if (k !== 'Tab' && k !== 'Shift') { e.preventDefault(); this.h.dispatch({ v: 'WAKE' }); } return; }
    if (k === ' ' && (st === 'C1' || st === 'C2')) { e.preventDefault(); if (!e.repeat) { this.spaceAt = performance.now(); this.h.dispatch({ v: 'HOLD_START', part: st === 'C1' ? 'strips' : 'pad' }); } return; }
    const map: Record<string, Verb | undefined> = {
      ArrowRight: { v: 'TWIST', n: 1 }, ArrowLeft: { v: 'TWIST', n: -1 },
      Enter: { v: 'SELECT' }, ' ': { v: 'SELECT' }, Escape: { v: 'BACK' },
      r: { v: 'RESET' }, R: { v: 'RESET' }, m: { v: 'SOUND' }, M: { v: 'SOUND' },
    };
    let verb = map[k];
    if (st === 'C4') {
      if (k === 'e' || k === 'E') verb = { v: 'EXPLODE', t: -1 };
      if (k === 'ArrowUp') { this.explodeGoal = 1; verb = { v: 'EXPLODE', t: 1 }; }
      if (k === 'ArrowDown') { this.explodeGoal = 0; verb = { v: 'EXPLODE', t: 0 }; }
    }
    if (/^[0-8]$/.test(k)) {
      const n = +k;
      if (st === 'C3' && n <= 3) verb = { v: 'POUR', liquid: n === 0 ? 'out' : (['water', 'electrolyte', 'protein'] as const)[n - 1] };
      else if (n >= 1) verb = { v: 'JUMP', d: n - 1 };
    }
    if (verb) { e.preventDefault(); this.h.dispatch(verb); }
  }
  private keyup(e: KeyboardEvent) {
    if (e.key !== ' ' || !this.spaceAt) return;
    const st = this.h.state(); const part = st === 'C1' ? 'strips' : 'pad';
    const quick = performance.now() - this.spaceAt < 250; this.spaceAt = 0;
    // a quick tap is a single activation (WCAG 2.5.1): the scan runs to completion on its own
    this.h.dispatch(quick ? { v: 'HOLD_START', part, auto: true } : { v: 'HOLD_END', part });
  }

  // ------------------------------------------------------------ phone tilt -> liquid
  private orient(e: DeviceOrientationEvent) {
    if (e.beta == null || e.gamma == null) return;
    const rad = Math.PI / 180;
    this.h.dispatch({ v: 'TILT', x: -e.gamma * rad * 0.6, y: (e.beta - 50) * rad * 0.4 });
  }
}
