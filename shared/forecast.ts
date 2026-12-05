// Voorspellingen op maandreeksen, uitlegbaar en zonder AI. Elke methode wordt op de eigen meetreeks getoetst:
// op tot 48 eerdere momenten vooruit voorspellen en vergelijken met wat er daarna gemeten is. Die toets bepaalt
// hoe breed de band is en, bij 'automatisch', hoe zwaar elke methode meetelt. De vergelijking op echte reeksen
// staat in docs/decisions/008-voorspellen.md.
import { monthIndex, nextMonth, type Month } from './monthly';

export type ForecastMethod = 'auto' | 'seasonalAnomaly' | 'seasonalTrend' | 'holtWinters' | 'movingAverage' | 'linear';
export type Model = Exclude<ForecastMethod, 'auto'>;
export type Level = 80 | 95;
export type ForecastPoint = {
  month: string;
  value: number;
  low: number;
  high: number;
  /** Gemiddelde absolute fout bij de toets, even ver vooruit; null als dat niet te toetsen was. */
  error: number | null;
};
export type Evaluation = {
  /** Op zoveel eerdere momenten is vooruit voorspeld. */
  origins: number;
  /** Gemiddelde absolute fout per stap vooruit (0 = de volgende maand). */
  mae: (number | null)[];
  /** Gemiddelde absolute fout over alle getoetste stappen. */
  overall: number;
  /** Hoeveel kleiner de fout is dan die van het gemiddelde van de kalendermaand (0,2 = 20% kleiner; negatief = groter). */
  skill: number | null;
};
export type Forecast = {
  method: ForecastMethod;
  points: ForecastPoint[];
  evaluation: Evaluation | null;
  /** Bij 'auto': het gemiddelde aandeel van elke methode in de voorspelling. */
  weights: Partial<Record<Model, number>> | null;
};
export type ForecastProblem = 'tooShort' | 'tooManyGaps';

const Z: Record<Level, number> = { 80: 1.2816, 95: 1.96 };
const SEASON = 12;
/** Zoveel eerdere momenten worden hoogstens getoetst. */
const ORIGINS = 48;
/** Zoveel toetsmomenten zijn minstens nodig om methoden te wegen. */
const WEIGH_FROM = 12;
/** Een andere methode dan de basis telt pas mee bij zoveel van diens kwadratische fout (zie weigh). */
const CLEARLY_BETTER = 0.75;
/** De spreiding per kalendermaand krimpt naar de gezamenlijke spreiding, alsof die zoveel jaren extra telt. */
const SHRINK = 4;

export const MIN_MONTHS: Record<ForecastMethod, number> = { auto: 24, seasonalAnomaly: 24, seasonalTrend: 24, holtWinters: 36, movingAverage: 12, linear: 12 };
/** Wat 'automatisch' combineert, de basis eerst: op echte reeksen de nauwkeurigste methoden (zie 008-voorspellen.md). */
export const CANDIDATES: Model[] = ['seasonalAnomaly', 'seasonalTrend', 'holtWinters'];

const average = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
const knownCount = (series: Month[]) => series.reduce((n, m) => n + (m.value === null ? 0 : 1), 0);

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
  // Een paar rondes: trend en seizoen beïnvloeden elkaar, vooral bij korte reeksen.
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
const monthAhead = (series: Month[], h: number) => nextMonth(series.at(-1)!.month, h + 1);

/**
 * Seizoen (eventueel met trend) plus nawerking: een afwijking van het gewone niveau werkt nog een tijd door
 * en dooft dan uit (AR(1) op de gestandaardiseerde afwijkingen). Grondwater en bodemvocht hebben een lang
 * geheugen, neerslag vrijwel geen; de reeks bepaalt zelf hoe sterk de nawerking is.
 */
