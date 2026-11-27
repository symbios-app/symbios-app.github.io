// Zuinig omgaan met de Open-Meteo-limiet: meetpunten op een vast raster en een bewaarde waarde per punt.
export type Bounds = { south: number; west: number; north: number; east: number };
export type Grid = {
  rows: number; cols: number; dLat: number; dLon: number;
  points: { lat: number; lon: number }[]; // rij voor rij, van zuid naar noord
  bounds: [[number, number], [number, number]];
};

const LADDER = [1, 1.25, 1.6, 2, 2.5, 3.2, 4, 5, 6.4, 8, 10];
/** Rond omhoog naar een vaste stapgrootte, zodat een iets ander beeld hetzelfde raster geeft. */
export function niceDegrees(raw: number) {
  const unit = 10 ** Math.floor(Math.log10(raw));
  return +(unit * LADDER.find((m) => m * unit >= raw * 0.999999)!).toPrecision(3);
}

/** Hooguit n × n punten die het beeld bedekken, steeds op veelvouden van de stap. */
export function fixedGrid(view: Bounds, n: number): Grid {
  const axis = (from: number, to: number) => {
    const step = niceDegrees((to - from) / (n - 2));
    const first = Math.floor(from / step);
    const count = Math.min(n, Math.floor(to / step) - first + 1);
    return { step, first, count, centres: Array.from({ length: count }, (_, i) => +((first + i + 0.5) * step).toFixed(5)) };
  };
  const lat = axis(view.south, view.north);
  const lon = axis(view.west, view.east);
  return {
    rows: lat.count, cols: lon.count, dLat: lat.step, dLon: lon.step,
    points: lat.centres.flatMap((a) => lon.centres.map((o) => ({ lat: a, lon: o }))),
    bounds: [[lat.first * lat.step, lon.first * lon.step], [(lat.first + lat.count) * lat.step, (lon.first + lon.count) * lon.step]],
  };
}

type Entry = [value: number | null, unit: string, expires: number];
const STORE = 'meteo-kaartpunten';
const MAX_ENTRIES = 4000;
let memory: Record<string, Entry> | null = null;

function load() {
  if (!memory) {
    try { memory = JSON.parse(localStorage.getItem(STORE) ?? '{}'); } catch { memory = {}; }
  }
  return memory!;
}

export function readPoint(key: string, now = Date.now()) {
  const entry = load()[key];
  return entry && entry[2] > now ? { value: entry[0], unit: entry[1] } : null;
}

export function writePoints(points: [string, number | null, string][], ttlMs: number, now = Date.now()) {
  const store = load();
  for (const [key, value, unit] of points) store[key] = [value, unit, now + ttlMs];
  // Verlopen punten weg; bij te veel ook de punten die het eerst verlopen.
  const keep = Object.entries(store).filter(([, e]) => e[2] > now).sort((a, b) => b[1][2] - a[1][2]).slice(0, MAX_ENTRIES);
  memory = Object.fromEntries(keep);
  try { localStorage.setItem(STORE, JSON.stringify(memory)); } catch { /* vol of geblokkeerd: alleen geheugen */ }
}
