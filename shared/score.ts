// De toestandsscore: eenvoudig en na te rekenen. Indicatief, niet wetenschappelijk gevalideerd.
// Twee soorten maatstaven:
//   norm      – het jaargemiddelde tegen een gepubliceerde advies- of kritische waarde;
//   baseline  – de laatste 12 maanden tegen dezelfde plek in eerdere jaren.
import { addDays, addYears } from './dates';

export type Reference = { max: number };
export type Dated = { observed_at: string; value: number; status?: 'ok' | 'suspect' };
export type Trend = 'up' | 'down' | 'flat';
export type ScoreTheme = 'water' | 'soil' | 'climate' | 'air';

/**
 * Waar een reeks vandaan komt ten opzichte van het gebied. km = afstand tot de rand (0 = erin);
 * null als de bron het niet meldt. points = aantal modelpunten waarover gemiddeld is.
 */
export type Placement = { kind: 'grid' | 'station'; km: number | null; points?: number };

/** Een meetpunt (peilbuis) telt tot 500 m buiten het gebied mee. */
export const STATION_MAX_KM = 0.5;

/**
 * Dichtbij genoeg om iets over het gebied te zeggen? Een meetpunt hoogstens 500 m erbuiten; een modelcel
 * hoogstens één cel ervan af (dan dekt de cel het gebied of grenst eraan). Onbekend telt mee.
 */
export function closeEnough(where: Placement | undefined, resolution_m: number | null) {
  if (!where || where.km === null) return true;
  return where.kind === 'station' ? where.km <= STATION_MAX_KM : where.km <= (resolution_m ?? 10_000) / 1000;
}

/**
 * Score tegen een advieswaarde, in veelvouden ervan: schone lucht 100, precies op het advies 70 (grens van
 * 'goed'), twee keer het advies 45 (grens van 'slecht'), vier keer het advies 0. Daartussen lineair.
 * Boven het advies is de score dus nooit meer 'goed'. Voor NO₂ vallen 2× en 4× samen met de WHO-tussendoelen
 * 20 en 40 µg/m³ (ook de EU-grenswaarden voor 2030 en nu); voor PM2,5 is 2× de EU-grenswaarde voor 2030.
 */
export const NORM_STEPS: [ratio: number, score: number][] = [[0, 100], [1, 70], [2, 45], [4, 0]];

export function valueScore(value: number, ref: Reference) {
  const ratio = Math.max(0, value) / ref.max;
  for (let i = 1; i < NORM_STEPS.length; i++) {
    const [r0, s0] = NORM_STEPS[i - 1];
    const [r1, s1] = NORM_STEPS[i];
    if (ratio <= r1) return s0 + ((ratio - r0) / (r1 - r0)) * (s1 - s0);
  }
  return 0;
}

export const mean = (values: number[]) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : null);

export function windowMean(points: Dated[], after: string, until: string) {
  return mean(points.filter((p) => p.status !== 'suspect' && p.observed_at > after && p.observed_at <= until).map((p) => p.value));
}

export function trendOf(now: number | null, before: number | null, margin = 2): Trend | null {
  if (now === null || before === null) return null;
  return now - before > margin ? 'up' : before - now > margin ? 'down' : 'flat';
}

/** Over welke periode de score gaat; het venster eindigt bij de nieuwste meting van elke bron. */
export type ScoreWindow = 'day' | 'week' | 'month' | 'year';
export const SCORE_WINDOWS: ScoreWindow[] = ['day', 'week', 'month', 'year'];
export const WINDOW_DAYS: Record<ScoreWindow, number> = { day: 1, week: 7, month: 30, year: 365 };
/**
 * Hoe ver (dagen) de nieuwste meting achter mag liggen op `until` (de laatste volle dag, gisteren).
 * Altijd binnen een week; voor een dagscore de laatste dag (een dag speling voor bronnen die later binnenkomen).
 */
