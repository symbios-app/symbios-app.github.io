import { describe, expect, it } from 'vitest';
import fixture from './__fixtures__/bgt.json';
import { boxAround, parseBgt, validateBox } from './bgtData';

describe('BGT', () => {
  it('leest een echte respons', () => {
    const { vlakken } = parseBgt(fixture);
    expect(vlakken.length).toBe(fixture.features.length);
    for (const v of vlakken) {
      expect(['loofbos', 'naaldbos', 'gemengd', 'heide', 'overig']).toContain(v.type);
      expect(v.m2).toBeGreaterThan(0);
      expect(v.polygons.length).toBeGreaterThan(0);
    }
    expect(vlakken.some((v) => v.type !== 'overig')).toBe(true);
  });

  it('maakt een vlak van ±200 × 200 m rond het punt', () => {
    const box = boxAround(51.566, 5.265);
    expect((box.north - box.south) * 111_320).toBeCloseTo(200, 0);
    expect((box.east - box.west) * 111_320 * Math.cos((51.566 * Math.PI) / 180)).toBeCloseTo(200, 0);
  });

  it('weigert ongeldige of te grote zoekvlakken', () => {
    expect(() => validateBox({ west: 5, south: 51, east: 5.01, north: 51.01 })).not.toThrow();
    expect(() => validateBox({ west: 5, south: 51, east: 6, north: 52 })).toThrow(/te groot/);
    expect(() => validateBox({ west: 5.1, south: 51, east: 5, north: 51.01 })).toThrow(/Ongeldig/);
    expect(() => validateBox({ west: NaN, south: 51, east: 5, north: 52 })).toThrow(/Ongeldige/);
  });
});
