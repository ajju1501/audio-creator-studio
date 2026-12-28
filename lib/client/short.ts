// Turns an episode into a vertical video for YouTube Shorts and Reels, drawn and encoded in the visitor's own browser.
import type { Episode, TimedLine } from '../types';
import type { Track } from './player';
import { lineAt } from './project';
import { wordAt } from './waves';

export const SHORT_SECONDS = 60;
const FPS = 30;
const W = 720; // Everything is drawn on a 720 x 1280 page and scaled up to the size of the video.
const H = 1280;
const INK = '#121212';
const YELLOW = '#ffd91a';
/** The colours of the cast, as in globals.css, each with a colour for the star behind the face. */
const DYES = [['#2038ff', '#ffd91a'], ['#ff8cc6', '#2038ff'], ['#00b27a', '#ffd91a'], ['#ffd91a', '#ff3d22'], ['#ff7a5c', '#ffd91a'], ['#b39bff', '#ffd91a'], ['#4fd0f5', '#ff8cc6'], ['#c9c4b5', '#ffd91a']];

/** The part of the episode that fits in a Short. It starts just before a line and never stops in the middle of one, unless that line is longer than a Short. */
export function cutFor(timeline: TimedLine[], duration: number, fromLine?: string, most = SHORT_SECONDS): { start: number; end: number } {
  const first = Math.max(0, timeline.findIndex((line) => line.lineId === fromLine));
  const start = first ? Math.max(timeline[first - 1].end, timeline[first].start - 0.4) : 0;
  if (duration - start <= most) return { start, end: duration };
  const last = timeline.slice(first).filter((line) => line.end + 0.5 <= start + most).at(-1);
  if (!last) return { start, end: start + most };
  const next = timeline[timeline.indexOf(last) + 1];
  return { start, end: Math.min(last.end + 0.5, Math.max(last.end, next?.start ?? duration)) };
}

/** Breaks words into rows that fit the width. */
export function rowsOf(words: string[], most: number, widthOf: (text: string) => number): string[][] {
  const rows: string[][] = [];
  for (const word of words) {
    const row = rows.at(-1);
    if (row && widthOf([...row, word].join(' ')) <= most) row.push(word);
    else rows.push([word]);
  }
  return rows;
}

const picture = async (src: string) => {
  const image = new Image();
  image.src = src;
  await image.decode();
  return image;
};

/** How loud each frame of the video is, from the finished mix. */
function levels({ audio }: Track): Float32Array {
  const data = audio.getChannelData(0);
  const size = audio.sampleRate / FPS;
  return Float32Array.from({ length: Math.ceil(data.length / size) }, (_, i) => {
    let sum = 0;
    let n = 0;
    for (let at = Math.floor(i * size); at < Math.min(data.length, (i + 1) * size); at += 4, n++) sum += data[at] ** 2;
    return Math.sqrt(sum / (n || 1));
  });
}

type Pen = CanvasRenderingContext2D;

