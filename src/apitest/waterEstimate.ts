// Pure rekenfuncties voor de grondwaterkaart.
export type Level = { id: string; lat: number; lon: number; v: number; t: number }; // v = m onder maaiveld
export const YEAR = 365 * 24 * 3_600_000;

const metres = (aLat: number, aLon: number, bLat: number, bLon: number) =>
  Math.hypot((aLat - bLat) * 111_320, (aLon - bLon) * 111_320 * Math.cos((aLat * Math.PI) / 180));

/**
 * Gewogen gemiddelde (1/afstand²) van de metingen binnen `radius` meter.
 * Geeft null buiten bereik; `alpha` loopt van 1 (dichtbij) naar 0 (aan de rand van het bereik).
 */
export function estimate(levels: Level[], lat: number, lon: number, radius: number) {
  let sum = 0, weight = 0, nearest = Infinity;
  for (const p of levels) {
    const d = metres(lat, lon, p.lat, p.lon);
    if (d >= radius) continue;
    nearest = Math.min(nearest, d);
    // Vloeiend naar nul aan de rand, zodat er geen harde cirkels ontstaan.
    const w = ((radius - d) / radius) ** 2 / Math.max(d, 25) ** 2;
    sum += w * p.v;
    weight += w;
  }
  if (!weight) return null;
  return { value: sum / weight, alpha: Math.min(1, (2 * (radius - nearest)) / radius) };
}

/** Verdeel de keuze over het gebied: eerst uit elk vakje één put, dan de tweede, enzovoort. */
export function spread<T extends { lat: number; lon: number }>(items: T[], cells = 10): T[] {
  if (!items.length) return [];
  const lats = items.map((i) => i.lat), lons = items.map((i) => i.lon);
  const south = Math.min(...lats), west = Math.min(...lons);
  const h = (Math.max(...lats) - south) / cells || 1, w = (Math.max(...lons) - west) / cells || 1;
  const buckets = new Map<string, T[]>();
  for (const item of items) {
    const key = `${Math.min(cells - 1, Math.floor((item.lat - south) / h))}:${Math.min(cells - 1, Math.floor((item.lon - west) / w))}`;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key)!.push(item);
  }
  const queue: T[] = [];
  for (let round = 0; queue.length < items.length; round++) {
    for (const bucket of buckets.values()) if (bucket[round]) queue.push(bucket[round]);
  }
  return queue;
}
