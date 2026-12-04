// Grondwaterstanden uit de BRO. Alleen in Nederland. Per peilbuis is er één reeks; de diepte onder
// maaiveld is de maaiveldhoogte min de stand ten opzichte van NAP.
import { contains, distanceToArea, type Bbox } from '../../../shared/geo';
import { NETHERLANDS, overlaps } from '../../../shared/region';
import { STATION_MAX_KM } from '../../../shared/score';
import { addDays, toDate } from '../../../shared/dates';
import type { Area, Point, Well } from '../types';
import { DAY, cached, getJson, request } from './http';

const PDOK = 'https://api.pdok.nl/tno/bro-grondwatermonitoring-in-samenhang-karakteristieken/ogc/v1/collections';
const CSV = 'https://publiek.broservices.nl/gm/gld/v1/seriesAsCsv';

/* eslint-disable @typescript-eslint/no-explicit-any */
async function items(collection: string, bbox: string) {
  let url: string | undefined = `${PDOK}/${collection}/items?f=json&limit=1000&bbox=${bbox}`;
  const features: any[] = [];
  for (let page = 0; url && page < 4; page++) {
    const json: any = await getJson('pdok', url);
    features.push(...json.features);
    url = json.links?.find((l: any) => l.rel === 'next')?.href;
  }
  return features;
}

/** reeks → peilbuis → put; per put de reeks die het laatst is bijgewerkt. */
export function joinWells(wells: any[], tubes: any[], seriesList: any[]): Well[] {
  const byId = new Map(wells.map((w) => [w.properties.bro_id, w]));
  const tubeByKey = new Map(tubes.map((t) => [t.properties.gm_gmw_monitoringtube_pk, t.properties]));
  const best = new Map<string, Well>();
  for (const { properties: p } of seriesList) {
    const tube: any = tubeByKey.get(p.gm_gmw_monitoringtube_fk);
    const well: any = tube && byId.get(tube.gmw_bro_id);
    const ground = well?.properties.ground_level_position;
    // Zonder maaiveldhoogte is er geen diepte onder maaiveld te berekenen.
    if (!well || typeof ground !== 'number' || !p.research_last_date || !p.research_first_date) continue;
    const found: Well = {
      id: well.properties.bro_id, gld: p.bro_id, ground,
      lon: well.geometry.coordinates[0], lat: well.geometry.coordinates[1],
      first: String(p.research_first_date).slice(0, 10), last: String(p.research_last_date).slice(0, 10), km: 0,
    };
    const current = best.get(found.id);
    if (!current || found.last > current.last || (found.last === current.last && found.first < current.first)) best.set(found.id, found);
  }
  return [...best.values()];
}

/** Eerst de reeksen met een meting in de afgelopen week, dan de laatste 3 maanden, dan het laatste jaar; daarbinnen de langste. */
export function rankWells(wells: Well[], today: string) {
  const week = addDays(today, -7);
  const month3 = addDays(today, -92);
  const year = addDays(today, -365);
  const score = (w: Well) => (w.last >= week ? 3 : w.last >= month3 ? 2 : w.last >= year ? 1 : 0);
  return [...wells].sort((a, b) => score(b) - score(a) || a.first.localeCompare(b.first) || b.last.localeCompare(a.last));
}

const grow = ([[s, w], [n, e]]: Bbox, by: number): Bbox => [[s - by, w - by], [n + by, e + by]];

export type Wells = {
  wells: Well[];
  /** true: er ligt geen put in het gebied; dit zijn putten er vlakbij. */
  nearby: boolean;
  /** true: het gebied ligt buiten Nederland, waar de BRO geen putten heeft. */
  abroad?: boolean;
};

export function loadWells(area: Area, today: string): Promise<Wells> {
  // Buiten Nederland heeft de BRO niets: dan ook niets vragen.
  if (!overlaps(area.bbox, NETHERLANDS)) return Promise.resolve({ wells: [], nearby: false, abroad: true });
  return cached(`putten2:${area.ref}`, 7 * DAY, async () => {
    // Eerst binnen het gebied, anders tot ongeveer 3 km eromheen.
    for (const margin of [0, 0.03]) {
      const [[s, w], [n, e]] = grow(area.bbox, margin);
      const bbox = [w, s, e, n].map((v) => v.toFixed(4)).join(',');
      const [wells, tubes, list] = await Promise.all(['gm_gmw', 'gm_gmw_monitoringtube', 'gm_gld'].map((c) => items(c, bbox)));
      const joined = joinWells(wells, tubes, list);
      const found = margin ? joined : joined.filter((x) => contains(area.polygons, x.lat, x.lon));
      if (!found.length) continue;
      const measured = found.map((w) => ({ ...w, km: +distanceToArea(area.polygons, w.lat, w.lon).toFixed(2) }));
      // Putten die dichtbij genoeg zijn voor de score eerst; daarbinnen de volgorde van rankWells.
      const ranked = rankWells(measured, today).sort((a, b) => Number(a.km > STATION_MAX_KM) - Number(b.km > STATION_MAX_KM));
      return { wells: ranked.slice(0, 12), nearby: margin > 0 };
    }
    return { wells: [], nearby: false };
  });
}

/** CSV van de BRO ("Tijdstip, … Waarde [m] …") naar de gemiddelde diepte onder maaiveld per dag. */
export function parseSeriesCsv(csv: string, ground: number, from: string): Point[] {
  const [head, ...lines] = csv.trim().split(/\r?\n/);
  const columns = head.split(',').flatMap((name, i) => (name.includes('Waarde') ? [i] : []));
  const days = new Map<string, { sum: number; n: number }>();
  for (const line of lines) {
    const cells = line.split(',');
    const time = +cells[0];
    if (!Number.isFinite(time) || !cells[0]) continue;
    const raw = columns.map((i) => cells[i]).find((v) => v !== '' && v != null && Number.isFinite(+v));
    if (raw == null) continue;
    const date = toDate(time);
    if (date < from) continue;
    const day = days.get(date) ?? { sum: 0, n: 0 };
    day.sum += ground - Number(raw);
    day.n++;
    days.set(date, day);
  }
  return [...days].sort(([a], [b]) => a.localeCompare(b)).map(([observed_at, { sum, n }]) => ({ observed_at, value: +(sum / n).toFixed(3) }));
}

export function loadWellSeries(well: Well, from: string): Promise<Point[]> {
  return cached(`reeks:${well.gld}`, DAY, async () =>
    parseSeriesCsv(await (await request('bro', `${CSV}/${well.gld}`, { timeout: 90_000 })).text(), well.ground, from));
}
