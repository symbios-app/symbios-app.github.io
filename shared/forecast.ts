// Eenvoudige, uitlegbare voorspellingen op maandreeksen, altijd met een betrouwbaarheidsinterval en
// met de fout op achtergehouden data. Geen AI.
import { monthIndex, nextMonth, type Month } from './monthly';

export type ForecastMethod = 'seasonalTrend' | 'holtWinters' | 'movingAverage' | 'linear';
export type Level = 80 | 95;
export type ForecastPoint = { month: string; value: number; low: number; high: number };
export type Forecast = {
  method: ForecastMethod;
  points: ForecastPoint[];
  /** Gemiddelde absolute fout op de laatste maanden, die bij het schatten zijn weggelaten. */
  backtest: { months: number; mae: number } | null;
};
export type ForecastProblem = 'tooShort' | 'tooManyGaps';

const Z: Record<Level, number> = { 80: 1.2816, 95: 1.96 };
const SEASON = 12;

export const MIN_MONTHS: Record<ForecastMethod, number> = { seasonalTrend: 24, holtWinters: 36, movingAverage: 12, linear: 12 };

const average = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;

/** Kleinste kwadraten: y = a + b·x. */
export function regression(x: number[], y: number[]) {
  const mx = average(x);
  const my = average(y);
  let sxy = 0;
  let sxx = 0;
  for (let i = 0; i < x.length; i++) {
    sxy += (x[i] - mx) * (y[i] - my);
    sxx += (x[i] - mx) ** 2;
  }
  const slope = sxx ? sxy / sxx : 0;
  return { intercept: my - slope * mx, slope, meanX: mx, sxx };
}

/** Trend plus een vast seizoenseffect per kalendermaand. */
export function decompose(series: Month[]) {
  const known = series.map((m, i) => ({ ...m, i })).filter((m): m is { month: string; value: number; i: number } => m.value !== null);
  let season = Array<number>(SEASON).fill(0);
  let fit = regression(known.map((m) => m.i), known.map((m) => m.value));
  // Twee rondes: trend en seizoen beïnvloeden elkaar, vooral bij korte reeksen.
  for (let round = 0; round < 3; round++) {
    const sums = Array.from({ length: SEASON }, () => [] as number[]);
    for (const m of known) sums[monthIndex(m.month)].push(m.value - (fit.intercept + fit.slope * m.i));
    const raw = sums.map((v) => (v.length ? average(v) : 0));
    const centre = average(raw);
    season = raw.map((v) => v - centre);
    fit = regression(known.map((m) => m.i), known.map((m) => m.value - season[monthIndex(m.month)]));
  }
  const fitted = (month: string, i: number) => fit.intercept + fit.slope * i + season[monthIndex(month)];
  return { ...fit, season, fitted, residuals: known.map((m) => m.value - fitted(m.month, m.i)), n: known.length };
}

const spread = (residuals: number[], used: number) =>
  Math.sqrt(residuals.reduce((a, r) => a + r * r, 0) / Math.max(1, residuals.length - used));

type Core = { value: number; sd: number }[];

function seasonalTrend(series: Month[], horizon: number): Core {
  const model = decompose(series);
  const sd = spread(model.residuals, 13);
  return Array.from({ length: horizon }, (_, h) => {
    const i = series.length + h;
    const month = nextMonth(series.at(-1)!.month, h + 1);
    // Hoe verder buiten de gemeten periode, hoe onzekerder de trend.
    const widen = Math.sqrt(1 + 1 / model.n + (model.sxx ? (i - model.meanX) ** 2 / model.sxx : 0));
    return { value: model.fitted(month, i), sd: sd * widen };
  });
}

function linear(series: Month[], horizon: number): Core {
  const x: number[] = [];
  const y: number[] = [];
  series.forEach((m, i) => { if (m.value !== null) { x.push(i); y.push(m.value); } });
  const fit = regression(x, y);
  const sd = spread(y.map((v, k) => v - (fit.intercept + fit.slope * x[k])), 2);
  return Array.from({ length: horizon }, (_, h) => {
    const i = series.length + h;
    return { value: fit.intercept + fit.slope * i, sd: sd * Math.sqrt(1 + 1 / x.length + (fit.sxx ? (i - fit.meanX) ** 2 / fit.sxx : 0)) };
  });
}

