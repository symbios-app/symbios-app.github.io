// Actualiteit: een waarde telt alleen als de meting recent is. Nooit ouder dan een week, zodat er geen
// waarden uit heel verschillende tijden naast elkaar komen (bv. peilbuizen die jaren geleden stopten).
import { daysBetween } from './dates';

/** Hoogstens zoveel dagen oud (vanaf vandaag) om als actueel te tellen. */
export const FRESH_DAYS = 7;

export type Freshness = { latest: string | null; age: number | null; fresh: boolean };

/** De nieuwste betrouwbare meting en of die actueel is. */
export function freshness(points: { observed_at: string; status?: 'ok' | 'suspect' }[], today: string, maxDays = FRESH_DAYS): Freshness {
  let latest: string | null = null;
  for (let i = points.length - 1; i >= 0; i--) {
    if (points[i].status !== 'suspect') { latest = points[i].observed_at; break; }
  }
  if (!latest) return { latest: null, age: null, fresh: false };
  const age = daysBetween(latest, today);
  return { latest, age, fresh: age <= maxDays };
}
