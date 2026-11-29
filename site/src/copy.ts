// Every string the WebGL experience can show lives here, so the ≤ 300-word budget (SITE_PROMPT §2.4)
// is checked in one place (tests/site.js counts it). All telemetry is FAKE demo data (STATUS: FAKE).
// No capacity figure anywhere until the owner decides §17.4.

export const BRAND = 'SMART BOTTLE'; // placeholder name (§17.3)

export type ChapterId = 'home' | 'grip' | 'sweat' | 'pour' | 'anatomy' | 'inside' | 'pair' | 'off';

export interface ChapterCopy { id: ChapterId; name: string; hint: string; title: string; }

/** Dial order = octagon facet order (§4). */
export const CHAPTERS: ChapterCopy[] = [
  { id: 'home', name: 'HOME', hint: 'TWIST TO EXPLORE', title: 'Home' },
  { id: 'grip', name: 'GRIP', hint: 'HOLD BOTH STRIPS', title: 'Grip' },
  { id: 'sweat', name: 'SWEAT', hint: 'PRESS THE THUMB PAD', title: 'Sweat' },
  { id: 'pour', name: 'POUR', hint: 'FILL IT, READ IT', title: 'Pour' },
  { id: 'anatomy', name: 'ANATOMY', hint: '21 PARTS, APART', title: 'Anatomy' },
  { id: 'inside', name: 'INSIDE', hint: 'DIVE IN', title: 'Inside' },
  { id: 'pair', name: 'PAIR', hint: 'JOIN THE WAITLIST', title: 'Pair' },
  { id: 'off', name: 'OFF', hint: 'POWER DOWN', title: 'Off' },
];

/** Part labels: GLB names + one line of function from the cad/SmartBottle.scad section comments. */
export const PARTS: Record<number, [string, string]> = {
  1: ['DOCK', 'Charging dock'],
  2: ['LSR BASE', 'Overmolded silicone bumper'],
  3: ['QI2 COIL', 'Wireless charging, NFC ring'],
  4: ['SPECTROMETER', 'Internal liquid spectrometer'],
  5: ['OUTER SHELL', 'Hollow faceted chassis'],
  6: ['BIA STRIPS', 'Exterior electrode strips'],
  7: ['SWEAT PAD', 'Thumb sweat sensor pad'],
  8: ['INNER VESSEL', 'Single-wall vessel'],
  9: ['NECK RING', 'Steel neck ring'],
  10: ['SEAL COLLAR', 'Collar, visual threads'],
  11: ['O-RING', 'Collar seal'],
  12: ['SENSOR LENS', 'Lid optical sensor'],
  13: ['LID PCB', 'Lid electronics'],
  14: ['LID BODY', 'Lid housing'],
  15: ['FLIP BUTTON', 'Front latch'],
  16: ['BUTTON ACCENT', 'Latch accent'],
  17: ['LID LIGHT RING', 'Light blade'],
  18: ['DISPLAY MODULE', 'AMOLED cap screen'],
  19: ['DISPLAY GLASS', 'Cover glass'],
  20: ['DISPLAY LIGHT RING', 'Upper light blade'],
  21: ['KNURL RING', 'Twist ring'],
};

export const LIQUIDS = {
  water: { name: 'WATER', key: '1', color: 0x9fe8ff, alpha: 0.35 },
  electrolyte: { name: 'ELECTROLYTE', key: '2', color: 0x00e5ff, alpha: 0.45 },
  protein: { name: 'PROTEIN', key: '3', color: 0xe8d9c4, alpha: 0.85 },
} as const;
export type LiquidId = keyof typeof LIQUIDS;

/** Three lines floating in the liquid (C5 INSIDE). */
export const INSIDE_LINES = ['A SPECTROMETER READS WHAT YOU POUR', 'SENSORS IN THE LID AND GRIP', 'CONCEPT · NOT A MEDICAL DEVICE'];

export const FIXED = {
  demo: 'DEMO DATA',
  concept: 'CONCEPT · DEMO DATA',
  enter: 'PRESS ● TO OPEN',
  back: 'ESC ← BACK',
  twist: 'TWIST ↻',
  hold: 'HOLD STEADY',
  hydrate: 'HYDRATE?',
  lost: 'SIGNAL LOST — TAP TO RECONNECT',
  empty: 'NOTHING HERE',
  paired: 'PAIRED',
};
