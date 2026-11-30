// Omgevingskaart: een raster van modelwaarden rond een gebied (Open-Meteo weer en CAMS lucht), nu of op
// een dag in het verleden. Alle punten in één aanvraag; antwoorden worden bewaard.
import { addDays } from '../../../shared/dates';
import type { Area } from '../types';
import { DAY, cached, getJson } from './http';
import { dailyMean, HISTORY_START, AIR_START } from './weather';

export type GridVariable =
  | 'temperature' | 'precipitation' | 'wind' | 'humidity' | 'soilMoisture' | 'soilTemperature'
  | 'ammonia' | 'nitrogenDioxide' | 'pm25';
export type GridGroup = 'weather' | 'air';
export type Hue = 'blue' | 'orange' | 'purple';

type Spec = {
  group: GridGroup; unit: string; digits: number; hue: Hue;
  /** Veld in \`current\` (nu) en in \`daily\`/\`hourly\` (een dag); factor zet de eenheid om. */
  now: string; day: string; factor?: number;
  /** Windrichting (graden) bij wind. */
  direction?: { now: string; day: string };
};

export const GRID_VARIABLES: Record<GridVariable, Spec> = {
  temperature: { group: 'weather', unit: '°C', digits: 1, hue: 'orange', now: 'temperature_2m', day: 'temperature_2m_mean' },
  // Nu: de som van de afgelopen 24 uur (uurwaarden); een dag: de dagsom.
  precipitation: { group: 'weather', unit: 'mm', digits: 1, hue: 'blue', now: 'precipitation', day: 'precipitation_sum' },
  wind: {
    group: 'weather', unit: 'km/u', digits: 0, hue: 'purple', now: 'wind_speed_10m', day: 'wind_speed_10m_max',
    direction: { now: 'wind_direction_10m', day: 'wind_direction_10m_dominant' },
  },
  humidity: { group: 'weather', unit: '%', digits: 0, hue: 'blue', now: 'relative_humidity_2m', day: 'relative_humidity_2m_mean' },
  // Nu: de bovenste centimeter (verwachtingsmodel); een dag: 0–7 cm (ERA5), zoals in de grafieken.
  soilMoisture: { group: 'weather', unit: '%', digits: 1, hue: 'blue', now: 'soil_moisture_0_to_1cm', day: 'soil_moisture_0_to_7cm_mean', factor: 100 },
  soilTemperature: { group: 'weather', unit: '°C', digits: 1, hue: 'orange', now: 'soil_temperature_0cm', day: 'soil_temperature_0_to_7cm_mean' },
  ammonia: { group: 'air', unit: 'µg/m³', digits: 1, hue: 'purple', now: 'ammonia', day: 'ammonia' },
  nitrogenDioxide: { group: 'air', unit: 'µg/m³', digits: 1, hue: 'purple', now: 'nitrogen_dioxide', day: 'nitrogen_dioxide' },
  pm25: { group: 'air', unit: 'µg/m³', digits: 1, hue: 'purple', now: 'pm2_5', day: 'pm2_5' },
};

export const variablesOf = (group: GridGroup) => (Object.keys(GRID_VARIABLES) as GridVariable[]).filter((v) => GRID_VARIABLES[v].group === group);

/** Vroegste en laatste dag die per bron als "dag" te kiezen is (het weerarchief loopt ±5 dagen achter). */
export const momentRange = (group: GridGroup, today: string) =>
  group === 'weather' ? { min: HISTORY_START, max: addDays(today, -6) } : { min: AIR_START, max: addDays(today, -1) };

export type GridCell = { lat: number; lon: number; value: number | null; direction?: number | null };
export type Grid = {
  /** Middelpunten van de cellen, rij voor rij van noord naar zuid. */
  points: { lat: number; lon: number }[];
  /** Hoogte en breedte van een cel in graden, en de afstand tussen de punten in km. */
  step: { lat: number; lon: number; km: number };
};

/** n × n punten over het gebied plus \`marginKm\` eromheen. */
export function gridAround(area: Pick<Area, 'bbox'>, n = 5, marginKm = 20): Grid {
  const [[s, w], [north, e]] = area.bbox;
  const mid = (s + north) / 2;
  const dLat = marginKm / 111;
  const dLon = marginKm / (111 * Math.cos((mid * Math.PI) / 180));
  const [south, top, west, east] = [s - dLat, north + dLat, w - dLon, e + dLon];
  const step = { lat: (top - south) / n, lon: (east - west) / n };
  const points: Grid['points'] = [];
  for (let row = 0; row < n; row++) {
    for (let col = 0; col < n; col++) {
      points.push({ lat: +(top - (row + 0.5) * step.lat).toFixed(3), lon: +(west + (col + 0.5) * step.lon).toFixed(3) });
    }
  }
  return { points, step: { ...step, km: +((step.lat * 111)).toFixed(1) } };
}

