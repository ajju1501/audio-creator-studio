import type { Language } from '../../types';
import { activeRms, applyGain, breathe, db, type Samples } from '../dsp';
import { makeRng } from '../rng';
import { freeWindows, speechEnvelope, type SceneSpan, type Span } from '../timeline';
import { drumHit, hz, pluckNote, windPhrase } from './instruments';
import { reverb } from './room';
import { compose, type PluckNote, type Score } from './score';
import { MOOD_PLANS, REGIONS, type Pluck, type Wind } from './theory';

const TWO_PI = Math.PI * 2;
const CHUNK = 30; // seconds rendered at a time, to keep memory low
const TAIL = 6.5; // longest ring after a note starts
const FADE = 1.6; // scene crossfade
const TARGET = db(-18.5); // music loudness at level 1, when nobody speaks
const ROOM = 0.35; // overall room level
const DUCK = db(-5); // drop under speech, on top of the thinner writing there
const POCKET = -6; // dB cut where consonants live, only under speech

/** Room send and stereo place of every instrument. */
const PLACE: Record<Pluck | Wind, [pan: number, room: number, level: number]> = {
  tanpura: [0, 0.3, 0.8], veena: [-0.22, 0.28, 1], sitar: [-0.22, 0.3, 0.9], tumbi: [-0.25, 0.18, 0.6],
  ektara: [0.3, 0.2, 0.7], dotara: [-0.22, 0.22, 0.9],
  venu: [0.25, 0.5, 0.75], bansuri: [0.25, 0.55, 0.75], nadaswaram: [0.2, 0.45, 0.45], shehnai: [0.2, 0.45, 0.5],
  harmonium: [0.12, 0.3, 0.6], sarangi: [0.15, 0.45, 0.65],
};

export interface MusicRequest { language: Language; scenes: SceneSpan[]; speech: Span[]; seed: number; level: number; length: number; rate: number }