function persistent(series: Month[], horizon: number, trend: boolean): Core {
  const known = series.flatMap((m, i) => (m.value === null ? [] : [{ i, k: monthIndex(m.month), v: m.value }]));
  let fitted: (k: number, i: number) => number;
  let trendVariance: (i: number) => number = () => 0;
  if (trend) {
    const model = decompose(series);
    fitted = (k, i) => model.intercept + model.slope * i + model.season[k];
    trendVariance = (i) => (model.sxx ? 1 / model.n + (i - model.meanX) ** 2 / model.sxx : 0);
  } else {
    const groups = Array.from({ length: SEASON }, () => [] as number[]);
    for (const p of known) groups[p.k].push(p.v);
    const overall = average(known.map((p) => p.v));
    const mean = groups.map((g) => (g.length ? average(g) : overall));
    fitted = (k) => mean[k];
  }

  // Spreiding per kalendermaand (in de winter is temperatuur grilliger, in de zomer bodemvocht).
  const residual = known.map((p) => p.v - fitted(p.k, p.i));
  const byMonth = Array.from({ length: SEASON }, () => [] as number[]);
  known.forEach((p, j) => byMonth[p.k].push(residual[j]));
  const pooled = spread(residual, trend ? SEASON + 1 : SEASON);
  const sd = byMonth.map((r) => {
    const ss = r.reduce((a, x) => a + x * x, 0);
    // Elk jaar precies hetzelfde (geen neerslagtekort in de winter): dan is er niets onzeker.
    if (r.length >= 3 && ss < 1e-12) return 0;
    return Math.sqrt((ss + SHRINK * pooled ** 2) / (Math.max(0, r.length - 1) + SHRINK));
  });
  const z = new Map(known.map((p, j) => [p.i, sd[p.k] ? residual[j] / sd[p.k] : 0]));

  // Nawerking: de correlatie tussen opeenvolgende maanden.
  let xy = 0;
  let xx = 0;
  let yy = 0;
  for (const [i, now] of z) {
    const before = z.get(i - 1);
    if (before === undefined) continue;
    xy += now * before;
    xx += before * before;
    yy += now * now;
  }
  const phi = xx && yy ? Math.max(0, Math.min(0.97, xy / Math.sqrt(xx * yy))) : 0;
  const last = known.at(-1)!;
  const zLast = z.get(last.i)!;
  const count = byMonth.map((r) => r.length);
  return Array.from({ length: horizon }, (_, h) => {
    const i = series.length + h;
    const k = monthIndex(monthAhead(series, h));
    const carry = phi ** (i - last.i);
    return {
      value: fitted(k, i) + sd[k] * carry * zLast,
      sd: sd[k] * Math.sqrt(1 - carry * carry + 1 / Math.max(1, count[k]) + trendVariance(i)),
    };
  });
}

const seasonalAnomaly = (series: Month[], horizon: number) => persistent(series, horizon, false);
const seasonalTrend = (series: Month[], horizon: number) => persistent(series, horizon, true);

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

function smooth(values: number[], alpha: number, beta: number, gamma: number, damp: number) {
  // Start uit de eerste twee jaar: rustiger dan één jaar.
  const first = average(values.slice(0, SEASON));
  const second = average(values.slice(SEASON, 2 * SEASON));
  let level = first;
  let trend = (second - first) / SEASON;
  const season = Array.from({ length: SEASON }, (_, k) => (values[k] - first + values[k + SEASON] - second) / 2);
  let sse = 0;
  let n = 0;
  for (let i = SEASON; i < values.length; i++) {
    const s = season[i % SEASON];
    const error = values[i] - (level + damp * trend + s);
    sse += error * error;
    n++;
    const previous = level;
    level = alpha * (values[i] - s) + (1 - alpha) * (level + damp * trend);
    trend = beta * (level - previous) + (1 - beta) * damp * trend;
    season[i % SEASON] = gamma * (values[i] - level) + (1 - gamma) * s;
  }
  return { level, trend, season, sse, n, length: values.length };
}

