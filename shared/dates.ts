// Datums als 'JJJJ-MM-DD', altijd in UTC gerekend zodat zomertijd niets verschuift.

const DAY = 86_400_000;
export const toTime = (date: string) => Date.parse(`${date}T00:00:00Z`);
export const toDate = (time: number) => new Date(time).toISOString().slice(0, 10);
export const addDays = (date: string, days: number) => toDate(toTime(date) + days * DAY);
export const daysBetween = (from: string, to: string) => Math.round((toTime(to) - toTime(from)) / DAY);
export const monthOf = (date: string) => Number(date.slice(5, 7));

/** Dag van het jaar, 0 t/m 365. */
export const dayOfYear = (date: string) => daysBetween(`${date.slice(0, 4)}-01-01`, date);
