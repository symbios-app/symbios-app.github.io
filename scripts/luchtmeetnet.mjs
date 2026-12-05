// Zet de meetstations van Luchtmeetnet om naar public/data/luchtmeetnet.json: nummer, naam, soort, ligging en welke
// van NO₂, PM2,5 en NH₃ er gemeten worden. De lijst-API geeft geen coördinaten, dus per station één aanvraag (±130).
// Bron: https://api.luchtmeetnet.nl/open_api (RIVM en partners, geen sleutel, hoogstens 100 aanvragen per 5 minuten).
// Gebruik: node scripts/luchtmeetnet.mjs   (duurt ±7 minuten; alleen opnieuw draaien als het meetnet verandert)
import { mkdirSync, writeFileSync } from 'node:fs';

const API = 'https://api.luchtmeetnet.nl/open_api';
const WANTED = ['NO2', 'PM25', 'NH3'];
const GAP = 3200;

const pause = (ms) => new Promise((done) => setTimeout(done, ms));
async function get(path) {
  for (let attempt = 0; ; attempt++) {
    // Een verbroken verbinding of 429/5xx: even wachten en opnieuw.
    const res = await fetch(`${API}${path}`).catch((e) => ({ ok: false, status: e.cause?.code ?? e.message }));
    if (res.ok) {
      await pause(GAP);
      return res.json();
    }
    if (attempt === 3) throw new Error(`${res.status} voor ${path}`);
    await pause(30_000);
  }
}

const numbers = [];
for (let page = 1, last = 1; page <= last; page++) {
  const json = await get(`/stations?page=${page}`);
  last = json.pagination.last_page;
  numbers.push(...json.data.map((s) => s.number));
}

const stations = [];
for (const number of numbers) {
  const { data } = await get(`/stations/${number}`);
  const components = WANTED.filter((c) => data.components?.includes(c));
  const [lon, lat] = data.geometry?.coordinates ?? [];
  if (!components.length || !Number.isFinite(lat) || !Number.isFinite(lon)) continue;
  stations.push({
    number, name: data.location, type: data.type, organisation: data.organisation,
    lat: +lat.toFixed(5), lon: +lon.toFixed(5), components,
  });
}

stations.sort((a, b) => a.number.localeCompare(b.number));
mkdirSync('public/data', { recursive: true });
writeFileSync('public/data/luchtmeetnet.json', `${JSON.stringify({
  source: 'RIVM Luchtmeetnet, https://www.luchtmeetnet.nl/',
  made: new Date().toISOString().slice(0, 10),
  stations,
})}\n`);
console.log(`${stations.length} van ${numbers.length} stations meten ${WANTED.join(', ')}`);