export const MAX_LAG: Record<ScoreWindow, number> = { day: 1, week: 6, month: 6, year: 6 };

export type Summary = 'mean' | 'max' | 'last';

export type Indicator = {
  id: string;
  theme: ScoreTheme;
  variable: string;
  /** Hoe een jaar wordt samengevat; kortere vensters middelen (of nemen bij 'max' de laatste waarde). */
  summary: 'mean' | 'max';
  /** Advieswaarde voor een daggemiddelde; zonder daggrens wordt een dag met eerdere jaren vergeleken. */
  dayReference?: Reference;
  /** Weinig metingen (bv. peilbuizen met de hand): één meting per kort venster is genoeg. */
  sparse?: boolean;
} & ({ method: 'norm'; reference: Reference } | { method: 'baseline'; worse: 'higher' | 'lower' });

export const INDICATORS: Indicator[] = [
  // Kritisch niveau voor ammoniak voor hogere planten: 3 µg/m³ jaargemiddeld (UNECE, 2007).
  { id: 'ammonia', theme: 'air', variable: 'ammonia', summary: 'mean', method: 'norm', reference: { max: 3 } },
  // WHO-advieswaarden 2021 (jaargemiddeld, gezondheid van mensen).
  // Daggrenzen: WHO 2021, 24-uursgemiddelde (NO₂ 25, PM2,5 15 µg/m³). Voor ammoniak bestaat er geen.
  { id: 'nitrogenDioxide', theme: 'air', variable: 'nitrogenDioxide', summary: 'mean', method: 'norm', reference: { max: 10 }, dayReference: { max: 25 } },
  { id: 'pm25', theme: 'air', variable: 'pm25', summary: 'mean', method: 'norm', reference: { max: 5 }, dayReference: { max: 15 } },
  { id: 'groundwater', theme: 'water', variable: 'groundwater', summary: 'mean', method: 'baseline', worse: 'higher', sparse: true },
  { id: 'soilMoisture', theme: 'soil', variable: 'soilMoisture', summary: 'mean', method: 'baseline', worse: 'lower' },
  { id: 'droughtDeficit', theme: 'climate', variable: 'droughtDeficit', summary: 'max', method: 'baseline', worse: 'higher' },
];

export const THEME_WEIGHTS: Record<ScoreTheme, number> = { air: 0.35, water: 0.35, soil: 0.15, climate: 0.15 };

/** Genoeg gemeten om het venster een waarde te geven? */
export function covered(inside: Dated[], window: ScoreWindow, sparse = false) {
  // Een jaar: metingen in minstens acht verschillende maanden.
  if (window === 'year') return new Set(inside.map((p) => p.observed_at.slice(0, 7))).size >= 8;
  const days = new Set(inside.map((p) => p.observed_at)).size;
  return days >= (sparse ? 1 : { day: 1, week: 5, month: 20 }[window]);
}

export function summarise(values: number[], summary: Summary) {
  return summary === 'max' ? Math.max(...values) : summary === 'last' ? values.at(-1)! : mean(values)!;
}

/**
 * Hetzelfde venster in dit en eerdere jaren (zelfde kalenderdagen), nieuwste eerst. Jaren die niet genoeg
 * gemeten zijn, vallen weg. [0] is het venster dat op `until` eindigt; ontbreekt dat, dan is de lijst leeg.
 */
export function samePeriodValues(points: Dated[], until: string, window: ScoreWindow, summary: Summary, sparse = false) {
  const usable = points.filter((p) => p.status !== 'suspect');
  const out: number[] = [];
  if (!usable.length) return out;
  const first = usable[0].observed_at;
  for (let i = 0; i < 40; i++) {
    const last = addYears(until, -i);
    const after = addDays(last, -WINDOW_DAYS[window]);
    if (after < addDays(first, window === 'year' ? -45 : -1)) break;
    const inside = usable.filter((p) => p.observed_at > after && p.observed_at <= last);
    if (!covered(inside, window, sparse)) { if (i === 0) return out; continue; }
    out.push(summarise(inside.map((p) => p.value), summary));
  }
  return out;
}

