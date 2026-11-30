// De toestandsscore: eenvoudig en na te rekenen. Indicatief, niet wetenschappelijk gevalideerd.
// Twee soorten maatstaven:
//   norm      – het jaargemiddelde tegen een gepubliceerde advies- of kritische waarde;
//   baseline  – de laatste 12 maanden tegen dezelfde plek in eerdere jaren.
import { addDays } from './dates';

export type Reference = { min?: number; max?: number; tolerance: number };
export type Dated = { observed_at: string; value: number; status?: 'ok' | 'suspect' };
export type Trend = 'up' | 'down' | 'flat';
export type ScoreTheme = 'water' | 'soil' | 'climate' | 'air';

/** 100 binnen de referentie, daarbuiten lineair naar 0 over `tolerance`. */
export function valueScore(value: number, ref: Reference) {
  const below = ref.min === undefined ? 0 : Math.max(0, ref.min - value);
  const above = ref.max === undefined ? 0 : Math.max(0, value - ref.max);
  return Math.max(0, 100 * (1 - Math.max(below, above) / ref.tolerance));
}

export const mean = (values: number[]) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : null);

export function windowMean(points: Dated[], after: string, until: string) {
  return mean(points.filter((p) => p.status !== 'suspect' && p.observed_at > after && p.observed_at <= until).map((p) => p.value));
}

export function trendOf(now: number | null, before: number | null, margin = 2): Trend | null {
  if (now === null || before === null) return null;
  return now - before > margin ? 'up' : before - now > margin ? 'down' : 'flat';
}

export type Indicator = {
  id: string;
  theme: ScoreTheme;
  variable: string;
  /** Hoe een jaar wordt samengevat. */
  summary: 'mean' | 'max';
} & ({ method: 'norm'; reference: Reference } | { method: 'baseline'; worse: 'higher' | 'lower' });

export const INDICATORS: Indicator[] = [
  // Kritisch niveau voor ammoniak voor hogere planten: 3 µg/m³ jaargemiddeld (UNECE, 2007).
  { id: 'ammonia', theme: 'air', variable: 'ammonia', summary: 'mean', method: 'norm', reference: { max: 3, tolerance: 3 } },
  // WHO-advieswaarden 2021 (jaargemiddeld, gezondheid van mensen).
  { id: 'nitrogenDioxide', theme: 'air', variable: 'nitrogenDioxide', summary: 'mean', method: 'norm', reference: { max: 10, tolerance: 30 } },
  { id: 'pm25', theme: 'air', variable: 'pm25', summary: 'mean', method: 'norm', reference: { max: 5, tolerance: 20 } },
  { id: 'groundwater', theme: 'water', variable: 'groundwater', summary: 'mean', method: 'baseline', worse: 'higher' },
  { id: 'soilMoisture', theme: 'soil', variable: 'soilMoisture', summary: 'mean', method: 'baseline', worse: 'lower' },
  { id: 'droughtDeficit', theme: 'climate', variable: 'droughtDeficit', summary: 'max', method: 'baseline', worse: 'higher' },
];

export const THEME_WEIGHTS: Record<ScoreTheme, number> = { air: 0.35, water: 0.35, soil: 0.15, climate: 0.15 };

/** Aaneengesloten jaarvensters terug vanaf `until`; alleen vensters die (bijna) volledig gemeten zijn. */
export function yearlyValues(points: Dated[], until: string, summary: 'mean' | 'max') {
  const usable = points.filter((p) => p.status !== 'suspect');
  const out: number[] = []; // [0] = laatste 12 maanden
  if (!usable.length) return out;
  const first = usable[0].observed_at;
  for (let i = 0; i < 40; i++) {
    const end = addDays(until, -365 * i);
    const start = addDays(end, -365);
    if (start < addDays(first, -45)) break;
    const inside = usable.filter((p) => p.observed_at > start && p.observed_at <= end);
    // Metingen in minder dan acht verschillende maanden is te weinig om een jaar te noemen.
    if (new Set(inside.map((p) => p.observed_at.slice(0, 7))).size < 8) { if (i === 0) return out; continue; }
    const values = inside.map((p) => p.value);
    out.push(summary === 'max' ? Math.max(...values) : mean(values)!);
  }
  return out;
}

export type IndicatorResult = {
  id: string;
  theme: ScoreTheme;
  variable: string;
  method: 'norm' | 'baseline';
  value: number;
  score: number;
  previousScore: number | null;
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

export function judge(indicator: Indicator, points: Dated[], until: string): IndicatorResult | null {
  const latest = points.at(-1)?.observed_at;
  // Loopt de reeks minder dan een jaar achter, dan eindigt "de laatste 12 maanden" bij de laatste meting.
  const end = latest && latest < until && latest >= addDays(until, -365) ? latest : until;
  const years = yearlyValues(points, end, indicator.summary);
  if (!years.length) return null;
  const base = { id: indicator.id, theme: indicator.theme, variable: indicator.variable, method: indicator.method, value: years[0] };
  if (indicator.method === 'norm') {
    return {
      ...base,
      score: valueScore(years[0], indicator.reference),
      previousScore: years.length > 1 ? valueScore(years[1], indicator.reference) : null,
    };
  }
  const history = years.slice(1);
  if (history.length < MIN_BASELINE_YEARS) return null;
  const now = against(years[0], history, indicator.worse);
  const before = history.length > MIN_BASELINE_YEARS ? against(history[0], history.slice(1), indicator.worse).score : null;
  return { ...base, ...now, years: history.length, previousScore: before };
}

export type ThemeScore = { theme: ScoreTheme; score: number | null };
export type Health = {
  score: number | null;
  previous: number | null;
  trend: Trend | null;
  themes: ThemeScore[];
  indicators: IndicatorResult[];
  missing: ScoreTheme[];
};

/** `series` bevat per variabele de punten die er zijn; wat ontbreekt telt niet mee en wordt gemeld. */
export function health(series: Record<string, Dated[] | undefined>, until: string): Health {
  const indicators = INDICATORS.flatMap((indicator) => {
    const result = series[indicator.variable] ? judge(indicator, series[indicator.variable]!, until) : null;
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
  const score = weighted('score');
  const previous = weighted('previous');
  return {
    score, previous, trend: trendOf(score, previous),
    themes: themes.map(({ theme, score }) => ({ theme, score })),
    indicators,
    missing: themes.filter((t) => t.score === null).map((t) => t.theme),
  };
}
