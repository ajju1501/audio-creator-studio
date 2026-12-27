// Pure project logic: what is saved, which clips are current, and every edit. No browser APIs here.
import { castVoices, person } from '../casting';
import { EFFECTS, EMOTIONS, LANGUAGES, LIMITS, MOODS } from '../types';
import type { Character, CheckResult, Episode, Language, Line, MixOptions, Role, Scene, TimedLine, Voice } from '../types';

/** A clip is stored under everything that changes its sound, so undoing an edit brings the old clip back for free. */
export type ClipKey = string;
export type SavedCheck = CheckResult & { dismissed?: boolean };

export interface Version {
  episode: Episode;
  /** For a translation: the original text of each line when it was translated. */
  from?: Record<string, string>;
  /** The last clip made for each line. It keeps playing while a changed line waits for a new one. */
  made: Record<string, ClipKey>;
  /** Voices were made for the whole episode at least once, so it can be played. */
  voiced?: boolean;
}

export interface Project {
  schema: 1;
  script: string;
  scriptLanguage: Language;
  /** The language the episode was written in. Null until there is an episode. */
  source: Language | null;
  active: Language | null;
  versions: Partial<Record<Language, Version>>;
  mix: MixOptions;
  /** How many times "Make again" was used, by the key of the first take. */
  takes: Record<ClipKey, number>;
  checks: Record<ClipKey, SavedCheck>;
  /** For a script too long for one episode: which part is open, from 1. */
  part?: number;
  /** The voice of every character met in the parts so far, by name. */
  cast?: Record<string, Voice>;
}

export const DEFAULT_MIX: MixOptions = { voice: 1, music: 0.35, effects: 0.6, gapSeconds: 0.45 };

export const emptyProject = (): Project => ({
  schema: 1, script: '', scriptLanguage: 'te-IN', source: null, active: null,
  versions: {}, mix: { ...DEFAULT_MIX }, takes: {}, checks: {},
});

export const languageCodes = Object.keys(LANGUAGES) as Language[];
export const linesOf = (episode: Episode): Line[] => episode.scenes.flatMap((scene) => scene.lines);
export const isLanguage = (value: unknown): value is Language => typeof value === 'string' && Object.hasOwn(LANGUAGES, value);

// ---- Clips

export type ClipState = 'none' | 'empty' | 'current' | 'outdated';

const baseKey = (language: Language, { text, emotion }: Line, voice: Voice): ClipKey =>
  JSON.stringify([language, text.trim(), voice.speaker, voice.pace, voice.pitch, ...(emotion ? [emotion] : [])]); // The aged effect is added later, in the browser.

const takeKey = (base: ClipKey, take: number): ClipKey => (take ? `${base}#${take}` : base);

export function voiceOf(episode: Episode, line: Line): Voice | undefined {
  return episode.characters.find((character) => character.id === line.characterId)?.voice;
}

export function clipKey(project: Project, episode: Episode, line: Line, extraTakes = 0): ClipKey | null {
  const voice = voiceOf(episode, line);
  if (!voice || !line.text.trim()) return null;
  const base = baseKey(episode.language, line, voice);
  return takeKey(base, (project.takes[base] ?? 0) + extraTakes);
}

/** Adds one language of a sample with its ready-made clips. A language the user already has keeps its text. */
export function addReady(project: Project, episode: Episode, checks: Record<string, SavedCheck>, from?: Record<string, string>): Project {
  const { language } = episode;
  const made: Record<string, ClipKey> = {};
  const known: Record<ClipKey, SavedCheck> = {};
  for (const line of linesOf(episode)) {
    const voice = voiceOf(episode, line);
    if (!voice || !checks[line.id]) continue;
    const key = baseKey(language, line, voice);
    made[line.id] = key;
    known[key] = checks[line.id];
  }
  const now = project.versions[language] ?? { episode, made: {}, ...(from && { from }) };
  return {
    ...project,
    checks: { ...known, ...project.checks },
    versions: { ...project.versions, [language]: { ...now, made: { ...made, ...now.made }, voiced: true } },
  };
}

export function addTake(project: Project, episode: Episode, line: Line): Project {
  const voice = voiceOf(episode, line);
  if (!voice) return project;
  const base = baseKey(episode.language, line, voice);
  return { ...project, takes: { ...project.takes, [base]: (project.takes[base] ?? 0) + 1 } };
}

