// Finds "Name: words" lines. Shared by the server and the browser.
import { wordsOf } from './words';

/** The first line of the list of voices that the studio writes above a script it has understood. */
export const VOICES_HEADING = 'Voices in this story:';

const LABEL = /^[\s*_#>•\-–—\d.)[\]:]*(\p{L}[^:：\n]{0,59}?)\s*[*_]*[:：][*_]*\s*(\S.*)$/u;
export const nameKey = (name: string) => wordsOf(name.replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')).map((w) => w.key).join(' ');
export const readLabel = (line: string) => {
  const match = LABEL.exec(line);
  return match && nameKey(match[1]) ? { key: nameKey(match[1]), words: match[2].trim() } : null;
};

/** True for a script written as "Name: words" that was not understood yet. Prose goes to the script reader as it is. */
export function needsReading(script: string) {
  if (script.includes(VOICES_HEADING)) return false;
  const seen = new Set<string>();
  return script.split('\n').some((line) => {
    const key = readLabel(line)?.key;
    if (!key) return false;
    if (seen.has(key)) return true;
    seen.add(key);
    return false;
  });
}
