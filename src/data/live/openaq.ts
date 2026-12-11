// Gemeten luchtkwaliteit buiten Nederland: het dichtstbijzijnde referentiestation van OpenAQ tot 25 km, via onze Worker
// (OpenAQ vraagt een sleutel en kent geen CORS; docs/decisions/031-wereldwijd-meer-bronnen.md). Een uur bewaard.
import { distanceToArea } from '../../../shared/geo';
import type { Area, Point } from '../types';
import { HOUR, cached, request } from './http';
import type { StationAir } from './luchtmeetnet';
import { workerFeatures } from './symbios';

type Answer = {
  stations: { variable: 'nitrogenDioxide' | 'pm25'; id: number; name: string; provider: string; lat: number; lon: number; points: Point[] }[];
};

/** Leeg als de koppeling (nog) niet aanstaat of er geen station in de buurt is. */
export async function loadOpenAq(area: Area): Promise<StationAir[]> {
  if (!(await workerFeatures()).air) return [];
  return cached(`openaq:${area.ref}`, HOUR, async () => {
    const { lat, lon } = area.centre;
    // Niet opnieuw proberen: een 503 is hier meestal de limiet.
    const res = await request('symbios', `/api/air?lat=${lat.toFixed(4)}&lon=${lon.toFixed(4)}`, { retries: 0 });
    const json = (await res.json()) as Answer;
    return json.stations.map((s) => ({
      variable: s.variable, number: String(s.id), name: s.provider ? `${s.name} (${s.provider})` : s.name,
      km: +distanceToArea(area.polygons, s.lat, s.lon).toFixed(1), points: s.points, source: 'openaq' as const,
    }));
  });
}
