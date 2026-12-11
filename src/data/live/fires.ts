// Brandhaarden van de laatste tien dagen in of tot 1 km om het gebied: NASA FIRMS via onze Worker (de MAP_KEY blijft daar;
// docs/decisions/031-wereldwijd-meer-bronnen.md). Een halfuur bewaard, per kader op het raster van 0,05°.
import { firesBox, firesNear, type Fire } from '../../../shared/fires';
import type { Area } from '../types';
import { HOUR, cached, request } from './http';
import { workerFeatures } from './symbios';

export type NearFire = Fire & { km: number };

/** Alleen voor de kaart, niet in de score. null als de koppeling (nog) niet aanstaat of het gebied te groot is (meer dan 3° per zijde). */
export async function loadFires(area: Area): Promise<NearFire[] | null> {
  const box = firesBox(area.bbox);
  if (!box || !(await workerFeatures()).fires) return null;
  const all = await cached(`branden:${box.flat().join(',')}`, HOUR / 2, async () => {
    const res = await request('symbios', `/api/fires?bbox=${box.flat().join(',')}`, { retries: 0 });
    return ((await res.json()) as { fires: Fire[] }).fires;
  });
  return firesNear(all, area.polygons);
}
