// #18 cap screen as a live CanvasTexture (SITE_PROMPT §6). Layout grammar from pipeline/oled_ui.py:
// cyan arc gauge, uppercase tracked cyan label, large white value, cyan key + white value rows, grey footer.
// Type is sized for the projection rule: smallest font 54 px of 1024 -> cap height 39 tex px,
// which is >= 12 CSS px whenever the screen or its projection is >= 315 px across.
import * as THREE from 'three';
import { FIXED } from './copy';

export interface Screen {
  id: string;
  label: string;
  hero?: string;
  unit?: string;
  rows?: [string, string][];
  foot?: string[];
  arc?: number;            // 0..1 gauge sweep, clockwise from 12 o'clock
  arcColor?: string;
  demo?: boolean;          // telemetry numbers on screen -> DEMO DATA footer
  off?: boolean;
  required?: boolean;      // the visitor needs this text -> projection rule applies (default true)
}

export const N = 1024;
const C = N / 2;
const SAFE_R = 455;              // text stays inside this radius (arc sits at 470-490)
const ARC_R = 478, ARC_W = 20;
export const MIN_FONT = 54;
export const MIN_CAP_TEX = Math.round(MIN_FONT * 0.727);   // Inter cap height ~0.727 em
const CYAN = '#00E5FF', WHITE = '#F5F7FA', GREY = '#A9B0BA';
const FAMILY = 'Inter, system-ui, sans-serif';
const ICONS = new Set(['↻', '●', '←', '↕', '→']);

type Run = { t: string; size: number; weight: number; color: string; track: number };

export class Oled {
  readonly canvas = document.createElement('canvas');
  readonly ctx: CanvasRenderingContext2D;
  readonly tex: THREE.CanvasTexture;      // on the model; rotated to stay upright for the viewer
  readonly holoTex: THREE.CanvasTexture;  // on the projection; always upright
  screen: Screen = { id: 'blank', label: '', off: true };
  sound = false;
  private lastKey = '';
  private lastDraw = 0;
  warnings: string[] = [];

  constructor() {
    this.canvas.width = this.canvas.height = N;
    this.ctx = this.canvas.getContext('2d')!;
    const mk = () => { const t = new THREE.CanvasTexture(this.canvas); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.center.set(0.5, 0.5); return t; };
    this.tex = mk(); this.holoTex = mk(); this.holoTex.flipY = true;   // the model's UVs are glTF (v down); the projection plane's are not
  }

  static async fonts() {
    await Promise.all([600, 700, 800].map((w) => document.fonts.load(`${w} 64px Inter`, 'AZ09°·')));
  }

  /** Redraws only when the content changed; animated numbers are capped at 10 fps by the caller passing `throttle`. */
  show(s: Screen, now = performance.now(), throttle = false) {
    const key = JSON.stringify(s) + this.sound;
    if (key === this.lastKey) return false;
    if (throttle && now - this.lastDraw < 100) return false;
    this.lastKey = key; this.lastDraw = now; this.screen = s;
    this.draw(s);
    this.tex.needsUpdate = true; this.holoTex.needsUpdate = true;
    return true;
  }

  get required() { return !this.screen.off && this.screen.required !== false; }

  private draw(s: Screen) {
    const g = this.ctx;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#000'; g.fillRect(0, 0, N, N);
    if (s.off) return;
    // arc track + gauge
    g.lineCap = 'round';
    g.strokeStyle = 'rgba(0,229,255,0.13)'; g.lineWidth = ARC_W;
    g.beginPath(); g.arc(C, C, ARC_R, 0, Math.PI * 2); g.stroke();
    const sweep = Math.max(0, Math.min(1, s.arc ?? 0));
    if (sweep > 0.002) {
      g.strokeStyle = s.arcColor ?? CYAN;
      g.beginPath(); g.arc(C, C, ARC_R, -Math.PI / 2, -Math.PI / 2 + sweep * Math.PI * 2); g.stroke();
    }
    this.line(250, [{ t: s.label, size: 54, weight: 700, color: CYAN, track: 0.08 }], 54);
    if (s.hero) {
      const runs: Run[] = [{ t: s.hero, size: 150, weight: 800, color: WHITE, track: 0 }];
      if (s.unit) runs.push({ t: ' ' + s.unit, size: 92, weight: 800, color: WHITE, track: 0 });
      this.line(392, runs, 80);
    }
    (s.rows ?? []).slice(0, 4).forEach(([k, v], i) => {
      const runs: Run[] = [];
      if (k) runs.push({ t: k + (v ? ' ' : ''), size: 58, weight: 700, color: CYAN, track: 0.02 });
      if (v) runs.push({ t: v, size: 58, weight: 700, color: WHITE, track: 0 });
      this.line(482 + i * 74, runs, MIN_FONT);
    });
    const foot = [...(s.foot ?? [])];
    if (s.demo && !foot.includes(FIXED.demo)) foot.push(FIXED.demo);
    foot.slice(-2).forEach((t, i, a) => this.line(a.length === 1 ? 862 : 790 + i * 72, [{ t, size: 54, weight: 600, color: GREY, track: 0.04 }], MIN_FONT));
    this.speaker(934);
  }

  /** One centred line; shrinks the font until it fits the circle's chord (never below `min`). */
  private line(y: number, runs: Run[], min: number) {
    const g = this.ctx;
    let scale = 1, w = 0;
    for (let i = 0; i < 40; i++) {
      w = runs.reduce((a, r) => a + this.measure(r, scale), 0);
      const top = y - 0.75 * Math.max(...runs.map((r) => r.size)) * scale;
      const dy = Math.max(Math.abs(top - C), Math.abs(y - C));
      const chord = 2 * Math.sqrt(Math.max(SAFE_R * SAFE_R - dy * dy, 0)) - 16;
      if (w <= chord) break;
      const next = scale * 0.96;
      if (Math.max(...runs.map((r) => r.size)) * next < min) { this.warnings.push(`${runs.map((r) => r.t).join('')} (${Math.round(w)} > ${Math.round(chord)})`); break; }
      scale = next;
    }
    let x = C - w / 2;
    for (const r of runs) x = this.drawRun(r, scale, x, y);
    g.textAlign = 'left';
  }

