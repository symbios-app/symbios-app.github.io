// Datums als 'JJJJ-MM-DD', altijd in UTC gerekend zodat zomertijd niets verschuift.

const DAY = 86_400_000;
export const toTime = (date: string) => Date.parse(`${date}T00:00:00Z`);
export const toDate = (time: number) => new Date(time).toISOString().slice(0, 10);
/** De kalenderdag van de kijker (niet die in UTC: tussen middernacht en 1 of 2 uur 's nachts is dat in Nederland nog gisteren). */
export const localToday = (now = new Date()) => toDate(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
export const addDays = (date: string, days: number) => toDate(toTime(date) + days * DAY);
export const daysBetween = (from: string, to: string) => Math.round((toTime(to) - toTime(from)) / DAY);
const leap = (y: number) => y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0);
/** Dezelfde kalenderdag `years` jaar later of eerder; 29 februari wordt 28 februari in een gewoon jaar. */
export function addYears(date: string, years: number) {
  const y = Number(date.slice(0, 4)) + years;
  return date.slice(5) === '02-29' && !leap(y) ? `${y}-02-28` : `${y}${date.slice(4)}`;
}
export const monthOf = (date: string) => Number(date.slice(5, 7));

/** Dag van het jaar, 0 t/m 365. */
export const dayOfYear = (date: string) => daysBetween(`${date.slice(0, 4)}-01-01`, date);