export function takeNumber(project: Project, episode: Episode, line: Line): number {
  const voice = voiceOf(episode, line);
  return voice ? project.takes[baseKey(episode.language, line, voice)] ?? 0 : 0;
}

export function clipState(project: Project, version: Version, line: Line, have: ReadonlySet<ClipKey>): ClipState {
  const key = clipKey(project, version.episode, line);
  if (!key) return 'empty';
  if (have.has(key)) return 'current';
  const made = version.made[line.id];
  return made && have.has(made) ? 'outdated' : 'none';
}

/** The clip to play for a line: the current one, or the last one made if the line changed since. */
export function playableKey(project: Project, version: Version, line: Line, have: ReadonlySet<ClipKey>): ClipKey | null {
  const key = clipKey(project, version.episode, line);
  if (!key) return null;
  if (have.has(key)) return key;
  const made = version.made[line.id];
  return made && have.has(made) ? made : null;
}

export interface Tally { total: number; current: number; outdated: number; none: number; empty: number; characters: number }

export function tally(project: Project, version: Version, have: ReadonlySet<ClipKey>): Tally {
  const result: Tally = { total: 0, current: 0, outdated: 0, none: 0, empty: 0, characters: 0 };
  for (const line of linesOf(version.episode)) {
    const state = clipState(project, version, line, have);
    result.total++;
    result[state]++;
    if (state === 'none' || state === 'outdated') result.characters += [...line.text.trim()].length;
  }
  return result;
}

export function linesToMake(project: Project, version: Version, have: ReadonlySet<ClipKey>): Line[] {
  return linesOf(version.episode).filter((line) => {
    const state = clipState(project, version, line, have);
    return state === 'none' || state === 'outdated';
  });
}

/** Every clip still in use, so that the rest can be cleared from the browser. */
export function usedKeys(project: Project): Set<ClipKey> {
  const keys = new Set<ClipKey>();
  for (const version of Object.values(project.versions)) {
    for (const line of linesOf(version.episode)) {
      const key = clipKey(project, version.episode, line);
      if (key) keys.add(key);
      if (version.made[line.id]) keys.add(version.made[line.id]);
    }
  }
  return keys;
}

/** Changes only when the sound would change, so typing in a line does not render the episode again. */
export function renderSignature(project: Project, version: Version, have: ReadonlySet<ClipKey>): string | null {
  let any = false;
  const scenes = version.episode.scenes.map((scene) => [scene.mood, scene.lines.map((line) => {
    const key = playableKey(project, version, line, have);
    if (key) any = true;
    return key && [line.id, line.characterId, line.effect ?? '', Boolean(voiceOf(version.episode, line)?.aged), key];
  })]);
  return any ? JSON.stringify([version.episode.language, version.episode.title, project.mix, scenes]) : null;
}

/** The episode with only the lines that can be played. */
export function playableEpisode(project: Project, version: Version, have: ReadonlySet<ClipKey>): Episode {
  return {
    ...version.episode,
    scenes: version.episode.scenes
      .map((scene) => ({ ...scene, lines: scene.lines.filter((line) => playableKey(project, version, line, have)) }))
      .filter((scene) => scene.lines.length),
  };
}

/** An episode can be played once voices were made for all of it, even if a few lines failed or changed since. */
export function isListenable(project: Project, version: Version, have: ReadonlySet<ClipKey>): boolean {
  const { total, none, empty, current, outdated } = tally(project, version, have);
  return total > 0 && current + outdated > 0 && (Boolean(version.voiced) || none + empty === 0);
}

// ---- Timeline

export function lineAt(timeline: TimedLine[], seconds: number): TimedLine | undefined {
  let found: TimedLine | undefined;
  for (const line of timeline) if (line.start <= seconds + 0.001) found = line;
  return found;
}

/** Keeps the listener at the same moment of the story when the language or the levels change. */
export function samePlace(from: TimedLine[], to: TimedLine[], seconds: number): number {
  const old = lineAt(from, seconds);
  if (!old) return Math.min(seconds, to[0]?.start ?? 0);
  const match = to.find((line) => line.lineId === old.lineId);
  if (!match) return Math.min(seconds, to.at(-1)?.end ?? 0);
  const part = (seconds - old.start) / Math.max(old.end - old.start, 0.01);
  return part <= 1 ? match.start + part * (match.end - match.start) : match.end + (seconds - old.end);
}

