/**
 * OpenAQ v3: gemeten luchtkwaliteit bij meetstations over de hele wereld. Zie docs/decisions/031-wereldwijd-meer-bronnen.md.
 *  Adres:     https://api.openaq.org/v3/locations?coordinates=lat,lon&radius=… (hoogstens 25 km) en /v3/sensors/{id}/days
 *  Sleutel:   ja, header X-API-Key (Worker-secret OPENAQ_KEY; account op explore.openaq.org).  CORS: nee, dus via de Worker.
 *  Limiet:    60 per minuut en 2000 per uur per sleutel, daarboven 429 (docs.openaq.org, 11-12-2026). api_quota: 15/min, 10.000/dag.
 *  Licentie:  per meetnet (licenses[] van een station); OpenAQ en de oorspronkelijke bron vermelden.
 *  Metingen:  alleen referentiestations (monitor=true); daggemiddelden uit uurwaarden over de lokale dag. Tier 2 (meetstation).
 * Stations per cel van 0,1° een week bewaard; de dagen van één sensor een uur.
 */
import { addDays } from '../../shared/dates';
import { AIR_STATION_MAX_KM } from '../../shared/stations';
import { isMicrogramsPerCubicMetre, no2ToMicrograms } from '../../shared/units';
import { gridKey, guarded, type GuardResult, type GuardStore } from '../lib/guard';

export const OPENAQ_API = 'https://api.openaq.org/v3';
export const STATIONS_TTL = 7 * 86400;
export const DAYS_TTL = 3600;
/** Zoveel dagen terug (als bij Luchtmeetnet: ±5 weken). */
export const OPENAQ_DAYS = 35;
/** Een station dat langer niets meldde telt niet. */
const QUIET_DAYS = 14;
/** pm25 (µg/m³) en no2 (µg/m³, ppm of ppb). */
const PARAMETERS = '2,5,7';
/** Een dag telt pas bij 75% van de uren (zoals de WHO voor een daggemiddelde). */
const MIN_COVERAGE = 75;

export type OpenAqDeps = { store: GuardStore; fetch: typeof fetch; now: () => number; key?: string };
export type AirVariable = 'nitrogenDioxide' | 'pm25';
export type OpenAqSensor = { id: number; variable: AirVariable; unit: string };
export type OpenAqStation = { id: number; name: string; provider: string; lat: number; lon: number; last: string | null; sensors: OpenAqSensor[] };
export type DayValue = { observed_at: string; value: number; status: 'ok' | 'suspect' };

const VARIABLE: Record<string, AirVariable | undefined> = { no2: 'nitrogenDioxide', pm25: 'pm25' };
/** Een concentratie in µg/m³, of null als de eenheid onbekend is. */
export const toMicrograms = (variable: AirVariable, value: number, unit: string) =>
  (variable === 'nitrogenDioxide' ? no2ToMicrograms(value, unit) : isMicrogramsPerCubicMetre(unit) ? value : null);

type RawLocation = {
  id?: number; name?: string | null; provider?: { name?: string } | null; coordinates?: { latitude?: number; longitude?: number } | null;
  datetimeLast?: { utc?: string } | null; sensors?: { id?: number; parameter?: { name?: string; units?: string } }[];
};

/** De stations met een sensor voor NO₂ of PM2,5 in een eenheid die we kennen. */
export function parseLocations(json: { results?: RawLocation[] }): OpenAqStation[] {
  return (json.results ?? []).flatMap((r) => {
    const lat = r.coordinates?.latitude, lon = r.coordinates?.longitude;
    if (typeof r.id !== 'number' || typeof lat !== 'number' || typeof lon !== 'number') return [];
    const sensors = (r.sensors ?? []).flatMap((s): OpenAqSensor[] => {
      const variable = VARIABLE[s.parameter?.name ?? ''];
      const unit = s.parameter?.units ?? '';
      return typeof s.id === 'number' && variable && toMicrograms(variable, 1, unit) !== null ? [{ id: s.id, variable, unit }] : [];
    });
    return sensors.length
      ? [{ id: r.id, name: (r.name ?? '').slice(0, 120), provider: (r.provider?.name ?? '').slice(0, 80), lat, lon, last: r.datetimeLast?.utc ?? null, sensors }]
      : [];
  });
}

