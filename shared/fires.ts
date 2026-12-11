// Brandhaarden uit NASA FIRMS: VIIRS op NOAA-20 en NOAA-21 (375 m, bijna realtime; SPEC §1.12). Pure functies voor de
// Worker (CSV lezen, kader controleren) en de site (wat bij het gebied hoort, per dag geteld).
// Zie docs/decisions/031-wereldwijd-meer-bronnen.md.
import { addDays } from './dates';
import { distanceToArea, type Bbox, type Polygon } from './geo';

export type Fire = {
  lat: number; lon: number; /** UTC-datum van de passage. */ date: string; /** UTC-tijd, uu:mm. */ time: string;
  /** Uitgestraald vermogen (MW). */ frp: number | null; confidence: 'n' | 'h'; satellite: string;
};

/** Een brandhaard telt mee in of tot 1 km om het gebied. */
export const FIRE_MARGIN_KM = 1;
/** Zoveel dagen terug (tot en met vandaag): twee aanvragen van vijf dagen, de grens van de area-API. */
export const FIRE_DAYS = 10;
export const FIRMS_DAY_RANGE = 5;
/** Raster van de kaders (graden), zodat er een eindig aantal cache-sleutels is; en de grootste zijde. */
export const FIRE_CELL = 0.05;
export const FIRE_MAX_SIDE = 3;
/** Hoogstens zoveel brandhaarden per antwoord (klein in de cache). */
export const MAX_FIRES = 2000;
/** Twee detecties op dezelfde dag binnen ±500 m zijn één brand (beide satellieten zien hem). */
const SAME_FIRE = 0.005;

const CONFIDENCE: Record<string, Fire['confidence'] | undefined> = { n: 'n', nominal: 'n', h: 'h', high: 'h' };

/**
 * De CSV van de area-API, alleen betrouwbaarheid nominaal of hoog (VIIRS: l, n, h). Zonder de verwachte kolommen is het
 * geen antwoord maar een foutmelding: dan een fout, zodat de budgetbewaking het als storing telt.
 */
export function parseFirmsCsv(csv: string): Fire[] {
  const lines = csv.trim().split(/\r?\n/);
  const header = (lines.shift() ?? '').split(',').map((h) => h.trim());
  const [lat, lon, date, time, frp, conf, sat] = ['latitude', 'longitude', 'acq_date', 'acq_time', 'frp', 'confidence', 'satellite']
    .map((name) => header.indexOf(name));
  if (lat < 0 || lon < 0 || date < 0 || conf < 0) throw new Error('Geen FIRMS-CSV');
  const fires: Fire[] = [];
  for (const line of lines) {
    const cells = line.split(',');
    const confidence = CONFIDENCE[(cells[conf] ?? '').trim().toLowerCase()];
    const y = Number(cells[lat]), x = Number(cells[lon]);
    if (!confidence || !Number.isFinite(y) || !Number.isFinite(x) || !/^\d{4}-\d{2}-\d{2}$/.test(cells[date] ?? '')) continue;
    const hhmm = (cells[time] ?? '').replace(':', '').padStart(4, '0');
    const power = frp >= 0 && cells[frp] !== '' ? Number(cells[frp]) : NaN;
    fires.push({
      lat: y, lon: x, date: cells[date], time: `${hhmm.slice(0, 2)}:${hhmm.slice(2, 4)}`,
      frp: Number.isFinite(power) ? power : null, confidence, satellite: sat >= 0 ? (cells[sat] ?? '').trim() : '',
    });
    if (fires.length >= MAX_FIRES) break;
  }
  return fires;
}

const down = (x: number) => +(Math.floor(x / FIRE_CELL + 1e-9) * FIRE_CELL).toFixed(2);
const up = (x: number) => +(Math.ceil(x / FIRE_CELL - 1e-9) * FIRE_CELL).toFixed(2);

/** Het kader van het gebied plus 1 km, naar buiten afgerond op 0,05°; null als het te groot is. */
export function firesBox([[s, w], [n, e]]: Bbox): Bbox | null {
  const dLat = FIRE_MARGIN_KM / 110.57;
  const dLon = FIRE_MARGIN_KM / (111.32 * Math.cos((((s + n) / 2) * Math.PI) / 180));
  const box: Bbox = [[Math.max(-90, down(s - dLat)), Math.max(-180, down(w - dLon))], [Math.min(90, up(n + dLat)), Math.min(180, up(e + dLon))]];
  return isFiresBox(box) ? box : null;
}

const onGrid = (x: number) => Math.abs(x / FIRE_CELL - Math.round(x / FIRE_CELL)) < 1e-6;

/** Alleen kaders zoals firesBox ze maakt (de Worker neemt niets anders aan). */
export function isFiresBox([[s, w], [n, e]]: Bbox) {
  return [s, w, n, e].every((x) => Number.isFinite(x) && onGrid(x))
    && s >= -90 && n <= 90 && w >= -180 && e <= 180 && s < n && w < e
    && n - s <= FIRE_MAX_SIDE + 1e-9 && e - w <= FIRE_MAX_SIDE + 1e-9;
}

/** De brandhaarden in of tot 1 km om het gebied, met de afstand (0 = erin). */
export const firesNear = (fires: Fire[], polygons: Polygon[]) =>
  fires.flatMap((f) => {
    const km = distanceToArea(polygons, f.lat, f.lon);
    return km <= FIRE_MARGIN_KM ? [{ ...f, km }] : [];
  });

/** Per dag van `from` tot en met `to` het aantal branden (dezelfde plek op een dag telt één keer), ook dagen zonder. */
export function fireDays(fires: Fire[], from: string, to: string): { observed_at: string; value: number }[] {
  const cells = new Map<string, Set<string>>();
  for (const f of fires) {
    if (f.date < from || f.date > to) continue;
    const set = cells.get(f.date) ?? new Set<string>();
    set.add(`${Math.round(f.lat / SAME_FIRE)}:${Math.round(f.lon / SAME_FIRE)}`);
    cells.set(f.date, set);
  }
  const out: { observed_at: string; value: number }[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push({ observed_at: d, value: cells.get(d)?.size ?? 0 });
  return out;
}
