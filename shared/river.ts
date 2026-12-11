// Rivierafvoer uit GloFAS (Open-Meteo Flood API, cellen van 0,05°): welke cel bij een gebied hoort. Alleen een echte
// rivier telt: kleine stroompjes zijn in GloFAS onbetrouwbaar (docs/decisions/031-wereldwijd-meer-bronnen.md).
import { distanceToArea, type Bbox, type Polygon } from './geo';

/** Celgrootte van GloFAS v4 in graden. */
export const RIVER_CELL = 0.05;
/** Een cel telt bij een gemiddelde afvoer vanaf dit aantal m³/s. */
export const RIVER_MIN_FLOW = 10;
/** En hoogstens één cel (±5 km) buiten het gebied. */
export const RIVER_MAX_KM = 5;
/** Hoogstens zoveel cellen per richting in de proef. */
const MAX_CELLS = 5;

/** Het midden van de cel waar een coördinaat in valt. */
export const cellCentre = (x: number) => +((Math.floor(x / RIVER_CELL + 1e-9) + 0.5) * RIVER_CELL).toFixed(3);

/** De middens van cellen langs één as: het gebied plus één cel eromheen, hoogstens vijf rond het midden. */
function axis(from: number, to: number, centre: number) {
  const first = cellCentre(from) - RIVER_CELL;
  const last = cellCentre(to) + RIVER_CELL;
  const all: number[] = [];
  for (let x = first; x <= last + 1e-9; x += RIVER_CELL) all.push(+x.toFixed(3));
  if (all.length <= MAX_CELLS) return all;
  const mid = all.indexOf(cellCentre(centre));
  const start = Math.max(0, Math.min(all.length - MAX_CELLS, (mid < 0 ? Math.floor(all.length / 2) : mid) - Math.floor(MAX_CELLS / 2)));
  return all.slice(start, start + MAX_CELLS);
}

/** De cellen voor de proef: het gebied en één cel eromheen (hoogstens 5 × 5). */
export function probeCells([[s, w], [n, e]]: Bbox, centre: { lat: number; lon: number }): { lat: number; lon: number }[] {
  const lats = axis(s, n, centre.lat);
  const lons = axis(w, e, centre.lon);
  return lats.flatMap((lat) => lons.map((lon) => ({ lat, lon })));
}

export type RiverProbe = { lat: number; lon: number; values: (number | null)[] };
export type RiverCell = { lat: number; lon: number; mean: number; km: number };

/** De cel met de grootste gemiddelde afvoer, als die groot genoeg is en dicht genoeg bij het gebied ligt; anders null. */
export function pickRiver(probes: RiverProbe[], polygons: Polygon[]): RiverCell | null {
  let best: RiverCell | null = null;
  for (const p of probes) {
    const values = p.values.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
    if (values.length < 7) continue;
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    if (mean < RIVER_MIN_FLOW || (best && mean <= best.mean)) continue;
    const km = distanceToArea(polygons, p.lat, p.lon);
    if (km <= RIVER_MAX_KM) best = { lat: p.lat, lon: p.lon, mean: +mean.toFixed(1), km: +km.toFixed(2) };
  }
  return best;
}
