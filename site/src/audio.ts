// Opt-in sound (SITE_PROMPT §13): generated in Web Audio, no files, off by default, never autoplays.
// Master gain 0.125 = −18 dBFS.
export class Sound {
  on = false;
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private humGain: GainNode | null = null;
  private humWanted = true;

  toggle() {
    this.on = !this.on;
    if (this.on && !this.ctx) this.init();
    if (this.ctx) { if (this.on) void this.ctx.resume(); this.master!.gain.setTargetAtTime(this.on ? 0.125 : 0, this.ctx.currentTime, 0.05); }
    this.hum(this.humWanted);
  }

  private init() {
    const Ctx = window.AudioContext || (window as any).webkitAudioContext; if (!Ctx) return;
    this.ctx = new Ctx(); this.master = this.ctx.createGain(); this.master.gain.value = 0; this.master.connect(this.ctx.destination);
    const o = this.ctx.createOscillator(); o.type = 'sine'; o.frequency.value = 110;
    const o2 = this.ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = 220.6;
    this.humGain = this.ctx.createGain(); this.humGain.gain.value = 0;
    const g2 = this.ctx.createGain(); g2.gain.value = 0.3; o2.connect(g2).connect(this.humGain);
    o.connect(this.humGain).connect(this.master); o.start(); o2.start();
  }

  private noise(dur: number) {
    const c = this.ctx!; const b = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate); const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const s = c.createBufferSource(); s.buffer = b; return s;
  }

  tick() {
    if (!this.on || !this.ctx) return;
    const c = this.ctx, t = c.currentTime; const s = this.noise(0.03);
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 3200; f.Q.value = 6;
    const g = c.createGain(); g.gain.setValueAtTime(0.9, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.03);
    s.connect(f).connect(g).connect(this.master!); s.start(t);
  }

  thunk() {
    if (!this.on || !this.ctx) return;
    const c = this.ctx, t = c.currentTime; const o = c.createOscillator(); o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(48, t + 0.18);
    const g = c.createGain(); g.gain.setValueAtTime(0.8, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    o.connect(g).connect(this.master!); o.start(t); o.stop(t + 0.25);
  }

  pour() {
    if (!this.on || !this.ctx) return;
    const c = this.ctx, t = c.currentTime; const s = this.noise(1.3);
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(900, t); f.frequency.linearRampToValueAtTime(2400, t + 1.2);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.35, t + 0.1); g.gain.exponentialRampToValueAtTime(0.001, t + 1.3);
    s.connect(f).connect(g).connect(this.master!); s.start(t);
  }

  hum(on: boolean) {
    this.humWanted = on;
    if (this.humGain && this.ctx) this.humGain.gain.setTargetAtTime(on && this.on ? 0.05 : 0, this.ctx.currentTime, 0.3);
  }
}