/** The finished music track: composed, balanced per scene and already lowered under speech. */
export async function renderMusic({ language, scenes, speech, seed, level, length, rate }: MusicRequest): Promise<AudioBuffer> {
  const track = new AudioBuffer({ numberOfChannels: 2, length, sampleRate: rate });
  if (level <= 0) return track;
  const channels = [track.getChannelData(0), track.getChannelData(1)];
  const region = REGIONS[language];
  const sa = 49 + (seed % 4); // one home note for the whole episode, so scenes join in tune
  const cache = new Map<string, Samples>();
  const sample = (key: string, make: () => Samples) => {
    let data = cache.get(key);
    if (!data) cache.set(key, (data = make()));
    return data;
  };

  for (const [n, scene] of scenes.entries()) {
    const rng = makeRng(seed + n * 7919);
    const score = compose(scene.mood, language, scene, speech, rng);
    // Each scene fades in and out across its border. Notes ring on under the next scene.
    const edges: [number, number][] = [[scene.start, n ? 0 : 1], [scene.start + (n ? FADE * 0.6 : 0), 1]];
    if (n < scenes.length - 1) edges.push([scene.end, 1], [scene.end + FADE, 0]);
    for (let from = scene.start; from < scene.end; from += CHUNK) {
      const to = Math.min(scene.end, from + CHUNK);
      const seconds = Math.min(length / rate - from, to - from + TAIL);
      if (seconds <= 0) break;
      const parts = await renderChunk(score, from, to, Math.ceil(seconds * rate));
      applyGain(parts, rate, edges.map(([t, g]) => [t - from, g]));
      const offset = Math.round(from * rate);
      parts.forEach((part, c) => {
        const out = channels[c];
        const count = Math.min(part.length, out.length - offset);
        for (let i = 0; i < count; i++) out[offset + i] += part[i];
      });
      await breathe();
    }
  }

  // Match the loudness of scenes, then make room for the words.
  const gains = scenes.map((s) => {
    // Measure the pauses, where the music is fullest.
    const open = freeWindows(speech, s.start, s.end, 0.5);
    const powers = (open.length ? open : [s]).map((w) => activeRms(channels, rate, Math.round(w.start * rate), Math.min(length, Math.round(w.end * rate))) ** 2);
    const rms = Math.sqrt(powers.reduce((a, b) => a + b, 0) / powers.length);
    return rms ? (level * TARGET * db(MOOD_PLANS[s.mood].loud)) / rms : 0;
  });
  const curve: [number, number][] = [];
  scenes.forEach((s, n) => curve.push([s.start + (n ? FADE / 2 : 0), gains[n]], [n === scenes.length - 1 ? s.end : s.end - FADE / 4, gains[n]]));
  applyGain(channels, rate, curve);
  await breathe();
  const talk = speechEnvelope(speech, 0.35, 0.7, 1.2);
  for (const channel of channels) { cutPocket(channel, rate, talk); await breathe(); }
  // Ease in and out in small steps, so the change is not heard as a jump.
  applyGain(channels, rate, talk.flatMap(([t, amount], i): [number, number][] => {
    const next = talk[i + 1];
    const gain = (a: number) => DUCK ** a;
    if (!next || next[1] === amount) return [[t, gain(amount)]];
    return Array.from({ length: 8 }, (_, k) => {
      const x = k / 8;
      const smooth = x * x * (3 - 2 * x);
      return [t + (next[0] - t) * x, gain(amount + (next[1] - amount) * smooth)];
    });
  }));
  const seconds = length / rate;
  applyGain(channels, rate, [[0, 0], [0.25, 1], [seconds - 2.2, 1], [seconds - 0.05, 0]]);
  return track;

  async function renderChunk(score: Score, from: number, to: number, size: number): Promise<Samples[]> {
    // Notes are added up in plain arrays, one per instrument, which is far faster than thousands of audio nodes.
    const buses = new Map<string, { data: Samples; pan: number; send: number }>();
    const bus = (name: string, pan: number, send: number) => {
      let found = buses.get(name);
      if (!found) buses.set(name, (found = { data: new Float32Array(size), pan, send }));
      return found.data;
    };
    const mine = (at: number) => at >= from && at < to;

    let worked = performance.now();
    const share = async () => { if (performance.now() - worked > 30) { await breathe(); worked = performance.now(); } };
    for (const p of score.plucks) {
      if (!mine(p.at)) continue;
      await share();
      const [pan, send, level] = PLACE[p.instrument];
      const seconds = p.instrument === 'tanpura' ? 5 : 3;
      const note = sample(`${p.instrument}/${p.note}`, () => pluckNote(p.instrument, hz(sa + p.note), seconds, rate));
      addNote(bus(p.instrument, pan, send), note, p.at - from, p.level * level, rate, p);
    }
    for (const [i, w] of score.winds.entries()) {
      if (!mine(w.notes[0].at)) continue;
      await share();
      const [pan, send, level] = PLACE[w.instrument];
      addNote(bus(w.instrument, pan, send), windPhrase(w, sa, rate, makeRng(seed + i)), w.notes[0].at - from, w.level * level, rate);
    }
    for (const h of score.hits) {
      if (!mine(h.at)) continue;
      const [pan, send] = h.stroke === 'low' ? [0, 0.1] : h.stroke === 'cymbal' ? [0.35, 0.35] : [0.1, 0.18];
      addNote(bus(`drum-${h.stroke}`, pan, send), sample(`drum/${h.stroke}`, () => drumHit(region.kit, h.stroke, sa, rate)), h.at - from, h.level, rate);
    }
    await breathe();
    const left: Samples = new Float32Array(size);
    const right: Samples = new Float32Array(size);
    const toRoom: Samples = new Float32Array(size);
    for (const { data, pan, send } of buses.values()) {
      const angle = ((pan + 1) * Math.PI) / 4; // equal power
      const [l, r, wet] = [Math.cos(angle), Math.sin(angle), send * ROOM];
      for (let i = 0; i < size; i++) { left[i] += data[i] * l; right[i] += data[i] * r; toRoom[i] += data[i] * wet; }
    }
    await breathe();
    const wet = reverb(toRoom, rate);
    [left, right].forEach((out, c) => {
      // Cut rumble below 45 Hz and soften the top above about 5 kHz.
      const [low, high] = [1 - Math.exp((-TWO_PI * 45) / rate), 1 - Math.exp((-TWO_PI * 5000) / rate)];
      let [rumble, body] = [0, 0];
      for (let i = 0; i < size; i++) {
        let v = out[i] + wet[c][i];
        rumble += low * (v - rumble);
        v -= rumble;
        body += high * (v - body);
        out[i] = body + 0.6 * (v - body);
      }
    });
    await breathe();
    return [left, right];
  }
}

