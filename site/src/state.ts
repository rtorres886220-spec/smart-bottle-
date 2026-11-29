// One typed state machine (SITE_PROMPT §5). Each state declares camera pose, explode, lid, x-ray, liquid,
// screen, ring, hash, title and announcement. Verbs (§13) are the only way in.
import * as THREE from 'three';
import { BRAND, CHAPTERS, ChapterId, FIXED, LIQUIDS, LiquidId, PARTS } from './copy';
import type { Screen } from './oled';
import type { Pose } from './rig';
import type { RingMode } from './rings';
import { FACET0 } from './bottle';
import { fmtInt } from './telemetry';
import { PAIRED_HEX, RING_HEX } from './rings';

export type StateId = 'S0' | 'S1' | 'C1' | 'C2' | 'C3' | 'C4' | 'C5' | 'C6' | 'C7' | 'E404';
export interface Route { id: StateId; part?: number; }
export type HoldPart = 'strips' | 'pad';
export type Verb =
  | { v: 'TWIST'; n: number } | { v: 'JUMP'; d: number } | { v: 'SELECT' } | { v: 'BACK' } | { v: 'RESET' }
  | { v: 'HOLD_START'; part: HoldPart; auto?: boolean } | { v: 'HOLD_END'; part: HoldPart }
  | { v: 'POUR'; liquid: LiquidId | 'out' } | { v: 'POUR_TILT'; a: number } | { v: 'TILT'; x: number; y: number }
  | { v: 'EXPLODE'; t: number } | { v: 'FOCUS_PART'; n: number; fly?: boolean } | { v: 'HOVER_PART'; n: number }
  | { v: 'TAP'; region: string } | { v: 'POWER' } | { v: 'SOUND' } | { v: 'ORBIT'; dx: number; dy: number } | { v: 'ZOOM'; k: number }
  | { v: 'PAIR_SUBMIT'; email: string } | { v: 'WAKE' } | { v: 'OPEN'; d: number };

/** detent index -> state (dial order, §4) */
export const DETENT_STATE: StateId[] = ['S1', 'C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C7'];
const PATHS: Record<string, StateId> = { '/': 'S1', '/grip': 'C1', '/sweat': 'C2', '/pour': 'C3', '/anatomy': 'C4', '/inside': 'C5', '/pair': 'C6', '/off': 'C7' };

/** claude.ai artifact hosting passes only a plain `#name` between the link and the page, so that build writes
 *  `#grip` / `#anatomy-18` instead of `#/grip` / `#/anatomy/18`. Both forms are always read. */
