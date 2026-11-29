// The projection (SITE_PROMPT §6): when the cap screen is too small to read, the same CanvasTexture is shown on a
// larger hologram plane beside/above the cap, joined by a faint cyan light cone. It is WebGL (an orthographic
// pass in CSS pixels after tone mapping), not a DOM overlay. Also hosts 3D-anchored labels (parts, liquids, inside copy).
import * as THREE from 'three';
import { MIN_CAP_TEX, N } from './oled';

export const LABEL_FONT = 17;   // cap height 0.727 × 17 = 12.4 CSS px (§2 keeps: ≥ 12)
/** Below this projected diameter the cap's smallest text drops under 12 CSS px of cap height. */
export const READ_DIAMETER = Math.ceil(12 * N / MIN_CAP_TEX);

export interface LabelLine { t: string; color?: string; size?: number; weight?: number; track?: number; }

export class Label {
  readonly canvas = document.createElement('canvas');
  readonly tex: THREE.CanvasTexture;
  readonly mesh: THREE.Mesh;
  private key = '';
  opacity = 0; goal = 0;
  cssW = 0; cssH = 0;
  constructor(scene: THREE.Scene, private dpr: number) {
    this.tex = new THREE.CanvasTexture(this.canvas); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.minFilter = THREE.LinearFilter; this.tex.generateMipmaps = false;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, opacity: 0 }));
    this.mesh.visible = false; this.mesh.renderOrder = 5; scene.add(this.mesh);
  }
  set(lines: LabelLine[], align: 'left' | 'center' = 'left') {
    const key = JSON.stringify(lines) + align + this.dpr; if (key === this.key) return; this.key = key;
    const g = this.canvas.getContext('2d')!;
    const pad = 8, gap = 6;
    const fonts = lines.map((l) => `${l.weight ?? 700} ${(l.size ?? LABEL_FONT)}px Inter, system-ui, sans-serif`);
    const widths = lines.map((l, i) => { g.font = fonts[i]; return g.measureText(l.t).width + (l.track ?? 0) * (l.size ?? LABEL_FONT) * l.t.length; });
    const heights = lines.map((l) => (l.size ?? LABEL_FONT) * 1.25);
    this.cssW = Math.ceil(Math.max(...widths) + pad * 2); this.cssH = Math.ceil(heights.reduce((a, b) => a + b, 0) + gap * (lines.length - 1) + pad * 2);
    this.canvas.width = Math.ceil(this.cssW * this.dpr); this.canvas.height = Math.ceil(this.cssH * this.dpr);
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.fillStyle = 'rgba(0,0,0,0.62)'; g.beginPath(); (g as any).roundRect ? (g as any).roundRect(0, 0, this.cssW, this.cssH, 6) : g.rect(0, 0, this.cssW, this.cssH); g.fill();
    let y = pad;
    lines.forEach((l, i) => {
      const size = l.size ?? LABEL_FONT; g.font = fonts[i]; g.fillStyle = l.color ?? '#F5F7FA'; g.textBaseline = 'top';
      (g as any).letterSpacing = `${(l.track ?? 0) * size}px`;
      const x = align === 'center' ? (this.cssW - widths[i]) / 2 : pad;
      g.fillText(l.t, x, y + size * 0.1); y += heights[i] + gap;
    });
    (g as any).letterSpacing = '0px';
    this.tex.dispose(); this.tex.needsUpdate = true;
    this.mesh.scale.set(this.cssW, this.cssH, 1);
  }
  /** x, y in CSS px from the top-left; the anchor is the label's left-middle (or centre). */
  place(x: number, y: number, w: number, h: number, anchor: 'left' | 'center' | 'right' = 'left') {
    const cx = anchor === 'left' ? x + this.cssW / 2 : anchor === 'right' ? x - this.cssW / 2 : x;
    const px = Math.round(cx - w / 2 + (this.cssW % 2) / 2), py = Math.round(h / 2 - y + (this.cssH % 2) / 2);
    this.mesh.position.set(px, py, 0);
  }
  update(dt: number) {
    this.opacity += (this.goal - this.opacity) * (1 - Math.exp(-dt * 12));
    if (Math.abs(this.opacity - this.goal) < 0.01) this.opacity = this.goal;
    (this.mesh.material as THREE.MeshBasicMaterial).opacity = this.opacity;
    this.mesh.visible = this.opacity > 0.01;
  }
}

export class Hud {
  readonly scene = new THREE.Scene();
  readonly cam = new THREE.OrthographicCamera(-1, 1, 1, -1, -10, 10);
  readonly holo: THREE.Mesh;
  private holoMat: THREE.MeshBasicMaterial;
  private rim: THREE.Mesh;
  private backing: THREE.Mesh;
  private cone: THREE.Mesh;
  private coneGeo = new THREE.BufferGeometry();
  readonly labels = new Map<string, Label>();
  w = 1; h = 1; dpr = 1;
  holoOpacity = 0; holoWanted = false;
  readonly center = new THREE.Vector2(); D = 340;
  oledDiameter = 0;
  /** CSS px of the top bar and dock (ui.ts): the projection stays between them. */
  insets = { top: 0, bottom: 0 };

