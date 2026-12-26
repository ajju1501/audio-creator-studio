// Text is saved in localStorage and voice clips in IndexedDB. Nothing here leaves the browser.
import { parseProject } from './project';
import type { ClipKey, Project } from './project';

const PROJECT = 'audio-creator-studio';

export function loadProject(): Project | null {
  try { return parseProject(localStorage.getItem(PROJECT)); } catch { return null; }
}

/** False if the browser refused to save. */
export function saveProject(project: Project): boolean {
  try {
    localStorage.setItem(PROJECT, JSON.stringify(project));
    return true;
  } catch { return false; }
}

export interface ClipStore {
  keys(): Promise<ClipKey[]>;
  get(key: ClipKey): Promise<ArrayBuffer | undefined>;
  put(key: ClipKey, audio: ArrayBuffer): Promise<void>;
  remove(keys: ClipKey[]): Promise<void>;
}

const wait = <T>(request: IDBRequest<T>) => new Promise<T>((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

/** If the browser blocks storage or it is full, clips stay in memory until the page closes. */
export function clipStore(onMemoryOnly: () => void): ClipStore {
  const memory = new Map<ClipKey, ArrayBuffer>();
  let opening: Promise<IDBDatabase | null> | undefined;
  const open = () => (opening ??= (async () => {
    try {
      const request = indexedDB.open(PROJECT, 1);
      request.onupgradeneeded = () => request.result.createObjectStore('clips');
      return await wait(request);
    } catch {
      onMemoryOnly();
      return null;
    }
  })());
  const store = async (mode: IDBTransactionMode) => (await open())?.transaction('clips', mode).objectStore('clips');

  return {
    async keys() {
      const saved = await store('readonly').then((s) => (s ? wait(s.getAllKeys()) : [])).catch(() => []);
      return [...memory.keys(), ...(saved as ClipKey[])];
    },
    async get(key) {
      const held = memory.get(key);
      if (held) return held.slice(0);
      const clips = await store('readonly');
      return clips ? ((await wait(clips.get(key))) as ArrayBuffer | undefined) : undefined;
    },
    async put(key, audio) {
      try {
        const clips = await store('readwrite');
        if (clips) {
          await wait(clips.put(audio, key));
          return;
        }
      } catch { onMemoryOnly(); }
      memory.set(key, audio);
    },
    async remove(keys) {
      for (const key of keys) memory.delete(key);
      const clips = await store('readwrite').catch(() => undefined);
      if (clips) await Promise.all(keys.map((key) => wait(clips.delete(key)))).catch(() => {});
    },
  };
}
