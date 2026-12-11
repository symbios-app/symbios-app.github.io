import { describe, expect, it } from 'vitest';
import type { Polygon } from './geo';
import { cellCentre, pickRiver, probeCells } from './river';

/** Een vierkant gebied [lengte, breedte]. */
const square = (s: number, w: number, n: number, e: number): Polygon[] => [[[[w, s], [e, s], [e, n], [w, n], [w, s]]]];

describe('rivierafvoer (GloFAS)', () => {
  it('rondt af op het midden van de cel van 0,05°', () => {
    expect(cellCentre(51.83)).toBe(51.825);
    expect(cellCentre(6.1)).toBe(6.125);
    expect(cellCentre(-0.01)).toBe(-0.025);
  });

  it('proeft het gebied en één cel eromheen, hoogstens 5 × 5', () => {
    const small = probeCells([[51.83, 6.1], [51.84, 6.11]], { lat: 51.835, lon: 6.105 });
    expect(small).toHaveLength(9);
    expect(small).toContainEqual({ lat: 51.825, lon: 6.075 });
    expect(small).toContainEqual({ lat: 51.875, lon: 6.175 });
    const large = probeCells([[51, 5], [52, 6]], { lat: 51.5, lon: 5.5 });
    expect(large).toHaveLength(25);
    expect(large).toContainEqual({ lat: 51.525, lon: 5.525 });
  });

  it('kiest de cel met de grootste afvoer, alleen bij een echte rivier dichtbij', () => {
    const area = square(51.83, 6.1, 51.84, 6.11);
    const week = (v: number) => Array(14).fill(v);
    const probes = [
      { lat: 51.875, lon: 6.125, values: week(0.2) },
      { lat: 51.825, lon: 6.125, values: week(890) },
      { lat: 51.825, lon: 6.075, values: week(892) },
    ];
    expect(pickRiver(probes, area)).toMatchObject({ lat: 51.825, lon: 6.075, mean: 892 });
    // Een beekje telt niet; een rivier ver weg ook niet; te weinig dagen ook niet.
    expect(pickRiver([{ lat: 51.875, lon: 6.125, values: week(3) }], area)).toBeNull();
    expect(pickRiver([{ lat: 52.5, lon: 6.125, values: week(500) }], area)).toBeNull();
    expect(pickRiver([{ lat: 51.825, lon: 6.125, values: [800, null, null] }], area)).toBeNull();
  });
});
