import { describe, expect, it } from 'vitest';
import type { Month } from './monthly';
import { LINKS, driversOf, evidence, expectation, needed, solid, type Driver, type Link } from './relations';

const months = (values: number[], start = 2018): Month[] => values.map((value, i) => ({
  month: `${start + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`, value,
}));
/** Een reeks met seizoen plus een eigen verloop (`noise`), zodat er na het seizoen iets overblijft. */
const seasonal = (noise: number[]) => months(noise.map((n, i) => 10 * Math.sin((i / 12) * 2 * Math.PI) + n));
const wobble = Array.from({ length: 60 }, (_, i) => Math.sin(i * 1.7) * 3 + (i % 5));

describe('verbanden', () => {
  it('kent alleen bestaande richtingen en geen dubbele verbanden', () => {
    const ids = LINKS.map((l) => `${l.cause}>${l.effect}`);
    expect(new Set(ids).size).toBe(ids.length);
    expect(LINKS.every((l) => l.cause !== l.effect)).toBe(true);
  });

  it('weet welke kant de oorzaak op moet', () => {
    const surplus = LINKS.find((l) => l.cause === 'waterBalance' && l.effect === 'soilMoisture')!;
    const groundwater = LINKS.find((l) => l.cause === 'waterBalance' && l.effect === 'groundwater')!;
    const wind = LINKS.find((l) => l.cause === 'wind' && l.effect === 'nitrogenDioxide')!;
    expect(needed(surplus)).toBe('up');
    // Grondwater in m onder maaiveld: een hoger overschot maakt het getal kleiner, en kleiner is beter.
    expect(needed(groundwater)).toBe('up');
    expect(needed(wind)).toBe('up');
    expect(needed({ cause: 'temperature', effect: 'soilTemperature', sign: 1, lag: 0, kind: 'process' })).toBeNull();
  });
});

describe('toets in de eigen gegevens', () => {
  const link: Link = { cause: 'waterBalance', effect: 'soilMoisture', sign: 1, lag: 0, kind: 'process' };

  it('ziet een samenhang die na het seizoen overblijft', () => {
    const found = evidence(seasonal(wobble), seasonal(wobble.map((w) => w * 0.5 + 1)), link)!;
    expect(found.r).toBeGreaterThan(0.9);
    expect(found).toMatchObject({ strength: 'strong', agrees: true, n: 60 });
  });

  it('meldt een samenhang die de andere kant op wijst', () => {
    const found = evidence(seasonal(wobble), seasonal(wobble.map((w) => -w)), link)!;
    expect(found.agrees).toBe(false);
  });

  it('rekent niet met te weinig maanden', () => {
    expect(evidence(months([1, 2, 3, 4, 5]), months([1, 2, 3, 4, 5]), link)).toBeNull();
    expect(evidence(undefined, months([1]), link)).toBeNull();
  });
});

describe('oorzaken en wat de komende dagen doen', () => {
  const m = { waterBalance: seasonal(wobble), soilMoisture: seasonal(wobble.map((w) => w * 0.5)), evaporation: seasonal(wobble.map((w) => -w)), precipitation: seasonal(wobble) };
  it('zet de best onderbouwde oorzaak voorop en zegt of de verwachting helpt', () => {
    const drivers = driversOf('soilMoisture', m, { waterBalance: 'up', precipitation: 'up', evaporation: 'same' });
    expect(drivers[0].evidence?.agrees).toBe(true);
    expect(drivers.find((d) => d.link.cause === 'waterBalance')).toMatchObject({ needed: 'up', effect: 'helps' });
    expect(drivers.find((d) => d.link.cause === 'evaporation')).toMatchObject({ needed: 'down', effect: 'none' });
    expect(expectation(drivers)).toBe('better');
  });

  it('waarschuwt als de verwachting de verkeerde kant op gaat', () => {
    expect(expectation(driversOf('soilMoisture', m, { waterBalance: 'down', precipitation: 'down' }))).toBe('worse');
  });

  it('laat alleen oorzaken met minstens een matig verband in dezelfde richting meetellen', () => {
    const link: Link = { cause: 'waterBalance', effect: 'soilMoisture', sign: 1, lag: 0, kind: 'process' };
    const of = (r: number, strength: 'none' | 'weak' | 'moderate' | 'strong', agrees = true): Driver =>
      ({ link, needed: 'up', evidence: { r, n: 60, strength, agrees }, move: null, effect: null });
    expect(solid(of(0.75, 'strong'))).toBe(true);
    expect(solid(of(0.45, 'moderate'))).toBe(true);
    expect(solid(of(0.3, 'weak'))).toBe(false);
    expect(solid(of(-0.6, 'moderate', false))).toBe(false);
    expect(solid({ ...of(0.8, 'strong'), evidence: null })).toBe(false);
    expect(solid({ ...of(0.8, 'strong'), needed: null })).toBe(false);
  });

  it('zegt niets zonder verwachting', () => {
    expect(expectation(driversOf('soilMoisture', m, {}))).toBeNull();
  });
});
