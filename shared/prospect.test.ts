import { describe, expect, it } from 'vitest';
import { addDays } from './dates';
import { monthly } from './monthly';
import { fromMonths, fromOutlook, monthForecast, moveOf, nextEnd, prospect } from './prospect';
import { INDICATORS, judge, withReference, type Dated } from './score';

/** Elke dag een waarde: `value(dag)`. */
const daily = (from: string, to: string, value: (d: string) => number): Dated[] => {
  const out: Dated[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push({ observed_at: d, value: value(d) });
  return out;
};
const indicator = (id: string) => INDICATORS.find((i) => i.id === id)!;
const until = '2026-12-04';

describe('vooruitkijken over de lengte van het scorevenster', () => {
  it('neemt dezelfde lengte als het venster', () => {
    expect(nextEnd(until, 'day')).toBe('2026-12-05');
    expect(nextEnd(until, 'week')).toBe('2026-12-11');
    expect(nextEnd(until, 'year')).toBe('2027-12-04');
  });

  it('gebruikt de weersverwachting alleen als die de dag of week dekt', () => {
    const coming = daily('2026-12-05', '2026-12-11', () => 4);
    expect(fromOutlook(coming, until, 'week', 'mean')).toEqual({ value: 4, via: 'forecast' });
    expect(fromOutlook(coming.slice(0, 3), until, 'week', 'mean')).toBeNull();
    expect(fromOutlook(coming, until, 'month', 'mean')).toBeNull();
  });

  it('rekent maandvoorspellingen om naar de dagen van de periode (een maandsom als daggemiddelde)', () => {
    const months = new Map([['2026-12', 31], ['2027-01', 62]]);
    // 27 dagen december (1 mm/dag) en 3 dagen januari (2 mm/dag).
    expect(fromMonths(months, 'sum', until, 'month', 'mean')!.value).toBeCloseTo((27 + 6) / 30, 5);
    expect(fromMonths(months, 'mean', until, 'year', 'mean')).toBeNull();
  });

  it('voorspelt per maand tot het eind van de volgende periode', () => {
    const points = daily('2018-01-01', until, (d) => 10 + 8 * Math.sin((Number(d.slice(5, 7)) / 12) * 2 * Math.PI));
    const months = monthly(points, 'mean', '2026-12-05');
    const result = monthForecast(points, [], 'mean', months, '2026-12-05', until, 'year')!;
    expect([...result.keys()][0]).toBe('2026-12');
    expect([...result.keys()].at(-1)).toBe('2027-12');
    expect(fromMonths(result, 'mean', until, 'year', 'mean')!.value).toBeCloseTo(10, 0);
  });

  it('zegt of een oorzaak omhoog of omlaag gaat ten opzichte van nu, met een drempel tegen ruis', () => {
    const wind = daily('2019-01-01', until, (d) => 15 + (Number(d.slice(0, 4)) % 3));
    expect(moveOf(wind, until, 'week', 'mean', { value: 22, via: 'forecast' })).toBe('up');
    expect(moveOf(wind, until, 'week', 'mean', { value: 10, via: 'forecast' })).toBe('down');
    expect(moveOf(wind, until, 'week', 'mean', { value: 16, via: 'forecast' }, 2)).toBe('same');
    expect(moveOf(wind, until, 'week', 'mean', null)).toBeNull();
  });

  it('beoordeelt de volgende periode zoals de score: een norm tegen de grens', () => {
    const no2 = daily('2026-11-20', until, () => 8);
    const now = judge(indicator('nitrogenDioxide'), no2, until, 'day')!;
    const worse = prospect(indicator('nitrogenDioxide'), now, no2, { value: 40, via: 'forecast' }, 'day')!;
    expect(worse).toMatchObject({ now: 8, next: 40, reference: 25, change: 'worse', via: 'forecast' });
    expect(prospect(indicator('nitrogenDioxide'), now, no2, { value: 9, via: 'forecast' }, 'day')!.change).toBe('same');
    // Een eigen grens op deze plek (ammoniak 1 µg/m³ bij veel korstmossen) telt ook vooruit.
    const nh3 = daily('2026-11-20', until, () => 0.9);
    const strict = withReference(indicator('ammonia'), { ammonia: 1 });
    const result = judge(strict, nh3, until, 'week')!;
    expect(prospect(strict, result, nh3, { value: 2.5, via: 'forecast' }, 'week')).toMatchObject({ reference: 1, change: 'worse' });
  });

  it('beoordeelt de volgende periode zoals de score: tegen dezelfde dagen in eerdere jaren', () => {
    // Bodemvocht: elk jaar rond 30%, nu 24% (droog).
    const soil = daily('2019-01-01', until, (d) => (d > '2026-11-01' ? 24 : 30 + (Number(d.slice(0, 4)) % 2)));
    const now = judge(indicator('soilMoisture'), soil, until, 'week')!;
    const wetter = prospect(indicator('soilMoisture'), now, soil, { value: 30, via: 'forecast' }, 'week')!;
    expect(wetter.normal).toBeCloseTo(30.4, 0);
    expect(wetter.change).toBe('better');
    expect(prospect(indicator('soilMoisture'), now, soil, { value: 23, via: 'forecast' }, 'week')!.change).not.toBe('better');
    // Neerslagtekort buiten het groeiseizoen: niets te zeggen.
    const deficit = judge(indicator('droughtDeficit'), daily('2019-01-01', '2026-09-30', () => 20), '2026-09-30', 'year')!;
    expect(prospect(indicator('droughtDeficit'), { ...deficit, until }, [], { value: 30, via: 'model' }, 'week')).toBeNull();
  });
});