/** Additief Holt-Winters met gedempte trend; de gewichten worden gekozen op de kleinste fout in het verleden. */
function holtWinters(series: Month[], horizon: number): Core {
  const values = filled(series);
  let best = smooth(values, 0.2, 0, 0.15, 0.9);
  let weights = [0.2, 0, 0.15, 0.9];
  for (const a of [0.05, 0.1, 0.2, 0.35, 0.5, 0.7]) {
    for (const b of [0, 0.03, 0.1]) {
      for (const g of [0.05, 0.15, 0.3]) {
        for (const d of [0.8, 0.9, 0.98]) {
          const run = smooth(values, a, b, g, d);
          if (run.sse < best.sse) { best = run; weights = [a, b, g, d]; }
        }
      }
    }
  }
  const sd = Math.sqrt(best.sse / Math.max(1, best.n - 4));
  const [alpha, beta, , damp] = weights;
  let variance = 1;
  let reach = 0;
  return Array.from({ length: horizon }, (_, h) => {
    if (h > 0) variance += (alpha * (1 + beta * reach)) ** 2;
    reach += damp ** (h + 1);
    return { value: best.level + reach * best.trend + best.season[(best.length + h) % SEASON], sd: sd * Math.sqrt(variance) };
  });
}

const CORES: Record<Model, (series: Month[], horizon: number) => Core> = { seasonalAnomaly, seasonalTrend, holtWinters, movingAverage, linear };

/** Zoveel eerdere maanden met een deel en een hele waarde zijn minstens nodig om de lopende maand te schatten. */
const NOWCAST_FROM = 12;

/**
 * Per kalendermaand gemiddelde en spreiding (gekrompen naar de gezamenlijke), alleen uit de maanden in `use`, en
 * daarmee de afwijking van elke waarde in spreidingen.
 */
function standardise(values: (number | null)[], months: string[], use: boolean[]) {
  const groups = Array.from({ length: SEASON }, () => [] as number[]);
  values.forEach((v, i) => { if (v !== null && use[i]) groups[monthIndex(months[i])].push(v); });
  const all = groups.flat();
  const overall = all.length ? average(all) : 0;
  const mean = groups.map((g) => (g.length ? average(g) : overall));
  const residual = groups.flatMap((g, k) => g.map((v) => v - mean[k]));
  const pooled = spread(residual, SEASON);
  const sd = groups.map((g, k) => {
    const ss = g.reduce((a, v) => a + (v - mean[k]) ** 2, 0);
    if (g.length >= 3 && ss < 1e-12) return 0;
    return Math.sqrt((ss + SHRINK * pooled ** 2) / (Math.max(0, g.length - 1) + SHRINK));
  });
  const z = values.map((v, i) => {
    if (v === null) return null;
    const k = monthIndex(months[i]);
    return sd[k] ? (v - mean[k]) / sd[k] : 0;
  });
  return { mean, sd, z };
}

type Now = { value: number; sd: number; carry: number };

/**
 * De lopende maand schatten uit de dagen die er al van gemeten zijn: hoe die dagen afwijken van dezelfde dagen in
 * eerdere jaren, en hoe de vorige maand afweek. Hoe zwaar elk telt volgt uit de reeks zelf (kleinste kwadraten op
 * de eerdere maanden): bij temperatuur zegt een halve maand veel, bij neerslag minder.
 */
