// Sentinel-2 via de Copernicus Statistical API: gemiddelde groenheid (NDVI) en kroonvocht (NDMI) per gebied, per tien
// dagen, zonder beelden. Pure functies voor de Worker en de site; zie docs/decisions/022-satelliet.md.
import { simplify, type Point, type Polygon } from './geo';

/** Eerste jaar: vanaf 2017 vliegen Sentinel-2A en -2B samen (een opname per 2–3 dagen). */
export const SATELLITE_START = 2017;
/** Hooguit zoveel pixels in het kader: een jaar kost dan hooguit ±4 processing units. */
export const MAX_PIXELS = 4096;
/** Band 11 (SWIR) is 20 m; fijner heeft geen zin. */
export const MIN_RESOLUTION_M = 20;
/** Minstens dit deel van het gebied moet wolkenvrij zijn, anders telt de periode niet. */
export const MIN_CLEAR = 0.3;
const M_PER_DEG = 111_320;
const MAX_POINTS = 1000;

/** Een gebied als GeoJSON-MultiPolygon-coördinaten ([lengte, breedte]), alleen buitenranden, afgerond op ±10 m. */
export type Shape = Point[][][];

const round = (v: number) => Math.round(v * 1e4) / 1e4;
const ringArea = (ring: Point[]) => {
  let sum = 0;
  for (let i = 0; i < ring.length - 1; i++) sum += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
  return Math.abs(sum / 2);
};
const closed = (ring: Point[]) => {
  const [first, last] = [ring[0], ring.at(-1)!];
  return first[0] === last[0] && first[1] === last[1] ? ring : [...ring, first];
};

/** De vorm die de site meestuurt: vereenvoudigd tot hooguit `budget` punten, zodat dezelfde plek dezelfde vorm geeft. */
export function shapeOf(polygons: Polygon[], budget = 300, maxParts = 20): Shape {
  const outers = polygons.map(([outer]) => outer).sort((a, b) => ringArea(b) - ringArea(a)).slice(0, maxParts);
  for (let tolerance = 0.00005; ; tolerance *= 1.6) {
    const rings = outers.map((r) => simplify(r, tolerance)).filter((r) => r.length >= 4);
    if (rings.reduce((n, r) => n + r.length, 0) <= budget || tolerance > 1) {
      return rings.map((r) => [closed(r.map(([x, y]) => [round(x), round(y)] as Point))]);
    }
  }
}

/** Controleert een vorm van buiten (de Worker vertrouwt de site niet) en rondt hem af. */
export function checkShape(input: unknown): Shape {
  const fail = (why: string): never => { throw new RangeError(`Ongeldige vorm: ${why}.`); };
  if (!Array.isArray(input) || input.length === 0 || input.length > 50) fail('1 tot 50 vlakken');
  let points = 0;
  const shape = (input as unknown[]).map((polygon) => {
    if (!Array.isArray(polygon) || polygon.length !== 1) fail('per vlak alleen een buitenrand');
    const ring = (polygon as unknown[])[0];
    if (!Array.isArray(ring) || ring.length < 4) fail('een rand heeft minstens 4 punten');
    points += (ring as unknown[]).length;
    return [closed((ring as unknown[]).map((p) => {
      if (!Array.isArray(p) || p.length !== 2) fail('punten als [lengte, breedte]');
      const [x, y] = p as unknown[];
      if (typeof x !== 'number' || typeof y !== 'number' || !(Math.abs(x) <= 180) || !(Math.abs(y) <= 90)) fail('coördinaten buiten bereik');
      return [round(x as number), round(y as number)] as Point;
    }))];
  });
  if (points > MAX_POINTS) fail(`hooguit ${MAX_POINTS} punten`);
  return shape;
}

export type Grid = {
  /** Resolutie in graden (CRS84), zoals de API die vraagt. */
  resx: number; resy: number;
  /** Dezelfde resolutie in meters. */
  metres: number;
  pixels: number;
  /** Welk deel van het kader binnen het gebied valt. */
  inside: number;
};

/** Zo grof als nodig om onder MAX_PIXELS te blijven, nooit fijner dan 20 m. */
export function gridOf(shape: Shape): Grid {
  let s = 90, w = 180, n = -90, e = -180;
  for (const [ring] of shape) for (const [x, y] of ring) { s = Math.min(s, y); n = Math.max(n, y); w = Math.min(w, x); e = Math.max(e, x); }
  const kx = M_PER_DEG * Math.cos((((s + n) / 2) * Math.PI) / 180);
  const width = Math.max((e - w) * kx, 1), height = Math.max((n - s) * M_PER_DEG, 1);
  const metres = Math.max(MIN_RESOLUTION_M, Math.sqrt((width * height) / MAX_PIXELS));
  const box = (e - w) * (n - s);
  return {
    resx: metres / kx, resy: metres / M_PER_DEG, metres: Math.round(metres),
    pixels: Math.ceil(width / metres) * Math.ceil(height / metres),
    inside: box > 0 ? Math.min(1, shape.reduce((sum, [ring]) => sum + ringArea(ring), 0) / box) : 1,
  };
}

