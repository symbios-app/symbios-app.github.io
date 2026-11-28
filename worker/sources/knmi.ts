/**
 * KNMI Data Platform.
 *  EDR:  https://api.dataplatform.knmi.nl/edr/v1   sleutel in `Authorization` (zonder "Bearer"),
 *        limiet 200/s en 1000/uur per sleutel; antwoorden in CoverageJSON.
 *  WMS:  https://api.dataplatform.knmi.nl/wms/adaguc-server?DATASET=…  eigen sleutel,
 *        limiet 20/s en 1000/uur.
 * Bron vermelden: KNMI. Stations: Tier 2.
 *
 * Parameternamen en laagnamen staan hier niet vast: ze worden uit het antwoord gelezen.
 */

export const EDR = 'https://api.dataplatform.knmi.nl/edr/v1/collections';
export const WMS = 'https://api.dataplatform.knmi.nl/wms/adaguc-server';
export const COLLECTIONS = {
  latest: '10-minute-in-situ-meteorological-observations',
  daily: 'daily-in-situ-meteorological-observations',
};
export const WMS_DATASETS = { neerslag: 'Rd1', verdamping: 'EV24', temperatuur: 'Tg1', minimum: 'Tn1' } as const;
export type WmsLayer = keyof typeof WMS_DATASETS;
/** Eén vaste uitsnede van Nederland: zo bestaan er maar een paar mogelijke afbeeldingen. */
export const NL = { west: 3.2, south: 50.7, east: 7.3, north: 53.7 };

export type Station = { id: string; name: string; lat: number; lon: number };
export type Reading = {
  parameter: string; label: string; value: number; unit: string; source: 'KNMI';
  observed_at: string; resolution_m: null; confidence_tier: 2; status: 'ok';
};

export function parseStations(json: any): Station[] {
  return (json.features ?? []).flatMap((f: any) => {
    const [lon, lat] = f.geometry?.coordinates ?? [];
    const id = String(f.id ?? f.properties?.id ?? '');
    return id && Number.isFinite(lat) && Number.isFinite(lon)
      ? [{ id, name: String(f.properties?.name ?? id), lat, lon }] : [];
  });
}

export function nearestStation(stations: Station[], lat: number, lon: number): (Station & { km: number }) | null {
  const km = (s: Station) => Math.hypot((s.lat - lat) * 111.32, (s.lon - lon) * 111.32 * Math.cos((lat * Math.PI) / 180));
  const best = [...stations].sort((a, b) => km(a) - km(b))[0];
  return best ? { ...best, km: +km(best).toFixed(1) } : null;
}

const text = (v: any): string => (typeof v === 'string' ? v : v?.en ?? Object.values(v ?? {})[0] ?? '') as string;

export type Series = { parameter: string; label: string; unit: string; points: [time: string, value: number | null][] };

/** CoverageJSON (los of als verzameling) → per parameter een tijdreeks. */
export function parseCoverage(json: any): Series[] {
  const coverages: any[] = json.type === 'CoverageCollection' ? json.coverages ?? [] : [json];
  const series = new Map<string, Series>();
  for (const coverage of coverages) {
    const times: string[] = coverage.domain?.axes?.t?.values ?? [];
    for (const [parameter, range] of Object.entries<any>(coverage.ranges ?? {})) {
      const info = coverage.parameters?.[parameter] ?? json.parameters?.[parameter];
      const entry = series.get(parameter) ?? {
        parameter,
        label: text(info?.observedProperty?.label) || text(info?.description) || parameter,
        unit: text(info?.unit?.symbol?.value ?? info?.unit?.symbol) || text(info?.unit?.label),
        points: [],
      };
      times.forEach((t, i) => {
        const v = range.values?.[i];
        entry.points.push([t, typeof v === 'number' && Number.isFinite(v) ? v : null]);
      });
      series.set(parameter, entry);
    }
  }
  for (const s of series.values()) s.points.sort((a, b) => a[0].localeCompare(b[0]));
  return [...series.values()];
}

