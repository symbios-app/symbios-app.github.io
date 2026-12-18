// Weer en bodem (ERA5 via Open-Meteo) en lucht (CAMS via Open-Meteo) op het middelpunt van een gebied.
import { secondsToHours } from '../../../shared/climate';
import { addDays } from '../../../shared/dates';
import { fireIndex } from '../../../shared/fwi';
import { distanceToArea, samplePoints } from '../../../shared/geo';
import { growingSeason } from '../../../shared/region';
import type { Area, Placement, Point, Series, VariableId } from '../types';
import { VARIABLES } from '../variables';
import { DAY, HOUR, cached, getJson } from './http';

export const HISTORY_START = '2016-01-01';
export const AIR_START = '2022-01-01';

export function series(variable: VariableId, points: Point[], note?: string): Series {
  const { unit, source, resolution_m, confidence_tier } = VARIABLES[variable];
  return { variable, unit, source, resolution_m, confidence_tier, points, note };
}

/** Punten op ±1 km afgerond: genoeg voor een model van 9 km, en zo delen buren de cache. */
export const gridPoints = (points: Area['centre'][]) =>
  `latitude=${points.map((p) => p.lat.toFixed(2)).join(',')}&longitude=${points.map((p) => p.lon.toFixed(2)).join(',')}`;

/** Grote gebieden krijgen meer modelpunten (tot 4), in één aanvraag. */
export const modelPoints = (area: Area) => samplePoints(area.polygons, area.centre, area.ha);

/* eslint-disable @typescript-eslint/no-explicit-any */
/** Bij één punt geeft Open-Meteo een object, bij meer een lijst. */
const asList = (json: any): any[] => (Array.isArray(json) ? json : [json]);

/** Hoe ver de gebruikte modelcellen van het gebied liggen (de verste telt). */
export function placementOf(area: Area, located: any[]): Placement {
  const known = located.filter((l) => typeof l?.latitude === 'number' && typeof l?.longitude === 'number');
  const km = known.length === located.length && known.length
    ? Math.max(...known.map((l) => distanceToArea(area.polygons, l.latitude, l.longitude)))
    : null;
  return { kind: 'grid', km: km === null ? null : +km.toFixed(2), points: located.length };
}

/** Reeksen van meerdere punten per dag middelen (per variabele, in dezelfde volgorde). */
export function averageSeries(lists: Series[][]): Series[] {
  if (lists.length === 1) return lists[0];
  return lists[0].map((first, i) => {
    const days = new Map<string, number[]>();
    for (const list of lists) for (const p of list[i].points) days.set(p.observed_at, [...(days.get(p.observed_at) ?? []), p.value]);
    const points = [...days].sort(([a], [b]) => a.localeCompare(b))
      .map(([observed_at, v]) => ({ observed_at, value: +(v.reduce((a, b) => a + b, 0) / v.length).toFixed(3) }));
    return { ...first, points };
  });
}
/* eslint-enable @typescript-eslint/no-explicit-any */

const toPoints = (dates: string[], values: (number | null)[] | undefined, convert = (v: number) => v): Point[] =>
  dates.flatMap((observed_at, i) => (values?.[i] == null ? [] : [{ observed_at, value: +convert(values[i]!).toFixed(3) }]));

/** Neerslag min verdamping per dag. */
export function waterBalance(dates: string[], rain: (number | null)[] | undefined, evaporation: (number | null)[] | undefined): Point[] {
  return dates.flatMap((observed_at, i) => (rain?.[i] == null || evaporation?.[i] == null ? [] : [{ observed_at, value: +(rain[i]! - evaporation[i]!).toFixed(2) }]));
}

/** Brandrisico (FWI) per dag uit de dagwaarden van het weermodel (zie shared/fwi.ts). */
export function fireRisk(d: any, latitude?: number): Point[] { // eslint-disable-line @typescript-eslint/no-explicit-any
  if (!d.temperature_2m_max || !d.relative_humidity_2m_min || !d.wind_speed_10m_max) return [];
  const days = (d.time as string[]).map((date, i) => ({
    date, temperature: d.temperature_2m_max[i] ?? Number.NaN, humidity: d.relative_humidity_2m_min[i] ?? Number.NaN,
    wind: d.wind_speed_10m_max[i] ?? Number.NaN, rain: d.precipitation_sum?.[i] ?? Number.NaN,
  }));
  return fireIndex(days, undefined, latitude).map((f) => ({ observed_at: f.date, value: +f.fwi.toFixed(2) }));
}

