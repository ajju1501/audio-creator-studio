// Reads and cuts 16-bit PCM WAV audio, the only kind this app makes.
import { AppError } from './errors';

const bad = () => new AppError(400, 'We could not read this audio. Please send a 16-bit WAV file.');

export interface Wav { rate: number; channels: number; pcm: Buffer; seconds: number }

export function readWav(file: Buffer): Wav {
  if (file.length < 44 || file.toString('latin1', 0, 4) !== 'RIFF' || file.toString('latin1', 8, 12) !== 'WAVE') throw bad();
  let rate = 0;
  let channels = 0;
  for (let at = 12; at + 8 <= file.length; ) {
    const id = file.toString('latin1', at, at + 4);
    const size = file.readUInt32LE(at + 4);
    const start = at + 8;
    if (id === 'fmt ' && start + 16 <= file.length) {
      const format = file.readUInt16LE(start);
      channels = file.readUInt16LE(start + 2);
      rate = file.readUInt32LE(start + 4);
      if ((format !== 1 && format !== 0xfffe) || file.readUInt16LE(start + 14) !== 16) throw bad();
      if (channels < 1 || channels > 2 || rate < 8000 || rate > 48_000) throw bad();
    } else if (id === 'data' && rate) {
      const frame = channels * 2;
      const available = Math.min(size, file.length - start); // Streamed files can carry a made-up size.
      const pcm = file.subarray(start, start + available - (available % frame));
      return { rate, channels, pcm, seconds: pcm.length / frame / rate };
    }
    at = start + size + (size % 2);
  }
  throw bad();
}

export function writeWav({ rate, channels }: Pick<Wav, 'rate' | 'channels'>, pcm: Buffer): Buffer {
  const head = Buffer.alloc(44);
  head.write('RIFF', 0, 'latin1');
  head.writeUInt32LE(36 + pcm.length, 4);
  head.write('WAVEfmt ', 8, 'latin1');
  head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20);
  head.writeUInt16LE(channels, 22);
  head.writeUInt32LE(rate, 24);
  head.writeUInt32LE(rate * channels * 2, 28);
  head.writeUInt16LE(channels * 2, 32);
  head.writeUInt16LE(16, 34);
  head.write('data', 36, 'latin1');
  head.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([head, pcm]);
}

/** Cuts audio into pieces no longer than `max` seconds, at the quietest moment near the end of each. */
export function cutWav(wav: Wav, max: number): Wav[] {
  const frame = wav.channels * 2;
  const step = Math.floor(wav.rate / 10); // Tenths of a second.
  const pieces: Wav[] = [];
  let start = 0;
  const total = wav.pcm.length / frame;
  while (total - start > max * wav.rate) {
    let cut = start + max * wav.rate;
    let quietest = Infinity;
    for (let at = start + Math.floor(max * wav.rate * 0.6); at + step <= start + max * wav.rate; at += step) {
      let level = 0;
      for (let i = at; i < at + step; i += 8) level += Math.abs(wav.pcm.readInt16LE(i * frame));
      if (level < quietest) [quietest, cut] = [level, at + Math.floor(step / 2)];
    }
    pieces.push({ ...wav, pcm: wav.pcm.subarray(start * frame, cut * frame), seconds: (cut - start) / wav.rate });
    start = cut;
  }
  pieces.push({ ...wav, pcm: wav.pcm.subarray(start * frame), seconds: (total - start) / wav.rate });
  return pieces;
}
