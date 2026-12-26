import type { Effect, Episode, Mood, TimedLine } from '../types';

export interface Span { start: number; end: number }
export interface SceneSpan extends Span { mood: Mood; id: string }
export interface PlacedEffect { effect: Effect; at: number; lineId: string }
export interface Plan { duration: number; timeline: TimedLine[]; scenes: SceneSpan[]; effects: PlacedEffect[]; speech: Span[] }

const INTRO = 2.4;
const OUTRO = 3.6;
const SCENE_PAUSE = 2;
const EFFECT_OFFSET = 0.1;
/** Seconds an effect plays alone before its line starts. */
export const EFFECT_LEAD: Record<Effect, number> = {
  pop: 0.3, whoosh: 0.85, bell: 1.2, heartbeat: 1.7, wind: 1.6, thunder: 1.6, conch: 2.2,
};

/** Places every line that has a clip. `lengths` holds clip seconds by line ID. */
export function planEpisode(episode: Episode, lengths: Record<string, number>, gapSeconds: number): Plan {
  const gap = Number.isFinite(gapSeconds) ? Math.min(10, Math.max(0, gapSeconds)) : 0.4;
  const timeline: TimedLine[] = [];
  const scenes: SceneSpan[] = [];
  const effects: PlacedEffect[] = [];
  let end = 0; // where the previous line stopped
  for (const scene of episode.scenes) {
    const lines = scene.lines.filter((l) => lengths[l.id] > 0);
    if (!lines.length) continue;
    const boundary = scenes.length ? end + 0.5 : 0;
    if (scenes.length) scenes[scenes.length - 1].end = boundary;
    scenes.push({ id: scene.id, mood: scene.mood, start: boundary, end: 0 });
    lines.forEach((line, i) => {
      let pause = i ? gap : timeline.length ? gap + SCENE_PAUSE : INTRO;
      if (line.effect) {
        pause = Math.max(pause, EFFECT_LEAD[line.effect] + EFFECT_OFFSET);
        effects.push({ effect: line.effect, lineId: line.id, at: end + pause - EFFECT_LEAD[line.effect] });
      }
      const start = end + pause;
      end = start + lengths[line.id];
      timeline.push({ lineId: line.id, characterId: line.characterId, text: line.text, start, end });
    });
  }
  const duration = timeline.length ? end + OUTRO : 0;
  if (scenes.length) scenes[scenes.length - 1].end = duration;
  return { duration, timeline, scenes, effects, speech: timeline.map(({ start, end }) => ({ start, end })) };
}

/** Joins spans separated by less than `gap`, so the music does not pump between quick lines. */
export function mergeSpans(spans: Span[], gap: number): Span[] {
  const out: Span[] = [];
  for (const s of [...spans].sort((a, b) => a.start - b.start)) {
    const last = out[out.length - 1];
    if (last && s.start - last.end < gap) last.end = Math.max(last.end, s.end);
    else out.push({ ...s });
  }
  return out;
}

/** Breakpoints of a 0 to 1 "someone is speaking" envelope: fully 1 for all speech. */
export function speechEnvelope(speech: Span[], attack: number, release: number, hold: number): [time: number, amount: number][] {
  const points: [number, number][] = [[0, 0]];
  for (const s of mergeSpans(speech, Math.max(hold, attack + release))) {
    points.push([Math.max(0, s.start - attack), 0], [s.start, 1], [s.end, 1], [s.end + release, 0]);
  }
  return points;
}

/** The silent stretches between spans, at least `min` seconds long. */
export function freeWindows(speech: Span[], start: number, end: number, min: number): Span[] {
  const out: Span[] = [];
  let at = start;
  for (const s of mergeSpans(speech, 0)) {
    if (s.end <= start || s.start >= end) continue;
    if (s.start - at >= min) out.push({ start: at, end: s.start });
    at = Math.max(at, s.end);
  }
  if (end - at >= min) out.push({ start: at, end });
  return out;
}
