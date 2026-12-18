// Nagebootste antwoorden in de vorm van de echte bronnen. ALLEEN voor tests: de site zelf verzint niets.
import { readFileSync } from 'node:fs';
import { addDays, localToday } from '../shared/dates';

export const TODAY = localToday();
const days = (from: string) => {
  const out: string[] = [];
  for (let d = from; d < TODAY; d = addDays(d, 1)) out.push(d);
  return out;
};
const wave = (date: string, base: number, amplitude: number) => base + amplitude * Math.sin(Date.parse(date) / 5.8e9);

/** Het archief voor de gevraagde periode (start_date tot en met end_date), hooguit tot gisteren. */
const archive = (u: URL) => {
  const end = u.searchParams.get('end_date') ?? TODAY;
  const time = days(u.searchParams.get('start_date') ?? '2016-01-01').filter((d) => d <= end);
  return {
    latitude: 52.3, longitude: 5.11,
    daily: {
      time,
      temperature_2m_mean: time.map((d) => wave(d, 11, 7)),
      // Elke derde kalenderdag regen (op de datum, niet de plek in het antwoord: het archief komt in stukken).
      precipitation_sum: time.map((d) => (Math.round(Date.parse(d) / 864e5) % 3 ? 0 : 6)),
      et0_fao_evapotranspiration: time.map(() => 2),
      soil_temperature_0_to_7cm_mean: time.map((d) => wave(d, 11, 6)),
      soil_moisture_0_to_7cm_mean: time.map((d) => wave(d, 0.3, 0.05)),
      soil_moisture_28_to_100cm_mean: time.map((d) => wave(d, 0.32, 0.03)),
      temperature_2m_max: time.map((d) => wave(d, 15, 8)),
      relative_humidity_2m_min: time.map((d) => wave(d, 60, 15)),
      relative_humidity_2m_mean: time.map((d) => wave(d, 80, 8)),
      wind_speed_10m_max: time.map(() => 18),
      // Vorst en zon (een eigen aanvraag op het tabblad Klimaat en weer): 's winters onder nul, zon in seconden.
      temperature_2m_min: time.map((d) => wave(d, 6, 7)),
      sunshine_duration: time.map((d) => wave(d, 18_000, 12_000)),
    },
  };
};

/** De verwachting: dezelfde dagvelden, en de komende week elke dag 9 mm regen (een natte week). */
const outlook = (u: URL) => {
  const time: string[] = [];
  for (let d = addDays(TODAY, -Number(u.searchParams.get('past_days') ?? 0)); d < addDays(TODAY, Number(u.searchParams.get('forecast_days') ?? 7)); d = addDays(d, 1)) time.push(d);
  return {
    latitude: 52.3, longitude: 5.11,
    daily: {
      time,
      temperature_2m_mean: time.map((d) => wave(d, 11, 7)),
      precipitation_sum: time.map((d) => (d >= TODAY ? 9 : 0)),
      et0_fao_evapotranspiration: time.map(() => 2),
      temperature_2m_max: time.map((d) => wave(d, 15, 8)),
      relative_humidity_2m_min: time.map((d) => wave(d, 60, 15)),
      relative_humidity_2m_mean: time.map((d) => wave(d, 80, 8)),
      wind_speed_10m_max: time.map(() => 18),
      // Vorst en zon (een eigen aanvraag op het tabblad Klimaat en weer): 's winters onder nul, zon in seconden.
      temperature_2m_min: time.map((d) => wave(d, 6, 7)),
      sunshine_duration: time.map((d) => wave(d, 18_000, 12_000)),
    },
  };
};

const air = () => {
  const time = days('2024-01-01').flatMap((d) => Array.from({ length: 24 }, (_, h) => `${d}T${String(h).padStart(2, '0')}:00`));
  return { latitude: 52.3, longitude: 5.11, hourly: { time, ammonia: time.map(() => 2), nitrogen_dioxide: time.map(() => 12), pm2_5: time.map(() => 8) } };
};

