import type { Step } from '../../shared/aggregate';
import { addDays, toTime } from '../../shared/dates';

export const formatNumber = (value: number, digits: number, locale: string) =>
  value.toLocaleString(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits });

const show = (date: string, locale: string, options: Intl.DateTimeFormatOptions) =>
  new Date(toTime(date)).toLocaleDateString(locale, { ...options, timeZone: 'UTC' });

/** Een los label begint met een hoofdletter ("Dec 2026"); een dag begint met een cijfer en blijft gelijk. */
const capital = (text: string) => text.charAt(0).toLocaleUpperCase() + text.slice(1);

/**
 * Een datum zoals die bij de stap past: een maand is geen dag, en een week is een reeks dagen ("30 nov – 6 dec 2026").
 * Het jaar staat er altijd voluit bij, zodat "dec 26" nooit als 26 december gelezen kan worden.
 */
export function formatDate(date: string, step: Step, locale: string) {
  if (step === 'year') return show(date, locale, { year: 'numeric' });
  if (step === 'month') return capital(show(date, locale, { month: 'short', year: 'numeric' }));
  if (step === 'week') {
    const end = addDays(date, 6);
    const sameYear = end.slice(0, 4) === date.slice(0, 4);
    return `${show(date, locale, { day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }) })} – ${show(end, locale, { day: 'numeric', month: 'short', year: 'numeric' })}`;
  }
  return show(date, locale, { day: 'numeric', month: 'short', year: 'numeric' });
}

/**
 * Een maatstreep op de tijdas. Bij een lange periode het jaar; bij maanden de maand, met het jaar voluit bij januari en
 * bij de eerste streep (nooit een jaar van twee cijfers); bij korte perioden dag en maand.
 */
export function formatTick(date: Date, spanDays: number, first: boolean, locale: string) {
  const options: Intl.DateTimeFormatOptions = spanDays > 1500 ? { year: 'numeric' }
    : spanDays > 100 ? { month: 'short', ...(first || date.getUTCMonth() === 0 ? { year: 'numeric' } : {}) }
      : { day: 'numeric', month: 'short' };
  return capital(date.toLocaleDateString(locale, { ...options, timeZone: 'UTC' }));
}
