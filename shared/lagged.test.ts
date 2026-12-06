import { describe, expect, it } from 'vitest';
import { addDays } from './dates';
import { anomalies, fitLag, searchLags, type Dated } from './lagged';

/** Vaste ruis (geen Math.random: dezelfde uitkomst bij elke run). */
function noise(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647) - 0.5;
}
const START = '2016-01-01';
const series = (values: number[]): Dated[] => values.map((value, i) => ({ observed_at: addDays(START, i), value }));
const DAYS = 8 * 365;
const season = (i: number) => 10 * Math.sin((2 * Math.PI * i) / 365.2425);
const sd = (values: number[]) => {
  const ok = values.filter((v) => !Number.isNaN(v));
  const m = ok.reduce((a, b) => a + b, 0) / ok.length;
  return Math.sqrt(ok.reduce((a, b) => a + (b - m) ** 2, 0) / ok.length);
};

describe('vensters zonder seizoen', () => {
  it('haalt het seizoen weg en houdt de eigen afwijking over', () => {
    const r = noise(7);
    const raw = Array.from({ length: DAYS }, (_, i) => season(i) + r());
    const a = anomalies(series(raw), [], 7, 'mean')!;
    expect(sd(raw)).toBeGreaterThan(6);
    expect(sd([...a.anomaly])).toBeLessThan(0.5);
    // De eerste zes dagen hebben geen heel venster.
    expect(Number.isNaN(a.anomaly[5])).toBe(true);
    expect(a.last).toBe(DAYS - 1);
  });

  it('laat de verwachting doorlopen na de metingen, en kent het gewone niveau ook daar', () => {
    const raw = Array.from({ length: DAYS }, (_, i) => season(i));
    const ahead = series(Array.from({ length: DAYS + 7 }, (_, i) => season(i) + 5)).slice(DAYS);
    const a = anomalies(series(raw), ahead, 7, 'mean')!;
    expect(a.anomaly.length).toBe(DAYS + 7);
    expect(a.anomaly[DAYS + 6]).toBeCloseTo(5, 0);
    expect(a.last).toBe(DAYS - 1);
    expect(Number.isNaN(a.normalAt(DAYS + 40))).toBe(false);
  });

  it('een venster met te weinig dagen telt niet; met de hand gemeten volstaat één meting', () => {
    const sparse = series(Array.from({ length: DAYS }, (_, i) => season(i))).filter((_, i) => i % 10 === 0);
    expect(Number.isNaN(anomalies(sparse, [], 7, 'mean')!.anomaly[20])).toBe(true);
    expect(Number.isNaN(anomalies(sparse, [], 7, 'mean', true)!.anomaly[20])).toBe(false);
  });
});

describe('verbanden met vertraging', () => {
  // De oorzaak is ruis; het gevolg volgt de oorzaak van twee weken eerder (met seizoen en eigen ruis).
  const r = noise(11);
  const cause = Array.from({ length: DAYS }, () => r() * 4);
  const own = noise(3);
  const effect = cause.map((_, i) => season(i) + (i >= 14 ? 2 * cause[i - 14] : 0) + own());
  const x = anomalies(series(cause), [], 7, 'mean')!;
  const y = anomalies(series(effect), [], 7, 'mean')!;

  it('vindt de vertraging die in de gegevens zit', () => {
    const { found, against } = searchLags(y, x, 7, 1);
    expect(found[0].lag).toBe(14);
    expect(found[0].b).toBeGreaterThan(1);
    expect(found[0].n).toBeGreaterThan(300);
    expect(against).toBe(false);
  });

  it('meldt een verband dat de andere kant op wijst, en telt het niet mee', () => {
    const { found, against } = searchLags(y, x, 7, -1);
    expect(found).toHaveLength(0);
    expect(against).toBe(true);
  });

  it('ziet geen verband waar er geen is (zoals neerslag en grondwater waar water wegzakt)', () => {
    const other = noise(99);
    const loose = anomalies(series(Array.from({ length: DAYS }, (_, i) => season(i) + other())), [], 7, 'mean')!;
    expect(searchLags(loose, x, 7, 1).found).toHaveLength(0);
  });

  it('rekent niet met te weinig paren', () => {
    const short = anomalies(series(effect.slice(0, 120)), [], 7, 'mean')!;
    expect(fitLag(short, x, 7, 14)).toBeNull();
  });
});
