import { Mp3Encoder } from '@breezystack/lamejs';

export interface Mp3Format { channels: number; rate: number; kbps: number }

/** Feeds 16-bit samples to LAME and collects the MP3 bytes. Used in the worker and as a fallback. */
export function makeEncoder({ channels, rate, kbps }: Mp3Format) {
  const encoder = new Mp3Encoder(channels, rate, kbps);
  const parts: Uint8Array<ArrayBuffer>[] = [];
  const keep = (bytes: ArrayLike<number>) => { if (bytes.length) parts.push(new Uint8Array(bytes)); };
  return {
    add: (left: Int16Array, right?: Int16Array) => keep(encoder.encodeBuffer(left, right)),
    finish: () => { keep(encoder.flush()); return parts; },
  };
}
