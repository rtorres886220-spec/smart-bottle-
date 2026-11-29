// FAKE demo telemetry (§7): base values from ui/ / pipeline/oled_ui.py, drifting ±1–2 % on slow noise.
// Real signals used honestly: elapsed time, time away, local hour, pointer speed.
const noise = (t: number, seed: number) =>
  0.5 * Math.sin(t * 0.11 + seed) + 0.3 * Math.sin(t * 0.047 + seed * 2.3) + 0.2 * Math.sin(t * 0.23 + seed * 5.1);

export class Telemetry {
  tempF = 39;          // springs back to 39 after AWAY warming
  awayF = 0;           // added while the tab is hidden (1 °F / 30 s, capped at 72 °F)
  pointerSpeed = 0;    // px/s, smoothed

  values(t: number) {
    const k = (seed: number, amp: number) => 1 + amp * noise(t, seed);
    const temp = Math.round(this.tempF + this.awayF);
    return {
      temp,
      kj: (-14.2 * k(1, 0.015)).toFixed(1),
      na: Math.round(1140 * k(2, 0.012)),
      gut: Math.round(78 * k(3, 0.015)),
      goal: Math.round(45 * k(4, 0.01)),
      cns: 96, hrv: 74, spo2: 98,
      protein: 34, leu: '3.2',
    };
  }
}

export const fmtInt = (n: number) => n.toLocaleString('en-US');
