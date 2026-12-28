// Listens to a generated line and reports words that were not spoken.
import type { CheckResult, Language } from '../types';
import { AppError } from './errors';
import { transcribe } from './sarvam';
import { cutWav, readWav, writeWav } from './wav';
import { similarity, wordKey, wordsOf } from '../words';

const PIECE_SECONDS = 28; // Sarvam's quick transcription takes up to 30 seconds.
const MAX_SECONDS = 120;

/** The same sound written two ways should count as the same word. */
const soundKey = (word: string) =>
  wordKey(word)
    .replace(/\p{Nd}/gu, (d) => String(digitValue(d)))
    .replace(/[\u093c\u09bc\u0a3c\u0abc\u0b3c]/g, '') // Nukta dots.
    .replace(/[\u0901\u0981\u0a81\u0b01\u0c00]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 1)); // Chandrabindu to anusvara.

function digitValue(digit: string) {
  let zero = digit.codePointAt(0)!;
  while (/\p{Nd}/u.test(String.fromCodePoint(zero - 1)) && digit.codePointAt(0)! - zero < 9) zero--;
  return digit.codePointAt(0)! - zero;
}

const PAIRINGS = [[1, 1], [2, 1], [1, 2], [3, 1], [1, 3]] as const; // [written, heard]

const INTERJECTION = /^(?:o+h*|a+h+|h+a+|h+m+|u+h+|m+|e+h*)$/;
// Laughs and hushes made of h and sh sounds only: हीहीही, హహహ, ஷ்ஷ், ச்சீ, "shh". Listeners spell these in many ways.
const SOUND = /^(?:s+h+|(?:h+[aei]+)+h*|[\u0939\u0936\u0937\u09b9\u09b6\u09b7\u0a39\u0a36\u0ab9\u0ab6\u0ab7\u0b39\u0b36\u0b37\u0bb9\u0bb7\u0b9a\u0c39\u0c36\u0c37\u0cb9\u0cb6\u0cb7\u0d39\u0d36\u0d37]{2,})$/u;
const isSound = (word: string) => INTERJECTION.test(word) || SOUND.test(word.replace(/\p{M}/gu, '')) && !/^(?:he|she|hah?a?s)$/.test(word);

