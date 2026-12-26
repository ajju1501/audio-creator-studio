// Spending and rate counters in a shared Redis (Upstash, over HTTPS), so every server instance sees the same totals.
import { createHmac } from 'node:crypto';
import type { UsageStore } from './usage';

const KEEP_SECONDS = 2 * 24 * 60 * 60;

export class RedisUsage implements UsageStore {
  /** If Redis cannot be reached, `backup` keeps counting so that a cap always applies. */
  constructor(private url: string, private token: string, private backup: UsageStore) {}

  /** Visitor addresses are never stored, only a keyed hash of them. */
  private name(...parts: string[]) {
    return `acs:${createHmac('sha256', this.token).update(parts.join('|')).digest('hex').slice(0, 32)}`;
  }

  private async run(commands: (string | number)[][]): Promise<unknown[]> {
    const response = await fetch(`${this.url.replace(/\/$/, '')}/multi-exec`, {
      method: 'POST',
      headers: { authorization: `Bearer ${this.token}`, 'content-type': 'application/json' },
      body: JSON.stringify(commands),
      signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) throw new Error(`Redis answered ${response.status}`);
    const replies = await response.json() as { result?: unknown; error?: string }[];
    if (!Array.isArray(replies) || replies.length !== commands.length || replies.some((reply) => reply.error)) throw new Error('Redis refused a command');
    return replies.map((reply) => reply.result);
  }

  private async orBackup<T>(work: () => Promise<T>, backup: () => Promise<T>): Promise<T> {
    try {
      return await work();
    } catch (error) {
      console.error(`[usage] shared counter unavailable: ${error instanceof Error ? error.message : 'error'}`);
      return backup();
    }
  }

  hit(key: string, limit: number, windowMs: number) {
    return this.orBackup(async () => {
      const name = this.name('hit', key);
      const [, count, left] = await this.run([['SET', name, 0, 'PX', windowMs, 'NX'], ['INCR', name], ['PTTL', name]]);
      return Number(count) > limit ? Math.max(1, Math.ceil(Number(left) / 1000)) : 0;
    }, () => this.backup.hit(key, limit, windowMs));
  }

  reserve(day: string, costs: { key: string; cap: number }[], rupees: number) {
    return this.orBackup(async () => {
      // Adding first and giving back when over means two requests at once can never both slip under the cap.
      const totals = await this.add(day, costs.map(({ key }) => key), rupees);
      const over = costs.find(({ cap }, i) => !(totals[i] <= cap + 1e-9));
      if (!over) return null;
      await this.add(day, costs.map(({ key }) => key), -rupees);
      return over.key;
    }, () => this.backup.reserve(day, costs, rupees));
  }

  async adjust(day: string, keys: string[], rupees: number) {
    if (rupees) await this.orBackup(async () => void (await this.add(day, keys, rupees)), () => this.backup.adjust(day, keys, rupees));
  }

  private async add(day: string, keys: string[], rupees: number): Promise<number[]> {
    const names = keys.map((key) => this.name('spent', day, key));
    const replies = await this.run(names.flatMap((name) => [['INCRBYFLOAT', name, rupees], ['EXPIRE', name, KEEP_SECONDS]]));
    return names.map((_, i) => Number(replies[i * 2]));
  }
}
