// Rivierafvoer (GloFAS v4 via de Open-Meteo Flood API) bij een gebied: eerst een korte proef welke cel een echte rivier
// is (shared/river.ts), dan de reeks sinds 2016 in stukken zoals het weer (023) en een week vooruit.
import { addDays } from '../../../shared/dates';
import { pickRiver, probeCells, type RiverCell } from '../../../shared/river';
import type { Area, Point, Series } from '../types';
import { DAY, HOUR, cached, getJson } from './http';
import { OUTLOOK_DAYS, archiveParts, series, splitOutlook } from './weather';

const FLOOD = 'https://flood-api.open-meteo.com/v1/flood';
export const RIVER_KEY = 'rivier1';

/* eslint-disable @typescript-eslint/no-explicit-any */
const asList = (json: any): any[] => (Array.isArray(json) ? json : [json]);

/** Welke cel een echte rivier bij het gebied is (twee weken afvoer van hoogstens 25 cellen, een maand bewaard); of null. */
export function findRiver(area: Area, today: string): Promise<RiverCell | null> {
  return cached(`rivierproef:${area.ref}`, 30 * DAY, async () => {
    const cells = probeCells(area.bbox, area.centre);
    const list = asList(await getJson('glofas', `${FLOOD}?latitude=${cells.map((c) => c.lat).join(',')}`
      + `&longitude=${cells.map((c) => c.lon).join(',')}&daily=river_discharge&start_date=${addDays(today, -14)}&end_date=${addDays(today, -1)}`));
    return pickRiver(cells.map((c, i) => ({ ...c, values: list[i]?.daily?.river_discharge ?? [] })), area.polygons);
  });
}

/** Dagwaarden uit een antwoord van de Flood API. */
export const parseFlood = (json: any): Point[] => (json?.daily?.time ?? []).flatMap((observed_at: string, i: number) => {
  const value = json.daily.river_discharge?.[i];
  return typeof value === 'number' && Number.isFinite(value) ? [{ observed_at, value: +value.toFixed(2) }] : [];
});
/* eslint-enable @typescript-eslint/no-explicit-any */

/** De afvoer bij het gebied; leeg als er geen echte rivier dichtbij is. */
export function loadRiver(area: Area, today: string): Promise<Series[]> {
  return cached(`${RIVER_KEY}:${area.ref}:${addDays(today, -1)}`, 12 * HOUR, async () => {
    const cell = await findRiver(area, today);
    if (!cell) return [];
    const at = `latitude=${cell.lat}&longitude=${cell.lon}`;
    const url = (from: string, to: string) => `${FLOOD}?${at}&daily=river_discharge&start_date=${from}&end_date=${to}`;
    const parts = await Promise.all(archiveParts(today).map((part) => (part.frozen
      ? cached(`glofas:${at}:${part.from}:${part.to}`, 180 * DAY, () => getJson('glofas', url(part.from, part.to), { timeout: 120_000 }))
      // Het laatste stuk loopt een week door: de verwachting staat daarna los (splitOutlook).
      : getJson('glofas', url(part.from, addDays(today, OUTLOOK_DAYS - 1)), { timeout: 120_000 }))));
    const points = parts.flatMap(parseFlood);
    return [splitOutlook({ ...series('riverDischarge', points), where: { kind: 'grid', km: cell.km, points: 1 } }, today)];
  });
}
