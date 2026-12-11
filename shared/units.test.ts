import { describe, expect, it } from 'vitest';
import { cubicFeetToCubicMetres, feetToMetres, isMicrogramsPerCubicMetre, no2ToMicrograms } from './units';

describe('eenheden', () => {
  it('rekent voet om naar meter', () => {
    expect(feetToMetres(1)).toBeCloseTo(0.3048, 6);
    expect(feetToMetres(16.85)).toBeCloseTo(5.136, 3);
    expect(feetToMetres(-2)).toBeCloseTo(-0.6096, 6);
  });
  it('rekent kubieke voet per seconde om naar m³/s', () => {
    expect(cubicFeetToCubicMetres(100)).toBeCloseTo(2.8317, 4);
  });
});

describe('NO₂ naar µg/m³', () => {
  it('rekent ppb en ppm om bij 25 °C en laat µg/m³ staan', () => {
    expect(no2ToMicrograms(10, 'ppb')).toBeCloseTo(18.82, 2);
    expect(no2ToMicrograms(0.01, 'ppm')).toBeCloseTo(18.82, 2);
    expect(no2ToMicrograms(12, 'µg/m³')).toBe(12);
    expect(no2ToMicrograms(12, 'ug/m3')).toBe(12);
    expect(no2ToMicrograms(12, 'mg/m³')).toBeNull();
    expect(isMicrogramsPerCubicMetre('μg/m³')).toBe(true);
    expect(isMicrogramsPerCubicMetre('ppm')).toBe(false);
  });
});