  private font(r: Run, scale: number) { return `${r.weight} ${r.size * scale}px ${FAMILY}`; }

  private advance(ch: string, r: Run, scale: number) {
    const g = this.ctx, size = r.size * scale;
    if (ICONS.has(ch)) return size * 0.82;
    if (/[0-9]/.test(ch)) return g.measureText('0').width;        // tabular numerals, drawn by hand
    return g.measureText(ch).width;
  }

  private measure(r: Run, scale: number) {
    this.ctx.font = this.font(r, scale);
    const size = r.size * scale, chars = [...r.t];
    return chars.reduce((a, ch) => a + this.advance(ch, r, scale), 0) + r.track * size * Math.max(chars.length - 1, 0);
  }

  private drawRun(r: Run, scale: number, x: number, y: number) {
    const g = this.ctx, size = r.size * scale;
    g.font = this.font(r, scale); g.fillStyle = r.color; g.strokeStyle = r.color; g.textBaseline = 'alphabetic';
    for (const ch of r.t) {
      const adv = this.advance(ch, r, scale);
      if (ICONS.has(ch)) this.icon(ch, x + adv / 2, y - size * 0.36, size * 0.36, r.color);
      else if (/[0-9]/.test(ch)) { g.textAlign = 'center'; g.fillText(ch, x + adv / 2, y); g.textAlign = 'left'; }
      else g.fillText(ch, x, y);
      x += adv + r.track * size;
    }
    return x;
  }

  /** Glyphs the Inter latin subset lacks, drawn as vectors. */
  private icon(ch: string, cx: number, cy: number, r: number, color: string) {
    const g = this.ctx;
    g.save(); g.strokeStyle = color; g.fillStyle = color; g.lineWidth = r * 0.3; g.lineCap = 'round'; g.lineJoin = 'round';
    if (ch === '●') { g.beginPath(); g.arc(cx, cy, r * 0.62, 0, Math.PI * 2); g.fill(); }
    if (ch === '↻') {
      const a0 = -Math.PI * 0.35, a1 = Math.PI * 1.25;
      g.beginPath(); g.arc(cx, cy, r * 0.78, a0, a1); g.stroke();
      const ex = cx + r * 0.78 * Math.cos(a0), ey = cy + r * 0.78 * Math.sin(a0);
      g.beginPath(); g.moveTo(ex - r * 0.55, ey - r * 0.12); g.lineTo(ex + r * 0.05, ey + r * 0.05); g.lineTo(ex + r * 0.12, ey - r * 0.6); g.stroke();
    }
    if (ch === '←' || ch === '→') {
      const d = ch === '←' ? -1 : 1;
      g.beginPath(); g.moveTo(cx - d * r, cy); g.lineTo(cx + d * r, cy); g.moveTo(cx + d * r * 0.25, cy - r * 0.7); g.lineTo(cx + d * r, cy); g.lineTo(cx + d * r * 0.25, cy + r * 0.7); g.stroke();
    }
    if (ch === '↕') {
      g.beginPath(); g.moveTo(cx, cy - r); g.lineTo(cx, cy + r);
      g.moveTo(cx - r * 0.6, cy - r * 0.35); g.lineTo(cx, cy - r); g.lineTo(cx + r * 0.6, cy - r * 0.35);
      g.moveTo(cx - r * 0.6, cy + r * 0.35); g.lineTo(cx, cy + r); g.lineTo(cx + r * 0.6, cy + r * 0.35); g.stroke();
    }
    g.restore();
  }

  /** Speaker icon: tap target for sound on/off (§13 sound). */
  static readonly ICON = { x: C, y: 934, r: 30 };
  private speaker(y: number) {
    const g = this.ctx, x = C - 8, r = 22, col = this.sound ? CYAN : GREY;
    g.save(); g.fillStyle = col; g.strokeStyle = col; g.lineWidth = 6; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x - r, y - r * 0.38); g.lineTo(x - r * 0.45, y - r * 0.38); g.lineTo(x + r * 0.15, y - r); g.lineTo(x + r * 0.15, y + r); g.lineTo(x - r * 0.45, y + r * 0.38); g.lineTo(x - r, y + r * 0.38); g.closePath(); g.fill();
    if (this.sound) { for (const k of [0.55, 0.95]) { g.beginPath(); g.arc(x + r * 0.15, y, r * k + 6, -0.8, 0.8); g.stroke(); } }
    else { g.beginPath(); g.moveTo(x + r * 0.5, y - r * 0.4); g.lineTo(x + r * 1.2, y + r * 0.4); g.moveTo(x + r * 1.2, y - r * 0.4); g.lineTo(x + r * 0.5, y + r * 0.4); g.stroke(); }
    g.restore();
  }

  /** uv (0..1, v down) on the screen -> true if it hits the speaker icon. */
  hitIcon(u: number, v: number) {
    const { x, y, r } = Oled.ICON;
    return Math.hypot(u * N - x, v * N - y) < r * 1.6;
  }

  pixelSum() {
    const d = this.ctx.getImageData(0, 0, N, N).data;
    let s = 0; for (let i = 0; i < d.length; i += 4 * 97) s += d[i] + d[i + 1] + d[i + 2];
    return s;
  }
}
