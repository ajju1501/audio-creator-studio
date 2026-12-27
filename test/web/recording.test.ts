import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cutPoints, toWav } from '../../lib/client/recording';
import { readWav } from '../../lib/server/wav';

test('a long recording is cut in the quiet between words, with nothing lost', () => {
  const rate = 1000;
  const samples = Float32Array.from({ length: 65 * rate }, (_, i) => (i % 5000 >= 4500 ? 0 : 0.5 * Math.sin(i))); // Half a second of quiet every five.
  const cuts = cutPoints(samples, rate, 28);
  assert.equal(cuts[0], 0);
  assert.equal(cuts.at(-1), samples.length);
  for (let i = 1; i < cuts.length; i++) assert.ok(cuts[i] - cuts[i - 1] <= 28 * rate && cuts[i] > cuts[i - 1]);
  for (const cut of cuts.slice(1, -1)) assert.equal(samples[cut], 0);
  assert.deepEqual(cutPoints(samples.subarray(0, 5000), rate, 28), [0, 5000]);
});

test('the pieces are WAV files that the server can read', async () => {
  const { rate, channels, seconds } = readWav(Buffer.from(await toWav(new Float32Array(16_000).fill(0.2)).arrayBuffer()));
  assert.deepEqual([rate, channels, seconds], [16_000, 1, 1]);
});
