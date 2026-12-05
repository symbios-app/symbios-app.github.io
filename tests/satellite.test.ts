// Sentinel-2 in de site: alleen via onze eigen Worker, en alleen als die de sleutels heeft. Nagebootste antwoorden.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { localToday } from '../shared/dates';
import { pointRef, resolveArea } from '../src/data/areas';
import { fakeFetch } from './fakeSources';

const calls = () => vi.mocked(fetch).mock.calls.map(([url]) => String(url));

afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

describe('satellietgegevens laden', () => {
  it('geeft maandwaarden van NDVI en NDMI sinds 2017, met de vorm van het gebied', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => fakeFetch(String(url), init)));
    const { loadSatellite } = await import('../src/data/live/satellite');
    const area = await resolveArea(pointRef(52.3, 5.11, 1000));
    const today = localToday();
    const [ndvi, ndmi] = (await loadSatellite(area, today))!;
    expect(ndvi).toMatchObject({ variable: 'ndvi', source: 'sentinel2', resolution_m: 20 });
    expect(ndmi.variable).toBe('ndmi');
    expect(ndvi.points[0].observed_at).toBe('2017-01-01');
    // Elke maand één punt, op de eerste van de maand.
    expect(ndvi.points.every((p) => p.observed_at.endsWith('-01'))).toBe(true);
    expect(new Set(ndvi.points.map((p) => p.observed_at)).size).toBe(ndvi.points.length);
    // Zomer groener dan winter.
    const value = (month: string) => ndvi.points.find((p) => p.observed_at === `2024-${month}-01`)!.value;
    expect(value('07')).toBeGreaterThan(value('01'));
    const years = Number(today.slice(0, 4)) - 2016;
    expect(calls().filter((u) => u === '/api/satellite')).toHaveLength(years);
    const body = JSON.parse(String(vi.mocked(fetch).mock.calls.find(([u]) => u === '/api/satellite')![1]!.body));
    expect(body.shape[0][0].length).toBeGreaterThan(8);
  });

  it('vraagt niets als de Worker de sleutels niet heeft, en zegt dat', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => (url === '/api/health'
      ? Response.json({ ok: true, secrets: { WORKER_TOKEN: false, COPERNICUS_CLIENT_ID: true, COPERNICUS_CLIENT_SECRET: true } })
      : fakeFetch(String(url), init))));
    const { loadSatellite } = await import('../src/data/live/satellite');
    expect(await loadSatellite(await resolveArea(pointRef(52.31, 5.12, 1000)), localToday())).toBeNull();
    expect(calls()).toEqual(['/api/health']);
  });

  it('zonder Worker (geen JSON op /api/health) ook niet', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('<!doctype html>', { headers: { 'Content-Type': 'text/html' } })));
    const { loadSatellite } = await import('../src/data/live/satellite');
    expect(await loadSatellite(await resolveArea(pointRef(52.32, 5.13, 1000)), localToday())).toBeNull();
  });

  it('meldt een storing als geen enkel jaar lukt', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => (url === '/api/satellite'
      ? Response.json({ error: 'Copernicus is nu niet bereikbaar.', reason: 'upstream' }, { status: 503 })
      : fakeFetch(String(url), init))));
    const { loadSatellite } = await import('../src/data/live/satellite');
    await expect(loadSatellite(await resolveArea(pointRef(52.33, 5.14, 1000)), localToday())).rejects.toThrow(/HTTP 503/);
  });
});