const ring = [[5.1, 52.29], [5.13, 52.29], [5.13, 52.31], [5.1, 52.31], [5.1, 52.29]];

/** Net als Open-Meteo: bij meerdere punten een lijst, bij één punt een object. */
/** Per gevraagd punt een antwoord, met de coördinaten van dat punt (zoals Open-Meteo de modelcel teruggeeft). */
const perPoint = (u: URL, one: () => object) => {
  const lats = (u.searchParams.get('latitude') ?? '').split(',');
  const lons = (u.searchParams.get('longitude') ?? '').split(',');
  const at = (i: number) => ({ ...one(), ...(lats[i] && lons[i] ? { latitude: Number(lats[i]), longitude: Number(lons[i]) } : {}) });
  return lats.length > 1 ? lats.map((_, i) => at(i)) : at(0);
};

const current = (u: URL) => {
  const time = `${TODAY}T12:00`;
  const fields = (u.searchParams.get('current') ?? '').split(',');
  const values: Record<string, number> = {
    temperature_2m: 7.5, relative_humidity_2m: 89, wind_speed_10m: 11.5, wind_direction_10m: 203,
    soil_temperature_0cm: 7.9, soil_moisture_0_to_1cm: 0.267, ammonia: 5.1, nitrogen_dioxide: 14.3, pm2_5: 9.8,
  };
  return {
    latitude: 52.3, longitude: 5.11,
    current: { time, ...Object.fromEntries(fields.map((f) => [f, values[f] ?? 0])) },
    ...(u.searchParams.has('hourly') ? { hourly: { time: [`${TODAY}T11:00`, time], precipitation: [0.4, 0.6] } } : {}),
  };
};

/** Heideplanten (echte namen, zoals GBIF ze teruggeeft) voor de Ellenberg-waarden. */
export const HEATH = ['Calluna vulgaris (L.) Hull', 'Erica tetralix L.', 'Molinia caerulea (L.) Moench', 'Empetrum nigrum L.', 'Vaccinium myrtillus L.',
  'Vaccinium vitis-idaea L.', 'Deschampsia flexuosa (L.) Trin.', 'Genista anglica L.', 'Drosera rotundifolia L.', 'Narthecium ossifragum (L.) Huds.',
  'Eriophorum angustifolium Honck.', 'Juncus squarrosus L.', 'Potentilla erecta (L.) Raeusch.', 'Carex pilulifera L.', 'Festuca ovina L.'];

/** Eén jaar Sentinel-2 zoals de Worker het geeft: elke tien dagen, groen in de zomer en kaal in de winter. */
const satelliteYear = (year: number) => {
  const intervals = [];
  for (let from = `${year}-01-01`; from < `${year + 1}-01-01` && from < TODAY; from = addDays(from, 10)) {
    const season = Math.sin(((Date.parse(from) - Date.parse(`${year}-04-15`)) / 3.156e10) * 2 * Math.PI);
    intervals.push({ from, to: addDays(from, 10), ndvi: 0.55 + 0.25 * season, ndmi: 0.2 + 0.1 * season, clear: 0.9, pixels: 900 });
  }
  return { year, source: 'Copernicus Sentinel-2 L2A', metres: 20, units: 2, stale: false, intervals };
};

/** Rijkswaterstaat via onze Worker: een uur geleden gemeten, watertemperatuur en waterstand. */
export const surfaceWater = (code: string) => {
  const observed_at = new Date(Date.now() - 3_600_000).toISOString();
  const reading = { source: 'Rijkswaterstaat', observed_at, resolution_m: null, confidence_tier: 2, status: 'ok' };
  return { code, name: code, source: 'Rijkswaterstaat', stale: false, readings: [
    { ...reading, measure: 'T', value: 7.4, unit: '°C' }, { ...reading, measure: 'WATHTE', value: -12, unit: 'cm NAP' },
  ] };
};

