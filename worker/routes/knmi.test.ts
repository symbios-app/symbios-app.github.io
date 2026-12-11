// Geen live-calls: nep-opslag en nep-KNMI. De voorbeeldrespons is zelf opgesteld (zie de fixture).
import { describe, expect, it } from 'vitest';
import { createApp } from '../app';
import type { GuardStore } from '../lib/guard';
import coverage from '../sources/__fixtures__/knmi-coverage.json';
import {
  firstLayer, latestReadings, mapUrl, nearestStation, parseCoverage, parsePoint, parseRange, parseStations, relevant,
} from '../sources/knmi';

const geojson = { type: 'FeatureCollection', features: [
  { id: '06260', properties: { name: 'De Bilt' }, geometry: { coordinates: [5.18, 52.1] } },
  { id: '06350', properties: { name: 'Gilze-Rijen' }, geometry: { coordinates: [4.93, 51.57] } },
] };
const NOW = Date.parse('2026-11-28T09:30:00Z');

function setup(options: { granted?: boolean; storeDown?: boolean; layer?: boolean } = {}) {
  const calls: { url: string; auth: string }[] = [];
  const cache = new Map<string, unknown>();
  const sources: string[] = [];
  const store: GuardStore = {
    async begin(key, source) {
      if (options.storeDown) throw new Error('geen database');
      sources.push(source);
      return { value: cache.get(key) ?? null, fresh: cache.has(key), granted: options.granted ?? true };
    },
    async finish(key, _source, _status, value) { if (value) cache.set(key, value); },
  };
  const fake = (async (input: string, init: RequestInit) => {
    const url = String(input);
    calls.push({ url, auth: (init.headers as Record<string, string>).Authorization });
    if (url.includes('GetCapabilities')) return new Response('<Layer><Title>map</Title><Layer queryable="1"><Name>prediction</Name></Layer></Layer>');
    if (url.includes('GetMap') || url.includes('GetLegend')) return new Response(new Uint8Array([137, 80, 78, 71]), { headers: { 'content-type': 'image/png' } });
    return Response.json(url.endsWith('/locations') ? geojson : coverage);
  }) as typeof fetch;
  const app = createApp({ store, fetch: fake, edrKey: 'edr-geheim', wmsKey: 'wms-geheim', now: () => NOW });
  const get = (path: string) => app.request(path, {}, {} as never);
  return { get, calls, sources };
}

describe('KNMI-parsing', () => {
  it('leest stations en vindt de dichtstbijzijnde', () => {
    const stations = parseStations(geojson);
    expect(stations).toHaveLength(2);
    expect(nearestStation(stations, 51.566, 5.265)!.name).toBe('Gilze-Rijen');
    expect(nearestStation([], 51, 5)).toBeNull();
  });

  it('leest CoverageJSON en pakt de laatste echte waarde', () => {
    const series = relevant(parseCoverage(coverage));
    expect(series.map((s) => s.parameter)).toEqual(['ta', 'rh']); // luchtdruk is niet gevraagd
    const [ta] = latestReadings(series);
    expect(ta).toMatchObject({ value: 4.4, unit: '°C', observed_at: '2026-11-28T09:10:00Z', confidence_tier: 2, source: 'KNMI' });
  });

  it('valideert coördinaten en datums', () => {
    expect(parsePoint('51.5', '5.2')).toEqual({ lat: 51.5, lon: 5.2 });
    expect(() => parsePoint('91', '5')).toThrow();
    expect(() => parsePoint(undefined, '5')).toThrow();
    expect(parseRange('2026-01-01', '2026-02-01', NOW)).toEqual({ from: '2026-01-01', to: '2026-02-01' });
    expect(() => parseRange('2026-02-31', '2026-03-01', NOW)).toThrow(/JJJJ-MM-DD/);
    expect(() => parseRange('2024-01-01', '2026-01-01', NOW)).toThrow(/één jaar/);
    expect(() => parseRange('2026-02-01', '2026-01-01', NOW)).toThrow(/vóór/);
    expect(() => parseRange('2026-11-01', '2027-01-01', NOW)).toThrow(/toekomst/);
  });

  it('vindt de kaartlaag en bouwt een vaste uitsnede', () => {
    expect(firstLayer('<Layer><Name>x</Name></Layer>')).toBe('x');
    expect(firstLayer('<Layer><Title>m</Title></Layer>')).toBeNull();
    expect(mapUrl('Rd1', 'prediction', '2026-11-01')).toContain('DATASET=Rd1');
    expect(mapUrl('Rd1', 'prediction')).not.toContain('TIME');
  });
});

describe('/api/knmi', () => {
  it('geeft stations via de budgetbewaking, met sleutel en Cache-Control', async () => {
    const { get, calls, sources } = setup();
    const res = await get('/api/knmi/stations');
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toContain('max-age=86400');
    expect(((await res.json()) as any).stations).toHaveLength(2);
    expect(sources).toEqual(['knmi-edr']);
    expect(calls[0].auth).toBe('edr-geheim');
  });

  it('geeft het dichtstbijzijnde station en bewaart per station', async () => {
    const { get, calls } = setup();
    const body = (await (await get('/api/knmi/nearest?lat=51.566&lon=5.265')).json()) as any;
    expect(body.station.name).toBe('Gilze-Rijen');
    expect(body.values[0].value).toBe(4.4);
    await get('/api/knmi/nearest?lat=51.57&lon=4.95');
    expect(calls).toHaveLength(2); // stations + één keer waarden
  });

  it('knipt dagwaarden op de gevraagde periode en weigert onbekende stations', async () => {
    const { get } = setup();
    const ok = (await (await get('/api/knmi/daily?station=06260&from=2026-11-28&to=2026-11-28')).json()) as any;
    expect(ok.series[0].points).toHaveLength(3);
    expect((await get('/api/knmi/daily?station=verzonnen&from=2026-11-01&to=2026-11-02')).status).toBe(400);
    expect((await get('/api/knmi/nearest?lat=x&lon=5')).status).toBe(400);
  });

  it('roept niets aan zonder quota of database, en lekt geen sleutel', async () => {
    for (const options of [{ granted: false }, { storeDown: true }]) {
      const { get, calls } = setup(options);
      const res = await get('/api/knmi/stations');
      expect(res.status).toBe(503);
      expect(await res.text()).not.toContain('geheim');
      expect(calls).toHaveLength(0);
    }
  });

  it('geeft de kaartlaag als afbeelding, alleen voor bekende lagen', async () => {
    const { get, calls, sources } = setup();
    const res = await get('/api/knmi/wms?layer=neerslag');
    expect(res.headers.get('content-type')).toBe('image/png');
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(new Uint8Array([137, 80, 78, 71]));
    expect(calls.every((c) => c.auth === 'wms-geheim')).toBe(true);
    expect(sources.every((s) => s === 'knmi-wms')).toBe(true);
    expect((await get('/api/knmi/wms?layer=../geheim')).status).toBe(400);
  });

  it('weigert zonder WORKER_TOKEN (fail closed) en houdt /api/health werkend', async () => {
    const app = createApp();
    const env = { KNMI_EDR_KEY: 'x' } as never;
    expect((await app.request('/api/knmi/stations', {}, env)).status).toBe(503);
    const health = (await (await app.request('/api/health', {}, env)).json()) as any;
    // Alleen wat werkt, niet welke sleutels er zijn.
    expect(health.features).toEqual({ knmi: false, satellite: false, water: false, air: false, fires: false });
    expect(JSON.stringify(health)).not.toContain('KNMI_EDR_KEY');
    expect((await app.request('/api/onbekend', {}, env)).status).toBe(404);
  });
});
