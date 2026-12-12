// Elke bron laadt apart, zodat een trage of haperende bron de rest niet tegenhoudt.
import { useMemo, useState } from 'react';
import type { Period } from '../../../shared/aggregate';
import { localToday } from '../../../shared/dates';
import { useAsync } from '../../app/useAsync';
import { SourceError } from '../../data/live/http';
import { ammoniaLevel } from '../../../shared/ammonia';
import { loadObservations, loadPlantBasis, loadSpeciesYears } from '../../data/live/gbif';
import { loadFires } from '../../data/live/fires';
import { loadStationAir } from '../../data/live/luchtmeetnet';
import { loadRiver } from '../../data/live/river';
import { loadSatellite } from '../../data/live/satellite';
import { HISTORY_START, loadAir, loadClimate, loadWeather, series } from '../../data/live/weather';
import { loadWells, loadWellSeries, scoreWells, seriesKey, wellSourcesFor } from '../../data/live/wells';
import type { Area, Point, Series, SourceId, VariableId, Well } from '../../data/types';

export const today = () => localToday();

export type Group = 'weather' | 'climate' | 'air' | 'nature' | 'species' | 'water' | 'river' | 'satellite';
export const GROUP_OF: Record<VariableId, Group> = {
  temperature: 'weather', precipitation: 'weather', droughtDeficit: 'weather', soilTemperature: 'weather', soilMoisture: 'weather',
  maxTemperature: 'weather', minTemperature: 'climate', sunshine: 'climate', evaporation: 'weather', humidity: 'weather', wind: 'weather', fireRisk: 'weather', waterBalance: 'weather', deepSoilMoisture: 'weather',
  ammonia: 'air', nitrogenDioxide: 'air', pm25: 'air',
  observations: 'nature', speciesCount: 'species',
  groundwater: 'water', riverDischarge: 'river',
  ndvi: 'satellite', ndmi: 'satellite',
};
export const GROUP_SOURCE: Record<Group, SourceId> = {
  weather: 'openmeteo', climate: 'openmeteo', air: 'cams', nature: 'gbif', species: 'gbif', water: 'bro', river: 'glofas', satellite: 'sentinel2',
};

/** De bron van een groep op deze plek: de peilbuizen komen van de BRO, Hub'Eau of de USGS. */
export const groupSource = (group: Group, area: Area): SourceId => (group === 'water' ? wellSourcesFor(area.bbox)[0] ?? 'bro' : GROUP_SOURCE[group]);

/**
 * Alleen op het tabblad Klimaat en weer geladen (vorst en zon). Analyse en grenzen laten ze weg, zodat hun uitkomst niet
 * afhangt van welke tab eerst open was.
 */
export const onlyOnClimateTab = (id: VariableId) => GROUP_OF[id] === 'climate';

const NONE: Series[] = [];
const NO_POINTS: Point[][] = [];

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
 * Pas laden als iemand ernaar kijkt: `satellite` (Sentinel-2, een jaar kost processing units van een gedeeld dagquotum)
 * en `climate` (vorst en zon: een tweede Open-Meteo-aanvraag, alleen op Klimaat en weer). Eenmaal geladen blijft het staan.
 */
