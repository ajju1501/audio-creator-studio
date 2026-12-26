import assert from 'node:assert/strict';
import { test } from 'node:test';
import { POST as check } from '../../app/api/check/route';
import { POST as speak } from '../../app/api/speak/route';
import { POST as translate } from '../../app/api/translate/route';
import { clearMemoryCache } from '../../lib/server/cache';
import { settings } from '../../lib/server/sarvam';
import type { Episode } from '../../lib/types';
import { chat, episode, post, standIn, wav } from './helpers';

const voice = { speaker: 'roopa_hi_narration', pace: 0.8, pitch: -0.3, aged: true };
const say = (text: string, extra = {}) => ({ text, language: 'te-IN', voice, ...extra });
const spoken = [200, { audios: [wav(0.5).toString('base64')] }] as [number, unknown];

test('speak returns the WAV untouched, sends no aged flag, and pays once for the same line', async (t) => {
  const seen = await standIn(t, () => spoken);
  const [a, b] = await Promise.all([speak(post(say('నమస్తే'))), speak(post(say('నమస్తే')))]);
  assert.equal(a.headers.get('content-type'), 'audio/wav');
  assert.deepEqual(Buffer.from(await a.arrayBuffer()), wav(0.5));
  assert.equal(b.status, 200);
  clearMemoryCache();
  assert.equal((await speak(post(say('నమస్తే')))).status, 200, 'also from disk');
  assert.equal(seen.length, 1);
  assert.equal(seen[0].json.model, 'bulbul:v4-flash');
  assert.ok(!('aged' in seen[0].json));
});

test('busy replies and dropped connections are retried', async (t) => {
  const seen = await standIn(t, (_, n) => (n === 1 ? [429, {}] : n === 2 ? 'hang up' : n === 3 ? [503, {}] : spoken));
  assert.equal((await speak(post(say('మళ్ళీ')))).status, 200);
  assert.equal(seen.length, 4);
});

test('errors are plain and never leak the key or Sarvam\'s message', async (t) => {
  let status = 402;
  const seen = await standIn(t, () => [status, { error: { message: 'upstream-detail secret-test-key' } }]);
  const logged: string[] = [];
  t.mock.method(console, 'error', (...args: unknown[]) => void logged.push(args.join(' ')));
  for (const [upstream, ours] of [[402, 503], [403, 503], [400, 502], [500, 503]]) {
    status = upstream;
    const response = await speak(post(say(`తప్పు ${'అ'.repeat(upstream / 100)}${upstream === 403 ? 'ఆ' : ''}`)));
    const body = await response.text();
    assert.equal(response.status, ours);
    assert.doesNotMatch(body + logged.join(), /upstream-detail|secret-test-key|తప్పు/);
  }
  assert.equal(seen.length, 1 + 1 + 1 + 4, 'only the 500 is retried');
});

test('never more calls at once than allowed', async (t) => {
  let now = 0;
  let most = 0;
  await standIn(t, async () => {
    most = Math.max(most, ++now);
    await new Promise((resolve) => setTimeout(resolve, 15));
    now--;
    return spoken;
  });
  const replies = await Promise.all(Array.from({ length: 30 }, (_, i) => speak(post(say(`మాట ${'అ'.repeat(i + 1)}`)))));
  assert.ok(replies.every((r) => r.status === 200));
  assert.equal(most, settings.concurrency);
});

test('the daily cap, the visitor cap and the request limit all stop spending', async (t) => {
  const seen = await standIn(t, () => spoken);
  process.env.DAILY_SPEND_CAP_RUPEES = '0.03'; // 15 characters
  assert.equal((await speak(post(say('అ'.repeat(10))))).status, 200);
  const capped = await speak(post(say('ఆ'.repeat(10))));
  assert.equal(capped.status, 429);
  assert.match((await capped.json()).error, /budget/);
  assert.equal((await speak(post(say('అ'.repeat(10))))).status, 200, 'finished lines still play');

  process.env.DAILY_SPEND_CAP_RUPEES = '50';
  process.env.VISITOR_DAILY_CAP_RUPEES = '0.03';
  const from = (ip: string) => ({ 'x-forwarded-for': `9.9.9.9, ${ip}` });
  assert.equal((await speak(post(say('ఇ'.repeat(10)), from('1.1.1.1')))).status, 200);
  assert.equal((await speak(post(say('ఈ'.repeat(10)), from('1.1.1.1')))).status, 429);
  assert.equal((await speak(post(say('ఉ'.repeat(10)), from('2.2.2.2')))).status, 200);
  assert.equal(seen.length, 3);

  let last = 0;
  for (let i = 0; i < 301; i++) last = (await speak(post(say('ఉ'.repeat(10)), from('3.3.3.3')))).status;
  assert.equal(last, 429);
});

test('failed calls give the reserved money back', async (t) => {
  let fail = true;
  await standIn(t, () => (fail ? [400, {}] : spoken));
  t.mock.method(console, 'error', () => {});
  process.env.DAILY_SPEND_CAP_RUPEES = '0.03';
  assert.equal((await speak(post(say('అ'.repeat(12))))).status, 502);
  fail = false;
  assert.equal((await speak(post(say('అ'.repeat(12))))).status, 200);
});

test('speak refuses unknown voices, long text and other websites', async (t) => {
  const seen = await standIn(t, () => spoken);
  const cases: [unknown, Record<string, string>, number][] = [
    [say('హాయ్', { voice: { ...voice, speaker: 'nobody' } }), {}, 400],
    [say('హాయ్', { voice: { ...voice, pace: 9 } }), {}, 400],
    [say('...'), {}, 400],
    [say('అ'.repeat(501)), {}, 413],
    [say('హాయ్'), { origin: 'https://evil.example' }, 403],
    [say('హాయ్'), { origin: 'null' }, 403],
  ];
  for (const [body, headers, status] of cases) assert.equal((await speak(post(body, headers))).status, status);
  assert.equal(seen.length, 0);
  assert.equal((await speak(post(say('హాయ్'), { origin: 'http://localhost:3000' }))).status, 200);
});

