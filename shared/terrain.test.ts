import { describe, expect, it } from 'vitest';
import type { Polygon } from './geo';
import { aspectDegrees, gridCoordinates, terrainGrid, terrainOf } from './terrain';

const square = (s: number, w: number, n: number, e: number): Polygon[] => [[[[w, s], [e, s], [e, n], [w, n], [w, s]]]];

describe('hoogte, helling en ligging', () => {
  it('legt een raster van hoogstens 10 × 10 punten, niet dichter dan 90 m', () => {
    const small = terrainGrid([[52, 5], [52.009, 5.0146]]);
    expect(Math.round(small.step)).toBe(111);
    expect(small.lats.length).toBe(10);
    const tiny = terrainGrid([[52, 5], [52.002, 5.003]]);
    expect(tiny.step).toBe(90);
    expect(tiny.lats.length).toBe(3);
    const large = terrainGrid([[51, 5], [52, 6]]);
    expect(large.lats).toHaveLength(10);
    expect(gridCoordinates(large).length).toBeLessThanOrEqual(100);
    expect(large.step).toBeGreaterThan(10_000);
  });

  it('kijkt naar beneden: hoger in het noorden is een helling op het zuiden', () => {
    expect(aspectDegrees(0, 1)).toBeCloseTo(180);
    expect(aspectDegrees(1, 0)).toBeCloseTo(270);
    expect(aspectDegrees(0, -1)).toBeCloseTo(0);
  });

  it('rekent de helling en de ligging van een scheef vlak uit', () => {
    const box = [[52, 5], [52.009, 5.0146]] as [[number, number], [number, number]];
    const grid = terrainGrid(box);
    // 10 cm per meter omhoog naar het noorden: 5,7° op het zuiden.
    const z = gridCoordinates(grid).map(({ lat }) => 100 + (lat - 52) * 110_570 * 0.1);
    const terrain = terrainOf(grid, z, square(52, 5, 52.009, 5.0146))!;
    expect(terrain.slope).toBeCloseTo(5.7, 1);
    expect(terrain.aspect).toBe('S');
    expect(terrain.min).toBeLessThan(terrain.max);
    // Vlak land; en een groot gebied krijgt geen helling.
    expect(terrainOf(grid, z.map(() => 3), square(52, 5, 52.009, 5.0146))).toMatchObject({ mean: 3, slope: 0, aspect: 'flat' });
    const large = terrainGrid([[51, 5], [52, 6]]);
    expect(terrainOf(large, gridCoordinates(large).map(() => 20), square(51, 5, 52, 6))).toMatchObject({ mean: 20, slope: null, aspect: null });
    expect(terrainOf(grid, z.map(() => null), square(52, 5, 52.009, 5.0146))).toBeNull();
  });
});
