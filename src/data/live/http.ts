// Zuinig ophalen vanaf het apparaat van de bezoeker: antwoorden bewaren (geheugen en IndexedDB),
// per bron de aanvragen uit elkaar houden, en bij 429 of 5xx even wachten en opnieuw.
// Tijdelijk rechtstreeks vanuit de browser (docs/decisions/004-echte-data.md); later via de Worker.

/** `symbios` is onze eigen Worker (/api), die de bronnen met een sleutel aanroept. */
export type Source = 'openmeteo' | 'air' | 'gbif' | 'bro' | 'pdok' | 'locatie' | 'photon' | 'soilgrids' | 'luchtmeetnet' | 'kaartinfo' | 'symbios' | 'wdpa'
  | 'hubeau' | 'usgs' | 'glofas';

/** Minimale tijd tussen twee aanvragen (ms) en het aantal tegelijk, ruim onder de grenzen van de bronnen. */
const LIMITS: Record<Source, { gap: number; parallel: number }> = {
  openmeteo: { gap: 250, parallel: 2 },
  air: { gap: 250, parallel: 2 },
  gbif: { gap: 350, parallel: 2 },
  bro: { gap: 500, parallel: 2 },
  pdok: { gap: 100, parallel: 4 },
  locatie: { gap: 250, parallel: 1 },
  // Photon (komoot) vraagt om redelijk gebruik: één tegelijk, en het zoekveld wacht al tot je klaar bent met typen.
  photon: { gap: 1000, parallel: 1 },
  soilgrids: { gap: 12_000, parallel: 1 },
  // Luchtmeetnet: hoogstens 100 aanvragen per 5 minuten; een gebied vraagt er hoogstens 15.
  luchtmeetnet: { gap: 400, parallel: 2 },
  // Klikken op een kaartlaag (GetFeatureInfo bij PDOK, BIJ12 of RIVM): één aanvraag per klik.
  kaartinfo: { gap: 300, parallel: 2 },
  symbios: { gap: 200, parallel: 2 },
  // WDPA (UNEP-WCMC): een klik op de kaart of een gebied openen; hun kaartdienst is gedeeld, dus rustig aan.
  wdpa: { gap: 300, parallel: 2 },
  // Hub'Eau (Frankrijk): geen vaste grens, wel redelijk gebruik gevraagd.
  hubeau: { gap: 300, parallel: 2 },
  // USGS via api.data.gov: zonder sleutel een lage grens per uur per adres; een gebied vraagt er hoogstens zes.
  usgs: { gap: 1000, parallel: 1 },
  // GloFAS (Open-Meteo Flood API): telt mee in dezelfde daggrens als het weer.
  glofas: { gap: 250, parallel: 2 },
};

export class SourceError extends Error {
  constructor(public source: Source, public status: number | null, message: string) {
    super(message);
  }
}

const memory = new Map<string, Promise<unknown>>();
let database: Promise<IDBDatabase | null> | undefined;

function openDatabase() {
  database ??= new Promise<IDBDatabase | null>((resolve) => {
    try {
      const request = indexedDB.open('symbios', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('cache');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null); // geen opslag beschikbaar: dan alleen het geheugen
    }
  });
  return database;
}

async function stored(key: string): Promise<{ at: number; value: unknown } | null> {
  const db = await openDatabase();
  if (!db) return null;
  return new Promise((resolve) => {
    const request = db.transaction('cache').objectStore('cache').get(key);
    request.onsuccess = () => resolve(request.result ?? null);
    request.onerror = () => resolve(null);
  });
}

async function keep(key: string, value: unknown) {
  const db = await openDatabase();
  try {
    db?.transaction('cache', 'readwrite').objectStore('cache').put({ at: Date.now(), value }, key);
  } catch {
    /* vol of geblokkeerd: dan niet bewaren */
  }
}

export async function clearCache() {
  memory.clear();
  const db = await openDatabase();
  db?.transaction('cache', 'readwrite').objectStore('cache').clear();
}

