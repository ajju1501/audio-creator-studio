import type { Language, Mood } from '../../types';

/** Notes are semitones above Sa. `down` is used when the melody falls, if it differs. */
export interface Raga { name: string; up: number[]; down?: number[]; rest: number[] }

const RAGAS = {
  mohanam: { name: 'Mohanam', up: [0, 2, 4, 7, 9], rest: [0, 4, 7] },
  hamsadhwani: { name: 'Hamsadhwani', up: [0, 2, 4, 7, 11], rest: [0, 4, 7] },
  shubhapantuvarali: { name: 'Shubhapantuvarali', up: [0, 1, 3, 6, 7, 8, 11], rest: [0, 7, 3] },
  pantuvarali: { name: 'Pantuvarali', up: [0, 1, 4, 6, 7, 8, 11], rest: [0, 7] },
  sivaranjani: { name: 'Sivaranjani', up: [0, 2, 3, 7, 9], rest: [0, 3, 7] },
  madhyamavati: { name: 'Madhyamavati', up: [0, 2, 5, 7, 10], rest: [0, 2, 7] },
  nattai: { name: 'Nattai', up: [0, 3, 4, 5, 7, 10, 11], down: [0, 3, 5, 7, 11], rest: [0, 7] },
  bilahari: { name: 'Bilahari', up: [0, 2, 4, 7, 9], down: [0, 2, 4, 5, 7, 9, 11], rest: [0, 4, 7] },
  yaman: { name: 'Yaman', up: [0, 2, 4, 6, 9, 11], down: [0, 2, 4, 6, 7, 9, 11], rest: [0, 4, 7] },
  khamaj: { name: 'Khamaj', up: [0, 4, 5, 7, 9, 11], down: [0, 2, 4, 5, 7, 9, 10], rest: [0, 4, 7] },
  todi: { name: 'Todi', up: [0, 1, 3, 6, 8, 11], down: [0, 1, 3, 6, 7, 8, 11], rest: [0, 3, 8] },
  marwa: { name: 'Marwa', up: [0, 1, 4, 6, 9, 11], rest: [1, 9, 0] },
  darbari: { name: 'Darbari', up: [0, 2, 3, 5, 7, 8, 10], down: [0, 2, 3, 5, 7, 10], rest: [0, 2, 7] },
  bhairav: { name: 'Bhairav', up: [0, 1, 4, 5, 7, 8, 11], rest: [0, 5, 7] },
  shankara: { name: 'Shankara', up: [0, 4, 7, 9, 11], down: [0, 2, 4, 7, 9, 11], rest: [0, 4, 7] },
  desh: { name: 'Desh', up: [0, 2, 5, 7, 11], down: [0, 2, 4, 5, 7, 9, 10], rest: [0, 2, 7] },
  pahadi: { name: 'Pahadi', up: [0, 2, 4, 7, 9], down: [0, 2, 4, 5, 7, 9, 11], rest: [0, 4, 7] },
  durga: { name: 'Durga', up: [0, 2, 5, 7, 9], rest: [0, 2, 7] },
} satisfies Record<string, Raga>;

const SOUTH: Record<Mood, Raga> = {
  calm: RAGAS.mohanam, playful: RAGAS.hamsadhwani, spooky: RAGAS.shubhapantuvarali, tense: RAGAS.pantuvarali,
  sad: RAGAS.sivaranjani, devotional: RAGAS.madhyamavati, heroic: RAGAS.nattai, happy: RAGAS.bilahari,
};
const NORTH: Record<Mood, Raga> = {
  calm: RAGAS.yaman, playful: RAGAS.khamaj, spooky: RAGAS.todi, tense: RAGAS.marwa,
  sad: RAGAS.darbari, devotional: RAGAS.bhairav, heroic: RAGAS.shankara, happy: RAGAS.desh,
};

export type Pluck = 'veena' | 'sitar' | 'tumbi' | 'ektara' | 'dotara' | 'tanpura';
export type Wind = 'venu' | 'bansuri' | 'nadaswaram' | 'shehnai' | 'harmonium' | 'sarangi';
export type Kit = 'dappu' | 'mridangam' | 'tabla' | 'dhol' | 'dholki' | 'chenda' | 'khol' | 'mardala';

/**
 * Drum cycles: D low and open together, L low, o open, c closed, . rest.
 * 16 steps have beats of 4. 12 steps have beats of 3, which gives folk rhythms their lilt.
 */
export interface Region {
  south: boolean; // oscillating ornaments rather than long slides
  pluck: Pluck; flute: Wind; reed: Wind; kit: Kit; cycle: string;
  pulse?: Pluck; // plays the home note in rhythm
  high?: boolean; // plucked lead sits an octave up
  ragas: Record<Mood, Raga>;
}

