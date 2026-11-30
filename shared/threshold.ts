// Waarschuwingsgrenzen die de gebruiker zelf instelt, getoetst aan de afgelopen week met metingen.
// Alleen actuele metingen tellen (hoogstens een week oud, zie fresh.ts).
import { addDays } from './dates';
import { freshness } from './fresh';

export type Operator = 'above' | 'below';
export type Dated = { observed_at: string; value: number };

/** Dagen waarover een grens getoetst wordt. */
export const RECENT_DAYS = 7;

/**
 * Gemiddelde (of som) over de 7 dagen tot en met de laatste meting; null zonder metingen.
 * `fresh` is false als die laatste meting ouder is dan een week (dan geldt de grens niet).
 */
export function recentValue(points: Dated[], method: 'mean' | 'sum', today: string) {
  const last = points.at(-1)?.observed_at;
  if (!last) return null;
  const from = addDays(last, -(RECENT_DAYS - 1));
  const values = points.filter((p) => p.observed_at >= from).map((p) => p.value);
  const sum = values.reduce((a, b) => a + b, 0);
  return { value: method === 'sum' ? sum : sum / values.length, until: last, fresh: freshness(points, today).fresh };
}

export const breached = (value: number, operator: Operator, limit: number) => (operator === 'above' ? value > limit : value < limit);