/** Alleen de bewaarde antwoorden waarvan de sleutel met een van deze voorvoegsels begint (geheugen en IndexedDB). */
export async function clearCacheFor(prefixes: string[]) {
  const matches = (key: string) => prefixes.some((p) => key.startsWith(p));
  for (const key of [...memory.keys()]) if (matches(key)) memory.delete(key);
  const db = await openDatabase();
  if (!db) return;
  await new Promise<void>((done) => {
    try {
      const transaction = db.transaction('cache', 'readwrite');
      const request = transaction.objectStore('cache').openKeyCursor();
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) return;
        if (matches(String(cursor.key))) transaction.objectStore('cache').delete(cursor.key);
        cursor.continue();
      };
      transaction.oncomplete = () => done();
      transaction.onerror = () => done();
      transaction.onabort = () => done();
    } catch {
      done();
    }
  });
}

/**
 * Het (verwerkte) resultaat `ttl` milliseconden bewaren. Bij een storing is een verouderd antwoord beter
 * dan niets, dus dat wordt dan gebruikt.
 */
export function cached<T>(key: string, ttl: number, load: () => Promise<T>): Promise<T> {
  let hit = memory.get(key) as Promise<T> | undefined;
  if (!hit) {
    hit = stored(key).then(async (old) => {
      if (old && Date.now() - old.at < ttl) return old.value as T;
      try {
        const value = await load();
        void keep(key, value);
        return value;
      } catch (e) {
        if (old) return old.value as T;
        throw e;
      }
    });
    memory.set(key, hit);
    hit.catch(() => memory.delete(key));
  }
  return hit;
}

type Queue = { running: number; last: number; waiting: (() => void)[] };
const queues = new Map<Source, Queue>();
const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

async function slot<T>(source: Source, task: () => Promise<T>): Promise<T> {
  const limit = LIMITS[source];
  const queue = queues.get(source) ?? { running: 0, last: 0, waiting: [] };
  queues.set(source, queue);
  while (queue.running >= limit.parallel) await new Promise<void>((next) => queue.waiting.push(next));
  queue.running++;
  try {
    const wait = queue.last + limit.gap - Date.now();
    queue.last = Math.max(Date.now(), queue.last + limit.gap);
    if (wait > 0) await sleep(wait);
    return await task();
  } finally {
    queue.running--;
    queue.waiting.shift()?.();
  }
}

export async function request(source: Source, url: string, { timeout = 60_000, retries = 3, init = {} as RequestInit } = {}): Promise<Response> {
  return slot(source, async () => {
    for (let attempt = 0; ; attempt++) {
      let response: Response;
      try {
        response = await fetch(url, { ...init, signal: AbortSignal.timeout(timeout) });
      } catch {
        throw new SourceError(source, null, 'unreachable');
      }
      if (response.ok) return response;
      const retryable = response.status === 429 || response.status >= 500;
      if (!retryable || attempt >= retries) throw new SourceError(source, response.status, `HTTP ${response.status}`);
      const asked = Number(response.headers.get('Retry-After')) * 1000;
      await sleep(Math.min(30_000, asked || 2000 * 3 ** attempt));
    }
  });
}

/**
 * JSON van een bron. Een antwoord kan met status 200 beginnen en daarna afbreken (groot antwoord, drukke bron, of
 * de tijd is om): dan één keer opnieuw, na een korte pauze.
 */
export async function getJson<T = any>(source: Source, url: string, options?: { timeout?: number; retries?: number }): Promise<T> { // eslint-disable-line @typescript-eslint/no-explicit-any
  for (let attempt = 0; ; attempt++) {
    const response = await request(source, url, options);
    try {
      return (await response.json()) as T;
    } catch {
      if (attempt >= Math.min(1, options?.retries ?? 3)) throw new SourceError(source, response.status, 'broken response');
      await sleep(BROKEN_PAUSE);
    }
  }
}
/** Pauze voor een nieuwe poging na een afgebroken antwoord (ms). */
export const BROKEN_PAUSE = 1500;

export const HOUR = 3_600_000;
export const DAY = 24 * HOUR;