// ---- Edits

export function openEpisode(project: Project, episode: Episode, script = project.script): Project {
  return {
    ...emptyProject(), mix: project.mix, script, scriptLanguage: episode.language,
    source: episode.language, active: episode.language,
    versions: { [episode.language]: { episode, made: {} } },
  };
}

const nameOf = (name: string) => name.normalize('NFC').trim().toLowerCase();

/** Opens one part of a long script. From the second part on, the title and every known voice carry over. */
export function openPart(project: Project, episode: Episode, part: number): Project {
  const before = project.source ? project.versions[project.source]?.episode : undefined;
  const goesOn = part > 1 && project.part !== undefined && before?.language === episode.language;
  const known = new Map(goesOn ? Object.entries(project.cast ?? {}) : []);
  if (goesOn) for (const { name, voice } of before.characters) known.set(nameOf(name), voice);
  const used = new Set([...known.values()].map((voice) => person(voice.speaker)));
  const characters = episode.characters.map((character) => {
    let voice = known.get(nameOf(character.name));
    if (!voice) { // Someone new must not sound like someone we know.
      voice = used.has(person(character.voice.speaker))
        ? castVoices(new Array<Role>(LIMITS.characters).fill(character.role), episode.language).find(({ speaker }) => !used.has(person(speaker))) ?? character.voice
        : character.voice;
      if (goesOn) used.add(person(voice.speaker));
    }
    known.set(nameOf(character.name), voice);
    return { ...character, voice };
  });
  const title = goesOn ? `${before.title.replace(/ \(\d+\)$/, '')} (${part})` : episode.title;
  return { ...openEpisode(project, { ...episode, title, characters }), part, cast: Object.fromEntries(known) };
}

export function editEpisode(project: Project, language: Language, change: (episode: Episode) => Episode): Project {
  const version = project.versions[language];
  if (!version) return project;
  return { ...project, versions: { ...project.versions, [language]: { ...version, episode: change(version.episode) } } };
}

const editScene = (sceneId: string, change: (scene: Scene) => Scene) => (episode: Episode): Episode => ({
  ...episode, scenes: episode.scenes.map((scene) => (scene.id === sceneId ? change(scene) : scene)),
});

export const setScene = (sceneId: string, patch: Partial<Pick<Scene, 'title' | 'mood'>>) =>
  editScene(sceneId, (scene) => ({ ...scene, ...patch }));

export const setLine = (lineId: string, patch: Partial<Omit<Line, 'id'>>) => (episode: Episode): Episode => ({
  ...episode,
  scenes: episode.scenes.map((scene) => ({
    ...scene, lines: scene.lines.map((line) => (line.id === lineId ? { ...line, ...patch } : line)),
  })),
});

export const setCharacter = (id: string, patch: Partial<Omit<Character, 'id'>>) => (episode: Episode): Episode => ({
  ...episode, characters: episode.characters.map((character) => (character.id === id ? { ...character, ...patch } : character)),
});

export const addCharacter = (character: Character) => (episode: Episode): Episode =>
  episode.characters.length >= LIMITS.characters ? episode : { ...episode, characters: [...episode.characters, character] };

export const removeCharacter = (id: string) => (episode: Episode): Episode =>
  linesOf(episode).some((line) => line.characterId === id) || episode.characters.length < 2
    ? episode
    : { ...episode, characters: episode.characters.filter((character) => character.id !== id) };

export const insertLine = (sceneId: string, index: number, line: Line) => (episode: Episode): Episode =>
  linesOf(episode).length >= LIMITS.lines
    ? episode
    : editScene(sceneId, (scene) => ({ ...scene, lines: scene.lines.toSpliced(index, 0, line) }))(episode);

export const removeLine = (lineId: string) => (episode: Episode): Episode => ({
  ...episode, scenes: episode.scenes.map((scene) => ({ ...scene, lines: scene.lines.filter((line) => line.id !== lineId) })),
});

/** `original` is the episode as it was sent, because it may have been edited while the translation was running. */
export function addTranslation(project: Project, episode: Episode, original: Episode): Project {
  const from = Object.fromEntries(linesOf(original).map((line) => [line.id, line.text]));
  const { made = {}, voiced } = project.versions[episode.language] ?? {};
  return { ...project, active: episode.language, versions: { ...project.versions, [episode.language]: { episode, from, made, voiced } } };
}

