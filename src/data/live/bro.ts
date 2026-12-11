// Grondwaterstanden uit de BRO. Alleen in Nederland. Per peilbuis is er één reeks; de diepte onder
// maaiveld is de maaiveldhoogte min de stand ten opzichte van NAP. Het kiezen van putten staat in wells.ts.
import type { Bbox } from '../../../shared/geo';
import { toDate } from '../../../shared/dates';
import type { Point, Well } from '../types';
import { getJson, request } from './http';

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
      first: String(p.research_first_date).slice(0, 10), last: String(p.research_last_date).slice(0, 10), km: 0, source: 'bro',
    };
    const current = best.get(found.id);
    if (!current || found.last > current.last || (found.last === current.last && found.first < current.first)) best.set(found.id, found);
  }
  return [...best.values()];
}

/** De putten met een reeks in een rechthoek ([[zuid, west], [noord, oost]]). */
export async function broWellsIn([[s, w], [n, e]]: Bbox): Promise<Well[]> {
  const bbox = [w, s, e, n].map((v) => v.toFixed(4)).join(',');
  const [wells, tubes, list] = await Promise.all(['gm_gmw', 'gm_gmw_monitoringtube', 'gm_gld'].map((c) => items(c, bbox)));
  return joinWells(wells, tubes, list);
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

export const loadBroSeries = async (well: Well, from: string): Promise<Point[]> =>
  parseSeriesCsv(await (await request('bro', `${CSV}/${well.gld}`, { timeout: 90_000 })).text(), well.ground ?? 0, from);
