// Eén meetwaarde van een plek ophalen, zonder de rest van het dashboard.
import { loadObservations, loadSpeciesYears } from '../../data/live/gbif';
import { loadRiver } from '../../data/live/river';
import { loadSatellite } from '../../data/live/satellite';
import { HISTORY_START, loadAir, loadClimate, loadWeather, series as toSeries } from '../../data/live/weather';
import { loadWells, loadWellSeries } from '../../data/live/wells';
import type { Area, Series, VariableId } from '../../data/types';
import { GROUP_OF, today } from '../dashboard/useSources';

export async function loadVariable(area: Area, id: VariableId): Promise<Series> {
  const day = today();
  const group = GROUP_OF[id];
  if (group === 'water') {
    const { wells } = await loadWells(area, day);
    const well = wells[0];
    return { ...toSeries('groundwater', well ? await loadWellSeries(well, HISTORY_START) : [], well?.id), ...(well ? { source: well.source ?? 'bro' } : {}) };
  }
  if (group === 'river') return (await loadRiver(area, day))[0] ?? toSeries(id, []);
  if (group === 'satellite') {
    const all = await loadSatellite(area, day);
    return all?.find((s) => s.variable === id) ?? toSeries(id, []);
  }
  const all = group === 'weather' ? await loadWeather(area, day) : group === 'climate' ? await loadClimate(area, day) : group === 'air' ? await loadAir(area, day)
    : group === 'species' ? await loadSpeciesYears(area, day) : await loadObservations(area, day);
  return all.find((s) => s.variable === id)!;
}
