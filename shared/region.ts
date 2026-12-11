// Waar welke bron gegevens heeft, en wat het halfrond met de seizoenen doet. Ruwe kaders: buiten het kader zijn
// er zeker geen gegevens (dan hoeft de bron niet gevraagd te worden); binnen het kader meestal wel.
import type { Bbox } from './geo';

/** Nederland met wat rand (BRO-peilbuizen, PDOK-kaart en -grenzen). */
export const NETHERLANDS: Bbox = [[50.7, 3.2], [53.7, 7.3]];
/** Het Europese domein van CAMS: alleen daar is ammoniak beschikbaar (Open-Meteo kiest het vanzelf). */
export const CAMS_EUROPE: Bbox = [[30, -25], [72, 45]];

/** Frankrijk met Corsica en de overzeese departementen: Hub'Eau (grondwater). */
export const FRANCE: Bbox[] = [
  [[41.3, -5.3], [51.2, 9.7]], [[15.8, -61.9], [16.6, -61.0]], [[14.35, -61.3], [14.9, -60.75]],
  [[2.1, -54.7], [5.8, -51.6]], [[-21.4, 55.2], [-20.85, 55.85]], [[-13.05, 44.95], [-12.6, 45.35]],
];
/** De VS met Alaska, Hawaï en Puerto Rico: USGS (grondwater). */
export const USA: Bbox[] = [
  [[24.4, -125], [49.5, -66.9]], [[51, -180], [71.5, -129.9]], [[18.8, -160.3], [22.3, -154.7]], [[17.8, -67.3], [18.6, -65.2]],
];

export const overlaps = (a: Bbox, b: Bbox) => a[0][0] <= b[1][0] && a[1][0] >= b[0][0] && a[0][1] <= b[1][1] && a[1][1] >= b[0][1];
export const overlapsAny = (a: Bbox, boxes: Bbox[]) => boxes.some((b) => overlaps(a, b));
export const insideBox = (lat: number, lon: number, b: Bbox) => lat >= b[0][0] && lat <= b[1][0] && lon >= b[0][1] && lon <= b[1][1];

/** De maand zoals op het noordelijk halfrond: op het zuidelijk halfrond schuiven de seizoenen een half jaar. */
export const seasonMonth = (month: number, latitude = 0) => (latitude < 0 ? ((month + 5) % 12) + 1 : month);

/** Het groeiseizoen: april tot en met september, op het zuidelijk halfrond oktober tot en met maart. */
export const growingSeason = (month: number, latitude = 0) => {
  const m = seasonMonth(month, latitude);
  return m >= 4 && m <= 9;
};

/** De rechthoek die een webkaarttegel (x, y, zoom) beslaat. */
export function tileBox(x: number, y: number, z: number): Bbox {
  const n = 2 ** z;
  const lat = (row: number) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * row) / n))) * 180) / Math.PI;
  return [[lat(y + 1), (x / n) * 360 - 180], [lat(y), ((x + 1) / n) * 360 - 180]];
}

/**
 * Ruwe omtrek van Nederland, ruim binnen de grens en de kust ([lengte, breedte]). Een kaarttegel die er helemaal
 * binnen valt, wordt volledig door de PDOK-kaart bedekt; de wereldkaart hoeft die dan niet op te halen.
 */
const CORE: [number, number][] = [
  [3.7, 51.45], [4.3, 51.45], [4.75, 51.5], [5.2, 51.42], [5.55, 51.38], [5.85, 51.42], [5.9, 51.7], [5.85, 51.78],
  [6.05, 51.87], [6.3, 51.92], [6.65, 52.02], [6.85, 52.22], [6.85, 52.45], [6.6, 52.6], [6.7, 52.75], [7.0, 52.9],
  [7.1, 53.15], [6.85, 53.28], [6.2, 53.35], [5.6, 53.2], [5.0, 53.0], [4.75, 52.85], [4.65, 52.4], [4.4, 52.1],
  [4.15, 51.9], [3.6, 51.5],
];

function inCore(lat: number, lon: number) {
  let inside = false;
  for (let i = 0, j = CORE.length - 1; i < CORE.length; j = i++) {
    const [xi, yi] = CORE[i];
    const [xj, yj] = CORE[j];
    if ((yi > lat) !== (yj > lat) && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Valt de tegel helemaal binnen Nederland (hoeken en midden van de randen)? */
export function tileInNetherlands(x: number, y: number, z: number) {
  const [[s, w], [n, e]] = tileBox(x, y, z);
  const lats = [s, (s + n) / 2, n];
  const lons = [w, (w + e) / 2, e];
  return lats.every((lat) => lons.every((lon) => inCore(lat, lon)));
}
