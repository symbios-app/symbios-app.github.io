// Standen van putten ophalen voor de grondwaterkaart.
import { latestLevel } from './Bro';
import { keep } from './idb';
import type { Well } from './sources';
import type { Level } from './waterEstimate';

export { YEAR, estimate, spread, type Level } from './waterEstimate';

/** Laatste stand van een put, een dag bewaard (ook "geen reeks", zodat we niet blijven vragen). */
export const levelOf = (well: Well) => keep(`gws:${well.id}`, 24 * 3_600_000, async (): Promise<Level | null> => {
  const last = await latestLevel(well);
  return last ? { id: well.id, lat: well.lat, lon: well.lon, v: last.v, t: last.t } : null;
});

/** Haalt standen op, drie tegelijk, en meldt tussentijds wat er binnen is. */
export async function loadLevels(wells: Well[], onProgress: (found: Level[], done: number) => void, stopped: () => boolean) {
  const queue = [...wells];
  const found: Level[] = [];
  let done = 0;
  await Promise.all([0, 1, 2].map(async () => {
    for (let w = queue.shift(); w && !stopped(); w = queue.shift()) {
      const level = await levelOf(w).catch(() => null);
      if (level) found.push(level);
      done++;
      if (!stopped() && (done % 4 === 0 || done === wells.length)) onProgress([...found], done);
    }
  }));
}
