// Maandreeksen als basis voor voorspellingen, afwijkingen en verbanden: gelijke stappen en alleen
// afgeronde maanden met genoeg metingen.
import { aggregate, type Method, type RawPoint } from './aggregate';
import { addDays } from './dates';

export type Month = { month: string; value: number | null };

export const nextMonth = (month: string, by = 1) => {
  const [y, m] = month.split('-').map(Number);
  const total = y * 12 + (m - 1) + by;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`;
};

/**
 * `frequency` is die van de bron: bij dagwaarden telt een maand pas met minstens `minDays` metingen,
 * zodat een halve maand neerslag niet als droge maand meetelt. De maand van `today` telt nooit mee.
 */
export function monthly(points: RawPoint[], method: Method, today: string, frequency: 'day' | 'month' = 'day', minDays = 20): Month[] {
  const current = today.slice(0, 7);
  // Weinig, losse metingen (bv. tweewekelijks gepeild) zijn voor een gemiddelde wel bruikbaar.
  const perMonth = points.length / Math.max(1, new Set(points.map((p) => p.observed_at.slice(0, 7))).size);
  const needed = frequency === 'month' ? 1 : method === 'sum' ? minDays : Math.min(minDays, Math.max(1, Math.floor(perMonth * 0.5)));
  const values = new Map(aggregate(points, 'month', method)
    .filter((b) => b.n >= needed && b.date.slice(0, 7) < current)
    .map((b) => [b.date.slice(0, 7), b.value]));
  const keys = [...values.keys()];
  if (!keys.length) return [];
  const out: Month[] = [];
  for (let month = keys[0]; month <= keys.at(-1)!; month = nextMonth(month)) out.push({ month, value: values.get(month) ?? null });
  return out;
}

export const monthIndex = (month: string) => Number(month.slice(5, 7)) - 1;
export const monthStart = (month: string) => `${month}-01`;
export const monthEnd = (month: string) => addDays(`${nextMonth(month)}-01`, -1);
