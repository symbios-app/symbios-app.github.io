/** /api/knmi/* – elke externe aanvraag gaat via guarded() (docs/decisions/001-budgetbewaking.md). */
import { Hono, type Context } from 'hono';
import { guarded, type GuardResult, type GuardStore } from '../lib/guard';
import {
  COLLECTIONS, EDR, InputError, WMS, WMS_DATASETS, firstLayer, latestReadings, mapUrl, nearestStation,
  parseCoverage, parseDay, parsePoint, parseRange, parseStations, relevant, type Series, type Station, type WmsLayer,
} from '../sources/knmi';

export type KnmiDeps = { store: GuardStore; edrKey?: string; wmsKey?: string; fetch: typeof fetch; now?: () => number };
type Env = { Variables: { knmi: KnmiDeps } };

class Unavailable extends Error {}
const DAY = 86_400;

function unwrap<T>(result: GuardResult<T>): { value: T; stale: boolean } {
  if (result.state === 'unavailable') {
    throw new Unavailable({
      quota: 'De aanvraaglimiet voor KNMI is bereikt. Probeer het later opnieuw.',
      upstream: 'KNMI is nu niet bereikbaar.',
      store: 'De budgetbewaking is niet bereikbaar (migratie en Supabase-secrets controleren).',
    }[result.reason]);
  }
  return { value: result.value, stale: result.state === 'stale' };
}

async function edr<T>(deps: KnmiDeps, key: string, ttlSeconds: number, path: string, parse: (json: any) => T) {
  if (!deps.edrKey) throw new Unavailable('KNMI_EDR_KEY ontbreekt.');
  return unwrap(await guarded<T>(deps.store, {
    key, source: 'knmi-edr', ttlSeconds,
    request: (signal) => deps.fetch(`${EDR}/${path}`, { signal, headers: { Authorization: deps.edrKey! } }),
    parse: async (res) => parse(await res.json()),
  }));
}

const stations = (deps: KnmiDeps) =>
  edr<Station[]>(deps, 'knmi-edr:stations', 30 * DAY, `${COLLECTIONS.latest}/locations`, parseStations);

function wms<T>(deps: KnmiDeps, key: string, ttlSeconds: number, url: string, parse: (res: Response) => Promise<T>) {
  if (!deps.wmsKey) throw new Unavailable('KNMI_WMS_KEY ontbreekt.');
  return guarded<T>(deps.store, {
    key, source: 'knmi-wms', ttlSeconds, timeoutMs: 15_000,
    request: (signal) => deps.fetch(url, { signal, headers: { Authorization: deps.wmsKey! } }),
    parse,
  }).then(unwrap);
}

/** PNG → base64 voor de cache (jsonb, hooguit 200 kB). */
async function png(res: Response) {
  if (!res.headers.get('content-type')?.startsWith('image/')) throw new Error('geen afbeelding');
  const bytes = new Uint8Array(await res.arrayBuffer());
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  const base64 = btoa(binary);
  if (base64.length > 190_000) throw new Error('afbeelding te groot voor de cache');
  return base64;
}

const image = (base64: string, maxAge: number) => new Response(
  Uint8Array.from(atob(base64), (ch) => ch.charCodeAt(0)),
  { headers: { 'Content-Type': 'image/png', 'Cache-Control': `public, max-age=${maxAge}` } },
);

function layerOf(c: Context): WmsLayer {
  const layer = c.req.query('layer') ?? '';
  if (!(layer in WMS_DATASETS)) throw new InputError(`Kies layer uit: ${Object.keys(WMS_DATASETS).join(', ')}.`);
  return layer as WmsLayer;
}

async function mapLayer(deps: KnmiDeps, layer: WmsLayer) {
  const dataset = WMS_DATASETS[layer];
  const found = await wms<{ name: string }>(deps, `knmi-wms:laag:${dataset}`, 7 * DAY,
    `${WMS}?DATASET=${dataset}&SERVICE=WMS&VERSION=1.1.1&REQUEST=GetCapabilities`,
    async (res) => {
      const name = firstLayer(await res.text());
      if (!name) throw new Error('geen kaartlaag gevonden');
      return { name };
    });
  return { dataset, name: found.value.name };
}

export const knmi = new Hono<Env>();

knmi.get('/stations', async (c) => {
  const { value, stale } = await stations(c.get('knmi'));
  c.header('Cache-Control', `public, max-age=${DAY}`);
  return c.json({ source: 'KNMI', stale, stations: value });
});

