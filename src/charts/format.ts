import type { Step } from '../../shared/aggregate';
import { toTime } from '../../shared/dates';

export const formatNumber = (value: number, digits: number, locale: string) =>
  value.toLocaleString(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits });

/** Een datum zoals die bij de stap past: een maand is geen dag. */
export function formatDate(date: string, step: Step, locale: string) {
  const options: Intl.DateTimeFormatOptions = step === 'year' ? { year: 'numeric' }
    : step === 'month' ? { month: 'short', year: 'numeric' }
      : { day: 'numeric', month: 'short', year: 'numeric' };
  return new Date(toTime(date)).toLocaleDateString(locale, { ...options, timeZone: 'UTC' });
}
