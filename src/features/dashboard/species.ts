export const monthName = (month: number, locale: string, style: 'long' | 'short' | 'narrow' = 'long') =>
  new Date(Date.UTC(2026, month - 1, 15)).toLocaleDateString(locale, { month: style, timeZone: 'UTC' });

/** Maand (1–12) met het grootste aandeel, of null als er niets is. */
export function peakMonth(shares: number[]) {
  const top = Math.max(...shares);
  return top > 0 ? shares.indexOf(top) + 1 : null;
}
