// Zet de meetpunten van Rijkswaterstaat die nog meten om naar public/data/rws-meetpunten.json: code, naam, ligging en
// per grootheid het meetapparaat van de actuele reeks. Zie docs/decisions/028-meer-gegevens.md.
//
// Bron: DD-API 2.0 van Rijkswaterstaat (https://ddapi20-waterwebservices.rijkswaterstaat.nl), geen sleutel. Licentie
// volgens het Nationaal Georegister: geen beperkingen. De oude waterwebservices zijn uit (301), de documentatie van de
// nieuwe was op 6-12-2026 niet bereikbaar en een limiet is niet gepubliceerd: daarom één aanvraag tegelijk, met pauze.
//
// Waarom een lijst: de catalogus (±1,7 MB) zegt niet welke punten nog meten; veel reeksen stopten in de jaren '80 en '90.
// De Worker vraagt per meetpunt alleen de actuele reeks op (gefilterd op meetapparaat), zodat het antwoord klein blijft.
//
// Gebruik: node scripts/rws-meetpunten.mjs   (±3 minuten; af en toe opnieuw draaien, bijvoorbeeld elk kwartaal)
import { mkdirSync, writeFileSync } from 'node:fs';

const API = 'https://ddapi20-waterwebservices.rijkswaterstaat.nl';
/**
 * Grootheden en de eenheid die we accepteren (zie shared/water.ts). Niet: geleidendheid (eenheden niet eenduidig, waarden
 * bij zee veel te laag), saliniteit (zelfde meters) en doorzicht (op 6-12-2026 nog één meetpunt).
 */
const MEASURES = { T: ['oC'], WATHTE: ['cm'], TROEBHD: ['FNU', 'NTU'] };
/** Een reeks telt als actueel met een meting in de laatste 45 dagen. */
const RECENT_DAYS = 45;
const BATCH = 25;
const GAP = 600;

const pause = (ms) => new Promise((done) => setTimeout(done, ms));
async function post(path, body) {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(`${API}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .catch((e) => ({ ok: false, status: e.cause?.code ?? e.message }));
    if (res.status === 204) { await pause(GAP); return {}; }
    if (res.ok) { await pause(GAP); return res.json(); }
    if (attempt === 3) throw new Error(`${res.status} voor ${path}`);
    await pause(30_000);
  }
}

const catalogue = await post('/METADATASERVICES/OphalenCatalogus', { CatalogusFilter: { Compartimenten: true, Grootheden: true, Eenheden: true } });
const meta = new Map(catalogue.AquoMetadataLijst.map((m) => [m.AquoMetadata_MessageID, m]));
const places = new Map(catalogue.LocatieLijst.map((l) => [l.Locatie_MessageID, l]));
const since = new Date(Date.now() - RECENT_DAYS * 864e5).toISOString();

const found = new Map();
for (const [measure, units] of Object.entries(MEASURES)) {
  const codes = new Set();
  for (const link of catalogue.AquoMetadataLocatieLijst) {
    const m = meta.get(link.AquoMetaData_MessageID);
    const place = places.get(link.Locatie_MessageID);
    if (m?.Compartiment.Code === 'OW' && m.Grootheid.Code === measure && place) codes.add(place.Code);
  }
  const list = [...codes];
  for (let i = 0; i < list.length; i += BATCH) {
    const json = await post('/ONLINEWAARNEMINGENSERVICES/OphalenLaatsteWaarnemingen', {
      LocatieLijst: list.slice(i, i + BATCH).map((Code) => ({ Code })),
      AquoPlusWaarnemingMetadataLijst: [{ AquoMetadata: { Compartiment: { Code: 'OW' }, Grootheid: { Code: measure } } }],
    });
    for (const w of json.WaarnemingenLijst ?? []) {
      const a = w.AquoMetadata;
      const m = w.MetingenLijst?.[0];
      const at = m && new Date(m.Tijdstip).toISOString();
      if (!at || at < since || a.ProcesType !== 'meting' || !units.includes(a.Eenheid.Code)) continue;
      if (measure === 'WATHTE' && a.Hoedanigheid?.Code !== 'NAP') continue;
      const entry = found.get(w.Locatie.Code) ?? { code: w.Locatie.Code, name: w.Locatie.Naam, lat: +w.Locatie.Lat.toFixed(5), lon: +w.Locatie.Lon.toFixed(5), measures: {} };
      // Meerdere reeksen (diepten) met hetzelfde apparaat: de Worker kiest er later de ondiepste van.
      entry.measures[measure] ??= { apparatus: a.MeetApparaat.Code, unit: a.Eenheid.Code };
      found.set(w.Locatie.Code, entry);
    }
    process.stdout.write(`\r${measure}: ${Math.min(i + BATCH, list.length)}/${list.length}   `);
  }
  console.log();
}

const points = [...found.values()].sort((a, b) => a.code.localeCompare(b.code));
mkdirSync('public/data', { recursive: true });
writeFileSync('public/data/rws-meetpunten.json', `${JSON.stringify({
  made: new Date().toISOString().slice(0, 10),
  source: 'Rijkswaterstaat (DD-API 2.0)',
  points,
})}\n`);
const count = (m) => points.filter((p) => p.measures[m]).length;
console.log(`${points.length} meetpunten: ${Object.keys(MEASURES).map((m) => `${m} ${count(m)}`).join(', ')}`);
