import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { buildRequest, speak } from '../lib/sarvam.mjs';
import { renderPage } from '../voice-test/page.mjs';
import { characters, language } from '../voice-test/scene.mjs';

const line = { text: 'నమస్తే', language: 'te-IN', speaker: 'pooja_te_conversation' };

async function withServer(t, handler) {
  const seen = [];
  const server = createServer((req, res) => {
    let body = '';
    req.on('data', (d) => (body += d));
    req.on('end', () => {
      seen.push({ url: req.url, key: req.headers['api-subscription-key'], body: JSON.parse(body) });
      const [status, reply] = handler(seen.length);
      res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(reply));
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const cacheDir = await mkdtemp(join(tmpdir(), 'acs-'));
  t.after(async () => {
    server.close();
    await rm(cacheDir, { recursive: true });
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  return { seen, options: { apiKey: 'test', baseUrl, cacheDir, retryMs: 1 } };
}
const ok = [200, { audios: [Buffer.from('RIFFtest').toString('base64')] }];

test('decodes audio and does not pay twice for the same line', async (t) => {
  const { seen, options } = await withServer(t, () => ok);
  const first = await speak(line, options);
  const second = await speak(line, options);
  assert.equal(first.audio.toString(), 'RIFFtest');
  assert.deepEqual([first.cached, second.cached, seen.length], [false, true, 1]);
  assert.equal(seen[0].url, '/text-to-speech');
  assert.equal(seen[0].key, 'test');
  assert.equal(seen[0].body.text, line.text);
});

test('retries when busy, but not when the key is wrong', async (t) => {
  const busy = await withServer(t, (n) => (n === 1 ? [429, {}] : ok));
  await speak(line, busy.options);
  assert.equal(busy.seen.length, 2);
  const denied = await withServer(t, () => [403, { error: 'bad key' }]);
  await assert.rejects(speak(line, denied.options), /Sarvam error 403/);
  assert.equal(denied.seen.length, 1);
});

test('every planned take is a valid request', () => {
  for (const c of characters) for (const take of c.takes) buildRequest({ text: c.text, language, ...take });
  assert.throws(() => buildRequest({ ...line, pitch: 2 }), /pitch/);
});

test('the listening page escapes text', () => {
  const html = renderPage([{ id: 'a', name: '<b>', role: '', text: '', takes: [{ file: 'a.wav', speaker: 'x', pace: 1, pitch: 0 }] }]);
  assert.ok(!html.includes('<b>'));
});
