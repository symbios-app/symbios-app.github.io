// BGT begroeide terreindelen via de PDOK OGC API (zonder sleutel).
// `datetime=<nu>` is nodig: zonder dat komen ook vervallen versies van objecten mee.
import { bgtNaarBostype, top10NaarBostype, type Bostype } from '../../shared/bgt';
import { fetchJson, takeSlot } from './cache';
import { hectares, simplify, type Polygon } from './geo';
import { keep } from './idb';

const API = 'https://api.pdok.nl/lv/bgt/ogc/v1/collections/begroeidterreindeel/items';
const MAX_SIDE = 0.05; // graden: ruim genoeg voor zoom 16, nooit een hele provincie
export const BGT_SOURCE = 'BGT / PDOK';

export const TYPES: Record<Bostype, [label: string, colour: string]> = {
  // Okabe-Ito: ook bij kleurenblindheid te onderscheiden.
  loofbos: ['Loofbos', '#009e73'],
  naaldbos: ['Naaldbos', '#0072b2'],
  gemengd: ['Gemengd bos', '#e69f00'],
  heide: ['Heide', '#cc79a7'],
  overig: ['Overig groen', '#bbbbbb'],
};

export type Vlak = { id: string; type: Bostype; bgt: string; plus: string; m2: number; polygons: Polygon[] };
export type Box = { west: number; south: number; east: number; north: number };

export function validateBox({ west, south, east, north }: Box) {
  const values = [west, south, east, north];
  if (!values.every(Number.isFinite) || west < -180 || east > 180 || south < -90 || north > 90) throw new Error('Ongeldige coördinaten.');
  if (east <= west || north <= south) throw new Error('Ongeldig zoekvlak.');
  if (east - west > MAX_SIDE || north - south > MAX_SIDE) throw new Error('Zoekvlak te groot; zoom verder in.');
}

/** Vierkant van 2 × `metres` rond een punt (standaard ±200 × 200 m). */
export function boxAround(lat: number, lon: number, metres = 100): Box {
  const dLat = metres / 111_320;
  const dLon = metres / (111_320 * Math.cos((lat * Math.PI) / 180));
  return { west: lon - dLon, south: lat - dLat, east: lon + dLon, north: lat + dLat };
}

export function parseBgt(json: any): { vlakken: Vlak[]; more: boolean } {
  const vlakken = (json.features ?? []).map(({ id, properties: p, geometry }: any): Vlak => {
    const polygons: Polygon[] = geometry.type === 'MultiPolygon' ? geometry.coordinates : [geometry.coordinates];
    return {
      id: String(id ?? p.lokaal_id), type: bgtNaarBostype(p.fysiek_voorkomen), bgt: p.fysiek_voorkomen ?? 'onbekend', plus: p.plus_fysiek_voorkomen ?? '',
      m2: Math.round(hectares(polygons) * 1e4), polygons,
    };
  });
  return { vlakken, more: (json.links ?? []).some((l: any) => l.rel === 'next') };
}

export async function fetchBgt(box: Box, limit: number) {
  validateBox(box);
  // Naar buiten afronden op ±10 m, zodat bijna hetzelfde vlak de cache raakt.
  const bbox = [Math.floor(box.west * 1e4), Math.floor(box.south * 1e4), Math.ceil(box.east * 1e4), Math.ceil(box.north * 1e4)]
    .map((n) => (n / 1e4).toFixed(4)).join(',');
  return keep(`bgt:${bbox}:${limit}`, 7 * 24 * 3_600_000, async () => {
    takeSlot('pdok-bgt', 30);
    const now = new Date().toISOString().slice(0, 19);
    return parseBgt(await fetchJson(`${API}?f=json&limit=${limit}&bbox=${bbox}&datetime=${now}Z`));
  });
}

// ── Boskaart ────────────────────────────────────────────────────────────────
// Ingezoomd uit de BGT (precies, maar de server doet er per nieuw vak tot tientallen seconden over);
// uitgezoomd uit TOP10NL (1:10.000, zelfde bostypen, 10 tot 20 keer sneller).
const TOP10 = 'https://api.pdok.nl/brt/top10nl/ogc/v1/collections/terrein_vlak/items';
const FOREST = "fysiek_voorkomen IN ('loofbos','naaldbos','gemengd bos','heide')";

