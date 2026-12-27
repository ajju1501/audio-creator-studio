// How lines and characters should sound. Shared by the server and the browser.
import { EMOTIONS } from './types';
import type { Emotion, Voice } from './types';

/** Bulbul takes no instructions such as "whisper", so each feeling is made from the controls it has. */
const DELIVERY: Record<Emotion, { pace: number; pitch: number; loudness: number; temperature: number }> = {
  whisper: { pace: 0.9, pitch: -0.03, loudness: 0.45, temperature: 0.6 },
  soft: { pace: 0.94, pitch: 0, loudness: 0.75, temperature: 0.6 },
  sad: { pace: 0.86, pitch: -0.06, loudness: 0.8, temperature: 0.7 },
  scared: { pace: 1.1, pitch: 0.08, loudness: 0.9, temperature: 0.8 },
  angry: { pace: 1.08, pitch: -0.05, loudness: 1.4, temperature: 0.8 },
  excited: { pace: 1.1, pitch: 0.08, loudness: 1.25, temperature: 0.8 },
  happy: { pace: 1.04, pitch: 0.05, loudness: 1.1, temperature: 0.7 },
  serious: { pace: 0.92, pitch: -0.05, loudness: 1, temperature: 0.6 },
};

const within = (value: number, min: number, max: number) => Number(Math.min(max, Math.max(min, value)).toFixed(3));

export function deliver(voice: Voice, emotion?: Emotion) {
  if (!emotion) return { pace: voice.pace, pitch: voice.pitch };
  const { pace, pitch, ...rest } = DELIVERY[emotion];
  return { pace: within(voice.pace * pace, 0.5, 2), pitch: within(voice.pitch + pitch, -0.5, 0.5), ...rest };
}

export const TONES = ['deep', 'soft', 'bright', 'slow', 'fast'] as const;
export type Tone = (typeof TONES)[number];

/** A character's usual way of speaking, on top of the voice of their role. */
export function withTone(voice: Voice, tones: readonly Tone[] = []): Voice {
  let { pace, pitch } = voice;
  if (tones.includes('deep')) pitch -= 0.2;
  if (tones.includes('bright')) pitch += 0.1;
  if (tones.includes('soft')) pace *= 0.97;
  if (tones.includes('slow') && !voice.aged) pace *= 0.9; // Aged voices are slow already.
  if (tones.includes('fast')) pace *= 1.08;
  return { ...voice, pace: within(pace, 0.5, 2), pitch: within(pitch, -0.5, 0.5) };
}

const FEELINGS: [Emotion, RegExp][] = [
  ['whisper', /\bwhisper|\bhush/i], ['scared', /\bscared|\bafraid|\bfright|\bfear|\bterrif|\bpanic|\btrembl/i],
  ['angry', /\bang(?:ry|er)|\bfurious|\bshout|\byell/i], ['sad', /\bsad|\bcry|\bcries|\btear|\bsob|\bweep/i],
  ['excited', /\bexcit|\bthrill|\beager|\bamaz/i], ['happy', /\bhapp|\bjoy|\blaugh|\bsmil|\bcheer|\bgiggl/i],
  ['soft', /\bsoft|\bgentl|\btender|\bquiet|\bwarm/i], ['serious', /\bserious|\bstern|\bgrave|\bsolemn|\bfirm/i],
];
/** Reads a note such as "(whispering)" after a name. */
export const feelingIn = (note: string): Emotion | undefined =>
  EMOTIONS.find((emotion) => new RegExp(`\\(\\s*${emotion}\\b`, 'i').test(note)) ?? FEELINGS.find(([, words]) => words.test(note))?.[0];
