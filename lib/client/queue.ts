/** Runs jobs with a limit on how many go at once. One failed job never stops the others by itself. */
export interface QueueOptions<T> {
  limit: number;
  signal?: AbortSignal;
  /** Give up on the rest after this many failures in a row, for example when the server is down. */
  stopAfter?: number;
  onStart?: (item: T) => void;
  onDone?: (item: T) => void;
  onFail?: (item: T, error: unknown) => void;
}
export interface QueueResult { done: number; failed: number; skipped: number; gaveUp: boolean }

export async function runQueue<T>(items: readonly T[], job: (item: T) => Promise<void>, options: QueueOptions<T>): Promise<QueueResult> {
  const { limit, signal, stopAfter = Infinity, onStart, onDone, onFail } = options;
  const result: QueueResult = { done: 0, failed: 0, skipped: 0, gaveUp: false };
  let next = 0;
  let inARow = 0;
  const worker = async () => {
    while (next < items.length && !signal?.aborted && !result.gaveUp) {
      const item = items[next++];
      onStart?.(item);
      try {
        await job(item);
        result.done++;
        inARow = 0;
        onDone?.(item);
      } catch (error) {
        if (signal?.aborted) return;
        result.failed++;
        if (++inARow >= stopAfter) result.gaveUp = true;
        onFail?.(item, error);
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  result.skipped = items.length - result.done - result.failed;
  return result;
}