/** Luchtmeetnet: elk uur van de gevraagde week tot nu, met een dagritme; NO₂ hoger dan fijnstof en ammoniak. */
export function luchtmeetnet(u: URL) {
  const formula = u.searchParams.get('formula') ?? 'NO2';
  const base = ({ NO2: 14, PM25: 7, NH3: 4 } as Record<string, number>)[formula] ?? 5;
  const end = Math.min(Date.parse(u.searchParams.get('end')!), Date.now());
  const data = [];
  for (let at = Date.parse(u.searchParams.get('start')!); at < end; at += 3_600_000) {
    const start = new Date(at).toISOString().replace('.000Z', '+00:00');
    data.push({ station_number: u.searchParams.get('station_number'), formula, value: base + (new Date(at).getUTCHours() % 6), timestamp_measured_start: start });
  }
  return { pagination: { last_page: 1, current_page: 1 }, data };
}

/**
 * GloFAS (Open-Meteo Flood API): een rivier van ±120 m³/s in de cellen op lengte 5,125 (langs de proefplekken), elders
 * een beekje. Per dag van start_date tot en met end_date, ook na vandaag (de verwachting).
 */
function flood(u: URL) {
  const lats = (u.searchParams.get('latitude') ?? '').split(',').map(Number);
  const lons = (u.searchParams.get('longitude') ?? '').split(',').map(Number);
  const time: string[] = [];
  for (let d = u.searchParams.get('start_date')!; d <= u.searchParams.get('end_date')!; d = addDays(d, 1)) time.push(d);
  const one = (lat: number, lon: number) => ({
    latitude: lat, longitude: lon,
    daily: { time, river_discharge: time.map((d) => (Math.abs(lon - 5.125) < 0.01 ? +wave(d, 120, 40).toFixed(2) : 0.4)) },
  });
  return lats.length > 1 ? lats.map((lat, i) => one(lat, lons[i])) : one(lats[0], lons[0]);
}

/** Hub'Eau: één peilbuis bij Fontainebleau met een reeks tot gisteren. */
export const FONTAINEBLEAU = { lat: 48.4, lon: 2.7 };

/** OpenAQ via de Worker: bij Fontainebleau een station met NO₂ van 30 µg/m³ (aandacht), elders niets. */
function openAq(u: URL) {
  const near = Math.abs(Number(u.searchParams.get('lat')) - FONTAINEBLEAU.lat) < 0.2 && Math.abs(Number(u.searchParams.get('lon')) - FONTAINEBLEAU.lon) < 0.2;
  const points = Array.from({ length: 35 }, (_, i) => ({ observed_at: addDays(TODAY, i - 35), value: 30, status: 'ok' }));
  return { source: 'OpenAQ', stale: false, stations: near
    ? [{ variable: 'nitrogenDioxide', id: 4242, name: 'Melun', provider: 'Airparif', lat: 48.45, lon: 2.66, km: 6, unit: 'µg/m³', points }]
    : [] };
}

/** NASA FIRMS via de Worker: gisteren één brand midden in Fontainebleau, elders niets. */
function firms(u: URL) {
  const [s, w, n, e] = (u.searchParams.get('bbox') ?? '').split(',').map(Number);
  const inside = FONTAINEBLEAU.lat > s && FONTAINEBLEAU.lat < n && FONTAINEBLEAU.lon > w && FONTAINEBLEAU.lon < e;
  return { source: 'NASA FIRMS', from: addDays(TODAY, -9), to: TODAY, stale: false, fires: inside
    ? [{ lat: FONTAINEBLEAU.lat, lon: FONTAINEBLEAU.lon, date: addDays(TODAY, -1), time: '12:48', frp: 3.2, confidence: 'n', satellite: 'N20' }]
    : [] };
}
function hubeau(u: URL) {
  if (u.pathname.endsWith('/stations')) {
    const [w, s, e, n] = (u.searchParams.get('bbox') ?? '').split(',').map(Number);
    const inside = FONTAINEBLEAU.lat >= s && FONTAINEBLEAU.lat <= n && FONTAINEBLEAU.lon >= w && FONTAINEBLEAU.lon <= e;
    return { count: inside ? 1 : 0, data: inside ? [{
      code_bss: '02945X0087/P2', x: FONTAINEBLEAU.lon, y: FONTAINEBLEAU.lat, date_debut_mesure: '2014-12-08', date_fin_mesure: addDays(TODAY, -1), nb_mesures_piezo: 4384,
    }] : [] };
  }
  const time = days(u.searchParams.get('date_debut_mesure') ?? '2016-01-01');
  return { count: time.length, data: time.map((d) => ({ date_mesure: d, profondeur_nappe: +wave(d, 53, 0.6).toFixed(2), qualification: 'Correcte' })) };
}

