import { describe, expect, it } from 'vitest';
import { lowerFirst, upperFirst } from '../src/i18n/case';

describe('hoofdletters', () => {
  it('zet een los label met een hoofdletter en midden in een zin met een kleine', () => {
    expect(upperFirst('tot 3 dec 2026')).toBe('Tot 3 dec 2026');
    expect(lowerFirst('Bodemvocht')).toBe('bodemvocht');
  });

  it('laat afkortingen heel', () => {
    expect(lowerFirst('PM2,5')).toBe('PM2,5');
    expect(lowerFirst('NO₂ in de lucht')).toBe('NO₂ in de lucht');
    expect(lowerFirst('ERA5')).toBe('ERA5');
    expect(lowerFirst('Fijnstof (PM2,5)')).toBe('fijnstof (PM2,5)');
  });
});
