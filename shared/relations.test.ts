import { describe, expect, it } from 'vitest';
import { addDays } from './dates';
import type { Month } from './monthly';
import { LINKS, driversOf, evidence, expectation, needed, outlookOf, solid, type Dated, type Driver, type Link } from './relations';

const months = (values: number[], start = 2018): Month[] => values.map((value, i) => ({
  month: `${start + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`, value,
}));
/** Een reeks met seizoen plus een eigen verloop (`noise`), zodat er na het seizoen iets overblijft. */
const seasonal = (noise: number[]) => months(noise.map((n, i) => 10 * Math.sin((i / 12) * 2 * Math.PI) + n));
const wobble = Array.from({ length: 60 }, (_, i) => Math.sin(i * 1.7) * 3 + (i % 5));

const days = (from: string, values: number[]): Dated[] => values.map((value, i) => ({ observed_at: addDays(from, i), value }));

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

describe('verwachting', () => {
  const today = '2026-12-04';
  // Zes eerdere jaren met elke dag 1 mm overschot (± wat spreiding per jaar).
  const history = Array.from({ length: 6 }, (_, k) => days(`${2020 + k}-11-20`, Array(30).fill(1 + (k % 2) * 0.2))).flat();

  it('vergelijkt de komende week met dezelfde dagen in eerdere jaren', () => {
    const wet = outlookOf(history, days(today, Array(7).fill(5)), today, 'sum', 5)!;
    expect(wet.next).toBe(35);
    expect(wet.years).toBe(6);
    expect(wet.normal).toBeCloseTo(7.7, 1);
    expect(wet.shift).toBe('muchHigher');
    const usual = outlookOf(history, days(today, Array(7).fill(1.1)), today, 'sum', 5)!;
    expect(usual.shift).toBe('usual');
  });

  it('valt zonder eerdere jaren terug op de afgelopen dagen', () => {
    const recent = days('2026-11-20', Array(14).fill(2));
    const dry = outlookOf(recent, days(today, Array(7).fill(0)), today, 'sum', 3)!;
    expect(dry).toMatchObject({ normal: null, last: 14, shift: 'muchLower' });
  });

  it('neemt bij een opgeteld tekort de stand aan het eind', () => {
    const stand = outlookOf(days('2026-11-20', Array(14).fill(40)), days(today, [41, 42, 43, 44, 45, 46, 47]), today, 'last', 10)!;
    expect(stand).toMatchObject({ next: 47, last: 40 });
  });

  it('geeft niets als de verwachting onvolledig is', () => {
    expect(outlookOf(history, days(today, [1, 2, 3]), today, 'sum', 1)).toBeNull();
  });
});

describe('oorzaken en wat de komende dagen doen', () => {
  const m = { waterBalance: seasonal(wobble), soilMoisture: seasonal(wobble.map((w) => w * 0.5)), evaporation: seasonal(wobble.map((w) => -w)), precipitation: seasonal(wobble) };
  const wet = { days: 7, next: 30, last: 0, normal: 5, years: 6, shift: 'muchHigher' as const };
  const usual = { ...wet, next: 5, shift: 'usual' as const };

  it('zet de best onderbouwde oorzaak voorop en zegt of de verwachting helpt', () => {
    const drivers = driversOf('soilMoisture', m, { waterBalance: wet, precipitation: wet, evaporation: usual });
    expect(drivers[0].evidence?.agrees).toBe(true);
    expect(drivers.find((d) => d.link.cause === 'waterBalance')).toMatchObject({ needed: 'up', effect: 'helps' });
    expect(drivers.find((d) => d.link.cause === 'evaporation')).toMatchObject({ needed: 'down', effect: 'none' });
    expect(expectation(drivers)).toBe('better');
  });

  it('waarschuwt als de verwachting de verkeerde kant op gaat', () => {
    const dry = { ...wet, next: -20, shift: 'muchLower' as const };
    expect(expectation(driversOf('soilMoisture', m, { waterBalance: dry, precipitation: dry }))).toBe('worse');
  });

  it('laat alleen oorzaken met minstens een matig verband in dezelfde richting meetellen', () => {
    const link: Link = { cause: 'waterBalance', effect: 'soilMoisture', sign: 1, lag: 0, kind: 'process' };
    const of = (r: number, strength: 'none' | 'weak' | 'moderate' | 'strong', agrees = true): Driver =>
      ({ link, needed: 'up', evidence: { r, n: 60, strength, agrees }, outlook: null, effect: null });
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
