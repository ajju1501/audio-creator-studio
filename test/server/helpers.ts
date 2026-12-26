import { mkdtempSync, rmSync } from 'node:fs';
import { createServer, type IncomingHttpHeaders } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { TestContext } from 'node:test';
import { clearMemoryCache } from '../../lib/server/cache';
import { settings } from '../../lib/server/sarvam';
import { MemoryUsage, setUsageStore } from '../../lib/server/usage';
import { writeWav } from '../../lib/server/wav';
import type { Episode } from '../../lib/types';

export interface Seen { path: string; headers: IncomingHttpHeaders; body: string; json: Record<string, any> }
type Reply = [status: number, body: unknown] | 'hang up';

/** A local stand-in for Sarvam. No test ever reaches the real service. */
export async function standIn(t: TestContext, reply: (call: Seen, number: number) => Reply | Promise<Reply>) {
  const seen: Seen[] = [];
  const server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (d: Buffer) => chunks.push(d));
    req.on('end', async () => {
      const body = Buffer.concat(chunks).toString('latin1');
      const text = Buffer.concat(chunks).toString();
      const call = { path: req.url!, headers: req.headers, body, json: text.startsWith('{') ? JSON.parse(text) : {} };
      seen.push(call);
      const answer = await reply(call, seen.length);
      if (answer === 'hang up') return void req.socket.destroy();
      res.writeHead(answer[0], { 'content-type': 'application/json' }).end(JSON.stringify(answer[1]));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const cache = mkdtempSync(join(tmpdir(), 'acs-server-'));
  const before = { ...process.env };
  Object.assign(process.env, {
    SARVAM_BASE_URL: `http://127.0.0.1:${(server.address() as { port: number }).port}`,
    SARVAM_API_KEY: 'secret-test-key',
    CACHE_DIR: cache,
    DAILY_SPEND_CAP_RUPEES: '50',
    VISITOR_DAILY_CAP_RUPEES: '50',
  });
  settings.retryMs = 1;
  clearMemoryCache();
  setUsageStore(new MemoryUsage());
  t.after(() => {
    server.closeAllConnections();
    server.close();
    process.env = before;
    rmSync(cache, { recursive: true, force: true });
  });
  return seen;
}

export const post = (body: unknown, headers: Record<string, string> = {}) =>
  new Request('http://localhost:3000/api', {
    method: 'POST',
    headers: { host: 'localhost:3000', ...headers },
    body: body instanceof FormData ? body : JSON.stringify(body),
  });

export const wav = (seconds: number) => {
  const pcm = Buffer.alloc(Math.round(seconds * 24_000) * 2);
  for (let i = 0; i < pcm.length / 2; i++) pcm.writeInt16LE(Math.round(8000 * Math.sin(i / 20)), i * 2);
  return writeWav({ rate: 24_000, channels: 1 }, pcm);
};

export const chat = (content: unknown, finish = 'stop'): Reply => [200, {
  choices: [{ finish_reason: finish, message: { content: typeof content === 'string' ? content : JSON.stringify(content) } }],
  usage: { prompt_tokens: 1000, completion_tokens: 500 },
}];

export const episode: Episode = {
  title: 'దెయ్యం కథ',
  language: 'te-IN',
  characters: [
    { id: 'c1', name: 'రాము', role: 'boy', voice: { speaker: 'charan_te_companion', pace: 1.1, pitch: 0.35 } },
    { id: 'c2', name: 'అమ్మమ్మ', role: 'grandmother', voice: { speaker: 'roopa_hi_narration', pace: 0.8, pitch: -0.3, aged: true } },
  ],
  scenes: [{
    id: 's1', title: 'రాత్రి', mood: 'spooky',
    lines: [
      { id: 'l1', characterId: 'c1', text: 'అమ్మమ్మా, ఆ శబ్దం ఏమిటి?' },
      { id: 'l2', characterId: 'c2', text: 'అది గాలి రా, భయపడకు.', effect: 'wind' },
    ],
  }],
};