/**
 * Neerslagtekort: verdamping min neerslag, opgeteld over het groeiseizoen (nooit onder nul): van 1 april tot
 * 1 oktober, op het zuidelijk halfrond van 1 oktober tot 1 april.
 */
export function droughtDeficit(dates: string[], rain: (number | null)[], evaporation: (number | null)[], latitude = 0): Point[] {
  let sum = 0;
  return dates.flatMap((date, i) => {
    if (!growingSeason(Number(date.slice(5, 7)), latitude)) {
      sum = 0;
      return [{ observed_at: date, value: 0 }];
    }
    if (rain[i] == null || evaporation[i] == null) return [];
    sum = Math.max(0, sum + evaporation[i]! - rain[i]!);
    return [{ observed_at: date, value: +sum.toFixed(1) }];
  });
}

export function parseArchive(json: any): Series[] { // eslint-disable-line @typescript-eslint/no-explicit-any
  const d = json.daily;
  return [
    series('temperature', toPoints(d.time, d.temperature_2m_mean)),
    series('precipitation', toPoints(d.time, d.precipitation_sum)),
    series('droughtDeficit', droughtDeficit(d.time, d.precipitation_sum, d.et0_fao_evapotranspiration, json.latitude)),
    series('soilTemperature', toPoints(d.time, d.soil_temperature_0_to_7cm_mean)),
    // m³ water per m³ grond → volumeprocent.
    series('soilMoisture', toPoints(d.time, d.soil_moisture_0_to_7cm_mean, (v) => v * 100)),
    series('deepSoilMoisture', toPoints(d.time, d.soil_moisture_28_to_100cm_mean, (v) => v * 100)),
    series('maxTemperature', toPoints(d.time, d.temperature_2m_max)),
    series('evaporation', toPoints(d.time, d.et0_fao_evapotranspiration)),
    series('waterBalance', waterBalance(d.time, d.precipitation_sum, d.et0_fao_evapotranspiration)),
    series('humidity', toPoints(d.time, d.relative_humidity_2m_mean)),
    series('wind', toPoints(d.time, d.wind_speed_10m_max)),
    series('fireRisk', fireRisk(d, json.latitude)),
  ];
}

/** Wat de verwachting (api.open-meteo.com) ook levert, in dezelfde betekenis; bodemlagen verschillen en blijven weg. */
const RECENT = [
  'temperature_2m_mean', 'precipitation_sum', 'et0_fao_evapotranspiration',
  'temperature_2m_max', 'relative_humidity_2m_min', 'relative_humidity_2m_mean', 'wind_speed_10m_max',
] as const;
/** Tien dagvelden: Open-Meteo telt tot tien velden als één aanvraag. */
const DAILY = [
  ...RECENT, 'soil_temperature_0_to_7cm_mean', 'soil_moisture_0_to_7cm_mean', 'soil_moisture_28_to_100cm_mean',
] as const;
/** Uit het archief alleen; de verwachting heeft andere bodemlagen. */
const ARCHIVE_ONLY: VariableId[] = ['soilMoisture', 'soilTemperature', 'deepSoilMoisture'];

/**
 * Het ERA5-archief loopt ±5 dagen achter (die dagen zijn null). Vul ze aan uit de verwachting van
 * Open-Meteo; geeft de eerste aangevulde dag terug, of null.
 */
export function fillRecent(daily: any, recent: any, keys: readonly string[] = RECENT): string | null { // eslint-disable-line @typescript-eslint/no-explicit-any
  if (!recent?.time) return null;
  // Het eerste veld bepaalt of een dag er is.
  const probe = keys[0];
  let last = daily.time.length - 1;
  while (last >= 0 && daily[probe][last] == null) last--;
  const byDate = new Map<string, number>(recent.time.map((d: string, i: number) => [d, i]));
  let first: string | null = null;
  for (let i = last + 1; i < daily.time.length; i++) {
    const j = byDate.get(daily.time[i]);
    if (j === undefined || recent[probe]?.[j] == null) continue;
    for (const key of keys) if (daily[key]) daily[key][i] = recent[key]?.[j] ?? null;
    first ??= daily.time[i];
  }
  return first;
}

/**
 * Zet de komende dagen uit de verwachting achter het archief, zodat brandrisico en neerslagtekort doorlopen. Ze worden
 * daarna weer afgesplitst (`splitOutlook`): een verwachting is geen meting.
 */