export const PLAIN_HASH = import.meta.env.MODE === 'artifact';
export function parseHash(hash: string): Route {
  let h = hash.replace(/^#/, '');
  if (!h.startsWith('/')) h = '/' + (h === 'home' ? '' : h.replace(/^anatomy-(\d{1,2})$/, 'anatomy/$1'));
  const m = h.match(/^\/anatomy\/(\d{1,2})$/);
  if (m && PARTS[+m[1]]) return { id: 'C4', part: +m[1] };
  return { id: PATHS[h] ?? 'E404' };
}
export function hashOf(r: Route) {
  if (r.id === 'C4' && r.part) return PLAIN_HASH ? `#anatomy-${r.part}` : `#/anatomy/${r.part}`;
  const p = Object.entries(PATHS).find(([, id]) => id === r.id); const path = p ? p[0] : '/';
  return PLAIN_HASH ? '#' + (path === '/' ? 'home' : path.slice(1)) : '#' + path;
}
const chapterOf = (id: StateId): ChapterId | null => { const d = DETENT_STATE.indexOf(id); return d >= 0 ? CHAPTERS[d].id : null; };
const mod = (a: number, n: number) => ((a % n) + n) % n;

/** What the machine drives. Implemented by main.ts. */
export interface World {
  setPose(p: Pose, instant?: boolean): void;
  partCenter(n: number): THREE.Vector3; partCenterAt(n: number, t: number): THREE.Vector3; partSize(n: number): number;
  bottle: { explode: S; yaw: S; lid: S; unscrew: S; tilt: S; drop: S; xrayK: S; stripProg: number; padProg: number; opacityGoal: Map<number, number>; rimGoal: Map<number, number>; glowLevel: number };
  liquid: { level: S; setKind(k: LiquidId): void; visible: number; eyeLevel: number; inside: number; kind: LiquidId };
  rings: { mode: RingMode; levelGoal: number; fillGoal: number; fill: number; colorGoal: THREE.Color; tick(t: number): void; gazeAmp: number };
  dive(on: boolean): void; diveP(): number;
  veil(): void;
  sound: { on: boolean; toggle(): void; tick(): void; thunk(): void; pour(): void; hum(on: boolean): void };
  announce(text: string): void;
  vibrate(ms: number): void;
  submit(email: string): Promise<'sent' | 'demo' | 'error'>;
  reduced(): boolean;
  orbit(dx: number, dy: number): void; zoom(k: number): void;
  tiltLiquid(x: number, y: number): void;
  focusForm(): void;
}
interface S { x: number; v: number; target: number; to(t: number): unknown; set(x: number): unknown; }

interface Hold { part: HoldPart; start: number; dur: number; auto: boolean; }

export class Machine {
  id: StateId = 'S0';
  part = 0;               // C4 focused part (camera flew to it)
  hover = 0;              // C4 hovered / keyboard-focused part
  dial = 0;               // unbounded detent counter; detent = dial mod 8
  hold: Hold | null = null;
  holdResult: { kind: 'done' | 'abort'; at: number } | null = null;
  holdDone = { grip: false, sweat: false };
  pourState: { kind: LiquidId | 'empty'; at: number } = { kind: 'empty', at: -10 };
  pourOutUntil = 0; pourTilt = 0;
  pair: 'idle' | 'sending' | 'sent' | 'demo' | 'error' = 'idle';
  lastInput = performance.now();
  thirsty = false; private thirstNext = 0; private preThirst = 0.72;
  away: { hiddenAt: number; backAt: number; gone: number } | null = null;
  wakeAt = -10;          // power-on / S0 wake sweep start (s)
  loadProgress = 0;
  pendingRoute: Route = { id: 'S1' };
  private diveTimer = 0;

  constructor(private w: World, private tel: { values(t: number): any; pointerSpeed: number; awayF: number; tempF: number }) {}

  get detent() { return mod(this.dial, 8); }
  get chapter() { return chapterOf(this.id); }

  // ---------------------------------------------------------------- routing
  go(r: Route, opts: { push?: boolean; replace?: boolean; instant?: boolean } = {}) {
    const prev = this.id;
    if (prev === 'C5' && r.id !== 'C5') { this.w.dive(false); clearTimeout(this.diveTimer); }
    if (this.hold) this.endHold(false);
    this.id = r.id; this.part = r.id === 'C4' ? r.part ?? 0 : 0; this.hover = this.part;
    const d = DETENT_STATE.indexOf(r.id);
    if (d > 0 || (r.id === 'S1' && this.detent === 0)) this.dial = this.nearest(d);
    if (opts.push) history.pushState(null, '', hashOf(r));
    else if (opts.replace) history.replaceState(null, '', hashOf(r));
    if (this.w.reduced() && !opts.instant && prev !== 'S0') this.w.veil();
    this.apply(opts.instant ?? false);
    if (r.id === 'C5') {   // unscrew first, then dive
      clearTimeout(this.diveTimer);
      this.diveTimer = window.setTimeout(() => { if (this.id === 'C5') this.w.dive(true); }, this.w.reduced() ? 0 : 900);
    }
    if (r.id === 'C6' && prev !== 'C6') { this.w.bottle.drop.set(0.055); this.w.bottle.drop.to(0); this.dropping = true; }
    if (r.id === 'E404') this.w.liquid.level.to(0);
    else if (prev === 'E404') this.w.liquid.level.to(0.72);
    this.w.sound.hum(r.id !== 'C7');
    this.w.announce(this.announcement());
  }
  dropping = false;

  /** dial value with the given detent closest to the current dial (shortest twist). */
  private nearest(d: number) { const base = this.dial - this.detent; const c = [base + d - 8, base + d, base + d + 8]; return c.reduce((a, b) => Math.abs(b - this.dial) < Math.abs(a - this.dial) ? b : a); }

  private apply(instant: boolean) {
    const b = this.w.bottle;
    b.yaw.to(-THREE.MathUtils.degToRad(FACET0 + 45 * this.dial));
    b.explode.to(this.id === 'C4' ? 1 : 0);
    b.lid.to(this.id === 'C3' ? 1 : 0);
    b.unscrew.to(this.id === 'C5' ? 1 : 0);
    b.xrayK.to(this.id === 'C3' || this.id === 'C5' ? 1 : 0);
    if (this.id !== 'C3') { b.tilt.to(0); this.pourTilt = 0; }
    this.w.liquid.visible = this.id === 'C3' || this.id === 'C5' ? 1 : 0;
    for (const n of b.opacityGoal.keys()) b.opacityGoal.set(n, this.id === 'C4' && this.part && n !== this.part ? 0.15 : 1);
    for (const n of b.rimGoal.keys()) b.rimGoal.set(n, 0);
    if (this.id === 'C4' && this.hover) b.rimGoal.set(this.hover, 1);
    this.w.setPose(this.pose(), instant);
    if (this.w.reduced()) { for (const s of [b.yaw, b.explode, b.lid, b.unscrew, b.xrayK]) s.set(s.target); }
  }

  pose(): Pose {
    switch (this.id) {
      case 'S0': return { target: [0, 0.125, 0], az: 0, el: 16, fit: [0.36, 0.12] };
      case 'C1': return { target: [0, 0.15, 0.03], az: 0, el: 12, fit: [0.15, 0.09] };
      case 'C2': return { target: [0, 0.193, 0.03], az: 0, el: 14, fit: [0.075, 0.06] };
      case 'C3': case 'C5': return { target: [-0.035, 0.16, 0], az: 0, el: 22, fit: [0.36, 0.24] };
      case 'C4': {
        if (this.part) { const c = this.w.partCenterAt(this.part, 1); const s = Math.max(this.w.partSize(this.part) * 3.2, 0.12); return { target: c.toArray() as [number, number, number], az: 0, el: 20, fit: [s, s] }; }
        return { target: [0, 0.27, 0], az: 0, el: 18, fit: [0.78, 0.2], full: true };   // exploded view: centred, labels on both sides
      }
      case 'C6': return { target: [0, 0.12, 0], az: 0, el: 20, fit: [0.30, 0.12] };
      default: return { target: [0, 0.125, 0], az: 0, el: 16, fit: [0.36, 0.12] };
    }
  }

  /** Mirror controls act from anywhere: make sure the verb's chapter is open first. */
  ensure(id: StateId) {
    if (this.id === id || this.id === 'S0') return;
    const d = DETENT_STATE.indexOf(id); if (d >= 0) this.dial = this.nearest(d);
    this.go({ id }, { push: true });
  }

  // ---------------------------------------------------------------- verbs
  dispatch(a: Verb): void {
    const now = performance.now();
    if (a.v !== 'TILT' && a.v !== 'HOVER_PART') this.input(now);
    if (this.id === 'S0') { if (a.v === 'SELECT' || a.v === 'TWIST' || a.v === 'BACK' || a.v === 'OPEN') this.skipIntro = true; return; }
    if (a.v === 'OPEN') return this.open(a.d);
    if (this.id === 'C7' && a.v !== 'TILT' && a.v !== 'HOVER_PART' && a.v !== 'ORBIT' && a.v !== 'SOUND') { this.wake(a.v === 'TWIST' ? a.n : 0); return; }
    switch (a.v) {
      case 'TWIST': {
        if (a.n === 0) return;
        this.dial += Math.sign(a.n) * Math.min(Math.abs(a.n), 8);
        this.w.rings.tick(now / 1000); this.w.sound.tick(); this.w.vibrate(8);
        if (this.id !== 'S1') { this.go({ id: 'S1' }, { push: true }); }
        else { this.apply(false); this.w.announce(this.announcement()); }
        return;
      }
      case 'JUMP': {
        const target = this.nearest(mod(a.d, 8));
        if (target === this.dial && this.id === 'S1') return;
        this.dial = target; this.w.rings.tick(now / 1000); this.w.sound.tick();
        if (this.id !== 'S1') this.go({ id: 'S1' }, { push: true }); else { this.apply(false); this.w.announce(this.announcement()); }
        return;
      }
      case 'SELECT': return this.select();
      case 'BACK': return this.back();
      case 'RESET': { this.dial = this.nearest(0); this.w.liquid.level.to(0.72); this.go({ id: 'S1' }, { push: this.id !== 'S1' }); return; }
      case 'HOLD_START': {
        if ((this.id === 'C1' && a.part === 'strips') || (this.id === 'C2' && a.part === 'pad')) {
          this.hold = { part: a.part, start: now, dur: a.part === 'strips' ? 2000 : 1500, auto: !!a.auto };
          this.holdResult = null; this.w.rings.mode = 'fill'; this.w.rings.fill = 0;
        } else if (this.id === 'S1') this.go({ id: a.part === 'strips' ? 'C1' : 'C2' }, { push: true });
        return;
      }
      case 'HOLD_END': { if (this.hold && this.hold.part === a.part && !this.hold.auto) this.endHold(false); return; }
      case 'POUR': {
        if (this.id !== 'C3') return;
        if (a.liquid === 'out') { this.pourOutUntil = now + 1500; return; }
        this.w.liquid.setKind(a.liquid); this.pourState = { kind: a.liquid, at: now / 1000 };
        if (this.w.liquid.level.x < 0.25) this.w.liquid.level.set(Math.max(this.w.liquid.level.x, 0.02));
        this.w.liquid.level.to(0.82); this.w.sound.pour(); this.w.vibrate(12);
        this.w.announce(`${LIQUIDS[a.liquid].name.toLowerCase()} poured. Reading.`);
        setTimeout(() => { if (this.id === 'C3' && this.pourState.kind === a.liquid) this.w.announce(this.announcement()); }, 1300);
        return;
      }
      case 'POUR_TILT': { if (this.id === 'C3') this.pourTilt = Math.max(0, Math.min(1, a.a)); return; }
      case 'TILT': { this.w.tiltLiquid(a.x, a.y); return; }
      case 'EXPLODE': { if (this.id !== 'C4') return; this.w.bottle.explode.to(a.t < 0 ? (this.w.bottle.explode.target > 0.5 ? 0 : 1) : Math.max(0, Math.min(1, a.t))); if (this.w.reduced()) this.w.bottle.explode.set(this.w.bottle.explode.target); return; }
      case 'HOVER_PART': {
        if (this.id !== 'C4' || a.n === this.hover) return;
        const b = this.w.bottle; if (this.hover) b.rimGoal.set(this.hover, 0); this.hover = a.n; if (a.n) b.rimGoal.set(a.n, 1);
        return;
      }
      case 'FOCUS_PART': {
        if (this.id !== 'C4' && !a.fly) { if (this.id === 'S1') return; }
        if (a.fly) { this.go({ id: 'C4', part: a.n }, { push: true }); return; }
        this.dispatch({ v: 'HOVER_PART', n: a.n }); this.w.announce(this.announcement()); return;
      }
      case 'TAP': return this.tap(a.region);
      case 'POWER': { if (this.id === 'C7') this.wake(0); else { this.dial = this.nearest(7); this.go({ id: 'C7' }, { push: true }); } return; }
      case 'SOUND': { this.w.sound.toggle(); this.w.announce(this.w.sound.on ? 'Sound on.' : 'Sound off.'); return; }
      case 'ORBIT': { this.w.orbit(a.dx, a.dy); return; }
      case 'ZOOM': { this.w.zoom(a.k); return; }
      case 'PAIR_SUBMIT': {
        if (this.id !== 'C6' || this.pair === 'sending') return;
        this.pair = 'sending';
        this.w.submit(a.email).then((r) => { this.pair = r; this.w.vibrate(30); this.w.announce(this.announcement()); });
        return;
      }
      case 'WAKE': return;
    }
  }
  skipIntro = false;

  /** Chapter bar: one press opens a chapter from anywhere (also wakes from OFF straight into it). */
  private open(d: number): void {
    const st = DETENT_STATE[mod(d, 8)];
    if (st === this.id && !(st === 'C4' && this.part)) { if (st === 'S1' && this.detent !== 0) { this.dial = this.nearest(0); this.apply(false); this.w.announce(this.announcement()); } return; }
    if (this.id === 'C7') this.wakeAt = performance.now() / 1000;
    this.dial = this.nearest(mod(d, 8));
    this.w.rings.tick(performance.now() / 1000); this.w.sound.tick();
    this.go({ id: st }, { push: true });
  }

  private select(): void {
    const now = performance.now();
    switch (this.id) {
      case 'S1': {
        const st = DETENT_STATE[this.detent];
        if (st === 'S1') { this.w.rings.tick(now / 1000); this.w.announce('Home. Twist with the arrow keys or the scroll wheel to choose a chapter.'); return; }
        this.go({ id: st }, { push: true }); this.w.sound.tick(); return;
      }
      case 'C1': return this.dispatch({ v: 'HOLD_START', part: 'strips', auto: true });
      case 'C2': return this.dispatch({ v: 'HOLD_START', part: 'pad', auto: true });
      case 'C3': return this.dispatch({ v: 'POUR', liquid: 'water' });
      case 'C4': { if (this.hover && this.hover !== this.part) this.go({ id: 'C4', part: this.hover }, { push: true }); else this.dispatch({ v: 'EXPLODE', t: -1 }); return; }
      case 'C5': return this.back();
      case 'C6': return this.w.focusForm();
      case 'E404': { this.dial = this.nearest(0); this.go({ id: 'S1' }, { push: true }); return; }
    }
  }

  private back(): void {
    if (this.id === 'C4' && this.part) { this.go({ id: 'C4' }, { push: true }); return; }
    if (this.id === 'S1') { if (this.detent !== 0) { this.dial = this.nearest(0); this.apply(false); this.w.announce(this.announcement()); } return; }
    this.go({ id: 'S1' }, { push: true });
  }

  private tap(region: string): void {
    if (region === 'button' || region === 'cap') return this.select();
    if (this.id === 'S1' && (region === 'strips' || region === 'pad')) { this.dial = this.nearest(region === 'strips' ? 1 : 2); this.go({ id: region === 'strips' ? 'C1' : 'C2' }, { push: true }); }
  }

  private wake(n: number) {
    this.wakeAt = performance.now() / 1000;
    this.w.rings.fill = 0;
    if (n) this.dial += Math.sign(n);
    else this.dial = this.nearest(0);
    this.go({ id: 'S1' }, { push: true });   // lands on HOME, or previews the twisted-to detent
  }

  private endHold(done: boolean) {
    if (!this.hold) return;
    const kind = this.hold.part === 'strips' ? 'grip' : 'sweat';
    this.hold = null;
    this.holdResult = { kind: done ? 'done' : 'abort', at: performance.now() };
    if (done) { this.holdDone[kind] = true; this.w.vibrate(20); this.w.sound.tick(); }
    this.w.rings.fillGoal = done ? 1 : 0;
    this.w.announce(this.announcement());
  }

  input(now = performance.now()) {
    this.lastInput = now;
    if (this.thirsty) { this.thirsty = false; this.w.liquid.level.to(this.preThirst); this.w.announce('Refilled.'); }
  }

  // ---------------------------------------------------------------- per frame
  update(dt: number, t: number) {
    const now = performance.now();
    const b = this.w.bottle;
    // holds
    if (this.hold) {
      const p = Math.min((now - this.hold.start) / this.hold.dur, 1);
      if (this.hold.part === 'strips') b.stripProg = p; else b.padProg = p;
      this.w.rings.fillGoal = p; this.w.rings.mode = 'fill';
      if (p >= 1) this.endHold(true);
    } else {
      const fade = (x: number) => Math.max(0, x - dt * 1.5);
      if (!(this.holdResult?.kind === 'done' && now - this.holdResult.at < 900)) { b.stripProg = fade(b.stripProg); b.padProg = fade(b.padProg); }
    }
    // pour: spectrometer pulse, tilt-to-empty
    const sinceP = t - this.pourState.at;
    this.w.liquid.eyeLevel = this.id === 'C5' ? 0.9 : this.id === 'C3' ? (sinceP < 1.4 ? 0.4 + 0.6 * Math.abs(Math.sin(sinceP * Math.PI * 2)) : 0.25) : 0;
    if (this.id === 'C3') {
      const auto = now < this.pourOutUntil ? 1 : 0;
      const a = Math.max(this.pourTilt, auto);
      b.tilt.to(THREE.MathUtils.degToRad(72) * a);
      if (b.tilt.x > THREE.MathUtils.degToRad(42)) { this.w.liquid.level.to(Math.max(0, this.w.liquid.level.target - dt * 0.5)); if (this.w.liquid.level.x < 0.02) this.pourState = { kind: 'empty', at: -10 }; }
    }
    this.w.liquid.inside = this.id === 'C5' ? Math.max(0, Math.min(1, (this.w.diveP() - 0.45) / 0.25)) : 0;
    // C5: x-ray while approaching the neck, solid steel walls once the camera is inside the vessel
    if (this.id === 'C5') b.xrayK.to(this.w.diveP() > 0.4 ? 0 : 1);
    // PAIR drop -> dock thunk; coil glow
    if (this.dropping && b.drop.x <= 0.0005 && b.drop.v < 0) { this.dropping = false; this.w.sound.thunk(); this.w.vibrate(15); }
    b.glowLevel = this.id === 'S0' ? 0.3 + this.loadProgress * 0.7 : this.id === 'C6' ? 0.6 : 0;
    // idle / thirst (§5): after 60 s, -5 % every 10 s down to 20 %
    if (!['S0', 'C7', 'C5'].includes(this.id) && !this.hold) {
      if (!this.thirsty && now - this.lastInput > 60000) { this.thirsty = true; this.preThirst = this.w.liquid.level.target || 0.72; this.thirstNext = now; this.w.announce('Hydrate? The bottle is getting thirsty.'); }
      if (this.thirsty && now >= this.thirstNext) { this.thirstNext = now + 10000; this.w.liquid.level.to(Math.max(0.2, this.w.liquid.level.target - 0.05)); }
    }
    // rings
    const r = this.w.rings;
    const wakeAge = t - this.wakeAt;
    if (wakeAge >= 0 && wakeAge < 0.9) { r.mode = 'fill'; r.fillGoal = r.fill = Math.min(1, wakeAge / 0.9); r.colorGoal.setHex(RING_HEX); r.levelGoal = 0.5; }
    else if (this.hold) { /* set above */ }
    else if (this.holdResult && now - this.holdResult.at < 1600) { r.mode = 'fill'; }
    else {
      r.fillGoal = 0;
      r.colorGoal.setHex(RING_HEX);
      switch (this.id) {
        case 'S0': r.mode = 'steady'; r.levelGoal = 0.12; break;
        case 'S1': r.mode = this.thirsty ? 'pulse' : 'breath'; r.levelGoal = 0.7; break;
        case 'C3': r.mode = sinceP < 1.2 ? 'spin' : 'steady'; r.levelGoal = 0.6; break;
        case 'C4': r.mode = 'steady'; r.levelGoal = 0.4; break;
        case 'C5': r.mode = 'steady'; r.levelGoal = 0.35; break;
        case 'C6':
          if (this.pair === 'sent' || this.pair === 'demo') { r.mode = 'fill'; r.fillGoal = 1; r.colorGoal.setHex(PAIRED_HEX); r.levelGoal = 0.6; }
          else { r.mode = 'spin'; r.levelGoal = 0.45; }
          break;
        case 'C7': r.mode = 'off'; r.levelGoal = 0.03; break;
        case 'E404': r.mode = 'pulse'; r.levelGoal = 0.3; break;
        default: r.mode = this.thirsty ? 'pulse' : 'steady'; r.levelGoal = 0.55;
      }
      if (r.mode === 'fill' && this.id !== 'C6') r.mode = 'steady';
    }
    r.gazeAmp = this.id === 'S1' && !this.thirsty ? 0.9 : 0;
  }

  // ---------------------------------------------------------------- outputs
  screen(t: number): Screen {
    const v = this.tel.values(t);
    const now = performance.now();
    const lvl = Math.round(this.w.liquid.level.x * 100);
    if (this.id === 'S0' || this.id === 'C7') return { id: 'off', label: '', off: true };
    if (t - this.wakeAt >= 0 && t - this.wakeAt < 0.9) return { id: 'wake', label: 'POWER ON', arc: Math.min(1, (t - this.wakeAt) / 0.9) };
    if (this.away && now - this.away.backAt < 3000) {
      const s = this.away.gone / 1000; const gone = s < 60 ? `${Math.round(s)} S` : `${Math.round(s / 60)} MIN`;
      return { id: 'away', label: 'WELCOME BACK', hero: `${v.temp}°F`, rows: [[`GONE ${gone}`, '']], demo: true, arc: lvl / 100 };
    }
    if (this.thirsty && this.id !== 'C6') return { id: 'thirst', label: FIXED.hydrate, hero: `${lvl}%`, rows: [['SWEAT RATE', `${Math.round(this.tel.pointerSpeed)} px/s`]], foot: ['ANY KEY REFILLS'], demo: true, arc: lvl / 100 };
    const back = FIXED.back;
    switch (this.id) {
      case 'S1': {
        if (this.detent === 0) return { id: 'home', label: 'LIVE TELEMETRY', hero: `${v.temp}°F`, rows: [['ENERGY', `${v.kj} kJ`], ['Na+', `${fmtInt(v.na)} mg/L`], ['GUT LOAD', `${v.gut}% CLEAR`], ['64oz GOAL', `${v.goal}%`]], foot: [FIXED.twist], demo: true, arc: v.goal / 100 };
        const c = CHAPTERS[this.detent];
        return { id: 'preview-' + c.id, label: FIXED.twist, hero: c.name, rows: [[c.hint, '']], foot: [FIXED.enter], arc: (this.detent + 1) / 8 };
      }
      case 'C1': case 'C2': {
        const grip = this.id === 'C1';
        if (this.hold) {
          const p = Math.min((now - this.hold.start) / this.hold.dur, 1);
          return grip ? { id: 'grip-scan', label: 'GRIP CNS', hero: `${Math.round(v.cns * p)}`, unit: '%', demo: true, arc: p }
            : { id: 'sweat-scan', label: 'SWEAT Na+', hero: fmtInt(Math.round(1140 * p)), unit: 'mg/L', demo: true, arc: p };
        }
        if (this.holdResult?.kind === 'abort' && now - this.holdResult.at < 1800) return { id: 'abort', label: grip ? 'GRIP' : 'SWEAT', hero: FIXED.hold };
        if (grip && this.holdDone.grip) return { id: 'cns', label: 'CNS READINESS', hero: `GRIP CNS ${v.cns}`, unit: '%', rows: [['HRV:', `${v.hrv} ms`], ['SpO2:', `${v.spo2}%`]], foot: [back], demo: true, arc: v.cns / 100 };
        if (!grip && this.holdDone.sweat) return { id: 'sweat', label: 'SWEAT Na+', hero: fmtInt(v.na), unit: 'mg/L', foot: [back], demo: true, arc: 0.62 };
        return grip ? { id: 'grip', label: 'GRIP', hero: 'HOLD', rows: [['BOTH STRIPS', ''], ['2 SECONDS', '']], foot: [back] }
          : { id: 'sweat-idle', label: 'SWEAT', hero: 'HOLD', rows: [['THUMB PAD', ''], ['1.5 SECONDS', '']], foot: [back] };
      }
      case 'C3': {
        const k = this.pourState.kind; const since = t - this.pourState.at;
        if (k !== 'empty' && since < 1.2) return { id: 'reading', label: 'READING', hero: LIQUIDS[k].name, rows: [['SPECTROMETER', '']], arc: since / 1.2 };
        if (k === 'water') return { id: 'water', label: 'WATER', hero: 'PURE', rows: [['TDS:', '42 ppm']], foot: ['TILT ↓ TO EMPTY'], demo: true, arc: lvl / 100 };
        if (k === 'electrolyte') return { id: 'electrolyte', label: 'ELECTROLYTE', hero: 'Na+ 460', unit: 'mg/L', rows: [['K+:', '200 mg/L']], foot: ['TILT ↓ TO EMPTY'], demo: true, arc: lvl / 100 };
        if (k === 'protein') return { id: 'protein', label: 'RECOVERY WINDOW', hero: `PROTEIN ${v.protein}`, unit: 'g', rows: [['LEU:', `${v.leu}g`], ['MPS:', 'HIT']], foot: ['TILT ↓ TO EMPTY'], demo: true, arc: lvl / 100 };
        return { id: 'pour', label: 'POUR', hero: 'FILL ME', rows: [['DRAG A LIQUID IN', '']], foot: [back] };
      }
      case 'C4': {
        const n = this.hover || this.part;
        if (n === 13 && this.part === 13) return { id: 'colophon', label: 'COLOPHON', hero: '#13', rows: [['OPENSCAD · BLENDER', ''], ['THREE.JS · INTER', '']], foot: [back] };
        if (n) return { id: 'part-' + n, label: PARTS[n][0], hero: `#${n}`, rows: [[PARTS[n][1], '']], foot: [this.part === n ? back : FIXED.enter], arc: n / 21 };
        return { id: 'anatomy', label: 'ANATOMY', hero: '21 PARTS', rows: [['DRAG ↕ TO EXPLODE', ''], ['TAP A PART', '']], foot: [back] };
      }
      case 'C5': return { id: 'inside', label: 'INSIDE', hero: 'SUBMERGED', required: false };
      case 'C6': {
        if (this.pair === 'sending') return { id: 'pairing', label: 'PAIR', hero: 'PAIRING', rows: [], arc: 0.5 };
        if (this.pair === 'sent') return { id: 'paired', label: FIXED.paired, hero: 'ON THE LIST', rows: [['ONE EMAIL AT LAUNCH', '']], foot: [back], arc: 1, arcColor: '#00FFB0' };
        if (this.pair === 'demo') return { id: 'paired-demo', label: FIXED.paired, hero: 'DEMO', rows: [['NOTHING WAS SENT', '']], foot: [back], arc: 1, arcColor: '#00FFB0' };
        if (this.pair === 'error') return { id: 'pair-error', label: 'PAIR', hero: 'NOT SENT', rows: [['TRY AGAIN', '']], foot: [back] };
        return { id: 'pair', label: 'PAIR', hero: 'WAITLIST', rows: [['ONE EMAIL AT LAUNCH', '']], foot: [] };
      }
      case 'E404': return { id: '404', label: 'EMPTY', hero: FIXED.empty, rows: [['TWIST ↻ HOME', '']] };
    }
    return { id: 'off', label: '', off: true };
  }

  title(t: number) {
    const v = this.tel.values(t); const lvl = Math.round(this.w.liquid.level.x * 100);
    if (this.id === 'S0') return `Charging ${Math.round(this.loadProgress * 100)}%`;
    if (this.id === 'C7') return '—';
    if (this.away && this.away.backAt === 0) return `${Math.round(Math.min(72, this.tel.tempF + this.tel.awayF))}°F · warming`;
    if (this.id === 'E404') return `Nothing here · ${BRAND}`;
    if (this.thirsty) return `${FIXED.hydrate} · ${lvl}%`;
    const head = this.id === 'S1' ? '' : `${CHAPTERS[DETENT_STATE.indexOf(this.id)].name} · `;
    return `${head}${v.temp}°F · ${lvl}% · ${BRAND}`;
  }

  announcement() {
    switch (this.id) {
      case 'S1': {
        if (this.detent === 0) return 'Home. Live telemetry, demo data. Twist with the arrow keys or scroll wheel to choose a chapter.';
        const c = CHAPTERS[this.detent]; return `${c.title}, chapter ${this.detent + 1} of 8. ${c.hint.toLowerCase()}. Press Enter to open.`;
      }
      case 'C1': return this.holdDone.grip && !this.hold ? 'CNS readiness 96 percent. H R V 74 milliseconds. Concept, demo data.' : this.holdResult?.kind === 'abort' ? 'Hold steady. Released early.' : 'Grip. Hold both strips for 2 seconds, hold Space, or press Enter once.';
      case 'C2': return this.holdDone.sweat && !this.hold ? 'Sweat sodium 1,140 milligrams per litre. Concept, demo data.' : this.holdResult?.kind === 'abort' ? 'Hold steady. Released early.' : 'Sweat. Press the thumb pad for 1.5 seconds, hold Space, or press Enter once.';
      case 'C3': { const k = this.pourState.kind; return k === 'empty' ? 'Pour. Press 1 for water, 2 for electrolyte, 3 for protein, 0 to empty.' : k === 'protein' ? 'Recovery window. Protein 34 grams, leucine 3.2 grams, M P S hit. Demo data.' : `${LIQUIDS[k].name.toLowerCase()} read. Demo data.`; }
      case 'C4': { const n = this.hover || this.part; return n ? `Part ${n}, ${PARTS[n][0].toLowerCase()}: ${PARTS[n][1]}.` : 'Anatomy. 21 parts. Press E or the up and down arrows to explode; Tab through the parts.'; }
      case 'C5': return 'Inside. Under the liquid surface; the spectrometer lens glows below. Press Escape to surface.';
      case 'C6': return this.pair === 'sent' ? 'Paired. You are on the waitlist.' : this.pair === 'demo' ? 'Paired, demo: nothing was sent.' : this.pair === 'error' ? 'Not sent. Try again.' : 'Pair. Join the waitlist with your email.';
      case 'C7': return 'Powered off. Press any key to wake.';
      case 'E404': return 'Nothing here. Twist or press Enter to go home.';
    }
    return '';
  }

  // ---------------------------------------------------------------- tab visibility (AWAY)
  hidden() { this.away = { hiddenAt: Date.now(), backAt: 0, gone: 0 }; }
  shown() {
    if (!this.away) return;
    this.away.gone = Date.now() - this.away.hiddenAt; this.away.backAt = this.away.gone > 3000 ? performance.now() : -1e9;
    if (this.away.gone > 3000) this.w.announce(this.announcementAway());
  }
  private announcementAway() { const m = Math.round(this.away!.gone / 60000); return `Welcome back. Gone ${m ? m + ' minutes' : 'under a minute'}; warmed to ${Math.round(this.tel.tempF + this.tel.awayF)} degrees.`; }
}