export function fakeFetch(url: string, init?: RequestInit): Response {
  // Onze eigen Worker: alle sleutels aanwezig, en Sentinel-2 per jaar.
  if (url === '/api/health') return Response.json({ ok: true, features: { knmi: true, satellite: true, water: true, air: true, fires: true } });
  if (url.startsWith('/api/air?')) return Response.json(openAq(new URL(url, 'http://x')));
  if (url.startsWith('/api/fires?')) return Response.json(firms(new URL(url, 'http://x')));
  if (url === '/api/satellite') return Response.json(satelliteYear(Number(JSON.parse(String(init?.body ?? '{}')).year)));
  if (url.startsWith('/api/water/')) return Response.json(surfaceWater(decodeURIComponent(url.slice('/api/water/'.length))));
  // Eigen bestanden van de site (zoals /data/ellenberg.json) komen uit public/.
  if (url.startsWith('/')) return new Response(readFileSync(`public${url}`, 'utf8'), { headers: { 'Content-Type': 'application/json' } });
  const u = new URL(url);
  const json = (body: unknown) => new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } });
  if (u.host === 'archive-api.open-meteo.com') return json(perPoint(u, () => archive(u)));
  // De verwachting: `current` voor de omgevingskaart, `daily` voor de laatste dagen en de komende week.
  if (u.host === 'api.open-meteo.com') {
    // Hoogte: oplopend naar het noorden (10 cm per meter breedte), een helling op het zuiden.
    if (u.pathname === '/v1/elevation') {
      return json({ elevation: (u.searchParams.get('latitude') ?? '').split(',').map((lat) => +(10 + (Number(lat) - 52) * 11_057).toFixed(1)) });
    }
    if (u.searchParams.has('current')) return json(perPoint(u, () => current(u)));
    return u.searchParams.has('daily') ? json(perPoint(u, () => outlook(u))) : new Response('niet nagebootst', { status: 404 });
  }
  if (u.host === 'air-quality-api.open-meteo.com' && u.searchParams.has('current')) return json(perPoint(u, () => current(u)));
  if (u.host === 'air-quality-api.open-meteo.com') return json(perPoint(u, air));
  if (u.host === 'rest.isric.org') return new Response('stuk', { status: 503 });
  if (u.host === 'flood-api.open-meteo.com') return json(flood(u));
  if (u.host === 'hubeau.eaufrance.fr') return json(hubeau(u));
  // De USGS: geen putten in de buurt.
  if (u.host === 'api.waterdata.usgs.gov') return json({ type: 'FeatureCollection', features: [] });
  const q = (u.searchParams.get('q') ?? '').toLowerCase();
  if (u.pathname.includes('locatieserver')) {
    return json({ response: { docs: q.includes('boxtel') ? [{ weergavenaam: 'Boxtel', type: 'woonplaats', centroide_ll: 'POINT(5.32 51.59)' }]
      : q.includes('costa rica') ? [{ weergavenaam: 'Costa Ricastraat, Almere', type: 'weg', centroide_ll: 'POINT(5.21 52.38)' }] : [] } });
  }
  if (u.host === 'photon.komoot.io') {
    return json({ type: 'FeatureCollection', features: q.includes('manhattan') ? [{
      type: 'Feature', geometry: { type: 'Point', coordinates: [-73.9855, 40.758] },
      properties: { name: 'Manhattan', osm_key: 'place', osm_value: 'suburb', city: 'New York', countrycode: 'US', extent: [-74.047, 40.882, -73.907, 40.68] },
    }] : q.includes('costa rica') ? [
      { type: 'Feature', geometry: { type: 'Point', coordinates: [-84.07, 9.93] }, properties: { name: 'Universidad de Costa Rica', osm_key: 'amenity', osm_value: 'university', type: 'house', countrycode: 'CR', city: 'San José' } },
      { type: 'Feature', geometry: { type: 'Point', coordinates: [-84.09, 10.27] }, properties: { name: 'Costa Rica', osm_key: 'place', osm_value: 'country', type: 'country', countrycode: 'CR', extent: [-85.95, 11.22, -82.55, 8.03] } },
    ] : [] });
  }
  if (u.pathname.startsWith('/v1/species/')) {
    return json(u.pathname.endsWith('vernacularNames')
      ? { results: [{ language: 'nld', vernacularName: 'roerdomp' }, { language: 'eng', vernacularName: 'Eurasian bittern' }] }
      : { canonicalName: 'Botaurus stellaris', class: 'Aves', kingdom: 'Animalia' });
  }
  if (u.pathname === '/v1/occurrence/search') {
    // Niets gehouden of gekweekt op de proefplek.
    if (u.searchParams.has('degreeOfEstablishment')) return json({ count: 0, results: [], facets: [] });
    if (u.searchParams.get('facet') === 'scientificName') {
      return json({ count: 300, results: [], facets: [{ field: 'SCIENTIFIC_NAME', counts: HEATH.map((name) => ({ name, count: 20 })) }] });
    }
    return json({
      count: 12,
      results: [{ speciesKey: 1, species: 'Botaurus stellaris', class: 'Aves', eventDate: addDays(TODAY, -3), decimalLatitude: 52.3, decimalLongitude: 5.11 }],
      facets: [
        { field: 'MONTH', counts: [{ name: '4', count: 8 }, { name: '5', count: 4 }] },
        { field: 'SPECIES_KEY', counts: [{ name: '1', count: 12 }] },
      ],
    });
  }
  if (u.pathname.includes('natura2000')) {
    return json({ features: [{ properties: { naam_n2k: 'Naardermeer' }, geometry: { type: 'Polygon', coordinates: [ring] } }] });
  }
  if (u.pathname.includes('bro-grondwatermonitoring')) return json({ features: [], links: [] });
  if (u.pathname.includes('nationale-parken')) return json({ features: [] });
  if (u.host === 'api.luchtmeetnet.nl') return json(luchtmeetnet(u));
  if (u.host === 'data-gis.unep-wcmc.org') return json(wdpa(u));
  return new Response('onbekend', { status: 404 });
}

