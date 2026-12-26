// Builds the film's soundtrack from the app's own voices, music and effects. Run from the repo root.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
const root = process.cwd(), out = process.argv[2];
class Buffer48 { numberOfChannels: number; length: number; sampleRate: number; d: Float32Array[];
  constructor(o: any) { this.numberOfChannels = o.numberOfChannels ?? 1; this.length = o.length; this.sampleRate = o.sampleRate; this.d = Array.from({ length: this.numberOfChannels }, () => new Float32Array(o.length)); }
  getChannelData(c: number) { return this.d[c]; } copyToChannel(s: Float32Array, c: number) { this.d[c].set(s); } get duration() { return this.length / this.sampleRate; } }
(globalThis as any).AudioBuffer = Buffer48;
const { renderMusic } = await import(root + '/lib/audio/music/render.ts');
const { makeEffect } = await import(root + '/lib/audio/effects.ts');
const { limit, activeRms, db } = await import(root + '/lib/audio/dsp.ts');
const RATE = 48000, SECONDS = 41, length = RATE * SECONDS;
const pack = JSON.parse(readFileSync(root + '/public/samples/anklet.json', 'utf8'));
// language, line, from, to in the clip, start in the film
const cues: [string, string, number, number, number][] = [
  ['te-IN', 'line-2', 0, 3.22, 13.2], ['te-IN', 'line-5', 0, 2.63, 16.9], ['te-IN', 'line-10', 0, 4.3, 20.1],
  ['te-IN', 'line-1', 0, 0.66, 25.5], ['hi-IN', 'line-1', 0, 1.06, 26.7], ['ta-IN', 'line-1', 0, 0.64, 28.1], ['en-IN', 'line-1', 0, 0.68, 29.2]];
const mix = [new Float32Array(length), new Float32Array(length)];
const speech = cues.map(([, , a, b, at]) => ({ start: at, end: at + b - a }));
const waves: number[][] = [];
for (const [l, id, a, b, at] of cues) {
  const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', `${root}/public/samples/${pack.clips[l][id].file}`, '-ss', String(a), '-t', String(b - a), '-ac', '1', '-ar', String(RATE), '-f', 'f32le', '-'], { maxBuffer: 1e8 });
  const s = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length)); const g = db(-16) / activeRms([s], RATE), o = Math.round(at * RATE);
  for (let i = 0; i < s.length; i++) { const v = s[i] * g * Math.min(1, i / 480, (s.length - i) / 1900); mix[0][o + i] += v; mix[1][o + i] += v; }
  const n = Math.round((b - a) * 30), max = s.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  waves.push(Array.from({ length: n }, (_, k) => { let p = 0; for (let i = Math.floor(k * s.length / n); i < Math.floor((k + 1) * s.length / n); i++) p = Math.max(p, Math.abs(s[i])); return Math.round(p / max * 100) / 100; }));
}
const scenes = [{ mood: 'calm', start: 7.3, end: 13 }, { mood: 'spooky', start: 13, end: 19.8 }, { mood: 'playful', start: 19.8, end: SECONDS }];
const music = await renderMusic({ language: 'te-IN', scenes, speech, seed: 7, level: 1, length, rate: RATE });
for (const c of [0, 1]) { const m = music.getChannelData(c); for (let i = 0; i < length; i++) { const t = i / RATE; mix[c][i] += m[i] * 1.15 * Math.min(1, Math.max(0, (t - 7.2) / 0.3)) * Math.min(1, (SECONDS - t) / 1.6); } }
const put = (name: string, at: number, level: number, seed = 1) => { const e = makeEffect(name, RATE, seed), o = Math.round(at * RATE); for (let i = 0; i < e.length && o + i < length; i++) for (const c of [0, 1]) mix[c][o + i] += e[i] * level; };
put('wind', 0.1, 0.16, 3); put('wind', 3.2, 0.12, 4); put('pop', 6.72, 0.5); put('whoosh', 6.85, 0.5);
[8.35, 9.35, 10.35].forEach((t, i) => put('pop', t, 0.32, i + 2)); put('wind', 13, 0.3, 5); put('bell', 20.0, 0.2); put('pop', 20.75, 0.4); put('whoosh', 24.75, 0.45, 9);
[26.6, 28.0, 29.1].forEach((t, i) => put('whoosh', t - 0.12, 0.2, i + 11)); put('whoosh', 32.2, 0.35, 20); [33.2, 33.45, 33.7, 33.95].forEach((t, i) => put('pop', t, 0.26, i + 30)); put('whoosh', 35.9, 0.4, 21); put('bell', 37.0, 0.16);
limit(mix, RATE, db(-1.5));
const pcm = new Float32Array(length * 2); for (let i = 0; i < length; i++) { pcm[2 * i] = mix[0][i]; pcm[2 * i + 1] = mix[1][i]; }
execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'f32le', '-ar', String(RATE), '-ac', '2', '-i', '-', '-af', 'loudnorm=I=-15:TP=-1.5:LRA=11', '-ar', '48000', out + '/soundtrack.wav'], { input: Buffer.from(pcm.buffer) });
const m = music.getChannelData(0), musicWave = Array.from({ length: 240 }, (_, k) => { let p = 0; for (let i = Math.floor((13 + k * 0.1167) * RATE), e = i + 5600; i < e && i < length; i++) p = Math.max(p, Math.abs(m[i])); return p; }); const top = Math.max(...musicWave);
writeFileSync(out + '/waves.js', `window.WAVES=${JSON.stringify(waves)};window.MUSIC=${JSON.stringify(musicWave.map((v) => Math.round(v / top * 100) / 100))};\n`);
