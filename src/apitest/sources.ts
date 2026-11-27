// Pure omzetting van de antwoorden van Luchtmeetnet, GBIF, Locatieserver en de BRO-peilbuizen (OGC).

// ── Luchtmeetnet ────────────────────────────────────────────────────────────
export const AIR = { PM25: 'PM2.5', PM10: 'PM10', NO2: 'NO₂' } as const;
export type Formula = keyof typeof AIR;
export type AirSeries = Record<Formula, [time: number, value: number][]>;

/** Metingen per stof, oud → nieuw. Negatieve waarden (storing/ijking) tellen niet mee. */
export function parseMeasurements(json: any): AirSeries {
  const series: AirSeries = { PM25: [], PM10: [], NO2: [] };
  for (const m of json.data ?? []) {
    if (m.formula in series && typeof m.value === 'number' && m.value >= 0) {
      series[m.formula as Formula].push([Date.parse(m.timestamp_measured), m.value]);
    }
  }
  for (const points of Object.values(series)) points.sort((a, b) => a[0] - b[0]);
  return series;
}

// ── GBIF ────────────────────────────────────────────────────────────────────
export const GROUPS = {
  // Bomen zijn geen taxon: een lijst van in Nederland voorkomende boomgeslachten.
  trees: {
    label: 'Bomen', color: '#1a7837',
    keys: [2877951, 2874875, 2684241, 2875008, 2876099, 3039576, 3040183, 3172323, 3189834, 3152041, 2875770,
      2984510, 7606064, 2686156, 2685775, 2684876, 2882140, 10792217, 2684902, 3012146],
  },
  fungi: { label: 'Schimmels', color: '#b35806', keys: [5] },
  soil: { label: 'Bodemdieren', color: '#542788', keys: [42, 10713444, 643, 361] }, // ringwormen, springstaarten, pissebedden, miljoenpoten
} as const;
export type Group = keyof typeof GROUPS;

export type Occurrences = {
  total: number; sampled: number; latest: string;
  species: [name: string, count: number][];
  licences: [name: string, count: number][];
  points: { lat: number; lon: number; name: string; date: string }[];
};

const count = (values: string[]): [string, number][] => {
  const totals = new Map<string, number>();
  for (const v of values) totals.set(v, (totals.get(v) ?? 0) + 1);
  return [...totals].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'nl'));
};

export function parseOccurrences(json: any): Occurrences {
  const results: any[] = json.results ?? [];
  const licence = (url = '') => (/publicdomain\/zero/.test(url) ? 'CC0' : /by-nc/.test(url) ? 'CC BY-NC' : /\/by\//.test(url) ? 'CC BY' : 'onbekend');
  const nameOf = (r: any) => r.species ?? r.scientificName ?? 'onbekend';
  return {
    total: json.count ?? results.length,
    sampled: results.length,
    latest: results.map((r) => String(r.eventDate ?? '').slice(0, 10)).sort().pop() ?? '',
    species: count(results.map(nameOf)),
    licences: count(results.map((r) => licence(r.license))),
    points: results.filter((r) => r.decimalLatitude != null).map((r) => ({
      lat: r.decimalLatitude, lon: r.decimalLongitude, name: nameOf(r), date: String(r.eventDate ?? '').slice(0, 10),
    })),
  };
}

export function gbifUrl(group: Group, lat: number, lon: number, km: number, year = new Date().getFullYear()) {
  const p = new URLSearchParams({
    geoDistance: `${lat},${lon},${km}km`, hasCoordinate: 'true', occurrenceStatus: 'PRESENT',
    year: `${year - 10},${year}`, limit: '300',
  });
  GROUPS[group].keys.forEach((k) => p.append('taxonKey', String(k)));
  return `https://api.gbif.org/v1/occurrence/search?${p}`;
}

/** Zoeken op de omtrek van een gebied (meerdere veelhoeken tellen als "of"). */
export function gbifAreaUrl(group: Group, wkt: string[], offset: number, year = new Date().getFullYear()) {
  const p = new URLSearchParams({
    hasCoordinate: 'true', occurrenceStatus: 'PRESENT', year: `${year - 10},${year}`, limit: '300', offset: String(offset),
  });
  GROUPS[group].keys.forEach((k) => p.append('taxonKey', String(k)));
  wkt.forEach((w) => p.append('geometry', w));
  return `https://api.gbif.org/v1/occurrence/search?${p}`;
}

// ── PDOK Locatieserver ──────────────────────────────────────────────────────
export type Place = { name: string; type: string; lat: number; lon: number; view: [[number, number], [number, number]] };
const SPAN: Record<string, number> = { provincie: 0.6, gemeente: 0.1, woonplaats: 0.04, buurt: 0.015, wijk: 0.02, weg: 0.006 };

export function parsePlaces(json: any): Place[] {
  return (json.response?.docs ?? []).flatMap((d: any) => {
    const match = /POINT\(([\d.-]+) ([\d.-]+)\)/.exec(d.centroide_ll ?? '');
    if (!match) return [];
    const lon = +(+match[1]).toFixed(5);
    const lat = +(+match[2]).toFixed(5);
    const half = SPAN[d.type] ?? 0.003;
    return [{ name: d.weergavenaam, type: d.type, lat, lon, view: [[lat - half, lon - half], [lat + half, lon + half]] }];
  });
}

// ── BRO-peilbuizen (PDOK OGC) ───────────────────────────────────────────────
export type Well = { id: string; lat: number; lon: number; ground: number | null; tubes: string; fields: [string, string][] };

const FIELDS = ['well_code', 'quality_regime', 'object_registration_time', 'initial_function', 'number_of_monitoring_tubes',
  'ground_level_position', 'well_construction_date', 'well_removal_date'];

export function parseWellFeatures(json: any): Well[] {
  return (json.features ?? []).map(({ properties: p, geometry }: any) => ({
    id: p.bro_id,
    lon: geometry.coordinates[0],
    lat: geometry.coordinates[1],
    ground: typeof p.ground_level_position === 'number' ? p.ground_level_position : null,
    tubes: String(p.number_of_monitoring_tubes ?? '?'),
    fields: FIELDS.flatMap((k): [string, string][] => (p[k] == null ? [] : [[k, String(p[k])]])),
  }));
}
