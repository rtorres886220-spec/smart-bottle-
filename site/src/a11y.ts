// DOM mirror wiring + live region (SITE_PROMPT §12). The mirror is real HTML in index.html (also the crawlable
// content and the no-WebGL fallback); here its buttons become verbs and its focus highlights the matching part.
import type { Verb } from './state';

export class A11y {
  private live = document.getElementById('live')!;
  private last = 0; private pending: string | null = null; private timer = 0; private lastText = '';

  constructor(dispatch: (v: Verb) => void, focusPart: (n: number) => void, private onFocus: (on: boolean) => void) {
    document.querySelectorAll<HTMLButtonElement>('#mirror [data-verb]').forEach((b) => {
      b.addEventListener('click', () => {
        const v = b.dataset.verb!; const a = b.dataset.arg;
        const verb: Verb | null =
          v === 'TWIST' ? { v, n: +(a ?? 1) } : v === 'JUMP' ? { v, d: +(a ?? 0) } : v === 'HOLD' ? { v: 'HOLD_START', part: a as 'strips' | 'pad', auto: true }
          : v === 'POUR' ? { v, liquid: a as any } : v === 'EXPLODE' ? { v, t: +(a ?? -1) } : v === 'PART' ? { v: 'FOCUS_PART', n: +(a ?? 0), fly: true }
          : v === 'SELECT' || v === 'BACK' || v === 'POWER' || v === 'SOUND' || v === 'RESET' ? { v } as Verb : null;
        if (verb) dispatch(verb);
      });
      if (b.dataset.verb === 'PART') b.addEventListener('focus', () => focusPart(+(b.dataset.arg ?? 0)));
    });
    const mirror = document.getElementById('mirror')!;
    mirror.addEventListener('focusin', () => this.onFocus(true));
    mirror.addEventListener('focusout', () => setTimeout(() => this.onFocus(mirror.contains(document.activeElement)), 0));
  }

  /** aria-live polite, throttled to ≤ 1 announcement per 2 s (the latest one wins). */
  announce(text: string) {
    if (!text || text === this.lastText) return;
    const now = performance.now();
    const say = (t: string) => { this.live.textContent = t; this.lastText = t; this.last = performance.now(); this.pending = null; };
    if (now - this.last >= 2000) { say(text); return; }
    this.pending = text; clearTimeout(this.timer);
    this.timer = window.setTimeout(() => { if (this.pending) say(this.pending); }, 2000 - (now - this.last));
  }

  /** Marks the active chapter section for assistive tech. */
  current(id: string) {
    document.querySelectorAll('#mirror section').forEach((s) => { if (s.id === 'ch-' + id) s.setAttribute('aria-current', 'step'); else s.removeAttribute('aria-current'); });
  }
}
