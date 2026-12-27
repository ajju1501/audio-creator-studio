// Checks everything a visitor sends before it can cost money.
import { TONES } from '../directions';
import { EFFECTS, EMOTIONS, LANGUAGES, LIMITS, MOODS } from '../types';
import type { Character, Emotion, Episode, Language, Line, Role, Scene, Voice } from '../types';
import { ROLES } from './analyze';
import { AppError } from './errors';
import { countChars } from './sarvam';
import { SPEAKERS } from './speakers';
import { wordsOf } from '../words';

type Fields = Record<string, unknown>;
const bad = (message: string) => new AppError(400, message);

export function asObject(value: unknown, what = 'request'): Fields {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw bad(`The ${what} is not in the right format.`);
  return value as Fields;
}

export function asLanguage(value: unknown): Language {
  if (typeof value !== 'string' || !Object.hasOwn(LANGUAGES, value)) throw bad('Please choose one of the supported languages.');
  return value as Language;
}

export function asText(value: unknown, what: string, max: number): string {
  if (typeof value !== 'string' || !value.trim()) throw bad(`The ${what} is empty.`);
  if (countChars(value) > max) throw new AppError(413, `The ${what} is too long. The limit is ${max.toLocaleString('en-IN')} characters.`);
  return value;
}

function asNumber(value: unknown, what: string, min: number, max: number) {
  if (typeof value !== 'number' || !(value >= min && value <= max)) throw bad(`The voice ${what} must be between ${min} and ${max}.`);
  return value;
}

export function asVoice(value: unknown): Voice {
  const voice = asObject(value, 'voice');
  if (typeof voice.speaker !== 'string' || !SPEAKERS.has(voice.speaker)) throw bad('That voice does not exist. Please choose another one.');
  if (voice.aged !== undefined && typeof voice.aged !== 'boolean') throw bad('The voice is not in the right format.');
  return {
    speaker: voice.speaker,
    pace: asNumber(voice.pace, 'pace', 0.5, 2),
    pitch: asNumber(voice.pitch, 'pitch', -0.5, 0.5),
    ...(voice.aged ? { aged: true } : {}),
  };
}

export function asEmotion(value: unknown): Emotion | undefined {
  const emotion = EMOTIONS.find((e) => e === value);
  if (value !== undefined && value !== null && !emotion) throw bad('A line has an unknown emotion.');
  return emotion;
}

export function asEpisode(value: unknown): Episode {
  const episode = asObject(value, 'episode');
  const ids = new Set<string>();
  const newId = (id: unknown) => {
    if (typeof id !== 'string' || !id || id.length > 64 || ids.has(id)) throw bad('The episode has a missing or repeated id.');
    ids.add(id);
    return id;
  };
  const array = (items: unknown, what: string, max: number): unknown[] => {
    if (!Array.isArray(items) || items.length === 0) throw bad(`The episode has no ${what}.`);
    if (items.length > max) throw new AppError(413, `The episode has too many ${what}. The limit is ${max}.`);
    return items;
  };
  const short = (text: unknown, what: string) => {
    if (typeof text !== 'string') throw bad(`The ${what} is not in the right format.`);
    return text.trim() ? asText(text, what, 200) : '';
  };

  const characters = array(episode.characters, 'characters', LIMITS.characters).map((item): Character => {
    const c = asObject(item, 'character');
    if (!ROLES.includes(c.role as Role)) throw bad('A character has an unknown role.');
    const tones = TONES.filter((tone) => Array.isArray(c.tones) && c.tones.includes(tone));
    return { id: newId(c.id), name: short(c.name, 'character name'), role: c.role as Role, voice: asVoice(c.voice), ...(tones.length ? { tones } : {}) };
  });
  const people = new Set(characters.map((c) => c.id));

  let count = 0;
  const scenes = array(episode.scenes, 'scenes', LIMITS.lines).map((item): Scene => {
    const s = asObject(item, 'scene');
    const mood = MOODS.find((m) => m === s.mood);
    if (!mood) throw bad('A scene has an unknown mood.');
    if (!Array.isArray(s.lines)) throw bad('A scene is not in the right format.');
    const lines = s.lines.map((entry: unknown): Line => {
      if (++count > LIMITS.lines) throw new AppError(413, `The episode has too many lines. The limit is ${LIMITS.lines}.`);
      const l = asObject(entry, 'line');
      if (typeof l.characterId !== 'string' || !people.has(l.characterId)) throw bad('A line belongs to a character who is not in the episode.');
      const effect = EFFECTS.find((e) => e === l.effect);
      if (l.effect !== undefined && l.effect !== null && !effect) throw bad('A line has an unknown sound effect.');
      const emotion = asEmotion(l.emotion);
      return { id: newId(l.id), characterId: l.characterId, text: asText(l.text, 'line', LIMITS.lineChars), ...(effect ? { effect } : {}), ...(emotion ? { emotion } : {}) };
    });
    return { id: newId(s.id), title: short(s.title, 'scene title'), mood, lines };
  });
  if (!count) throw bad('The episode has no lines.');
  return { title: short(episode.title, 'title'), language: asLanguage(episode.language), characters, scenes };
}

export function asTake(value: unknown): number {
  if (value === undefined) return 0;
  if (!Number.isInteger(value) || (value as number) < 0 || (value as number) > 50) throw bad('This line has been made too many times. Try changing its words or voice.');
  return value as number;
}

export function asSpokenText(value: unknown): string {
  const text = asText(value, 'line', LIMITS.lineChars);
  if (!wordsOf(text).length) throw bad('The line has no words to speak.');
  return text.normalize('NFC').trim();
}
