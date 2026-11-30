// Pure meetkunde. Coördinaten als [lengte, breedte] (WGS84), zoals GeoJSON.
export type Point = [number, number];
export type Polygon = Point[][]; // eerste ring = buitenrand, daarna gaten; ringen zijn gesloten
export type Bbox = [[number, number], [number, number]]; // [[zuid, west], [noord, oost]], zoals Leaflet

function inRing([x, y]: Point, ring: Point[]) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export const contains = (polygons: Polygon[], lat: number, lon: number) =>
  polygons.some(([outer, ...holes]) => inRing([lon, lat], outer) && !holes.some((h) => inRing([lon, lat], h)));

export function bboxOf(polygons: Polygon[]): Bbox {
  let s = 90, w = 180, n = -90, e = -180;
  for (const [outer] of polygons) {
    for (const [lon, lat] of outer) {
      s = Math.min(s, lat); n = Math.max(n, lat); w = Math.min(w, lon); e = Math.max(e, lon);
    }
  }
  return [[s, w], [n, e]];
}

/** Oppervlak met teken (positief = tegen de klok in), in vierkante meters. */
function signedArea(ring: Point[]) {
  const k = Math.cos((ring[0][1] * Math.PI) / 180);
  let sum = 0;
  for (let i = 0; i < ring.length - 1; i++) sum += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
  return (sum / 2) * k * 111_320 ** 2;
}

export const hectares = (polygons: Polygon[]) => polygons.reduce(
  (total, [outer, ...holes]) => total + Math.abs(signedArea(outer)) - holes.reduce((h, r) => h + Math.abs(signedArea(r)), 0), 0) / 1e4;

/** Douglas-Peucker: laat punten weg die minder dan `tolerance` graden van de lijn afliggen. */
export function simplify(ring: Point[], tolerance: number): Point[] {
  if (ring.length < 5) return ring;
  const keep = new Set([0, ring.length - 1]);
  // Een gesloten ring eerst in tweeën: het verste punt vanaf het begin blijft ook.
  let far = 0, best = -1;
  ring.forEach(([x, y], i) => {
    const d = (x - ring[0][0]) ** 2 + (y - ring[0][1]) ** 2;
    if (d > best) { best = d; far = i; }
  });
  keep.add(far);
  const stack: [number, number][] = [[0, far], [far, ring.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    const [ax, ay] = ring[a];
    const dx = ring[b][0] - ax, dy = ring[b][1] - ay;
    const length = dx * dx + dy * dy;
    let index = -1, worst = tolerance * tolerance;
    for (let i = a + 1; i < b; i++) {
      const t = length ? Math.max(0, Math.min(1, ((ring[i][0] - ax) * dx + (ring[i][1] - ay) * dy) / length)) : 0;
      const d = (ring[i][0] - ax - t * dx) ** 2 + (ring[i][1] - ay - t * dy) ** 2;
      if (d > worst) { worst = d; index = i; }
    }
    if (index >= 0) { keep.add(index); stack.push([a, index], [index, b]); }
  }
  return [...keep].sort((a, b) => a - b).map((i) => ring[i]);
}

/** Korte WKT-veelhoeken voor GBIF: alleen buitenranden, tegen de klok in, hooguit `budget` punten samen. */
export function toWkt(polygons: Polygon[], budget = 150, maxParts = 8): string[] {
  const outers = polygons.map(([outer]) => outer)
    .sort((a, b) => Math.abs(signedArea(b)) - Math.abs(signedArea(a))).slice(0, maxParts);
  for (let tolerance = 0.0001; ; tolerance *= 1.6) {
    const rings = outers.map((r) => simplify(r, tolerance)).filter((r) => r.length >= 4);
    if (rings.reduce((n, r) => n + r.length, 0) <= budget || tolerance > 1) {
      return rings.map((r) => {
        const ordered = signedArea(r) < 0 ? [...r].reverse() : r;
        return `POLYGON((${ordered.map(([x, y]) => `${+x.toFixed(5)} ${+y.toFixed(5)}`).join(',')}))`;
      });
    }
  }
}

/** Kruist de rand van een getekend vlak zichzelf? */
export function crossesItself(ring: Point[]) {
  const side = (a: Point, b: Point, c: Point) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
  for (let i = 0; i < ring.length - 1; i++) {
    for (let j = i + 2; j < ring.length - 1; j++) {
      if (i === 0 && j === ring.length - 2) continue; // eerste en laatste zijde delen een hoekpunt
      const [a, b, c, d] = [ring[i], ring[i + 1], ring[j], ring[j + 1]];
      if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) return true;
    }
  }
  return false;
}