/** A drawing of the Short at any moment of the episode. */
async function painter(pen: Pen, episode: Episode, track: Track) {
  const style = getComputedStyle(document.documentElement);
  const english = episode.language === 'en-IN';
  const head = (size: number) => `${english ? 400 : 800} ${size}px ${style.getPropertyValue('--head')}`;
  const text = (size: number) => `800 ${size}px ${style.getPropertyValue('--text')}`;
  const words = track.timeline.map((line) => line.text).join(' ') + episode.characters.map(({ name }) => name).join(' ');
  await Promise.all([document.fonts.load(head(60), `${episode.title}Aa`), document.fonts.load(text(50), `${words}Aa`)]).catch(() => { /* The device's own letters will do. */ });
  const faces = new Map(await Promise.all([...new Set(episode.characters.map(({ role }) => role))].map(async (role) =>
    [role, await Promise.all([picture(`/art/faces/${role}.webp`), picture(`/art/faces/${role}-talk.webp`)])] as const)));

  const dots = new OffscreenCanvas(W, H);
  const dot = dots.getContext('2d')!;
  dot.fillStyle = INK;
  for (let y = 0; y < 46; y++) for (let x = 0; x < 30; x++) {
    const size = 7.5 - (x * 0.36 + y * 0.27);
    if (size > 0.6) for (const [cx, cy] of [[x * 17 + (y % 2) * 8.5, y * 15], [W - x * 17 - (y % 2) * 8.5, H - y * 15]]) { dot.beginPath(); dot.arc(cx, cy, size, 0, 7); dot.fill(); }
  }

  const titleRows = (() => {
    for (const size of [76, 64, 54, 44]) {
      pen.font = head(size);
      const rows = rowsOf(episode.title.trim().split(/\s+/), W - 150, (part) => pen.measureText(part).width);
      if (rows.length <= 2) return { size, rows };
    }
    return { size: 44, rows: rowsOf(episode.title.trim().split(/\s+/), W - 150, (part) => pen.measureText(part).width).slice(0, 2) };
  })();
  const SIZE = 50;
  const ROW = 82;
  pen.font = text(SIZE);
  const space = pen.measureText(' ').width;
  const captions = new Map(track.timeline.map((line) => [line.lineId, rowsOf(line.text.trim().split(/\s+/), W - 130, (part) => pen.measureText(part).width)]));
  const loud = levels(track);
  const usual = new Map(track.timeline.map((line) => {
    const own = loud.subarray(Math.floor(line.start * FPS), Math.ceil(line.end * FPS));
    return [line.lineId, own.reduce((sum, level) => sum + level, 0) / (own.length || 1)];
  }));

  /** A strip of paper with words on it, a little crooked. */
  const strip = (words: string, x: number, y: number, font: string, size: number, paper: string, ink: string, turn = 0, height = 1.42) => {
    pen.save();
    pen.font = font;
    const width = pen.measureText(words).width + size * 0.7;
    pen.translate(x, y);
    pen.rotate(turn);
    pen.fillStyle = 'rgb(0 0 0 / 0.28)';
    pen.fillRect(-width / 2 + 5, (-size * height) / 2 + 6, width, size * height);
    pen.fillStyle = paper;
    pen.fillRect(-width / 2, (-size * height) / 2, width, size * height);
    pen.fillStyle = ink;
    pen.fillText(words, 0, size * 0.04);
    pen.restore();
  };

  return (now: number, start: number) => {
    const { timeline } = track;
    const line = lineAt(timeline, now) ?? timeline[0];
    const at = timeline.indexOf(line);
    const index = Math.max(0, episode.characters.findIndex(({ id }) => id === line.characterId));
    const character = episode.characters[index];
    const [paper, star] = DYES[index % DYES.length];
    let since = at; // The first line this person says in a row, so they only walk in once.
    while (since > 0 && timeline[since - 1].characterId === line.characterId) since--;
    const stepped = Math.floor(now * 12) / 12; // Cut-out animation moves in steps.
    const speaking = now >= line.start && now < line.end;

    pen.save();
    pen.scale(pen.canvas.width / W, pen.canvas.height / H);
    pen.textAlign = 'center';
    pen.textBaseline = 'middle';
    pen.fillStyle = paper;
    pen.fillRect(0, 0, W, H);
    pen.globalAlpha = 0.16;
    pen.drawImage(dots, 0, 0);
    pen.globalAlpha = 1;

    const arrived = Math.min(1, Math.max(0, (stepped - Math.max(start, timeline[since].start - 0.12)) / 0.3));
    const into = since === 0 || timeline[since].start < start ? 1 : 1 - (1 - arrived) ** 3;
    pen.save();
    pen.translate(W / 2, 545);
    pen.rotate(stepped * 0.1);
    pen.beginPath();
    for (let i = 0; i < 40; i++) pen.lineTo(Math.cos((i * Math.PI) / 20) * (i % 2 ? 262 : 335), Math.sin((i * Math.PI) / 20) * (i % 2 ? 262 : 335));
    pen.fillStyle = star;
    pen.fill();
    pen.restore();

    const frame = Math.floor(now * FPS);
    const level = loud.subarray(Math.max(0, frame - 1), frame + 2).reduce((most, one) => Math.max(most, one), 0);
    const open = speaking && level > usual.get(line.lineId)! * 0.95;
    const twin = episode.characters.slice(0, index).filter(({ role }) => role === character.role).length % 2 === 1;
    const face = faces.get(character.role)![open ? 1 : 0];
    pen.save();
    pen.translate(W / 2, 570 + (1 - into) * 700 - (open ? 10 : 0));
    pen.rotate(Math.sin(Math.floor(now * 4) * 1.7) * (speaking ? 0.035 : 0.01));
    if (twin) pen.scale(-1, 1);
    pen.shadowColor = 'rgb(0 0 0 / 0.35)';
    pen.shadowOffsetX = pen.shadowOffsetY = 9;
    pen.shadowBlur = 4;
    pen.drawImage(face, -245, -270, 490, 539);
    pen.restore();

    titleRows.rows.forEach((row, i) => strip(row.join(' '), W / 2, 130 + i * titleRows.size * 1.36, head(titleRows.size), titleRows.size, i % 2 ? '#fff' : INK, i % 2 ? INK : '#fff', i % 2 ? 0.014 : -0.018));

    strip(character.name || 'Narrator', W / 2, 818, text(34), 34, '#fff', INK, -0.03, 1.6);
    const rows = captions.get(line.lineId)!;
    const lit = wordAt(line.text, line.start, line.end, now);
    let count = 0;
    const litRow = lit < 0 ? (now < line.start ? 0 : rows.length - 1) : rows.findIndex((row) => (count += row.length) > lit);
    const most = Math.ceil(rows.length / Math.ceil(rows.length / 3)); // Up to three rows at a time, shared out evenly.
    const page = Math.floor(litRow / most) * most;
    let word = rows.slice(0, page).reduce((sum, row) => sum + row.length, 0);
    pen.font = text(SIZE);
    rows.slice(page, page + most).forEach((row, i) => {
      const y = 902 + i * ROW;
      const width = pen.measureText(row.join(' ')).width;
      pen.fillStyle = INK;
      pen.fillRect((W - width) / 2 - 20, y - ROW / 2, width + 40, ROW + 1);
      let x = (W - width) / 2;
      pen.textAlign = 'left';
      for (const part of row) {
        const wide = pen.measureText(part).width;
        if (word === lit) {
          pen.fillStyle = YELLOW;
          pen.fillRect(x - 8, y - ROW / 2 + 6, wide + 16, ROW - 12);
        }
        pen.fillStyle = word === lit ? INK : '#fff';
        pen.fillText(part, x, y + 2);
        x += wide + space;
        word++;
      }
      pen.textAlign = 'center';
    });
    strip('AI voices · Audio Creator Studio', W / 2, 1210, text(22), 22, '#fff', INK, 0, 1.7);
    pen.restore();
  };
}

