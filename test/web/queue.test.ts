import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import { runQueue } from '../../lib/client/queue';

test('never runs more than the limit, and one failure does not stop the rest', async () => {
  let now = 0;
  let most = 0;
  const failed: number[] = [];
  const result = await runQueue([1, 2, 3, 4, 5, 6, 7, 8], async (n) => {
    most = Math.max(most, ++now);
    await wait(3);
    now--;
    if (n === 4) throw new Error('no');
  }, { limit: 3, onFail: (n) => failed.push(n) });
  assert.equal(most, 3);
  assert.deepEqual(failed, [4]);
  assert.deepEqual(result, { done: 7, failed: 1, skipped: 0, gaveUp: false });
});

test('stops after several failures in a row', async () => {
  const result = await runQueue([1, 2, 3, 4, 5, 6], async () => { throw new Error('down'); }, { limit: 1, stopAfter: 3 });
  assert.deepEqual(result, { done: 0, failed: 3, skipped: 3, gaveUp: true });
});

test('cancelling skips what has not started and does not count it as failed', async () => {
  const stop = new AbortController();
  const result = await runQueue([1, 2, 3, 4, 5], async (n) => {
    if (n === 3) { stop.abort(); throw new Error('stopped'); }
  }, { limit: 1, signal: stop.signal });
  assert.deepEqual(result, { done: 2, failed: 0, skipped: 3, gaveUp: false });
});
