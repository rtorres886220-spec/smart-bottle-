// No WebGL / failed model load / lost context (SITE_PROMPT §11, §5 LOST SIGNAL).
export function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch { return false; }
}

/** Static page: renders 01–04, the chapter copy (the mirror) and the conversion form; also what JS-off visitors get. */
export function showFallback(reason: string) {
  const html = document.documentElement;
  html.classList.remove('gl', 'booting'); html.classList.add('no-gl');
  html.dataset.fallback = reason;
  document.getElementById('gl')?.remove();
  document.title = 'SMART BOTTLE — concept';
}

export class LostSignal {
  private el = document.getElementById('lost') as HTMLElement;
  constructor(canvas: HTMLCanvasElement, onLost: () => void, onRestored: () => void, retry: () => void) {
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.el.hidden = false; onLost(); });
    canvas.addEventListener('webglcontextrestored', () => { this.el.hidden = true; onRestored(); });
    this.el.querySelector('button')?.addEventListener('click', retry);
  }
  get shown() { return !this.el.hidden; }
}
