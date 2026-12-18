// Landbedekking binnen een gebied uit de kaarttegels van ESA WorldCover 2021: welke tegels, waar een punt op de tegels
// valt (Web Mercator) en welk deel van de pixels binnen de grens bij elke klasse hoort. Pure rekenwerk, zonder canvas.
import type { Bbox, Polygon } from './geo';

/** De elf klassen van ESA WorldCover met hun vaste kleuren (productbeschrijving v2), in deze volgorde. */
export const LANDCOVER_COLOURS: [number, number, number][] = [
  [0x00, 0x64, 0x00], [0xff, 0xbb, 0x22], [0xff, 0xff, 0x4c], [0xf0, 0x96, 0xff], [0xfa, 0x00, 0x00], [0xb4, 0xb4, 0xb4],
  [0xf0, 0xf0, 0xf0], [0x00, 0x64, 0xc8], [0x00, 0x96, 0xa0], [0x00, 0xcf, 0x75], [0xfa, 0xe6, 0xa0],
];

const TILE = 256;
/** Tegel (fractie) van een lengte- en breedtegraad op zoom z. */
export const tileX = (lon: number, z: number) => ((lon + 180) / 360) * 2 ** z;
export function tileY(lat: number, z: number) {
  const r = (Math.max(-85, Math.min(85, lat)) * Math.PI) / 180;
  return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z;
}

export type TileRange = { z: number; x0: number; x1: number; y0: number; y1: number };

/**
 * De grootste zoom (tot `maxZoom`; 13 ≈ 10–19 m per pixel, de resolutie van WorldCover) waarop het kader in hoogstens
 * `maxTiles` tegels past.
 */
export function tileRange(bbox: Bbox, maxTiles = 9, maxZoom = 13): TileRange {
  const [[s, w], [n, e]] = bbox;
  for (let z = maxZoom; ; z--) {
    const range = { z, x0: Math.floor(tileX(w, z)), x1: Math.floor(tileX(e, z)), y0: Math.floor(tileY(n, z)), y1: Math.floor(tileY(s, z)) };
    if ((range.x1 - range.x0 + 1) * (range.y1 - range.y0 + 1) <= maxTiles || z <= 1) return range;
  }
}

/** Een veelhoek in pixels van het tegelvlak (linksboven = tegel x0, y0). */
export const toPixels = (polygon: Polygon, range: TileRange) => polygon.map((ring) => ring.map(([lon, lat]) =>
  [(tileX(lon, range.z) - range.x0) * TILE, (tileY(lat, range.z) - range.y0) * TILE] as [number, number]));

/** De dichtstbijzijnde klasse bij een kleur, of -1 als niets in de buurt komt (rand van een tegel, of geen gegevens). */
export function classOf(r: number, g: number, b: number, tolerance = 40): number {
  let best = -1;
  let distance = tolerance * tolerance;
  LANDCOVER_COLOURS.forEach(([cr, cg, cb], i) => {
    const d = (r - cr) ** 2 + (g - cg) ** 2 + (b - cb) ** 2;
    if (d <= distance) {
      distance = d;
      best = i;
    }
  });
  return best;
}

/**
 * Het aandeel van elke klasse (som 1) onder de pixels waar het masker niet leeg is (alfa > 127) en de kaart een klasse
 * heeft. `pixels` en `mask` zijn RGBA (zoals getImageData). Null als er te weinig te tellen is.
 */
export function shares(pixels: ArrayLike<number>, mask: ArrayLike<number>, minimum = 50): { shares: number[]; counted: number } | null {
  const counts = new Array<number>(LANDCOVER_COLOURS.length).fill(0);
  // Dezelfde kleur komt heel vaak achter elkaar: onthouden scheelt rekenwerk.
  const known = new Map<number, number>();
  let counted = 0;
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    if (mask[i + 3] <= 127 || pixels[i + 3] <= 127) continue;
    const key = (pixels[i] << 16) | (pixels[i + 1] << 8) | pixels[i + 2];
    let k = known.get(key);
    if (k === undefined) {
      k = classOf(pixels[i], pixels[i + 1], pixels[i + 2]);
      known.set(key, k);
    }
    if (k < 0) continue;
    counts[k]++;
    counted++;
  }
  return counted >= minimum ? { shares: counts.map((c) => c / counted), counted } : null;
}
