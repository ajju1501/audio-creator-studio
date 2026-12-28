import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cutFor, rowsOf } from '../../lib/client/short';

const line = (n: number, start: number, end: number) => ({ lineId: `line-${n}`, characterId: 'a', text: 'x', start, end });
const story = [line(1, 1, 20), line(2, 20.5, 45), line(3, 46, 70), line(4, 70.2, 95)];

test('a short episode is used whole', () => assert.deepEqual(cutFor(story.slice(0, 2), 47, undefined, 60), { start: 0, end: 47 }));

test('a long episode stops after the last whole line that fits', () => {
  assert.deepEqual(cutFor(story, 97, undefined, 60), { start: 0, end: 45.5 });
  assert.deepEqual(cutFor(story, 97, 'line-3', 60), { start: 45.6, end: 97 });
});

test('the cut never reaches into the next line or the one before', () => {
  const { start, end } = cutFor(story, 97, 'line-2', 52);
  assert.ok(start >= 20 && start <= 20.5);
  assert.ok(end >= 70 && end <= 70.2);
});

test('one line longer than a Short is cut at the limit', () => assert.deepEqual(cutFor([line(1, 0, 90)], 91, undefined, 60), { start: 0, end: 60 }));

test('words are put in rows that fit, and a very long word gets its own row', () => {
  assert.deepEqual(rowsOf('who ate the enormousmoon now'.split(' '), 8, (text) => text.length), [['who', 'ate'], ['the'], ['enormousmoon'], ['now']]);
});
