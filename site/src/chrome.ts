// The browser's own chrome as UI (SITE_PROMPT §2.7, §11): live title, live favicon, sensor-light cursor.
export class Chrome {
  private lastTitle = 0; private lastIcon = 0; private iconKey = '';
  private icon = document.createElement('canvas');
  private link: HTMLLinkElement;
  private dot = document.getElementById('cursor') as HTMLElement | null;
  private x = -100; private y = -100; private tx = -100; private ty = -100;
  readonly fine = matchMedia('(pointer: fine)').matches;
  dim = false;

  constructor() {
    this.icon.width = this.icon.height = 32;
    let l = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (!l) { l = document.createElement('link'); l.rel = 'icon'; document.head.appendChild(l); }
    this.link = l;
    if (this.fine && this.dot) document.documentElement.classList.add('sensor-cursor');
  }

  /** ≤ 1 update per second (both title and favicon). */
  update(now: number, title: string, level: number, off: boolean, force = false) {
    if (force || now - this.lastTitle >= 1000) { if (document.title !== title) document.title = title; this.lastTitle = now; }
    const key = off ? 'off' : String(Math.round(level * 40));
    if ((force || now - this.lastIcon >= 1000) && key !== this.iconKey) {
      this.iconKey = key; this.lastIcon = now;
      const g = this.icon.getContext('2d')!; g.clearRect(0, 0, 32, 32);
      g.fillStyle = '#000'; g.beginPath(); g.arc(16, 16, 16, 0, Math.PI * 2); g.fill();
      g.lineCap = 'round'; g.lineWidth = 4;
      g.strokeStyle = off ? '#0b1416' : 'rgba(0,229,255,0.22)'; g.beginPath(); g.arc(16, 16, 11, 0, Math.PI * 2); g.stroke();
      if (!off) { g.strokeStyle = '#00E5FF'; g.beginPath(); g.arc(16, 16, 11, -Math.PI / 2, -Math.PI / 2 + Math.max(0.02, level) * Math.PI * 2); g.stroke(); }
      this.link.href = this.icon.toDataURL('image/png');
    }
  }

  pointer(x: number, y: number) { this.tx = x; this.ty = y; }

  frame(dt: number) {
    if (!this.fine || !this.dot) return;
    const k = 1 - Math.exp(-dt * 30), k2 = 1 - Math.exp(-dt * 9);
    this.x += (this.tx - this.x) * k; this.y += (this.ty - this.y) * k;
    const lead = this.dot.firstElementChild as HTMLElement, trail = this.dot.lastElementChild as HTMLElement;
    lead.style.transform = `translate3d(${this.tx}px, ${this.ty}px, 0)`;
    const px = parseFloat(trail.dataset.x || '-100'), py = parseFloat(trail.dataset.y || '-100');
    const nx = px + (this.x - px) * k2, ny = py + (this.y - py) * k2;
    trail.dataset.x = String(nx); trail.dataset.y = String(ny);
    trail.style.transform = `translate3d(${nx}px, ${ny}px, 0)`;
    this.dot.classList.toggle('dim', this.dim);
  }
}