/** The part of the mix under the video, faded at both ends when it is cut from a longer episode. */
function soundFor({ audio }: Track, start: number, end: number): AudioBuffer {
  const { sampleRate, numberOfChannels } = audio;
  const from = Math.floor(start * sampleRate);
  const length = Math.max(1, Math.min(audio.length, Math.floor(end * sampleRate)) - from);
  const part = new AudioBuffer({ length, sampleRate, numberOfChannels });
  const fade = (seconds: number) => Math.floor(seconds * sampleRate);
  for (let c = 0; c < numberOfChannels; c++) {
    const data = part.getChannelData(c);
    data.set(audio.getChannelData(c).subarray(from, from + length));
    if (from) for (let i = 0; i < Math.min(length, fade(0.1)); i++) data[i] *= i / fade(0.1);
    if (from + length < audio.length - 1) for (let i = 1; i <= Math.min(length, fade(0.45)); i++) data[length - i] *= i / fade(0.45);
  }
  return part;
}

/** Draws every frame onto the canvas, which can be on screen, and returns the finished MP4. */
export async function makeShort({ episode, track, canvas, cut, small, signal, onProgress }: {
  episode: Episode; track: Track; canvas: HTMLCanvasElement; cut: { start: number; end: number }; small: boolean; signal: AbortSignal; onProgress: (part: number) => void;
}): Promise<Blob> {
  const { AudioBufferSource, BufferTarget, CanvasSource, Mp4OutputFormat, Output, canEncodeAudio, canEncodeVideo } = await import('mediabunny');
  const sizes = small ? [720] : [1080, 720];
  let width = 0;
  for (const size of sizes) if (!width && (await canEncodeVideo('avc', { width: size, height: (size / 9) * 16, bitrate: size * 4500 }).catch(() => false))) width = size;
  if (!width) throw new Error('This browser cannot make videos. Please try the newest Chrome, Edge or Safari.');
  canvas.width = width;
  canvas.height = (width / 9) * 16;
  const pen = canvas.getContext('2d', { alpha: false });
  if (!pen) throw new Error('This browser cannot draw the video. Please try another one.');
  const paint = await painter(pen, episode, track);
  const sound = soundFor(track, cut.start, cut.end);
  const codec = (await canEncodeAudio('aac', { numberOfChannels: sound.numberOfChannels, sampleRate: sound.sampleRate, bitrate: 160_000 })) ? 'aac' : 'opus';
  const target = new BufferTarget();
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target });
  const film = new CanvasSource(canvas, { codec: 'avc', bitrate: width * 4500, keyFrameInterval: 2 });
  const voice = new AudioBufferSource({ codec, bitrate: 160_000 });
  output.addVideoTrack(film, { frameRate: FPS });
  output.addAudioTrack(voice);
  try {
    await output.start();
    const frames = Math.floor((cut.end - cut.start) * FPS);
    let rested = performance.now();
    for (let i = 0; i < frames; i++) {
      signal.throwIfAborted();
      paint(cut.start + i / FPS, cut.start);
      await film.add(i / FPS, 1 / FPS);
      if (performance.now() - rested > 50) { // Lets the page breathe, so Stop always works.
        onProgress(i / frames);
        await new Promise((resolve) => setTimeout(resolve));
        rested = performance.now();
      }
    }
    await voice.add(sound);
    signal.throwIfAborted();
    await output.finalize();
  } catch (error) {
    await output.cancel().catch(() => { /* Already closed. */ });
    throw error;
  }
  return new Blob([target.buffer!], { type: 'video/mp4' });
}
