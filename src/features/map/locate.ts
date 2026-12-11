// Waar de bezoeker is: precies via de browser (alleen met toestemming), of ongeveer via de eigen Worker
// (/api/plek, uit wat Cloudflare bij het IP-adres weet; niets bewaard). Zie docs/decisions/031-wereldwijd-meer-bronnen.md.
export type Spot = { lat: number; lon: number };

const valid = (lat: unknown, lon: unknown): lat is number =>
  typeof lat === 'number' && typeof lon === 'number' && Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 85 && Math.abs(lon) <= 180;

/** Heeft de bezoeker deze site al eerder toestemming gegeven? Dan kan het precies zonder vraag. */
export async function locationAllowed() {
  try {
    return (await navigator.permissions?.query({ name: 'geolocation' as PermissionName }))?.state === 'granted';
  } catch {
    return false;
  }
}

/** De precieze plek; de browser vraagt toestemming als die er nog niet is. null bij weigeren of geen antwoord. */
export function preciseLocation(timeout = 10_000): Promise<Spot | null> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) return Promise.resolve(null);
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve(valid(coords.latitude, coords.longitude) ? { lat: coords.latitude, lon: coords.longitude } : null),
      () => resolve(null),
      { enableHighAccuracy: false, timeout, maximumAge: 10 * 60_000 },
    );
  });
}

/** Ongeveer (±10 km), zonder vraag. Zonder Worker (vite preview) of zonder plek: null. */
export async function approximateLocation(): Promise<Spot | null> {
  try {
    const response = await fetch('/api/plek', { headers: { Accept: 'application/json' } });
    if (response.status !== 200) return null;
    const json = (await response.json()) as { lat?: unknown; lon?: unknown };
    return valid(json.lat, json.lon) ? { lat: json.lat, lon: json.lon as number } : null;
  } catch {
    return null;
  }
}

/** Precies als dat zonder vraag kan, anders ongeveer. */
export async function startLocation(): Promise<{ spot: Spot; precise: boolean } | null> {
  if (await locationAllowed()) {
    const spot = await preciseLocation();
    if (spot) return { spot, precise: true };
  }
  const spot = await approximateLocation();
  return spot ? { spot, precise: false } : null;
}
