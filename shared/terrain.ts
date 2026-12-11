// Hoogte, helling en ligging van een gebied uit een hoogtemodel (Copernicus DEM, 90 m), op een regelmatig raster van
// hoogstens 10 × 10 punten: één aanvraag. Pure functies; zie docs/decisions/031-wereldwijd-meer-bronnen.md.
import { contains, type Bbox, type Polygon } from './geo';

/** Resolutie van het hoogtemodel: dichter op elkaar heeft geen zin. */
export const DEM_METRES = 90;
const MAX_SIDE = 10;
/** Een helling alleen als de punten hoogstens zo ver uit elkaar liggen; over grotere afstanden zegt hij weinig. */
export const SLOPE_MAX_STEP = 300;
/** Vlakker dan dit (graden) heeft geen ligging. */
export const FLAT_DEGREES = 2;

const metresPerDegree = (lat: number) => ({ x: 111_320 * Math.cos((lat * Math.PI) / 180), y: 110_570 });

export type TerrainGrid = { lats: number[]; lons: number[]; /** Afstand tussen de punten in meter. */ step: number };

/** Een raster over het kader van het gebied, rond het midden, met gelijke stappen in meter. */
export function terrainGrid([[s, w], [n, e]]: Bbox): TerrainGrid {
  const k = metresPerDegree((s + n) / 2);
  const width = (e - w) * k.x;
  const height = (n - s) * k.y;
  const step = Math.max(DEM_METRES, Math.max(width, height) / (MAX_SIDE - 1));
  const count = (size: number) => Math.min(MAX_SIDE, Math.max(3, Math.round(size / step) + 1));
  const along = (middle: number, n: number, perDegree: number) =>
    Array.from({ length: n }, (_, i) => +(middle + ((i - (n - 1) / 2) * step) / perDegree).toFixed(6));
  return { lats: along((s + n) / 2, count(height), k.y), lons: along((w + e) / 2, count(width), k.x), step };
}

/** De punten van het raster, rij voor rij van zuid naar noord, elke rij van west naar oost. */
export const gridCoordinates = (grid: TerrainGrid) => grid.lats.flatMap((lat) => grid.lons.map((lon) => ({ lat, lon })));

export type Aspect = 'N' | 'E' | 'S' | 'W' | 'flat' | 'mixed';
export type Terrain = {
  /** Gemiddelde, laagste en hoogste hoogte (m boven zeeniveau). */
  mean: number; min: number; max: number;
  /** Gemiddelde helling in graden, en welke kant de hellingen op kijken; null als de punten te ver uit elkaar liggen. */
  slope: number | null;
  aspect: Aspect | null;
  step: number;
  points: number;
};

type Side = 'N' | 'E' | 'S' | 'W';

/** Welke kant een helling op kijkt (de richting naar beneden), in graden vanaf het noorden. */
export const aspectDegrees = (dzEast: number, dzNorth: number) => ((Math.atan2(-dzEast, -dzNorth) * 180) / Math.PI + 360) % 360;
const quarter = (degrees: number): Side => (['N', 'E', 'S', 'W'] as const)[Math.round(degrees / 90) % 4];

/**
 * Uit de hoogtes van het raster (in de volgorde van gridCoordinates): de hoogte over de punten in het gebied, en de
 * helling (centrale verschillen) op de punten met vier buren. Is het meeste vlak: 'flat'; overheerst geen kant: 'mixed'.
 */
export function terrainOf(grid: TerrainGrid, elevations: (number | null)[], polygons: Polygon[]): Terrain | null {
  const nx = grid.lons.length;
  const at = (i: number, j: number) => {
    // Buiten het raster is er geen buur (anders zou de oostrand het begin van de volgende rij lezen).
    if (i < 0 || j < 0 || i >= grid.lats.length || j >= nx) return null;
    const v = elevations[i * nx + j];
    return typeof v === 'number' && Number.isFinite(v) ? v : null;
  };
  const inside = (i: number, j: number) => contains(polygons, grid.lats[i], grid.lons[j]);
  const cells = grid.lats.flatMap((_, i) => grid.lons.map((__, j) => ({ i, j, z: at(i, j), inside: inside(i, j) })))
    .filter((c): c is { i: number; j: number; z: number; inside: boolean } => c.z !== null);
  if (!cells.length) return null;
  const own = cells.some((c) => c.inside) ? cells.filter((c) => c.inside) : cells;
  const heights = own.map((c) => c.z);
  const mean = heights.reduce((a, b) => a + b, 0) / heights.length;
  const base = { mean: +mean.toFixed(1), min: Math.min(...heights), max: Math.max(...heights), step: Math.round(grid.step), points: heights.length };
  if (grid.step > SLOPE_MAX_STEP) return { ...base, slope: null, aspect: null };

  const slopes: { degrees: number; aspect: number }[] = [];
  for (const c of own) {
    const east = at(c.i, c.j + 1), west = at(c.i, c.j - 1), north = at(c.i + 1, c.j), south = at(c.i - 1, c.j);
    if (east === null || west === null || north === null || south === null) continue;
    const dzEast = (east - west) / (2 * grid.step);
    const dzNorth = (north - south) / (2 * grid.step);
    slopes.push({ degrees: (Math.atan(Math.hypot(dzEast, dzNorth)) * 180) / Math.PI, aspect: aspectDegrees(dzEast, dzNorth) });
  }
  if (!slopes.length) return { ...base, slope: null, aspect: null };
  const slope = +(slopes.reduce((a, s) => a + s.degrees, 0) / slopes.length).toFixed(1);
  const sloped = slopes.filter((s) => s.degrees >= FLAT_DEGREES);
  if (sloped.length * 2 < slopes.length) return { ...base, slope, aspect: 'flat' };
  const counts = new Map<Side, number>();
  for (const s of sloped) counts.set(quarter(s.aspect), (counts.get(quarter(s.aspect)) ?? 0) + 1);
  const [best, n] = [...counts].sort((a, b) => b[1] - a[1])[0];
  // Een kant overheerst pas bij minstens 40% van de hellende punten; anders kijkt het gebied alle kanten op.
  return { ...base, slope, aspect: n / sloped.length >= 0.4 ? best : 'mixed' };
}
