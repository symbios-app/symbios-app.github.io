// Haalt de grenzen van de uitgelichte gebieden bij PDOK, vereenvoudigt ze (±60 m) en bewaart ze in
// src/data/grenzen.json. Eenmalig draaien, of als de lijst in src/data/catalog.ts verandert:
//   node scripts/gebieden-grenzen.mjs
import { writeFileSync } from 'node:fs';

const N2000 = 'https://api.pdok.nl/rvo/natura2000/ogc/v1/collections/natura2000/items?f=json&limit=1000';
const PARKS = 'https://api.pdok.nl/rvo/nationale-parken/ogc/v1/collections/nationaleparken/items?f=json&limit=100';

// slug → naam in het register. De overige gegevens staan in src/data/catalog.ts.
const FROM_N2000 = {
  kampina: 'Kampina & Oisterwijkse Vennen',
  'loonse-en-drunense-duinen': 'Loonse en Drunense Duinen & Leemkuilen',
  veluwe: 'Veluwe',
  biesbosch: 'Biesbosch',
  weerribben: 'Weerribben',
  dwingelderveld: 'Dwingelderveld',
  'drents-friese-wold': 'Drents-Friese Wold & Leggelderveld',
  'groote-peel': 'Groote Peel',
  meinweg: 'Meinweg',
  'sallandse-heuvelrug': 'Sallandse Heuvelrug',
  naardermeer: 'Naardermeer',
  oostvaardersplassen: 'Oostvaardersplassen',
};
const FROM_PARKS = { 'utrechtse-heuvelrug': 'Utrechtse Heuvelrug', 'van-gogh': 'Van Gogh' };

async function features(url) {
  const response = await fetch(url, { headers: { 'User-Agent': 'gebieden-script' }, signal: AbortSignal.timeout(120_000) });
  if (!response.ok) throw new Error(`HTTP ${response.status} ${url}`);
  const json = await response.json();
  if (json.links.some((l) => l.rel === 'next')) throw new Error(`meer dan één pagina: ${url}`);
  return json.features;
}

/** Douglas-Peucker; punten zijn [lon, lat]. */
function simplify(ring, tolerance) {
  const keep = new Uint8Array(ring.length);
  keep[0] = keep[ring.length - 1] = 1;
  const stack = [[0, ring.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, ay] = ring[a];
    const dx = ring[b][0] - ax, dy = ring[b][1] - ay;
    const length = dx * dx + dy * dy;
    let far = 0, index = 0;
    for (let i = a + 1; i < b; i++) {
      const [x, y] = ring[i];
      const t = length ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / length)) : 0;
      const d = (x - ax - t * dx) ** 2 + (y - ay - t * dy) ** 2;
      if (d > far) { far = d; index = i; }
    }
    if (far > tolerance * tolerance) {
      keep[index] = 1;
      stack.push([a, index], [index, b]);
    }
  }
  return ring.filter((_, i) => keep[i]);
}

/** Oppervlakte van een ring in hectare (vlakke benadering, ruim genoeg voor dit doel). */
function hectares(ring) {
  const k = Math.cos((ring[0][1] * Math.PI) / 180);
  let sum = 0;
  for (let i = 0; i < ring.length - 1; i++) sum += ring[i][0] * k * ring[i + 1][1] - ring[i + 1][0] * k * ring[i][1];
  return (Math.abs(sum) / 2) * 111_320 ** 2 / 10_000;
}

function shape(geometry) {
  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  let ha = 0;
  const out = [];
  for (const rings of polygons) {
    if (hectares(rings[0]) < 3) continue;
    const small = [];
    for (const [i, ring] of rings.entries()) {
      if (i > 0 && hectares(ring) < 10) continue;
      ha += hectares(ring) * (i === 0 ? 1 : -1);
      const line = simplify(ring, 0.0007);
      // Als [lat, lon], zoals Leaflet het wil.
      if (line.length >= 4) small.push(line.map(([x, y]) => [+y.toFixed(4), +x.toFixed(4)]));
    }
    if (small.length) out.push(small);
  }
  const points = out.flatMap((p) => p[0]);
  const lats = points.map((p) => p[0]), lons = points.map((p) => p[1]);
  return {
    ha: Math.round(ha),
    bbox: [[Math.min(...lats), Math.min(...lons)], [Math.max(...lats), Math.max(...lons)]],
    polygons: out,
  };
}

const areas = {};
for (const [url, names, field] of [[N2000, FROM_N2000, 'naam_n2k'], [PARKS, FROM_PARKS, 'naam']]) {
  const all = await features(url);
  for (const [slug, name] of Object.entries(names)) {
    const matches = all.filter((f) => f.properties[field] === name);
    if (!matches.length) throw new Error(`niet gevonden: ${name}`);
    // Het register splitst een gebied naar beschermingsregime; de delen samen vormen het gebied.
    const coordinates = matches.flatMap((f) => (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates));
    areas[slug] = shape({ type: 'MultiPolygon', coordinates });
    console.log(`${slug}: ${areas[slug].ha} ha, ${areas[slug].polygons.length} vlakken (${matches.length} delen)`);
  }
}
const file = new URL('../src/data/grenzen.json', import.meta.url);
const json = JSON.stringify({ opgehaald: new Date().toISOString().slice(0, 10), bron: 'PDOK (Natura 2000 en Nationale Parken, RVO)', areas });
writeFileSync(file, `${json}\n`);
console.log(`${Math.round(json.length / 1024)} kB`);
