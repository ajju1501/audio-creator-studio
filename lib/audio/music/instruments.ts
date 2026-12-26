import type { Samples } from '../dsp';
import { makeRng, type Rng } from '../rng';
import type { Stroke, WindPhrase } from './score';
import type { Kit, Pluck, Wind } from './theory';

const TAU = Math.PI * 2;
export const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

function scaleTo(data: Samples, peak: number): Samples {
  let max = 1e-9;
  for (const v of data) max = Math.max(max, Math.abs(v));
  for (let i = 0; i < data.length; i++) data[i] *= peak / max;
  return data;
}

/** Fades the last few milliseconds so a cut note never clicks. */
function fadeEnd(data: Samples, rate: number, seconds: number): Samples {
  const n = Math.min(data.length, Math.round(rate * seconds));
  for (let i = 0; i < n; i++) data[data.length - 1 - i] *= i / n;
  return data;
}

// ---- Plucked strings: a sum of decaying string modes.
interface StringTone {
  pick: number; // where the string is plucked, as a part of its length
  slope: number; // how fast high modes weaken
  modes: number;
  ring: number; // seconds until the first mode falls 60 dB
  damp: number; // how much faster high modes die
  buzz: number; // jawari: the curved bridge that makes a cluster of overtones sweep down
  attack: number;
  body: number; // resonance of the wooden body in Hz
}
const STRINGS: Record<Pluck, StringTone> = {
  veena: { pick: 0.17, slope: 1.15, modes: 26, ring: 3.6, damp: 0.1, buzz: 0.7, attack: 0.003, body: 260 },
  sitar: { pick: 0.09, slope: 0.95, modes: 34, ring: 2.8, damp: 0.07, buzz: 1.7, attack: 0.002, body: 420 },
  tumbi: { pick: 0.12, slope: 0.8, modes: 20, ring: 0.65, damp: 0.08, buzz: 0.3, attack: 0.0015, body: 700 },
  ektara: { pick: 0.28, slope: 1, modes: 18, ring: 0.9, damp: 0.16, buzz: 0.5, attack: 0.002, body: 330 },
  dotara: { pick: 0.14, slope: 1, modes: 24, ring: 1.3, damp: 0.12, buzz: 0.15, attack: 0.002, body: 380 },
  tanpura: { pick: 0.3, slope: 0.9, modes: 34, ring: 7, damp: 0.05, buzz: 2.4, attack: 0.03, body: 200 },
};

export function pluckNote(instrument: Pluck, freq: number, seconds: number, rate: number): Samples {
  const tone = STRINGS[instrument];
  const length = Math.round(seconds * rate);
  const out: Samples = new Float32Array(length);
  const block = 64;
  for (let n = 1; n <= tone.modes; n++) {
    const f = freq * n * Math.sqrt(1 + 0.00006 * n * n); // stiff strings run slightly sharp
    if (f > 9000) break;
    const near = Math.log2(f / tone.body);
    const amp = (Math.sin(Math.PI * n * tone.pick) / n ** tone.slope) * (1 + 0.8 * Math.exp(-near * near * 3));
    const decay = Math.log(1000) / (tone.ring / (1 + tone.damp * (n - 1)));
    // A decaying sine from a two-term recursion, which is cheap and exact.
    const w = (TAU * f) / rate;
    const r = Math.exp(-decay / rate);
    const [c1, c2] = [2 * r * Math.cos(w), r * r];
    let y1 = 0;
    let y2 = -Math.sin(w) / r;
    const buzzAt = (t: number) => {
      const centre = 3 + 13 * Math.exp(-t / (tone.ring * 0.22));
      const d = Math.log2(n / centre) * 1.7;
      return 1 + tone.buzz * Math.min(1, t / 0.05) * Math.exp(-d * d) * Math.min(3, n ** 0.5);
    };
    let g = buzzAt(0);
    for (let i = 0; i < length; i += block) {
      const next = buzzAt((i + block) / rate);
      const step = (next - g) / block;
      for (let j = i; j < Math.min(length, i + block); j++) {
        const y = c1 * y1 - c2 * y2;
        out[j] += amp * g * y1;
        y2 = y1; y1 = y;
        g += step;
      }
      g = next;
    }
  }
  const rng = makeRng(Math.round(freq * 100));
  const attack = Math.max(1, Math.round(tone.attack * rate));
  for (let i = 0; i < attack; i++) out[i] *= i / attack;
  scaleTo(out, 0.8);
  if (instrument !== 'tanpura') { // the small knock of the finger or plectrum
    let lp = 0;
    for (let i = 0; i < rate * 0.012 && i < length; i++) { lp += 0.25 * (rng() * 2 - 1 - lp); out[i] += lp * 0.22 * Math.exp((-i / rate) * 400); }
  }
  return fadeEnd(out, rate, 0.08);
}