/** Jaarvensters terug vanaf `until`; alleen jaren die (bijna) volledig gemeten zijn. */
export const yearlyValues = (points: Dated[], until: string, summary: 'mean' | 'max') => samePeriodValues(points, until, 'year', summary);

export type IndicatorResult = {
  id: string;
  theme: ScoreTheme;
  variable: string;
  method: 'norm' | 'baseline';
  value: number;
  score: number;
  previousScore: number | null;
  /** De laatste dag van het venster (de nieuwste meting die meetelt). */
  until: string;
  /** norm: de gebruikte advieswaarde (jaar- of daggrens). */
  reference?: number;
  /** baseline: gemiddelde van de eerdere jaren, hoeveel jaren, en hoeveel standaardafwijkingen slechter. */
  normal?: number;
  years?: number;
  deviation?: number;
};

const MIN_BASELINE_YEARS = 3;

/** Tot een halve standaardafwijking slechter is gewoon (100); bij 3 is de score 0. */
export const deviationScore = (worse: number) => Math.max(0, Math.min(100, 100 - Math.max(0, worse - 0.5) * 40));

function against(value: number, history: number[], worse: 'higher' | 'lower') {
  const normal = mean(history)!;
  const spread = Math.sqrt(mean(history.map((v) => (v - normal) ** 2))!);
  // Bij een heel stabiele historie zou elk verschil enorm lijken; reken minstens met 5% van het gemiddelde.
  const sd = Math.max(spread, Math.abs(normal) * 0.05, 1e-6);
  const deviation = ((worse === 'higher' ? value - normal : normal - value) / sd);
  return { normal, deviation, score: deviationScore(deviation) };
}

/** Welke regel geldt in dit venster: een dag lucht gaat tegen de daggrens, of tegen eerdere jaren als die er niet is. */
export function ruleFor(indicator: Indicator, window: ScoreWindow):
  { method: 'norm'; reference: Reference } | { method: 'baseline'; worse: 'higher' | 'lower' } {
  if (indicator.method === 'norm') {
    if (window !== 'day') return { method: 'norm', reference: indicator.reference };
    return indicator.dayReference ? { method: 'norm', reference: indicator.dayReference } : { method: 'baseline', worse: 'higher' };
  }
  return { method: 'baseline', worse: indicator.worse };
}

/** Loopt de nieuwste meting te ver achter voor dit venster? */
export function isStale(points: Dated[], until: string, window: ScoreWindow) {
  const latest = points.at(-1)?.observed_at;
  return latest !== undefined && latest < addDays(until, -MAX_LAG[window]);
}

export function judge(indicator: Indicator, points: Dated[], until: string, window: ScoreWindow = 'year'): IndicatorResult | null {
  if (points.length === 0 || isStale(points, until, window)) return null;
  const latest = points[points.length - 1].observed_at;
  // Loopt de reeks wat achter, dan eindigt het venster bij de laatste meting.
  const end = latest < until ? latest : until;
  const summary: Summary = window === 'year' ? indicator.summary : indicator.summary === 'max' ? 'last' : 'mean';
  const years = samePeriodValues(points, end, window, summary, indicator.sparse);
  if (!years.length) return null;
  const rule = ruleFor(indicator, window);
  const base = { id: indicator.id, theme: indicator.theme, variable: indicator.variable, method: rule.method, value: years[0], until: end };
  if (rule.method === 'norm') {
    return {
      ...base,
      reference: rule.reference.max,
      score: valueScore(years[0], rule.reference),
      previousScore: years.length > 1 ? valueScore(years[1], rule.reference) : null,
    };
  }
  const history = years.slice(1);
  if (history.length < MIN_BASELINE_YEARS) return null;
  const now = against(years[0], history, rule.worse);
  const before = history.length > MIN_BASELINE_YEARS ? against(history[0], history.slice(1), rule.worse).score : null;
  return { ...base, ...now, years: history.length, previousScore: before };
}