export function appendOutlook(daily: any, recent: any, today: string, fields: readonly string[] = DAILY, keys: readonly string[] = RECENT) { // eslint-disable-line @typescript-eslint/no-explicit-any
  if (!recent?.time) return;
  const known = new Set<string>(daily.time);
  recent.time.forEach((date: string, j: number) => {
    if (date < today || known.has(date) || recent[keys[0]]?.[j] == null) return;
    daily.time.push(date);
    for (const key of fields) if (daily[key]) daily[key].push(keys.includes(key) ? recent[key]?.[j] ?? null : null);
  });
}

/** Punten vanaf vandaag gaan naar `outlook`; de rest blijft de meetreeks. */
export function splitOutlook(s: Series, today: string): Series {
  const at = s.points.findIndex((p) => p.observed_at >= today);
  if (at < 0) return s;
  return { ...s, points: s.points.slice(0, at), outlook: s.points.slice(at) };
}

/** Cachesleutel van het weer; hoger bij een andere vorm van het antwoord (ook gebruikt door "opnieuw berekenen"). */
export const WEATHER_KEY = 'weer4';

/** Dagen vooruit uit de verwachting, vandaag meegeteld. Met 7 dagen terug blijft het 14 dagen: één aanvraag. */
export const OUTLOOK_DAYS = 7;

export type ArchivePart = { from: string; to: string; frozen: boolean };

/**
 * Het archief in drie stukken. ERA5 is na ±3 maanden definitief (ERA5T wordt dan vervangen): alles tot het eind van de
 * maand vóór die van 92 dagen terug verandert niet meer en wordt lang bewaard. De hele jaren daarvoor zijn één stuk (dat
 * verandert eens per jaar), het definitieve deel van het laatste jaar een tweede (eens per maand). Alleen het laatste stuk
 * (3–4 maanden) wordt elke dag opnieuw gevraagd: Open-Meteo telt per twee weken per punt, dus dat scheelt het meeste.
 * Eén aanvraag van tien jaar duurde ±5 s, elf jaarstukken samen ±30 s (gemeten 18-12-2026), bij dezelfde telling.
 */
export function archiveParts(today: string): ArchivePart[] {
  const until = addDays(today, -1);
  const settled = addDays(`${addDays(today, -92).slice(0, 7)}-01`, -1);
  const year = Number(settled.slice(0, 4));
  const parts: ArchivePart[] = [];
  if (`${year - 1}-12-31` >= HISTORY_START) parts.push({ from: HISTORY_START, to: `${year - 1}-12-31`, frozen: true });
  parts.push({ from: `${year}-01-01`, to: settled, frozen: true });
  parts.push({ from: addDays(settled, 1), to: until, frozen: false });
  return parts;
}

/** Een vast stuk blijft een half jaar staan; daarna (of na het wissen) opnieuw. */
const FROZEN_TTL = 180 * DAY;

/** De dagreeksen van de stukken per punt achter elkaar. */
export function joinDaily(parts: any[][], fields: readonly string[] = DAILY): any[] { // eslint-disable-line @typescript-eslint/no-explicit-any
  return parts[0].map((first, i) => {
    const daily: Record<string, unknown[]> = {};
    for (const key of ['time', ...fields]) daily[key] = parts.flatMap((p) => p[i]?.daily?.[key] ?? p[i]?.daily?.time.map(() => null) ?? []);
    return { ...first, daily };
  });
}

const archiveUrl = (at: string, part: ArchivePart, fields: readonly string[]) => `https://archive-api.open-meteo.com/v1/archive?${at}`
  + `&start_date=${part.from}&end_date=${part.to}&daily=${fields.join(',')}&timezone=auto`;

/**
 * Dagvelden van het archief in stukken (zie archiveParts), aangevuld met de laatste dagen en de komende week uit de
 * verwachting. `fields` is wat het archief levert, `recent` wat de verwachting in dezelfde betekenis heeft.
 */
