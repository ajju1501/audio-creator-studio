// Plays the finished episode and single lines through Web Audio.
import { lineAt, samePlace } from './project';
import type { TimedLine } from '../types';
import type { Waves } from './waves';

export interface Track { audio: AudioBuffer; timeline: TimedLine[]; duration: number; waves: Waves }
type Listener = () => void;

export class Player {
  playing = false;
  position = 0;
  lineId: string | undefined;
  private track: Track | null = null;
  private context: AudioContext | undefined;
  private source: AudioBufferSourceNode | undefined;
  private oneShot: AudioBufferSourceNode | undefined;
  private startedAt = 0;
  private frame = 0;
  private place: { timeline: TimedLine[]; seconds: number } | undefined;
  private listeners = new Set<Listener>();

  subscribe = (listener: Listener) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };
  private tell() { for (const listener of this.listeners) listener(); }

  /** Call this directly from a tap or key press, or phones will keep the sound blocked. */
  unlock(): AudioContext {
    if (!this.context) {
      this.context = new AudioContext();
      // Lets an iPhone play sound with the silent switch on.
      const session = (navigator as { audioSession?: { type: string } }).audioSession;
      if (session) session.type = 'playback';
    }
    if (this.context.state !== 'running') void this.context.resume();
    return this.context;
  }

  get duration() { return this.track?.duration ?? 0; }

  /** Swaps the audio and stays at the same line of the story, playing or not. */
  load(track: Track | null) {
    if (track === this.track) return;
    if (this.track) this.place = { timeline: this.track.timeline, seconds: this.now() };
    const place = track && this.place ? samePlace(this.place.timeline, track.timeline, this.place.seconds) : 0;
    const wasPlaying = this.playing;
    this.halt();
    this.track = track;
    this.seek(place);
    if (track && wasPlaying) this.play();
  }

  /** Forgets everything, for a new episode. */
  reset() {
    this.load(null);
    this.stopClip();
    this.place = undefined;
  }

  play() {
    if (!this.track) return;
    const context = this.unlock();
    this.stopClip();
    this.halt();
    if (this.position >= this.track.duration - 0.05) this.position = 0;
    const source = context.createBufferSource();
    source.buffer = this.track.audio;
    source.connect(context.destination);
    source.onended = () => {
      if (this.source !== source) return;
      this.halt();
      this.position = this.duration;
      this.tell();
    };
    source.start(0, this.position);
    this.source = source;
    this.startedAt = context.currentTime - this.position;
    this.playing = true;
    this.tick();
  }

  pause() {
    this.position = this.now();
    this.halt();
    this.tell();
  }

  seek(seconds: number) {
    this.position = Math.min(Math.max(seconds, 0), this.duration);
    this.lineId = this.track ? lineAt(this.track.timeline, this.position)?.lineId : undefined;
    if (this.playing) this.play();
    else this.tell();
  }

  /** Plays part of a recording by itself and resolves when it ends or is stopped. */
  playClip(audio: AudioBuffer, from = 0, seconds = audio.duration): Promise<void> {
    if (this.playing) this.pause();
    this.stopClip();
    const context = this.unlock();
    const source = context.createBufferSource();
    source.buffer = audio;
    source.connect(context.destination);
    this.oneShot = source;
    return new Promise((resolve) => {
      source.onended = () => resolve();
      source.start(0, from, seconds);
    });
  }

  stopClip() {
    this.oneShot?.stop();
    this.oneShot = undefined;
  }

  private now() {
    return this.playing && this.context ? Math.min(this.context.currentTime - this.startedAt, this.duration) : this.position;
  }

  private halt() {
    cancelAnimationFrame(this.frame);
    const source = this.source;
    this.source = undefined;
    this.playing = false;
    source?.stop();
  }

  private tick = () => {
    this.position = this.now();
    this.lineId = this.track ? lineAt(this.track.timeline, this.position)?.lineId : undefined;
    this.tell();
    if (this.playing) this.frame = requestAnimationFrame(this.tick);
  };
}
