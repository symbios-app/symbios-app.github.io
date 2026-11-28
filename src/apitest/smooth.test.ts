import { describe, expect, it } from 'vitest';
import { blur, sampleAt, type Grid } from './smooth';

const line: Grid = { grid: [0, 10], rows: 1, cols: 2 };
const at = (x: number, length: number) => sampleAt(line, x, 0, length);

describe('overgang tussen meetpunten', () => {
  it('geeft bij 0 harde vakken', () => {
    expect([at(0, 0), at(0.49, 0), at(0.51, 0), at(1, 0)]).toEqual([0, 0, 10, 10]);
  });

  it('loopt bij 1 geleidelijk en ertussen alleen rond de grens', () => {
    expect(at(0.25, 1)).toBeCloseTo(2.5);
    expect(at(0.25, 0.5)).toBeCloseTo(0);
    expect(at(0.5, 0.5)).toBeCloseTo(5);
    expect(at(0.6, 0.5)).toBeCloseTo(7);
  });

  it('smeert bij een lange overgang over buren uit', () => {
    const spike: Grid = { grid: [0, 0, 10, 0, null], rows: 1, cols: 5 };
    const soft = blur(spike, 1);
    expect(soft[2]).toBeLessThan(10);
    expect(soft[0]).toBeGreaterThan(0);
    expect(soft[4]).toBeNull();
    expect(blur(spike, 0)).toBe(spike.grid);
  });

  it('blijft leeg waar geen meting is', () => {
    expect(sampleAt({ grid: [null, 10], rows: 1, cols: 2 }, 0.2, 0, 1)).toBeNull();
    expect(sampleAt({ grid: [null, 10], rows: 1, cols: 2 }, 0.8, 0, 1)).toBe(10);
  });
});
