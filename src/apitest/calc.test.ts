import { describe, expect, it } from 'vitest';
import { apply, sampleLattice, typicalRange, type Lattice } from './calc';

describe('berekening', () => {
  it('rekent en slaat delen door bijna nul over', () => {
    expect(apply('/', 5, 2)).toBe(2.5);
    expect(apply('-', 5, 7)).toBe(-2);
    expect(apply('/', 5, 0.05)).toBeNaN();
    expect(apply('+', NaN, 1)).toBeNaN();
  });

  it('interpoleert tussen meetpunten', () => {
    const l: Lattice = { grid: [0, 10, 20, 30], rows: 2, cols: 2, bounds: [[0, 0], [2, 2]] };
    expect(sampleLattice(l, 0.5, 0.5)).toBeCloseTo(0, 3);
    expect(sampleLattice(l, 1, 1)).toBeCloseTo(15, 3);
    expect(sampleLattice({ ...l, grid: [null, null, null, null] }, 1, 1)).toBeNaN();
  });

  it('negeert lege waarden en uitschieters in het bereik', () => {
    const values = [NaN, ...Array.from({ length: 100 }, (_, i) => i), 100000];
    expect(typicalRange(values)).toEqual({ min: 2, max: 98 });
    expect(typicalRange([NaN])).toBeNull();
  });
});