/**
 * Bovengrens voor de processing units van één aanvraag (CDSE): kader / 512², vier banden / 3, en elke opname telt
 * (hooguit één per twee dagen, met de overlap van banen). Nooit minder dan 0,01 per opname.
 */
export const estimateUnits = (pixels: number, days: number) =>
  Math.max(0.01, pixels / 512 ** 2) * (4 / 3) * Math.ceil(days / 2);

/**
 * Per pixel: alleen begroeiing (SCL 4) en kale grond (SCL 5) tellen; wolken, schaduw, sneeuw, water en onbekend vallen
 * weg. Per tien dagen de minst bewolkte opname.
 */
export const EVALSCRIPT = `//VERSION=3
function setup() {
  return {
    input: [{ bands: ["B04", "B08", "B11", "SCL", "dataMask"] }],
    output: [
      { id: "ndvi", bands: 1, sampleType: "FLOAT32" },
      { id: "ndmi", bands: 1, sampleType: "FLOAT32" },
      { id: "dataMask", bands: 1 }
    ]
  };
}
function evaluatePixel(s) {
  var a = s.B08 + s.B04, b = s.B08 + s.B11;
  var clear = s.dataMask === 1 && (s.SCL === 4 || s.SCL === 5) && a > 0 && b > 0;
  return { ndvi: [a > 0 ? (s.B08 - s.B04) / a : 0], ndmi: [b > 0 ? (s.B08 - s.B11) / b : 0], dataMask: [clear ? 1 : 0] };
}`;

/** De aanvraag voor één periode [from, to) (JJJJ-MM-DD), in stukken van tien dagen. */
export function statisticsRequest(shape: Shape, grid: Grid, from: string, to: string) {
  return {
    input: {
      bounds: { geometry: { type: 'MultiPolygon', coordinates: shape }, properties: { crs: 'http://www.opengis.net/def/crs/OGC/1.3/CRS84' } },
      data: [{ type: 'sentinel-2-l2a', dataFilter: { maxCloudCoverage: 60, mosaickingOrder: 'leastCC' } }],
    },
    aggregation: {
      timeRange: { from: `${from}T00:00:00Z`, to: `${to}T00:00:00Z` },
      aggregationInterval: { of: 'P10D', lastIntervalBehavior: 'SHORTEN' },
      evalscript: EVALSCRIPT,
      resx: grid.resx,
      resy: grid.resy,
    },
  };
}

/** Eén stuk van tien dagen: gemiddelde NDVI en NDMI over de wolkenvrije pixels, en welk deel wolkenvrij was. */
export type Interval = { from: string; to: string; ndvi: number; ndmi: number; clear: number; pixels: number };

const statsOf = (entry: any, id: string) => entry?.outputs?.[id]?.bands?.B0?.stats; // eslint-disable-line @typescript-eslint/no-explicit-any
const finite = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** Leest het antwoord; stukken met te weinig wolkenvrije pixels vallen weg. */
export function parseStatistics(json: any, grid: Grid): Interval[] { // eslint-disable-line @typescript-eslint/no-explicit-any
  if (!Array.isArray(json?.data)) throw new Error('onverwacht antwoord');
  const out: Interval[] = [];
  for (const entry of json.data) {
    const ndvi = statsOf(entry, 'ndvi'), ndmi = statsOf(entry, 'ndmi');
    const from = String(entry?.interval?.from ?? '').slice(0, 10), to = String(entry?.interval?.to ?? '').slice(0, 10);
    const meanV = finite(ndvi?.mean), meanM = finite(ndmi?.mean), total = finite(ndvi?.sampleCount), empty = finite(ndvi?.noDataCount);
    if (meanV === null || meanM === null || total === null || empty === null || !from || !to) continue;
    const pixels = total - empty;
    const clear = Math.min(1, pixels / Math.max(1, total * grid.inside));
    if (pixels < 10 || clear < MIN_CLEAR) continue;
    const r = (v: number) => Math.round(v * 1000) / 1000;
    out.push({ from, to, ndvi: r(meanV), ndmi: r(meanM), clear: Math.round(clear * 100) / 100, pixels });
  }
  return out;
}

const middle = (i: Interval) => {
  const a = Date.parse(`${i.from}T00:00:00Z`), b = Date.parse(`${i.to}T00:00:00Z`);
  return new Date((a + b) / 2).toISOString().slice(0, 10);
};

/** Maandwaarden: per maand (van het midden van elk stuk) het gemiddelde, gewogen naar het aantal wolkenvrije pixels. */
export function monthlyIndices(intervals: Interval[]): { month: string; ndvi: number; ndmi: number }[] {
  const months = new Map<string, { v: number; m: number; w: number }>();
  for (const i of intervals) {
    const month = middle(i).slice(0, 7);
    const sum = months.get(month) ?? { v: 0, m: 0, w: 0 };
    sum.v += i.ndvi * i.pixels; sum.m += i.ndmi * i.pixels; sum.w += i.pixels;
    months.set(month, sum);
  }
  return [...months].sort(([a], [b]) => a.localeCompare(b))
    .map(([month, s]) => ({ month, ndvi: Math.round((s.v / s.w) * 1000) / 1000, ndmi: Math.round((s.m / s.w) * 1000) / 1000 }));
}
