import { describe, expect, it } from 'vitest';
import { addDays } from './dates';
import { anomalies, type Anomalies, type Dated } from './lagged';
import type { Prospect } from './prospect';
import { LINKS, lagsFor, needed, relationsHere, verdictOf, viaRelations, type AnomaliesOf, type ViaRelation } from './relations';

function noise(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647) - 0.5;
}
const START = '2016-01-01';
const DAYS = 8 * 365;
const series = (values: number[], from = START): Dated[] => values.map((value, i) => ({ observed_at: addDays(from, i), value }));
const season = (i: number) => 4 * Math.sin((2 * Math.PI * i) / 365.2425);
const LAST = addDays(START, DAYS - 1);

describe('mogelijke verbanden', () => {
  it('kent alleen bestaande richtingen en geen dubbele verbanden', () => {
    const ids = LINKS.map((l) => `${l.cause}>${l.effect}`);
    expect(new Set(ids).size).toBe(ids.length);
    expect(LINKS.every((l) => l.cause !== l.effect)).toBe(true);
  });

  it('weet welke kant de oorzaak op moet', () => {
    const link = (cause: string, effect: string) => LINKS.find((l) => l.cause === cause && l.effect === effect)!;
    expect(needed(link('waterBalance', 'soilMoisture'))).toBe('up');
    // Grondwater in m onder maaiveld: een hoger overschot maakt het getal kleiner, en kleiner is beter.
    expect(needed(link('waterBalance', 'groundwater'))).toBe('up');
    expect(needed(link('wind', 'ammonia'))).toBe('up');
    expect(needed(link('temperature', 'soilTemperature'))).toBeNull();
  });

  it('gebruikt per venster alleen vertragingen die helemaal gemeten of helemaal dezelfde periode zijn', () => {
    expect(lagsFor(1)).toEqual([0, 7, 14, 30]);
    expect(lagsFor(7)).toEqual([0, 7, 14, 30]);
    expect(lagsFor(30)).toEqual([0, 30]);
  });
});

/** Ammoniak volgt de wind van dezelfde week (meer wind, minder ammoniak); temperatuur doet hier niets. */
function place(windAhead: number) {
  const r = noise(5), own = noise(8), warm = noise(13);
  const wind = Array.from({ length: DAYS }, (_, i) => 15 + season(i) + r() * 8);
  const ammonia = wind.map((w, i) => 6 - 0.3 * (w - 15 - season(i)) + season(i) / 2 + own() * 0.4);
  const temperature = Array.from({ length: DAYS }, (_, i) => 10 + 3 * season(i) + warm() * 4);
  // De laatste week zoals gewoonlijk, de komende week `windAhead` km/u harder.
  const ahead = series(Array.from({ length: 7 }, (_, i) => 15 + season(DAYS + i) + windAhead), addDays(LAST, 1));
  const data: Record<string, Anomalies | null> = {
    ammonia: anomalies(series(ammonia), [], 7, 'mean'),
    wind: anomalies(series(wind), ahead, 7, 'mean'),
    temperature: anomalies(series(temperature), [], 7, 'mean'),
  };
  const of: AnomaliesOf = (id) => data[id] ?? null;
  return { of, ammonia };
}

describe('verbanden op deze plek', () => {
  it('vindt wind → ammoniak, ziet temperatuur → ammoniak hier niet, en zegt wat er ontbreekt', () => {
    const found = relationsHere('ammonia', place(0).of, 7);
    const wind = found.find((f) => f.link.cause === 'wind')!;
    expect(wind.found[0].lag).toBe(0);
    expect(found.find((f) => f.link.cause === 'temperature')!.found).toHaveLength(0);
    expect(found.find((f) => f.link.cause === 'precipitation')!.untested).toBe(true);
  });

  it('verwacht minder ammoniak als het komende week harder waait, en noemt de wind als reden', () => {
    const { of } = place(10);
    const via = viaRelations('ammonia', LAST, 7, relationsHere('ammonia', of, 7), of)!;
    expect(via.link.cause).toBe('wind');
    expect(via.value).toBeLessThan(4);
    expect(via.reason).toMatchObject({ lag: 0, cause: 'up', effect: 'down' });
  });

  it('verwacht meer ammoniak als de wind gaat liggen, met de wind als reden', () => {
    const { of } = place(-10);
    const via = viaRelations('ammonia', LAST, 7, relationsHere('ammonia', of, 7), of)!;
    expect(via.value).toBeGreaterThan(8);
    expect(via.reason).toMatchObject({ lag: 0, cause: 'down', effect: 'up' });
  });

  it('zonder bekende oorzaak in het juiste venster geen verwachting', () => {
    const { of } = place(10);
    // Na de verwachting is de wind van de volgende week niet bekend.
    expect(viaRelations('ammonia', addDays(LAST, 7), 7, relationsHere('ammonia', of, 7), of)).toBeNull();
  });
});

describe('wat de volgende periode brengt', () => {
  const prospect = (change: Prospect['change'], now: number, next: number, via: Prospect['via']): Prospect =>
    ({ now, next, score: 50, nextScore: change === 'better' ? 75 : 50, change, via, end: '2026-12-13' });
  const link = LINKS.find((l) => l.cause === 'wind' && l.effect === 'ammonia')!;
  const via = (sd: number): ViaRelation => ({
    value: 3, sd, link, reason: { link, lag: 0, cause: 'up', effect: 'down' },
    fit: { lag: 0, n: 300, c: 0, phi: 0.5, b: -0.3, r: -0.6, t: -12, sd },
  });

  it('het verband geeft de verwachting en de reden als de maatstaf geen eigen weersverwachting heeft', () => {
    const verdict = verdictOf('ammonia', prospect('same', 4.5, 4.4, 'model'), prospect('better', 4.5, 3, 'relation'), via(0.5))!;
    expect(verdict).toMatchObject({ change: 'better', from: 'relation', reason: { cause: 'up' } });
  });

  it('een verandering kleiner dan de halve gewone fout is geen verbetering', () => {
    expect(verdictOf('ammonia', null, prospect('better', 4.5, 3, 'relation'), via(4))!.change).toBe('same');
  });

  it('een eigen weersverwachting gaat voor; de reden alleen als ze dezelfde kant op wijst', () => {
    const own = prospect('same', 4.5, 4.4, 'forecast');
    expect(verdictOf('ammonia', own, prospect('better', 4.5, 3, 'relation'), via(0.5))).toMatchObject({ change: 'same', from: 'own', reason: null });
    const better = verdictOf('ammonia', prospect('better', 4.5, 2, 'forecast'), null, via(0.5))!;
    expect(better.reason?.link.cause).toBe('wind');
  });

  it('zonder verband de eigen voorspelling, zonder reden; zonder iets geen verwachting', () => {
    expect(verdictOf('ammonia', prospect('worse', 4.5, 6, 'model'), null, null)).toMatchObject({ change: 'worse', reason: null, from: 'own' });
    expect(verdictOf('ammonia', null, null, null)).toBeNull();
  });
});
