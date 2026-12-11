// Een plek opnieuw laten berekenen: de bewaarde antwoorden van de bronnen voor de score weggooien
// (weer, lucht, grondwater), met een rem van 10 minuten per plek om de bronnen te sparen.
import { firesBox } from '../../../shared/fires';
import type { Area, Well } from '../types';
import { clearCacheFor } from './http';
import { RIVER_KEY } from './river';
import { AIR_KEY, WEATHER_KEY, gridPoints, modelPoints } from './weather';
import { WELLS_KEY, seriesKey } from './wells';

export const RECALC_GAP_MS = 10 * 60_000;
const KEY = 'symbios:herberekend';
/** Ook in het geheugen, voor als de browser niets mag bewaren. */
const session: Record<string, number> = {};

/** De cachesleutels waar de score van deze plek op rust. */
export function scorePrefixes(area: Area, wells: Pick<Well, 'gld' | 'source'>[]) {
  const at = gridPoints(modelPoints(area));
  const box = firesBox(area.bbox);
  return [
    `${WEATHER_KEY}:${at}:`, `${AIR_KEY}:${at}:`, `${WELLS_KEY}:${area.ref}`, `${RIVER_KEY}:${area.ref}:`, `openaq:${area.ref}`,
    ...(box ? [`branden:${box.flat().join(',')}`] : []), ...wells.map(seriesKey),
  ];
}

function read(): Record<string, number> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {};
  } catch {
    return {};
  }
}

export function lastRecalc(ref: string): number | null {
  const at = Math.max(read()[ref] ?? 0, session[ref] ?? 0);
  return at || null;
}

/** Hoe lang (ms) er nog gewacht moet worden; 0 = mag nu. */
export function waitFor(ref: string, now = Date.now()) {
  const last = lastRecalc(ref);
  return last === null ? 0 : Math.max(0, last + RECALC_GAP_MS - now);
}

export async function recalculate(area: Area, wells: Pick<Well, 'gld'>[], now = Date.now()) {
  if (waitFor(area.ref, now) > 0) return false;
  session[area.ref] = now;
  try {
    // Oude stempels (ouder dan de rem) hoeven niet bewaard te blijven.
    const kept = Object.fromEntries(Object.entries(read()).filter(([, at]) => now - at < RECALC_GAP_MS));
    localStorage.setItem(KEY, JSON.stringify({ ...kept, [area.ref]: now }));
  } catch {
    /* geen opslag: dan geldt de rem alleen niet over herladen heen */
  }
  await clearCacheFor(scorePrefixes(area, wells));
  return true;
}
