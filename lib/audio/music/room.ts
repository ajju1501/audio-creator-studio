import type { Samples } from '../dsp';

const SECONDS = 1.6; // time for the room to fall 60 dB
const COMBS = [1213, 1301, 1409, 1493, 1583, 1667];
const PASSES = [601, 443, 331];

/** A small hall: feedback combs with darkening tails, then all-pass blurring. Returns left and right. */
export function reverb(input: Samples, rate: number): [Samples, Samples] {
  const side = (spread: number): Samples => {
    const out: Samples = new Float32Array(input.length);
    const early = Math.round(rate * 0.012);
    for (const base of COMBS) {
      const size = Math.round(((base + spread) * rate) / 48000);
      const line = new Float32Array(size);
      const back = 10 ** ((-3 * size) / (SECONDS * rate));
      let damp = 0;
      let at = 0;
      for (let i = early; i < out.length; i++) {
        const y = line[at];
        damp += 0.65 * (y - damp);
        line[at] = input[i - early] + damp * back;
        out[i] += y;
        if (++at === size) at = 0;
      }
    }
    for (const base of PASSES) {
      const size = Math.round(((base + spread) * rate) / 48000);
      const line = new Float32Array(size);
      let at = 0;
      for (let i = 0; i < out.length; i++) {
        const held = line[at];
        const x = out[i] * 0.5 + held * 0.5;
        line[at] = out[i] + held * 0.5 - 1e-20;
        out[i] = held - x;
        if (++at === size) at = 0;
      }
    }
    return out;
  };
  return [side(0), side(29)];
}