knmi.get('/nearest', async (c) => {
  const { lat, lon } = parsePoint(c.req.query('lat'), c.req.query('lon'));
  const deps = c.get('knmi');
  const station = nearestStation((await stations(deps)).value, lat, lon);
  if (!station) throw new Unavailable('Geen KNMI-stations ontvangen.');
  // Op 10 minuten afgerond, zodat de aanvraag per periode gelijk is.
  const end = Math.floor((deps.now?.() ?? Date.now()) / 600_000) * 600_000;
  const iso = (t: number) => `${new Date(t).toISOString().slice(0, 19)}Z`;
  const { value, stale } = await edr(deps, `knmi-edr:latest:${station.id}`, 600,
    `${COLLECTIONS.latest}/locations/${encodeURIComponent(station.id)}?datetime=${iso(end - 3_600_000)}/${iso(end)}`,
    (json) => latestReadings(relevant(parseCoverage(json))));
  c.header('Cache-Control', 'public, max-age=600');
  return c.json({ station, stale, values: value });
});

knmi.get('/daily', async (c) => {
  const deps = c.get('knmi');
  const now = deps.now?.() ?? Date.now();
  const { from, to } = parseRange(c.req.query('from'), c.req.query('to'), now);
  const id = c.req.query('station') ?? '';
  // Alleen bestaande stations: zo is het aantal cache-sleutels eindig.
  const station = (await stations(deps)).value.find((s) => s.id === id);
  if (!station) throw new InputError('Onbekend station. Zie /api/knmi/stations.');

  // Per station en kalenderjaar ophalen en bewaren, daarna op de gevraagde dagen knippen.
  const thisYear = new Date(now).getUTCFullYear();
  const merged = new Map<string, Series>();
  let stale = false;
  for (let year = +from.slice(0, 4); year <= +to.slice(0, 4); year++) {
    const closed = year < thisYear;
    const result = await edr(deps, `knmi-edr:daily:${station.id}:${year}`, closed ? 30 * DAY : 3600,
      `${COLLECTIONS.daily}/locations/${encodeURIComponent(station.id)}?datetime=${year}-01-01T00:00:00Z/${year}-12-31T23:59:59Z`,
      (json) => relevant(parseCoverage(json)));
    stale ||= result.stale;
    for (const s of result.value) {
      const points = s.points.filter(([t]) => t.slice(0, 10) >= from && t.slice(0, 10) <= to);
      const existing = merged.get(s.parameter);
      if (existing) existing.points.push(...points);
      else merged.set(s.parameter, { ...s, points });
    }
  }
  const closedRange = parseDay(to, 'to') < now - 2 * DAY * 1000;
  c.header('Cache-Control', `public, max-age=${closedRange ? 30 * DAY : 3600}`);
  return c.json({ station, source: 'KNMI', confidence_tier: 2, stale, series: [...merged.values()] });
});

knmi.get('/wms', async (c) => {
  const layer = layerOf(c);
  const date = c.req.query('date');
  const deps = c.get('knmi');
  if (date && parseDay(date, 'date') > (deps.now?.() ?? Date.now())) throw new InputError('"date" ligt in de toekomst.');
  if (date && parseDay(date, 'date') < Date.parse('1950-01-01T00:00:00Z')) throw new InputError('Kaarten vóór 1950 worden niet aangeboden.');
  const { dataset, name } = await mapLayer(deps, layer);
  const { value } = await wms(deps, `knmi-wms:kaart:${dataset}:${date ?? 'laatste'}`, date ? 30 * DAY : DAY,
    mapUrl(dataset, name, date), png);
  return image(value, date ? DAY : 3600);
});

knmi.get('/wms/legend', async (c) => {
  const deps = c.get('knmi');
  const { dataset, name } = await mapLayer(deps, layerOf(c));
  const { value } = await wms(deps, `knmi-wms:legenda:${dataset}`, 30 * DAY,
    `${WMS}?DATASET=${dataset}&SERVICE=WMS&VERSION=1.1.1&REQUEST=GetLegendGraphic&LAYERS=${encodeURIComponent(name)}&LAYER=${encodeURIComponent(name)}&FORMAT=image/png`,
    png);
  return image(value, DAY);
});

knmi.onError((error, c) => {
  if (error instanceof InputError) return c.json({ error: error.message }, 400);
  if (error instanceof Unavailable) {
    c.header('Cache-Control', 'no-store');
    return c.json({ error: error.message }, 503);
  }
  console.error(error);
  return c.json({ error: 'Er ging iets mis.' }, 500);
});