// ---- Winds and bowed strings: a wavetable with a continuous pitch line.
interface WindTone { soft: number[]; bright: number[]; breath: number; attack: number; release: number; vibrato: number }
const reedShape = (formant: number, width: number, slope: number) =>
  Array.from({ length: 16 }, (_, i) => (i + 1) ** -slope * (0.35 + Math.exp(-(((i + 1 - formant) / width) ** 2))));
const FLUTE: WindTone = { soft: [1, 0.12, 0.04, 0.01], bright: [1, 0.38, 0.2, 0.07, 0.04, 0.02], breath: 0.16, attack: 0.07, release: 0.12, vibrato: 0.16 };
const WINDS: Record<Wind, WindTone> = {
  venu: FLUTE,
  bansuri: { ...FLUTE, bright: [1, 0.28, 0.12, 0.05, 0.02], breath: 0.2, attack: 0.09 },
  nadaswaram: { soft: reedShape(3, 2.5, 0.7), bright: reedShape(4, 3.5, 0.45), breath: 0.03, attack: 0.04, release: 0.08, vibrato: 0.18 },
  shehnai: { soft: reedShape(2.5, 2, 0.8), bright: reedShape(3.5, 3, 0.55), breath: 0.035, attack: 0.045, release: 0.09, vibrato: 0.2 },
  harmonium: { soft: reedShape(2, 3, 0.9), bright: reedShape(2, 4, 0.8), breath: 0.01, attack: 0.08, release: 0.14, vibrato: 0 },
  sarangi: { soft: reedShape(2, 3, 1.1), bright: reedShape(3, 4, 0.9), breath: 0.04, attack: 0.11, release: 0.18, vibrato: 0.22 },
};
const TABLE = 2048;
const tables = new Map<string, Float32Array>();
function table(key: string, amps: number[], harmonics: number): Float32Array {
  const id = `${key}/${harmonics}`;
  let out = tables.get(id);
  if (!out) {
    out = new Float32Array(TABLE + 1);
    const total = amps.reduce((a, b) => a + b * b, 0) ** 0.5;
    for (let n = 1; n <= Math.min(harmonics, amps.length); n++) {
      for (let i = 0; i <= TABLE; i++) out[i] += (amps[n - 1] / total) * Math.sin((TAU * n * i) / TABLE + n * n * 0.7);
    }
    tables.set(id, out);
  }
  return out;
}

