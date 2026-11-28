import { describe, expect, it } from 'vitest';
import fixture from './__fixtures__/bgt.json';
import { boxAround, cellsFor, parseBgt, parseTop10, validateBox } from './bgtData';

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

  it('neemt uit TOP10NL alleen bos en heide over', () => {
    const ring = [[5.2, 51.5], [5.201, 51.5], [5.201, 51.501], [5.2, 51.5]];
    const feature = (type: string) => ({ id: type, properties: { typelandgebruik: type, bronactualiteit: '2025-01-01' }, geometry: { type: 'Polygon', coordinates: [ring] } });
    const vlakken = parseTop10({ features: [feature('grasland'), feature('bos: naaldbos'), feature('heide')] });
    expect(vlakken.map((v) => v.type)).toEqual(['naaldbos', 'heide']);
    expect(vlakken[0].year).toBe(2025);
    expect(cellsFor({ west: 5.21, south: 51.551, east: 5.29, north: 51.58 }, 'top10').length).toBeLessThan(cellsFor({ west: 5.21, south: 51.551, east: 5.29, north: 51.58 }).length);
  });

  it('verdeelt een beeld in vaste vakken, het midden eerst', () => {
    const cells = cellsFor({ west: 5.21, south: 51.551, east: 5.29, north: 51.58 });
    expect(cells.length).toBe(6);
    for (const c of cells) expect(() => validateBox(c)).not.toThrow();
    expect(cells[0].west).toBeLessThanOrEqual(5.25);
    expect(cells[0].east).toBeGreaterThanOrEqual(5.25);
    // Een klein stukje schuiven levert dezelfde vakken op.
    expect(cellsFor({ west: 5.212, south: 51.552, east: 5.292, north: 51.581 }).map((c) => c.key).sort())
      .toEqual(cells.map((c) => c.key).sort());
  });
});
