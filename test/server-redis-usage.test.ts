import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import { RedisUsage } from '../lib/server/redis-usage';
import { MemoryUsage } from '../lib/server/usage';

const data = new Map<string, number>();
const seen: string[] = [];
let broken = false;
const server = createServer(async (request, response) => {
  let body = '';
  for await (const chunk of request) body += chunk;
  seen.push(body);
  if (broken || request.url !== '/multi-exec' || request.headers.authorization !== 'Bearer secret') return void response.writeHead(500).end('{}');
  const results = (JSON.parse(body) as string[][]).map(([command, key, value]) => {
    if (command === 'SET') return { result: data.has(key) ? null : (data.set(key, 0), 'OK') };
    if (command === 'INCR') return { result: data.set(key, data.get(key)! + 1).get(key) };
    if (command === 'INCRBYFLOAT') return { result: String(data.set(key, (data.get(key) ?? 0) + Number(value)).get(key)) };
    return { result: command === 'PTTL' ? 4200 : 1 };
  });
  response.end(JSON.stringify(results));
});
const make = () => new RedisUsage(`http://127.0.0.1:${(server.address() as AddressInfo).port}/`, 'secret', new MemoryUsage());
before(() => new Promise<void>((done) => void server.listen(0, '127.0.0.1', done)));
after(() => void server.close());
const costs = [{ key: 'total', cap: 10 }, { key: 'visitor:203.0.113.9', cap: 6 }];

test('two servers share one spending cap, even at the same moment', async () => {
  const [a, b] = [make(), make()];
  const answers = await Promise.all(Array.from({ length: 8 }, (_, i) => (i % 2 ? a : b).reserve('d1', costs, 2)));
  assert.equal(answers.filter((answer) => answer === null).length, 3);
  assert.ok(answers.every((answer) => answer === null || answer === 'visitor:203.0.113.9'));
  await a.adjust('d1', costs.map(({ key }) => key), -2);
  assert.equal(await b.reserve('d1', costs, 2), null);
  assert.equal(await b.reserve('d1', [{ key: 'total', cap: 7 }, { key: 'visitor:other', cap: 6 }], 2), 'total');
});

test('two servers share one request limit', async () => {
  const [a, b] = [make(), make()];
  assert.deepEqual([await a.hit('v', 2, 1000), await b.hit('v', 2, 1000), await a.hit('v', 2, 1000)], [0, 0, 5]);
});

test('never sends a visitor address', () => assert.ok(!seen.some((body) => body.includes('203.0.113.9'))));

test('keeps a cap when Redis is down', async (t) => {
  t.mock.method(console, 'error', () => {});
  broken = true;
  const store = make();
  assert.equal(await store.reserve('d2', costs, 5), null);
  assert.equal(await store.reserve('d2', costs, 5), 'visitor:203.0.113.9');
  broken = false;
});
