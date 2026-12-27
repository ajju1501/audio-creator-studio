// Divides a long script into parts that each fit one episode.
import { VOICES_HEADING } from './labels';
import { LIMITS } from './types';

/** A numbered scene heading on a line of its own, in any of our languages. */
export const HEADING = /^(?:\[?\d{1,2}:\d{2}(?::\d{2})?\]?)?[ \t#*_[(]*(?:scene|दृश्य|सीन|प्रवेश|దృశ్యం|సన్నివేశం|సీన్|காட்சி|ದೃಶ್ಯ|രംഗം|দৃশ্য|દ્રશ્ય|દૃશ્ય|ਦ੍ਰਿਸ਼|ଦୃଶ୍ୟ)[ \t]*[-#]?[ \t]*(?:\p{Nd}+|[ivx]+|one|two|three|four|five|six|seven|eight|nine|ten)(?![\p{L}\p{M}\p{Nd}])([^\n]*)$/gimu;

/** The longest script the box takes. */
export const LONGEST_SCRIPT = 60_000;
const PART_CHARS = 6500; // Under the limit, with room for the list of voices.
const PART_LINES = 65; // An episode has up to 80 spoken lines, and stories gain a few when they are read.
const LINE_CHARS = 320; // Longer lines are spoken as several.

const size = (text: string) => [...text].length;
const linesIn = (text: string) => text.split('\n').reduce((sum, line) => sum + (line.trim() ? Math.ceil(size(line) / LINE_CHARS) : 0), 0);

/** Pieces that are never divided further: a line or, when a line is too long, some of its sentences or words. */
function piecesOf(script: string): string[] {
  return script.split(/(?<=\n)/).flatMap((line) => {
    if (size(line) <= PART_CHARS / 4) return [line];
    return line.split(/(?<=[.!?…।॥]\s+)/u).flatMap((sentence) => {
      if (size(sentence) <= PART_CHARS / 4) return [sentence];
      const letters = [...sentence];
      return Array.from({ length: Math.ceil(letters.length / 1000) }, (_, i) => letters.slice(i * 1000, (i + 1) * 1000).join(''));
    });
  });
}

/** One part if the script fits an episode. Otherwise parts of similar length that start at a scene or a gap where possible. No word is lost. */
export function splitScript(whole: string): string[] {
  if (size(whole.trim()) <= LIMITS.scriptChars) return [whole.trim()];
  // Every part needs the list of voices that the studio wrote above the script.
  const voices = whole.includes(VOICES_HEADING) ? /^[^\n]*(?:\n[^\n]+)*/.exec(whole.slice(whole.indexOf(VOICES_HEADING)))![0] : '';
  const parts = splitWords(voices ? whole.replace(voices, '') : whole);
  return voices ? parts.map((part) => `${voices}\n\n${part}`) : parts;
}

function splitWords(script: string): string[] {
  const pieces = piecesOf(script.trim());
  const costs = pieces.map((piece) => Math.max(size(piece) / PART_CHARS, linesIn(piece) / PART_LINES)); // How much of a part it fills.
  const parts: string[] = [];
  let from = 0;
  while (from < pieces.length) {
    const left = costs.slice(from).reduce((a, b) => a + b, 0);
    const aim = left / Math.ceil(left); // Even parts, not full ones and a scrap at the end.
    let best = pieces.length;
    let bestScore = -Infinity;
    let filled = 0;
    if (left > 1) {
      for (let at = from + 1; at < pieces.length; at++) {
        filled += costs[at - 1];
        if (filled > 1) break;
        const heading = pieces[at].search(HEADING) === 0;
        const newLine = pieces[at - 1].endsWith('\n');
        const gap = newLine && at > 1 && !pieces[at - 1].trim();
        const score = (heading ? 0.6 : gap ? 0.25 : newLine ? 0.1 : 0) - Math.abs(filled - aim);
        if (score > bestScore) [best, bestScore] = [at, score];
      }
      if (best === pieces.length) best = from + 1;
    }
    const part = pieces.slice(from, best).join('').trim();
    if (part) parts.push(part);
    from = best;
  }
  return parts;
}
