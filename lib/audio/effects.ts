import type { Effect } from '../types';
import type { Samples } from './dsp';
import { makeRng, type Rng } from './rng';

const TAU = Math.PI * 2;

/** Noise through a moving band filter. `shape` returns the centre in Hz and the level at a time. */
function sweptNoise(seconds: number, rate: number, rng: Rng, q: number, shape: (t: number) => [freq: number, level: number]): Samples {
  const out: Samples = new Float32Array(Math.round(seconds * rate));
  let [low, band] = [0, 0];
  for (let i = 0; i < out.length; i += 32) {
    const [f, level] = shape(i / rate);
    const cut = 2 * Math.sin((Math.PI * Math.min(f, rate / 7)) / rate);
    for (let j = i; j < Math.min(out.length, i + 32); j++) {
      low += cut * band;
      band += cut * (rng() * 2 - 1 - low - q * band);
      out[j] = band * level;
    }
  }
  return out;
}

const makers: Record<Effect, (rate: number, rng: Rng) => Samples> = {
  wind: (rate, rng) => {
    const [a, b] = [rng() * TAU, rng() * TAU];
    return sweptNoise(5, rate, rng, 0.25, (t) => {
      const gust = 0.5 + 0.3 * Math.sin(1.9 * t + a) + 0.2 * Math.sin(4.3 * t + b);
      return [320 + 520 * gust, (0.35 + 0.65 * gust) * Math.sin(Math.PI * Math.min(1, t / 5)) ** 0.6];
    });
  },
  thunder: (rate, rng) => {
    const crack = sweptNoise(4.5, rate, rng, 1.2, (t) => [2600 * Math.exp(-t * 5) + 160, Math.min(1, t / 0.01) * Math.exp(-t * 6) * 0.7]);
    const rolls = Array.from({ length: 6 }, (_, i) => [0.12 + i * 0.42 + rng() * 0.25, 1 - i * 0.12]);
    const rumble = sweptNoise(4.5, rate, rng, 0.8, (t) => [95 + 40 * Math.sin(t * 5), rolls.reduce((sum, [at, v]) => sum + (t > at ? v * Math.min(1, (t - at) / 0.08) * Math.exp(-(t - at) * 2.4) : 0), 0) * 2.2]);
    return crack.map((v, i) => v + rumble[i]);
  },
  bell: (rate) => {
    const out: Samples = new Float32Array(rate * 4);
    const modes = [[0.5, 0.35, 4], [1, 1, 3.2], [1.19, 0.55, 2.4], [1.5, 0.4, 2], [2, 0.7, 1.8], [2.01, 0.4, 1.7], [2.74, 0.4, 1.1], [3.76, 0.25, 0.7], [5.1, 0.15, 0.4]];
    for (const [ratio, level, ring] of modes) {
      for (let i = 0; i < out.length; i++) out[i] += level * Math.sin((TAU * 620 * ratio * i) / rate) * Math.exp((-6.9 * i) / rate / ring);
    }
    for (let i = 0; i < 96; i++) out[i] *= i / 96;
    return out;
  },
  conch: (rate, rng) => {
    const seconds = 2.9;
    const air = sweptNoise(seconds, rate, rng, 0.6, () => [900, 0.12]);
    let phase = 0;
    return air.map((noise, i) => {
      const t = i / rate;
      const rise = 1 - Math.exp(-t / 0.18);
      phase += (TAU * (250 + 62 * rise + 2.5 * Math.sin(TAU * 4.6 * t) * Math.min(1, t))) / rate;
      const env = Math.min(1, t / 0.3) * Math.min(1, (seconds - t) / 0.7);
      let v = 0;
      for (let n = 1; n <= 7; n++) v += Math.sin(phase * n) * [1, 0.7, 0.5, 0.26, 0.15, 0.08, 0.05][n - 1] * env ** (n * 0.35);
      return (v * 0.5 + noise) * env;
    });
  },
  heartbeat: (rate) => {
    const out: Samples = new Float32Array(Math.round(rate * 3));
    for (let beat = 0; beat < 3; beat++) {
      for (const [offset, level, freq] of [[0, 1, 62], [0.27, 0.7, 74]]) {
        const from = Math.round((beat * 0.95 + offset) * rate);
        let phase = 0;
        for (let i = 0; i < rate * 0.3 && from + i < out.length; i++) {
          const t = i / rate;
          phase += (TAU * freq * (1 + 0.9 * Math.exp(-t / 0.02))) / rate;
          // The second harmonic keeps it audible on phone speakers.
          out[from + i] += level * (Math.sin(phase) + 0.45 * Math.sin(phase * 2) + 0.2 * Math.sin(phase * 3)) * Math.min(1, t / 0.004) * Math.exp(-t * 17);
        }
      }
    }
    return out;
  },
  whoosh: (rate, rng) => sweptNoise(0.85, rate, rng, 0.7, (t) => {
    const x = t / 0.85;
    return [350 + 3000 * Math.sin(Math.PI * x) ** 2, Math.sin(Math.PI * x ** 1.4) ** 2];
  }),
  pop: (rate) => {
    const out: Samples = new Float32Array(Math.round(rate * 0.12));
    let phase = 0;
    for (let i = 0; i < out.length; i++) {
      const t = i / rate;
      phase += (TAU * (420 + 900 * Math.min(1, t / 0.05))) / rate;
      out[i] = Math.sin(phase) * Math.min(1, t / 0.002) * Math.exp(-t * 45);
    }
    return out;
  },
};
const PEAK: Record<Effect, number> = { wind: 0.4, thunder: 0.65, bell: 0.42, conch: 0.45, heartbeat: 0.6, whoosh: 0.45, pop: 0.45 };

/** One effect as samples, at its working loudness. */
export function makeEffect(effect: Effect, rate: number, seed: number): Samples {
  const out = makers[effect](rate, makeRng(seed));
  let max = 1e-9;
  for (const v of out) max = Math.max(max, Math.abs(v));
  const fade = Math.min(out.length, Math.round(rate * 0.03));
  for (let i = 0; i < out.length; i++) out[i] *= (PEAK[effect] / max) * Math.min(1, (out.length - i) / fade);
  return out;
}
