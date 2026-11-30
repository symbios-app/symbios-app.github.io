// De voorbeeldbron: alles wat hier uitkomt is gesimuleerd (`simulated: true`).
import { addDays, toDate } from '../../../shared/dates';
import { CATALOG } from '../catalog';
import { pointIn } from '../geometry';
import type { Area, DataProvider, LatLon, Station, StationKind, VariableId } from '../types';
import { VARIABLES, referenceFor } from '../variables';
import { measuresFor } from './measures';
import { seeded } from './random';
import { START, simulate } from './series';
import { SPECIES, recordsFor } from './species';

type Boundaries = { areas: Record<string, { ha: number; bbox: number[][]; polygons: number[][][][] }> };

export function mockProvider(today = toDate(Date.now())): DataProvider {
  const until = addDays(today, -1); // de laatste volledige dag
  let areas: Promise<Area[]> | undefined;
  const memo = new Map<string, unknown>();
  const once = <T,>(key: string, make: () => T): T => {
    if (!memo.has(key)) memo.set(key, make());
    return memo.get(key) as T;
  };

  const listAreas = () => (areas ??= import('../grenzen.json').then((module) => {
    const boundaries = module.default as Boundaries;
    return CATALOG.map((info) => {
      const shape = boundaries.areas[info.slug];
      return { ...info, ha: shape.ha, bbox: shape.bbox as [LatLon, LatLon], polygons: shape.polygons as LatLon[][][] };
    });
  }));

  const find = async (slug: string) => {
    const area = (await listAreas()).find((a) => a.slug === slug);
    if (!area) throw new Error(`Onbekend gebied: ${slug}`);
    return area;
  };

  const measures = (area: Area) => once(`measures:${area.slug}`, () => measuresFor(area.slug, area.type, area.ha, until));
  const simulation = (area: Area) => once(`series:${area.slug}`, () => simulate(
    { slug: area.slug, type: area.type, latitude: (area.bbox[0][0] + area.bbox[1][0]) / 2 }, measures(area), until,
  ));

  return {
    listAreas,
    getSpecies: () => SPECIES,
    async getSeries(slug: string, id: VariableId) {
      const area = await find(slug);
      const variable = VARIABLES[id];
      const points = simulation(area)[id];
      return {
        area: slug,
        variable: id,
        unit: variable.unit,
        source: variable.source,
        resolution_m: variable.resolution_m,
        confidence_tier: variable.confidence_tier,
        updated_at: until,
        simulated: true,
        points,
        reference: referenceFor(id, area.type),
      };
    },
    async getRecords(slug) {
      const area = await find(slug);
      return once(`records:${slug}`, () => {
        const random = seeded(`places:${slug}`);
        const places = Array.from({ length: 90 }, () => pointIn(area, random.next));
        return recordsFor(slug, area.type, START, until, (roll) => places[Math.floor(roll * places.length)]);
      });
    },
    async getMeasures(slug) {
      return measures(await find(slug));
    },
    async getStations(slug) {
      const area = await find(slug);
      return once(`stations:${slug}`, () => {
        const random = seeded(`stations:${slug}`);
        const counts: [StationKind, number][] = [['groundwater', 4], ['water', 2], ['soil', 3], ['weather', 1]];
        return counts.flatMap(([kind, n]) => Array.from({ length: n }, (_, i): Station => ({
          id: `${slug}-${kind}-${i + 1}`, kind, position: pointIn(area, random.next),
        })));
      });
    },
  };
}
