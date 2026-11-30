import { describe, expect, it } from 'vitest';
import { addDays, daysBetween, dayOfYear } from '../shared/dates';
import { health, trendOf, valueScore } from '../shared/score';
import { CATALOG } from '../src/data/catalog';
import { inArea } from '../src/data/geometry';
import { healthOf } from '../src/data';
import { mockProvider } from '../src/data/mock/provider';
import { monthWeight, SPECIES } from '../src/data/mock/species';
import { VARIABLE_IDS } from '../src/data/variables';

describe('datums', () => {
  it('rekent in hele dagen, ook rond zomertijd en schrikkeljaren', () => {
    expect(addDays('2026-03-28', 2)).toBe('2026-03-30');
    expect(daysBetween('2024-01-01', '2025-01-01')).toBe(366);
    expect(dayOfYear('2026-02-01')).toBe(31);
  });
});

describe('gezondheidsscore', () => {
  it('geeft 100 binnen de referentie en loopt daarbuiten lineair af', () => {
    const ref = { min: 4, max: 6, tolerance: 2 };
    expect([valueScore(5, ref), valueScore(7, ref), valueScore(3, ref), valueScore(10, ref)]).toEqual([100, 50, 50, 0]);
    expect(valueScore(100, { min: 10, tolerance: 5 })).toBe(100);
  });

  it('weegt de aanwezige thema’s opnieuw als er een ontbreekt', () => {
    const points = [{ observed_at: '2026-06-01', value: 5 }];
    const result = health([
      { theme: 'water', variable: 'a', reference: { max: 5, tolerance: 1 }, points },
      { theme: 'soil', variable: 'b', reference: { max: 4, tolerance: 2 }, points },
    ], '2026-06-30');
    expect(result.score).toBe(75);
    expect(result.missing).toEqual(['biodiversity', 'climate']);
    expect(result.trend).toBeNull();
  });

  it('telt verdachte metingen niet mee en ziet een trend', () => {
    const points = [
      { observed_at: '2025-01-01', value: 8 },
      { observed_at: '2026-01-01', value: 5 },
      { observed_at: '2026-01-02', value: 100, status: 'suspect' as const },
    ];
    const result = health([{ theme: 'water', variable: 'a', reference: { max: 5, tolerance: 6 }, points }], '2026-06-30');
    expect([result.score, result.previous, result.trend]).toEqual([100, 50, 'up']);
    expect(trendOf(50, 52)).toBe('flat');
  });
});

describe('voorbeelddata', () => {
  const provider = mockProvider('2026-11-29');

  it('heeft voor elk gebied in de lijst een grens met een punt erin', async () => {
    const areas = await provider.listAreas();
    expect(areas.map((a) => a.slug)).toEqual(CATALOG.map((a) => a.slug));
    for (const area of areas) {
      expect(area.ha).toBeGreaterThan(500);
      const stations = await provider.getStations(area.slug);
      expect(stations.filter((s) => !inArea(area, s.position)).length).toBeLessThanOrEqual(1);
    }
  });

  it('is gemerkt als gesimuleerd, loopt tot gisteren en heeft meerdere jaren', async () => {
    for (const id of VARIABLE_IDS) {
      const series = await provider.getSeries('kampina', id);
      expect(series.simulated).toBe(true);
      expect(series.updated_at).toBe('2026-11-28');
      expect(series.points[0].observed_at).toBe('2016-01-01');
      expect(series.points.length).toBeGreaterThan(id === 'temperature' ? 3800 : 100);
      expect(series.points.every((p) => Number.isFinite(p.value))).toBe(true);
      expect(series.points.every((p, i) => !i || p.observed_at > series.points[i - 1].observed_at)).toBe(true);
    }
  });

  it('verandert het verleden niet als er dagen bij komen', { timeout: 30_000 }, async () => {
    const later = mockProvider('2027-03-15');
    for (const id of ['groundwater', 'speciesCount', 'temperature'] as const) {
      const now = (await provider.getSeries('veluwe', id)).points;
      const then = (await later.getSeries('veluwe', id)).points;
      expect(then.slice(0, now.length)).toEqual(now);
    }
    const records = await provider.getRecords('veluwe');
    expect((await later.getRecords('veluwe')).filter((r) => r.date <= '2026-11-20')).toEqual(records.filter((r) => r.date <= '2026-11-20'));
  });

  it('heeft seizoenen, af en toe een verdachte waarde en plausibele grenzen', async () => {
    const temperature = (await provider.getSeries('kampina', 'temperature')).points;
    const avg = (month: string) => {
      const v = temperature.filter((p) => p.observed_at.slice(5, 7) === month && p.status === 'ok').map((p) => p.value);
      return v.reduce((a, b) => a + b, 0) / v.length;
    };
    expect(avg('07') - avg('01')).toBeGreaterThan(10);
    expect(temperature.some((p) => p.status === 'suspect')).toBe(true);
    const ground = (await provider.getSeries('weerribben', 'groundwater')).points.filter((p) => p.status === 'ok');
    expect(ground.every((p) => p.value > 0 && p.value < 1.5)).toBe(true);
  });

  it('geeft scores die per gebied verschillen', async () => {
    const scores = await Promise.all(CATALOG.map(async (a) => (await healthOf(provider, a.slug)).score!));
    expect(scores.every((s) => s >= 0 && s <= 100)).toBe(true);
    expect(Math.max(...scores) - Math.min(...scores)).toBeGreaterThan(15);
    // Niet alles groen en niet alles rood, anders valt er niets te zien.
    expect(scores.filter((s) => s >= 70).length).toBeGreaterThan(2);
    expect(scores.filter((s) => s < 70).length).toBeGreaterThan(2);
  });

  it('laat soorten pieken in hun maand', () => {
    const nightjar = SPECIES.find((s) => s.id === 'nachtzwaluw')!;
    expect(monthWeight(nightjar, 6)).toBeCloseTo(1);
    expect(monthWeight(nightjar, 12)).toBeLessThan(0.05);
  });
});