  constructor(holoTex: THREE.Texture) {
    this.holoMat = new THREE.MeshBasicMaterial({ map: holoTex, transparent: true, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, toneMapped: false, opacity: 0 });
    this.holo = new THREE.Mesh(new THREE.CircleGeometry(0.5, 96), this.holoMat); this.holo.name = 'projection';
    this.rim = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.503, 96), new THREE.MeshBasicMaterial({ color: 0x00e5ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthTest: false, toneMapped: false }));
    this.coneGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
    this.coneGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array([0, 0.75, 0.85, 0, 0.06, 0.08, 0, 0.06, 0.08]), 3));
    this.cone = new THREE.Mesh(this.coneGeo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthTest: false, side: THREE.DoubleSide, toneMapped: false }));
    // dark lens behind the additive text, so the projection stays readable over the lit bottle
    this.backing = new THREE.Mesh(new THREE.CircleGeometry(0.5, 96), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0, depthTest: false, depthWrite: false, toneMapped: false }));
    this.cone.renderOrder = 0; this.backing.renderOrder = 1; this.holo.renderOrder = 2; this.rim.renderOrder = 3;
    this.scene.add(this.cone, this.backing, this.holo, this.rim);
  }

  resize(w: number, h: number, dpr: number) {
    this.w = w; this.h = h; this.dpr = dpr;
    this.cam.left = -w / 2; this.cam.right = w / 2; this.cam.top = h / 2; this.cam.bottom = -h / 2; this.cam.updateProjectionMatrix();
    for (const l of this.labels.values()) (l as any).dpr = dpr;
  }

  label(id: string) { let l = this.labels.get(id); if (!l) { l = new Label(this.scene, this.dpr); this.labels.set(id, l); } return l; }

  /** Screen-space point (CSS px) of a world point, or null when behind the camera. */
  project(p: THREE.Vector3, cam: THREE.Camera) {
    const v = p.clone().project(cam); if (v.z > 1 || v.z < -1) return null;
    return new THREE.Vector2((v.x + 1) / 2 * this.w, (1 - v.y) / 2 * this.h);
  }

  /** capCentre/capEdge: world points of the screen centre and its rim (for the projected diameter). */
  layout(cam: THREE.PerspectiveCamera, capCentre: THREE.Vector3, capRadius: number, need: boolean, portrait: boolean) {
    const c = this.project(capCentre, cam);
    const right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0).normalize().multiplyScalar(capRadius);
    const e = this.project(capCentre.clone().add(right), cam);
    this.oledDiameter = c && e ? c.distanceTo(e) * 2 : 0;
    const facing = new THREE.Vector3().subVectors(cam.position, capCentre).normalize().y;   // screen is horizontal
    const readable = this.oledDiameter * Math.max(facing, 0) >= READ_DIAMETER && !!c && c.x > 0 && c.x < this.w && c.y > 0 && c.y < this.h;
    this.holoWanted = need && !readable;
    this.D = Hud.diameter(this.w, this.h, portrait, this.insets);
    const { top, bottom } = this.insets;
    if (portrait) this.center.set(this.w / 2, top + 8 + this.D / 2);
    else this.center.set(Math.min(this.w * 0.7, this.w - 24 - this.D / 2), top + (this.h - top - bottom) * 0.46);
    // cone from the cap to the near edge of the projection
    const pos = this.coneGeo.getAttribute('position') as THREE.BufferAttribute;
    const toHud = (x: number, y: number) => [x - this.w / 2, this.h / 2 - y, 0];
    const showCone = !!c && c.x > -50 && c.x < this.w + 50 && c.y > -50 && c.y < this.h + 50;
    if (c) {
      const dir = new THREE.Vector2().subVectors(c, this.center).normalize();
      const n = new THREE.Vector2(-dir.y, dir.x);
      const r = this.D / 2 * 0.86;
      const a = this.center.clone().addScaledVector(dir, r * 0.5).addScaledVector(n, r * 0.86);
      const b = this.center.clone().addScaledVector(dir, r * 0.5).addScaledVector(n, -r * 0.86);
      pos.set([...toHud(c.x, c.y), ...toHud(a.x, a.y), ...toHud(b.x, b.y)]); pos.needsUpdate = true;
    }
    (this.cone.material as THREE.MeshBasicMaterial).visible = showCone;
    const hx = this.center.x - this.w / 2, hy = this.h / 2 - this.center.y;
    this.holo.position.set(hx, hy, 0); this.holo.scale.setScalar(this.D);
    this.rim.position.set(hx, hy, 0); this.rim.scale.setScalar(this.D);
    this.backing.position.set(hx, hy, 0); this.backing.scale.setScalar(this.D);
  }

  /** Projection diameter: legible (≥ READ_DIAMETER where the screen allows) but never over the top bar or the dock. */
  static diameter(w: number, h: number, portrait: boolean, ins: { top: number; bottom: number }) {
    const free = h - ins.top - ins.bottom - 16;
    const want = Math.max(Math.min((portrait ? 0.4 : 0.46) * h, 0.88 * w, 400), READ_DIAMETER);
    return Math.round(Math.max(160, Math.min(want, w - 24, portrait ? free * 0.55 : free)));
  }

  update(dt: number, reduced: boolean) {
    const goal = this.holoWanted ? 1 : 0;
    const step = dt / 0.2;   // 200 ms fade (§6)
    this.holoOpacity = goal > this.holoOpacity ? Math.min(goal, this.holoOpacity + step) : Math.max(goal, this.holoOpacity - step);
    const o = this.holoOpacity;
    this.holoMat.opacity = o; this.holo.visible = o > 0.001;
    (this.rim.material as THREE.MeshBasicMaterial).opacity = 0.35 * o; this.rim.visible = o > 0.001;
    (this.backing.material as THREE.MeshBasicMaterial).opacity = 0.86 * o; this.backing.visible = o > 0.001;
    (this.cone.material as THREE.MeshBasicMaterial).opacity = 0.22 * o * (reduced ? 0.8 : 1); this.cone.visible = o > 0.001;
    for (const l of this.labels.values()) l.update(dt);
  }

  /** CSS-px rect of the projection. */
  get rect() { return { x: this.center.x - this.D / 2, y: this.center.y - this.D / 2, d: this.D }; }
}
