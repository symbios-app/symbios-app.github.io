// Elke bron laadt apart, zodat een trage of haperende bron de rest niet tegenhoudt.
import { useMemo } from 'react';
import type { Period } from '../../../shared/aggregate';
import { localToday } from '../../../shared/dates';
import { useAsync } from '../../app/useAsync';
import { loadWells, loadWellSeries } from '../../data/live/bro';
import { SourceError } from '../../data/live/http';
import { ammoniaLevel } from '../../../shared/ammonia';
import { loadNature, loadPlantBasis } from '../../data/live/gbif';
import { HISTORY_START, loadAir, loadWeather, series } from '../../data/live/weather';
import type { Area, Series, VariableId, Well } from '../../data/types';

export const today = () => localToday();

export type Group = 'weather' | 'air' | 'nature' | 'water';
export const GROUP_OF: Record<VariableId, Group> = {
  temperature: 'weather', precipitation: 'weather', droughtDeficit: 'weather', soilTemperature: 'weather', soilMoisture: 'weather',
  maxTemperature: 'weather', evaporation: 'weather', humidity: 'weather', wind: 'weather', fireRisk: 'weather', waterBalance: 'weather', deepSoilMoisture: 'weather',
  ammonia: 'air', nitrogenDioxide: 'air', pm25: 'air',
  observations: 'nature', speciesCount: 'nature',
  groundwater: 'water',
};
export const GROUP_SOURCE: Record<Group, 'openmeteo' | 'cams' | 'gbif' | 'bro'> = { weather: 'openmeteo', air: 'cams', nature: 'gbif', water: 'bro' };

export type Loaded<T> = { data?: T; error?: { status: number | null }; loading: boolean; retry: () => void };

const asLoaded = <T,>(result: ReturnType<typeof useAsync<T>>, status: number | null): Loaded<T> => ({
  data: result.data, loading: result.loading, retry: result.retry, error: result.error ? { status } : undefined,
});

/** useAsync geeft alleen de tekst van een fout; de HTTP-status staat erin als "HTTP 429". */
const statusOf = (message?: string) => Number(/HTTP (\d{3})/.exec(message ?? '')?.[1]) || null;

function useGroup<T>(key: string, load: () => Promise<T>): Loaded<T> {
  const result = useAsync(key, async () => {
    try {
      return await load();
    } catch (e) {
      throw e instanceof SourceError ? e : new Error(String((e as Error).message));
    }
  });
  return asLoaded(result, statusOf(result.error));
}

export function useSources(area: Area, wellId: string) {
  const day = today();
  const weather = useGroup(`weer:${area.ref}`, () => loadWeather(area, day));
  const air = useGroup(`lucht:${area.ref}`, () => loadAir(area, day));
  const nature = useGroup(`natuur:${area.ref}`, () => loadNature(area, day));
  const wells = useGroup(`putten:${area.ref}`, () => loadWells(area, day));
  // Welke soorten er in het wild groeien bepaalt het kritische niveau voor ammoniak; zonder antwoord geldt 3 µg/m³.
  const plants = useGroup(`planten:${area.ref}`, () => loadPlantBasis(area, day));
  const ammonia = useMemo(() => ammoniaLevel(plants.data), [plants.data]);
  const well: Well | undefined = wells.data?.wells.find((w) => w.id === wellId) ?? wells.data?.wells[0];
  const wellSeries = useGroup(`reeks:${well?.gld ?? ''}`, async () => (well ? loadWellSeries(well, HISTORY_START) : []));

  const water = useMemo<Loaded<Series[]>>(() => ({
    loading: wells.loading || (!!well && wellSeries.loading),
    error: wells.error ?? wellSeries.error,
    retry: wells.error ? wells.retry : wellSeries.retry,
    data: wells.data && (!well || wellSeries.data)
      ? [{ ...series('groundwater', well ? wellSeries.data! : [], well?.id), ...(well ? { where: { kind: 'station' as const, km: well.km ?? null } } : {}) }]
      : undefined,
  }), [wells, well, wellSeries]);

  const groups: Record<Group, Loaded<Series[]>> = { weather, air, nature, water };
  const all = useMemo(() => {
    const out: Partial<Record<VariableId, Series>> = {};
    for (const group of [weather.data, air.data, nature.data, water.data]) for (const s of group ?? []) out[s.variable] = s;
    return out;
  }, [weather.data, air.data, nature.data, water.data]);

  // Alles voor de score opnieuw laden (na het wissen van de bewaarde antwoorden). Waarnemingen tellen niet mee.
  const reload = () => { weather.retry(); air.retry(); wells.retry(); wellSeries.retry(); };

  return { groups, series: all, wells, well, reload, plants, ammonia };
}

export type Sources = ReturnType<typeof useSources>;

export const periodKey = (p: Period) => `${p.from}:${p.to}`;
