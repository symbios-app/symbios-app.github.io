import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { firstPixel } from './ahn';
import { cached, takeSlot } from './cache';
import { gbifUrl, parseMeasurements, parseOccurrences, parsePlaces, parseWellFeatures } from './sources';

const fixture = (name: string) => readFileSync(new URL(`./__fixtures__/${name}`, import.meta.url));
const json = (name: string) => JSON.parse(fixture(name).toString());

describe('Luchtmeetnet', () => {
  it('leest een echt antwoord, oud naar nieuw', () => {
    const series = parseMeasurements(json('luchtmeetnet.json'));
    const all = Object.values(series).flat();
    expect(all.length).toBeGreaterThan(0);
    for (const points of Object.values(series)) expect(points.map((p) => p[0])).toEqual(points.map((p) => p[0]).sort((a, b) => a - b));
  });

  it('laat negatieve waarden en andere stoffen weg', () => {
    const at = '2026-11-27T10:00:00+00:00';
    const series = parseMeasurements({ data: [
      { formula: 'PM10', value: -999, timestamp_measured: at }, { formula: 'NO', value: 4, timestamp_measured: at },
      { formula: 'NO2', value: 12.5, timestamp_measured: at },
    ] });
    expect(series.PM10).toEqual([]);
    expect(series.NO2).toEqual([[Date.parse(at), 12.5]]);
  });
});

describe('GBIF', () => {
  it('vat een echt antwoord samen', () => {
    const data = parseOccurrences(json('gbif.json'));
    expect(data.sampled).toBe(3);
    expect(data.total).toBeGreaterThanOrEqual(3);
    expect(data.latest).toMatch(/^\d{4}-\d\d-\d\d$/);
    expect(data.points).toHaveLength(3);
    expect(data.licences.every(([name]) => ['CC0', 'CC BY', 'CC BY-NC', 'onbekend'].includes(name))).toBe(true);
  });

  it('vraagt de juiste groep rond het punt', () => {
    const url = gbifUrl('fungi', 51.5, 5.2, 2, 2026);
    expect(url).toContain('geoDistance=51.5%2C5.2%2C2km');
    expect(url).toContain('taxonKey=5');
    expect(url).toContain('year=2016%2C2026');
  });
});

describe('Locatieserver en peilbuizen', () => {
  it('leest POINT als lengte, breedte', () => {
    const [place] = parsePlaces({ response: { docs: [{ weergavenaam: 'Oisterwijk', type: 'woonplaats', centroide_ll: 'POINT(5.216272 51.566501)' }, { weergavenaam: 'zonder punt' }] } });
    expect([place.lat, place.lon]).toEqual([51.5665, 5.21627]);
    expect(place.view[0][0]).toBeLessThan(place.lat);
  });

  it('zet een OGC-put om', () => {
    const [well] = parseWellFeatures({ features: [{ properties: { bro_id: 'GMW000000004741', ground_level_position: 9, number_of_monitoring_tubes: 1 }, geometry: { coordinates: [5.2658, 51.5421] } }] });
    expect(well).toMatchObject({ id: 'GMW000000004741', lat: 51.5421, lon: 5.2658, ground: 9, tubes: '1' });
  });
});

describe('AHN', () => {
  const height = (name: string) => {
    const file = fixture(name);
    return firstPixel(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer);
  };
  it('leest de hoogte uit een echte WCS-respons', async () => {
    // Gecontroleerd tegen GetFeatureInfo van de WMS: 9,3614 m NAP.
    expect(await height('ahn.tif')).toBe(9.36);
  });
  it('geeft null waar AHN geen data heeft', async () => {
    expect(await height('ahn-leeg.tif')).toBeNull();
  });
});

describe('cache en rem', () => {
  it('haalt maar één keer op binnen de bewaartijd', async () => {
    let calls = 0;
    const load = async () => ++calls;
    expect((await cached('t', 1000, load, 0)).fromCache).toBe(false);
    expect((await cached('t', 1000, load, 999)).data).toBe(1);
    expect((await cached('t', 1000, load, 1001)).data).toBe(2);
  });

  it('weigert de elfde aanvraag binnen een minuut', () => {
    for (let i = 0; i < 10; i++) takeSlot('rivm-test', 10, i * 100);
    expect(() => takeSlot('rivm-test', 10, 2000)).toThrow(/Even wachten/);
    expect(() => takeSlot('rivm-test', 10, 61_000)).not.toThrow();
  });
});
