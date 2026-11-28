// BGT begroeide terreindelen via de PDOK OGC API (zonder sleutel).
// `datetime=<nu>` is nodig: zonder dat komen ook vervallen versies van objecten mee.
import { bgtNaarBostype, type Bostype } from '../../shared/bgt';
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

// ── Overzichtskaart ─────────────────────────────────────────────────────────
// Alleen bos en heide, per vast vak van ±2,8 × 2,8 km. Zo hoeft gras, tuin en berm niet mee en
// worden eenmaal opgehaalde vakken hergebruikt.
export const CELL = { width: 0.04, height: 0.025 };
const FOREST = "fysiek_voorkomen IN ('loofbos','naaldbos','gemengd bos','heide')";

export type Cell = Box & { key: string };

export function cellsFor({ west, south, east, north }: Box): Cell[] {
  const cells: Cell[] = [];
  for (let y = Math.floor(south / CELL.height); y * CELL.height < north; y++) {
    for (let x = Math.floor(west / CELL.width); x * CELL.width < east; x++) {
      const round = (n: number) => +n.toFixed(4);
      cells.push({
        key: `${x}:${y}`, west: round(x * CELL.width), south: round(y * CELL.height),
        east: round((x + 1) * CELL.width), north: round((y + 1) * CELL.height),
      });
    }
  }
  // Vanuit het midden naar buiten, zodat je eerst ziet waar je naar kijkt.
  const cx = (west + east) / 2, cy = (south + north) / 2;
  const far = (c: Cell) => Math.hypot(((c.west + c.east) / 2 - cx) * 0.62, (c.south + c.north) / 2 - cy);
  return cells.sort((a, b) => far(a) - far(b));
}

/** Wacht op een plek binnen de rem van 30 aanvragen per minuut. */
async function slot(stopped: () => boolean) {
  for (;;) {
    if (stopped()) throw new Error('gestopt');
    try { return takeSlot('pdok-bgt', 30); } catch { await new Promise((done) => setTimeout(done, 3000)); }
  }
}

/** Bos en heide in één vak, 30 dagen bewaard. */
export const forestCell = (cell: Cell, stopped: () => boolean) => keep(`bgtcel:${cell.key}`, 30 * 24 * 3_600_000, async () => {
  const now = new Date().toISOString().slice(0, 19);
  let url: string | undefined = `${API}?f=json&limit=1000&bbox=${cell.west},${cell.south},${cell.east},${cell.north}`
    + `&datetime=${now}Z&filter-lang=cql2-text&filter=${encodeURIComponent(FOREST)}`;
  const vlakken: Vlak[] = [];
  for (let page = 0; url && page < 4; page++) {
    await slot(stopped);
    const json: any = await fetchJson(url);
    vlakken.push(...parseBgt(json).vlakken);
    url = json.links?.find((l: any) => l.rel === 'next')?.href;
  }
  // Randen op ±3 m vereenvoudigen scheelt veel ruimte en tekentijd.
  return {
    vlakken: vlakken.map((v) => ({ ...v, polygons: v.polygons.map((p) => p.map((r) => simplify(r, 0.00003))) })),
    complete: !url,
  };
});
