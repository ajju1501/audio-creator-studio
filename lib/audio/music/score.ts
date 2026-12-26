import type { Language, Mood } from '../../types';
import type { Rng } from '../rng';
import { freeWindows, mergeSpans, type Span } from '../timeline';
import { MOOD_PLANS, REGIONS, move, pitchClass, restNote, type Pluck, type Raga, type Wind } from './theory';

export interface PluckNote { at: number; length: number; instrument: Pluck; note: number; level: number; slideFrom?: number; shake?: boolean }
export interface WindNote { at: number; length: number; note: number; shake?: boolean }
export interface WindPhrase { instrument: Wind; level: number; notes: WindNote[]; slow?: boolean }
export type Stroke = 'low' | 'open' | 'closed' | 'cymbal';
export interface Hit { at: number; stroke: Stroke; level: number }
export interface Score { plucks: PluckNote[]; winds: WindPhrase[]; hits: Hit[] }

interface MotifNote { step: number; steps: number; note: number }

function walk(rng: Rng, raga: Raga, from: number, low: number, high: number): number {
  const roll = rng();
  if (roll < 0.12) return from;
  let dir: 1 | -1 = rng() < 0.5 ? 1 : -1;
  if (from >= high - 2) dir = -1;
  if (from <= low + 2) dir = 1;
  let n = move(raga, from, dir);
  if (roll > 0.82) n = move(raga, n, dir);
  return Math.min(high, Math.max(low, n)) === n ? n : from;
}

/** One cycle of melody. It starts on the first beat and ends on a resting note. */
export function makeMotif(rng: Rng, raga: Raga, steps: number, beat: number, density: number, low: number, high: number, from: number): MotifNote[] {
  const onsets = [0];
  for (let s = 1; s < steps - 1; s++) if (rng() < (s % beat === 0 ? Math.min(0.95, density + 0.4) : density)) onsets.push(s);
  let note = restNote(raga, from, low, high);
  return onsets.map((step, i) => {
    if (i) note = walk(rng, raga, note, low, high);
    if (i === onsets.length - 1) note = restNote(raga, note, low, high);
    return { step, steps: (onsets[i + 1] ?? steps) - step, note };
  });
}

/** Keeps the opening of a motif and finds a new way home. */
function vary(rng: Rng, raga: Raga, motif: MotifNote[], low: number, high: number): MotifNote[] {
  const keep = Math.ceil(motif.length / 2);
  let note = motif[keep - 1].note;
  return motif.map((m, i) => {
    if (i < keep) return m;
    note = walk(rng, raga, note, low, high);
    if (i === motif.length - 1) note = restNote(raga, note, low, high);
    return { ...m, note };
  });
}

