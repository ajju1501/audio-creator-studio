// Holds the app's state and runs everything that takes time: voices, checks, mixing, translation and files.
import { LANGUAGES, LIMITS, SUBTITLE_LANGUAGES } from '../types';
import type { Episode, Language, Line, MixOptions, SubtitleLanguage } from '../types';
import type * as Api from './api';
import type { Sample } from '../samples';
import type { AudioEngine } from './audio';
import type { Player, Track } from './player';
import {
  addReady, addTake, addTranslation, clipKey, clipState, editEpisode, emptyProject, insertLine, isListenable, linesOf, linesToMake,
  openEpisode, openPart, playableEpisode, playableKey, removeLine, removeVersion, renderSignature, takeNumber, usedKeys, voiceOf,
} from './project';
import type { ClipKey, Project, SavedCheck, Version } from './project';
import { splitScript } from '../parts';
import { runQueue } from './queue';
import { joinVoices, wavesOf } from './waves';
import type { ClipStore } from './storage';

export interface Deps {
  api: Pick<typeof Api, 'understand' | 'analyze' | 'translate' | 'speak' | 'check' | 'subtitles' | 'samplePack' | 'sampleClip'>;
  clips: ClipStore;
  engine: () => Promise<AudioEngine>;
  player: Pick<Player, 'load' | 'reset' | 'playClip' | 'stopClip' | 'unlock'>;
  load: () => Project | null;
  save: (project: Project) => boolean;
  download: (file: Blob, name: string) => void;
}

export type Work =
  | { kind: 'analyze' }
  | { kind: 'translate'; to: Language }
  | { kind: 'make'; language: Language; done: number; failed: number; total: number };
/** The final mix, one part of it, or everything for a video editor. */
export type FileKind = 'mp3' | 'voices' | 'music' | 'effects' | 'zip';
export interface LineStatus { busy?: 'making' | 'playing'; error?: string }
export interface Notice { id: number; text: string; bad?: boolean; undo?: () => void }

export interface State {
  ready: boolean;
  project: Project;
  have: ReadonlySet<ClipKey>;
  work: Work | null;
  /** An episode is being made in one go. The screen shows its steps until it can be played. */
  cooking: boolean;
  /** A problem with finding characters or translating, shown next to the button that started it. */
  workError: string;
  lines: Record<string, LineStatus>;
  checking: { done: number; total: number } | null;
  renders: Partial<Record<Language, { signature: string; track: Track }>>;
  rendering: Language | null;
  renderError: string;
  packing: FileKind | 'srt' | null;
  packError: string;
  notice: Notice | null;
  notSaving: boolean;
}

export const firstState: State = {
  ready: false, project: emptyProject(), have: new Set(), work: null, cooking: false, workError: '', lines: {}, checking: null,
  renders: {}, rendering: null, renderError: '', packing: null, packError: '', notice: null, notSaving: false,
};

export const lineRef = (language: Language, lineId: string) => `${language}:${lineId}`;
const messageOf = (error: unknown) => (error instanceof Error && error.message ? error.message : 'Something went wrong. Try again.');
const isStop = (error: unknown) => error instanceof DOMException && error.name === 'AbortError';
export const fileName = ({ title }: Episode) => title.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').trim().slice(0, 60) || 'Episode';
const RENDER_WAIT_MS = 300;
const SAVE_WAIT_MS = 400;

export class Studio {
  state = firstState;
  private listeners = new Set<() => void>();
  private stopWork: AbortController | undefined;
  /** Replaced when a new episode opens, so late replies for the old one are dropped. */
  private session = new AbortController();
  private inFlight = new Map<ClipKey, Promise<void>>();
  private checkAgain = false;
  private saveTimer: ReturnType<typeof setTimeout> | undefined;
  private renderTimer: ReturnType<typeof setTimeout> | undefined;
  private failedRender = '';
  private notices = 0;

