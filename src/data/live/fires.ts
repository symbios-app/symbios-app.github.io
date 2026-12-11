// Brandhaarden van de laatste tien dagen in of tot 1 km om het gebied: NASA FIRMS via onze Worker (de MAP_KEY blijft daar;
// docs/decisions/031-wereldwijd-meer-bronnen.md). Een halfuur bewaard, per kader op het raster van 0,05°.
import { addDays } from '../../../shared/dates';
import { FIRE_DAYS, fireDays, firesBox, firesNear, type Fire } from '../../../shared/fires';
import type { Area, Series } from '../types';
import { HOUR, cached, request } from './http';
import { workerFeatures } from './symbios';
import { series } from './weather';

export type NearFire = Fire & { km: number };
export type Fires = { fires: NearFire[]; series: Series[] };

/** null als de koppeling (nog) niet aanstaat of het gebied te groot is (meer dan 3° per zijde). */
export async function loadFires(area: Area, today: string): Promise<Fires | null> {
  const box = firesBox(area.bbox);
  if (!box || !(await workerFeatures()).fires) return null;
  const all = await cached(`branden:${box.flat().join(',')}`, HOUR / 2, async () => {
    const res = await request('symbios', `/api/fires?bbox=${box.flat().join(',')}`, { retries: 0 });
    return ((await res.json()) as { fires: Fire[] }).fires;
  });
  const near = firesNear(all, area.polygons);
  return { fires: near, series: [series('fires', fireDays(near, addDays(today, -(FIRE_DAYS - 1)), today))] };
}