/** "can't" and "cannot" are the same words, and so are "Rs. 250" and "250 rupees". */
const expand = (text: string) => text
  .replace(/[\u2018\u2019]/g, "'")
  .replace(/\bRs\.?\s*(\d[\d,.]*\d|\d)/gi, '$1 rupees').replace(/\bDr\b\.?/g, 'Doctor')
  .replace(/(\p{Nd}:\p{Nd}{2})\s*(?:बजे|वाजता)(?![\p{L}\p{M}])/gu, '$1') // Listeners often write a clock time without "o'clock".
  .replace(/\bcan(?:'t|not)\b/gi, 'can not').replace(/\bwon't\b/gi, 'will not').replace(/n't\b/gi, ' not')
  .replace(/'ve\b/gi, ' have').replace(/'ll\b/gi, ' will').replace(/'re\b/gi, ' are').replace(/'m\b/gi, ' am');

const isSmall = (word: string) => (/^[a-z]+$/.test(word) ? INTERJECTION.test(word) : [...word].length <= 2);

/** Listeners write "25 rupees" as ₹25 in every language. */
const RUPEES = /^(?:rupees?|रु|रू|రూపా|ரூபா|ರೂಪಾ|രൂപ|টাকা|રૂપિ|ਰੁਪ|ଟଙ୍କା)/u;

export function compareWords(line: string, transcript: string, language: Language): string[] {
  const expected = expand(line);
  const written = wordsOf(expected).map((w) => ({ key: soundKey(w.key), text: expected.slice(w.start, w.end) }));
  const heard = wordsOf(expand(transcript)).map((w) => soundKey(w.key));

  // Best alignment, in order. Words may be joined or divided differently: "good night" and "goodnight".
  const best = Array.from({ length: written.length + 1 }, () => new Array<number>(heard.length + 1).fill(0));
  const step = Array.from({ length: written.length + 1 }, () => new Array<readonly [number, number]>(heard.length + 1).fill([0, 0]));
  for (let i = written.length - 1; i >= 0; i--) {
    for (let j = heard.length - 1; j >= 0; j--) {
      let [top, move]: [number, readonly [number, number]] = best[i + 1][j] >= best[i][j + 1] ? [best[i + 1][j], [1, 0]] : [best[i][j + 1], [0, 1]];
      for (const [m, n] of PAIRINGS) {
        if (i + m > written.length || j + n > heard.length) continue;
        const a = written.slice(i, i + m).map((w) => w.key).join('');
        const b = heard.slice(j, j + n).join('');
        const alike = similarity(a, b);
        const group = m > 1 ? written.slice(i, i + m).map((w) => w.key) : n > 1 ? heard.slice(j, j + n) : [];
        // "zero more" heard as "0 more": the 0 stands for a word and must not vanish into the next one.
        if (alike < 1 && group.some((w) => /^\d/.test(w)) && group.some((w) => !/\d/.test(w))) continue;
        if (alike < (m + n > 2 ? 0.75 : Math.max([...a].length, [...b].length) <= 3 ? 0.66 : 0.6)) continue;
        const score = best[i + m][j + n] + alike * (m + n);
        if (score > top) [top, move] = [score, [m, n]];
      }
      best[i][j] = top;
      step[i][j] = move;
    }
  }

  const missing: string[] = [];
  const judge = (words: typeof written, instead: string[]) => {
    if (!words.length) return;
    if (instead.length) {
      if (similarity(words.map((w) => w.key).join(''), instead.join('')) >= 0.6) return;
      // "twenty five" heard as 25. Longer numbers take more words: 3750 is "three thousand seven hundred and fifty".
      const room = instead.reduce((sum, w) => sum + (/\d/.test(w) ? Math.max(4, w.replace(/\D/g, '').length * 2) : 0), 0);
      if (room >= words.length) return;
    }
    const spokenAs = instead.length;
    const lost = words.filter(({ key }) => {
      if (spokenAs && /\d/.test(key)) return false; // 25 heard as "twenty five".
      if (spokenAs && language !== 'en-IN' && /[a-z]/.test(key)) return false; // English word heard in Indian script.
      return true;
    });
    // One tiny word is as likely to be missed by the listener as by the voice.
    if (lost.length === 1 && isSmall(lost[0].key)) return;
    if (lost.every((w) => isSound(w.key))) return;
    missing.push(...lost.map((w) => w.text));
  };

  let i = 0;
  let j = 0;
  let gapI = 0;
  let gapJ = 0;
  while (i < written.length && j < heard.length) {
    const [m, n] = step[i][j];
    if (m && n) {
      judge(written.slice(gapI, i), heard.slice(gapJ, j));
      gapI = i + m;
      gapJ = j + n;
    }
    i += m;
    j += n;
  }
  judge(written.slice(gapI), heard.slice(gapJ));
  return transcript.includes('₹') ? missing.filter((word) => !RUPEES.test(wordKey(word))) : missing;
}

export async function checkLine(audio: Buffer, text: string, language: Language, visitor: string): Promise<CheckResult> {
  const wav = readWav(audio);
  if (wav.seconds < 0.1) throw new AppError(400, 'This audio is empty.');
  if (wav.seconds > MAX_SECONDS) throw new AppError(413, 'This audio is too long to check. Please send one line at a time.');
  const pieces = cutWav(wav, PIECE_SECONDS);
  const heard = await Promise.all(pieces.map((piece) => transcribe(writeWav(piece, piece.pcm), piece.seconds, language, visitor)));
  const transcript = heard.join(' ').trim();
  const missing = compareWords(text, transcript, language);
  return { ok: missing.length === 0, transcript, missing };
}
