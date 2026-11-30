// Dagwaarden samenvoegen tot weken, maanden of jaren, en de periodekeuze uitrekenen.
import { addDays, daysBetween, toTime } from './dates';

export type Step = 'day' | 'week' | 'month' | 'year';
export type Method = 'mean' | 'sum';
export type RawPoint = { observed_at: string; value: number; status?: 'ok' | 'suspect' };

export type Bucket = {
  /** Eerste dag van de emmer. */
  date: string;
  value: number;
  min: number;
  max: number;
  /** Aantal betrouwbare metingen. */
  n: number;
  /** Aantal metingen dat als verdacht is gemarkeerd (telt niet mee). */
  suspect: number;
};

export function bucketStart(date: string, step: Step) {
  if (step === 'day') return date;
  if (step === 'month') return `${date.slice(0, 7)}-01`;
  if (step === 'year') return `${date.slice(0, 4)}-01-01`;
  const weekday = (new Date(toTime(date)).getUTCDay() + 6) % 7; // maandag = 0
  return addDays(date, -weekday);
}

export function aggregate(points: RawPoint[], step: Step, method: Method): Bucket[] {
  const out: (Bucket & { total: number })[] = [];
  let current: (Bucket & { total: number }) | undefined;
  for (const point of points) {
    const date = bucketStart(point.observed_at, step);
    if (!current || current.date !== date) {
      current = { date, value: 0, total: 0, min: Infinity, max: -Infinity, n: 0, suspect: 0 };
      out.push(current);
    }
    if (point.status === 'suspect') {
      current.suspect++;
      continue;
    }
    current.total += point.value;
    current.min = Math.min(current.min, point.value);
    current.max = Math.max(current.max, point.value);
    current.n++;
  }
  // Emmers met alleen verdachte waarden hebben geen betrouwbare waarde.
  return out.filter((b) => b.n > 0).map(({ total, ...b }) => ({ ...b, value: method === 'sum' ? total : total / b.n }));
}

export type RangeId = 'week' | 'month' | 'year' | '5year' | 'all' | 'custom';
export type Period = { from: string; to: string };

const LENGTH: Record<Exclude<RangeId, 'all' | 'custom'>, number> = { week: 7, month: 30, year: 365, '5year': 1826 };
const valid = (date: string | null | undefined): date is string => !!date && /^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(toTime(date));

/** De gekozen periode, begrensd tot wat er aan gegevens is. */
export function periodOf(range: RangeId, first: string, last: string, from?: string | null, to?: string | null): Period {
  if (range === 'all') return { from: first, to: last };
  if (range === 'custom') {
    let a = valid(from) ? from : addDays(last, -364);
    let b = valid(to) ? to : last;
    if (a > b) [a, b] = [b, a];
    return { from: a < first ? first : a > last ? last : a, to: b > last ? last : b < first ? first : b };
  }
  const start = addDays(last, 1 - LENGTH[range]);
  return { from: start < first ? first : start, to: last };
}

/** De even lange periode ervoor, voor "vergeleken met". */
export function previousPeriod({ from, to }: Period): Period {
  const length = daysBetween(from, to) + 1;
  return { from: addDays(from, -length), to: addDays(from, -1) };
}

export const within = <T extends { observed_at: string }>(points: T[], { from, to }: Period) =>
  points.filter((p) => p.observed_at >= from && p.observed_at <= to);

/** Een leesbare stap bij een periode, zodat een grafiek niet dichtslibt. */
export function stepFor({ from, to }: Period): Step {
  const days = daysBetween(from, to);
  return days <= 120 ? 'day' : days <= 800 ? 'week' : days <= 5000 ? 'month' : 'year';
}

const SIZE: Record<Step, number> = { day: 1, week: 7, month: 30.4, year: 365 };
const ORDER: Step[] = ['day', 'week', 'month', 'year'];

/** De gewenste stap, niet fijner dan de gegevens zelf. */
export function usableStep(wanted: Step | 'auto', period: Period, frequency: 'day' | 'month'): Step {
  const step = wanted === 'auto' ? stepFor(period) : wanted;
  const finest: Step = frequency === 'month' ? 'month' : 'day';
  return ORDER.indexOf(step) < ORDER.indexOf(finest) ? finest : step;
}

export const stepDays = (step: Step) => SIZE[step];