/** Afstand in km van een punt tot een gebied: 0 als het erin ligt, anders tot de dichtstbijzijnde rand. */
export function distanceToArea(polygons: Polygon[], lat: number, lon: number) {
  if (contains(polygons, lat, lon)) return 0;
  const kx = 111.32 * Math.cos((lat * Math.PI) / 180);
  const ky = 110.57;
  let best = Infinity;
  for (const polygon of polygons) {
    for (const ring of polygon) {
      for (let i = 0; i < ring.length - 1; i++) {
        // In km rond het punt, dan de afstand tot het lijnstuk.
        const ax = (ring[i][0] - lon) * kx, ay = (ring[i][1] - lat) * ky;
        const bx = (ring[i + 1][0] - lon) * kx, by = (ring[i + 1][1] - lat) * ky;
        const dx = bx - ax, dy = by - ay;
        const length = dx * dx + dy * dy;
        const t = length ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / length)) : 0;
        best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy));
      }
    }
  }
  return best;
}

/**
 * Punten binnen een gebied voor modelbronnen: één per ±5000 ha, hoogstens `max`, op verschillende
 * modelcellen (afgerond op `cell` graden). Het eerste punt is altijd `centre`.
 */
export function samplePoints(polygons: Polygon[], centre: { lat: number; lon: number }, ha: number, max = 4, cell = 0.1) {
  const wanted = Math.max(1, Math.min(max, Math.ceil(ha / 5000)));
  const out = [centre];
  if (wanted === 1) return out;
  const [[s, w], [n, e]] = bboxOf(polygons);
  const key = (p: { lat: number; lon: number }) => `${Math.round(p.lat / cell)}:${Math.round(p.lon / cell)}`;
  const seen = new Set([key(centre)]);
  for (const [fy, fx] of [[0.25, 0.25], [0.75, 0.75], [0.25, 0.75], [0.75, 0.25], [0.5, 0.2], [0.5, 0.8], [0.2, 0.5], [0.8, 0.5]]) {
    if (out.length >= wanted) break;
    const p = { lat: +(s + (n - s) * fy).toFixed(4), lon: +(w + (e - w) * fx).toFixed(4) };
    if (!contains(polygons, p.lat, p.lon) || seen.has(key(p))) continue;
    seen.add(key(p));
    out.push(p);
  }
  return out;
}

/** Een punt dat zeker in het grootste deel ligt (voor puntvragen zoals weer en bodem). */
export function pointInside(polygons: Polygon[]): { lat: number; lon: number } {
  const [outer, ...holes] = [...polygons].sort((a, b) => Math.abs(signedArea(b[0])) - Math.abs(signedArea(a[0])))[0];
  const [[s, w], [n, e]] = bboxOf([[outer]]);
  // Zoek op een paar breedtes het midden van het langste stuk binnen het vlak.
  for (const f of [0.5, 0.4, 0.6, 0.25, 0.75]) {
    const lat = s + (n - s) * f;
    const xs: number[] = [];
    for (const ring of [outer, ...holes]) {
      for (let i = 0; i < ring.length - 1; i++) {
        const [x1, y1] = ring[i], [x2, y2] = ring[i + 1];
        if (y1 > lat !== y2 > lat) xs.push(x1 + ((lat - y1) / (y2 - y1)) * (x2 - x1));
      }
    }
    xs.sort((a, b) => a - b);
    let lon = NaN, widest = 0;
    for (let i = 0; i + 1 < xs.length; i += 2) {
      if (xs[i + 1] - xs[i] > widest) { widest = xs[i + 1] - xs[i]; lon = (xs[i] + xs[i + 1]) / 2; }
    }
    if (widest > 0) return { lat: +lat.toFixed(5), lon: +lon.toFixed(5) };
  }
  return { lat: +((s + n) / 2).toFixed(5), lon: +((w + e) / 2).toFixed(5) };
}
