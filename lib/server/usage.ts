// Rate limits and the daily spending cap.
//
// Counters live in shared Redis when the host provides one (KV_REST_API_URL and KV_REST_API_TOKEN).
// Otherwise they live in this process's memory, which is exact for one server. On serverless hosting
// without Redis each instance counts alone, so the real total can go over the cap.
import { AppError } from './errors';
import { RedisUsage } from './redis-usage';
import { shared } from './shared';

export interface UsageStore {
  /** Counts one request. Resolves to 0 if allowed, otherwise the seconds to wait. */
  hit(key: string, limit: number, windowMs: number): Promise<number>;
  /** Adds the cost to every counter for that day, or to none if any would pass its cap. */
  reserve(day: string, costs: { key: string; cap: number }[], rupees: number): Promise<string | null>;
  /** Corrects a reservation: negative gives money back. */
  adjust(day: string, keys: string[], rupees: number): Promise<void>;
}

export class MemoryUsage implements UsageStore {
  private hits = new Map<string, number[]>();
  private day = '';
  private spent = new Map<string, number>();

  async hit(key: string, limit: number, windowMs: number) {
    const now = Date.now();
    if (this.hits.size > 5000) {
      for (const [k, times] of this.hits) if (times[times.length - 1] <= now - windowMs) this.hits.delete(k);
    }
    const recent = (this.hits.get(key) ?? []).filter((t) => t > now - windowMs);
    if (recent.length >= limit) {
      this.hits.set(key, recent);
      return Math.max(1, Math.ceil((recent[0] + windowMs - now) / 1000));
    }
    recent.push(now);
    this.hits.set(key, recent);
    return 0;
  }

  async reserve(day: string, costs: { key: string; cap: number }[], rupees: number) {
    if (day !== this.day) {
      this.day = day;
      this.spent.clear();
    }
    const over = costs.find(({ key, cap }) => (this.spent.get(key) ?? 0) + rupees > cap);
    if (over) return over.key;
    for (const { key } of costs) this.spent.set(key, (this.spent.get(key) ?? 0) + rupees);
    return null;
  }

  async adjust(day: string, keys: string[], rupees: number) {
    if (day !== this.day) return;
    for (const key of keys) this.spent.set(key, Math.max(0, (this.spent.get(key) ?? 0) + rupees));
  }
}

function chooseStore(): UsageStore {
  const { KV_REST_API_URL: url, KV_REST_API_TOKEN: token } = process.env;
  return url && token ? new RedisUsage(url, token, new MemoryUsage()) : new MemoryUsage();
}
const current = shared<{ usage: UsageStore }>('usage', () => ({ usage: chooseStore() }));
export const setUsageStore = (store: UsageStore) => void (current.usage = store);

export type Route = 'analyze' | 'speak' | 'translate' | 'check' | 'pdf' | 'understand' | 'dictate' | 'shape' | 'subtitles' | 'dub' | 'dub-status' | 'dub-result';
const WINDOW_MS = 10 * 60_000;
// An episode has up to 80 lines, so the per-line routes allow a few episodes' worth.
const REQUESTS: Record<Route, number> = { analyze: 10, translate: 10, speak: 300, check: 300, pdf: 12, understand: 10, dictate: 60, shape: 10, subtitles: 15, dub: 6, 'dub-status': 400, 'dub-result': 30 };

export async function limitRequests(visitor: string, route: Route) {
  const wait = await current.usage.hit(`${route}:${visitor}`, REQUESTS[route], WINDOW_MS);
  if (wait) throw new AppError(429, `You are going a little fast. Please try again in ${wait > 90 ? `${Math.ceil(wait / 60)} minutes` : `${wait} seconds`}.`, wait);
}

function rupeesFrom(name: string, fallback: number) {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === '') return fallback;
  const value = Number(raw);
  return Number.isFinite(value) && value >= 0 ? value : fallback; // A typo must not remove the cap.
}
export const dailyCap = () => rupeesFrom('DAILY_SPEND_CAP_RUPEES', 150);
/** Dubbing costs far more than voices, so it has its own share of the daily total and can never use up all of it. */
export const dubCap = () => rupeesFrom('DUB_DAILY_CAP_RUPEES', 60);
export const visitorCap = () => rupeesFrom('VISITOR_DAILY_CAP_RUPEES', 25);

const TOTAL = 'total';
const DUBS = 'dubs';

/** The owner's own networks have no visitor cap, so testing is not cut short. Everything still counts towards the daily total. */
const isOwner = (visitor: string) =>
  /[.:]/.test(visitor) && (process.env.OWNER_NETWORKS ?? '').split(',').some((network) => network.trim().toLowerCase() === visitor);

/** Sets money aside before a paid call. Call the result with what it really cost (0 if it failed unbilled). */
export async function reserveSpend(visitor: string, rupees: number, dubbing = false) {
  const day = new Date().toISOString().slice(0, 10);
  const mine = `visitor:${visitor}`;
  const costs = [{ key: TOTAL, cap: dailyCap() }, { key: mine, cap: isOwner(visitor) ? dailyCap() : visitorCap() }];
  if (dubbing) costs.push({ key: DUBS, cap: dubCap() });
  const over = await current.usage.reserve(day, costs, rupees);
  if (over === TOTAL) throw new AppError(429, "Today's free voice budget is used up. Please come back tomorrow.");
  if (over === DUBS) throw new AppError(429, "Today's free dubbing is used up. Please come back tomorrow. You can still make audio episodes in the studio.");
  if (over) throw new AppError(429, 'You have used your share of today\'s free voice budget. Please come back tomorrow.');
  return (actual: number) => current.usage.adjust(day, costs.map(({ key }) => key), actual - rupees);
}
