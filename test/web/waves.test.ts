import assert from 'node:assert/strict';
import { test } from 'node:test';
import { guessTimeline, peaksOf, wavePath, wordAt } from '../../lib/client/waves';
import { studioClock } from '../../lib/client/words';
import { SAMPLES } from '../../lib/samples';

const track = (samples: number[]) => ({ getChannelData: () => Float32Array.from(samples) }) as unknown as AudioBuffer;

test('peaks follow the sound, are scaled up, and stay flat for silence', () => {
  const loudLate = Array.from({ length: 800 }, (_, i) => (i < 400 ? 0.1 : -0.5));
  assert.deepEqual(peaksOf([track(loudLate)], 4), [0.2, 0.2, 1, 1]);
  assert.deepEqual(peaksOf([track(new Array(800).fill(0))], 4), [0, 0, 0, 0]);
  assert.deepEqual(peaksOf([], 3), [0, 0, 0]);
});

test('a wave shape is closed and covers only its own part', () => {
  const path = wavePath([0, 1, 1, 0], 1, 3);
  assert.match(path, /^M1 .*Z$/);
  assert.ok(!path.includes('L3 '));
  assert.equal(wavePath([1], 0, 1), '');
});

test('the guessed timing keeps the order of the lines without overlaps', () => {
  const { timeline, duration } = guessTimeline(SAMPLES[0].episode, 0.45);
  assert.equal(timeline.length, 12);
  timeline.forEach((line, i) => assert.ok(line.end > line.start && (!i || line.start > timeline[i - 1].end)));
  assert.ok(duration > timeline.at(-1)!.end);
});

test('the studio clock shows tenths', () => assert.deepEqual([0, 9.96, 72.4, 600].map(studioClock), ['00:00.0', '00:09.9', '01:12.4', '10:00.0']));

test('the lit word moves through the line in order, and only while it is spoken', () => {
  const at = (now: number) => wordAt('Who ate the moon?', 2, 4, now);
  assert.equal(at(1.9), -1);
  assert.equal(at(2), 0);
  assert.equal(at(3.99), 3);
  assert.equal(at(4), -1);
  const steps = Array.from({ length: 200 }, (_, i) => at(2 + i / 100));
  assert.deepEqual([...new Set(steps)], [0, 1, 2, 3]);
  assert.deepEqual(steps, steps.toSorted((a, b) => a - b));
});