/** Alleen wat voor bos en natuur telt; houdt de cache klein. */
const WANTED = /temperature|humidity|precipitation|rain|wind|evap|radiation|dew/i;
export const relevant = (series: Series[]) => series.filter((s) => WANTED.test(`${s.label} ${s.parameter}`));

export function latestReadings(series: Series[]): Reading[] {
  return series.flatMap((s): Reading[] => {
    const last = [...s.points].reverse().find(([, v]) => v != null);
    return last ? [{
      parameter: s.parameter, label: s.label, value: last[1]!, unit: s.unit, source: 'KNMI', observed_at: last[0],
      resolution_m: null, confidence_tier: 2, status: 'ok',
    }] : [];
  });
}

// ── Invoer ──────────────────────────────────────────────────────────────────
export class InputError extends Error {}

export function parsePoint(lat?: string, lon?: string) {
  const a = Number(lat), o = Number(lon);
  if (!lat || !lon || !Number.isFinite(a) || !Number.isFinite(o) || a < -90 || a > 90 || o < -180 || o > 180) {
    throw new InputError('Geef geldige coördinaten op: ?lat=52.1&lon=5.2');
  }
  return { lat: a, lon: o };
}

export function parseDay(value: string | undefined, name: string): number {
  const t = /^\d{4}-\d\d-\d\d$/.test(value ?? '') ? Date.parse(`${value}T00:00:00Z`) : NaN;
  // Ongeldige dagen zoals 31 februari schuiven door; die weigeren we ook.
  if (!Number.isFinite(t) || new Date(t).toISOString().slice(0, 10) !== value) {
    throw new InputError(`Geef ${name} op als JJJJ-MM-DD.`);
  }
  return t;
}

export function parseRange(from: string | undefined, to: string | undefined, now = Date.now()) {
  const a = parseDay(from, 'from'), b = parseDay(to, 'to');
  if (b < a) throw new InputError('"to" ligt vóór "from".');
  if (b - a > 366 * 86_400_000) throw new InputError('Hooguit één jaar per aanvraag.');
  if (b > now) throw new InputError('"to" ligt in de toekomst.');
  if (a < Date.parse('1950-01-01T00:00:00Z')) throw new InputError('Gegevens vóór 1950 worden niet aangeboden.');
  return { from: from!, to: to! };
}

/** Eerste echte kaartlaag uit GetCapabilities (de buitenste <Layer> is alleen een map). */
export function firstLayer(capabilities: string): string | null {
  const match = /<Layer[^>]*queryable="1"[^>]*>\s*<Name>([^<]+)<\/Name>/.exec(capabilities)
    ?? /<Layer[^>]*>\s*<Name>([^<]+)<\/Name>/.exec(capabilities);
  return match?.[1] ?? null;
}

/** GetMap voor de vaste uitsnede in webmercator. */
export function mapUrl(dataset: string, layer: string, date?: string) {
  const x = (lon: number) => (lon * 20037508.34) / 180;
  const y = (lat: number) => (Math.log(Math.tan(((90 + lat) * Math.PI) / 360)) * 20037508.34) / Math.PI;
  const bbox = [x(NL.west), y(NL.south), x(NL.east), y(NL.north)].map((n) => n.toFixed(0));
  const width = 512;
  const height = Math.round((width * (y(NL.north) - y(NL.south))) / (x(NL.east) - x(NL.west)));
  const p = new URLSearchParams({
    DATASET: dataset, SERVICE: 'WMS', VERSION: '1.1.1', REQUEST: 'GetMap', LAYERS: layer, STYLES: '', SRS: 'EPSG:3857',
    BBOX: bbox.join(','), WIDTH: String(width), HEIGHT: String(height), FORMAT: 'image/png', TRANSPARENT: 'TRUE',
  });
  if (date) p.set('TIME', `${date}T00:00:00Z`);
  return `${WMS}?${p}`;
}
