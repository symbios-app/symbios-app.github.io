// Blijvende cache (IndexedDB) voor gegevens van gevolgde gebieden; veel groter dan localStorage.
type Entry = { value: unknown; expires: number };
const memory = new Map<string, Entry>();
let opening: Promise<IDBDatabase | null> | undefined;

function database() {
  opening ??= new Promise((resolve) => {
    try {
      const request = indexedDB.open('apitest', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('cache');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null); // geen IndexedDB (privévenster, test): alleen geheugen
    }
  });
  return opening;
}

async function transaction<T>(mode: IDBTransactionMode, act: (store: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> {
  const db = await database();
  if (!db) return undefined;
  return new Promise((resolve) => {
    try {
      const request = act(db.transaction('cache', mode).objectStore('cache'));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(undefined);
    } catch {
      resolve(undefined);
    }
  });
}

/** Verse waarde uit de blijvende cache, anders ophalen en bewaren. */
export async function keep<T>(key: string, ttlMs: number, load: () => Promise<T>, now = Date.now()): Promise<T> {
  const hit = (await transaction<Entry>('readonly', (s) => s.get(key))) ?? memory.get(key);
  if (hit && hit.expires > now) return hit.value as T;
  const value = await load();
  const entry = { value, expires: now + ttlMs };
  memory.set(key, entry);
  await transaction('readwrite', (s) => s.put(entry, key));
  return value;
}

export async function keptCount() {
  return (await transaction<number>('readonly', (s) => s.count())) ?? memory.size;
}

export async function clearKept() {
  memory.clear();
  await transaction('readwrite', (s) => s.clear());
}
