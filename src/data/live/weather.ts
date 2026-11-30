// Weer en bodem (ERA5 via Open-Meteo) en lucht (CAMS via Open-Meteo) op het middelpunt van een gebied.
import { addDays } from '../../../shared/dates';
import type { Area, Point, Series, VariableId } from '../types';
import { VARIABLES } from '../variables';
import { DAY, HOUR, cached, getJson } from './http';

export const HISTORY_START = '2016-01-01';
export const AIR_START = '2022-01-01';

export function series(variable: VariableId, points: Point[], note?: string): Series {
  const { unit, source, resolution_m, confidence_tier } = VARIABLES[variable];
  return { variable, unit, source, resolution_m, confidence_tier, points, note };
}

/** Een punt op ±1 km afgerond: genoeg voor een model van 9 km, en zo delen buren de cache. */
export const gridPoint = ({ lat, lon }: Area['centre']) => `latitude=${lat.toFixed(2)}&longitude=${lon.toFixed(2)}`;

const toPoints = (dates: string[], values: (number | null)[], convert = (v: number) => v): Point[] =>
  dates.flatMap((observed_at, i) => (values[i] == null ? [] : [{ observed_at, value: +convert(values[i]!).toFixed(3) }]));

/** Neerslagtekort: verdamping min neerslag, opgeteld van 1 april tot 1 oktober (nooit onder nul). */
export function droughtDeficit(dates: string[], rain: (number | null)[], evaporation: (number | null)[]): Point[] {
  let sum = 0;
  return dates.flatMap((date, i) => {
    const month = Number(date.slice(5, 7));
    if (month < 4 || month > 9) {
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
    series('droughtDeficit', droughtDeficit(d.time, d.precipitation_sum, d.et0_fao_evapotranspiration)),
    series('soilTemperature', toPoints(d.time, d.soil_temperature_0_to_7cm_mean)),
    // m³ water per m³ grond → volumeprocent.
    series('soilMoisture', toPoints(d.time, d.soil_moisture_0_to_7cm_mean, (v) => v * 100)),
  ];
}

export function loadWeather(area: Area, today: string) {
  const until = addDays(today, -1);
  const at = gridPoint(area.centre);
  return cached(`weer:${at}:${until}`, 12 * HOUR, async () => parseArchive(await getJson('openmeteo',
    `https://archive-api.open-meteo.com/v1/archive?${at}&start_date=${HISTORY_START}&end_date=${until}`
    + '&daily=temperature_2m_mean,precipitation_sum,et0_fao_evapotranspiration,soil_temperature_0_to_7cm_mean,soil_moisture_0_to_7cm_mean'
    + '&timezone=Europe%2FAmsterdam')));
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

export function loadAir(area: Area, today: string) {
  const until = addDays(today, -1);
  const at = gridPoint(area.centre);
  return cached(`lucht:${at}:${until}`, DAY, async () => {
    const json: any = await getJson('air', // eslint-disable-line @typescript-eslint/no-explicit-any
      `https://air-quality-api.open-meteo.com/v1/air-quality?${at}&start_date=${AIR_START}&end_date=${until}`
      + '&hourly=ammonia,nitrogen_dioxide,pm2_5&timezone=Europe%2FAmsterdam', { timeout: 90_000 });
    const h = json.hourly;
    return [
      series('ammonia', dailyMean(h.time, h.ammonia)),
      series('nitrogenDioxide', dailyMean(h.time, h.nitrogen_dioxide)),
      series('pm25', dailyMean(h.time, h.pm2_5)),
    ];
  });
}
