// Ongeveer waar de bezoeker is, uit wat Cloudflare bij het IP-adres weet (request.cf). Geen externe aanroep, niets
// bewaard of gelogd, afgerond op 0,1° (±10 km). Alleen om de kaart op /gebieden in de buurt te laten beginnen
// (docs/decisions/031-wereldwijd-meer-bronnen.md).
import { Hono } from 'hono';

type Cf = { latitude?: unknown; longitude?: unknown };

export function placeOf(cf: Cf | undefined): { lat: number; lon: number } | null {
  if (typeof cf?.latitude !== 'string' || typeof cf.longitude !== 'string' || !cf.latitude || !cf.longitude) return null;
  const lat = Number(cf.latitude);
  const lon = Number(cf.longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 85 || Math.abs(lon) > 180) return null;
  // Precies 0 en 0 is wat Cloudflare geeft als het niets weet.
  if (lat === 0 && lon === 0) return null;
  const round = (v: number) => Math.round(v * 10) / 10;
  return { lat: round(lat), lon: round(lon) };
}

export const place = new Hono();

place.get('/', (c) => {
  const found = placeOf((c.req.raw as Request & { cf?: Cf }).cf);
  c.header('Cache-Control', 'private, no-store');
  return found ? c.json(found) : c.body(null, 204);
});
