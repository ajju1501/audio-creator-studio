// Names, labels and small text helpers for the screens.
import type { Effect, Emotion, Language, Mood, Role } from '../types';

export const NATIVE: Record<Language, string> = {
  'te-IN': 'తెలుగు', 'hi-IN': 'हिन्दी', 'ta-IN': 'தமிழ்', 'en-IN': 'English', 'kn-IN': 'ಕನ್ನಡ', 'ml-IN': 'മലയാളം',
  'mr-IN': 'मराठी', 'bn-IN': 'বাংলা', 'gu-IN': 'ગુજરાતી', 'pa-IN': 'ਪੰਜਾਬੀ', 'od-IN': 'ଓଡ଼ିଆ',
};
export const ROLES: Record<Role, string> = {
  girl: 'Girl', boy: 'Boy', woman: 'Woman', man: 'Man', grandmother: 'Grandmother', grandfather: 'Grandfather', narrator: 'Narrator',
};
export const MOOD_NAMES: Record<Mood, string> = {
  calm: 'Calm', playful: 'Playful', spooky: 'Spooky', tense: 'Tense', sad: 'Sad', devotional: 'Devotional', heroic: 'Heroic', happy: 'Happy',
};
export const EFFECT_NAMES: Record<Effect, string> = {
  wind: 'Wind', thunder: 'Thunder', bell: 'Bell', conch: 'Conch', heartbeat: 'Heartbeat', whoosh: 'Whoosh', pop: 'Pop',
};

export const EMOTION_NAMES: Record<Emotion, string> = {
  whisper: 'Whisper', soft: 'Soft', sad: 'Sad', scared: 'Scared', angry: 'Angry', excited: 'Excited', happy: 'Happy', serious: 'Serious',
};

export const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-IN')} ${n === 1 ? one : many}`;
export const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

/** 72.46 -> '01:12.4' */
export const studioClock = (seconds: number) => {
  const tenths = Math.floor(seconds * 10 + 1e-6);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(Math.floor(tenths / 600))}:${pad(Math.floor(tenths / 10) % 60)}.${tenths % 10}`;
};

const BLOCKS: [RegExp, Language][] = [
  [/[\u0C00-\u0C7F]/g, 'te-IN'], [/[\u0900-\u0963\u0966-\u097F]/g, 'hi-IN'], [/[\u0B80-\u0BFF]/g, 'ta-IN'], [/[\u0C80-\u0CFF]/g, 'kn-IN'],
  [/[\u0D00-\u0D7F]/g, 'ml-IN'], [/[\u0980-\u09FF]/g, 'bn-IN'], [/[\u0A80-\u0AFF]/g, 'gu-IN'], [/[\u0A00-\u0A7F]/g, 'pa-IN'],
  [/[\u0B00-\u0B7F]/g, 'od-IN'], [/[a-z]/gi, 'en-IN'],
];

const ENGLISH = new Set('the a an and is are was were it i you he she we they my your his her our of to in on at for with that this there what why who how not do did have has but so then can will from'.split(' '));

/** The language to suggest when the text is clearly not written in the chosen one. */
export function suggestLanguage(text: string, chosen: Language): Language | null {
  const [best] = BLOCKS.map(([letters, language]) => ({ language, found: text.match(letters)?.length ?? 0 })).sort((a, b) => b.found - a.found);
  if (best.found < 20 || best.language === chosen) return null;
  if (best.language === 'hi-IN' && chosen === 'mr-IN') return null; // Hindi and Marathi share a script.
  if (best.language === 'en-IN') { // Many Indian scripts are typed in English letters, so look for English words.
    const words = text.toLowerCase().match(/[a-z']+/g) ?? [];
    const english = words.filter((word) => ENGLISH.has(word)).length;
    return english >= 4 && english / words.length > 0.2 ? 'en-IN' : null;
  }
  return best.language;
}

/** Reads a text file, including the UTF-16 files that Windows Notepad can save. */
export function decodeText(bytes: ArrayBuffer): string {
  const [a, b] = new Uint8Array(bytes);
  const encoding = a === 0xff && b === 0xfe ? 'utf-16le' : a === 0xfe && b === 0xff ? 'utf-16be' : 'utf-8';
  return new TextDecoder(encoding, { fatal: true }).decode(bytes).replace(/\r\n?/g, '\n');
}

export const chatPrompt = (language: string) => `Write a short original story as an audio script in ${language}, using ${language} script.
Use 2 to 4 characters and 8 to 14 short lines of natural spoken dialogue.
Split it into 2 or 3 scenes, each with a short title on its own line.
Write every line as "Name: what they say". Say in the first line who each person is, for example a girl, a boy or a grandmother.
Do not add stage directions, emojis or notes. Keep it under 5,000 characters.`;