/** Renders one phrase. Time 0 of the result is the start of its first note. */
export function windPhrase(phrase: WindPhrase, sa: number, rate: number, rng: Rng): Samples {
  const tone = WINDS[phrase.instrument];
  const { notes } = phrase;
  const origin = notes[0].at;
  const last = notes[notes.length - 1];
  const total = last.at + last.length - origin;
  const attack = phrase.slow ? Math.min(1.2, total * 0.35) : tone.attack;
  const release = phrase.slow ? Math.min(1.2, total * 0.35) : tone.release;
  const length = Math.round((total + 0.02) * rate);
  const out: Samples = new Float32Array(length);
  const top = hz(sa + Math.max(...notes.map((n) => n.note)) + 1);
  const harmonics = Math.max(1, Math.floor(8000 / top));
  const soft = table(`${phrase.instrument}-soft`, tone.soft, harmonics);
  const bright = table(`${phrase.instrument}-bright`, tone.bright, harmonics);
  const block = 32;
  let index = 0;
  let pitch = notes[0].note - (phrase.slow ? 0 : 0.6); // scoop into the first note
  let [phase, amp, band, low] = [rng(), 0, 0, 0];
  const drift = rng() * TAU;
  for (let i = 0; i < length; i += block) {
    const t = i / rate;
    while (index < notes.length - 1 && notes[index + 1].at - origin <= t) index++;
    const n = notes[index];
    const into = t - (n.at - origin);
    pitch += (n.note - pitch) * (1 - Math.exp(-block / rate / 0.028));
    const settle = Math.min(1, Math.max(0, (into - 0.18) / 0.3));
    let bend = Math.sin(TAU * 5.1 * t + drift) * tone.vibrato * settle * (n.shake ? 0 : 1);
    if (n.shake) bend = 0.45 * settle * (1 - Math.cos(TAU * 4.3 * Math.max(0, into - 0.18))) * Math.min(1, Math.max(0, (n.length - into) / 0.2));
    const f = hz(sa + pitch + (phrase.slow ? 0 : bend) + 0.03 * Math.sin(t * 1.7 + drift));
    const swell = 0.82 + 0.18 * Math.sin(Math.PI * Math.min(1, into / n.length));
    const tongue = index && !phrase.slow ? 1 - 0.35 * Math.exp(-into / 0.03) : 1;
    const end = Math.min(1, Math.max(0, (total - t) / release));
    const target = Math.min(1, t / attack) * end * swell * tongue;
    const ampStep = (target - amp) / block;
    const inc = (f / rate) * TABLE;
    const cut = 2 * Math.sin((Math.PI * Math.min(5000, f * 2.2)) / rate);
    for (let j = i; j < Math.min(length, i + block); j++) {
      amp += ampStep;
      const p = Math.floor(phase);
      const x = phase - p;
      const s = soft[p] + (soft[p + 1] - soft[p]) * x;
      const b = bright[p] + (bright[p + 1] - bright[p]) * x;
      const noise = rng() * 2 - 1;
      low += cut * band;
      band += cut * (noise - low - 0.7 * band);
      out[j] = amp * (s + (b - s) * amp * 0.8 + band * tone.breath * (0.5 + 0.8 * Math.exp(-into * 12)));
      phase += inc;
      while (phase >= TABLE) phase -= TABLE;
    }
  }
  return fadeEnd(out, rate, 0.01);
}

// ---- Drums: tuned skins as a few decaying modes plus a stick or finger noise.
interface Skin { freq: number; bend?: number; modes: [ratio: number, level: number, ring: number][]; noise: [level: number, tone: number, ring: number] }
/** The loaded skins of tabla and mridangam ring in whole-number ratios, unlike plain skins. */
const TUNED = (ring: number): Skin['modes'] => [[1, 0.5, ring * 0.7], [2, 1, ring], [3, 0.55, ring * 0.8], [4, 0.3, ring * 0.5], [5, 0.16, ring * 0.35]];
const PLAIN = (ring: number): Skin['modes'] => [[1, 1, ring], [1.59, 0.6, ring * 0.65], [2.14, 0.42, ring * 0.5], [2.65, 0.28, ring * 0.4], [3.16, 0.16, ring * 0.3]];
const BASS = (ring: number): Skin['modes'] => [[1, 1, ring], [1.6, 0.3, ring * 0.45], [2.2, 0.12, ring * 0.3]];

