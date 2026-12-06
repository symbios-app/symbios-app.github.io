// Oppervlaktewater: de laatste meting bij het dichtstbijzijnde meetpunt van Rijkswaterstaat, via onze Worker (de dienst
// kent geen CORS; docs/decisions/028-meer-gegevens.md). Per meetpunt één aanvraag, een uur bewaard. Telt niet mee in de score.
import { WATER_MEASURES, nearestWaterPoints, type WaterPoint, type WaterReading } from '../../../shared/water';
import type { Area } from '../types';
import { HOUR, SourceError, cached, request } from './http';
import { workerFeatures } from './symbios';

export type SurfaceReading = WaterReading & { point: string; km: number };
/** `near`: hoeveel grootheden een meetpunt binnen bereik hebben; `readings`: die met een meting van de afgelopen week. */
export type SurfaceWater = { near: number; readings: SurfaceReading[] };

let list: Promise<WaterPoint[]> | undefined;
/** De meetpunten die nog meten (public/data/rws-meetpunten.json, gemaakt met scripts/rws-meetpunten.mjs). */
function points(): Promise<WaterPoint[]> {
  list ??= fetch('/data/rws-meetpunten.json')
    .then((r) => (r.ok ? r.json() : Promise.reject(new SourceError('symbios', r.status, 'http'))))
    .then((json: { points: WaterPoint[] }) => json.points)
    .catch((e) => {
      list = undefined;
      throw e;
    });
  return list;
}

function latest(code: string): Promise<WaterReading[]> {
  return cached(`rws:${code}`, HOUR, async () => {
    // Niet opnieuw proberen: een 503 is hier meestal de daglimiet.
    const res = await request('symbios', `/api/water/${encodeURIComponent(code)}`, { retries: 0 });
    return ((await res.json()) as { readings: WaterReading[] }).readings;
  });
}

/** `null` als de koppeling (nog) niet aanstaat. */
export async function loadSurfaceWater(area: Area): Promise<SurfaceWater | null> {
  if (!(await workerFeatures()).water) return null;
  const near = nearestWaterPoints(await points(), area.polygons);
  const codes = [...new Set(Object.values(near).map((n) => n.point.code))];
  const answers = new Map(await Promise.all(codes.map(async (code) => [code, await latest(code)] as const)));
  const readings = WATER_MEASURES.flatMap((measure) => {
    const n = near[measure];
    const reading = n && answers.get(n.point.code)?.find((r) => r.measure === measure && r.status === 'ok');
    return n && reading ? [{ ...reading, point: n.point.name, km: n.km }] : [];
  });
  return { near: Object.keys(near).length, readings };
}