/** Writes the music for one scene. Notes thin out while someone speaks and answer in the pauses. */
export function compose(mood: Mood, language: Language, scene: Span, allSpeech: Span[], rng: Rng): Score {
  const plan = MOOD_PLANS[mood];
  const region = REGIONS[language];
  const raga = region.ragas[mood];
  const score: Score = { plucks: [], winds: [], hits: [] };
  const { start, end } = scene;
  const speech = mergeSpans(allSpeech.filter((s) => s.end > start && s.start < end), 0.6);
  const talking = (t: number) => speech.some((s) => t > s.start - 0.2 && t < s.end);

  const cycle = region.cycle;
  const steps = cycle.length;
  const beat = steps === 16 ? 4 : 3;
  const step = 60 / (plan.bpm * (0.97 + rng() * 0.06)) / beat;
  const bar = steps * step;
  const lift = region.high ? 12 : 0;
  const human = () => (rng() - 0.5) * 0.012;

  // Tanpura: Pa (or Ma, or Ni) then Sa, Sa, low Sa, for the whole scene.
  const has = (n: number) => raga.up.includes(n) || raga.down?.includes(n);
  const fifth = has(7) ? -5 : has(5) ? -7 : -1;
  const drone = [fifth, 0, 0, -12];
  const droneStep = 1.05 + rng() * 0.2;
  for (let t = start, i = 0; t < end; t += droneStep, i++) {
    score.plucks.push({ at: t + human(), length: 4.5, instrument: 'tanpura', note: drone[i % 4], level: 0.3 });
  }

  // Low held notes, changing slowly.
  if (plan.pad) {
    const instrument: Wind = mood === 'devotional' ? 'harmonium' : 'sarangi';
    const second = has(1) && (mood === 'spooky' || mood === 'tense') ? 1 : 0;
    for (let t = start, i = 0; t < end - 1; t += bar, i++) {
      const length = Math.min(bar + 0.8, end - t);
      score.winds.push({ instrument, level: 0.2, slow: true, notes: [{ at: t, length, note: -12 + (i % 4 === 3 ? second : 0) }] });
    }
  }

  // Plucked lead: A, A varied, B, A varied. Repetition is what makes it a tune.
  const [low, high] = [plan.low, plan.high];
  const a = makeMotif(rng, raga, steps, beat, plan.density, low, high, 0);
  let b = makeMotif(rng, raga, steps, beat, plan.density, low, high, 7);
  let previous: number | undefined;
  for (let t = start, n = 0; t < end - 0.5; t += bar, n++) {
    const part = n % 4;
    if (part === 0 && n) b = vary(rng, raga, b, low, high);
    const motif = part === 0 ? a : part === 2 ? b : vary(rng, raga, a, low, high);
    for (const m of motif) {
      const at = t + m.step * step;
      if (at > end - 0.4) break;
      const quiet = talking(at);
      if (quiet && m.step % beat !== 0) continue; // under words, keep only the beats
      const note = quiet && !lift && m.note > 7 ? m.note - 12 : m.note;
      const long = m.steps * step > 0.45;
      score.plucks.push({
        at: at + human(), length: Math.max(0.5, m.steps * step + 0.6), instrument: region.pluck, note: note + lift,
        level: (quiet ? 0.42 : 0.62) * (m.step === 0 ? 1.1 : 0.85 + rng() * 0.2),
        slideFrom: !region.south && long && previous !== undefined && Math.abs(previous - note) <= 4 && rng() < 0.5 ? previous + lift : undefined,
        shake: region.south && long && !raga.rest.slice(0, 1).includes(pitchClass(note)) && rng() < 0.6,
      });
      previous = note;
    }
    if (region.pulse) {
      for (let s = 0; s < steps; s += beat) {
        const at = t + s * step;
        if (at < end - 0.4) score.plucks.push({ at: at + human(), length: 0.8, instrument: region.pulse, note: s % (beat * 2) ? 0 : -12, level: talking(at) ? 0.22 : 0.34 });
      }
    }
  }

  // Flute or reed: a phrase in every real pause, which stops before the next words.
  const lead: Wind = plan.wind === 'flute' ? region.flute : plan.wind === 'reed' ? region.reed : 'sarangi';
  const isFlute = lead === 'venu' || lead === 'bansuri';
  const windLow = isFlute ? 7 : 0;
  const windHigh = isFlute ? 21 : 14;
  const held = Math.max(2, Math.round(0.42 / step)); // steps per wind note
  const phrase = (from: number, until: number, level: number, stretch: number) => {
    const notes: WindNote[] = [];
    let note = restNote(raga, isFlute ? 14 : 7, windLow, windHigh);
    let at = start + Math.ceil((from - start) / step) * step;
    while (at < until - 0.3) {
      let length = held * stretch * (rng() < 0.3 ? 2 : 1) * step;
      const last = at + length * 1.7 > until;
      if (last) { length = until - at; note = restNote(raga, note, windLow, windHigh); }
      notes.push({ at, length, note, shake: length > 0.5 && (region.south ? rng() < 0.6 : rng() < 0.2) });
      at += length;
      note = walk(rng, raga, note, windLow, windHigh);
    }
    if (notes.length) score.winds.push({ instrument: lead, level: isFlute ? level : level * 0.75, notes });
  };
  for (const w of freeWindows(speech, start, end, 1.3)) {
    phrase(w.start + 0.2, Math.min(w.end - 0.3, w.start + 5.5), 0.5, mood === 'sad' || mood === 'spooky' || mood === 'calm' ? 2 : 1);
  }
  // A soft long line now and then under long talk, so the scene keeps breathing.
  for (let t = start + bar * 2.5; t < end - bar; t += bar * 4) {
    if (talking(t) && talking(t + bar * 0.8)) phrase(t, t + bar * 0.8, 0.18, 3);
  }

  // Drums.
  for (let t = start, n = 0; plan.drums !== 'none' && t < end - 0.6; t += bar, n++) {
    for (let s = 0; s < steps; s++) {
      const at = t + s * step;
      if (at > end - 0.6) break;
      const quiet = talking(at);
      const strong = s % beat === 0;
      const hit = (stroke: Stroke, level: number) => score.hits.push({ at: at + human() * 0.6, stroke, level: level * (quiet ? 0.6 : 1) * (0.88 + rng() * 0.24) });
      if (plan.cymbals && s % (beat * 2) === 0) hit('cymbal', mood === 'devotional' ? 0.16 : 0.1);
      if (plan.drums === 'boom') { if (s === 0 && n % 2 === 0) hit('low', 0.6); if (s === beat && n % 4 === 2) hit('low', 0.3); continue; }
      if (plan.drums === 'pulse') { if (s === 0 || s === beat * 2) hit('low', 0.55); else if (strong || (!quiet && s % 2 === 0)) hit('closed', 0.22); continue; }
      const c = cycle[s];
      if (c === '.') continue;
      const thin = plan.drums === 'soft' ? !strong : plan.drums === 'light' ? c === 'c' : false;
      if (thin || (quiet && (c === 'c' || (!strong && plan.drums !== 'full')))) continue;
      const force = plan.drums === 'full' ? 0.6 : plan.drums === 'light' ? 0.42 : 0.3;
      if (c === 'D' || c === 'L') hit('low', force);
      if (c === 'D' || c === 'o') hit('open', force * (strong ? 0.8 : 0.55));
      if (c === 'c') hit('closed', force * 0.45);
    }
    // A short roll at the end of every fourth cycle, only when nobody speaks.
    if ((plan.drums === 'full' || plan.drums === 'light') && n % 4 === 3) {
      for (let i = 0; i < 4; i++) {
        const at = t + bar - (4 - i) * step * 0.5;
        if (at < end - 0.6 && !talking(at) && !talking(at + 0.3)) score.hits.push({ at, stroke: 'open', level: 0.2 + i * 0.07 });
      }
    }
  }
  return score;
}
