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

/**
 * De lopende maand is de maand na de laatste van `months`; daarvan zijn vaak al dagen gemeten. Per maand van
 * `months`, en als laatste voor de lopende maand, het gemiddelde of de som over dezelfde eerste dagen als die
 * nu bekend zijn. Zo valt "1–14 december" te vergelijken met 1–14 december in eerdere jaren. null zonder metingen
 * in de lopende maand. Bij een som moeten alle dagen er zijn; anders telt die maand niet.
 */
/**
 * Zoals partialMonths, met de verwachte dagen van de lopende maand erbij (uit de weersverwachting, vanaf vandaag).
 * Null als er geen verwachte dagen in die maand vallen.
 */
export function partialAhead(points: RawPoint[], outlook: RawPoint[], method: Method, months: Month[], today: string) {
  if (!months.length) return null;
  const current = nextMonth(months.at(-1)!.month);
  const coming = outlook.filter((p) => p.observed_at >= today && p.observed_at.startsWith(current));
  if (!coming.length) return null;
  return partialMonths([...points.filter((p) => p.observed_at < today), ...coming], method, months, addDays(coming.at(-1)!.observed_at, 1));
}

export function partialMonths(points: RawPoint[], method: Method, months: Month[], today: string): (number | null)[] | null {
  if (!months.length) return null;
  const current = nextMonth(months.at(-1)!.month);
  const day = (p: RawPoint) => Number(p.observed_at.slice(8, 10));
  const usable = points.filter((p) => p.status !== 'suspect' && p.observed_at < today);
  const known = usable.filter((p) => p.observed_at.startsWith(current));
  if (!known.length) return null;
  const last = Math.max(...known.map(day));
  const groups = new Map<string, { total: number; n: number }>();
  for (const p of usable) {
    if (day(p) > last) continue;
    const g = groups.get(p.observed_at.slice(0, 7)) ?? { total: 0, n: 0 };
    g.total += p.value;
    g.n++;
    groups.set(p.observed_at.slice(0, 7), g);
  }
  const value = (month: string) => {
    const g = groups.get(month);
    if (!g || (method === 'sum' && g.n < last)) return null;
    return method === 'sum' ? g.total : g.total / g.n;
  };
  return [...months.map((m) => value(m.month)), value(current)];
}
