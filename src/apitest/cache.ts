// Bewaren in de browser (met vervaltijd) en een rem per bron. Valt localStorage weg, dan alleen geheugen.
type Entry<T> = { data: T; fetchedAt: number; expires: number };
const PREFIX = 'bron:';
const memory = new Map<string, Entry<unknown>>();
const pending = new Map<string, Promise<unknown>>();

function read<T>(key: string): Entry<T> | undefined {
  try {
    const stored = localStorage.getItem(PREFIX + key);
    if (stored) return JSON.parse(stored);
  } catch { /* geblokkeerd of beschadigd */ }
  return memory.get(key) as Entry<T> | undefined;
}

function write(key: string, entry: Entry<unknown>) {
  memory.set(key, entry);
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(entry));
  } catch {
    // Vol: gooi al onze bewaarde antwoorden weg en probeer het niet opnieuw.
    try {
      Object.keys(localStorage).filter((k) => k.startsWith(PREFIX)).forEach((k) => localStorage.removeItem(k));
    } catch { /* alleen geheugen */ }
  }
}

/** Verse waarde uit de cache, anders ophalen. Gelijktijdige vragen delen één aanvraag. */
export async function cached<T>(key: string, ttlMs: number, load: () => Promise<T>, now = Date.now()) {
  const hit = read<T>(key);
  if (hit && hit.expires > now) return { data: hit.data, fetchedAt: hit.fetchedAt, fromCache: true };
  let request = pending.get(key) as Promise<T> | undefined;
  if (!request) {
    request = load().finally(() => pending.delete(key));
    pending.set(key, request);
  }
  const data = await request;
  write(key, { data, fetchedAt: now, expires: now + ttlMs });
  return { data, fetchedAt: now, fromCache: false };
}

/** Weigert als er in de afgelopen minuut al `perMinute` aanvragen naar deze bron gingen. */
export function takeSlot(source: string, perMinute: number, now = Date.now()) {
  const key = `rem:${source}`;
  const recent = (read<number[]>(key)?.data ?? []).filter((t) => now - t < 60_000);
  if (recent.length >= perMinute) {
    const wait = Math.ceil((60_000 - (now - recent[0])) / 1000);
    throw new Error(`Even wachten (${wait} s): hooguit ${perMinute} aanvragen per minuut voor deze bron.`);
  }
  write(key, { data: [...recent, now], fetchedAt: now, expires: now + 60_000 });
}

export async function fetchJson(url: string) {
  const response = await fetch(url, { signal: AbortSignal.timeout(60_000) });
  if (response.status === 429) throw new Error('De limiet van deze bron is bereikt. Probeer het over een paar minuten opnieuw.');
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200)}`);
  return response.json();
}