type RawDay = {
  value?: number | null; period?: { datetimeFrom?: { local?: string; utc?: string } };
  coverage?: { percentComplete?: number | null } | null;
};

/** Daggemiddelden in µg/m³ per lokale dag; dagen met te weinig uren vallen weg, onmogelijke waarden zijn verdacht. */
export function parseDays(json: { results?: RawDay[] }, sensor: OpenAqSensor): DayValue[] {
  return (json.results ?? []).flatMap((r) => {
    const day = (r.period?.datetimeFrom?.local ?? r.period?.datetimeFrom?.utc ?? '').slice(0, 10);
    const coverage = r.coverage?.percentComplete;
    if (typeof r.value !== 'number' || !/^\d{4}-\d{2}-\d{2}$/.test(day) || (typeof coverage === 'number' && coverage < MIN_COVERAGE)) return [];
    const value = toMicrograms(sensor.variable, r.value, sensor.unit);
    if (value === null) return [];
    return [{ observed_at: day, value: +value.toFixed(2), status: value < -1 || value > 1000 ? 'suspect' as const : 'ok' as const }];
  }).sort((a, b) => a.observed_at.localeCompare(b.observed_at));
}

const kmBetween = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) =>
  Math.hypot((a.lat - b.lat) * 110.57, (a.lon - b.lon) * 111.32 * Math.cos((((a.lat + b.lat) / 2) * Math.PI) / 180));

export type Pick = { variable: AirVariable; station: OpenAqStation; sensor: OpenAqSensor; km: number };

/** Per stof het dichtstbijzijnde station tot 25 km dat de afgelopen twee weken nog iets meldde. */
export function pickStations(stations: OpenAqStation[], at: { lat: number; lon: number }, now: number): Pick[] {
  const recent = new Date(now - QUIET_DAYS * 864e5).toISOString();
  return (['nitrogenDioxide', 'pm25'] as const).flatMap((variable) => {
    const best = stations
      .filter((s) => s.last !== null && s.last >= recent)
      .flatMap((station) => {
        const sensor = station.sensors.find((x) => x.variable === variable);
        return sensor ? [{ variable, station, sensor, km: kmBetween(station, at) }] : [];
      })
      .filter((p) => p.km <= AIR_STATION_MAX_KM)
      .sort((a, b) => a.km - b.km)[0];
    return best ? [best] : [];
  });
}

const headers = (deps: OpenAqDeps) => ({ 'X-API-Key': deps.key ?? '', Accept: 'application/json' });
const snap = (v: number) => (Math.round(v * 10) / 10).toFixed(1);

/** De stations rond de cel van 0,1° waarin het punt ligt (gevraagd vanaf het midden van de cel, 25 km). */
export function stationsNear(deps: OpenAqDeps, lat: number, lon: number): Promise<GuardResult<OpenAqStation[]>> {
  return guarded(deps.store, {
    key: gridKey('openaq:plekken', lat, lon, 0.1),
    source: 'openaq',
    ttlSeconds: STATIONS_TTL,
    request: (signal) => deps.fetch(`${OPENAQ_API}/locations?coordinates=${snap(lat)},${snap(lon)}&radius=25000`
      + `&monitor=true&parameters_id=${PARAMETERS}&limit=200`, { signal, headers: headers(deps) }),
    parse: async (res) => parseLocations(await res.json()),
  });
}

/** De daggemiddelden van één sensor over de laatste ±5 weken. */
export function sensorDays(deps: OpenAqDeps, sensor: OpenAqSensor): Promise<GuardResult<DayValue[]>> {
  const to = new Date(deps.now()).toISOString().slice(0, 10);
  return guarded(deps.store, {
    key: `openaq:dagen:${sensor.id}`,
    source: 'openaq',
    ttlSeconds: DAYS_TTL,
    request: (signal) => deps.fetch(`${OPENAQ_API}/sensors/${sensor.id}/days?date_from=${addDays(to, -OPENAQ_DAYS)}&date_to=${to}&limit=100`,
      { signal, headers: headers(deps) }),
    parse: async (res) => parseDays(await res.json(), sensor),
  });
}