export function nowcast(series: Month[], partial: (number | null)[]): Now | null {
  const o = series.length;
  if (partial[o] == null) return null;
  const months = [...series.map((m) => m.month), monthAhead(series, 0)];
  const values = [...series.map((m) => m.value), null];
  // Beide over dezelfde eerdere maanden, anders scheeft een trend de vergelijking (en de lopende maand telt niet mee).
  const both = months.map((_, i) => i < o && values[i] !== null && partial[i] != null);
  const full = standardise(values, months, both);
  const part = standardise(partial.slice(0, o + 1), months, both);
  const zPart = part.z[o]!;
  const zLast = full.z[o - 1] ?? null;
  // Met de vorige maand erbij als die er is, anders alleen het deel van de maand.
  const rows: [number, number, number][] = [];
  for (let i = 1; i < o; i++) {
    const y = full.z[i];
    const p = part.z[i];
    const before = full.z[i - 1];
    if (y === null || p === null || (zLast !== null && before === null)) continue;
    rows.push([y, p, zLast === null ? 0 : before!]);
  }
  if (rows.length < NOWCAST_FROM) return null;
  let spp = 0; let spb = 0; let sbb = 0; let syp = 0; let syb = 0;
  for (const [y, p, b] of rows) { spp += p * p; spb += p * b; sbb += b * b; syp += y * p; syb += y * b; }
  const det = spp * sbb - spb * spb;
  const [bp, bb] = zLast !== null && det > 1e-9 ? [(syp * sbb - syb * spb) / det, (syb * spp - syp * spb) / det] : [spp ? syp / spp : 0, 0];
  const used = zLast !== null ? 2 : 1;
  const ssr = rows.reduce((a, [y, p, b]) => a + (y - bp * p - bb * b) ** 2, 0);
  const sigma = Math.sqrt(ssr / Math.max(1, rows.length - used));
  // Nawerking van de maand op de maanden erna: de correlatie tussen opeenvolgende maanden.
  let xy = 0; let xx = 0; let yy = 0;
  for (let i = 1; i < o; i++) {
    const [a, b] = [full.z[i - 1], full.z[i]];
    if (a === null || b === null) continue;
    xy += a * b; xx += a * a; yy += b * b;
  }
  const k = monthIndex(months[o]);
  return {
    value: full.mean[k] + full.sd[k] * (bp * zPart + bb * (zLast ?? 0)),
    sd: full.sd[k] * sigma * Math.sqrt(1 + used / rows.length),
    carry: xx && yy ? Math.max(0, Math.min(0.97, xy / Math.sqrt(xx * yy))) : 0,
  };
}

/**
 * Een methode, met de lopende maand erbij als daarvan al dagen bekend zijn (`partial`, zie partialMonths): die maand
 * komt uit nowcast, en de methode rekent verder vanaf die schatting. Haar onzekerheid werkt door zolang de reeks
 * een geheugen heeft.
 */
function predict(model: Model, series: Month[], horizon: number, partial?: (number | null)[] | null, ahead?: (number | null)[] | null): Core {
  const measured = partial ? nowcast(series, partial) : null;
  const expected = ahead ? nowcast(series, ahead) : null;
  // Met de weersverwachting: de schatting daaruit, maar de onzekerheid tussen die met en zonder de verwachte dagen in
  // (een verwachting is geen meting; zo viel bij de toets weer ±80% binnen de 80%-band).
  const now = expected
    ? { ...expected, sd: (expected.sd + (measured?.sd ?? CORES[model](series, 1)[0].sd)) / 2 }
    : measured;
  if (!now) return CORES[model](series, horizon);
  const first = { value: now.value, sd: now.sd };
  if (horizon <= 1) return [first].slice(0, horizon);
  const rest = CORES[model]([...series, { month: monthAhead(series, 0), value: now.value }], horizon - 1);
  return [first, ...rest.map((p, h) => ({ value: p.value, sd: Math.hypot(p.sd, now.sd * now.carry ** (h + 1)) }))];
}

/** Het gemiddelde van elke kalendermaand: de maatstaf waartegen een voorspelling iets moet toevoegen. */
function climatology(series: Month[], horizon: number) {
  const groups = Array.from({ length: SEASON }, () => [] as number[]);
  for (const m of series) if (m.value !== null) groups[monthIndex(m.month)].push(m.value);
  const overall = average(groups.flat());
  return Array.from({ length: horizon }, (_, h) => {
    const g = groups[monthIndex(monthAhead(series, h))];
    return g.length ? average(g) : overall;
  });
}

export function problemWith(series: Month[], method: ForecastMethod): ForecastProblem | null {
  const known = knownCount(series);
  if (known < MIN_MONTHS[method]) return 'tooShort';
  return known < series.length * 0.7 ? 'tooManyGaps' : null;
}