export function removeVersion(project: Project, language: Language): Project {
  if (language === project.source) return project;
  const { [language]: _gone, ...versions } = project.versions;
  return { ...project, versions, active: project.active === language ? project.source : project.active };
}

/** How many lines of the original were changed, added or deleted after this translation was made. */
export function changedSinceTranslation(project: Project, language: Language): number {
  const from = project.versions[language]?.from;
  const source = project.source && project.versions[project.source];
  if (!from || !source || language === project.source) return 0;
  const now = new Map(linesOf(source.episode).filter((line) => line.text.trim()).map((line) => [line.id, line.text]));
  let changed = 0;
  for (const [id, text] of now) if (from[id] !== text) changed++;
  for (const id of Object.keys(from)) if (!now.has(id)) changed++;
  return changed;
}

// ---- Saved state

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value: unknown): value is string => typeof value === 'string';
const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

const isVoice = (voice: unknown): voice is Voice => isRecord(voice) && isText(voice.speaker) && isNumber(voice.pace) && isNumber(voice.pitch);

/** True if the value can be shown and edited safely. Used for saved work and for server replies. */
export function isEpisode(value: unknown): value is Episode {
  if (!isRecord(value) || !isText(value.title) || !isLanguage(value.language)) return false;
  if (!Array.isArray(value.characters) || !value.characters.length || !Array.isArray(value.scenes) || !value.scenes.length) return false;
  const people = new Set<string>();
  for (const character of value.characters) {
    if (!isRecord(character) || !isText(character.id) || !isText(character.name) || !isText(character.role)) return false;
    if (!isVoice(character.voice)) return false;
    people.add(character.id);
  }
  return value.scenes.every((scene) => isRecord(scene) && isText(scene.id) && isText(scene.title)
    && MOODS.includes(scene.mood as never) && Array.isArray(scene.lines)
    && scene.lines.every((line) => isRecord(line) && isText(line.id) && isText(line.text) && isText(line.characterId)
      && people.has(line.characterId) && (line.effect == null || EFFECTS.includes(line.effect as never))
      && (line.emotion == null || EMOTIONS.includes(line.emotion as never))));
}

/** Reads saved work. Anything unreadable gives null instead of a broken page. */
export function parseProject(saved: string | null): Project | null {
  if (!saved) return null;
  try {
    const value: unknown = JSON.parse(saved);
    if (!isRecord(value) || value.schema !== 1 || !isText(value.script)) return null;
    const project = emptyProject();
    project.script = value.script;
    if (isLanguage(value.scriptLanguage)) project.scriptLanguage = value.scriptLanguage;
    if (isRecord(value.mix)) {
      const mix = value.mix;
      for (const name of ['voice', 'music', 'effects', 'gapSeconds'] as const) {
        const level = mix[name];
        if (isNumber(level)) project.mix[name] = Math.min(Math.max(level, 0), name === 'gapSeconds' ? 2 : 1);
      }
    }
    if (isRecord(value.versions)) {
      for (const [language, version] of Object.entries(value.versions)) {
        if (isLanguage(language) && isRecord(version) && isEpisode(version.episode) && version.episode.language === language) {
          project.versions[language] = {
            episode: version.episode,
            made: isRecord(version.made) ? (version.made as Record<string, string>) : {},
            voiced: version.voiced === true,
            ...(isRecord(version.from) ? { from: version.from as Record<string, string> } : {}),
          };
        }
      }
    }
    if (isLanguage(value.source) && project.versions[value.source]) {
      project.source = value.source;
      project.active = isLanguage(value.active) && project.versions[value.active] ? value.active : value.source;
    } else {
      project.versions = {};
    }
    if (isRecord(value.takes)) project.takes = value.takes as Record<string, number>;
    if (isNumber(value.part) && project.source) project.part = value.part;
    if (isRecord(value.cast)) {
      project.cast = Object.fromEntries(Object.entries(value.cast).filter((entry): entry is [string, Voice] => isVoice(entry[1])));
    }
    if (isRecord(value.checks)) project.checks = value.checks as Record<string, SavedCheck>;
    return project;
  } catch {
    return null;
  }
}
