import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deflateSync } from 'node:zlib';
import { POST } from '../../app/api/pdf/route';
import { blocksToText, countPages } from '../../lib/server/pdf';
import { settings } from '../../lib/server/sarvam';
import { post, standIn } from './helpers';

const pdf = (pages: number, note = '') => Buffer.from(`%PDF-1.4\n1 0 obj << /Type /Pages /Kids [2 0 R] /Count ${pages} >> endobj ${note}`);
const upload = (bytes: Uint8Array) => {
  const form = new FormData();
  form.set('file', new Blob([new Uint8Array(bytes)]), 'my private name.pdf');
  return post(form);
};
const results = { documents: [{ pages: [{ blocks: [
  { text: 'It is\nonly wind.', layout_tag: 'paragraph', reading_order: 2 },
  { text: 'Ramu: What is\nthat sound?\nGrandma: Wait.', layout_tag: 'paragraph', reading_order: 1 },
  { text: '1/1', layout_tag: 'footer', reading_order: 3 },
] }] }] };
const job = (status: string) => (call: { path: string }): [number, unknown] =>
  call.path.endsWith('/parse') ? [201, { job_id: 'job-1', status: 'pending' }]
    : call.path.endsWith('/status') ? [200, { status, usage: { pages_total: 2 } }] : [200, results];

test('reads a PDF in order, once, without sending its file name', async (t) => {
  settings.pdfPollMs = 1;
  let polls = 0;
  const seen = await standIn(t, (call) => (call.path.endsWith('/status') && ++polls < 3 ? [200, { status: 'running' }] : job('completed')(call)));
  const reply = await POST(upload(pdf(2)));
  assert.equal(reply.status, 200);
  assert.deepEqual(await reply.json(), { text: 'Ramu: What is that sound?\nGrandma: Wait.\nIt is only wind.' });
  assert.equal(polls, 3);
  assert.doesNotMatch(seen[0].body, /private/);
  const calls = seen.length;
  assert.equal((await POST(upload(pdf(2)))).status, 200);
  assert.equal(seen.length, calls, 'the same file is not paid for twice');
});

test('refuses long, fake and unreadable files', async (t) => {
  settings.pdfPollMs = 1;
  const seen = await standIn(t, job('failed'));
  const long = await POST(upload(pdf(21)));
  assert.equal(long.status, 413);
  assert.match((await long.json()).error, /21 pages/);
  assert.equal((await POST(upload(Buffer.from('hello')))).status, 400);
  assert.equal(seen.length, 0, 'nothing was paid for');
  process.env.VISITOR_DAILY_CAP_RUPEES = '1';
  for (const note of ['a', 'b', 'c']) assert.equal((await POST(upload(pdf(2, note)))).status, 422, 'a failed job gives the money back');
});

test('stops at the spending cap', async (t) => {
  settings.pdfPollMs = 1;
  const seen = await standIn(t, job('completed'));
  process.env.DAILY_SPEND_CAP_RUPEES = '1.2';
  assert.equal((await POST(upload(pdf(2, 'a')))).status, 200);
  assert.equal((await POST(upload(pdf(2, 'b')))).status, 429);
  assert.equal(seen.filter((call) => call.path.endsWith('/parse')).length, 1);
});

test('counts pages, also in files with a packed page list', () => {
  assert.equal(countPages(pdf(3)), 3);
  const packed = Buffer.concat([Buffer.from('%PDF-1.7 5 0 obj << /Type /ObjStm /N 1 /Filter /FlateDecode >> stream\n'), deflateSync('<</Count 7/Kids[1 0 R]/Type/Pages>>'), Buffer.from('\nendstream')]);
  assert.equal(countPages(packed), 7);
  assert.equal(countPages(Buffer.from('%PDF-1.7')), null);
});

test('turns a two-column table into named lines and keeps scene headings apart', () => {
  assert.equal(blocksToText([
    { tag: 'paragraph', text: 'Scene 1\nమీనా: ఒక్క\nలడ్డు లేదు\nScene 2' },
    { tag: 'table', text: '<table><tr><td>Meena</td><td>Tom &amp; I</td></tr>\n<tr><td>Grandpa:</td><td>No.</td></tr></table>' },
  ]), 'Scene 1\nమీనా: ఒక్క లడ్డు లేదు\nScene 2\nMeena: Tom & I\nGrandpa: No.');
});
