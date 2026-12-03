import { describe, expect, it } from 'vitest';
import { forecast, type Forecast } from '../shared/forecast';
import { nextMonth, type Month } from '../shared/monthly';
import { rebuild, relate, type Relation } from '../shared/reconstruct';

/** Vaste pseudo-toevalsgetallen, zodat de toets elke keer hetzelfde doet. */
const noise = (seed: number) => {
  let state = seed;
  return () => ((state = (state * 1664525 + 1013904223) % 4294967296) / 4294967296) - 0.5;
};
const months = (from: string, n: number, value: (i: number) => number | null): Month[] =>
  Array.from({ length: n }, (_, i) => ({ month: nextMonth(from, i), value: value(i) }));

// Tien jaar weer: bodemvocht met seizoen en ruis, en een reeks die nergens mee samenhangt.
const r1 = noise(1);
const moisture = months('2016-01', 120, (i) => 30 + 8 * Math.cos((2 * Math.PI * i) / 12) + 3 * r1());
const r2 = noise(2);
const unrelated = months('2016-01', 120, () => 10 + 5 * r2());
const at = (series: Month[], month: string) => series.find((m) => m.month === month)!.value!;

describe('eerdere maanden berekenen uit een verband', () => {
  // Eigen pH-metingen van de laatste 15 maanden, die met het bodemvocht meebewegen.
  const r3 = noise(3);
  const ph = months('2016-01', 120, (i) => (i < 105 ? null : 4 + 0.03 * moisture[i].value! + 0.05 * r3()));

  it('vindt het verband, toetst het eerlijk en berekent de maanden ervoor', () => {
    const relation = relate(ph, { moisture, unrelated }) as Relation;
    expect(relation.strong).toBe(true);
    expect(relation.drivers).toEqual([{ id: 'moisture', lag: 0 }]);
    expect(relation.r2).toBeGreaterThan(0.8);
    expect(relation.slopes[0]).toBeCloseTo(0.03, 2);
    const { months: full, computed } = rebuild(ph, { moisture, unrelated }, relation);
    expect(full[0].month).toBe('2016-01');
    expect(full).toHaveLength(120);
    expect(computed.filter(Boolean)).toHaveLength(105);
    // Gemeten maanden blijven zoals ze zijn; berekende volgen het bodemvocht.
    expect(full.at(-1)!.value).toBe(ph.at(-1)!.value);
    expect(full[10].value).toBeCloseTo(4 + 0.03 * at(moisture, '2016-11'), 1);
  });

  it('herkent dat iets een maand later reageert', () => {
    const r4 = noise(4);
    const later = months('2016-01', 120, (i) => (i < 100 ? null : 1 + 0.1 * moisture[i - 1].value! + 0.02 * r4()));
    const relation = relate(later, { moisture, unrelated }) as Relation;
    expect(relation.strong).toBe(true);
    expect(relation.drivers[0]).toEqual({ id: 'moisture', lag: 1 });
  });

  it('berekent niets bij een zwak verband of te weinig metingen', () => {
    const r5 = noise(5);
    const random = months('2016-01', 120, (i) => (i < 100 ? null : 6 + r5()));
    const relation = relate(random, { moisture, unrelated }) as Relation;
    expect(relation.strong).toBe(false);
    expect(relation.r2).toBeLessThan(0.5);
    expect(relate(months('2016-01', 120, (i) => (i < 112 ? null : 5)), { moisture })).toBe('tooFew');
  });

  it('voorspelt met berekende maanden, maar toetst alleen tegen metingen', () => {
    const relation = relate(ph, { moisture, unrelated }) as Relation;
    const { months: full, computed } = rebuild(ph, { moisture, unrelated }, relation);
    const result = forecast(full, 'auto', 12, 80, undefined, { measured: computed.map((c) => !c), extraSd: relation.rmse }) as Forecast;
    expect(result.points).toHaveLength(12);
    expect(result.evaluation!.origins).toBeGreaterThan(0);
    // Zonder enige echte meting valt er niets te toetsen.
    expect((forecast(full, 'auto', 12, 80, undefined, { measured: full.map(() => false) }) as Forecast).evaluation).toBeNull();
  });
});
