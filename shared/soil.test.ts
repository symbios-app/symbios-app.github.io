import { describe, expect, it } from 'vitest';
import { carbonNitrogen, textureClass } from './soil';

describe('textuurklasse (USDA)', () => {
  it('kent de hoeken van de driehoek', () => {
    expect(textureClass(95, 3, 2)).toBe('sand');
    expect(textureClass(5, 85, 10)).toBe('silt');
    expect(textureClass(15, 25, 60)).toBe('clay');
  });

  it('kent de klassen ertussen', () => {
    expect(textureClass(82, 12, 6)).toBe('loamySand');
    expect(textureClass(65, 25, 10)).toBe('sandyLoam');
    expect(textureClass(40, 40, 20)).toBe('loam');
    expect(textureClass(20, 65, 15)).toBe('siltLoam');
    expect(textureClass(60, 15, 25)).toBe('sandyClayLoam');
    expect(textureClass(32, 35, 33)).toBe('clayLoam');
    expect(textureClass(10, 58, 32)).toBe('siltyClayLoam');
    expect(textureClass(50, 8, 42)).toBe('sandyClay');
    expect(textureClass(5, 50, 45)).toBe('siltyClay');
  });

  it('zet een som die niet op 100 uitkomt eerst recht', () => {
    expect(textureClass(72, 16, 12)).toBe(textureClass(36, 8, 6));
  });

  it('geeft niets bij ontbrekende of onmogelijke waarden', () => {
    expect(textureClass(null, 20, 10)).toBeNull();
    expect(textureClass(0, 0, 0)).toBeNull();
    expect(textureClass(-1, 50, 51)).toBeNull();
  });
});

describe('C/N-verhouding', () => {
  it('deelt koolstof door stikstof', () => {
    expect(carbonNitrogen(61.2, 3.8)).toBeCloseTo(16.1, 1);
    expect(carbonNitrogen(10, 0)).toBeNull();
    expect(carbonNitrogen(null, 2)).toBeNull();
  });
});
