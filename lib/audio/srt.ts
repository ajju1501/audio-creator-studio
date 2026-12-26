import type { ToSrt } from '../types';

const ROW = 42; // letters per row, two rows per cue
const CUE = ROW * 2;
const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
const letters = (text: string) => [...segmenter.segment(text)].map((s) => s.segment);
const size = (text: string) => letters(text).length;

function stamp(seconds: number): string {
  const ms = Math.max(0, Math.round(seconds * 1000));
  const p = (n: number, w = 2) => String(Math.floor(n)).padStart(w, '0');
  return `${p(ms / 3600000)}:${p((ms / 60000) % 60)}:${p((ms / 1000) % 60)},${p(ms % 1000, 3)}`;
}

/** Packs words into pieces of at most `max` letters. Breaks a word only when it alone is too long. */
function pack(text: string, max: number): string[] {
  const out: string[] = [];
  let now = '';
  for (const word of text.split(' ')) {
    if (now && size(now) + 1 + size(word) > max) { out.push(now); now = ''; }
    if (size(word) > max) {
      const l = letters(word);
      for (let i = 0; i < l.length; i += max) out.push(l.slice(i, i + max).join(''));
      now = out.pop()!;
    } else now = now ? `${now} ${word}` : word;
  }
  if (now) out.push(now);
  return out;
}

/** Splits text into cues, at sentence ends and then commas where possible. */
export function splitCues(text: string): string[] {
  const clean = text.replace(/-->/g, '→').replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  if (size(clean) <= CUE) return [clean];
  const cues: string[] = [];
  let now = '';
  const add = (part: string) => {
    if (now && size(now) + 1 + size(part) <= CUE) now += ` ${part}`;
    else { if (now) cues.push(now); now = part; }
  };
  for (const sentence of clean.split(/(?<=[.!?।॥…]["'”’)]*) /u)) {
    if (size(sentence) <= CUE) { add(sentence); continue; }
    for (const clause of sentence.split(/(?<=[,;:—–]) /u)) {
      if (size(clause) <= CUE) { add(clause); continue; }
      // Even pieces, so the last cue is not one lonely word.
      const even = Math.ceil(size(clause) / Math.ceil(size(clause) / CUE)) + 8;
      pack(clause, Math.min(CUE, even)).forEach(add);
    }
  }
  if (now) cues.push(now);
  return cues;
}

function rows(cue: string): string {
  if (size(cue) <= ROW) return cue;
  const words = cue.split(' ');
  let best = '';
  let score = Infinity;
  for (let i = 1; i < words.length; i++) {
    const [a, b] = [words.slice(0, i).join(' '), words.slice(i).join(' ')];
    const longest = Math.max(size(a), size(b));
    if (longest < score) { score = longest; best = `${a}\n${b}`; }
  }
  return best || pack(cue, ROW).join('\n');
}

export const toSrt: ToSrt = (timeline) => {
  const out: string[] = [];
  for (const line of [...timeline].sort((a, b) => a.start - b.start)) {
    const cues = splitCues(line.text);
    const total = cues.reduce((n, c) => n + size(c), 0);
    let done = 0;
    for (const cue of cues) {
      const at = (n: number) => stamp(line.start + ((line.end - line.start) * n) / total);
      out.push(`${out.length + 1}\n${at(done)} --> ${at((done += size(cue)))}\n${rows(cue)}\n`);
    }
  }
  return out.join('\n');
};