/** Het gemiddelde van de laatste 12 maanden, vooruit doorgetrokken. */
function movingAverage(series: Month[], horizon: number): Core {
  const values = series.flatMap((m) => (m.value === null ? [] : [m.value]));
  const window = 12;
  const level = average(values.slice(-window));
  const errors = values.slice(window).map((v, i) => v - average(values.slice(i, i + window)));
  const sd = errors.length ? spread(errors, 1) : spread(values.map((v) => v - level), 1);
  return Array.from({ length: horizon }, (_, h) => ({ value: level, sd: sd * Math.sqrt(1 + h / window) }));
}

/** Gaten opvullen met trend + seizoen, omdat Holt-Winters een aaneengesloten reeks nodig heeft. */
function filled(series: Month[]) {
  const model = decompose(series);
  return series.map((m, i) => m.value ?? model.fitted(m.month, i));
}

function smooth(values: number[], alpha: number, beta: number, gamma: number) {
  const first = average(values.slice(0, SEASON));
  const second = average(values.slice(SEASON, 2 * SEASON));
  let level = first;
  let trend = (second - first) / SEASON;
  const season = values.slice(0, SEASON).map((v) => v - first);
  const errors: number[] = [];
  for (let i = SEASON; i < values.length; i++) {
    const s = season[i % SEASON];
    const error = values[i] - (level + trend + s);
    errors.push(error);
    const previous = level;
    level = alpha * (values[i] - s) + (1 - alpha) * (level + trend);
    trend = beta * (level - previous) + (1 - beta) * trend;
    season[i % SEASON] = gamma * (values[i] - level) + (1 - gamma) * s;
  }
  return { level, trend, season, errors, sse: errors.reduce((a, e) => a + e * e, 0), n: values.length };
}

/** Additief Holt-Winters; de gewichten worden gekozen op de kleinste fout in het verleden. */
function holtWinters(series: Month[], horizon: number): Core {
  const values = filled(series);
  let best = smooth(values, 0.2, 0, 0.2);
  let weights = [0.2, 0, 0.2];
  for (const a of [0.05, 0.1, 0.2, 0.3, 0.5, 0.7]) {
    for (const b of [0, 0.01, 0.05, 0.1]) {
      for (const g of [0.05, 0.1, 0.2, 0.4]) {
        const run = smooth(values, a, b, g);
        if (run.sse < best.sse) { best = run; weights = [a, b, g]; }
      }
    }
  }
  const sd = spread(best.errors, 3);
  const [alpha, beta] = weights;
  let variance = 1;
  return Array.from({ length: horizon }, (_, h) => {
    if (h > 0) variance += (alpha * (1 + h * beta)) ** 2;
    return { value: best.level + (h + 1) * best.trend + best.season[(best.n + h) % SEASON], sd: sd * Math.sqrt(variance) };
  });
}

const METHODS: Record<ForecastMethod, (series: Month[], horizon: number) => Core> = { seasonalTrend, holtWinters, movingAverage, linear };

export function problemWith(series: Month[], method: ForecastMethod): ForecastProblem | null {
  const known = series.filter((m) => m.value !== null).length;
  if (known < MIN_MONTHS[method]) return 'tooShort';
  return known < series.length * 0.7 ? 'tooManyGaps' : null;
}

export function forecast(series: Month[], method: ForecastMethod, horizon: number, level: Level, floor?: number): Forecast | ForecastProblem {
  const problem = problemWith(series, method);
  if (problem) return problem;
  const clamp = (v: number) => (floor === undefined ? v : Math.max(floor, v));
  const points = METHODS[method](series, horizon).map(({ value, sd }, h) => ({
    month: nextMonth(series.at(-1)!.month, h + 1),
    value: clamp(value),
    low: clamp(value - Z[level] * sd),
    high: clamp(value + Z[level] * sd),
  }));

  // Achterwaartse toets: de laatste maanden weglaten, voorspellen en vergelijken.
  let backtest: Forecast['backtest'] = null;
  for (const months of [12, 6, 3]) {
    const train = series.slice(0, -months);
    if (!train.length || train.at(-1)!.value === null || problemWith(train, method)) continue;
    const predicted = METHODS[method](train, months);
    const errors = series.slice(-months).flatMap((m, i) => (m.value === null ? [] : [Math.abs(m.value - clamp(predicted[i].value))]));
    if (errors.length) backtest = { months: errors.length, mae: average(errors) };
    break;
  }
  return { method, points, backtest };
}
