import { describe, expect, it } from 'vitest';
import { PALETTES } from './palette';
import { autoRange, buildScale } from './scale';

const difference = (a: number[], b: number[]) => a.reduce((sum, v, i) => sum + Math.abs(v - b[i]), 0);

describe('instelbare schaal', () => {
  it('kiest ronde grenzen die niet overdreven smal zijn', () => {
    expect(autoRange(PALETTES.temperature, 1.4, 1.6)).toEqual({ lo: 0, hi: 3 });
    expect(autoRange(PALETTES.temperature, -5.5, -2.4)).toEqual({ lo: -6, hi: -2 });
    expect(autoRange(PALETTES.rain, 0, 0).lo).toBe(0);
  });

  it('geeft bij uitsmeren meer verschil, maar koud blijft blauw', () => {
    const fixed = buildScale({ mode: 'fixed' }, PALETTES.temperature, 1.4, 1.6);
    const spread = buildScale({ mode: 'spread', lo: 0, hi: 3 }, PALETTES.temperature, 1.4, 1.6);
    expect(difference(spread.color(1.4), spread.color(1.6))).toBeGreaterThan(difference(fixed.color(1.4), fixed.color(1.6)));
    for (const v of [1.4, 1.6]) expect(spread.color(v)[2]).toBeGreaterThan(spread.color(v)[0]);
  });

  it('houdt droog doorzichtig en laat natte dagen verschillen', () => {
    const sc = buildScale({ mode: 'spread', lo: 15, hi: 35 }, PALETTES.rain, 19, 34);
    expect(sc.color(0)[3]).toBe(0);
    expect(sc.color(19)[0]).toBeGreaterThan(sc.color(34)[0]);
  });

  it('gebruikt zelf gekozen grenzen en kleurschema', () => {
    const sc = buildScale({ mode: 'spread', palette: 'water', lo: 10, hi: 20 }, PALETTES.temperature, 12, 18);
    expect([sc.lo, sc.hi]).toEqual([10, 20]);
    expect(sc.color(10).slice(0, 3)).toEqual([255, 255, 255]);
  });
});