export const REGIONS: Record<Language, Region> = {
  'te-IN': { south: true, pluck: 'veena', flute: 'venu', reed: 'nadaswaram', kit: 'dappu', cycle: 'D.oL.oD.ooco', ragas: SOUTH },
  'ta-IN': { south: true, pluck: 'veena', flute: 'venu', reed: 'nadaswaram', kit: 'mridangam', cycle: 'D.oo.cooL.o.c.oo', ragas: SOUTH },
  'kn-IN': { south: true, pluck: 'veena', flute: 'venu', reed: 'nadaswaram', kit: 'mridangam', cycle: 'D..oo.c.L.oo.c.o', ragas: { ...SOUTH, calm: RAGAS.madhyamavati, devotional: RAGAS.mohanam } },
  'ml-IN': { south: true, pluck: 'veena', flute: 'venu', reed: 'nadaswaram', kit: 'chenda', cycle: 'D.oo.oo.L.oo.ooo', ragas: SOUTH },
  'hi-IN': { south: false, pluck: 'sitar', flute: 'bansuri', reed: 'shehnai', kit: 'tabla', cycle: 'D.L.o.c.o.c.L.o.', ragas: NORTH },
  'en-IN': { south: false, pluck: 'sitar', flute: 'bansuri', reed: 'sarangi', kit: 'tabla', cycle: 'D...o.c.L.o.c.o.', ragas: { ...NORTH, calm: RAGAS.mohanam } },
  'mr-IN': { south: false, pluck: 'sitar', flute: 'bansuri', reed: 'harmonium', kit: 'dholki', cycle: 'D.ooc.oLD.oc.ooc', ragas: { ...NORTH, devotional: RAGAS.durga } },
  'gu-IN': { south: false, pluck: 'sitar', flute: 'bansuri', reed: 'shehnai', kit: 'dholki', cycle: 'D..o.cL..o.c', ragas: { ...NORTH, happy: RAGAS.pahadi } },
  'pa-IN': { south: false, pluck: 'tumbi', flute: 'bansuri', reed: 'sarangi', kit: 'dhol', cycle: 'D.oo.oo.DD.o', high: true, ragas: { ...NORTH, happy: RAGAS.pahadi, heroic: RAGAS.pahadi } },
  'bn-IN': { south: false, pluck: 'dotara', flute: 'bansuri', reed: 'harmonium', kit: 'khol', cycle: 'D..o.oL..o.c', pulse: 'ektara', ragas: { ...NORTH, happy: RAGAS.pahadi, playful: RAGAS.pahadi } },
  'od-IN': { south: false, pluck: 'sitar', flute: 'bansuri', reed: 'shehnai', kit: 'mardala', cycle: 'D..oo.c.L.oo.c.o', ragas: { ...NORTH, calm: RAGAS.durga } },
};

export interface MoodPlan {
  bpm: number;
  density: number; // chance of a melody note on a weak step
  drums: 'none' | 'boom' | 'pulse' | 'soft' | 'light' | 'full';
  wind: 'flute' | 'reed' | 'sarangi';
  pad: boolean; // long low notes under everything
  cymbals: boolean;
  low: number; high: number; // melody range above Sa
  loud: number; // dB against the other moods
}

export const MOOD_PLANS: Record<Mood, MoodPlan> = {
  calm: { bpm: 58, density: 0.22, drums: 'none', wind: 'flute', pad: false, cymbals: false, low: -5, high: 12, loud: -1 },
  playful: { bpm: 100, density: 0.5, drums: 'light', wind: 'flute', pad: false, cymbals: false, low: 0, high: 14, loud: 0 },
  spooky: { bpm: 50, density: 0.12, drums: 'boom', wind: 'flute', pad: true, cymbals: false, low: -9, high: 8, loud: -1.5 },
  tense: { bpm: 88, density: 0.4, drums: 'pulse', wind: 'sarangi', pad: true, cymbals: false, low: -9, high: 6, loud: 0 },
  sad: { bpm: 52, density: 0.15, drums: 'none', wind: 'flute', pad: true, cymbals: false, low: -5, high: 10, loud: -1.5 },
  devotional: { bpm: 64, density: 0.28, drums: 'soft', wind: 'reed', pad: true, cymbals: true, low: -5, high: 12, loud: -0.5 },
  heroic: { bpm: 104, density: 0.45, drums: 'full', wind: 'reed', pad: false, cymbals: true, low: -5, high: 12, loud: 1 },
  happy: { bpm: 110, density: 0.5, drums: 'full', wind: 'flute', pad: false, cymbals: true, low: 0, high: 14, loud: 0.5 },
};

export const pitchClass = (n: number) => ((n % 12) + 12) % 12;

/** The next raga note above (dir 1) or below (dir -1), following its rising or falling form. */
export function move(raga: Raga, from: number, dir: 1 | -1): number {
  const scale = dir > 0 ? raga.up : raga.down ?? raga.up;
  let n = from + dir;
  while (!scale.includes(pitchClass(n))) n += dir;
  return n;
}

/** The nearest note on which a phrase may rest. */
export function restNote(raga: Raga, near: number, low: number, high: number): number {
  for (let d = 0; d <= 12; d++) {
    for (const n of [near - d, near + d]) if (n >= low && n <= high && raga.rest.includes(pitchClass(n))) return n;
  }
  return 0;
}