export function useSources(area: Area, wellId: string, want: { satellite?: boolean; climate?: boolean } = {}) {
  const day = today();
  const [climateWanted, setClimateWanted] = useState(!!want.climate);
  if (want.climate && !climateWanted) setClimateWanted(true);
  const [satelliteWanted, setSatelliteWanted] = useState(!!want.satellite);
  if (want.satellite && !satelliteWanted) setSatelliteWanted(true);
  // Gemeten bij een luchtmeetstation (Luchtmeetnet of OpenAQ): een eigen maatstaf in de score, naast het model.
  const stations = useGroup(`meetnet:${area.ref}`, () => loadStationAir(area, day));
  // Brandhaarden (NASA FIRMS via de Worker); null als de koppeling niet aanstaat.
  // Brandhaarden: alleen voor de kaart, niet in de score.
  const { data: fireData, retry: firesRetry } = useGroup(`branden:${area.ref}`, () => loadFires(area));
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
  // De rivier pas na het weer, en vorst en zon pas na beide: samen zouden ze bij een nieuwe plek de minuutgrens van
  // Open-Meteo (600) raken.
  const riverNow = !weather.loading;
  const riverRaw = useGroup(riverNow ? `rivier:${area.ref}` : '', async () => (riverNow ? loadRiver(area, day) : NONE));
  const river = useMemo<Loaded<Series[]>>(() => (riverNow ? riverRaw : { ...riverRaw, loading: true, data: undefined }), [riverRaw, riverNow]);
  const climateNow = climateWanted && !weather.loading && !river.loading;
  const climateRaw = useGroup(climateNow ? `klimaat:${area.ref}` : '', async () => (climateNow ? loadClimate(area, day) : NONE));
  const climate = useMemo<Loaded<Series[]>>(() => (climateWanted && !climateNow ? { ...climateRaw, loading: true, data: undefined } : climateRaw),
    [climateRaw, climateWanted, climateNow]);
  const air = useGroup(`lucht:${area.ref}`, () => loadAir(area, day));
  const wells = useGroup(`putten:${area.ref}`, () => loadWells(area, day));
  // GBIF in volgorde van belang (één rij per bron): eerst de planten, want die bepalen het kritische niveau voor
  // ammoniak in de score (zonder antwoord 3 µg/m³); dan de lichte maandtelling; de zware soorttelling als laatste.
  const plants = useGroup(`planten:${area.ref}`, () => loadPlantBasis(area, day));
  const nature = useGroup(`natuur:${area.ref}`, () => loadObservations(area, day));
  const species = useGroup(`soortjaren:${area.ref}`, () => loadSpeciesYears(area, day));
  const ammonia = useMemo(() => ammoniaLevel(plants.data), [plants.data]);
  const well: Well | undefined = wells.data?.wells.find((w) => w.id === wellId) ?? wells.data?.wells[0];
  const wellSeries = useGroup(well ? seriesKey(well) : '', async () => (well ? loadWellSeries(well, HISTORY_START) : []));
  // Voor de score alle putten in of vlak bij het gebied (hoogstens vijf), elk tegen zijn eigen eerdere jaren. Een put die
  // niet laadt valt weg; de gekozen put meldt zijn eigen fout.
  const members = useMemo(() => scoreWells(wells.data?.wells ?? []), [wells.data]);
  const memberSeries = useGroup(members.length ? `putreeksen:${members.map(seriesKey).join('|')}` : '', async () => {
    const loaded = await Promise.allSettled(members.map((w) => loadWellSeries(w, HISTORY_START)));
    return loaded.flatMap((r) => (r.status === 'fulfilled' && r.value.length ? [r.value] : []));
  });
  const memberPoints = members.length ? memberSeries.data : NO_POINTS;
  // Tegel en grafiek wachten alleen op de gekozen put; de score wacht ook op de andere putten (`membersLoading`).
  const membersLoading = members.length > 0 && memberSeries.loading;

  const water = useMemo<Loaded<Series[]>>(() => ({
    loading: wells.loading || (!!well && wellSeries.loading),
    error: wells.error ?? wellSeries.error,
    retry: wells.error ? wells.retry : wellSeries.retry,
    data: wells.data && (!well || wellSeries.data)
      ? [{
        ...series('groundwater', well ? wellSeries.data! : [], well?.id),
        ...(well ? { where: { kind: 'station' as const, km: well.km ?? null }, source: well.source ?? 'bro' } : {}),
        ...(well && (well.source ?? 'bro') === 'bro' && typeof well.ground === 'number' ? { ground: well.ground } : {}),
        ...(memberPoints?.length ? { members: memberPoints } : {}),
      }]
      : undefined,
  }), [wells, well, wellSeries, memberPoints]);

  const groups: Record<Group, Loaded<Series[]>> = { weather, climate, air, nature, species, water, river, satellite };
  const all = useMemo(() => {
    const out: Partial<Record<VariableId, Series>> = {};
    for (const group of [weather.data, climate.data, air.data, nature.data, species.data, water.data, river.data, satellite.data]) for (const s of group ?? []) out[s.variable] = s;
    return out;
  }, [weather.data, climate.data, air.data, nature.data, species.data, water.data, river.data, satellite.data]);

  // Alles voor de score opnieuw laden (na het wissen van de bewaarde antwoorden). Waarnemingen tellen niet mee.
  const reload = () => {
    weather.retry(); air.retry(); wells.retry(); wellSeries.retry(); memberSeries.retry(); river.retry(); stations.retry(); firesRetry();
  };

  return { groups, series: all, wells, well, membersLoading, reload, plants, ammonia, satelliteOff, stations, fires: fireData ?? undefined };
}

export type Sources = ReturnType<typeof useSources>;

export const periodKey = (p: Period) => `${p.from}:${p.to}`;
