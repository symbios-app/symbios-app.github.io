// Ongebruikelijke waarden en verbanden tussen twee maandreeksen.
import { monthIndex, nextMonth, type Month } from './monthly';

export function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** De gebruikelijke waarde per kalendermaand (mediaan), of null als die maand te weinig voorkomt. */
export function seasonalNorm(series: Month[]) {
  return Array.from({ length: 12 }, (_, i) => {
    const values = series.flatMap((m) => (monthIndex(m.month) === i && m.value !== null ? [m.value] : []));
    return values.length >= 3 ? median(values) : null;
  });
}

export type Anomaly = { month: string; value: number; normal: number; score: number };

/** Ongebruikelijke maanden: vanaf 2 keer de gewone schommeling. */
export const ANOMALY_THRESHOLD = 2;

/**
 * Hoe bijzonder een maand is, in gewone woorden: |z| ≥ 3 extreem, ≥ 2 zeer ongewoon, daaronder ongewoon. Met de drempel
 * van 2 staan in de tabel alleen zeer ongewone en extreme maanden.
 */
export function unusualness(score: number): 'unusual' | 'very' | 'extreme' {
  const size = Math.abs(score);
  return size >= 3 ? 'extreme' : size >= 2 ? 'very' : 'unusual';
}

/**
 * Robuuste z-score van het verschil met de gebruikelijke waarde voor die maand: mediaan en mediane
 * absolute afwijking, zodat de uitschieters zelf de maatstaf niet oprekken.
 */
export function anomalies(series: Month[], threshold = ANOMALY_THRESHOLD): Anomaly[] {
  const norm = seasonalNorm(series);
  const residuals = series.flatMap((m) => {
    const normal = norm[monthIndex(m.month)];
    return m.value === null || normal === null ? [] : [{ month: m.month, value: m.value, normal, d: m.value - normal }];
  });
  if (residuals.length < 24) return [];
  const centre = median(residuals.map((r) => r.d));
  const mad = median(residuals.map((r) => Math.abs(r.d - centre)));
  if (!mad) return [];
  return residuals
    .map(({ d, ...r }) => ({ ...r, score: (0.6745 * (d - centre)) / mad }))
    .filter((r) => Math.abs(r.score) >= threshold);
}

export type Pair = { month: string; x: number; y: number };

/**
 * Koppelt x in maand m aan y in maand m + `lag` (x gaat vooraf). Met `deseason` worden beide reeksen eerst
 * ontdaan van het seizoen; anders lijkt alles wat 's zomers piekt met elkaar samen te hangen.
 */
export function pairs(x: Month[], y: Month[], lag: number, deseason: boolean): Pair[] {
  const prepare = (series: Month[]) => {
    const norm = deseason ? seasonalNorm(series) : null;
    return new Map(series.flatMap((m): [string, number][] => {
      if (m.value === null) return [];
      if (!norm) return [[m.month, m.value]];
      const normal = norm[monthIndex(m.month)];
      return normal === null ? [] : [[m.month, m.value - normal]];
    }));
  };
  const second = prepare(y);
  return [...prepare(x)].flatMap(([month, value]) => {
    const other = second.get(nextMonth(month, lag));
    return other === undefined ? [] : [{ month, x: value, y: other }];
  });
}

export function pearson(x: number[], y: number[]) {
  const n = x.length;
  if (n < 3) return null;
  const mx = x.reduce((a, b) => a + b, 0) / n;
  const my = y.reduce((a, b) => a + b, 0) / n;
  let xy = 0, xx = 0, yy = 0;
  for (let i = 0; i < n; i++) {
    xy += (x[i] - mx) * (y[i] - my);
    xx += (x[i] - mx) ** 2;
    yy += (y[i] - my) ** 2;
  }
  return xx && yy ? xy / Math.sqrt(xx * yy) : null;
}

/** Rangnummers, gelijke waarden krijgen het gemiddelde rangnummer. */
export function ranks(values: number[]) {
  const order = values.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]);
  const out = Array<number>(values.length);
  for (let i = 0; i < order.length;) {
    let j = i;
    while (j + 1 < order.length && order[j + 1][0] === order[i][0]) j++;
    for (let k = i; k <= j; k++) out[order[k][1]] = (i + j) / 2 + 1;
    i = j + 1;
  }
  return out;
}

export const spearman = (x: number[], y: number[]) => pearson(ranks(x), ranks(y));

export type Strength = 'none' | 'weak' | 'moderate' | 'strong';
export const strength = (r: number): Strength => (Math.abs(r) < 0.2 ? 'none' : Math.abs(r) < 0.4 ? 'weak' : Math.abs(r) < 0.7 ? 'moderate' : 'strong');
