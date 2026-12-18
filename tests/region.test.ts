import { afterEach, describe, expect, it, vi } from 'vitest';
import { dayFactor, dayLength, fireIndex, START } from '../shared/fwi';
import { CAMS_EUROPE, NETHERLANDS, growingSeason, insideBox, overlaps, seasonMonth, tileBox, tileInNetherlands } from '../shared/region';
import { INDICATORS, outOfSeason } from '../shared/score';
import { parseWorld, radiusFor, resolveArea } from '../src/data/areas';
import type { Bbox } from '../shared/geo';
import { loadWells, wellSourcesFor } from '../src/data/live/wells';
import { droughtDeficit } from '../src/data/live/weather';

/** De tegel (x, y) op zoomniveau z waar een punt in valt. */
const tileAt = (lat: number, lon: number, z: number) => {
  const n = 2 ** z;
  const rad = (lat * Math.PI) / 180;
  return [Math.floor(((lon + 180) / 360) * n), Math.floor(((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * n), z] as const;
};

describe('overal ter wereld', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('kent de kaders van de bronnen', () => {
    expect(insideBox(52.1, 5.85, NETHERLANDS)).toBe(true);
    expect(insideBox(40.78, -73.97, NETHERLANDS)).toBe(false);
    expect(insideBox(48.85, 2.35, CAMS_EUROPE)).toBe(true);
    expect(insideBox(40.78, -73.97, CAMS_EUROPE)).toBe(false);
    expect(overlaps([[51, 6.9], [51.5, 7.5]], NETHERLANDS)).toBe(true);
    expect(overlaps([[40.7, -74.02], [40.88, -73.9]], NETHERLANDS)).toBe(false);
  });

  it('schuift de seizoenen op het zuidelijk halfrond een half jaar op', () => {
    expect(seasonMonth(1, 52)).toBe(1);
    expect(seasonMonth(1, -34)).toBe(7);
    expect(seasonMonth(10, -34)).toBe(4);
    expect([4, 9, 10, 3].map((m) => growingSeason(m, 52))).toEqual([true, true, false, false]);
    expect([4, 9, 10, 3].map((m) => growingSeason(m, -34))).toEqual([false, false, true, true]);
    const drought = INDICATORS.find((i) => i.id === 'droughtDeficit')!;
    expect(outOfSeason(drought, '2026-01-15', 'month', 52)).toBe(true);
    expect(outOfSeason(drought, '2026-01-15', 'month', -34)).toBe(false);
    expect(outOfSeason(drought, '2026-07-15', 'month', -34)).toBe(true);
  });

  it('telt het neerslagtekort op in het groeiseizoen van het eigen halfrond', () => {
    const dates = ['2026-01-01', '2026-01-02', '2026-07-01'];
    expect(droughtDeficit(dates, [0, 0, 0], [4, 4, 4], 52).map((p) => p.value)).toEqual([0, 0, 4]);
    expect(droughtDeficit(dates, [0, 0, 0], [4, 4, 4], -34).map((p) => p.value)).toEqual([4, 8, 0]);
  });

  it('rekent het brandrisico met de daglengte van de breedtegraad', () => {
    expect(dayLength(6, 52)).toBe(13.9);
    expect(dayLength(6, 20)).toBe(10.2);
    expect(dayLength(6, 0)).toBe(9);
    expect(dayLength(1, -34)).toBe(11.5);
    expect(dayFactor(7, 52)).toBe(6.4);
    expect(dayFactor(1, -34)).toBe(6.4);
    expect(dayFactor(1, 5)).toBe(1.4);
    // Dezelfde droge januarimaand droogt in Australië sneller uit (zomer) dan in Nederland (winter).
    const days = Array.from({ length: 20 }, (_, i) => ({ date: `2026-01-${String(i + 1).padStart(2, '0')}`, temperature: 20, humidity: 40, wind: 15, rain: 0 }));
    const north = fireIndex(days, START, 52).at(-1)!;
    const south = fireIndex(days, START, -34).at(-1)!;
    expect(south.dmc).toBeGreaterThan(north.dmc);
    expect(south.dc).toBeGreaterThan(north.dc);
    // Zonder breedtegraad de standaard (Canada), zoals voorheen.
    expect(fireIndex(days).at(-1)).toEqual(fireIndex(days, START, 46).at(-1));
  });

  it('weet welke kaarttegels helemaal in Nederland liggen', () => {
    const [[s, w], [n, e]] = tileBox(0, 0, 1);
    expect([w, e]).toEqual([-180, 0]);
    expect(s).toBeCloseTo(0, 6);
    expect(n).toBeCloseTo(85.05, 1);
    expect(tileInNetherlands(...tileAt(52.15, 5.4, 10))).toBe(true); // Amersfoort
    expect(tileInNetherlands(...tileAt(52.22, 7.05, 10))).toBe(false); // Gronau, net over de grens
    expect(tileInNetherlands(...tileAt(40.78, -73.97, 10))).toBe(false); // Manhattan
    expect(tileInNetherlands(...tileAt(52.15, 5.4, 6))).toBe(false); // grote tegel over de grens
  });

  it('leest plaatsen buiten Nederland en kiest een straal die bij de plaats past', () => {
    const places = parseWorld({ features: [
      { properties: { name: 'Manhattan', osm_key: 'place', osm_value: 'suburb', city: 'New York', countrycode: 'US', extent: [-74.047, 40.882, -73.907, 40.68] }, geometry: { coordinates: [-73.9855, 40.758] } },
      { properties: { name: 'Amersfoort', osm_key: 'place', countrycode: 'NL' }, geometry: { coordinates: [5.39, 52.16] } },
      { properties: { name: 'Café', osm_key: 'amenity', street: 'Broadway', housenumber: '1', city: 'New York', countrycode: 'US' }, geometry: { coordinates: [-74.01, 40.7] } },
      { properties: {}, geometry: { coordinates: [0, 0] } },
    ] });
    expect(places).toEqual([
      { name: 'Manhattan, New York', lat: 40.758, lon: -73.9855, type: 'suburb', country: 'US', radius: 5000, rank: 9, extent: [-74.047, 40.68, -73.907, 40.882] },
      { name: 'Broadway 1, New York', lat: 40.7, lon: -74.01, type: '', country: 'US', radius: undefined, rank: 9 },
    ]);
    expect(radiusFor([5.38, 52.162, 5.4, 52.158])).toBe(1000);
    expect(radiusFor()).toBeUndefined();
  });

  it('vraagt waar geen bron putten heeft geen peilbuizen op', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    const area = await resolveArea('punt~-1.29000,36.82000,1000', 'Nairobi');
    expect(await loadWells(area, '2026-12-01')).toEqual({ wells: [], nearby: false, abroad: true });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('kiest per plek de bron van de peilbuizen', () => {
    const box = (lat: number, lon: number): Bbox => [[lat - 0.01, lon - 0.01], [lat + 0.01, lon + 0.01]];
    expect(wellSourcesFor(box(52.3, 5.1))).toEqual(['bro']);
    expect(wellSourcesFor(box(48.4, 2.7))).toEqual(['hubeau']);
    expect(wellSourcesFor(box(-21.1, 55.5))).toEqual(['hubeau']);
    expect(wellSourcesFor(box(40.78, -73.97))).toEqual(['usgs']);
    expect(wellSourcesFor(box(61.2, -149.9))).toEqual(['usgs']);
    expect(wellSourcesFor(box(-1.29, 36.82))).toEqual([]);
  });
});
