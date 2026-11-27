import { describe, expect, it } from 'vitest';
import { bboxOf, contains, crossesItself, hectares, pointInside, simplify, toWkt, type Point, type Polygon } from './geo';

const square = (w: number, s: number, size: number): Point[] => [[w, s], [w + size, s], [w + size, s + size], [w, s + size], [w, s]];
const withHole: Polygon = [square(5, 51, 0.1), square(5.04, 51.04, 0.02)];

describe('gevolgde gebieden', () => {
  it('weet wat binnen, buiten en in een gat ligt', () => {
    expect(contains([withHole], 51.01, 5.01)).toBe(true);
    expect(contains([withHole], 51.05, 5.05)).toBe(false);
    expect(contains([withHole], 51.2, 5.01)).toBe(false);
  });

  it('geeft begrenzing en oppervlak', () => {
    expect(bboxOf([withHole])).toEqual([[51, 5], [51.1, 5.1]]);
    // 0,1° × 0,1° op 51° NB is ongeveer 7.800 ha; het gat (4 %) gaat eraf.
    expect(hectares([withHole])).toBeGreaterThan(7300);
    expect(hectares([withHole])).toBeLessThan(7700);
  });

  it('vereenvoudigt zonder de hoeken te verliezen', () => {
    const detailed: Point[] = [[0, 0], [0.5, 0.00001], [1, 0], [1, 0.5], [1, 1], [0.5, 1.00001], [0, 1], [0, 0]];
    expect(simplify(detailed, 0.001)).toEqual([[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]]);
  });

  it('maakt korte WKT tegen de klok in', () => {
    const clockwise = [...square(5, 51, 0.1)].reverse();
    expect(toWkt([[clockwise]])[0]).toBe('POLYGON((5 51,5.1 51,5.1 51.1,5 51.1,5 51))');
    const circle: Point[] = Array.from({ length: 5001 }, (_, i) => [5 + Math.cos((i / 5000) * 2 * Math.PI) * 0.1, 51 + Math.sin((i / 5000) * 2 * Math.PI) * 0.1]);
    expect(toWkt([[circle]], 100)[0].split(',').length).toBeLessThanOrEqual(100);
  });

  it('ziet een rand die zichzelf kruist', () => {
    expect(crossesItself([[0, 0], [1, 1], [1, 0], [0, 1], [0, 0]])).toBe(true);
    expect(crossesItself(square(0, 0, 1))).toBe(false);
  });

  it('kiest een punt binnen het vlak, ook bij een U-vorm', () => {
    const u: Polygon = [[[0, 0], [3, 0], [3, 3], [2, 3], [2, 1], [1, 1], [1, 3], [0, 3], [0, 0]]];
    const p = pointInside([u]);
    expect(contains([u], p.lat, p.lon)).toBe(true);
  });
});
