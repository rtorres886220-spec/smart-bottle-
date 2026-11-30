// Every string the WebGL experience can show lives here, so the ≤ 300-word budget (SITE_PROMPT §2.4)
// is checked in one place (tests/site.js counts it). All telemetry is FAKE demo data (STATUS: FAKE).
// No capacity figure anywhere until the owner decides §17.4.

export const BRAND = 'HYGIEIA'; // owner decision 2026-11-30 (§17.3); trademark not cleared (STATUS)

export type ChapterId = 'home' | 'grip' | 'sweat' | 'pour' | 'anatomy' | 'inside' | 'pair' | 'off';

export interface ChapterCopy { id: ChapterId; name: string; hint: string; title: string; }

/** Dial order = octagon facet order (§4). */
export const CHAPTERS: ChapterCopy[] = [
  // hints reuse each chapter's own screen strings, so the preview adds no new copy.
  // `title` is the plain name on the chapter bar and in the tab title (clarity pass: PARTS, WAITLIST, POWER OFF).
  { id: 'home', name: 'HOME', hint: 'TWIST ↻', title: 'Home' },
  { id: 'grip', name: 'GRIP', hint: 'BOTH STRIPS', title: 'Grip' },
  { id: 'sweat', name: 'SWEAT', hint: 'THUMB PAD', title: 'Sweat' },
  { id: 'pour', name: 'POUR', hint: 'FILL ME', title: 'Pour' },
  { id: 'anatomy', name: 'PARTS', hint: '21 PARTS', title: 'Parts' },
  { id: 'inside', name: 'INSIDE', hint: 'DIVE IN', title: 'Inside' },
  { id: 'pair', name: 'WAITLIST', hint: 'ONE EMAIL AT LAUNCH', title: 'Waitlist' },
  { id: 'off', name: 'OFF', hint: 'POWER DOWN', title: 'Power off' },
];

/** One line per chapter for the guide bar (the visible "what is this / what do I do" layer). */
export const BLURB: Record<ChapterId, string> = {
  home: 'live readings on the cap screen',
  grip: 'read your grip through the two sensor strips',
  sweat: 'read sweat sodium through the thumb pad',
  pour: 'fill the bottle and watch the base read the liquid',
  anatomy: 'the exploded view, all 21 parts labelled',
  inside: 'sink through the neck into the liquid',
  pair: 'join the launch waitlist',
  off: 'turn the bottle off',
};

/** Part labels: GLB names + one line of function from the cad/SmartBottle.scad section comments. */
export const PARTS: Record<number, [string, string]> = {
  1: ['DOCK', 'Charging dock'],
  2: ['LSR BASE', 'Silicone bumper'],
  3: ['QI2 COIL', 'Wireless charging'],
  4: ['SPECTROMETER', 'Reads the liquid'],
  5: ['OUTER SHELL', 'Faceted chassis'],
  6: ['BIA STRIPS', 'Electrode strips'],
  7: ['SWEAT PAD', 'Thumb sensor'],
  8: ['INNER VESSEL', 'Single-wall vessel'],
  9: ['NECK RING', 'Steel ring'],
  10: ['SEAL COLLAR', 'Visual threads'],
  11: ['O-RING', 'Collar seal'],
  12: ['SENSOR LENS', 'Optical sensor'],
  13: ['LID PCB', 'Lid electronics'],
  14: ['LID BODY', 'Lid housing'],
  15: ['FLIP BUTTON', 'Front latch'],
  16: ['BUTTON ACCENT', 'Latch accent'],
  17: ['LID LIGHT RING', 'Light blade'],
  18: ['DISPLAY MODULE', 'AMOLED screen'],
  19: ['DISPLAY GLASS', 'Cover glass'],
  20: ['DISPLAY LIGHT RING', 'Upper blade'],
  21: ['KNURL RING', 'Twist ring'],
};

export const LIQUIDS = {
  water: { name: 'WATER', key: '1', color: 0x9fe8ff, alpha: 0.35 },
  electrolyte: { name: 'ELECTROLYTE', key: '2', color: 0x00e5ff, alpha: 0.45 },
  protein: { name: 'PROTEIN', key: '3', color: 0xe8d9c4, alpha: 0.85 },
} as const;
export type LiquidId = keyof typeof LIQUIDS;

/** Three lines floating in the liquid (C5 INSIDE). */
export const INSIDE_LINES = ['THE BASE READS THE LIQUID', 'SENSORS IN LID AND GRIP', 'CONCEPT · NOT A MEDICAL DEVICE'];

export const FIXED = {
  demo: 'DEMO DATA',
  concept: 'CONCEPT · DEMO DATA',
  enter: 'PRESS ● TO OPEN',
  back: 'ESC ← BACK',
  twist: 'TWIST ↻',
  hold: 'HOLD STEADY',
  hydrate: 'HYDRATE?',
  surface: 'ESC TO SURFACE',
  lost: 'SIGNAL LOST — TAP TO RECONNECT',
  empty: 'NOTHING HERE',
  paired: 'PAIRED',
};
