// Remembers paid results in memory, and in a temp folder when the host allows it.
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, readdir, rename, stat, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { shared } from './shared';

const MEMORY_BYTES = 64 * 1024 * 1024;
const DISK_BYTES = 256 * 1024 * 1024;
const MAX_AGE_MS = 24 * 60 * 60_000; // Scripts are the visitor's own writing, so nothing is kept longer.
const PRUNE_EVERY = 50;

const memory = shared('cache', () => new Map<string, { data: Buffer; at: number }>());
const count = shared('cache-count', () => ({ bytes: 0, writes: 0 }));

const folder = () => process.env.CACHE_DIR || join(tmpdir(), 'audio-creator-studio-cache');

export function cacheKey(...parts: (string | Uint8Array)[]) {
  const hash = createHash('sha256');
  for (const part of parts) hash.update(String(part.length)).update(':').update(part);
  return hash.digest('hex');
}

function remember(key: string, data: Buffer, at: number) {
  forget(key);
  if (data.length > MEMORY_BYTES / 4) return;
  memory.set(key, { data, at });
  count.bytes += data.length;
  for (const oldest of memory.keys()) {
    if (count.bytes <= MEMORY_BYTES) break;
    forget(oldest);
  }
}

function forget(key: string) {
  const entry = memory.get(key);
  if (entry && memory.delete(key)) count.bytes -= entry.data.length;
}

export async function readCache(key: string): Promise<Buffer | null> {
  const hit = memory.get(key);
  if (hit && Date.now() - hit.at < MAX_AGE_MS) {
    remember(key, hit.data, hit.at);
    return hit.data;
  }
  forget(key);
  try {
    const file = join(folder(), key);
    const { mtimeMs } = await stat(file);
    if (Date.now() - mtimeMs >= MAX_AGE_MS) return null;
    const data = await readFile(file);
    remember(key, data, mtimeMs);
    return data;
  } catch {
    return null;
  }
}

export async function writeCache(key: string, data: Buffer) {
  remember(key, data, Date.now());
  try {
    const dir = folder();
    await mkdir(dir, { recursive: true, mode: 0o700 });
    const temp = join(dir, `${key}.${randomUUID()}.tmp`);
    await writeFile(temp, data, { mode: 0o600 });
    await rename(temp, join(dir, key)); // So nobody reads a half-written file.
    if (count.writes++ % PRUNE_EVERY === 0) await prune(dir);
  } catch {
    // A read-only or full disk only means the memory copy is used.
  }
}

async function prune(dir: string) {
  const files = await Promise.all(
    (await readdir(dir)).map(async (name) => {
      const file = join(dir, name);
      const info = await stat(file).catch(() => null);
      return info?.isFile() ? { file, size: info.size, at: info.mtimeMs } : null;
    }),
  );
  let total = 0;
  for (const entry of files.filter((f) => f !== null).sort((a, b) => b.at - a.at)) {
    total += entry.size;
    if (total > DISK_BYTES || Date.now() - entry.at >= MAX_AGE_MS) await unlink(entry.file).catch(() => {});
  }
}

export function clearMemoryCache() {
  memory.clear();
  count.bytes = 0;
}