async function loadDaily(area: Area, today: string, request: { fields: readonly string[]; recent: readonly string[]; frozenKey: string },
  parse: (json: any) => Series[], archiveOnly: VariableId[] = []) { // eslint-disable-line @typescript-eslint/no-explicit-any
  const at = gridPoints(modelPoints(area));
  const { fields, recent: keys, frozenKey } = request;
  const parts = await Promise.all(archiveParts(today).map((part) => (part.frozen
    ? cached(`${frozenKey}:${at}:${part.from}:${part.to}`, FROZEN_TTL, async () => asList(await getJson('openmeteo', archiveUrl(at, part, fields), { timeout: 120_000 })))
    : getJson('openmeteo', archiveUrl(at, part, fields), { timeout: 120_000 }).then(asList))));
  const archive = joinDaily(parts, fields);
  // De laatste dagen en de komende week uit de verwachting; lukt dat niet, dan alleen het archief.
  const recent = await getJson('openmeteo', `https://api.open-meteo.com/v1/forecast?${at}&past_days=7&forecast_days=${OUTLOOK_DAYS}`
    + `&daily=${keys.join(',')}&timezone=auto`, { retries: 1 }).then(asList, () => []);
  const filled = archive.map((a, i) => fillRecent(a.daily, recent[i]?.daily, keys)).filter(Boolean).sort();
  archive.forEach((a, i) => appendOutlook(a.daily, recent[i]?.daily, today, fields, keys));
  const where = placementOf(area, archive);
  return averageSeries(archive.map(parse)).map((s) => splitOutlook({
    ...s, where, ...(filled[0] && !archiveOnly.includes(s.variable) ? { provisionalFrom: filled[0]! } : {}),
  }, today));
}

export function loadWeather(area: Area, today: string) {
  const until = addDays(today, -1);
  return cached(`${WEATHER_KEY}:${gridPoints(modelPoints(area))}:${until}`, 12 * HOUR,
    () => loadDaily(area, today, { fields: DAILY, recent: RECENT, frozenKey: 'era5' }, parseArchive, ARCHIVE_ONLY));
}

/** Vorst en zon: een eigen aanvraag, die pas laadt op het tabblad Klimaat en weer (028). Archief en verwachting hebben beide velden. */
const CLIMATE = ['temperature_2m_min', 'sunshine_duration'] as const;
export const CLIMATE_KEY = 'klimaat1';

export function parseClimate(json: any): Series[] { // eslint-disable-line @typescript-eslint/no-explicit-any
  const d = json.daily;
  return [
    series('minTemperature', toPoints(d.time, d.temperature_2m_min)),
    series('sunshine', toPoints(d.time, d.sunshine_duration, secondsToHours)),
  ];
}

export function loadClimate(area: Area, today: string) {
  const until = addDays(today, -1);
  return cached(`${CLIMATE_KEY}:${gridPoints(modelPoints(area))}:${until}`, 12 * HOUR,
    () => loadDaily(area, today, { fields: CLIMATE, recent: CLIMATE, frozenKey: 'era5-klimaat' }, parseClimate));
}

/** Uurwaarden naar daggemiddelden; een dag telt bij minstens 18 uren. */
export function dailyMean(times: string[], values: (number | null)[]): Point[] {
  const days = new Map<string, { sum: number; n: number }>();
  times.forEach((time, i) => {
    if (values[i] == null) return;
    const date = time.slice(0, 10);
    const day = days.get(date) ?? { sum: 0, n: 0 };
    day.sum += values[i]!;
    day.n++;
    days.set(date, day);
  });
  return [...days].flatMap(([observed_at, { sum, n }]) => (n >= 18 ? [{ observed_at, value: +(sum / n).toFixed(2) }] : []));
}

/** Cachesleutel van de luchtkwaliteit; hoger bij een andere vorm van het antwoord. */
export const AIR_KEY = 'lucht3';
/** CAMS verwacht 4–5 dagen vooruit; in dezelfde aanvraag als de metingen. */
const AIR_AHEAD = 4;

export function loadAir(area: Area, today: string) {
  const until = addDays(today, -1);
  const at = gridPoints(modelPoints(area));
  return cached(`${AIR_KEY}:${at}:${until}`, DAY, async () => {
    const list = asList(await getJson('air',
      `https://air-quality-api.open-meteo.com/v1/air-quality?${at}&start_date=${AIR_START}&end_date=${addDays(today, AIR_AHEAD)}`
      + '&hourly=ammonia,nitrogen_dioxide,pm2_5&timezone=auto', { timeout: 90_000 }));
    const where = placementOf(area, list);
    return averageSeries(list.map(({ hourly: h }) => [
      series('ammonia', dailyMean(h.time, h.ammonia)),
      series('nitrogenDioxide', dailyMean(h.time, h.nitrogen_dioxide)),
      series('pm25', dailyMean(h.time, h.pm2_5)),
    ])).map((s) => splitOutlook({ ...s, where }, today));
  });
}
