import { describe, expect, it } from 'vitest';
import { asLevel } from '../src/features/dashboard/shownSeries';
import type { Series } from '../src/data/types';
import {
  METRIC, depthToLevel, celsiusToFahrenheit, conversionOf, kmhToBeaufort, kmhToMph, kmhToMs, mmToInch, no2ToMicrograms,
} from '../shared/units';

describe('omrekenen voor de weergave', () => {
  it('rekent de bekende punten goed om', () => {
    expect(celsiusToFahrenheit(0)).toBe(32);
    expect(celsiusToFahrenheit(100)).toBe(212);
    expect(celsiusToFahrenheit(-40)).toBe(-40);
    expect(kmhToMs(36)).toBeCloseTo(10);
    expect(kmhToMph(1.609344)).toBeCloseTo(1);
    expect(mmToInch(25.4)).toBeCloseTo(1);
  });

  it('kent Beaufort volgens de WMO-grenzen', () => {
    // Grenzen in m/s: 3 = 3,4–5,4, 6 = 10,8–13,8, 12 vanaf 32,7.
    expect(Math.round(kmhToBeaufort(4.4 * 3.6))).toBe(3);
    expect(Math.round(kmhToBeaufort(12 * 3.6))).toBe(6);
    expect(kmhToBeaufort(200)).toBe(12);
    expect(kmhToBeaufort(0)).toBe(0);
  });

  it('rekent bij een verschil alleen de schaal om', () => {
    const units = { ...METRIC, temperature: 'F' as const, wind: 'bft' as const };
    expect(conversionOf('°C', units)!.convert(10)).toBe(50);
    expect(conversionOf('°C', units, true)!.convert(10)).toBe(18);
    // Een verschil in Beaufort bestaat niet: dan m/s.
    expect(conversionOf('km/u', units, true)!.unit).toBe('m/s');
    expect(conversionOf('km/u', units)!.unit).toBe('Bft');
  });

  it('rekent terug naar metrisch (eigen grenzen)', () => {
    const units = { temperature: 'F' as const, wind: 'bft' as const, rain: 'inch' as const };
    for (const [unit, value] of [['°C', 21.5], ['km/u', 30], ['mm', 12]] as const) {
      const c = conversionOf(unit, units)!;
      expect(c.back(c.convert(value))).toBeCloseTo(value, 6);
    }
  });

  it('laat metrisch en andere eenheden met rust', () => {
    expect(conversionOf('°C', METRIC)).toBeNull();
    expect(conversionOf('µg/m³', { temperature: 'F', wind: 'mph', rain: 'inch' })).toBeNull();
    expect(conversionOf('mm', { ...METRIC, rain: 'inch' })!.extraDigits).toBe(1);
  });

  it('zet NO₂ van ppb naar µg/m³', () => {
    expect(no2ToMicrograms(10, 'ppb')).toBeCloseTo(18.8, 1);
    expect(no2ToMicrograms(10, 'mg')).toBeNull();
  });

  it('zet grondwater om naar een stand ten opzichte van NAP, alleen met een maaiveldhoogte', () => {
    expect(depthToLevel(1.5, 2)).toBe(-0.5);
    const series: Series = {
      variable: 'groundwater', unit: 'm -mv', source: 'bro', resolution_m: null, confidence_tier: 2, ground: 3.2,
      points: [{ observed_at: '2026-12-01', value: 1.25 }],
    };
    const level = asLevel(series)!;
    expect(level.unit).toBe('m NAP');
    expect(level.points[0].value).toBeCloseTo(1.95, 6);
    expect(asLevel({ ...series, ground: undefined })).toBeNull();
    expect(asLevel({ ...series, variable: 'soilMoisture', unit: '%' })).toBeNull();
  });
});