const asked = (json: Record<string, any>) => JSON.parse(json.messages[1].content).translate as { id: string; text: string }[];
const inHindi = (items: { id: string }[]) => chat(Object.fromEntries(items.map(({ id }) => [id, `हिंदी ${id}`])));

test('a new take is recorded again, and the same take is not', async (t) => {
  const seen = await standIn(t, () => spoken);
  for (const take of [undefined, 1, 1, 2]) assert.equal((await speak(post(say('నమస్తే', { take })))).status, 200);
  assert.equal(seen.length, 3);
  assert.ok(seen.every((s) => !('take' in s.json)));
  assert.equal((await speak(post(say('నమస్తే', { take: -1 })))).status, 400);
});

test('translate keeps ids, moods and effects, changes the text and recasts', async (t) => {
  const seen = await standIn(t, ({ json }) => inHindi(asked(json)));
  const response = await translate(post({ episode, to: 'hi-IN' }));
  const result = (await response.json()) as Episode;
  assert.equal(result.language, 'hi-IN');
  assert.deepEqual(result.scenes[0].lines.map((l) => [l.id, l.characterId, l.effect]), [['l1', 'c1', undefined], ['l2', 'c2', 'wind']]);
  assert.deepEqual(result.scenes[0].lines.map((l) => l.text), ['हिंदी line0', 'हिंदी line1']);
  assert.deepEqual([result.title, result.scenes[0].title, result.characters[1].name], ['हिंदी title', 'हिंदी scene0', 'हिंदी name1']);
  assert.equal(result.characters[0].voice.speaker, 'kunal_hi_kids');
  assert.ok(seen.every((s) => s.json.model === 'gemma4'));
  assert.deepEqual(JSON.parse(seen[0].json.messages[1].content).story.map((s: any) => s.gender), ['male', 'female']);
});

test('lines in the wrong script are asked for again, then reported, and finished lines are not paid for twice', async (t) => {
  let broken = true;
  const seen = await standIn(t, ({ json }) => {
    const items = asked(json);
    return broken && items.some((i) => i.id === 'line1') ? chat({ ...(items[0].id === 'line0' && { line0: 'ठीक' }), line1: 'still English' }) : inHindi(items);
  });
  const failed = await translate(post({ episode, to: 'hi-IN' }));
  assert.equal(failed.status, 502);
  assert.match((await failed.json()).error, /1 of 2 lines/);
  broken = false;
  assert.equal((await translate(post({ episode, to: 'hi-IN' }))).status, 200);
  assert.equal(seen.filter((s) => asked(s.json).some((i) => i.id === 'line0')).length, 1);
});

test('a line with letters from another Indian script is asked for again', async (t) => {
  const seen = await standIn(t, ({ json }) => {
    const items = asked(json);
    return items[0].id === 'line0' && seen.filter((s) => asked(s.json)[0].id === 'line0').length === 1
      ? chat({ line0: 'ठीक है', line1: 'हाँ சரி' }) : inHindi(items);
  });
  const result = (await (await translate(post({ episode, to: 'hi-IN' }))).json()) as Episode;
  assert.deepEqual(result.scenes[0].lines.map((l) => l.text), ['ठीक है', 'हिंदी line1']);
});

test('translate refuses broken episodes', async (t) => {
  const seen = await standIn(t, () => chat({}));
  const broken: ((e: Episode) => void)[] = [
    (e) => { e.scenes[0].lines[1].id = 'l1'; }, (e) => { e.scenes[0].lines[0].characterId = 'zz'; },
    (e) => { e.scenes = []; }, (e) => { e.scenes[0].lines = []; }, (e) => { (e.characters[0] as any).role = 'king'; },
  ];
  for (const change of broken) {
    const copy = structuredClone(episode);
    change(copy);
    assert.equal((await translate(post({ episode: copy, to: 'hi-IN' }))).status, 400);
  }
  assert.equal(seen.length, 0);
});

const form = (audio: Buffer, text: string, language = 'te-IN') => {
  const data = new FormData();
  data.set('audio', new Blob([new Uint8Array(audio)]), 'a.wav');
  data.set('text', text);
  data.set('language', language);
  return data;
};

test('check sends the documented fields and compares the words', async (t) => {
  const seen = await standIn(t, () => [200, { transcript: 'అది గాలి రా' }]);
  const response = await check(post(form(wav(1), 'అది గాలి రా! అస్సలు భయపడకు.')));
  assert.deepEqual(await response.json(), { ok: false, transcript: 'అది గాలి రా', missing: ['అస్సలు', 'భయపడకు'] });
  assert.equal(seen[0].path, '/speech-to-text');
  for (const part of ['name="file"', 'saaras:v4', 'te-IN', 'transcribe']) assert.ok(seen[0].body.includes(part), part);
});

test('check cuts audio over 30 seconds, and refuses files that are not WAV', async (t) => {
  const seen = await standIn(t, (_, n) => [200, { transcript: n === 1 ? 'one two' : 'three four' }]);
  assert.equal((await (await check(post(form(wav(40), 'one two three four', 'en-IN')))).json()).transcript.split(' ').length, 4);
  assert.equal(seen.length, 2);
  assert.equal((await check(post(form(Buffer.alloc(500), 'one', 'en-IN')))).status, 400);
  assert.equal((await check(post(form(wav(95), 'one', 'en-IN')))).status, 413);
  assert.equal(seen.length, 2);
});
