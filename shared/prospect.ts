// Vooruitkijken over dezelfde lengte als het scorevenster: na een dagscore de komende dag, na een weekscore de komende
// week, enzovoort. Eerst de weersverwachting als die de periode dekt, anders de maandvoorspelling (shared/forecast.ts).
// De verwachte waarde krijgt dezelfde regel als de score, zodat "beter" en "slechter" hetzelfde betekenen.
// Zie docs/decisions/021-score-en-vooruitkijken.md.
import type { Method, RawPoint } from './aggregate';
import { addDays } from './dates';
import { forecast } from './forecast';
import { monthEnd, nextMonth, partialAhead, partialMonths, type Month } from './monthly';
import type { Move } from './relations';
import {
  MIN_BASELINE_YEARS, POOR, WINDOW_DAYS, against, covered, earlierValues, mean, outOfSeason, ruleFor, samePeriodValues, spreadOf, summarise,
  summaryFor, valueScore, type Dated, type Indicator, type IndicatorResult, type ScoreWindow, type Summary,
} from './score';

/** forecast: de weersverwachting; model: de maandvoorspelling; relation: via een verband op deze plek. */
export type Expected = { value: number; via: 'forecast' | 'model' | 'relation' };

/** De laatste dag van de volgende periode: even lang als het venster, direct na `until`. */
export const nextEnd = (until: string, window: ScoreWindow) => addDays(until, WINDOW_DAYS[window]);

/** Uit de weersverwachting, als die de volgende dag of week dekt (zoals de score een venster dekt). */
export function fromOutlook(outlook: Dated[], until: string, window: ScoreWindow, summary: Summary): Expected | null {
  if (window === 'month' || window === 'year') return null;
  const end = nextEnd(until, window);
  const inside = outlook.filter((p) => p.observed_at > until && p.observed_at <= end);
  return inside.length && covered(inside, window) ? { value: summarise(inside.map((p) => p.value), summary), via: 'forecast' } : null;
}

export type MonthValues = Map<string, number>;
const daysIn = (month: string) => Number(monthEnd(month).slice(8, 10));

/**
 * Uit maandvoorspellingen: elke dag van de volgende periode krijgt de voorspelling van zijn maand (een maandsom als
 * daggemiddelde); daarna samengevat zoals het venster. Null als een maand ontbreekt.
 */
export function fromMonths(months: MonthValues | null, aggregate: Method, until: string, window: ScoreWindow, summary: Summary): Expected | null {
  if (!months) return null;
  const daily: number[] = [];
  for (let day = addDays(until, 1), end = nextEnd(until, window); day <= end; day = addDays(day, 1)) {
    const month = day.slice(0, 7);
    const value = months.get(month);
    if (value === undefined) return null;
    daily.push(aggregate === 'sum' ? value / daysIn(month) : value);
  }
  return { value: summarise(daily, summary), via: 'model' };
}

/**
 * Maandvoorspellingen (automatische methode, met de gemeten en verwachte dagen van de lopende maand) tot en met de
 * maand waarin de volgende periode eindigt. Null als de reeks te kort is of te ver achterloopt.
 */
export function monthForecast(points: RawPoint[], outlook: RawPoint[], aggregate: Method, months: Month[], today: string, until: string,
  window: ScoreWindow, floor?: number): MonthValues | null {
  if (!months.length) return null;
  const last = nextEnd(until, window).slice(0, 7);
  let horizon = 0;
  for (let m = nextMonth(months.at(-1)!.month); m <= last; m = nextMonth(m)) horizon++;
  if (horizon < 1 || horizon > 15) return null;
  const result = forecast(months, 'auto', horizon, 80, floor, {
    partial: partialMonths(points, aggregate, months, today),
    ahead: partialAhead(points, outlook, aggregate, months, today),
  });
  return typeof result === 'string' ? null : new Map(result.points.map((p) => [p.month, p.value]));
}

/**
 * Gaat een meetwaarde in de volgende periode omhoog of omlaag ten opzichte van de huidige, zoals je in de grafiek
 * ziet? Pas bij een verschil van minstens een halve keer de gewone spreiding van zo'n periode tussen de jaren, en
 * minstens `minStep` (in de eenheid per dag), anders is het ruis.
 */
export function moveOf(points: Dated[], until: string, window: ScoreWindow, summary: Summary, expected: Expected | null, minStep = 0): Move | null {
  if (!expected) return null;
  const [now, ...history] = samePeriodValues(points, until, window, summary);
  if (now === undefined) return null;
  const normal = mean(history) ?? now;
  const step = Math.max(spreadOf(history, normal) / 2, Math.abs(normal) * 0.025, minStep);
  const change = expected.value - now;
  return change >= step ? 'up' : change <= -step ? 'down' : 'same';
}

export type Prospect = {
  /** Waarde en score van het huidige venster en (verwacht) van de volgende periode. */
  now: number; next: number; score: number; nextScore: number;
  /** norm: de grens; baseline: wat gewoon is voor de volgende periode. */
  reference?: number; normal?: number;
  change: 'better' | 'worse' | 'same';
  via: Expected['via'];
  /** De laatste dag van de volgende periode. */
  end: string;
};

/** Zoveel punten verschil, of een andere status (goed/matig/slecht), telt als beter of slechter. */
export const CHANGE = 10;
const GOOD = 70;
const level = (score: number) => (score >= GOOD ? 2 : score >= POOR ? 1 : 0);

/** De volgende periode van een maatstaf, beoordeeld zoals de score (met een eventuele eigen grens op deze plek). */
export function prospect(indicator: Indicator, result: IndicatorResult, points: Dated[], expected: Expected | null, window: ScoreWindow,
  latitude = 0): Prospect | null {
  if (!expected) return null;
  const end = nextEnd(result.until, window);
  if (outOfSeason(indicator, end, window, latitude)) return null;
  const rule = ruleFor(indicator, window);
  let nextScore: number;
  let normal: number | undefined;
  if (rule.method === 'norm') nextScore = valueScore(expected.value, rule.reference);
  else {
    const history = earlierValues(points, end, window, summaryFor(indicator, window), indicator.sparse);
    if (history.length < MIN_BASELINE_YEARS) return null;
    ({ score: nextScore, normal } = against(expected.value, history, rule.worse, rule.minSpread));
  }
  const diff = nextScore - result.score;
  const shift = level(nextScore) - level(result.score);
  return {
    now: result.value, next: expected.value, score: result.score, nextScore, normal,
    reference: rule.method === 'norm' ? rule.reference.max : undefined,
    change: shift > 0 || diff >= CHANGE ? 'better' : shift < 0 || diff <= -CHANGE ? 'worse' : 'same',
    via: expected.via, end,
  };
}
