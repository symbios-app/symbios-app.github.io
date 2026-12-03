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
    expect(result.evaluation!.overall).toBeLessThan(0.8);
    expect(result.points.map((p) => p.error)).toEqual(result.evaluation!.mae.slice(0, 12));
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

describe('nauwkeurig voorspellen', () => {
  /** Vaste pseudo-toevalsgetallen (normaal verdeeld), zodat de toets elke keer hetzelfde doet. */
  const noise = (seed: number) => {
    let state = seed;
    const uniform = () => ((state = (state * 1664525 + 1013904223) % 4294967296) + 0.5) / 4294967296;
    return () => Math.sqrt(-2 * Math.log(uniform())) * Math.cos(2 * Math.PI * uniform());
  };
  /** Seizoen plus een afwijking met geheugen, zoals grondwater (phi hoog) of neerslag (phi 0). */
  const memory = (n: number, phi: number, seed: number): Month[] => {
    const next = noise(seed);
    let anomaly = 0;
    return Array.from({ length: n }, (_, i) => {
      anomaly = phi * anomaly + Math.sqrt(1 - phi * phi) * next();
      return { month: nextMonth('2016-01', i), value: 10 + 3 * Math.sin((2 * Math.PI * i) / 12) + anomaly };
    });
  };
  const usual = (series: Month[], month: string) => {
    const same = series.filter((m) => m.month.slice(5) === month.slice(5) && m.value !== null).map((m) => m.value!);
    return same.reduce((a, b) => a + b, 0) / same.length;
  };

  it('laat een afwijking van de laatste maand doorwerken en uitdoven', () => {
    const series = memory(96, 0.8, 1);
    const last = series.at(-1)!;
    series[series.length - 1] = { ...last, value: usual(series, last.month) + 3 };
    const result = forecast(series, 'seasonalAnomaly', 12, 80) as Forecast;
    const first = result.points[0].value - usual(series, result.points[0].month);
    const later = result.points[11].value - usual(series, result.points[11].month);
    expect(first).toBeGreaterThan(1);
    expect(Math.abs(later)).toBeLessThan(first / 3);
  });

  it('automatisch is beter dan het maandgemiddelde bij geheugen, en zegt eerlijk dat ruis niet te voorspellen is', () => {
    // Vier jaar toets is bij een traag geheugen grillig; daarom over acht reeksen.
    const runs = [2, 3, 4, 5, 6, 7, 8, 9].map((seed) => forecast(memory(120, 0.95, seed), 'auto', 12, 80) as Forecast);
    expect(runs.every((r) => r.evaluation!.origins === 48)).toBe(true);
    expect(runs.every((r) => r.evaluation!.mae[0]! < 0.7 * r.evaluation!.mae[11]!)).toBe(true);
    expect(runs.reduce((a, r) => a + r.evaluation!.skill!, 0) / runs.length).toBeGreaterThan(0.15);
    const rain = forecast(memory(120, 0, 3), 'auto', 12, 80) as Forecast;
    expect(Math.abs(rain.evaluation!.skill!)).toBeLessThan(0.1);
    expect(rain.weights!.seasonalAnomaly).toBeGreaterThan(0.9);
  });

  it('de band en de gemelde fout kloppen bij nieuwe metingen', { timeout: 30_000 }, () => {
    const inside = { 80: 0, 95: 0 };
    let total = 0;
    let claimed = 0;
    let actual = 0;
    for (let seed = 10; seed < 40; seed++) {
      const series = memory(108, 0.6, seed);
      const train = series.slice(0, 96);
      for (const level of [80, 95] as const) {
        const result = forecast(train, 'auto', 12, level) as Forecast;
        result.points.forEach((p, i) => { inside[level] += Number(series[96 + i].value! >= p.low && series[96 + i].value! <= p.high); });
        if (level === 80) {
          claimed += result.evaluation!.overall;
          actual += result.points.reduce((a, p, i) => a + Math.abs(p.value - series[96 + i].value!), 0) / 12;
        }
      }
      total += 12;
    }
    expect(inside[80] / total).toBeGreaterThan(0.7);
    expect(inside[80] / total).toBeLessThan(0.92);
    expect(inside[95] / total).toBeGreaterThan(0.88);
    expect(actual / claimed).toBeGreaterThan(0.6);
    expect(actual / claimed).toBeLessThan(1.5);
  });

  it('een maand die elk jaar nul is (geen neerslagtekort in de winter) blijft nul, zonder band', () => {
    const next = noise(5);
    const deficit = Array.from({ length: 72 }, (_, i) => {
      const month = nextMonth('2018-01', i);
      const summer = Number(month.slice(5)) >= 4 && Number(month.slice(5)) <= 9;
      return { month, value: summer ? Math.max(0, 60 + 30 * next()) : 0 };
    });
    const result = forecast(deficit, 'seasonalAnomaly', 12, 95, 0) as Forecast;
    const winter = result.points.filter((p) => ['01', '02', '03', '10', '11', '12'].includes(p.month.slice(5)));
    expect(winter.length).toBe(6);
    expect(winter.every((p) => p.value === 0 && p.low === 0 && p.high === 0)).toBe(true);
  });

  it('automatisch heeft twee jaar nodig en gebruikt bij weinig data alleen seizoen en nawerking', () => {
    expect(forecast(make(MIN_MONTHS.auto - 1), 'auto', 6, 80)).toBe('tooShort');
    const short = forecast(make(30), 'auto', 6, 80) as Forecast;
    expect(short.weights).toEqual({ seasonalAnomaly: 1 });
    expect(short.evaluation!.origins).toBe(6);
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
