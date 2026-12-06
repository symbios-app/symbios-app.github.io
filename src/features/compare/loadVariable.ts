// Eén meetwaarde van een plek ophalen, zonder de rest van het dashboard.
import { loadWells, loadWellSeries } from '../../data/live/bro';
import { loadNature } from '../../data/live/gbif';
import { loadSatellite } from '../../data/live/satellite';
import { HISTORY_START, loadAir, loadClimate, loadWeather, series as toSeries } from '../../data/live/weather';
import type { Area, Series, VariableId } from '../../data/types';
import { GROUP_OF, today } from '../dashboard/useSources';

export async function loadVariable(area: Area, id: VariableId): Promise<Series> {
  const day = today();
  const group = GROUP_OF[id];
  if (group === 'water') {
    const { wells } = await loadWells(area, day);
    return toSeries('groundwater', wells[0] ? await loadWellSeries(wells[0], HISTORY_START) : [], wells[0]?.id);
  }
  if (group === 'satellite') {
    const all = await loadSatellite(area, day);
    return all?.find((s) => s.variable === id) ?? toSeries(id, []);
  }
  const all = group === 'weather' ? await loadWeather(area, day) : group === 'climate' ? await loadClimate(area, day) : group === 'air' ? await loadAir(area, day) : await loadNature(area, day);
  return all.find((s) => s.variable === id)!;
}