/** Toetsmomenten: de laatste (hoogstens 48) momenten waarop er al genoeg metingen waren voor alle methoden. */
function originsFor(series: Month[], need: number) {
  const out: number[] = [];
  let known = 0;
  for (let o = 1; o < series.length; o++) {
    if (series[o - 1].value !== null) known++;
    if (known >= need) out.push(o);
  }
  return out.slice(-ORIGINS);
}

type Trial = { value: number; sd: number; truth: number | null }[];

/**
 * Op elk toetsmoment met alleen de gegevens tot dan vooruit voorspellen. Getoetst wordt alleen tegen echte
 * metingen (`measured`), niet tegen berekende maanden.
 */
function trials(series: Month[], model: Model, origins: number[], horizon: number, clamp: (v: number) => number, options: ForecastOptions): Trial[] {
  const { measured, partial } = options;
  return origins.map((o) => {
    const train = series.slice(0, o);
    return predict(model, train, Math.min(horizon, series.length - o), partial?.slice(0, o + 1))
      .map(({ value, sd }, h) => ({ value: clamp(value), sd, truth: measured && !measured[o + h] ? null : series[o + h].value }));
  });
}

/**
 * Gewichten per stap vooruit, omgekeerd evenredig met de gemiddelde kwadratische fout (over de stap en zijn
 * buren, voor rust). Een andere methode dan de basis telt alleen mee als haar kwadratische fout minstens 25%
 * kleiner was: op echte reeksen is een toets over een paar jaar te grillig om kleine verschillen te vertrouwen.
 * `skip` laat één toetsmoment weg, zodat de toets van de combinatie eerlijk blijft.
 */
function weigh(runs: Trial[][], horizon: number, skip = -1): number[][] {
  const out: number[][] = [];
  let lastGood: number[] | null = null;
  for (let h = 0; h < horizon; h++) {
    const sums = runs.map(() => 0);
    let n = 0;
    runs[0].forEach((_, j) => {
      if (j === skip) return;
      for (let s = Math.max(0, h - 1); s <= h + 1; s++) {
        if (runs.some((run) => run[j][s]?.truth == null)) continue;
        runs.forEach((run, m) => { sums[m] += (run[j][s].truth! - run[j][s].value) ** 2; });
        n++;
      }
    });
    if (n >= 6) {
      // De eerste methode is de basis; een andere telt alleen mee als ze bij de toets duidelijk beter was.
      const inverse = sums.map((s, m) => (m === 0 || s <= CLEARLY_BETTER * sums[0] ? n / Math.max(s, 1e-12) : 0));
      const total = inverse.reduce((a, b) => a + b, 0);
      lastGood = inverse.map((w) => w / total);
    }
    out.push(lastGood ?? runs.map((_, m) => (m === 0 ? 1 : 0)));
  }
  return out;
}

const mix = (parts: { value: number; sd: number }[], w: number[]) => ({
  value: parts.reduce((a, p, m) => a + w[m] * p.value, 0),
  // Fouten van methoden lopen sterk gelijk op; het gewogen gemiddelde van de spreiding is dan de eerlijke maat.
  sd: parts.reduce((a, p, m) => a + w[m] * p.sd, 0),
});

function quantile(values: number[], q: number) {
  const sorted = [...values].sort((a, b) => a - b);
  const at = (sorted.length - 1) * q;
  const low = Math.floor(at);
  return sorted[low] + (sorted[Math.ceil(at)] - sorted[low]) * (at - low);
}

export type ForecastOptions = {
  /** Welke maanden echt gemeten zijn (de rest is berekend, zie shared/reconstruct.ts); alleen daartegen wordt getoetst. */
  measured?: boolean[];
  /** Extra onzekerheid van berekende maanden (hun toetsfout), voor als de band niet op metingen te ijken is. */
  extraSd?: number;
  /**
   * De lopende maand (de maand na de reeks): per maand van de reeks en als laatste voor de lopende maand de waarde
   * over dezelfde eerste dagen als die nu bekend zijn (zie partialMonths in shared/monthly.ts).
   */
  partial?: (number | null)[] | null;
  /**
   * Zoals `partial`, met de verwachte dagen van de lopende maand erbij (zie partialAhead). Alleen voor de voorspelling
   * zelf: voor eerdere momenten zijn geen verwachtingen bewaard, dus de toets rekent zonder.
   */
  ahead?: (number | null)[] | null;
};

