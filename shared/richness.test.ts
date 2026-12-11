import { describe, expect, it } from 'vitest';
import { completeness, fewObservations, richness } from './richness';

describe('soortenrijkdom (Chao1)', () => {
  it('schat meer soorten als veel soorten maar één keer gemeld zijn', () => {
    // 18 soorten één keer, één soort twee keer: een heel onvolledige lijst.
    const sparse = richness([...Array(18).fill(1), 2]);
    expect(sparse).toEqual({ observations: 20, species: 19, estimate: 92 });
    expect(completeness(sparse)).toBeCloseTo(0.21, 2);
    expect(fewObservations(sparse)).toBe(true);
  });

  it('ziet een goed bekeken gebied als bijna compleet', () => {
    // 40 soorten, elk vaak gezien, twee soorten twee keer en geen enkele maar één keer.
    const rich = richness([...Array(38).fill(25), 2, 2]);
    expect(rich.estimate).toBe(40);
    expect(completeness(rich)).toBe(1);
    expect(fewObservations(rich)).toBe(false);
  });

  it('werkt zonder soorten die twee keer gemeld zijn, en zegt niets bij te weinig', () => {
    expect(richness([1, 1, 1, 5]).estimate).toBe(Math.round(4 + (7 / 8) * 3));
    expect(richness([1])).toEqual({ observations: 1, species: 1, estimate: null });
    expect(richness([])).toEqual({ observations: 0, species: 0, estimate: null });
    expect(fewObservations({ species: 1, estimate: null })).toBe(false);
  });
});