/** De WDPA-kaartdienst: Yellowstone (VS) en het Naardermeer (in NL ook Natura 2000, dat PDOK al geeft). */
export const YELLOWSTONE = { id: 377207, lat: 44.43, lon: -110.59 };
const WDPA_SITES = [
  { site_id: 377207, name: 'Yellowstone', name_eng: 'Yellowstone', desig_eng: 'National Park', iucn_cat: 'II', iso3: 'USA', gis_area: 8900.9, status: 'Designated', at: [44.43, -110.59] },
  { site_id: 2013, name: 'Parc national de Yellowstone', name_eng: 'Yellowstone National Park', desig_eng: 'World Heritage Site (natural or mixed)', iucn_cat: 'Not Applicable', iso3: 'USA', gis_area: 8904.7, status: 'Inscribed', at: [44.43, -110.59] },
  { site_id: 555, name: 'Naardermeer', name_eng: null, desig_eng: 'Special Protection Area (Birds Directive)', iucn_cat: 'Not Reported', iso3: 'NLD', gis_area: 11.5, status: 'Designated', at: [52.29, 5.11] },
  { site_id: 556, name: 'Naardermeer', name_eng: 'Naardermeer', desig_eng: 'Ramsar Site, Wetland of International Importance', iucn_cat: 'Not Reported', iso3: 'NLD', gis_area: 11.5, status: 'Designated', at: [52.29, 5.11] },
  { site_id: 5083, name: 'La Amistad', name_eng: 'La Amistad', desig_eng: 'UNESCO-MAB Biosphere Reserve', iucn_cat: 'Not Applicable', iso3: 'CRI', gis_area: 7827, status: 'Designated', at: [9.4, -83.2] },
  { site_id: 2553, name: 'Internacional La Amistad', name_eng: 'Internacional La Amistad', desig_eng: 'National Park', iucn_cat: 'II', iso3: 'CRI', gis_area: 1983, status: 'Designated', at: [9.3, -83.0] },
  { site_id: 164, name: 'Corcovado', name_eng: 'Corcovado', desig_eng: 'National Park', iucn_cat: 'II', iso3: 'CRI', gis_area: 443, status: 'Designated', at: [8.5, -83.55] },
  { site_id: 555543713, name: 'Corcovado', name_eng: 'Corcovado', desig_eng: 'National Park', iucn_cat: 'II', iso3: 'CHL', gis_area: 4013, status: 'Designated', at: [-43.3, -72.6] },
];
function wdpa(u: URL) {
  if (u.pathname.endsWith('/MapServer')) return { copyrightText: 'UNEP-WCMC and IUCN (2026), Protected Planet: The World Database on Protected and Conserved Areas (WDPCA) [On-line], [December 2026], Cambridge, UK.' };
  const attributes = ({ at, ...a }: (typeof WDPA_SITES)[number]) => (void at, a);
  const geometry = u.searchParams.get('geometry');
  const where = u.searchParams.get('where') ?? '';
  // Zoeken op naam, de grootste van een land of in een kader: zoals de kaartdienst, grootste eerst.
  const iso = /iso3 LIKE '%([A-Z]{3})%'/.exec(where)?.[1];
  const name = /UPPER\(name_eng\) LIKE '%([^%]+)%'/.exec(where)?.[1];
  const box = u.searchParams.get('geometryType') === 'esriGeometryEnvelope' ? geometry!.split(',').map(Number) : null;
  if (iso || name || box) {
    return {
      features: WDPA_SITES
        .filter((s) => !iso || s.iso3 === iso)
        .filter((s) => !name || `${s.name_eng ?? ''} ${s.name}`.toUpperCase().includes(name))
        .filter((s) => !box || (s.at[1] >= box[0] && s.at[0] >= box[1] && s.at[1] <= box[2] && s.at[0] <= box[3]))
        .filter((s) => !where.includes('UNESCO-MAB') || s.desig_eng !== 'UNESCO-MAB Biosphere Reserve')
        .sort((a, b) => b.gis_area - a.gis_area)
        .map((s) => ({ attributes: attributes(s) })),
    };
  }
  if (geometry) {
    const [lon, lat] = geometry.split(',').map(Number);
    return { features: WDPA_SITES.filter((s) => Math.abs(s.at[0] - lat) < 0.2 && Math.abs(s.at[1] - lon) < 0.2).map((s) => ({ attributes: attributes(s) })) };
  }
  const id = Number(/site_id=(\d+)/.exec(u.searchParams.get('where') ?? '')?.[1]);
  const site = WDPA_SITES.find((s) => s.site_id === id);
  if (!site) return { features: [] };
  if (u.searchParams.get('f') === 'geojson') {
    const [lat, lon] = site.at;
    const square = [[lon - 0.3, lat - 0.2], [lon + 0.3, lat - 0.2], [lon + 0.3, lat + 0.2], [lon - 0.3, lat + 0.2], [lon - 0.3, lat - 0.2]];
    return { type: 'FeatureCollection', features: [{ type: 'Feature', properties: { site_id: id }, geometry: { type: 'Polygon', coordinates: [square] } }] };
  }
  return { features: [{ attributes: attributes(site) }] };
}