function kitSkin(kit: Kit, stroke: Exclude<Stroke, 'cymbal'>, sa: number): Skin {
  const home = hz(sa); // tuned drums follow the episode's Sa
  const kits: Record<Kit, Record<Exclude<Stroke, 'cymbal'>, Skin>> = {
    tabla: {
      low: { freq: 88, bend: 0.82, modes: BASS(0.7), noise: [0.12, 900, 0.03] },
      open: { freq: home, modes: TUNED(0.55), noise: [0.3, 4500, 0.02] },
      closed: { freq: home * 1.5, modes: PLAIN(0.06), noise: [0.6, 2600, 0.035] },
    },
    mridangam: {
      low: { freq: 78, bend: 1.12, modes: BASS(0.5), noise: [0.15, 700, 0.03] },
      open: { freq: home, modes: TUNED(0.38), noise: [0.35, 4000, 0.02] },
      closed: { freq: home * 1.3, modes: PLAIN(0.06), noise: [0.6, 2000, 0.04] },
    },
    dappu: {
      low: { freq: 112, bend: 1.15, modes: PLAIN(0.34), noise: [0.4, 1800, 0.05] },
      open: { freq: 235, bend: 1.06, modes: PLAIN(0.16), noise: [0.6, 4200, 0.04] },
      closed: { freq: 340, modes: PLAIN(0.05), noise: [0.8, 5200, 0.025] },
    },
    dhol: {
      low: { freq: 68, bend: 1.35, modes: BASS(0.5), noise: [0.3, 1100, 0.04] },
      open: { freq: 310, modes: PLAIN(0.12), noise: [0.7, 5200, 0.045] },
      closed: { freq: 380, modes: PLAIN(0.05), noise: [0.8, 5600, 0.025] },
    },
    dholki: {
      low: { freq: 92, bend: 0.85, modes: BASS(0.45), noise: [0.18, 1000, 0.03] },
      open: { freq: home * 1.5, modes: TUNED(0.22), noise: [0.45, 4600, 0.025] },
      closed: { freq: home * 2, modes: PLAIN(0.05), noise: [0.7, 3600, 0.03] },
    },
    chenda: {
      low: { freq: 150, bend: 1.1, modes: PLAIN(0.2), noise: [0.5, 2600, 0.04] },
      open: { freq: 390, modes: PLAIN(0.1), noise: [0.7, 5000, 0.03] },
      closed: { freq: 430, modes: PLAIN(0.05), noise: [0.7, 5000, 0.02] },
    },
    khol: {
      low: { freq: 84, bend: 0.8, modes: BASS(0.6), noise: [0.12, 900, 0.03] },
      open: { freq: home * 2, modes: TUNED(0.2), noise: [0.4, 5000, 0.02] },
      closed: { freq: home * 2, modes: PLAIN(0.05), noise: [0.6, 3200, 0.03] },
    },
    mardala: {
      low: { freq: 80, bend: 1.1, modes: BASS(0.5), noise: [0.18, 900, 0.03] },
      open: { freq: home * 1.5, modes: TUNED(0.3), noise: [0.35, 4000, 0.025] },
      closed: { freq: home * 1.5, modes: PLAIN(0.06), noise: [0.6, 2400, 0.035] },
    },
  };
  return kits[kit][stroke];
}

export function drumHit(kit: Kit, stroke: Stroke, sa: number, rate: number): Samples {
  const rng = makeRng(kit.length * 100 + stroke.length);
  if (stroke === 'cymbal') {
    const out: Samples = new Float32Array(Math.round(rate * 1.1));
    for (const [f, level, ring] of [[2630, 1, 1], [2648, 0.8, 0.9], [4210, 0.6, 0.7], [5390, 0.45, 0.5], [7120, 0.3, 0.3]]) {
      for (let i = 0; i < out.length; i++) out[i] += level * Math.sin((TAU * f * i) / rate) * Math.exp((-6.9 * i) / rate / ring);
    }
    for (let i = 0; i < 48; i++) out[i] *= i / 48;
    return fadeEnd(scaleTo(out, 0.8), rate, 0.05);
  }
  const skin = kitSkin(kit, stroke, sa);
  const ring = Math.max(...skin.modes.map((m) => m[2]));
  const out: Samples = new Float32Array(Math.round(rate * (ring + 0.05)));
  const bend = skin.bend ?? 1;
  for (const [ratio, level, modeRing] of skin.modes) {
    let phase = 0;
    for (let i = 0; i < out.length; i++) {
      const t = i / rate;
      phase += (TAU * skin.freq * ratio * (1 + (bend - 1) * Math.exp(-t / 0.05))) / rate;
      out[i] += level * Math.sin(phase) * Math.exp((-6.9 * t) / modeRing);
    }
  }
  scaleTo(out, 0.8);
  const [level, tone, noiseRing] = skin.noise;
  const k = 1 - Math.exp((-TAU * tone) / rate);
  let lp = 0;
  for (let i = 0; i < out.length && i < rate * noiseRing * 2; i++) {
    lp += k * (rng() * 2 - 1 - lp);
    out[i] = (out[i] + lp * level * Math.exp((-6.9 * i) / rate / noiseRing)) * Math.min(1, i / 24);
  }
  return fadeEnd(scaleTo(out, 0.85), rate, 0.03);
}
