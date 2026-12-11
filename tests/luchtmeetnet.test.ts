// Gemeten lucht bij een meetstation (Luchtmeetnet): stationslijst uit public/, metingen nagebootst.
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { localToday } from '../shared/dates';
import { weekBlocks, type Station } from '../shared/stations';
import { pointRef, resolveArea } from '../src/data/areas';
import { fakeFetch } from './fakeSources';

const measurements = () => vi.mocked(fetch).mock.calls.map(([url]) => String(url)).filter((u) => u.includes('api.luchtmeetnet.nl'));

afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

describe('de stationslijst', () => {
  const { stations } = JSON.parse(readFileSync('public/data/luchtmeetnet.json', 'utf8')) as { stations: Station[] };
  it('heeft stations in Nederland met ligging en wat ze meten', () => {
    expect(stations.length).toBeGreaterThan(30);
    for (const s of stations) {
      expect(s.lat).toBeGreaterThan(50.7);
      expect(s.lat).toBeLessThan(53.7);
      expect(s.lon).toBeGreaterThan(3.2);
      expect(s.lon).toBeLessThan(7.3);
      expect(s.components.length).toBeGreaterThan(0);
    }
    // Er zijn achtergrondstations voor alle drie de stoffen.
    for (const formula of ['NO2', 'PM25', 'NH3'] as const) {
      expect(stations.some((s) => s.components.includes(formula) && s.type === 'Regional')).toBe(true);
    }
  });
});

describe('metingen laden', () => {
  it('geeft daggemiddelden van het dichtstbijzijnde station, per hele week opgevraagd en bewaard', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => fakeFetch(String(url), init)));
    const { loadStationAir } = await import('../src/data/live/luchtmeetnet');
    // Naast Vredepeel, een regionaal station dat alle drie de stoffen meet.
    const area = await resolveArea(pointRef(51.55, 5.85, 1000));
    const today = localToday();
    const found = await loadStationAir(area, today);
    const ammonia = found.find((s) => s.variable === 'ammonia')!;
    expect(ammonia.name).toBe('Vredepeel-Vredeweg');
    expect(ammonia.km).toBeLessThan(2);
    expect(found.map((s) => s.variable).sort()).toEqual(['ammonia', 'nitrogenDioxide', 'pm25']);
    // ±5 weken aan dagen, oplopend, niets na vandaag; nagebootst: 4 + (uur mod 6) gemiddeld 6,5.
    expect(ammonia.points.length).toBeGreaterThan(28);
    expect(ammonia.points.at(-1)!.observed_at <= today).toBe(true);
    expect(ammonia.points[10].value).toBeCloseTo(6.5, 1);
    const asked = measurements();
    // Eén aanvraag per week per stof: vijf weken, op maandag zes (de lopende week begint dan vandaag).
    expect(weekBlocks(today).length).toBeLessThanOrEqual(6);
    expect(asked.length).toBeLessThanOrEqual(weekBlocks(today).length * 3);
    expect(asked.every((u) => /start=\d{4}-\d{2}-\d{2}T00:00:00Z&end=/.test(u))).toBe(true);
    // Een tweede keer komt alles uit het geheugen.
    await loadStationAir(area, today);
    expect(measurements()).toHaveLength(asked.length);
  });

  it('buiten Nederland OpenAQ via onze Worker, nooit Luchtmeetnet', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => fakeFetch(String(url), init)));
    const { loadStationAir } = await import('../src/data/live/luchtmeetnet');
    expect(await loadStationAir(await resolveArea(pointRef(52.52, 13.4, 1000)), localToday())).toEqual([]);
    const found = await loadStationAir(await resolveArea(pointRef(48.4, 2.7, 500)), localToday());
    expect(found.map((s) => [s.variable, s.name, s.source])).toEqual([['nitrogenDioxide', 'Melun (Airparif)', 'openaq']]);
    const urls = vi.mocked(fetch).mock.calls.map(([url]) => String(url));
    expect(urls.some((u) => u.startsWith('/api/air?lat=48.4000&lon=2.7000'))).toBe(true);
    expect(urls.some((u) => u.includes('luchtmeetnet'))).toBe(false);
  });

  it('meldt een storing als geen enkele stof lukt', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => (String(url).includes('api.luchtmeetnet.nl')
      ? new Response('stuk', { status: 404 })
      : fakeFetch(String(url), init))));
    const { loadStationAir } = await import('../src/data/live/luchtmeetnet');
    await expect(loadStationAir(await resolveArea(pointRef(51.56, 5.86, 1000)), localToday())).rejects.toThrow();
  });
});
