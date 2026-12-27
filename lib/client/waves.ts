// Small pictures of the sound for the timeline, and joining the voice tracks into one.
import type { Episode, RenderedEpisode, TimedLine } from '../types';

export const POINTS = 720;
export interface Waves { voice: number[]; music: number[]; effects: number[] }

/** The loudest moment in each slice of the audio, from 0 to 1. Quiet tracks are scaled up so their shape can be seen. */
export function peaksOf(tracks: AudioBuffer[], points = POINTS): number[] {
  const peaks = new Array<number>(points).fill(0);
  for (const track of tracks) {
    const data = track.getChannelData(0);
    const size = data.length / points;
    for (let i = 0; i < points; i++) {
      const end = Math.min(data.length, Math.floor((i + 1) * size));
      for (let at = Math.floor(i * size); at < end; at += 4) peaks[i] = Math.max(peaks[i], Math.abs(data[at]));
    }
  }
  const top = Math.max(...peaks);
  return top > 0.001 ? peaks.map((peak) => Math.round((peak / top) * 100) / 100) : peaks;
}

export const wavesOf = ({ voices, music, effects }: RenderedEpisode): Waves =>
  ({ voice: peaksOf(Object.values(voices)), music: peaksOf([music]), effects: peaksOf([effects]) });

/** A closed shape, mirrored around the middle, in a box POINTS wide and 100 high. */
export function wavePath(peaks: number[], from = 0, to = peaks.length): string {
  const first = Math.max(0, Math.floor(from));
  const last = Math.min(peaks.length, Math.ceil(to));
  if (last - first < 2) return '';
  const top: string[] = [];
  const bottom: string[] = [];
  for (let i = first; i < last; i++) {
    const half = Math.max(0.8, peaks[i] * 44);
    top.push(`${i} ${(50 - half).toFixed(1)}`);
    bottom.unshift(`${i} ${(50 + half).toFixed(1)}`);
  }
  return `M${[...top, ...bottom].join('L')}Z`;
}

export function joinVoices(rendered: RenderedEpisode): AudioBuffer {
  const { length, sampleRate, numberOfChannels } = rendered.mix;
  const joined = new AudioBuffer({ length, sampleRate, numberOfChannels });
  for (const track of Object.values(rendered.voices)) {
    for (let channel = 0; channel < numberOfChannels; channel++) {
      const from = track.getChannelData(Math.min(channel, track.numberOfChannels - 1));
      const into = joined.getChannelData(channel);
      for (let i = 0; i < Math.min(from.length, length); i++) into[i] += from[i];
    }
  }
  return joined;
}

/** A guess at the timing, to show the shape of the episode before any voice is made. */
export function guessTimeline(episode: Episode, gapSeconds: number): { timeline: TimedLine[]; duration: number } {
  let at = 1;
  const timeline = episode.scenes.flatMap((scene) => scene.lines).filter((line) => line.text.trim()).map((line) => {
    const { pace } = episode.characters.find((c) => c.id === line.characterId)?.voice ?? { pace: 1 };
    const start = at;
    const end = start + Math.max(0.8, [...line.text].length / 13 / pace);
    at = end + gapSeconds;
    return { lineId: line.id, characterId: line.characterId, text: line.text, start, end };
  });
  return { timeline, duration: at + 1.5 };
}

/** Which word is being said, counted from 0, or -1 outside the line. A close guess: longer words take longer to say. */
export function wordAt(text: string, start: number, end: number, now: number): number {
  if (now < start || now >= end) return -1;
  const sizes = text.trim().split(/\s+/).map((word) => [...word].length + 1);
  let left = ((now - start) / (end - start)) * sizes.reduce((sum, size) => sum + size, 0);
  const at = sizes.findIndex((size) => (left -= size) < 0);
  return at < 0 ? sizes.length - 1 : at;
}