const coordinates = (points: Grid['points']) =>
  `latitude=${points.map((p) => p.lat).join(',')}&longitude=${points.map((p) => p.lon).join(',')}`;

/* eslint-disable @typescript-eslint/no-explicit-any */
const asList = (json: any): any[] => (Array.isArray(json) ? json : [json]);
const scaled = (v: unknown, factor = 1) => (typeof v === 'number' && Number.isFinite(v) ? +(v * factor).toFixed(3) : null);

export type GridValues = { time: string; values: Partial<Record<GridVariable, (number | null)[]>>; directions: (number | null)[] };

/** Antwoord van \`current=\` (nu). Neerslag: som van de uurwaarden van de afgelopen 24 uur tot nu. */
export function parseNow(list: any[], group: GridGroup): GridValues {
  const values: GridValues['values'] = {};
  for (const id of variablesOf(group)) {
    const spec = GRID_VARIABLES[id];
    values[id] = list.map((l) => {
      if (id === 'precipitation') {
        const now = l.current?.time;
        // Uurwaarden zijn de som over het voorgaande uur; de laatste 24 tot nu.
        const hours: (number | null)[] = (l.hourly?.precipitation ?? []).filter((_: unknown, i: number) => !now || l.hourly.time[i] <= now).slice(-24);
        return hours.length ? +hours.reduce<number>((a, b) => a + (b ?? 0), 0).toFixed(1) : null;
      }
      return scaled(l.current?.[spec.now], spec.factor);
    });
  }
  const directions = group === 'weather' ? list.map((l) => scaled(l.current?.[GRID_VARIABLES.wind.direction!.now])) : [];
  return { time: list[0]?.current?.time ?? '', values, directions };
}

/** Antwoord voor één dag: weer als dagwaarden, lucht als uurwaarden die per dag gemiddeld worden. */
export function parseDay(list: any[], group: GridGroup, date: string): GridValues {
  const values: GridValues['values'] = {};
  for (const id of variablesOf(group)) {
    const spec = GRID_VARIABLES[id];
    values[id] = list.map((l) => {
      if (group === 'air') return dailyMean(l.hourly?.time ?? [], l.hourly?.[spec.day] ?? []).find((p) => p.observed_at === date)?.value ?? null;
      const i = (l.daily?.time ?? []).indexOf(date);
      return i < 0 ? null : scaled(l.daily[spec.day]?.[i], spec.factor);
    });
  }
  const directions = group === 'weather'
    ? list.map((l) => { const i = (l.daily?.time ?? []).indexOf(date); return i < 0 ? null : scaled(l.daily[GRID_VARIABLES.wind.direction!.day]?.[i]); })
    : [];
  return { time: date, values, directions };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

/** \`moment\` is 'now' of een datum (JJJJ-MM-DD). */
export function loadGrid(area: Pick<Area, 'bbox' | 'ref'>, group: GridGroup, moment: string): Promise<GridValues> {
  const grid = gridAround(area);
  const at = coordinates(grid.points);
  const fields = (key: 'now' | 'day') => [...new Set(variablesOf(group).flatMap((id) => {
    const spec = GRID_VARIABLES[id];
    return [spec[key], ...(spec.direction ? [spec.direction[key]] : [])];
  }))].join(',');
  const zone = '&timezone=Europe%2FAmsterdam';
  if (moment === 'now') {
    return cached(`raster:${group}:nu:${at}`, DAY / 48, async () => {
      const url = group === 'weather'
        ? `https://api.open-meteo.com/v1/forecast?${at}&current=${fields('now')}&hourly=precipitation&past_hours=24&forecast_hours=1${zone}`
        : `https://air-quality-api.open-meteo.com/v1/air-quality?${at}&current=${fields('now')}${zone}`;
      return parseNow(asList(await getJson(group === 'weather' ? 'openmeteo' : 'air', url)), group);
    });
  }
  // Een dag in het verleden verandert niet meer: lang bewaren.
  return cached(`raster:${group}:${moment}:${at}`, 30 * DAY, async () => {
    const url = group === 'weather'
      ? `https://archive-api.open-meteo.com/v1/archive?${at}&start_date=${moment}&end_date=${moment}&daily=${fields('day')}${zone}`
      : `https://air-quality-api.open-meteo.com/v1/air-quality?${at}&start_date=${moment}&end_date=${moment}&hourly=${fields('day')}${zone}`;
    return parseDay(asList(await getJson(group === 'weather' ? 'openmeteo' : 'air', url)), group, moment);
  });
}
