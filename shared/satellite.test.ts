import { describe, expect, it } from 'vitest';
import type { Polygon } from './geo';
import {
  MAX_PIXELS, checkShape, estimateUnits, gridOf, monthlyIndices, parseStatistics, shapeOf, statisticsRequest, type Shape,
} from './satellite';

/** Een vierkant van `km` kilometer bij 52° noord. */
const square = (km: number, lon = 5.1, lat = 52.1): Polygon => {
  const dy = km / 111.32, dx = km / (111.32 * Math.cos((lat * Math.PI) / 180));
  return [[[lon, lat], [lon + dx, lat], [lon + dx, lat + dy], [lon, lat + dy], [lon, lat]]];
};

describe('vorm', () => {
  it('rondt af, sluit de rand en laat gaten weg', () => {
    const [outer] = square(1);
    const shape = shapeOf([[outer, [[5.101, 52.101], [5.102, 52.101], [5.102, 52.102], [5.101, 52.101]]]]);
    expect(shape).toHaveLength(1);
    expect(shape[0]).toHaveLength(1);
    const ring = shape[0][0];
    expect(ring[0]).toEqual(ring.at(-1));
    const rounded = (v: number) => Math.abs(v * 1e4 - Math.round(v * 1e4)) < 1e-6;
    expect(ring.every(([x, y]) => rounded(x) && rounded(y))).toBe(true);
  });

  it('blijft onder het puntenbudget', () => {
    const ring = Array.from({ length: 2000 }, (_, i) => {
      const a = (i / 2000) * 2 * Math.PI;
      return [5 + 0.1 * Math.cos(a) + 0.001 * Math.sin(a * 50), 52 + 0.06 * Math.sin(a)] as [number, number];
    });
    const shape = shapeOf([[[...ring, ring[0]]]], 300);
    expect(shape[0][0].length).toBeLessThanOrEqual(301);
  });

  it('weigert rommel van buiten', () => {
    expect(() => checkShape('x')).toThrow(/Ongeldige vorm/);
    expect(() => checkShape([[[[0, 0], [1, 0], [0, 1]]]])).toThrow(/4 punten/);
    expect(() => checkShape([[[[0, 0], [1, 0], [1, 1], [200, 0]]]])).toThrow(/bereik/);
    expect(() => checkShape([[[[0, 0], [1, 0], [1, 1], [0, 0]], [[0, 0], [1, 0], [1, 1], [0, 0]]]])).toThrow(/buitenrand/);
    const ok: Shape = checkShape([[[[5.123456, 52.1], [5.2, 52.1], [5.2, 52.2], [5.1, 52.2]]]]);
    expect(ok[0][0][0]).toEqual([5.1235, 52.1]);
    expect(ok[0][0].at(-1)).toEqual([5.1235, 52.1]); // gesloten
  });
});

describe('raster en kosten', () => {
  it('klein gebied op 20 m, groot gebied grover en onder het maximum aan pixels', () => {
    const small = gridOf(shapeOf([square(1)]));
    expect(small.metres).toBe(20);
    expect(small.pixels).toBeLessThanOrEqual(2601);
    expect(small.inside).toBeCloseTo(1, 1);
    const big = gridOf(shapeOf([square(40)]));
    expect(big.metres).toBeGreaterThan(500);
    expect(big.pixels).toBeLessThanOrEqual(MAX_PIXELS + 2 * Math.sqrt(MAX_PIXELS) + 1);
    // De resolutie in graden hoort bij dezelfde meters.
    expect(big.resy * 111_320).toBeCloseTo(big.metres, -1);
  });

  it('schat een jaar op een paar processing units', () => {
    expect(estimateUnits(2500, 365)).toBeCloseTo(0.01 * (4 / 3) * 183, 5);
    expect(estimateUnits(MAX_PIXELS, 365)).toBeLessThan(4);
  });

  it('vraagt per tien dagen, met het gebied als vorm', () => {
    const shape = shapeOf([square(2)]);
    const body = statisticsRequest(shape, gridOf(shape), '2025-01-01', '2026-01-01');
    expect(body.aggregation.aggregationInterval.of).toBe('P10D');
    expect(body.input.bounds.geometry.coordinates).toBe(shape);
    expect(body.aggregation.evalscript).toContain('SCL === 4');
  });
});

describe('antwoord lezen', () => {
  const stats = (mean: number | string, sampleCount: number, noDataCount: number) =>
    ({ bands: { B0: { stats: { mean, sampleCount, noDataCount, min: 0, max: 1, stDev: 0.1 } } } });
  const entry = (from: string, to: string, v: number | string, m: number, total = 1000, empty = 100) =>
    ({ interval: { from: `${from}T00:00:00Z`, to: `${to}T00:00:00Z` }, outputs: { ndvi: stats(v, total, empty), ndmi: stats(m, total, empty) } });
  const grid = { resx: 0, resy: 0, metres: 20, pixels: 1000, inside: 1 };

  it('neemt alleen stukken met genoeg wolkenvrije pixels', () => {
    const out = parseStatistics({ data: [
      entry('2026-06-01', '2026-06-11', 0.71234, 0.31),
      entry('2026-06-11', '2026-06-21', 0.6, 0.2, 1000, 800), // 20% wolkenvrij
      entry('2026-06-21', '2026-07-01', 'NaN', 0.2),
      { interval: { from: '2026-07-01T00:00:00Z', to: '2026-07-11T00:00:00Z' }, error: { type: 'EXECUTION_ERROR' } },
    ] }, grid);
    expect(out).toEqual([{ from: '2026-06-01', to: '2026-06-11', ndvi: 0.712, ndmi: 0.31, clear: 0.9, pixels: 900 }]);
    expect(() => parseStatistics({}, grid)).toThrow();
  });

  it('rekent het wolkenvrije deel tegen het deel van het kader dat binnen het gebied ligt', () => {
    const out = parseStatistics({ data: [entry('2026-06-01', '2026-06-11', 0.7, 0.3, 1000, 800)] }, { ...grid, inside: 0.4 });
    expect(out[0].clear).toBe(0.5);
  });

  it('maakt maandwaarden, gewogen naar wolkenvrije pixels', () => {
    const months = monthlyIndices([
      { from: '2026-05-22', to: '2026-06-01', ndvi: 0.5, ndmi: 0.1, clear: 1, pixels: 100 }, // midden 27 mei
      { from: '2026-06-01', to: '2026-06-11', ndvi: 0.8, ndmi: 0.4, clear: 1, pixels: 300 },
      { from: '2026-06-11', to: '2026-06-21', ndvi: 0.4, ndmi: 0.0, clear: 0.5, pixels: 100 },
    ]);
    expect(months).toEqual([{ month: '2026-05', ndvi: 0.5, ndmi: 0.1 }, { month: '2026-06', ndvi: 0.7, ndmi: 0.3 }]);
  });
});