/** Adds one note to a track. A plucked note may slide in from another pitch, shake, and be stopped by the finger. */
function addNote(track: Samples, note: Samples, at: number, level: number, rate: number, pluck?: PluckNote) {
  const start = Math.round(at * rate);
  const stop = pluck && pluck.instrument !== 'tanpura' ? pluck.length : Infinity;
  const slide = pluck?.slideFrom === undefined ? 0 : pluck.slideFrom - pluck.note;
  const bent = slide !== 0 || pluck?.shake;
  const fade = Math.exp(-32 / (0.15 * rate));
  let position = 0;
  let gain = level;
  for (let i = 0; i < track.length - start && position < note.length - 34 && gain > level * 0.001; i += 32) {
    const t = i / rate;
    let bend = 0; // semitones
    if (slide) bend = slide * (0.5 + 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, (t - 0.03) / 0.17))));
    else if (bent && t > 0.1 && t < 0.72) bend = 0.4 * (1 - Math.cos((TWO_PI * 3 * (t - 0.1)) / 0.62)) * (1 - (t - 0.1) / 0.62);
    const next = t > stop ? gain * fade : gain;
    const step = (next - gain) / 32;
    const end = Math.min(32, track.length - start - i);
    if (!bent) {
      for (let j = 0; j < end; j++) track[start + i + j] += note[position + j] * (gain + step * j);
      position += 32;
    } else {
      const speed = 2 ** (bend / 12);
      for (let j = 0; j < end; j++) {
        const p = Math.floor(position);
        if (p + 1 >= note.length) break;
        track[start + i + j] += (note[p] + (note[p + 1] - note[p]) * (position - p)) * (gain + step * j);
        position += speed;
      }
    }
    gain = next;
  }
}

/** Blends in a wide cut around 2 kHz while someone speaks. */
function cutPocket(data: Float32Array, rate: number, talk: [number, number][]) {
  const a = 10 ** (POCKET / 40);
  const w = (TWO_PI * 2000) / rate;
  const alpha = Math.sin(w) / (2 * 0.7);
  const a0 = 1 + alpha / a;
  const [b0, b1, b2, a2] = [(1 + alpha * a) / a0, (-2 * Math.cos(w)) / a0, (1 - alpha * a) / a0, (1 - alpha / a) / a0];
  let [x1, x2, y1, y2, seg] = [0, 0, 0, 0, 0];
  for (let i = 0; i < data.length; i += 64) {
    const t = i / rate;
    while (seg < talk.length - 1 && talk[seg + 1][0] <= t) seg++;
    const [[t0, v0], [t1, v1]] = [talk[seg], talk[seg + 1] ?? [Infinity, 0]];
    const mix = t1 === Infinity || t1 <= t0 ? v0 : v0 + ((v1 - v0) * (t - t0)) / (t1 - t0);
    for (let j = i; j < Math.min(data.length, i + 64); j++) {
      const x = data[j];
      const y = b0 * x + b1 * x1 + b2 * x2 - b1 * y1 - a2 * y2;
      x2 = x1; x1 = x; y2 = y1; y1 = y;
      data[j] = x + (y - x) * mix;
    }
  }
}
