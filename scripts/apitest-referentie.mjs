// Maakt twee vaste lijsten voor de API-verkenner (eenmalig, of als ze verouderd zijn):
//   node scripts/apitest-referentie.mjs natura     → namen en begrenzing van de Natura 2000-gebieden
//   node scripts/apitest-referentie.mjs stations   → meetstations van Luchtmeetnet met coördinaten
// Luchtmeetnet staat 100 aanvragen per 5 minuten toe; dit script doet er hooguit 10 per minuut.
import { mkdirSync, writeFileSync } from 'node:fs';

const OUT = new URL('../src/apitest/data/', import.meta.url);
const today = new Date().toISOString().slice(0, 10);
const pause = (ms) => new Promise((done) => setTimeout(done, ms));
const round = (n) => +n.toFixed(5);

async function getJson(url) {
  for (let attempt = 1; ; attempt++) {
    const response = await fetch(url, { headers: { 'User-Agent': 'apitest-referentie' }, signal: AbortSignal.timeout(120_000) });
    if (response.ok) return response.json();
    if (attempt === 3) throw new Error(`HTTP ${response.status} ${url}`);
    await pause(60_000);
  }
}

function save(name, items) {
  mkdirSync(OUT, { recursive: true });
  writeFileSync(new URL(name, OUT), `${JSON.stringify({ opgehaald: today, items })}\n`);
  console.log(`${name}: ${items.length} regels`);
}

async function natura() {
  let url = 'https://api.pdok.nl/rvo/natura2000/ogc/v1/collections/natura2000/items?f=json&limit=1000';
  const areas = new Map();
  while (url) {
    const page = await getJson(url);
    for (const { properties, geometry } of page.features) {
      const box = areas.get(properties.naam_n2k) ?? [90, 180, -90, -180]; // zuid, west, noord, oost
      for (const [lon, lat] of geometry.coordinates.flat(geometry.type === 'MultiPolygon' ? 2 : 1)) {
        box[0] = Math.min(box[0], lat); box[1] = Math.min(box[1], lon);
        box[2] = Math.max(box[2], lat); box[3] = Math.max(box[3], lon);
      }
      areas.set(properties.naam_n2k, box);
    }
    url = page.links.find((l) => l.rel === 'next')?.href;
  }
  save('natura-namen.json', [...areas].filter(([n]) => n).sort(([a], [b]) => a.localeCompare(b, 'nl'))
    .map(([name, box]) => ({ name, bbox: box.map(round) })));
}

async function stations() {
  const base = 'https://api.luchtmeetnet.nl/open_api/stations';
  const numbers = [];
  for (let page = 1, last = 1; page <= last; page++) {
    const json = await getJson(`${base}?page=${page}`);
    last = json.pagination.last_page;
    numbers.push(...json.data.map((s) => s.number));
    await pause(6500);
  }
  console.log(`${numbers.length} stations, details ophalen…`);
  const items = [];
  for (const id of numbers) {
    const { data } = await getJson(`${base}/${id}`);
    const [lon, lat] = data.geometry.coordinates;
    items.push({ id, name: data.location, lat: round(lat), lon: round(lon), type: data.type, organisation: data.organisation, components: data.components });
    if (items.length % 20 === 0) console.log(`${items.length}/${numbers.length}`);
    await pause(6500);
  }
  save('luchtmeetnet-stations.json', items);
}

await { natura, stations }[process.argv[2]]();
