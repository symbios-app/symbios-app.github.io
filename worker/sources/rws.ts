/**
 * Rijkswaterstaat, DD-API 2.0 (waterwebservices). Zie docs/decisions/028-meer-gegevens.md.
 *  Adres:     https://ddapi20-waterwebservices.rijkswaterstaat.nl/ONLINEWAARNEMINGENSERVICES/OphalenLaatsteWaarnemingen (POST, JSON)
 *  Sleutel:   geen.  CORS: nee (daarom via de Worker).
 *  Limiet:    niet gepubliceerd; de documentatie was op 6-12-2026 niet bereikbaar. In api_quota voorzichtig 20/min, 1000/dag.
 *  Licentie:  geen beperkingen (Nationaal Georegister, "Landelijk zoet en zoutwatermeetnet"). Bron vermelden: Rijkswaterstaat.
 *  Metingen:  elke 10 minuten, nog niet gecontroleerd. Tier 2 (meetpunt).
 * Per meetpunt één aanvraag met alleen de reeksen uit public/data/rws-meetpunten.json; een uur bewaard.
 */
import { latestReadings, latestRequest, type WaterPoint, type WaterReading } from '../../shared/water';
import { guarded, type GuardResult, type GuardStore } from '../lib/guard';
import list from '../../public/data/rws-meetpunten.json';

export const LATEST_URL = 'https://ddapi20-waterwebservices.rijkswaterstaat.nl/ONLINEWAARNEMINGENSERVICES/OphalenLaatsteWaarnemingen';
export const WATER_TTL = 3600;

export type RwsDeps = { store: GuardStore; fetch: typeof fetch; now: () => number };

const POINTS = new Map((list.points as WaterPoint[]).map((p) => [p.code, p]));

/** Alleen meetpunten uit de lijst: zo bestaat er een vast, klein aantal cache-sleutels. */
export const waterPoint = (code: string) => POINTS.get(code);

export function latestAt(deps: RwsDeps, point: WaterPoint): Promise<GuardResult<WaterReading[]>> {
  return guarded(deps.store, {
    key: `rws:laatste:${point.code}`,
    source: 'rws',
    ttlSeconds: WATER_TTL,
    request: (signal) => deps.fetch(LATEST_URL, {
      method: 'POST', signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(latestRequest(point)),
    }),
    // 204: het meetpunt heeft niets; dat is een antwoord, geen storing.
    parse: async (res) => (res.status === 204 ? [] : latestReadings(await res.json(), point, deps.now())),
  });
}
