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

/**
 * De `k` punten die zo ver mogelijk uit elkaar liggen: begin in het midden en kies steeds het punt
 * dat het verst van alle gekozen punten ligt. Een grotere k begint met dezelfde keuze.
 */
export function farthest<T extends { lat: number; lon: number }>(items: T[], k: number): T[] {
  if (!items.length || k <= 0) return [];
  const midLat = items.reduce((sum, i) => sum + i.lat, 0) / items.length;
  const midLon = items.reduce((sum, i) => sum + i.lon, 0) / items.length;
  let next = 0;
  items.forEach((p, i) => {
    if (metres(p.lat, p.lon, midLat, midLon) < metres(items[next].lat, items[next].lon, midLat, midLon)) next = i;
  });
  // Per punt de afstand tot het dichtstbijzijnde gekozen punt; -1 = al gekozen.
  const gap = items.map(() => Infinity);
  const chosen: T[] = [];
  while (chosen.length < Math.min(k, items.length)) {
    const pick = items[next];
    chosen.push(pick);
    gap[next] = -1;
    let best = -1;
    items.forEach((p, i) => {
      if (gap[i] < 0) return;
      gap[i] = Math.min(gap[i], metres(p.lat, p.lon, pick.lat, pick.lon));
      if (best < 0 || gap[i] > gap[best]) best = i;
    });
    next = best;
  }
  return chosen;
}
