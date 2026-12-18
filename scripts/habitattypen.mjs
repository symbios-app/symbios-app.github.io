// Natuurtypen (habitattypen) per Natura 2000-gebied uit de habitattypenkaart van BIJ12 (Natura 2000-beheerplannen,
// laag "tc": de actuele kaart). Telt per gebied de oppervlakte van elk habitattype op, met de kwaliteit zoals de
// provincie die heeft vastgelegd. Uitkomst: public/data/habitattypen.json (±40 kB), af en toe opnieuw draaien:
//   node scripts/habitattypen.mjs          (alle gebieden)
//   node scripts/habitattypen.mjs 57 69    (alleen deze gebiedsnummers, de rest blijft staan)
// Zwaar voor de bron (±1 miljoen vlakken): één gebied tegelijk, in pagina's van 10.000, met een pauze ertussen.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const WFS = 'https://geoservices.portaalnatuurenlandschap.nl/geoserver/IMNa_NDVH/wfs?service=WFS&version=2.0.0&request=GetFeature';
const PAGE = 10_000;
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

async function get(url, as = 'text') {
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(180_000) });
      if (response.ok) return as === 'json' ? response.json() : response.text();
      if (attempt >= 3) throw new Error(`HTTP ${response.status}`);
    } catch (e) {
      if (attempt >= 3) throw e;
    }
    await sleep(5000 * (attempt + 1));
  }
}

/** Gelijk maken om de namen van BIJ12 ("133-Kampina en Oisterwijkse Vennen") en PDOK ("Kampina & …") te koppelen. */
const plain = (text) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/^\d+-/, '').replace(/&/g, ' en ')
  .replace(/[^a-z0-9]+/g, ' ').trim().replace(/^(de|het) /, '');

/** CSV van GeoServer: FID,veldsituatie_datum,habitat_types (dat laatste tussen aanhalingstekens). */
function rows(csv) {
  return csv.split('\n').slice(1).filter(Boolean).map((line) => {
    const first = line.indexOf(',');
    const second = line.indexOf(',', first + 1);
    return { date: line.slice(first + 1, second), types: line.slice(second + 1).replace(/^"|"\s*$/g, '') };
  });
}

/** "H4030 Droge heiden, 100%, 10738.65m2, Matig;" → [{ code, name, m2, quality }]. Achteraan gelezen: namen kunnen komma's hebben. */
export function parseTypes(text) {
  return text.split(';').map((s) => s.trim()).filter(Boolean).flatMap((entry) => {
    const parts = entry.split(', ');
    if (parts.length < 4) return [];
    const quality = parts.at(-1);
    const m2 = Number(parts.at(-2).replace(/m2$/, ''));
    const label = parts.slice(0, -3).join(', ');
    const space = label.indexOf(' ');
    const code = space > 0 ? label.slice(0, space) : label;
    const name = space > 0 ? label.slice(space + 1) : '';
    return Number.isFinite(m2) && code ? [{ code, name, m2, quality }] : [];
  });
}

const QUALITY = { Goed: 0, Matig: 1, Slecht: 2 };

const natura = JSON.parse(readFileSync('src/data/natura-namen.json', 'utf8')).items.map((i) => i.name);
const byPlain = new Map(natura.map((name) => [plain(name), name]));

const packages = await get(`${WFS}&typeNames=IMNa_NDVH:ndvh_habitat_package_tc&outputFormat=application/json&propertyName=n2000,gebied_nr,package_versie`, 'json');
const only = process.argv.slice(2).map(Number).filter(Number.isInteger);
const sites = [...new Map(packages.features.map((f) => [f.properties.gebied_nr, f.properties])).values()]
  .filter((s) => !only.length || only.includes(s.gebied_nr)).sort((a, b) => a.gebied_nr - b.gebied_nr);
const OUT = 'public/data/habitattypen.json';
const before = only.length && existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : null;
console.log(`${sites.length} gebieden met een habitattypenkaart`);

const items = { ...before?.items };
const unmatched = [];
const names = { ...before?.namen };
for (const site of sites) {
  const name = byPlain.get(plain(site.n2000));
  if (!name) {
    unmatched.push(site.n2000);
    continue;
  }
  const totals = new Map();
  let first = '9999';
  let last = '0000';
  let count = 0;
  for (let start = 0; ; start += PAGE) {
    const csv = await get(`${WFS}&typeNames=IMNa_NDVH:ndvh_habitat_tc_all&outputFormat=csv&propertyName=habitat_types,veldsituatie_datum`
      + `&CQL_FILTER=gebied_nr=${site.gebied_nr}&count=${PAGE}&startIndex=${start}&sortBy=habitat_id`);
    const page = rows(csv);
    count += page.length;
    for (const row of page) {
      if (/^\d{4}/.test(row.date)) {
        first = row.date.slice(0, 4) < first ? row.date.slice(0, 4) : first;
        last = row.date.slice(0, 4) > last ? row.date.slice(0, 4) : last;
      }
      for (const t of parseTypes(row.types)) {
        // H0000 = geen habitattype, H9999 = mogelijk aanwezig; ZGH = zoekgebied (nog niet vastgesteld).
        if (!/^H\d{4}/.test(t.code) || /^H(0000|9999)$/.test(t.code)) continue;
        names[t.code] ??= t.name;
        const total = totals.get(t.code) ?? [0, 0, 0, 0];
        total[QUALITY[t.quality] ?? 3] += t.m2;
        totals.set(t.code, total);
      }
    }
    if (page.length < PAGE) break;
    await sleep(1500);
  }
  // [code, ha goed, ha matig, ha slecht, ha onbekend], grootste eerst; onder 0,05 ha valt weg.
  const types = [...totals].map(([code, q]) => [code, ...q.map((m2) => +(m2 / 10_000).toFixed(1))])
    .filter((t) => t.slice(1).reduce((a, b) => a + b, 0) >= 0.05)
    .sort((a, b) => b.slice(1).reduce((x, y) => x + y, 0) - a.slice(1).reduce((x, y) => x + y, 0));
  items[name] = { nr: site.gebied_nr, versie: site.package_versie, jaren: first <= last ? [Number(first), Number(last)] : null, types };
  console.log(`${site.gebied_nr} ${name}: ${count} vlakken, ${types.length} habitattypen`);
  await sleep(1500);
}

writeFileSync(OUT, `${JSON.stringify({
  bron: 'BIJ12, habitattypenkaart Natura 2000 (actueel, laag tc), geoservices.portaalnatuurenlandschap.nl',
  opgehaald: new Date().toISOString().slice(0, 10),
  namen: Object.fromEntries(Object.entries(names).sort()),
  items: Object.fromEntries(Object.entries(items).sort(([a], [b]) => a.localeCompare(b, 'nl'))),
})}\n`);
console.log(`klaar: ${Object.keys(items).length} gebieden; niet gekoppeld: ${unmatched.join(', ') || 'geen'}`);
