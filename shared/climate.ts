// Vorst, zon en droge periodes uit de dagwaarden van het weermodel (zie docs/decisions/028-meer-gegevens.md).
// Pure functies: dezelfde invoer geeft altijd hetzelfde antwoord.
import { addYears, daysBetween } from './dates';

type Point = { observed_at: string; value: number };

/** Een vorstdag: de laagste temperatuur van de dag (2 m) onder 0 °C. */
export const FROST_BELOW = 0;
/** Een droge dag: minder dan 1 mm neerslag (de gangbare grens; minder is meestal dauw of motregen). */
export const DRY_BELOW = 1;

/** Zonneschijnduur van Open-Meteo is in seconden. */
export const secondsToHours = (seconds: number) => seconds / 3600;

const within = (points: Point[], from: string, to: string) => points.filter((p) => p.observed_at >= from && p.observed_at <= to);

/** Vorstdagen in de periode, en over hoeveel dagen met een waarde dat geteld is. */
export function frostDays(points: Point[], from: string, to: string): { days: number; of: number } | null {
  const shown = within(points, from, to);
  return shown.length ? { days: shown.filter((p) => p.value < FROST_BELOW).length, of: shown.length } : null;
}

/** De langste reeks droge dagen op rij in de periode, met begin en eind. Een ontbrekende dag breekt de reeks. */
export function longestDryRun(points: Point[], from: string, to: string): { days: number; from: string | null; to: string | null; of: number } | null {
  const shown = within(points, from, to);
  if (!shown.length) return null;
  let best = { days: 0, from: null as string | null, to: null as string | null };
  let run = 0;
  let start: string | null = null;
  let previous: string | null = null;
  for (const p of shown) {
    const next = previous !== null && daysBetween(previous, p.observed_at) === 1;
    if (p.value < DRY_BELOW) {
      run = next && run > 0 ? run + 1 : 1;
      if (run === 1) start = p.observed_at;
      if (run > best.days) best = { days: run, from: start, to: p.observed_at };
    } else {
      run = 0;
    }
    previous = p.observed_at;
  }
  return { ...best, of: shown.length };
}

/**
 * Wat gewoonlijk is: dezelfde kalenderperiode in eerdere jaren, de mediaan. Alleen jaren met minstens 90% van de dagen
 * tellen mee, en er moeten er minstens drie zijn. Voor periodes langer dan een jaar bestaat geen "dezelfde periode".
 */
export function usual(points: Point[], from: string, to: string, measure: (points: Point[], from: string, to: string) => number | null): number | null {
  const length = daysBetween(from, to) + 1;
  if (length > 366 || !points.length) return null;
  const first = points[0].observed_at;
  const values: number[] = [];
  for (let back = 1; addYears(from, -back) >= first; back++) {
    const f = addYears(from, -back);
    const t = addYears(to, -back);
    if (within(points, f, t).length < 0.9 * length) continue;
    const value = measure(points, f, t);
    if (value !== null) values.push(value);
  }
  if (values.length < 3) return null;
  values.sort((a, b) => a - b);
  const mid = values.length >> 1;
  return values.length % 2 ? values[mid] : (values[mid - 1] + values[mid]) / 2;
}