export type Source = 'bgt' | 'top10';
export const SOURCES: Record<Source, { label: string; width: number; height: number; perMinute: number; pages: number }> = {
  bgt: { label: 'BGT / PDOK', width: 0.04, height: 0.025, perMinute: 30, pages: 4 },
  top10: { label: 'TOP10NL (Kadaster, PDOK)', width: 0.08, height: 0.05, perMinute: 60, pages: 6 },
};
export type Cell = Box & { key: string };
export type ForestVlak = Vlak & { year?: number };

export function cellsFor({ west, south, east, north }: Box, source: Source = 'bgt'): Cell[] {
  const { width, height } = SOURCES[source];
  const cells: Cell[] = [];
  const round = (n: number) => +n.toFixed(4);
  for (let y = Math.floor(south / height); y * height < north; y++) {
    for (let x = Math.floor(west / width); x * width < east; x++) {
      cells.push({
        key: `${x}:${y}`, west: round(x * width), south: round(y * height),
        east: round((x + 1) * width), north: round((y + 1) * height),
      });
    }
  }
  // Vanuit het midden naar buiten, zodat je eerst ziet waar je naar kijkt.
  const cx = (west + east) / 2, cy = (south + north) / 2;
  const far = (c: Cell) => Math.hypot(((c.west + c.east) / 2 - cx) * 0.62, (c.south + c.north) / 2 - cy);
  return cells.sort((a, b) => far(a) - far(b));
}

export function parseTop10(json: any): ForestVlak[] {
  return (json.features ?? []).flatMap(({ id, properties: p, geometry }: any): ForestVlak[] => {
    const type = top10NaarBostype(p.typelandgebruik);
    if (type === 'overig') return [];
    const polygons: Polygon[] = geometry.type === 'MultiPolygon' ? geometry.coordinates : [geometry.coordinates];
    return [{
      id: String(id), type, bgt: p.typelandgebruik, plus: '', m2: Math.round(hectares(polygons) * 1e4), polygons,
      year: Number(String(p.bronactualiteit ?? '').slice(0, 4)) || undefined,
    }];
  });
}

/** Wacht op een plek binnen de rem per minuut. */
async function slot(source: Source) {
  for (;;) {
    try { return takeSlot(`pdok-${source}`, SOURCES[source].perMinute); } catch { await new Promise((done) => setTimeout(done, 3000)); }
  }
}

async function loadCell(source: Source, cell: Cell) {
  const box = `bbox=${cell.west},${cell.south},${cell.east},${cell.north}`;
  // Op de dag afgerond: dan kan de server hetzelfde antwoord voor iedereen hergebruiken.
  const today = new Date().toISOString().slice(0, 10);
  let url: string | undefined = source === 'bgt'
    ? `${API}?f=json&limit=1000&${box}&datetime=${today}T00:00:00Z&filter-lang=cql2-text&filter=${encodeURIComponent(FOREST)}`
    : `${TOP10}?f=json&limit=1000&${box}`; // TOP10NL kent geen filter op type
  const vlakken: ForestVlak[] = [];
  for (let page = 0; url && page < SOURCES[source].pages; page++) {
    await slot(source);
    const json: any = await fetchJson(url);
    vlakken.push(...(source === 'bgt' ? parseBgt(json).vlakken : parseTop10(json)));
    url = json.links?.find((l: any) => l.rel === 'next')?.href;
  }
  // Randen vereenvoudigen scheelt veel ruimte en tekentijd (BGT ±3 m, overzicht ±8 m).
  const tolerance = source === 'bgt' ? 0.00003 : 0.00008;
  return {
    vlakken: vlakken.map((v) => ({ ...v, polygons: v.polygons.map((p) => p.map((r) => simplify(r, tolerance))) })),
    complete: !url,
  };
}

const pending = new Map<string, ReturnType<typeof loadCell>>();

/** Bos en heide in één vak, 30 dagen bewaard. Gelijktijdige vragen naar hetzelfde vak delen één aanvraag. */
export function forestCell(source: Source, cell: Cell) {
  const key = `bos:${source}:${cell.key}`;
  let request = pending.get(key);
  if (!request) {
    request = keep(key, 30 * 24 * 3_600_000, () => loadCell(source, cell)).finally(() => pending.delete(key));
    pending.set(key, request);
  }
  return request;
}
