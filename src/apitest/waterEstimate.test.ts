import { describe, expect, it } from 'vitest';
import { estimate, spread, type Level } from './waterEstimate';

const level = (lat: number, lon: number, v: number): Level => ({ id: `${lat},${lon}`, lat, lon, v, t: 0 });
const wells = [level(51.5, 5.2, 1), level(51.5, 5.21, 3)];

describe('grondwaterkaart', () => {
  it('schat tussen de putten en volgt de dichtstbijzijnde', () => {
    expect(estimate(wells, 51.5, 5.2, 1000)!.value).toBeCloseTo(1, 1);
    const middle = estimate(wells, 51.5, 5.205, 1000)!.value;
    expect(middle).toBeCloseTo(2, 1);
    expect(estimate(wells, 51.5, 5.202, 1000)!.value).toBeLessThan(middle);
  });

  it('verzint niets buiten bereik en vervaagt aan de rand', () => {
    expect(estimate(wells, 51.6, 5.2, 1000)).toBeNull();
    expect(estimate(wells, 51.5, 5.2, 1000)!.alpha).toBe(1);
    expect(estimate(wells, 51.508, 5.2, 1000)!.alpha).toBeLessThan(0.5);
  });

  it('spreidt de keuze over het gebied', () => {
    const cluster = Array.from({ length: 20 }, (_, i) => level(51.5 + i * 1e-6, 5.2, 1));
    const far = level(51.6, 5.4, 2);
    expect(spread([...cluster, far]).slice(0, 2)).toContain(far);
    expect(spread([...cluster, far])).toHaveLength(21);
  });
});