  constructor(private deps: Deps) {}

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };
  getState = () => this.state;

  private set(patch: Partial<State>) {
    const before = this.state;
    this.state = { ...before, ...patch };
    if (this.state.project !== before.project) {
      clearTimeout(this.saveTimer);
      this.saveTimer = setTimeout(this.saveNow, SAVE_WAIT_MS);
    }
    if (this.state.project !== before.project || this.state.have !== before.have || this.state.work !== before.work) this.renderSoon();
    for (const listener of this.listeners) listener();
  }

  private setLineStatus(ref: string, status: LineStatus | undefined) {
    const { [ref]: _old, ...rest } = this.state.lines;
    this.set({ lines: status ? { ...rest, [ref]: status } : rest });
  }

  saveNow = () => {
    clearTimeout(this.saveTimer);
    if (!this.state.ready) return;
    const notSaving = !this.deps.save(this.state.project);
    if (notSaving !== this.state.notSaving) this.set({ notSaving });
  };

  async start() {
    const project = this.deps.load();
    const keys = await this.deps.clips.keys();
    if (this.state.ready) return;
    if (project) {
      const used = usedKeys(project);
      void this.deps.clips.remove(keys.filter((key) => !used.has(key)));
      this.set({ ready: true, project, have: new Set(keys.filter((key) => used.has(key))) });
    } else {
      this.set({ ready: true });
    }
  }

  notify(text: string, extra: Partial<Notice> = {}) { this.set({ notice: { id: ++this.notices, text, ...extra } }); }
  dismissNotice = () => this.set({ notice: null });

  get version(): Version | undefined {
    const { active, versions } = this.state.project;
    return active ? versions[active] : undefined;
  }

  // ---- Script

  setScript(script: string) { this.set({ project: { ...this.state.project, script }, workError: '' }); }
  setScriptLanguage(scriptLanguage: Language) { this.set({ project: { ...this.state.project, scriptLanguage }, workError: '' }); }

  /** Finds the characters. A script too long for one episode is read one part at a time, counted from 1. */
  async analyze(part = 1): Promise<boolean> {
    const { script: written, scriptLanguage: language } = this.state.project;
    let opened = false;
    await this.longJob({ kind: 'analyze' }, async (signal) => {
      // First the whole script: what is spoken and how, and what is only a note. Then its characters and scenes.
      const { script, leftOut } = await this.deps.api.understand({ script: written.trim(), language }, signal);
      if (signal.aborted) return;
      const changed = script !== written.trim();
      const parts = splitScript(script);
      if (changed) part = 1; // The parts were counted with the notes still in.
      const episode = await this.deps.api.analyze({ script: parts[part - 1] ?? parts[0], language }, signal);
      if (signal.aborted) return;
      if (parts.length === 1) this.open(episode, script);
      else {
        this.newSession();
        this.set({ project: openPart({ ...this.state.project, script }, episode, part), ...this.blank() });
      }
      opened = true;
      if (leftOut) this.notify(`${leftOut === 1 ? 'One line' : `${leftOut} lines`} of notes and repeats will not be spoken. The notes set how each line sounds. Check them in the script below.`);
    });
    return opened;
  }

  /** From a script to an episode that can be played, in one go. Every choice can still be changed afterwards. */
  async makeEpisode(part = 1) {
    if (this.state.work) return;
    this.set({ cooking: true });
    let finished = false;
    try {
      if (!(await this.analyze(part))) return;
      const { signal } = this.session;
      await this.makeVoices();
      const { project, have } = this.state;
      if (signal.aborted || !this.version || linesToMake(project, this.version, have).length) return; // Stopped, or some lines failed.
      finished = true;
      this.notify('Your episode is ready. Press play to hear it.');
    } finally {
      // Music and effects come last. The mix ends the cooking screen itself.
      if (!finished || (!this.state.rendering && !this.nextRender())) this.showStudio();
    }
  }

  /** Leaves the cooking screen. Anything still running goes on. */
  showStudio = () => { if (this.state.cooking) this.set({ cooking: false }); };

  open(episode: Episode, script: string) {
    this.newSession();
    this.set({ project: openEpisode(this.state.project, episode, script), ...this.blank() });
  }

  /** Opens a sample at once, then brings in its ready-made voices, first in Telugu and then in the other languages. */
  async openSample({ id, episode, script }: Sample) {
    this.showStudio();
    this.open(episode, script);
    const { signal } = this.session;
    try {
      const pack = await this.deps.api.samplePack(id, signal);
      const original = Object.fromEntries(linesOf(episode).map((line) => [line.id, line.text]));
      const languages = Object.keys(pack.episodes) as Language[];
      languages.sort((a, b) => Number(b === episode.language) - Number(a === episode.language));
      for (const language of languages) {
        const ready = language === episode.language ? episode : pack.episodes[language]!;
        const clips = pack.clips[language] ?? {};
        const keys = await Promise.all(linesOf(ready).map(async (line) => {
          const key = clipKey(emptyProject(), ready, line)!;
          await this.deps.clips.put(key, await this.deps.api.sampleClip(clips[line.id].file, signal));
          return key;
        }));
        if (signal.aborted) return;
        const checks = Object.fromEntries(Object.entries(clips).map(([lineId, clip]) => [lineId, clip.check]));
        this.set({
          have: new Set([...this.state.have, ...keys]),
          project: addReady(this.state.project, ready, checks, language === episode.language ? undefined : original),
        });
      }
    } catch {
      // The story is open either way. Without the ready-made files, the voices can be made as usual.
    }
  }

  startOver() {
    this.newSession();
    void this.deps.clips.remove([...this.state.have]);
    this.set({ project: emptyProject(), have: new Set(), cooking: false, ...this.blank() });
    this.saveNow();
  }

  private newSession() {
    this.stopWork?.abort();
    this.session.abort();
    this.session = new AbortController();
    this.inFlight.clear();
    this.deps.player.reset();
  }

  private blank(): Partial<State> {
    return { work: null, workError: '', lines: {}, checking: null, renders: {}, renderError: '', packing: null, packError: '', notice: null };
  }

  private async longJob(work: Work, job: (signal: AbortSignal) => Promise<void>) {
    if (this.state.work) return;
    const stop = (this.stopWork = new AbortController());
    this.set({ work, workError: '' });
    try {
      await job(stop.signal);
    } catch (error) {
      if (!stop.signal.aborted) this.set({ workError: messageOf(error) });
    } finally {
      if (this.stopWork === stop && this.state.work) this.set({ work: null });
    }
  }

  cancel = () => {
    this.stopWork?.abort();
    this.set({ work: null });
  };

  // ---- Edits

  edit(change: (episode: Episode) => Episode) {
    const { project } = this.state;
    if (project.active) this.set({ project: editEpisode(project, project.active, change) });
  }

  setMix(patch: Partial<MixOptions>) {
    const { project } = this.state;
    this.set({ project: { ...project, mix: { ...project.mix, ...patch } } });
  }

  addLine(sceneId: string, index: number, characterId: string): string {
    const id = `line-${crypto.randomUUID().slice(0, 8)}`;
    this.edit(insertLine(sceneId, index, { id, characterId, text: '' }));
    return id;
  }

  deleteLine(sceneId: string, line: Line) {
    const language = this.state.project.active;
    const index = this.version?.episode.scenes.find((scene) => scene.id === sceneId)?.lines.findIndex((other) => other.id === line.id) ?? -1;
    if (!language || index < 0) return;
    this.edit(removeLine(line.id));
    this.notify('Line deleted.', {
      undo: () => this.set({ project: editEpisode(this.state.project, language, insertLine(sceneId, index, line)), notice: null }),
    });
  }

  // ---- Languages

  show(active: Language) {
    this.deps.player.stopClip();
    this.set({ project: { ...this.state.project, active }, workError: '', packError: '', renderError: '' });
    this.syncPlayer();
  }

  async translate(to: Language) {
    const { source, versions } = this.state.project;
    const whole = source && versions[source]?.episode;
    if (!whole) return;
    const episode = { ...whole, scenes: whole.scenes.map((scene) => ({ ...scene, lines: scene.lines.filter((line) => line.text.trim()) })) };
    await this.longJob({ kind: 'translate', to }, async (signal) => {
      const translated = await this.deps.api.translate({ episode, to }, signal);
      if (signal.aborted) return;
      if (translated.language !== to) throw new Error('The translation came back in the wrong language. Try again.');
      this.set({ project: addTranslation(this.state.project, translated, episode) });
      this.syncPlayer();
      this.notify(`${LANGUAGES[to]} text is ready. Read it before you make the voices.`);
    });
  }

  removeLanguage(language: Language) {
    const { [language]: _gone, ...renders } = this.state.renders;
    this.set({ project: removeVersion(this.state.project, language), renders });
    this.syncPlayer();
  }

  // ---- Voices

  private find(language: Language, lineId: string) {
    const version = this.state.project.versions[language];
    const line = version && linesOf(version.episode).find((other) => other.id === lineId);
    return version && line ? { version, line } : null;
  }

  /** Makes the clip for a line unless the browser already has it. `again` asks for a new take. */
  private async makeClip(language: Language, lineId: string, signal: AbortSignal, again = false) {
    const found = this.find(language, lineId);
    if (!found) return;
    const { version, line } = found;
    const { project, have } = this.state;
    const key = clipKey(project, version.episode, line, again ? 1 : 0);
    const voice = voiceOf(version.episode, line);
    if (!key || !voice) throw new Error('This line has no text. Write something, or delete the line.');
    if (line.text.trim().length > LIMITS.lineChars) throw new Error(`This line is over ${LIMITS.lineChars} characters. Split it into two lines.`);
    if (!have.has(key)) {
      let job = this.inFlight.get(key);
      if (!job) {
        const session = this.session.signal;
        const { aged: _browserOnly, ...plain } = voice;
        job = (async () => {
          const take = takeNumber(project, version.episode, line) + (again ? 1 : 0);
          const request = { text: line.text.trim(), language, voice: plain, ...(line.emotion && { emotion: line.emotion }), ...(take && { take }) };
          const audio = await this.deps.api.speak(request, signal);
          if (session.aborted) return;
          await this.deps.clips.put(key, audio);
          if (!session.aborted) this.set({ have: new Set(this.state.have).add(key) });
        })().finally(() => this.inFlight.delete(key));
        this.inFlight.set(key, job);
      }
      await job;
    }
    const now = this.state.project;
    const latest = now.versions[language];
    if (!latest || !this.state.have.has(key)) return;
    const next = again ? addTake(now, version.episode, line) : now;
    this.set({ project: { ...next, versions: { ...next.versions, [language]: { ...latest, made: { ...latest.made, [lineId]: key } } } } });
  }

  /** Makes every missing or out-of-date clip in the version on screen. Finished clips are kept if it is stopped. */
  async makeVoices() {
    const { project, have } = this.state;
    const language = project.active;
    const version = this.version;
    if (!language || !version || this.state.work) return;
    const lines = linesToMake(project, version, have);
    let lastError = '';
    let gaveUp = false;
    await this.longJob({ kind: 'make', language, done: 0, failed: 0, total: lines.length }, async (signal) => {
      const count = (name: 'done' | 'failed') => {
        const { work } = this.state;
        if (!signal.aborted && work?.kind === 'make') this.set({ work: { ...work, [name]: work[name] + 1 } });
      };
      for (const line of lines) this.setLineStatus(lineRef(language, line.id), undefined);
      const session = this.session.signal;
      const result = await runQueue(lines, (line) => this.makeClip(language, line.id, signal), {
        limit: 3, signal, stopAfter: 3,
        onStart: (line) => this.setLineStatus(lineRef(language, line.id), { busy: 'making' }),
        onDone: (line) => { this.setLineStatus(lineRef(language, line.id), undefined); count('done'); },
        onFail: (line, error) => {
          lastError = messageOf(error);
          this.setLineStatus(lineRef(language, line.id), { error: lastError });
          count('failed');
        },
      });
      if (session.aborted) return;
      gaveUp = result.gaveUp && result.skipped > 0;
      if (signal.aborted) {
        for (const line of lines) if (this.state.lines[lineRef(language, line.id)]?.busy) this.setLineStatus(lineRef(language, line.id), undefined);
      }
      const latest = this.state.project.versions[language];
      if (result.done && latest && !signal.aborted) {
        this.set({ project: { ...this.state.project, versions: { ...this.state.project.versions, [language]: { ...latest, voiced: true } } } });
      }
      if (gaveUp) throw new Error(`Stopped after 3 lines failed in a row. ${lastError}`);
      if (signal.aborted && result.done) this.notify('Stopped. The voices already made are kept.');
      else if (result.failed) this.notify(`${result.failed} of ${lines.length} lines failed. You can try only those again.`, { bad: true });
    });
    void this.checkVoices(language);
  }

  async makeAgain(lineId: string) {
    const language = this.state.project.active;
    if (!language) return;
    const ref = lineRef(language, lineId);
    if (this.state.lines[ref]?.busy) return;
    const found = this.find(language, lineId);
    // A changed or missing line needs its first clip, not a second take.
    const again = Boolean(found && clipState(this.state.project, found.version, found.line, this.state.have) === 'current');
    const session = this.session.signal;
    this.setLineStatus(ref, { busy: 'making' });
    try {
      await this.makeClip(language, lineId, session, again);
      if (session.aborted) return;
      this.setLineStatus(ref, undefined);
      void this.checkVoices(language);
    } catch (error) {
      if (!session.aborted) this.setLineStatus(ref, isStop(error) ? undefined : { error: messageOf(error) });
    }
  }

  /** Plays one line, making its clip first if needed. A second press stops it. */
  async hearLine(lineId: string) {
    const language = this.state.project.active;
    if (!language) return;
    const ref = lineRef(language, lineId);
    const busy = this.state.lines[ref]?.busy;
    if (busy === 'playing') return this.deps.player.stopClip();
    if (busy) return;
    this.deps.player.unlock();
    const session = this.session.signal;
    this.setLineStatus(ref, { busy: 'making' });
    try {
      await this.makeClip(language, lineId, session);
      const found = this.find(language, lineId);
      const key = found && clipKey(this.state.project, found.version.episode, found.line);
      const clip = key && (await this.deps.clips.get(key));
      if (session.aborted || !found) return;
      if (!clip) throw new Error('This recording is no longer saved in the browser. Make it again.');
      const { effect: _none, ...line } = found.line;
      const { renderEpisode } = await this.deps.engine();
      const alone = { ...found.version.episode, scenes: [{ ...found.version.episode.scenes[0], lines: [line] }] };
      const { voices, timeline: [spoken] } = await renderEpisode(alone, { [lineId]: clip }, { voice: 1, music: 0, effects: 0, gapSeconds: 0 });
      if (session.aborted || this.state.project.active !== language) return this.setLineStatus(ref, undefined);
      this.setLineStatus(ref, { busy: 'playing' });
      await this.deps.player.playClip(voices[line.characterId], spoken.start, spoken.end - spoken.start + 0.1);
      if (!session.aborted) this.setLineStatus(ref, undefined);
    } catch (error) {
      if (!session.aborted) this.setLineStatus(ref, isStop(error) ? undefined : { error: messageOf(error) });
    }
  }

  // ---- Listening back. This never blocks anything.

  private unchecked(language: Language) {
    const { project, have } = this.state;
    const version = project.versions[language];
    if (!version) return [];
    return linesOf(version.episode).flatMap((line) => {
      const key = clipKey(project, version.episode, line);
      return key && have.has(key) && !project.checks[key] ? [{ key, text: line.text.trim() }] : [];
    });
  }

  /** Lines whose recording may have wrong words, and how many were never checked. */
  checkCounts(language: Language) {
    const { project, have } = this.state;
    const version = project.versions[language];
    const flagged = !version ? [] : linesOf(version.episode).filter((line) => {
      const key = clipKey(project, version.episode, line);
      const check = key && have.has(key) ? project.checks[key] : undefined;
      return check && !check.ok && !check.dismissed;
    }).map((line) => line.id);
    return { flagged, unchecked: this.unchecked(language).length };
  }

  async checkVoices(language: Language) {
    if (this.state.checking) {
      this.checkAgain = true;
      return;
    }
    const jobs = this.unchecked(language);
    if (!jobs.length) return;
    const { signal } = this.session;
    this.set({ checking: { done: 0, total: jobs.length } });
    const step = () => {
      const { checking } = this.state;
      if (!signal.aborted && checking) this.set({ checking: { ...checking, done: checking.done + 1 } });
    };
    await runQueue(jobs, async ({ key, text }) => {
      const clip = await this.deps.clips.get(key);
      if (!clip) return;
      const result = await this.deps.api.check(clip, text, language, signal);
      if (!signal.aborted) this.saveCheck(key, result);
    }, { limit: 3, signal, stopAfter: 3, onDone: step, onFail: step });
    if (signal.aborted) return;
    this.set({ checking: null });
    if (this.checkAgain) {
      this.checkAgain = false;
      if (this.state.project.active) void this.checkVoices(this.state.project.active);
    }
  }

  private saveCheck(key: ClipKey, result: SavedCheck) {
    const { project } = this.state;
    this.set({ project: { ...project, checks: { ...project.checks, [key]: result } } });
  }

  acceptLine(lineId: string) {
    const language = this.state.project.active;
    const found = language && this.find(language, lineId);
    const key = found && clipKey(this.state.project, found.version.episode, found.line);
    const check = key && this.state.project.checks[key];
    if (key && check) this.saveCheck(key, { ...check, dismissed: true });
  }

  // ---- Mixing. The version on screen goes first, then the others, so switching language is instant.

  private renderSoon() {
    clearTimeout(this.renderTimer);
    this.renderTimer = setTimeout(() => void this.renderNext(), RENDER_WAIT_MS);
  }

  private nextRender(): { language: Language; version: Version; signature: string } | null {
    const { project, have, work, renders } = this.state;
    const languages = Object.keys(project.versions) as Language[];
    languages.sort((a, b) => Number(b === project.active) - Number(a === project.active));
    for (const language of languages) {
      const version = project.versions[language]!;
      if ((work?.kind === 'make' && work.language === language) || !isListenable(project, version, have)) continue;
      const signature = renderSignature(project, version, have);
      if (signature && signature !== renders[language]?.signature && signature !== this.failedRender) return { language, version, signature };
    }
    return null;
  }

  private async clipsFor(version: Version) {
    const { project, have } = this.state;
    const clips: Record<string, ArrayBuffer> = {};
    const lost: ClipKey[] = [];
    for (const line of linesOf(version.episode)) {
      const key = playableKey(project, version, line, have);
      if (!key) continue;
      const clip = await this.deps.clips.get(key);
      if (clip) clips[line.id] = clip;
      else lost.push(key);
    }
    if (lost.length) {
      this.set({ have: new Set([...this.state.have].filter((key) => !lost.includes(key))) });
      throw new Error('Some recordings are no longer saved in this browser. Make the missing voices again.');
    }
    return clips;
  }

  private async renderNext() {
    if (this.state.rendering) return;
    const next = this.nextRender();
    if (!next) return;
    const { language, version, signature } = next;
    const session = this.session.signal;
    this.set({ rendering: language, renderError: '' });
    try {
      const { project, have } = this.state;
      const episode = playableEpisode(project, version, have);
      const clips = await this.clipsFor(version);
      const { renderEpisode } = await this.deps.engine();
      // Only the final mix is kept. Separate tracks for every language would fill a phone's memory.
      const rendered = await renderEpisode(episode, clips, project.mix);
      const { mix, timeline, duration } = rendered;
      if (!session.aborted) this.set({ renders: { ...this.state.renders, [language]: { signature, track: { audio: mix, timeline, duration, waves: wavesOf(rendered) } } } });
    } catch (error) {
      this.failedRender = signature;
      if (!session.aborted) this.set({ renderError: messageOf(error) });
    }
    this.set({ rendering: null });
    if (!this.state.work) this.showStudio();
    this.syncPlayer();
    this.renderSoon();
  }

  retryRender = () => {
    this.failedRender = '';
    this.set({ renderError: '' });
    this.renderSoon();
  };

  private syncPlayer() {
    const { active } = this.state.project;
    this.deps.player.load((active && this.state.renders[active]?.track) || null);
  }

  // ---- Files

  async download(kind: FileKind) {
    const version = this.version;
    if (!version || this.state.packing) return;
    const session = this.session.signal;
    this.set({ packing: kind, packError: '' });
    try {
      const { project, have } = this.state;
      const engine = await this.deps.engine();
      const { language } = version.episode;
      const name = `${fileName(version.episode)} (${LANGUAGES[language]})`;
      const ready = this.state.renders[language];
      const fresh = ready?.signature === renderSignature(project, version, have) ? ready : undefined;
      let file: Blob;
      if (kind === 'mp3' && fresh) {
        file = await engine.toMp3(fresh.track.audio);
      } else {
        const episode = playableEpisode(project, version, have);
        const rendered = await engine.renderEpisode(episode, await this.clipsFor(version), project.mix);
        file = kind === 'zip' ? await engine.buildZip(episode, rendered)
          : await engine.toMp3(kind === 'voices' ? joinVoices(rendered) : kind === 'mp3' ? rendered.mix : rendered[kind]);
      }
      if (session.aborted) return;
      const part = kind === 'voices' ? ' - voices only' : kind === 'music' ? ' - music only' : kind === 'effects' ? ' - effects only' : '';
      this.deps.download(file, `${name}${part}.${kind === 'zip' ? 'zip' : 'mp3'}`);
      this.set({ packing: null });
      this.notify(`${kind === 'zip' ? 'ZIP' : 'MP3'} saved to your downloads.`);
    } catch (error) {
      if (!session.aborted) this.set({ packing: null, packError: messageOf(error) });
    }
  }

  /** Subtitles timed to the mix on screen, in its own language or another one. */
  async downloadSubtitles(to: SubtitleLanguage) {
    const version = this.version;
    const timeline = version && this.state.renders[version.episode.language]?.track.timeline;
    if (!version || !timeline || this.state.packing) return;
    const session = this.session.signal;
    const { language } = version.episode;
    this.set({ packing: 'srt', packError: '' });
    try {
      const lines = to === language ? timeline.map(({ text }) => text)
        : await this.deps.api.subtitles({ lines: timeline.map(({ text }) => text), from: language, to }, session);
      const { toSrt } = await this.deps.engine();
      if (session.aborted) return;
      const file = new Blob([toSrt(timeline.map((line, i) => ({ ...line, text: lines[i] })))], { type: 'application/x-subrip' });
      this.deps.download(file, `${fileName(version.episode)} - subtitles (${SUBTITLE_LANGUAGES[to]}).srt`);
      this.set({ packing: null });
      this.notify(`${SUBTITLE_LANGUAGES[to]} subtitles saved to your downloads.`);
    } catch (error) {
      if (!session.aborted) this.set({ packing: null, packError: messageOf(error) });
    }
  }
}
