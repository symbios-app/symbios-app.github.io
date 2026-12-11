// Geen live-calls: nep-opslag en nagebootste antwoorden van OpenAQ (opgebouwd uit de documentatie, in __fixtures__).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createApp, featuresOf } from '../app';
import type { GuardStore } from '../lib/guard';
import { parseDays, parseLocations, pickStations } from '../sources/openaq';

const LOCATIONS = readFileSync('worker/sources/__fixtures__/openaq-locations.json', 'utf8');
const DAYS = readFileSync('worker/sources/__fixtures__/openaq-days.json', 'utf8');
const NOW = Date.parse('2026-12-11T09:00:00Z');
const AT = { lat: 35.13, lon: -106.6 };

function setup(options: { granted?: boolean; status?: number; key?: string | null } = {}) {
  const calls: { url: string; key: string | null }[] = [];
  const cache = new Map<string, unknown>();
  const reserved: { key: string; source: string }[] = [];
  const store: GuardStore = {
    async begin(key, source) {
      reserved.push({ key, source });
      return { value: cache.get(key) ?? null, fresh: cache.has(key), granted: options.granted ?? true };
    },
    async finish(key, _source, _status, value) {
      if (value) cache.set(key, value);
    },
  };
  const fake = (async (input: string, init: RequestInit) => {
    calls.push({ url: String(input), key: new Headers(init.headers).get('X-API-Key') });
    if (options.status) return new Response('fout', { status: options.status });
    return new Response(String(input).includes('/locations') ? LOCATIONS : DAYS, { headers: { 'Content-Type': 'application/json' } });
  }) as typeof fetch;
  const app = createApp({ store, fetch: fake, now: () => NOW, ...(options.key === null ? {} : { openaqKey: options.key ?? 'sleutel' }) });
  const get = (query: string) => app.request(`/api/air${query}`, {}, {} as never);
  return { get, calls, reserved };
}

describe('OpenAQ lezen', () => {
  it('houdt NO₂ en PM2,5 in bekende eenheden en kiest per stof het dichtstbijzijnde actieve station', () => {
    const stations = parseLocations(JSON.parse(LOCATIONS));
    expect(stations.map((s) => [s.id, s.sensors.map((x) => x.variable)])).toEqual([
      [2178, ['pm25', 'nitrogenDioxide']], [2179, ['pm25']], [2180, ['nitrogenDioxide']],
    ]);
    const picks = pickStations(stations, AT, NOW);
    // Station 2180 ligt het dichtst bij, maar meldt al twee jaar niets.
    expect(picks.map((p) => [p.variable, p.station.id])).toEqual([['nitrogenDioxide', 2178], ['pm25', 2178]]);
    expect(pickStations(stations, { lat: 40, lon: -106.6 }, NOW)).toEqual([]);
  });

  it('rekent ppm om naar µg/m³, per lokale dag, zonder dagen met te weinig uren', () => {
    const days = parseDays(JSON.parse(DAYS), { id: 3916, variable: 'nitrogenDioxide', unit: 'ppm' });
    expect(days.map((d) => d.observed_at)).toEqual(['2026-12-07', '2026-12-08']);
    expect(days[1].value).toBeCloseTo(22.58, 1);
    expect(days.every((d) => d.status === 'ok')).toBe(true);
    const odd = parseDays({ results: [{ value: 5000, period: { datetimeFrom: { local: '2026-12-08T00:00:00Z' } } }] }, { id: 1, variable: 'pm25', unit: 'µg/m³' });
    expect(odd[0].status).toBe('suspect');
  });
});

describe('/api/air', () => {
  it('geeft de daggemiddelden van het dichtstbijzijnde station, via de budgetbewaking en met de sleutel in de header', async () => {
    const { get, calls, reserved } = setup();
    const res = await get(`?lat=${AT.lat}&lon=${AT.lon}`);
    expect(res.status).toBe(200);
    const body = (await res.json()) as any;
    expect(body.stations.map((s: any) => [s.variable, s.name, s.unit])).toEqual([['nitrogenDioxide', 'Del Norte', 'µg/m³'], ['pm25', 'Del Norte', 'µg/m³']]);
    expect(body.stale).toBe(false);
    expect(calls[0].url).toContain('/v3/locations?coordinates=35.1,-106.6&radius=25000&monitor=true');
    expect(calls.every((c) => c.key === 'sleutel')).toBe(true);
    expect(reserved.map((r) => r.source)).toEqual(['openaq', 'openaq', 'openaq']);
    expect(reserved[0].key).toBe('openaq:plekken:35.1:-106.6');
    // Tweede keer helemaal uit de cache.
    await get(`?lat=${AT.lat}&lon=${AT.lon}`);
    expect(calls).toHaveLength(3);
  });

  it('weigert ongeldige invoer en werkt niet zonder sleutel, zonder aanroep', async () => {
    const { get, calls } = setup();
    expect((await get('?lat=91&lon=5')).status).toBe(400);
    expect((await get('?lat=abc&lon=5')).status).toBe(400);
    expect((await get('?lat=52')).status).toBe(400);
    const off = setup({ key: null });
    expect((await off.get('?lat=52&lon=5')).status).toBe(503);
    expect([...calls, ...off.calls]).toHaveLength(0);
    expect(featuresOf({ WORKER_TOKEN: 't', SUPABASE_URL: 'u', SUPABASE_KEY: 'k', OPENAQ_KEY: 'x' } as never)).toMatchObject({ air: true, fires: false });
  });

  it('geen quotum of een storing: 503 met de reden', async () => {
    const none = setup({ granted: false });
    expect(await (await none.get(`?lat=${AT.lat}&lon=${AT.lon}`)).json()).toMatchObject({ reason: 'quota' });
    expect(none.calls).toHaveLength(0);
    const down = setup({ status: 500 });
    const res = await down.get(`?lat=${AT.lat}&lon=${AT.lon}`);
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ reason: 'upstream' });
  });
});
