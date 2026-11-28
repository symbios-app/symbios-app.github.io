// BGT begroeide terreindelen via de PDOK OGC API (zonder sleutel).
// `datetime=<nu>` is nodig: zonder dat komen ook vervallen versies van objecten mee.
import { bgtNaarBostype, type Bostype } from '../../shared/bgt';
import { fetchJson, takeSlot } from './cache';
import { hectares, type Polygon } from './geo';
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

export type Vlak = { type: Bostype; bgt: string; plus: string; m2: number; polygons: Polygon[] };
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
  const vlakken = (json.features ?? []).map(({ properties: p, geometry }: any): Vlak => {
    const polygons: Polygon[] = geometry.type === 'MultiPolygon' ? geometry.coordinates : [geometry.coordinates];
    return {
      type: bgtNaarBostype(p.fysiek_voorkomen), bgt: p.fysiek_voorkomen ?? 'onbekend', plus: p.plus_fysiek_voorkomen ?? '',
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
