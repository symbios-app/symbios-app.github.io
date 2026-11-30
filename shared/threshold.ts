// Waarschuwingsgrenzen die de gebruiker zelf instelt, getoetst aan de laatste 30 dagen met metingen.
import { addDays } from './dates';

export type Operator = 'above' | 'below';
export type Dated = { observed_at: string; value: number };

/** Gemiddelde (of som) over de 30 dagen tot en met de laatste meting; null zonder metingen. */
export function recentValue(points: Dated[], method: 'mean' | 'sum') {
  const last = points.at(-1)?.observed_at;
  if (!last) return null;
  const from = addDays(last, -29);
  const values = points.filter((p) => p.observed_at >= from).map((p) => p.value);
  const sum = values.reduce((a, b) => a + b, 0);
  return { value: method === 'sum' ? sum : sum / values.length, until: last };
}

export const breached = (value: number, operator: Operator, limit: number) => (operator === 'above' ? value > limit : value < limit);
