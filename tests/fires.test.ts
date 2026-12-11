import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { firesBox, firesNear, isFiresBox, parseFirmsCsv } from '../shared/fires';
import type { Polygon } from '../shared/geo';
import { INDICATORS, health, type Dated } from '../shared/score';

const csv = readFileSync(new URL('../worker/sources/__fixtures__/firms-area.csv', import.meta.url), 'utf8');
const square: Polygon[] = [[[[5, 52], [5.04, 52], [5.04, 52.06], [5, 52.06], [5, 52]]]];
const days = (values: number[], last = '2026-12-10'): Dated[] =>
  values.map((value, i) => ({ observed_at: new Date(Date.parse(last) - (values.length - 1 - i) * 864e5).toISOString().slice(0, 10), value }));

describe('brandhaarden (FIRMS)', () => {
  it('leest de CSV en houdt alleen nominaal en hoog', () => {
    const parsed = parseFirmsCsv(csv);
    expect(parsed.map((f) => f.confidence)).toEqual(['n', 'h', 'n']);
    expect(parsed[0]).toMatchObject({ lat: 52.0512, lon: 5.0213, date: '2026-12-08', time: '12:36', frp: 4.21, satellite: 'N20' });
    expect(parsed[2].frp).toBeNull();
    expect(parseFirmsCsv('latitude,longitude,acq_date,confidence\n')).toEqual([]);
    expect(() => parseFirmsCsv('Invalid MAP_KEY.')).toThrow();
  });

  it('maakt een kader op het raster, met 1 km marge, en weigert te grote', () => {
    const box = firesBox([[52, 5], [52.06, 5.04]])!;
    expect(box).toEqual([[51.95, 4.95], [52.1, 5.1]]);
    expect(isFiresBox(box)).toBe(true);
    expect(isFiresBox([[51.951, 4.95], [52.1, 5.1]])).toBe(false);
    expect(firesBox([[50, 3], [53, 7]])).toBeNull();
  });

  it('houdt de branden in of tot 1 km om het gebied, en telt ze niet in de score', () => {
    const near = firesNear(parseFirmsCsv(csv), square);
    // De brand op 52,07 / 5,05 ligt ±1,3 km buiten het gebied.
    expect(near).toHaveLength(2);
    expect(near.every((f) => f.km <= 1)).toBe(true);
    expect(INDICATORS.some((i) => i.variable === 'fires')).toBe(false);
  });
});

describe('luchtmeetstation naast het model', () => {
  it('telt als eigen maatstaf tegen dezelfde grens, zonder melding als er geen station is', () => {
    const model = days(Array.from({ length: 30 }, () => 8));
    const station = days(Array.from({ length: 30 }, () => 16));
    const result = health({ nitrogenDioxide: model, 'nitrogenDioxide@station': station }, '2026-12-10', { window: 'week' });
    const ids = result.indicators.map((i) => i.id);
    expect(ids).toContain('nitrogenDioxide');
    expect(ids).toContain('nitrogenDioxideStation');
    const measured = result.indicators.find((i) => i.id === 'nitrogenDioxideStation')!;
    expect(measured.variable).toBe('nitrogenDioxide');
    expect(measured.value).toBe(16);
    expect(measured.score).toBeLessThan(result.indicators.find((i) => i.id === 'nitrogenDioxide')!.score);
    // Een jaar: te weinig weken gemeten, en dat is geen reden om iets te melden.
    const year = health({ nitrogenDioxide: model, 'nitrogenDioxide@station': station }, '2026-12-10', { window: 'year' });
    expect(year.indicators.map((i) => i.id)).not.toContain('nitrogenDioxideStation');
  });
});
