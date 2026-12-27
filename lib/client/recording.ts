// Prepares a told story for Dictate: one voice channel at 16 kHz, cut into pieces at quiet moments.
export const RATE = 16_000;
export const MAX_MINUTES = 5;
const PIECE_SECONDS = 28; // Dictate takes up to 30.

/** Where to cut, as sample positions: the quietest moment in the last part of each piece, so no word is split. */
export function cutPoints(samples: Float32Array, rate = RATE, max = PIECE_SECONDS): number[] {
  const step = Math.floor(rate / 10);
  const cuts = [0];
  while (samples.length - cuts.at(-1)! > max * rate) {
    const start = cuts.at(-1)!;
    let cut = start + max * rate;
    let quietest = Infinity;
    for (let at = start + Math.floor(max * rate * 0.6); at + step <= start + max * rate; at += step) {
      let level = 0;
      for (let i = at; i < at + step; i++) level += Math.abs(samples[i]);
      if (level < quietest) [quietest, cut] = [level, at + (step >> 1)];
    }
    cuts.push(cut);
  }
  return [...cuts, samples.length];
}

export function toWav(samples: Float32Array, rate = RATE): Blob {
  const view = new DataView(new ArrayBuffer(44 + samples.length * 2));
  const write = (at: number, text: string) => [...text].forEach((letter, i) => view.setUint8(at + i, letter.charCodeAt(0)));
  write(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  write(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  write(36, 'data');
  view.setUint32(40, samples.length * 2, true);
  samples.forEach((sample, i) => view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, sample)) * 32767, true));
  return new Blob([view.buffer as ArrayBuffer], { type: 'audio/wav' });
}

/** Reads any recording the browser can play. Throws an Error with a message for the visitor. */
export async function piecesOf(recording: Blob): Promise<Blob[]> {
  let audio: AudioBuffer;
  try {
    audio = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(await recording.arrayBuffer()); // This also changes the rate.
  } catch {
    throw new Error('This recording could not be opened. Try an MP3, M4A, WAV or OGG file.');
  }
  if (audio.duration > MAX_MINUTES * 60 + 5) throw new Error(`This recording is ${Math.ceil(audio.duration / 60)} minutes long. The limit is ${MAX_MINUTES} minutes.`);
  const samples = new Float32Array(audio.length);
  for (let c = 0; c < audio.numberOfChannels; c++) audio.getChannelData(c).forEach((sample, i) => { samples[i] += sample / audio.numberOfChannels; });
  const loudest = samples.reduce((most, sample) => Math.max(most, Math.abs(sample)), 0);
  if (audio.duration < 1 || loudest < 0.01) throw new Error('We could not hear anything in this recording. Check the microphone and try again.');
  const cuts = cutPoints(samples);
  return cuts.slice(1).map((end, i) => toWav(samples.subarray(cuts[i], end)));
}
