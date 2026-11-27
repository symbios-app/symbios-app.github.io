import { describe, expect, it } from 'vitest';
import { PALETTES, makeScale, paletteFor } from './palette';

describe('kleurschalen', () => {
  it('maakt 1,4 en 1,6 °C allebei blauw, in een andere tint', () => {
    const s = makeScale(PALETTES.temperature, 1.4, 1.6);
    const a = s.color(1.4);
    const b = s.color(1.6);
    for (const [r, , blue] of [a, b]) expect(blue).toBeGreaterThan(r);
    expect(a).not.toEqual(b);
    expect(s.hi - s.lo).toBeCloseTo(10);
  });

  it('rekt het bereik uit als de waarden verder uit elkaar liggen', () => {
    const s = makeScale(PALETTES.temperature, -5, 30);
    expect([s.lo, s.hi]).toEqual([-5, 30]);
    expect(s.color(30)[0]).toBeGreaterThan(s.color(30)[2]);
  });

  it('is doorzichtig zonder regen, daarna wit en steeds donkerder blauw', () => {
    const s = makeScale(PALETTES.rain, 0, 10);
    expect(s.color(0)[3]).toBe(0);
    expect(s.color(0.2).slice(0, 3)).toEqual([255, 255, 255]);
    expect(s.color(8)[0]).toBeLessThan(s.color(1)[0]);
    expect(s.lo).toBe(0);
  });

  it('kiest de schaal bij de variabele', () => {
    expect(paletteFor('soil_temperature_6cm')).toBe(PALETTES.temperature);
    expect(paletteFor('precipitation_sum')).toBe(PALETTES.rain);
    expect(paletteFor('precipitation_probability')).toBe(PALETTES.probability);
    expect(paletteFor('et0_fao_evapotranspiration')).toBe(PALETTES.water);
    expect(paletteFor('vapour_pressure_deficit')).toBe(PALETTES.neutral);
  });
});
