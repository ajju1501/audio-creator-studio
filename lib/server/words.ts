// Word matching shared by the script reader and the voice check. Works for every script we support.

export interface Word { key: string; start: number; end: number }

const WORD = /[\p{L}\p{N}\p{M}\u200c\u200d]+/gu;

/** The form used for comparing: one Unicode form, no case, no invisible joiners. */
export const wordKey = (word: string) => word.normalize('NFKC').toLowerCase().replace(/[\u200c\u200d]/g, '');

export function wordsOf(text: string): Word[] {
  const words: Word[] = [];
  for (const match of text.matchAll(WORD)) {
    const key = wordKey(match[0]);
    if (key) words.push({ key, start: match.index, end: match.index + match[0].length });
  }
  return words;
}

/** 1 for identical, 0 for nothing in common. */
export function similarity(a: string, b: string): number {
  if (a === b) return 1;
  const x = [...a];
  const y = [...b];
  const longest = Math.max(x.length, y.length);
  if (Math.min(x.length, y.length) / longest < 0.4) return 0;
  let row = y.map((_, i) => i + 1);
  row.unshift(0);
  for (let i = 1; i <= x.length; i++) {
    const next = [i];
    for (let j = 1; j <= y.length; j++) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1));
    }
    row = next;
  }
  return 1 - row[y.length] / longest;
}
