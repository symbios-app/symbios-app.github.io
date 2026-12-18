// Natuurtypen van een gebied. In Nederland de habitattypen van de Natura 2000-habitattypenkaart (BIJ12): voor een
// Natura 2000-gebied de opgetelde kaart (public/data/habitattypen.json, gemaakt met scripts/habitattypen.mjs), elders de
// vlakken die het kader van de plek raken. Overal de landbedekking van ESA WorldCover 2021, geteld uit de kaarttegels
// binnen de grens.
import { NETHERLANDS, overlaps } from '../../../shared/region';
import { tileRange, toPixels, shares, type TileRange } from '../../../shared/landcover';
import type { Area } from '../types';
import { DAY, cached, request } from './http';

/** [code, ha goed, ha matig, ha slecht, ha onbekend]. */
export type HabitatRow = [string, number, number, number, number];
type HabitatFile = { bron: string; opgehaald: string; namen: Record<string, string>; items: Record<string, { nr: number; jaren: [number, number] | null; types: HabitatRow[] }> };

/** `whole`: de hele kaart van een Natura 2000-gebied; anders de vlakken die het kader raken (in en rond de plek). */
export type Habitats = { rows: HabitatRow[]; names: Record<string, string>; whole: boolean; years: [number, number] | null; partial?: boolean };

let file: Promise<HabitatFile> | null = null;
const loadFile = () => (file ??= fetch('/data/habitattypen.json').then((r) => {
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json() as Promise<HabitatFile>;
}).catch((e) => {
  file = null;
  throw e;
}));

const WFS = 'https://geoservices.portaalnatuurenlandschap.nl/geoserver/IMNa_NDVH/wfs?service=WFS&version=2.0.0&request=GetFeature'
  + '&typeNames=IMNa_NDVH:ndvh_habitat_tc_all';
/** Hoogstens zoveel vlakken voor een plek buiten de Natura 2000-lijst; meer = alleen de eerste. */
const MAX_FEATURES = 3000;
const QUALITY: Record<string, number> = { Goed: 1, Matig: 2, Slecht: 3 };

/** "H4030 Droge heiden, 100%, 10738.65m2, Matig;" → typen met oppervlakte (m²) en kwaliteit. Achteraan gelezen. */
export function parseHabitatTypes(text: string) {
  return text.split(';').map((s) => s.trim()).filter(Boolean).flatMap((entry) => {
    const parts = entry.split(', ');
    if (parts.length < 4) return [];
    const m2 = Number(parts.at(-2)!.replace(/m2$/, ''));
    const label = parts.slice(0, -3).join(', ');
    const space = label.indexOf(' ');
    const code = space > 0 ? label.slice(0, space) : label;
    // H0000 = geen habitattype, H9999 = mogelijk aanwezig.
    return Number.isFinite(m2) && /^H\d{4}/.test(code) && !/^H(0000|9999)$/.test(code) ? [{ code, name: space > 0 ? label.slice(space + 1) : '', m2, quality: parts.at(-1)! }] : [];
  });
}

/** Opgeteld per type, grootste eerst (zoals het bestand). */
export function sumHabitats(entries: ReturnType<typeof parseHabitatTypes>): { rows: HabitatRow[]; names: Record<string, string> } {
  const totals = new Map<string, HabitatRow>();
  const names: Record<string, string> = {};
  for (const e of entries) {
    names[e.code] ??= e.name;
    const row = totals.get(e.code) ?? [e.code, 0, 0, 0, 0];
    const at = (QUALITY[e.quality] ?? 4) as 1 | 2 | 3 | 4;
    row[at] += e.m2 / 10_000;
    totals.set(e.code, row);
  }
  const total = (r: HabitatRow) => r[1] + r[2] + r[3] + r[4];
  return {
    rows: [...totals.values()].map((r) => r.map((v, i) => (i ? +(v as number).toFixed(1) : v)) as HabitatRow)
      .filter((r) => total(r) >= 0.05).sort((a, b) => total(b) - total(a)),
    names,
  };
}

