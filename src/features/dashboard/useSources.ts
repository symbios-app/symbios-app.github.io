// Elke bron laadt apart, zodat een trage of haperende bron de rest niet tegenhoudt.
import { useMemo, useState } from 'react';
import type { Period } from '../../../shared/aggregate';
import { localToday } from '../../../shared/dates';
import { useAsync } from '../../app/useAsync';
import { loadWells, loadWellSeries } from '../../data/live/bro';
import { SourceError } from '../../data/live/http';
import { ammoniaLevel } from '../../../shared/ammonia';
import { loadNature, loadPlantBasis } from '../../data/live/gbif';
import { loadStationAir, type StationAir } from '../../data/live/luchtmeetnet';
import { loadSatellite } from '../../data/live/satellite';
import { HISTORY_START, loadAir, loadClimate, loadWeather, series } from '../../data/live/weather';
import type { Area, Series, VariableId, Well } from '../../data/types';

export const today = () => localToday();

export type Group = 'weather' | 'climate' | 'air' | 'nature' | 'water' | 'satellite';
export const GROUP_OF: Record<VariableId, Group> = {
  temperature: 'weather', precipitation: 'weather', droughtDeficit: 'weather', soilTemperature: 'weather', soilMoisture: 'weather',
  maxTemperature: 'weather', minTemperature: 'climate', sunshine: 'climate', evaporation: 'weather', humidity: 'weather', wind: 'weather', fireRisk: 'weather', waterBalance: 'weather', deepSoilMoisture: 'weather',
  ammonia: 'air', nitrogenDioxide: 'air', pm25: 'air',
  observations: 'nature', speciesCount: 'nature',
  groundwater: 'water',
  ndvi: 'satellite', ndmi: 'satellite',
};
export const GROUP_SOURCE: Record<Group, 'openmeteo' | 'cams' | 'gbif' | 'bro' | 'sentinel2'> = {
  weather: 'openmeteo', climate: 'openmeteo', air: 'cams', nature: 'gbif', water: 'bro', satellite: 'sentinel2',
};

/**
 * Alleen op het tabblad Klimaat en weer geladen (vorst en zon). Analyse en grenzen laten ze weg, zodat hun uitkomst niet
 * afhangt van welke tab eerst open was.
 */
export const onlyOnClimateTab = (id: VariableId) => GROUP_OF[id] === 'climate';

const NONE: Series[] = [];
const NO_STATIONS: StationAir[] = [];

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

/**
 * Pas laden als iemand ernaar kijkt: `satellite` (Sentinel-2, een jaar kost processing units van een gedeeld dagquotum),
 * `stations` (Luchtmeetnet, alleen op de tab Lucht) en `climate` (vorst en zon: een tweede Open-Meteo-aanvraag, alleen op
 * Klimaat en weer). Eenmaal geladen blijft het staan.
 */
export function useSources(area: Area, wellId: string, want: { satellite?: boolean; stations?: boolean; climate?: boolean } = {}) {
  const day = today();
  const [climateWanted, setClimateWanted] = useState(!!want.climate);
  if (want.climate && !climateWanted) setClimateWanted(true);
  const [satelliteWanted, setSatelliteWanted] = useState(!!want.satellite);
  if (want.satellite && !satelliteWanted) setSatelliteWanted(true);
  const [stationsWanted, setStationsWanted] = useState(!!want.stations);
  if (want.stations && !stationsWanted) setStationsWanted(true);
  // Gemeten bij een meetstation: los van de groepen, telt niet mee in de score.
  const stations = useGroup(stationsWanted ? `meetnet:${area.ref}` : '', async () => (stationsWanted ? loadStationAir(area, day) : NO_STATIONS));
  // null: de koppeling met Copernicus staat (nog) niet aan.
  const satelliteRaw = useGroup(satelliteWanted ? `satelliet:${area.ref}` : '', async () => (satelliteWanted ? loadSatellite(area, day) : NONE));
  const { data: raw, loading: rawLoading, error: rawError, retry: rawRetry } = satelliteRaw;
  const satelliteOff = raw === null;
  // Niet gevraagd of niet ingesteld: een lege groep, zodat niets erop wacht.
  const satellite = useMemo<Loaded<Series[]>>(() => ({
    loading: satelliteWanted && rawLoading, error: rawError, retry: rawRetry,
    data: !satelliteWanted || raw === null ? NONE : raw,
  }), [raw, rawLoading, rawError, rawRetry, satelliteWanted]);
  const weather = useGroup(`weer:${area.ref}`, () => loadWeather(area, day));
  // Vorst en zon pas na het weer: samen zouden ze bij een nieuwe plek de minuutgrens van Open-Meteo (600) raken.
  const climateNow = climateWanted && !weather.loading;
  const climateRaw = useGroup(climateNow ? `klimaat:${area.ref}` : '', async () => (climateNow ? loadClimate(area, day) : NONE));
  const climate = useMemo<Loaded<Series[]>>(() => (climateWanted && !climateNow ? { ...climateRaw, loading: true, data: undefined } : climateRaw),
    [climateRaw, climateWanted, climateNow]);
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

  const groups: Record<Group, Loaded<Series[]>> = { weather, climate, air, nature, water, satellite };
  const all = useMemo(() => {
    const out: Partial<Record<VariableId, Series>> = {};
    for (const group of [weather.data, climate.data, air.data, nature.data, water.data, satellite.data]) for (const s of group ?? []) out[s.variable] = s;
    return out;
  }, [weather.data, climate.data, air.data, nature.data, water.data, satellite.data]);

  // Alles voor de score opnieuw laden (na het wissen van de bewaarde antwoorden). Waarnemingen tellen niet mee.
  const reload = () => { weather.retry(); air.retry(); wells.retry(); wellSeries.retry(); };

  return { groups, series: all, wells, well, reload, plants, ammonia, satelliteOff, stations };
}

export type Sources = ReturnType<typeof useSources>;

export const periodKey = (p: Period) => `${p.from}:${p.to}`;
