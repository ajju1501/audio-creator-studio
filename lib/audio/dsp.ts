export type Samples = Float32Array<ArrayBuffer>;
export const db = (value: number) => 10 ** (value / 20);
/** Lets the page paint and respond during long work. */
export const breathe = () => new Promise<void>((resolve) => {
  const { port1, port2 } = new MessageChannel();
  port1.onmessage = () => { port1.close(); resolve(); };
  port2.postMessage(0);
});

/** RMS of the parts that are not near silence (within 30 dB of the loudest 50 ms). */
export function activeRms(channels: Float32Array[], rate: number, from = 0, to = channels[0].length): number {
  const size = Math.round(rate * 0.05);
  const powers: number[] = [];
  for (let i = from; i + size <= to; i += size) {
    let sum = 0;
    for (const c of channels) for (let j = i; j < i + size; j++) sum += c[j] * c[j];
    powers.push(sum / size / channels.length);
  }
  const floor = powers.reduce((a, b) => Math.max(a, b), 0) / 1000;
  const active = powers.filter((p) => p > floor);
  return active.length ? Math.sqrt(active.reduce((a, b) => a + b, 0) / active.length) : 0;
}

/** Finds where sound starts and ends, keeping a short margin around it. */
export function soundBounds(data: Float32Array, rate: number): [start: number, end: number] {
  let peak = 0;
  for (const v of data) peak = Math.max(peak, Math.abs(v));
  if (peak < 1e-4) return [0, 0];
  const limit = peak * 0.003; // 50 dB below the peak
  const pad = Math.round(rate * 0.06);
  let a = 0;
  let b = data.length - 1;
  while (Math.abs(data[a]) < limit) a++;
  while (Math.abs(data[b]) < limit) b--;
  return [Math.max(0, a - pad), Math.min(data.length, b + pad)];
}

/** Multiplies samples by a gain that moves in straight lines between [time, gain] points. */
export function applyGain(channels: Float32Array[], rate: number, points: [number, number][]) {
  const length = channels[0].length;
  const ramp = (from: number, to: number, g0: number, g1: number) => {
    const a = Math.max(0, from);
    const b = Math.min(length, to);
    if (g0 === 1 && g1 === 1) return;
    const step = to > from ? (g1 - g0) / (to - from) : 0;
    for (const c of channels) for (let i = a; i < b; i++) c[i] *= g0 + step * (i - from);
  };
  let [at, gain] = [0, points[0][1]];
  for (const [time, next] of points) {
    const to = Math.round(time * rate);
    ramp(at, to, gain, next);
    [at, gain] = [Math.max(at, to), next];
  }
  ramp(at, length, gain, gain);
}

const HALF = 12;
const TAPS = Array.from({ length: HALF }, (_, k) => {
  const x = k + 0.5;
  return (Math.sin(Math.PI * x) / (Math.PI * x)) * (0.5 + 0.5 * Math.cos((Math.PI * x) / (HALF + 0.5)));
});
const SCALE = 0.5 / TAPS.reduce((a, b) => a + b, 0);
/** Doubles the sample rate of src[from..to). Reads past the edges, so pieces join without clicks. */
export function doubleRate(src: Float32Array, from: number, to: number): Samples {
  const out = new Float32Array((to - from) * 2);
  for (let i = from; i < to; i++) {
    let sum = 0;
    for (let k = 0; k < HALF; k++) sum += TAPS[k] * ((src[i - k] ?? 0) + (src[i + 1 + k] ?? 0));
    out[(i - from) * 2] = src[i] ?? 0;
    out[(i - from) * 2 + 1] = sum * SCALE;
  }
  return out;
}

/** Look-ahead limiter. No sample ends above `ceiling`, and gain moves smoothly. Edits in place. */
export function limit(channels: Float32Array[], rate: number, ceiling: number) {
  const block = 64;
  const count = Math.ceil(channels[0].length / block);
  const need = new Float32Array(count + 1).fill(1);
  for (const c of channels) {
    for (let i = 0; i < c.length; i++) {
      const v = Math.abs(c[i]);
      if (v > ceiling) { const b = Math.floor(i / block); need[b] = Math.min(need[b], ceiling / v); }
    }
  }
  // Gain at each block edge covers both neighbours, falls over about 5 ms and recovers over about 150 ms.
  const edge = new Float32Array(count + 1);
  for (let b = 0; b <= count; b++) edge[b] = Math.min(need[b], b ? need[b - 1] : 1);
  const down = block / (rate * 0.005);
  const up = block / (rate * 0.15);
  for (let b = count - 1; b >= 0; b--) edge[b] = Math.min(edge[b], edge[b + 1] + down * 0.5);
  for (let b = 1; b <= count; b++) edge[b] = Math.min(edge[b], edge[b - 1] + up * 0.5);
  for (const c of channels) {
    for (let b = 0; b < count; b++) {
      const [g0, g1] = [edge[b], edge[b + 1]];
      if (g0 === 1 && g1 === 1) continue;
      for (let j = 0, i = b * block; j < block && i < c.length; j++, i++) c[i] *= g0 + ((g1 - g0) * j) / block;
    }
  }
}
