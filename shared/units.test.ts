import { describe, expect, it } from 'vitest';
import { cubicFeetToCubicMetres, feetToMetres } from './units';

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
