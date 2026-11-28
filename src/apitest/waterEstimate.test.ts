import { describe, expect, it } from 'vitest';
import { estimate, farthest, type Level } from './waterEstimate';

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

  it('kiest de punten die het verst uit elkaar liggen', () => {
    // 20 putten vlak bij elkaar en 4 op de hoeken: de hoeken horen bij de eerste vijf.
    const cluster = Array.from({ length: 20 }, (_, i) => level(51.55 + i * 1e-6, 5.25, 1));
    const corners = [level(51.5, 5.2, 2), level(51.5, 5.3, 3), level(51.6, 5.2, 4), level(51.6, 5.3, 5)];
    const chosen = farthest([...cluster, ...corners], 5);
    for (const c of corners) expect(chosen).toContain(c);
    expect(chosen).toHaveLength(5);
    expect(farthest([...cluster, ...corners], 9).slice(0, 5)).toEqual(chosen);
    expect(farthest(corners, 90)).toHaveLength(4);
  });
});