/** Habitattypen in Nederland; null buiten Nederland. */
export function loadHabitats(area: Area): Promise<Habitats | null> {
  if (!overlaps(area.bbox, NETHERLANDS)) return Promise.resolve(null);
  if (area.kind === 'natura2000') {
    return loadFile().then((f) => {
      const item = f.items[area.name];
      return item ? { rows: item.types, names: f.namen, whole: true, years: item.jaren } : { rows: [], names: f.namen, whole: true, years: null };
    });
  }
  return cached(`habitattypen1:${area.ref}`, 30 * DAY, async () => {
    const [[s, w], [n, e]] = area.bbox;
    const csv = await (await request('kaartinfo', `${WFS}&outputFormat=csv&propertyName=habitat_types&count=${MAX_FEATURES}`
      + `&bbox=${[s, w, n, e].map((v) => v.toFixed(5)).join(',')},urn:ogc:def:crs:EPSG::4326`, { priority: 'low' })).text();
    const lines = csv.split('\n').slice(1).filter(Boolean);
    const entries = lines.flatMap((line) => parseHabitatTypes(line.slice(line.indexOf(',') + 1).replace(/^"|"\s*$/g, '')));
    return { ...sumHabitats(entries), whole: false, years: null, partial: lines.length >= MAX_FEATURES };
  });
}

const TILE = (z: number, x: number, y: number) => 'https://wmts.terrascope.be/?service=WMTS&request=GetTile&version=1.0.0'
  + `&layer=esa-worldcover-map-10m-2021-v2_map&style=default&tilematrixset=EPSG:3857&tilematrix=${z}&tilecol=${x}&tilerow=${y}`
  + '&format=image/png&TIME=2021-01-01';

/** Aandeel per klasse van ESA WorldCover (volgorde van LANDCOVER_COLOURS) binnen de grens; null als het niet lukt. */
export type LandCover = { shares: number[]; counted: number; zoom: number };

/** De tegels op een canvas, met een tweede canvas als masker van de grens. Alleen in de browser. */
async function measure(area: Area, range: TileRange): Promise<LandCover | null> {
  if (typeof createImageBitmap === 'undefined' || typeof document === 'undefined') return null;
  const width = (range.x1 - range.x0 + 1) * 256;
  const height = (range.y1 - range.y0 + 1) * 256;
  const make = () => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    return canvas.getContext('2d', { willReadFrequently: true });
  };
  const map = make();
  const mask = make();
  if (!map || !mask) return null;
  const tiles = [];
  for (let x = range.x0; x <= range.x1; x++) for (let y = range.y0; y <= range.y1; y++) tiles.push({ x, y });
  // Een tegel die onderweg afbreekt (dat gebeurt soms bij Terrascope) nog één keer.
  const tile = (x: number, y: number) => request('worldcover', TILE(range.z, x, y), { priority: 'low' })
    .catch(() => new Promise((wait) => setTimeout(wait, 1500)).then(() => request('worldcover', TILE(range.z, x, y), { priority: 'low' })));
  await Promise.all(tiles.map(async ({ x, y }) => {
    const blob = await (await tile(x, y)).blob();
    const image = await createImageBitmap(blob);
    map.drawImage(image, (x - range.x0) * 256, (y - range.y0) * 256);
    image.close();
  }));
  mask.fillStyle = '#000';
  for (const polygon of area.polygons) {
    mask.beginPath();
    for (const ring of toPixels(polygon, range)) ring.forEach(([px, py], i) => (i ? mask.lineTo(px, py) : mask.moveTo(px, py)));
    // De gaten (volgende ringen) vallen weg met de even-oneven-regel.
    mask.fill('evenodd');
  }
  const counted = shares(map.getImageData(0, 0, width, height).data, mask.getImageData(0, 0, width, height).data);
  return counted ? { ...counted, zoom: range.z } : null;
}

export function loadLandCover(area: Area): Promise<LandCover | null> {
  return cached(`landbedekking1:${area.ref}`, 180 * DAY, () => measure(area, tileRange(area.bbox)));
}
