import assert from 'node:assert/strict';
import { test } from 'node:test';
import { emptyProject, openPart, parseProject } from '../../lib/client/project';
import { splitScript } from '../../lib/parts';
import { SAMPLES } from '../../lib/samples';
import { LIMITS } from '../../lib/types';
import type { Episode, Role } from '../../lib/types';

const words = (text: string) => text.split(/\s+/).filter(Boolean).join(' ');
const size = (text: string) => [...text].length;
const speech = 'రాము: అమ్మమ్మా, ఆ శబ్దం ఏమిటి? నాకు చాలా భయంగా ఉంది, మనం లోపలికి వెళ్దామా? చింతచెట్టు మీద ఘల్లు ఘల్లుమంటోంది.';

function checkParts(script: string) {
  const parts = splitScript(script);
  assert.equal(words(parts.join('\n')), words(script), 'no word is lost, added or moved');
  for (const part of parts) assert.ok(size(part) > 0 && size(part) <= LIMITS.scriptChars, `part of ${size(part)}`);
  return parts;
}

test('a script that fits stays whole', () => {
  assert.deepEqual(splitScript('  Ramu: Hello.  '), ['Ramu: Hello.']);
  assert.equal(splitScript('a'.repeat(LIMITS.scriptChars)).length, 1);
});

test('a long script is divided at its scenes, into parts of similar length', () => {
  const scene = (n: number) => `Scene ${n}: The well\n${Array(12).fill(speech).join('\n')}`;
  const script = Array.from({ length: 14 }, (_, i) => scene(i + 1)).join('\n\n');
  const parts = checkParts(script);
  assert.ok(parts.length >= 3 && parts.length <= 5, `${parts.length} parts`);
  for (const part of parts) assert.match(part, /^Scene \d+/);
  const sizes = parts.map(size);
  assert.ok(Math.min(...sizes) > Math.max(...sizes) / 2, sizes.join());
});

test('scripts without scenes, gaps or even line breaks are divided too', () => {
  checkParts(Array(180).fill(speech).join('\n'));
  checkParts(Array(180).fill(speech).join(' '));
  checkParts('word '.repeat(5000));
});

test('many short lines are divided by the number of lines', () => {
  const parts = checkParts(Array.from({ length: 700 }, (_, i) => `Ramu: Line ${i}`).join('\n'));
  for (const part of parts) assert.ok(part.split('\n').length <= 65);
});

const episodeOf = (people: [string, Role, string][]): Episode => ({
  title: 'The Well', language: 'te-IN',
  characters: people.map(([name, role, speaker], i) => ({ id: `c${i + 1}`, name, role, voice: { speaker, pace: 1, pitch: 0 } })),
  scenes: [{ ...SAMPLES[0].episode.scenes[0], lines: people.map(([name], i) => ({ id: `l${i + 1}`, characterId: `c${i + 1}`, text: name })) }],
});
const voicesOf = (project: ReturnType<typeof emptyProject>) =>
  Object.fromEntries(project.versions['te-IN']!.episode.characters.map(({ name, voice }) => [name, voice.speaker]));

test('characters keep their voices in later parts, even after missing one', () => {
  const one = openPart(emptyProject(), episodeOf([['Ramu', 'boy', 'aa_1'], ['Sita', 'girl', 'bb_1']]), 1);
  const two = openPart(one, episodeOf([['Gopi', 'boy', 'aa_1'], ['Sita', 'girl', 'cc_1']]), 2);
  assert.equal(voicesOf(two).Sita, 'bb_1');
  assert.notEqual(voicesOf(two).Gopi, 'aa_1', 'someone new does not take a known voice');
  const three = openPart(parseProject(JSON.stringify(two))!, episodeOf([['RAMU', 'boy', 'zz_1'], ['Gopi', 'boy', 'yy_1']]), 3);
  assert.equal(voicesOf(three).RAMU, 'aa_1');
  assert.equal(voicesOf(three).Gopi, voicesOf(two).Gopi);
  assert.equal(three.versions['te-IN']!.episode.title, 'The Well (3)');
  assert.equal(three.part, 3);
});

test('starting again at part 1 forgets the old cast', () => {
  const one = openPart(emptyProject(), episodeOf([['Ramu', 'boy', 'aa_1']]), 1);
  assert.equal(voicesOf(openPart(one, episodeOf([['Ramu', 'boy', 'zz_1']]), 1)).Ramu, 'zz_1');
});
