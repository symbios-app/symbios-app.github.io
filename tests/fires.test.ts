import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { fireDays, firesBox, firesNear, isFiresBox, parseFirmsCsv } from '../shared/fires';
import type { Polygon } from '../shared/geo';
import { INDICATORS, health, judge, type Dated } from '../shared/score';

const csv = readFileSync(new URL('../worker/sources/__fixtures__/firms-area.csv', import.meta.url), 'utf8');
const square: Polygon[] = [[[[5, 52], [5.04, 52], [5.04, 52.06], [5, 52.06], [5, 52]]]];
const fires = INDICATORS.find((i) => i.id === 'fires')!;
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

  it('telt per dag de branden in of tot 1 km om het gebied, één keer per plek', () => {
    const near = firesNear(parseFirmsCsv(csv), square);
    // De brand op 52,07 / 5,05 ligt ±1,3 km buiten het gebied.
    expect(near).toHaveLength(2);
    expect(fireDays(near, '2026-12-07', '2026-12-10')).toEqual([
      { observed_at: '2026-12-07', value: 0 }, { observed_at: '2026-12-08', value: 1 },
      { observed_at: '2026-12-09', value: 0 }, { observed_at: '2026-12-10', value: 0 },
    ]);
  });

  it('geen brand is goed, één vraagt aandacht, twee is slecht', () => {
    const week = (n: number) => judge(fires, days([0, 0, 0, 0, 0, 0, n, 0]), '2026-12-10', 'week')!;
    expect(week(0).score).toBe(100);
    expect(week(1).score).toBe(45);
    expect(week(2).score).toBe(0);
    expect(week(2).value).toBe(2);
    // Een verdachte waarde telt niet.
    const suspect = days([0, 0, 0, 0, 0, 0, 0, 3]).map((p, i) => (i === 7 ? { ...p, status: 'suspect' as const } : p));
    expect(judge(fires, suspect, '2026-12-09', 'week')!.value).toBe(0);
  });

  it('telt alleen voor dag en week en meldt niets als er geen gegevens zijn', () => {
    const series = { fires: days([0, 0, 0, 0, 0, 0, 0, 1, 0, 0]) };
    expect(health(series, '2026-12-10', { window: 'week' }).indicators.map((i) => i.id)).toEqual(['fires']);
    expect(health(series, '2026-12-10', { window: 'month' }).indicators).toEqual([]);
    const none = health({}, '2026-12-10', { window: 'week' });
    expect(none.short).not.toContain('fires');
    expect(none.stale).toEqual([]);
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
