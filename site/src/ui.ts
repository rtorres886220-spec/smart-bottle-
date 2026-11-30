// The clarity layer (owner request after M6: "very clear and easy to use"). In WebGL mode this DOM layer is the one
// set of visible, focusable controls: a top bar (brand, sound, help), a guide bar that always says what you can do
// right now with a button for every gesture, a chapter bar (one press opens any chapter), the exploded-view part
// callouts, and pointer hints. Every gesture on the bottle still works; these are the obvious route to the same verbs.
import { wordmarkSvg } from './wordmark';
import { BLURB, CHAPTERS, FIXED, LIQUIDS, LiquidId, PARTS } from './copy';
import type { StateId, Verb } from './state';

export interface UiView {
  id: StateId; detent: number; part: number; hover: number; loading: number;
  hold: { part: 'strips' | 'pad'; p: number } | null; holdResult: 'done' | 'abort' | null; holdDone: { grip: boolean; sweat: boolean };
  pour: LiquidId | 'empty'; reading: boolean; exploded: boolean;
  pair: 'idle' | 'sending' | 'sent' | 'demo' | 'error'; thirsty: boolean; sound: boolean; diving: number; ready: boolean;
}
export interface Callout { n: number; x: number; y: number; }
interface Act { key: string; label: string; verb?: Verb; kind?: 'primary'; hold?: 'strips' | 'pad'; aria?: string; }

const ICON = {
  soundOn: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 8h3l4-3v10l-4-3H3z" fill="currentColor"/><path d="M13 7.5a3.5 3.5 0 0 1 0 5M15 5a7 7 0 0 1 0 10" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linecap="round"/></svg>',
  soundOff: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 8h3l4-3v10l-4-3H3z" fill="currentColor"/><path d="M13 8l4 4m0-4l-4 4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
  help: '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8" stroke="currentColor" stroke-width="1.6" fill="none"/><path d="M7.8 7.6a2.3 2.3 0 1 1 3.3 2.1c-.7.4-1.1.8-1.1 1.6v.4" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linecap="round"/><circle cx="10" cy="14.3" r="1" fill="currentColor"/></svg>',
  prev: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M12.5 4.5L7 10l5.5 5.5" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  next: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M7.5 4.5L13 10l-5.5 5.5" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
};

const CHAPTER_STATES: StateId[] = ['S1', 'C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C7'];
const h = <K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string> = {}, html = '') => {
  const el = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v); if (html) el.innerHTML = html; return el;
};
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** 'LID PCB' -> 'Lid PCB', 'QI2 COIL' -> 'Qi2 coil': sentence case, acronyms kept. */
export const titleCase = (s: string) => cap(s.toLowerCase()).replace(/\b(pcb|lsr|bia)\b/gi, (m) => m.toUpperCase()).replace(/\bqi2\b/i, 'Qi2');

export class Ui {
  readonly root = h('div', { id: 'ui' });
  private top = h('div', { class: 'ui-top' });
  private soundBtn = h('button', { type: 'button', class: 'tool', 'aria-pressed': 'false' });
  private helpBtn = h('button', { type: 'button', class: 'tool', 'aria-haspopup': 'dialog', 'aria-controls': 'ui-help' });
  private dock = h('div', { class: 'ui-dock' });
  private guide = h('section', { class: 'guide', 'aria-label': 'What you can do here' });
  private backBtn = h('button', { type: 'button', class: 'btn back' });
  private say = h('p', { class: 'say', id: 'ui-say' });
  private acts = h('div', { class: 'acts' });
  private rail = h('nav', { class: 'rail', 'aria-label': 'Chapters' });
  private chips: HTMLButtonElement[] = [];
  private prevBtn = h('button', { type: 'button', class: 'step', 'aria-label': 'Previous chapter' }, ICON.prev);
  private nextBtn = h('button', { type: 'button', class: 'step', 'aria-label': 'Next chapter' }, ICON.next);
  private list = h('ol');
  private help = h('div', { id: 'ui-help', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'ui-help-h', hidden: '' });
  private hintEl = h('div', { class: 'hint', 'aria-hidden': 'true' });
  readonly callLayer = h('div', { class: 'callouts' });
  private svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  private calls: HTMLButtonElement[] = [];
  private lines: SVGLineElement[] = []; private dots: SVGCircleElement[] = [];
  private sizes = new Map<number, [number, number]>();
  private sayKey = ''; private actsKey = ''; private backKey = '-'; private railKey = '';
  private formSlot = h('div', { class: 'form-slot' });
  private formHome: { parent: Node; next: Node | null } | null = null;
  private holdDownAt = 0;
  private view: UiView | null = null;
  calloutsOn = false;
  /** True while the pointer is over this layer (main.ts hides the sensor cursor and bottle hints). */
  over = false;

