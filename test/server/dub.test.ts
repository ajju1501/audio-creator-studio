import assert from 'node:assert/strict';
import { test } from 'node:test';
import { POST as dub } from '../../app/api/dub/route';
import { POST as result } from '../../app/api/dub/result/route';
import { POST as status } from '../../app/api/dub/status/route';
import { reserveSpend } from '../../lib/server/usage';
import { post, standIn, wav, type Seen } from './helpers';

const order = (seconds: number, extra: Record<string, string> = {}, file: Buffer = wav(seconds)) => {
  const form = new FormData();
  form.set('audio', new Blob([new Uint8Array(file)]), 'my private name.wav');
  for (const [name, value] of Object.entries({ from: 'te-IN', to: 'od-IN', voice: 'priya', ...extra })) form.set(name, value);
  return post(form);
};
const here = () => process.env.SARVAM_BASE_URL!;
const done = (kind: string) => ({ export_type: kind, target_language: 'or-IN', status: 'completed', download_url: `${here()}/file-${kind}` });
let exported: unknown[] = [];
let live = { status: 'completed', progress: 100 };
const service = ({ path }: Seen): [number, unknown] =>
  path === '/dubbing/jobs' ? [200, { data: { job_id: 'job-1', upload_url: `${here()}/signed` } }]
    : path.endsWith('/live-status') ? [200, { data: live }]
      : path.includes('/export-status') ? [200, { data: { exports: exported } }] : [200, { ok: path }];

test('sends only the measured sound, never clones the speaker, keeps the key at home, and pays once', async (t) => {
  const seen = await standIn(t, service);
  const reply = await dub(order(3));
  assert.equal(reply.status, 200);
  const { ticket } = await reply.json();
  assert.deepEqual(seen.map((call) => call.path), ['/dubbing/jobs', '/signed', '/dubbing/jobs/job-1/start']);
  assert.deepEqual([seen[0].json.src_lang, seen[0].json.target_langs, seen[0].json.voice_cloning, seen[0].json.editor_flow], ['te-IN', ['or-IN'], false, false]);
  assert.doesNotMatch(JSON.stringify(seen), /private/);
  assert.equal(seen[1].headers['api-subscription-key'], undefined);
  assert.equal(seen[1].headers['x-ms-blob-type'], 'BlockBlob');
  assert.deepEqual(await (await dub(order(3))).json(), { ticket });
  assert.equal(seen.length, 3, 'the same clip is not paid for twice');
});

test('refuses long, fake and same-language clips before paying', async (t) => {
  const seen = await standIn(t, service);
  assert.equal((await dub(order(31))).status, 413);
  assert.equal((await dub(order(0.4))).status, 400);
  assert.equal((await dub(order(2, { to: 'te-IN' }))).status, 400);
  assert.equal((await dub(order(2, { voice: 'constructor' }))).status, 400);
  assert.equal((await dub(order(2, {}, Buffer.from('not a sound')))).status, 400);
  assert.equal(seen.length, 0);
});

test('sets aside 40 rupees a minute, and gives it back only if dubbing never started', async (t) => {
  let broken = '/signed';
  const seen = await standIn(t, (call) => (call.path.endsWith(broken) ? [broken === '/start' ? 503 : 403, {}] : service(call)));
  process.env.VISITOR_DAILY_CAP_RUPEES = '25';
  assert.equal((await dub(order(30))).status, 502);
  assert.equal((await dub(order(29))).status, 502, 'the first 20 rupees came back');
  broken = '/start';
  assert.equal((await dub(order(28))).status, 503);
  const calls = seen.length;
  const refused = await dub(order(27));
  assert.equal(refused.status, 429);
  assert.match((await refused.json()).error, /your share/);
  assert.equal(seen.length, calls);
});

test('dubbing has its own daily limit, for the owner too, and leaves the rest of the budget alone', async (t) => {
  await standIn(t, service);
  Object.assign(process.env, { DAILY_SPEND_CAP_RUPEES: '150', VISITOR_DAILY_CAP_RUPEES: '150' });
  for (const seconds of [30, 29.5, 29.2]) assert.equal((await dub(order(seconds))).status, 200);
  const refused = await dub(order(1));
  assert.equal(refused.status, 429);
  assert.match((await refused.json()).error, /free dubbing is used up/);
  await reserveSpend('someone', 90);
  await assert.rejects(reserveSpend('someone', 1), /voice budget is used up/);
});

test('reports real progress and hands over the files, but only for its own ticket', async (t) => {
  const seen = await standIn(t, service);
  const { ticket } = await (await dub(order(2))).json();
  live = { status: 'in_progress', progress: 45 };
  assert.deepEqual(await (await status(post({ ticket }))).json(), { ready: false, progress: 45 });
  live = { status: 'completed', progress: 100 };
  exported = [{ export_type: 'audio', status: 'in_progress' }];
  assert.deepEqual(await (await status(post({ ticket }))).json(), { ready: false, progress: 100 });
  assert.equal((await result(post({ ticket, kind: 'audio' }))).status, 404);
  exported = [done('srt'), done('audio')];
  assert.deepEqual(await (await status(post({ ticket }))).json(), { ready: true, progress: 100 });
  const file = await result(post({ ticket, kind: 'audio' }));
  assert.equal(file.headers.get('content-type'), 'audio/wav');
  assert.deepEqual(await file.json(), { ok: '/file-audio' });
  assert.equal(seen.at(-1)!.headers['api-subscription-key'], undefined);
  assert.deepEqual(await (await result(post({ ticket, kind: 'srt' }))).json(), { ok: '/file-srt' });
  const calls = seen.length;
  for (const fake of ['job-2', `job-2.${ticket.split('.')[1]}`, `${ticket}x`, '../../x', null]) assert.equal((await status(post({ ticket: fake }))).status, 400);
  assert.equal(seen.length, calls);
  live = { status: 'failed', progress: 60 };
  assert.equal((await status(post({ ticket }))).status, 422);
});