/** Eén slecht thema (onder 45) mag niet wegvallen in het gemiddelde: dan is het totaal hoogstens 'matig'. */
export const POOR = 45;
export const CAP_WHEN_POOR = 69;
const capped = (total: number | null, parts: (number | null)[]) =>
  total !== null && parts.some((p) => p !== null && p < POOR) ? Math.min(total, CAP_WHEN_POOR) : total;

export type ThemeScore = { theme: ScoreTheme; score: number | null };
export type Health = {
  score: number | null;
  previous: number | null;
  trend: Trend | null;
  themes: ThemeScore[];
  indicators: IndicatorResult[];
  missing: ScoreTheme[];
  /** Het gewogen gemiddelde, en of de score daaronder begrensd is omdat een thema slecht scoort. */
  average: number | null;
  limited: boolean;
  /** Variabelen die er wel zijn maar te ver weg gemeten zijn, met de afstand in km. */
  far: { variable: string; km: number }[];
  /** Variabelen waarvan de nieuwste meting te oud is voor dit venster. */
  stale: { variable: string; until: string }[];
  /** Variabelen met recente metingen, maar te weinig (eerdere) jaren in deze periode om te vergelijken. */
  short: string[];
  window: ScoreWindow;
};

export type HealthOptions = { far?: Partial<Record<string, number>>; window?: ScoreWindow };

/** `series` bevat per variabele de punten die er zijn; wat ontbreekt telt niet mee en wordt gemeld. */
export function health(series: Record<string, Dated[] | undefined>, until: string, options: HealthOptions = {}): Health {
  const far = options.far ?? {};
  const window = options.window ?? 'year';
  const indicators = INDICATORS.flatMap((indicator) => {
    const usable = series[indicator.variable] && far[indicator.variable] === undefined;
    const result = usable ? judge(indicator, series[indicator.variable]!, until, window) : null;
    return result ? [result] : [];
  });
  const themes = (Object.keys(THEME_WEIGHTS) as ScoreTheme[]).map((theme) => ({
    theme,
    score: mean(indicators.filter((i) => i.theme === theme).map((i) => i.score)),
    previous: mean(indicators.filter((i) => i.theme === theme && i.previousScore !== null).map((i) => i.previousScore!)),
  }));
  const weighted = (key: 'score' | 'previous') => {
    const present = themes.filter((t) => t[key] !== null);
    const total = present.reduce((a, t) => a + THEME_WEIGHTS[t.theme], 0);
    return total ? present.reduce((a, t) => a + t[key]! * THEME_WEIGHTS[t.theme], 0) / total : null;
  };
  const score = capped(weighted('score'), themes.map((t) => t.score));
  const previous = capped(weighted('previous'), themes.map((t) => t.previous));
  return {
    score, previous, trend: trendOf(score, previous),
    themes: themes.map(({ theme, score }) => ({ theme, score })),
    indicators,
    average: weighted('score'),
    limited: score !== null && score !== weighted('score'),
    missing: themes.filter((t) => t.score === null).map((t) => t.theme),
    window,
    stale: INDICATORS.flatMap((i) => {
      const points = series[i.variable];
      return points?.length && far[i.variable] === undefined && isStale(points, until, window)
        ? [{ variable: i.variable, until: points[points.length - 1].observed_at }] : [];
    }),
    short: INDICATORS.flatMap((i) => {
      const points = series[i.variable];
      const judged = indicators.some((r) => r.id === i.id);
      return points?.length && !judged && far[i.variable] === undefined && !isStale(points, until, window) ? [i.variable] : [];
    }),
    far: INDICATORS.flatMap((i) => (far[i.variable] !== undefined && series[i.variable]?.length ? [{ variable: i.variable, km: far[i.variable]! }] : [])),
  };
}
