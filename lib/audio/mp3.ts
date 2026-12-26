import type { ToMp3 } from '../types';
import { breathe, doubleRate } from './dsp';
import { makeEncoder, type Mp3Format } from './mp3-encoder';
import type { ToWorker } from './mp3.worker';

type Parts = Uint8Array<ArrayBuffer>[];

function toInt16(data: Float32Array): Int16Array<ArrayBuffer> {
  const out = new Int16Array(data.length);
  for (let i = 0; i < data.length; i++) out[i] = Math.max(-32768, Math.min(32767, Math.round(data[i] * 32767)));
  return out;
}

/** Yields two-second pieces. Voice tracks go up to 48 kHz, so every file starts with the same tiny MP3 delay. */
function* pieces(audio: AudioBuffer, double: boolean) {
  const size = audio.sampleRate * 2;
  for (let from = 0; from < audio.length; from += size) {
    const to = Math.min(audio.length, from + size);
    yield Array.from({ length: Math.min(2, audio.numberOfChannels) }, (_, c) => {
      const data = audio.getChannelData(c);
      return toInt16(double ? doubleRate(data, from, to) : data.subarray(from, to));
    });
  }
}

async function inWorker(audio: AudioBuffer, double: boolean, format: Mp3Format): Promise<Parts> {
  const worker = new Worker(new URL('./mp3.worker.ts', import.meta.url), { type: 'module' });
  const ask = (message: ToWorker, transfer: Transferable[] = []) => new Promise<{ parts?: Parts }>((resolve, reject) => {
    worker.onmessage = (e) => resolve(e.data);
    worker.onerror = (e) => reject(new Error(e.message || 'The MP3 worker could not start.'));
    worker.postMessage(message, transfer);
  });
  try {
    await ask({ format });
    for (const chunk of pieces(audio, double)) await ask({ chunk }, chunk.map((c) => c.buffer));
    return (await ask({ end: true })).parts!;
  } finally {
    worker.terminate();
  }
}

/** Finished files, so the ZIP does not encode the mix a second time. Freed together with their audio. */
const finished = new WeakMap<AudioBuffer, Promise<Blob>>();

export const toMp3: ToMp3 = (audio) => {
  let file = finished.get(audio);
  if (!file) {
    file = encode(audio);
    finished.set(audio, file);
    file.catch(() => finished.delete(audio));
  }
  return file;
};

async function encode(audio: AudioBuffer): Promise<Blob> {
  const double = audio.sampleRate <= 24000;
  const channels = Math.min(2, audio.numberOfChannels);
  const format: Mp3Format = { channels, rate: audio.sampleRate * (double ? 2 : 1), kbps: channels === 2 ? 192 : 128 };
  let parts: Parts;
  try {
    parts = await inWorker(audio, double, format);
  } catch (error) {
    // Some pages block workers. Encode here instead, with pauses so the page stays usable.
    console.warn('Encoding MP3 without a worker.', error);
    const encoder = makeEncoder(format);
    for (const [left, right] of pieces(audio, double)) { encoder.add(left, right); await breathe(); }
    parts = encoder.finish();
  }
  return new Blob(parts, { type: 'audio/mpeg' });
}
