// Subtitles in another language. Lines are translated together, so a name such as Raju is not read as the word "king".
import type { Language, SubtitleLanguage } from '../types';
import { countChars, translateText } from './sarvam';

const GROUP_CHARS = 1200; // Sarvam Translate takes 2,000 characters, and the numbers need some room.
const GROUP_LINES = 15;

const clean = (line: string) => line.trim().replace(/^["“”]+|["“”]+$/gu, '').trim();

/** Reads "1. words" lines back. Null unless every number is there once, in order. */
export function readNumbered(reply: string, total: number): string[] | null {
  const found = [...reply.matchAll(/^[ \t]*(\p{Nd}+)[.)।:]\s*(\S[^\n]*)$/gmu)];
  if (found.length !== total) return null;
  const numbers = found.map(([, digits]) => [...digits].reduce((sum, digit) => {
    let zero = digit.codePointAt(0)!; // Some languages write their own digits. Each set of ten starts at its zero.
    while (/\p{Nd}/u.test(String.fromCodePoint(zero - 1)) && zero > digit.codePointAt(0)! - 9) zero--;
    return sum * 10 + (digit.charCodeAt(0) < 128 ? Number(digit) : digit.codePointAt(0)! - zero);
  }, 0));
  const lines = found.map(([, , words]) => clean(words));
  return numbers.every((n, i) => n === i + 1) && lines.every(Boolean) ? lines : null;
}

export async function translateLines(lines: string[], from: Language, to: SubtitleLanguage, visitor: string): Promise<string[]> {
  const groups: string[][] = [[]];
  for (const line of lines.map((text) => text.replace(/\s+/g, ' ').trim())) {
    const group = groups.at(-1)!;
    if (group.length && (group.length >= GROUP_LINES || countChars(group.join('')) + countChars(line) > GROUP_CHARS)) groups.push([line]);
    else group.push(line);
  }
  const done = await Promise.all(groups.map(async (group) => {
    if (group.length > 1) {
      const together = readNumbered(await translateText(group.map((line, i) => `${i + 1}. ${line}`).join('\n'), from, to, visitor), group.length);
      if (together) return together;
    }
    return Promise.all(group.map(async (line) => clean(await translateText(line, from, to, visitor)) || line));
  }));
  return done.flat();
}