export function forecast(
  series: Month[], method: ForecastMethod, horizon: number, level: Level, floor?: number, options: ForecastOptions = {},
): Forecast | ForecastProblem {
  const problem = problemWith(series, method);
  if (problem) return problem;
  const clamp = (v: number) => (floor === undefined ? v : Math.max(floor, v));
  const known = knownCount(series);

  // Welke methoden: bij 'auto' alleen die met genoeg toetsmomenten.
  const fitting = CANDIDATES.filter((m) => known - MIN_MONTHS[m] >= WEIGH_FROM);
  const models: Model[] = method !== 'auto' ? [method] : fitting.length ? fitting : ['seasonalAnomaly'];
  const origins = originsFor(series, Math.max(...models.map((m) => MIN_MONTHS[m])));
  const runs = models.map((m) => trials(series, m, origins, horizon, clamp, options));

  // Gewichten en de voorspelling van elke methode met alle metingen.
  const weighed = models.length > 1 && origins.length >= WEIGH_FROM;
  const weights = weighed ? weigh(runs, horizon) : Array.from({ length: horizon }, () => models.map((_, m) => (m === 0 ? 1 : 0)));
  const cores = models.map((m) => predict(m, series, horizon, options.partial, options.ahead));
  const combined = cores[0].map((_, h) => mix(cores.map((c) => c[h]), weights[h]));

  // De toets van wat je te zien krijgt: de combinatie, met gewichten zonder het getoetste moment zelf.
  const tested: Trial[] = origins.map((_, j) => {
    const w = weighed ? weigh(runs, horizon, j) : weights;
    return runs[0][j].map((first, h) => ({ ...mix(runs.map((run) => run[j][h]), w[h]), truth: first.truth }));
  });
  const reference = origins.map((o) => climatology(series.slice(0, o), Math.min(horizon, series.length - o)).map(clamp));
  const abs = Array.from({ length: horizon }, () => [] as number[]);
  const refAbs: number[] = [];
  const scaled: number[] = [];
  tested.forEach((trial, j) => trial.forEach(({ value, sd, truth }, h) => {
    if (truth === null) return;
    abs[h].push(Math.abs(truth - value));
    refAbs.push(Math.abs(truth - reference[j][h]));
    if (sd > 0) scaled.push(Math.abs(truth - value) / sd);
  }));
  const all = abs.flat();
  const evaluation: Evaluation | null = origins.length >= 6 && all.length ? {
    origins: origins.length,
    mae: abs.map((e) => (e.length >= 3 ? average(e) : null)),
    overall: average(all),
    skill: average(refAbs) > 0 ? 1 - average(all) / average(refAbs) : null,
  } : null;

  // De band: zo breed dat bij de toets het gekozen deel van de metingen erbinnen viel.
  const calibrated = scaled.length >= 30;
  const calibrate = calibrated ? Math.max(0.4, Math.min(5, quantile(scaled, level / 100) / Z[level])) : 1;
  // Niet te ijken: dan telt de onzekerheid van de berekende maanden er los bij.
  const width = (sd: number) => Z[level] * (calibrated || !options.extraSd ? sd * calibrate : Math.hypot(sd, options.extraSd));

  const points = combined.map(({ value, sd }, h) => ({
    month: monthAhead(series, h),
    value: clamp(value),
    low: clamp(value - width(sd)),
    high: clamp(value + width(sd)),
    error: evaluation?.mae[h] ?? null,
  }));
  const share = method === 'auto'
    ? Object.fromEntries(models.map((m, k) => [m, average(weights.map((w) => w[k]))])) as Partial<Record<Model, number>>
    : null;
  return { method, points, evaluation, weights: share };
}
