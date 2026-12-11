// Gemeten luchtkwaliteit bij het dichtstbijzijnde achtergrondstation van Luchtmeetnet (RIVM en partners), als tweede
// lijn naast het model (CAMS). Bron: https://api.luchtmeetnet.nl/open_api, geen sleutel, CORS open, hoogstens 100
// aanvragen per 5 minuten en 7 dagen per aanvraag. Daarom per hele week één aanvraag: afgelopen weken lang bewaard en
// gedeeld door gebieden bij hetzelfde station, alleen de lopende week elk uur opnieuw. Telt niet mee in de score.
// Zie docs/decisions/024-luchtmeetnet.md.
import { NETHERLANDS, insideBox } from '../../../shared/region';
import { dailyMeans, nearestStation, weekBlocks, type Formula, type Hourly, type Station } from '../../../shared/stations';
import type { Area, Point } from '../types';
import { DAY, HOUR, SourceError, cached, getJson } from './http';
import { loadOpenAq } from './openaq';

export const LUCHTMEETNET_API = 'https://api.luchtmeetnet.nl/open_api';

export type StationVariable = 'nitrogenDioxide' | 'pm25' | 'ammonia';
export type StationAir = {
  variable: StationVariable; number: string; name: string; km: number; points: Point[];
  /** Luchtmeetnet in Nederland, OpenAQ elders. */
  source?: 'luchtmeetnet' | 'openaq';
};

const FORMULA: Record<StationVariable, Formula> = { nitrogenDioxide: 'NO2', pm25: 'PM25', ammonia: 'NH3' };

let list: Promise<Station[]> | undefined;
/** De stations met ligging (public/data/luchtmeetnet.json, gemaakt met scripts/luchtmeetnet.mjs). */
function stations(): Promise<Station[]> {
  list ??= fetch('/data/luchtmeetnet.json')
    .then((r) => (r.ok ? r.json() : Promise.reject(new SourceError('luchtmeetnet', r.status, 'http'))))
    .then((json: { stations: Station[] }) => json.stations)
    .catch((e) => {
      list = undefined;
      throw e;
    });
  return list;
}

type Row = { timestamp_measured_start: string; value: number | null };

function week(number: string, formula: Formula, block: { from: string; to: string; current: boolean }): Promise<Hourly[]> {
  return cached(`luchtmeetnet:${number}:${formula}:${block.from}`, block.current ? HOUR : 30 * DAY, async () => {
    const hours: Hourly[] = [];
    for (let page = 1, last = 1; page <= last; page++) {
      const json = await getJson<{ data: Row[]; pagination?: { last_page?: number } }>('luchtmeetnet', `${LUCHTMEETNET_API}/measurements?station_number=${number}`
        + `&formula=${formula}&start=${block.from}T00:00:00Z&end=${block.to}T00:00:00Z&page=${page}&order_by=timestamp_measured&order_direction=asc`);
      last = Math.min(json.pagination?.last_page ?? 1, 4);
      for (const h of json.data ?? []) hours.push({ timestamp_measured_start: h.timestamp_measured_start, value: h.value });
    }
    return hours;
  });
}

/**
 * Daggemiddelden van de laatste ±5 weken per stof, van het dichtstbijzijnde achtergrondstation binnen 25 km. In
 * Nederland Luchtmeetnet, elders OpenAQ (via de Worker); geen station dichtbij = niets. Lukt geen enkele stof, dan is de
 * bron niet bereikbaar.
 */
export async function loadStationAir(area: Area, today: string): Promise<StationAir[]> {
  if (!insideBox(area.centre.lat, area.centre.lon, NETHERLANDS)) return loadOpenAq(area);
  const all = await stations();
  const blocks = weekBlocks(today);
  const results = await Promise.allSettled((Object.keys(FORMULA) as StationVariable[]).map(async (variable): Promise<StationAir | null> => {
    const near = nearestStation(all, area.polygons, FORMULA[variable]);
    if (!near) return null;
    const weeks = await Promise.all(blocks.map((block) => week(near.station.number, FORMULA[variable], block)));
    const points = dailyMeans(weeks.flat()).filter((p) => p.observed_at <= today);
    return points.length ? { variable, number: near.station.number, name: near.station.name, km: near.km, points, source: 'luchtmeetnet' } : null;
  }));
  const found = results.flatMap((r) => (r.status === 'fulfilled' && r.value ? [r.value] : []));
  const failure = results.find((r): r is PromiseRejectedResult => r.status === 'rejected');
  if (failure && !found.length) throw failure.reason;
  return found;
}
