import { describe, expect, it } from 'vitest';
import { anomalies, pairs, pearson, ranks, spearman, strength } from '../shared/analysis';
import { MIN_MONTHS, decompose, forecast, regression, type Forecast, type ForecastMethod } from '../shared/forecast';
import { monthly, nextMonth, type Month } from '../shared/monthly';

/** Maandreeks vanaf januari 2018: trend + seizoen + een kleine, vaste rimpel. */
const make = (n: number, trend = 0.1, amplitude = 5, ripple = 0.2): Month[] => Array.from({ length: n }, (_, i) => ({
  month: nextMonth('2018-01', i),
  value: 10 + trend * i + amplitude * Math.sin((2 * Math.PI * i) / 12) + ripple * Math.sin(i * 7.3),
}));

describe('maandreeksen', () => {
  it('telt alleen afgeronde maanden met genoeg dagen en houdt gaten open', () => {
    const days = (month: string, n: number) => Array.from({ length: n }, (_, i) => ({ observed_at: `${month}-${String(i + 1).padStart(2, '0')}`, value: 1 }));
    const points = [...days('2026-01', 31), ...days('2026-02', 5), ...days('2026-03', 31), ...days('2026-04', 25)];
    expect(monthly(points, 'sum', '2026-04-25')).toEqual([
      { month: '2026-01', value: 31 }, { month: '2026-02', value: null }, { month: '2026-03', value: 31 },
    ]);
    expect(nextMonth('2025-12')).toBe('2026-01');
    expect(nextMonth('2026-01', -13)).toBe('2024-12');
  });

  it('gebruikt ook tweewekelijkse metingen voor een gemiddelde', () => {
    const points = ['2026-01-01', '2026-01-15', '2026-02-01', '2026-02-15'].map((observed_at) => ({ observed_at, value: 2 }));
    expect(monthly(points, 'mean', '2026-05-01')).toHaveLength(2);
  });
});

describe('voorspellen', () => {
  const run = (series: Month[], method: ForecastMethod, horizon = 12) => forecast(series, method, horizon, 95) as Forecast;

  it('vindt de rechte lijn terug', () => {
    const fit = regression([0, 1, 2, 3], [1, 3, 5, 7]);
    expect([fit.intercept, fit.slope]).toEqual([1, 2]);
    const model = decompose(make(60, 0.1, 5, 0));
    expect(model.slope).toBeCloseTo(0.1, 2);
  });

  it.each(['seasonalTrend', 'holtWinters'] as const)('%s volgt seizoen en trend binnen de band', (method) => {
    const result = run(make(72), method);
    const truth = make(84).slice(72);
    expect(result.points.map((p) => p.month)).toEqual(truth.map((t) => t.month));
    result.points.forEach((p, i) => {
      expect(Math.abs(p.value - truth[i].value!)).toBeLessThan(1.2);
      expect(p.low).toBeLessThan(p.value);
      expect(p.high).toBeGreaterThan(p.value);
    });
    expect(result.backtest!.mae).toBeLessThan(0.8);
  });

  it('maakt de band breder bij meer zekerheid en verder vooruit', () => {
    const series = make(72);
    const narrow = forecast(series, 'seasonalTrend', 12, 80) as Forecast;
    const wide = run(series, 'seasonalTrend');
    expect(wide.points[0].high - wide.points[0].low).toBeGreaterThan(narrow.points[0].high - narrow.points[0].low);
    const average = run(series, 'movingAverage');
    expect(average.points[11].high - average.points[11].low).toBeGreaterThan(average.points[0].high - average.points[0].low);
    expect(new Set(average.points.map((p) => p.value)).size).toBe(1);
  });

  it('weigert met een reden bij te weinig of te gatenrijke data en houdt een ondergrens aan', () => {
    expect(forecast(make(MIN_MONTHS.holtWinters - 1), 'holtWinters', 6, 95)).toBe('tooShort');
    const holes = make(60).map((m, i) => (i % 2 ? { ...m, value: null } : m));
    expect(forecast(holes, 'linear', 6, 95)).toBe('tooManyGaps');
    const falling = make(24, -1, 0, 0);
    expect((forecast(falling, 'linear', 6, 95, 0) as Forecast).points.every((p) => p.value >= 0 && p.low >= 0)).toBe(true);
  });
});

describe('afwijkingen en verbanden', () => {
  it('markeert alleen wat voor die maand ongewoon is', () => {
    const series = make(72, 0, 5, 0.3);
    series[40] = { ...series[40], value: series[40].value! + 8 };
    const found = anomalies(series);
    expect(found.map((a) => a.month)).toEqual([series[40].month]);
    expect(found[0].score).toBeGreaterThan(3.5);
    expect(anomalies(series.slice(0, 12))).toEqual([]);
  });

  it('rekent correlaties en vertraging', () => {
    expect(pearson([1, 2, 3], [2, 4, 6])).toBeCloseTo(1);
    expect(spearman([1, 2, 3, 4], [1, 8, 27, 64])).toBeCloseTo(1);
    expect(ranks([5, 1, 5])).toEqual([2.5, 1, 2.5]);
    expect(pearson([1, 1, 1], [1, 2, 3])).toBeNull();
    const x = make(48, 0, 5, 0);
    const y = x.map((m, i) => ({ month: m.month, value: i < 2 ? null : x[i - 2].value }));
    const lagged = pairs(x, y, 2, false);
    expect(pearson(lagged.map((p) => p.x), lagged.map((p) => p.y))).toBeCloseTo(1);
    // Zonder seizoen blijft van twee zuivere seizoensreeksen niets over.
    expect(pairs(x, x, 0, true).every((p) => Math.abs(p.x) < 1e-9)).toBe(true);
    expect([strength(0.1), strength(-0.3), strength(0.5), strength(-0.9)]).toEqual(['none', 'weak', 'moderate', 'strong']);
  });
});
