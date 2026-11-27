import { describe, expect, it } from 'vitest';
import { fixedGrid, readPoint, writePoints } from './heatGrid';

const view = { south: 51.47, west: 4.93, north: 51.66, east: 5.6 };
const key = (p: { lat: number; lon: number }) => `${p.lat},${p.lon}`;

describe('vast raster', () => {
  it('vraagt hooguit n × n punten en bedekt het beeld', () => {
    for (const n of [10, 16]) {
      const g = fixedGrid(view, n);
      expect(g.points.length).toBeLessThanOrEqual(n * n);
      expect(g.points.length).toBe(g.rows * g.cols);
      expect(g.bounds[0][0]).toBeLessThanOrEqual(view.south);
      expect(g.bounds[1][0]).toBeGreaterThanOrEqual(view.north);
      expect(g.bounds[0][1]).toBeLessThanOrEqual(view.west);
      expect(g.bounds[1][1]).toBeGreaterThanOrEqual(view.east);
    }
  });

  it('hergebruikt de meeste punten na een kleine verschuiving', () => {
    const before = new Set(fixedGrid(view, 10).points.map(key));
    const shifted = fixedGrid({ south: 51.48, west: 4.98, north: 51.67, east: 5.65 }, 10).points;
    expect(shifted.filter((p) => before.has(key(p))).length / shifted.length).toBeGreaterThan(0.7);
  });
});

describe('bewaarde punten', () => {
  it('geldt tot de vervaltijd, ook voor lege waarden', () => {
    writePoints([['a', 1.5, '°C'], ['b', null, '°C']], 1000, 0);
    expect(readPoint('a', 999)).toEqual({ value: 1.5, unit: '°C' });
    expect(readPoint('b', 999)).toEqual({ value: null, unit: '°C' });
    expect(readPoint('a', 1001)).toBeNull();
  });
});