  constructor(private host: { dispatch(v: Verb): void; touch: boolean; form: HTMLFormElement; focusChange(on: boolean): void; hover(n: number): void }) {
    const T = host.touch;
    // top bar
    const brand = h('div', { class: 'brand' }, `${wordmarkSvg('wordmark')}<b class="sr-only">Hygieia</b><span>${cap(FIXED.concept.toLowerCase())}</span>`);
    this.helpBtn.innerHTML = `${ICON.help}<span>Help</span>`; this.helpBtn.setAttribute('aria-label', 'Help: how to use this page');
    const tools = h('div', { class: 'tools' }); tools.append(this.soundBtn, this.helpBtn);
    this.top.append(brand, tools);
    // guide
    this.backBtn.addEventListener('click', () => this.host.dispatch({ v: 'BACK' }));
    this.guide.append(this.backBtn, this.say, this.acts);
    // chapter bar
    CHAPTERS.forEach((c, i) => {
      const li = h('li'); const b = h('button', { type: 'button', class: 'chip', 'data-d': String(i) }, `<span class="k" aria-hidden="true">${i + 1}</span>${c.title}`) as HTMLButtonElement;
      b.setAttribute('aria-label', `${c.title}: ${BLURB[c.id]}`);
      b.addEventListener('click', () => this.host.dispatch({ v: 'OPEN', d: i }));
      li.append(b); this.list.append(li); this.chips.push(b);
    });
    this.prevBtn.addEventListener('click', () => this.step(-1)); this.nextBtn.addEventListener('click', () => this.step(1));
    this.rail.append(this.prevBtn, this.list, this.nextBtn);
    this.dock.append(this.guide, this.rail);
    // help
    this.help.innerHTML = `<div class="sheet"><div class="sheet-head"><h2 id="ui-help-h">How to use it</h2><button type="button" class="btn close">Close</button></div>
      <dl>
        <dt>Go to a chapter</dt><dd>Press it in the bar at the bottom, or the arrows beside it.${T ? '' : ' Keys 1–8.'}</dd>
        <dt>Turn the ring</dt><dd>${T ? 'Swipe sideways on the cap, or twist with two fingers.' : 'Scroll, or the ← → keys.'} The cap screen shows where it points; press <b>Open</b> to go in.</dd>
        <dt>Go back</dt><dd>The Back button${T ? '' : ', or Esc'}.</dd>
        <dt>Turn the bottle</dt><dd>Drag it. ${T ? 'Pinch' : 'Ctrl + scroll or pinch'} to zoom.</dd>
        <dt>Grip and Sweat</dt><dd>Press and hold the strips or the thumb pad, or the <b>Hold to scan</b> button${T ? '' : ' (or hold Space)'}.</dd>
        <dt>Pour</dt><dd>Drag a liquid into the open bottle, or press its button${T ? '' : ' (keys 1, 2, 3; 0 empties)'}. Drag the cap down to tip it out.</dd>
        <dt>Parts</dt><dd>The exploded view labels all 21 parts. ${T ? 'Tap' : 'Click'} a part or its label to inspect it. Drag up or down to take it apart or put it back${T ? '' : ' (E, ↑ ↓)'}.</dd>
        <dt>Sound</dt><dd>Off until you switch it on${T ? '' : ' (M)'}.</dd>
        ${T ? '' : '<dt>Start over</dt><dd>R.</dd>'}
      </dl>
      <p class="fine">A concept product. Every reading is demo data. Not a medical device.</p></div>`;
    this.help.querySelector('.close')!.addEventListener('click', () => this.toggleHelp(false));
    this.help.addEventListener('click', (e) => { if (e.target === this.help) this.toggleHelp(false); });
    this.help.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); this.toggleHelp(false); }
      if (e.key === 'Tab') { e.preventDefault(); (this.help.querySelector('.close') as HTMLElement).focus(); }   // one control: focus stays in the sheet
    });
    this.helpBtn.addEventListener('click', () => this.toggleHelp(true));
    this.soundBtn.addEventListener('click', () => this.host.dispatch({ v: 'SOUND' }));
    // callouts (exploded view)
    this.svg.setAttribute('class', 'leaders'); this.svg.setAttribute('aria-hidden', 'true');
    this.callLayer.setAttribute('role', 'group'); this.callLayer.setAttribute('aria-label', 'All 21 parts');
    this.callLayer.append(this.svg);
    for (let n = 1; n <= 21; n++) {
      const [name, fn] = PARTS[n];
      const b = h('button', { type: 'button', class: 'callout', 'data-n': String(n), 'aria-label': `Part ${n}, ${titleCase(name)}: ${fn}. Inspect` }, `<span class="num">${n}</span><span class="nm">${titleCase(name)}</span>`) as HTMLButtonElement;
      b.addEventListener('click', () => this.host.dispatch({ v: 'FOCUS_PART', n, fly: true }));
      b.addEventListener('pointerenter', () => this.host.hover(n)); b.addEventListener('pointerleave', () => this.host.hover(0));
      b.addEventListener('focus', () => this.host.hover(n));
      this.callLayer.append(b); this.calls.push(b);
      const ln = document.createElementNS('http://www.w3.org/2000/svg', 'line'); const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle'); dot.setAttribute('r', '2.5');
      this.svg.append(ln, dot); this.lines.push(ln); this.dots.push(dot);
    }
    this.callLayer.hidden = true;
    this.root.append(this.callLayer, this.top, this.dock, this.hintEl, this.help);
    document.body.append(this.root);
    // the waitlist form lives in the guide while PAIR is open (it is the mirror's form, moved, so its handlers stay)
    this.formHome = { parent: host.form.parentNode!, next: host.form.nextSibling };
    this.formSlot.append(host.form);
    // keyboard focus in the layer brightens the light ring (mouse clicks that leave focus on a button do not)
    const kbd = () => { const a = document.activeElement as HTMLElement | null; return !!a && a !== document.body && this.root.contains(a) && a.matches(':focus-visible'); };
    this.root.addEventListener('focusin', () => this.host.focusChange(kbd()));
    this.root.addEventListener('focusout', () => setTimeout(() => this.host.focusChange(kbd()), 0));
    this.root.addEventListener('pointerover', (e) => { this.over = e.target !== this.root && e.target !== this.callLayer && e.target !== this.svg; });
    this.root.addEventListener('pointerout', () => { this.over = false; });
  }

  private step(dir: number) {
    const v = this.view; if (!v) return;
    const cur = v.id === 'S1' ? v.detent : Math.max(0, CHAPTER_STATES.indexOf(v.id));
    this.host.dispatch({ v: 'OPEN', d: (cur + dir + 8) % 8 });
  }

  toggleHelp(on: boolean) {
    if (on === !this.help.hidden) return;
    this.help.hidden = !on; this.helpBtn.setAttribute('aria-expanded', String(on));
    if (on) (this.help.querySelector('.close') as HTMLElement).focus(); else this.helpBtn.focus();
  }
  get helpOpen() { return !this.help.hidden; }

  /** Px the bottle must keep clear of: the top bar and the dock (quantised so small wraps don't move the camera). */
  insets() {
    const q = (x: number) => Math.ceil(x / 16) * 16;
    return { top: q(this.top.getBoundingClientRect().bottom), bottom: q(innerHeight - this.dock.getBoundingClientRect().top) };
  }

  // ------------------------------------------------------------------ per frame (cheap: DOM only changes on new keys)
  update(v: UiView) {
    this.view = v;
    const T = this.host.touch; const tap = T ? 'Tap' : 'Click';
    const chapter = v.id === 'S1' ? v.detent : CHAPTER_STATES.indexOf(v.id);
    const C = CHAPTERS[Math.max(0, chapter)];
    let say = ''; let acts: Act[] = []; let back = '';
    const nextOf = (d: number): Act => ({ key: 'next' + d, label: `Next: ${CHAPTERS[d].title}`, verb: { v: 'OPEN', d }, aria: `Next chapter: ${CHAPTERS[d].title}` });
    switch (v.id) {
      case 'S0': say = v.ready ? 'Starting…' : `Loading the 3D bottle… ${Math.round(v.loading * 100)}%`; break;
      case 'S1':
        if (v.detent === 0) {
          say = T ? 'Pick a chapter below, or swipe the cap sideways to turn its ring.' : 'Pick a chapter below, or scroll to turn the ring on the cap.';
          acts = [{ key: 'tour', label: 'Start the tour', verb: { v: 'OPEN', d: 1 }, kind: 'primary' }];
        } else {
          say = `Ring turned to ${C.title}: ${BLURB[C.id]}.`;
          acts = [{ key: 'open' + v.detent, label: `Open ${C.title}`, verb: { v: 'SELECT' }, kind: 'primary' }];
          back = 'Home';
        }
        break;
      case 'C1': case 'C2': {
        const grip = v.id === 'C1'; const what = grip ? 'the two silver strips' : 'the thumb pad'; const secs = grip ? '2 seconds' : '1.5 seconds';
        const done = grip ? v.holdDone.grip : v.holdDone.sweat;
        if (v.hold) say = `Keep holding… ${Math.round(v.hold.p * 100)}%`;
        else if (v.holdResult === 'abort') say = `Let go too early. Hold for the full ${secs}.`;
        else if (done) say = `${grip ? 'Grip' : 'Sweat'} read. The results are on the cap screen (demo data).`;
        else say = `Press and hold ${what} on the bottle for ${secs}, or use the button.`;
        acts = [{ key: 'hold' + v.id, label: done && !v.hold ? 'Scan again' : 'Hold to scan', kind: done && !v.hold ? undefined : 'primary', hold: grip ? 'strips' : 'pad' }];
        if (done && !v.hold) acts.push(nextOf(grip ? 2 : 3));
        back = 'Back';
        break;
      }
      case 'C3': {
        const pours: Act[] = (Object.keys(LIQUIDS) as LiquidId[]).map((k) => ({ key: 'pour-' + k, label: cap(LIQUIDS[k].name.toLowerCase()), verb: { v: 'POUR', liquid: k }, aria: `Pour ${LIQUIDS[k].name.toLowerCase()}` }));
        if (v.reading && v.pour !== 'empty') say = `Reading the ${LIQUIDS[v.pour].name.toLowerCase()}…`;
        else if (v.pour === 'empty') say = T ? 'Drag a liquid into the bottle, or tap one below.' : 'Drag a liquid into the bottle, or pick one below.';
        else say = `${cap(LIQUIDS[v.pour].name.toLowerCase())} read by the sensor in the base (demo data). Pour another or empty it.`;
        acts = v.pour === 'empty' ? pours : [...pours, { key: 'empty', label: 'Empty it', verb: { v: 'POUR', liquid: 'out' } }];
        back = 'Back';
        break;
      }
      case 'C4':
        if (v.part) {
          const [name, fn] = PARTS[v.part];
          say = `Part ${v.part} of 21 · ${titleCase(name)}: ${fn}.`;
          acts = [
            { key: 'pp', label: 'Previous part', verb: { v: 'FOCUS_PART', n: v.part === 1 ? 21 : v.part - 1, fly: true } },
            { key: 'np', label: 'Next part', verb: { v: 'FOCUS_PART', n: v.part === 21 ? 1 : v.part + 1, fly: true }, kind: 'primary' },
          ];
          back = 'All parts';
        } else if (v.exploded) {
          say = `Exploded view: all 21 parts. ${tap} a part or its label to inspect it.`;
          acts = [{ key: 'asm', label: 'Put it back together', verb: { v: 'EXPLODE', t: 0 } }];
          back = 'Back';
        } else {
          say = 'Assembled. Take it apart to see all 21 parts.';
          acts = [{ key: 'exp', label: 'Take it apart', verb: { v: 'EXPLODE', t: 1 }, kind: 'primary' }];
          back = 'Back';
        }
        break;
      case 'C5': say = v.diving < 0.9 ? 'Diving in…' : 'You are inside the liquid. Drag to look around.'; back = 'Surface'; break;
      case 'C6':
        if (v.pair === 'demo') say = 'Demo: nothing was sent. This form is not connected yet.';
        else if (v.pair === 'sent') say = 'You are on the list. One email when it ships.';
        else if (v.pair === 'error') say = 'Not sent. Check the address and try again.';
        else if (v.pair === 'sending') say = 'Sending…';
        else say = 'Join the launch waitlist: one email when it ships.';
        back = 'Back';
        break;
      case 'C7': say = 'The bottle is off.'; acts = [{ key: 'on', label: 'Turn it on', verb: { v: 'POWER' }, kind: 'primary' }]; break;
      case 'E404': say = 'Nothing at this address.'; acts = [{ key: 'home', label: 'Go home', verb: { v: 'OPEN', d: 0 }, kind: 'primary' }]; break;
    }
    if (v.thirsty && v.id !== 'C6' && v.id !== 'C7') say = `The bottle is getting thirsty. ${T ? 'Tap anywhere' : 'Press any key or click'} to refill.`;
    if (say !== this.sayKey) { this.sayKey = say; this.say.textContent = say; }
    // actions (rebuilt only when the set changes, so a held button is never replaced mid-press)
    const showForm = v.id === 'C6' && v.pair !== 'sent' && v.pair !== 'demo';
    const ak = acts.map((a) => a.key + a.label).join('|') + (showForm ? '|form' : '');
    if (ak !== this.actsKey) {
      const hadFocus = this.acts.contains(document.activeElement);
      this.actsKey = ak; this.acts.replaceChildren();
      for (const a of acts) this.acts.append(this.actButton(a));
      if (showForm) this.acts.append(this.formSlot);
      this.host.form.classList.toggle('on', showForm);
      if (hadFocus && !this.acts.contains(document.activeElement)) (this.acts.querySelector('button, input') as HTMLElement | null ?? this.backBtn).focus();
    }
    const hb = this.acts.querySelector<HTMLElement>('.hold'); if (hb) hb.style.setProperty('--p', String(v.hold ? v.hold.p : 0));
    // back
    const bk = back + (T ? '' : 'k');
    if (bk !== this.backKey) {
      this.backKey = bk; this.backBtn.hidden = !back;
      this.backBtn.innerHTML = `<span aria-hidden="true">←</span> ${back}${T ? '' : ' <kbd aria-hidden="true">Esc</kbd>'}`;
      this.backBtn.setAttribute('aria-label', back === 'All parts' ? 'Back to all parts' : back === 'Surface' ? 'Surface: leave the liquid' : back === 'Home' ? 'Back to home' : 'Back');
    }
    this.guide.classList.toggle('has-back', !!back);
    // chapter bar
    const active = v.id === 'S1' ? 0 : chapter;   // turning the ring only previews: Home stays current, the preview is outlined
    const rk = `${active}|${v.id === 'S1' ? v.detent : -1}|${v.ready}`;
    if (rk !== this.railKey) {
      this.railKey = rk;
      this.chips.forEach((b, i) => {
        if (i === active) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
        b.classList.toggle('preview', v.id === 'S1' && v.detent !== 0 && i === v.detent);
        b.disabled = !v.ready;
      });
      this.prevBtn.disabled = this.nextBtn.disabled = !v.ready;
      const focus = this.chips[active >= 0 ? active : v.detent];
      const ol = this.list; const want = focus.offsetLeft - (ol.clientWidth - focus.offsetWidth) / 2;
      if (ol.scrollWidth > ol.clientWidth) ol.scrollTo({ left: Math.max(0, want), behavior: 'smooth' });
    }
    // sound
    const on = v.sound;
    if (this.soundBtn.getAttribute('aria-pressed') !== String(on) || !this.soundBtn.innerHTML) {
      this.soundBtn.setAttribute('aria-pressed', String(on));
      this.soundBtn.innerHTML = `${on ? ICON.soundOn : ICON.soundOff}<span>Sound ${on ? 'on' : 'off'}</span>`;
      this.soundBtn.setAttribute('aria-label', 'Sound');
    }
    this.root.dataset.state = v.id;
  }

  private actButton(a: Act) {
    const b = h('button', { type: 'button', class: `btn${a.kind === 'primary' ? ' primary' : ''}` }) as HTMLButtonElement;
    b.textContent = a.label; if (a.aria) b.setAttribute('aria-label', a.aria);
    if (a.label.startsWith('Next') || a.label === 'Start the tour' || a.label.startsWith('Open')) b.insertAdjacentHTML('beforeend', ' <span aria-hidden="true">→</span>');
    if (a.label === 'Previous part') b.insertAdjacentHTML('afterbegin', '<span aria-hidden="true">←</span> ');
    if (a.hold) {
      // press and hold = hold the strips; a quick press or the keyboard = one activation that runs the whole scan
      b.classList.add('hold'); const part = a.hold;
      b.addEventListener('pointerdown', (e) => { if (e.button !== 0) return; e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch { /* synthetic */ } this.holdDownAt = performance.now(); this.host.dispatch({ v: 'HOLD_START', part }); });
      const up = () => { if (!this.holdDownAt) return; const quick = performance.now() - this.holdDownAt < 250; this.holdDownAt = 0; this.host.dispatch(quick ? { v: 'HOLD_START', part, auto: true } : { v: 'HOLD_END', part }); };
      b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
      b.addEventListener('click', (e) => { if (e.detail === 0) this.host.dispatch({ v: 'HOLD_START', part, auto: true }); });
      b.addEventListener('contextmenu', (e) => e.preventDefault());
    } else if (a.verb) { const verb = a.verb; b.addEventListener('click', () => this.host.dispatch(verb)); }
    return b;
  }

  /** Pointer hint next to the cursor (fine pointers): says what a press on the thing under it will do. */
  hint(x: number, y: number, text: string | null) {
    if (!text || this.over) { this.hintEl.classList.remove('on'); return; }
    if (this.hintEl.textContent !== text) this.hintEl.textContent = text;
    this.hintEl.classList.add('on');
    const w = this.hintEl.offsetWidth; const left = x + 18 + w > innerWidth - 8 ? x - 14 - w : x + 18;
    this.hintEl.style.transform = `translate3d(${Math.round(left)}px, ${Math.round(y + 16)}px, 0)`;
  }

  // ------------------------------------------------------------------ exploded-view callouts
  /** pts: projected part centres (CSS px); axisX / half: the stack's screen axis and half-width; band: free vertical space. */
  callouts(pts: Callout[] | null, axisX: number, half: number, band: { top: number; bottom: number }) {
    const on = !!pts && pts.length > 0;
    if (on !== this.calloutsOn) {
      this.calloutsOn = on; this.callLayer.hidden = !on; this.callLayer.classList.toggle('on', on);
      if (on) this.sizes.clear();
    }
    if (!on || !pts) return;
    const W = innerWidth; const gap = 26;
    const leftEdge = axisX - half - gap, rightEdge = axisX + half + gap;
    const maxL = Math.max(90, leftEdge - 10), maxR = Math.max(90, W - rightEdge - 10);
    // alternate sides down the stack so each column gets every other part and leaders never cross
    const sorted = [...pts].sort((a, b) => a.y - b.y);
    const cols: { L: (Callout & { h: number; w: number; y2: number })[]; R: (Callout & { h: number; w: number; y2: number })[] } = { L: [], R: [] };
    sorted.forEach((p, i) => {
      const side = i % 2 === 0 ? 'L' : 'R';
      const b = this.calls[p.n - 1]; b.style.maxWidth = `${side === 'L' ? maxL : maxR}px`;
      let s = this.sizes.get(p.n * 2 + (side === 'L' ? 0 : 1));
      if (!s) { s = [b.offsetWidth, b.offsetHeight]; this.sizes.set(p.n * 2 + (side === 'L' ? 0 : 1), s); }
      cols[side].push({ ...p, w: s[0], h: s[1], y2: p.y });
    });
    for (const col of [cols.L, cols.R]) {
      for (let i = 0; i < col.length; i++) { const min = i ? col[i - 1].y2 + (col[i - 1].h + col[i].h) / 2 + 4 : band.top + col[i].h / 2; col[i].y2 = Math.max(col[i].y2, min); }
      for (let i = col.length - 1; i >= 0; i--) { const max = i < col.length - 1 ? col[i + 1].y2 - (col[i + 1].h + col[i].h) / 2 - 4 : band.bottom - col[i].h / 2; col[i].y2 = Math.min(col[i].y2, max); }
    }
    const place = (c: Callout & { h: number; w: number; y2: number }, side: 'L' | 'R') => {
      const b = this.calls[c.n - 1];
      const x = side === 'L' ? Math.max(8, leftEdge - c.w) : Math.min(W - 8 - c.w, rightEdge);
      b.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(c.y2 - c.h / 2)}px, 0)`;
      b.classList.toggle('on', this.view?.hover === c.n);
      const ln = this.lines[c.n - 1], dot = this.dots[c.n - 1];
      const lx = side === 'L' ? x + c.w : x;
      ln.setAttribute('x1', String(Math.round(lx))); ln.setAttribute('y1', String(Math.round(c.y2)));
      ln.setAttribute('x2', String(Math.round(c.x))); ln.setAttribute('y2', String(Math.round(c.y)));
      dot.setAttribute('cx', String(Math.round(c.x))); dot.setAttribute('cy', String(Math.round(c.y)));
      ln.classList.toggle('on', this.view?.hover === c.n); dot.classList.toggle('on', this.view?.hover === c.n);
    };
    cols.L.forEach((c) => place(c, 'L')); cols.R.forEach((c) => place(c, 'R'));
  }

  /** Rects of the visible callouts (tests: no overlaps, all on screen). */
  calloutRects() { return this.calls.filter(() => this.calloutsOn).map((b) => { const r = b.getBoundingClientRect(); return { n: +b.dataset.n!, x: r.x, y: r.y, w: r.width, h: r.height }; }); }

  /** Back to the plain page (model failed to load): the form returns to the mirror. */
  destroy() {
    if (this.formHome) this.formHome.parent.insertBefore(this.host.form, this.formHome.next);
    this.host.form.classList.remove('on');
    this.root.remove();
  }
}
