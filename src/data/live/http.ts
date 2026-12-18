// Zuinig ophalen vanaf het apparaat van de bezoeker: antwoorden bewaren (geheugen en IndexedDB),
// per bron de aanvragen uit elkaar houden, en bij 429 of 5xx even wachten en opnieuw.
// Tijdelijk rechtstreeks vanuit de browser (docs/decisions/004-echte-data.md); later via de Worker.

/** `symbios` is onze eigen Worker (/api), die de bronnen met een sleutel aanroept. */
export type Source = 'openmeteo' | 'air' | 'gbif' | 'bro' | 'pdok' | 'locatie' | 'photon' | 'soilgrids' | 'luchtmeetnet' | 'kaartinfo' | 'symbios' | 'wdpa'
  | 'hubeau' | 'usgs' | 'glofas' | 'worldcover';

/** Minimale tijd tussen twee aanvragen (ms) en het aantal tegelijk, ruim onder de grenzen van de bronnen. */
const LIMITS: Record<Source, { gap: number; parallel: number }> = {
  openmeteo: { gap: 250, parallel: 2 },
  air: { gap: 250, parallel: 2 },
  // GBIF noemt geen vaste grens: bij drukte antwoordt het met 429, dan remt slowDown() de hele rij.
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
  // ESA WorldCover-tegels (Terrascope): dezelfde tegels als de kaartlaag, hoogstens negen per gebied, één keer per half jaar.
  worldcover: { gap: 100, parallel: 3 },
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

/**
 * `pause`: tot wanneer de hele bron wacht na een 429. Daarna voor de rest van het bezoek één tegelijk (`parallel`) en
 * minstens `SLOW_GAP` ertussen (`gap`), zodat de grens niet steeds opnieuw geraakt wordt.
 */
type Queue = { running: number; last: number; pause: number; parallel: number; gap: number; waiting: { priority: number; go: () => void }[] };
/**
 * Volgorde in de rij van een bron: wat de score en de tegels nodig hebben eerst (`high`), wat pas verderop op de pagina
 * staat achteraan (`low`). Binnen dezelfde voorrang wie het eerst kwam.
 */
export type Priority = 'high' | 'normal' | 'low';
const PRIORITY: Record<Priority, number> = { high: 0, normal: 1, low: 2 };
/** Tussenruimte na een 429. GBIF liet na een eerste golf van ±8 aanvragen ongeveer één per 2 s toe (12-12-2026). */
export const SLOW_GAP = 2000;
const queues = new Map<Source, Queue>();
const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

function queueOf(source: Source): Queue {
  const queue = queues.get(source) ?? { running: 0, last: 0, pause: 0, parallel: LIMITS[source].parallel, gap: LIMITS[source].gap, waiting: [] };
  queues.set(source, queue);
  return queue;
}

/**
 * Een bron zegt "te veel" (429): de hele rij wacht, niet alleen deze aanvraag, en daarna één tegelijk. Anders vraagt de
 * andere plek in de rij gewoon door en krijgt ook 429 (gemeten bij GBIF: 20 weigeringen op één pagina).
 */
export function slowDown(source: Source, ms: number, now = Date.now()) {
  const queue = queueOf(source);
  queue.pause = Math.max(queue.pause, now + ms);
  queue.parallel = 1;
  queue.gap = Math.max(queue.gap, SLOW_GAP);
}

async function slot<T>(source: Source, task: () => Promise<T>, priority: Priority = 'normal'): Promise<T> {
  const queue = queueOf(source);
  while (queue.running >= queue.parallel) {
    await new Promise<void>((go) => {
      const rank = PRIORITY[priority];
      const at = queue.waiting.findIndex((w) => w.priority > rank);
      queue.waiting.splice(at < 0 ? queue.waiting.length : at, 0, { priority: rank, go });
    });
  }
  queue.running++;
  try {
    const start = Math.max(queue.last + queue.gap, queue.pause, Date.now());
    queue.last = start;
    // Wachten op de beurt; zegt de bron intussen "te veel", dan ook tot die pauze voorbij is.
    for (let wait = start - Date.now(); wait > 0; wait = Math.max(start, queue.pause) - Date.now()) await sleep(wait);
    return await task();
  } finally {
    queue.running--;
    queue.waiting.shift()?.go();
  }
}

export async function request(source: Source, url: string, { timeout = 60_000, retries = 3, init = {} as RequestInit, priority = 'normal' as Priority } = {}): Promise<Response> {
  return slot(source, async () => {
    for (let attempt = 0; ; attempt++) {
      let response: Response;
      // Ook een nieuwe poging telt als aanvraag voor de tussenruimte.
      const queue = queueOf(source);
      queue.last = Math.max(queue.last, Date.now());
      try {
        response = await fetch(url, { ...init, signal: AbortSignal.timeout(timeout) });
      } catch {
        throw new SourceError(source, null, 'unreachable');
      }
      if (response.ok) return response;
      const retryable = response.status === 429 || response.status >= 500;
      if (!retryable || attempt >= retries) throw new SourceError(source, response.status, `HTTP ${response.status}`);
      const asked = Number(response.headers.get('Retry-After')) * 1000;
      const wait = Math.min(30_000, asked || 2000 * 3 ** attempt);
      if (response.status === 429) slowDown(source, wait);
      await sleep(wait);
    }
  }, priority);
}

/**
 * JSON van een bron. Een antwoord kan met status 200 beginnen en daarna afbreken (groot antwoord, drukke bron, of
 * de tijd is om): dan één keer opnieuw, na een korte pauze.
 */
export async function getJson<T = any>(source: Source, url: string, options?: { timeout?: number; retries?: number; priority?: Priority }): Promise<T> { // eslint-disable-line @typescript-eslint/no-explicit-any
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
