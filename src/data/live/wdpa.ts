// Beschermde gebieden wereldwijd uit de WDPA (UNEP-WCMC en IUCN, Protected Planet), rechtstreeks uit hun kaartdienst.
// Voorwaarden (docs/decisions/031-wereldwijd-meer-bronnen.md): niet-commercieel, niet downloadbaar, bronvermelding met
// maand en jaar van uitgave en een link naar protectedplanet.net.
import { hectares, simplify, type Polygon } from '../../../shared/geo';
import { DAY, cached, getJson } from './http';

export const WDPA = 'https://data-gis.unep-wcmc.org/server/rest/services/ProtectedSites/The_World_Database_of_Protected_Areas/MapServer';
/** Gecachte tegels gaan tot zoom 12; daarboven tekent de dienst per tegel (export). */
export const WDPA_TILES_MAX = 12;
export const siteLink = (id: number) => `https://www.protectedplanet.net/${id}`;

export type ProtectedSite = {
  id: number;
  name: string;
  /** Soort bescherming in het Engels, zoals de bron hem noemt (National Park, Ramsar Site …). */
  designation: string;
  iucn: string | null;
  /** ISO3-landcode(s). */
  country: string | null;
  km2: number | null;
};

const FIELDS = 'site_id,name,name_eng,desig_eng,iucn_cat,iso3,gis_area,status';
const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 160) : null);

/* eslint-disable @typescript-eslint/no-explicit-any */
/** Rijen van de kaartdienst naar gebieden: één per site_id (een gebied kan uit meer percelen bestaan), zonder voorstellen. */
export function parseSites(rows: any[]): ProtectedSite[] {
  const byId = new Map<number, ProtectedSite>();
  for (const row of rows) {
    const a = row?.attributes ?? row?.properties ?? {};
    const id = Number(a.site_id);
    if (!Number.isInteger(id) || id <= 0 || byId.has(id) || a.status === 'Proposed') continue;
    const name = text(a.name_eng) ?? text(a.name);
    if (!name) continue;
    const iucn = text(a.iucn_cat);
    byId.set(id, {
      id, name, designation: text(a.desig_eng) ?? '', country: text(a.iso3),
      iucn: iucn && !/^not (applicable|reported|assigned)$/i.test(iucn) ? iucn : null,
      km2: Number.isFinite(Number(a.gis_area)) && Number(a.gis_area) > 0 ? Number(a.gis_area) : null,
    });
  }
  // Groot naar klein: het omvattende gebied eerst.
  return [...byId.values()].sort((a, b) => (b.km2 ?? 0) - (a.km2 ?? 0));
}

/** GeoJSON (MultiPolygon/Polygon per perceel) naar veelhoeken, samen hooguit `budget` punten. */
export function toSitePolygons(features: any[], budget = 4000): Polygon[] {
  const all: Polygon[] = features.flatMap((f) => {
    const g = f?.geometry;
    if (g?.type === 'Polygon') return [g.coordinates as Polygon];
    if (g?.type === 'MultiPolygon') return g.coordinates as Polygon[];
    return [];
  }).filter((p) => Array.isArray(p) && p.length && p[0].length >= 4);
  for (let tolerance = 0.0002; ; tolerance *= 1.6) {
    const polygons = all
      .map((rings) => rings.map((r) => simplify(r, tolerance)).filter((r) => r.length >= 4))
      .filter((rings) => rings.length && hectares([rings]) > 0.5);
    if (polygons.reduce((n, p) => n + p.reduce((m, r) => m + r.length, 0), 0) <= budget || tolerance > 0.05) return polygons;
  }
}
/* eslint-enable @typescript-eslint/no-explicit-any */

/** Welke beschermde gebieden liggen op dit punt? Bewaard per ±100 m. */
export function sitesAt(lat: number, lon: number): Promise<ProtectedSite[]> {
  const key = `${lat.toFixed(3)},${lon.toFixed(3)}`;
  return cached(`wdpa:punt:${key}`, 30 * DAY, async () => {
    const json = await getJson<{ features?: unknown[] }>('wdpa', `${WDPA}/1/query?geometry=${lon.toFixed(5)},${lat.toFixed(5)}`
      + `&geometryType=esriGeometryPoint&inSR=4326&spatialRel=esriSpatialRelIntersects&outFields=${FIELDS}&returnGeometry=false&f=json`);
    return parseSites(json.features ?? []);
  });
}

/** Zoektekst veilig in een SQL-voorwaarde van de kaartdienst: geen jokertekens, aanhalingstekens verdubbeld. */
export const likeText = (query: string) => query.normalize('NFC').replace(/[%_\\[\]]/g, '').replace(/'/g, "''").trim().toUpperCase().slice(0, 60);

/** Een gekozen gebied telt, een voorstel niet. */
const ACTUAL = "status<>'Proposed'";
/**
 * Natuurgebieden om aan te raden: op het land of aan de kust, en geen biosfeerreservaat (dat omvat ook steden en
 * landbouw en is meestal het grootste "gebied" van een land).
 */
const NATURE = `${ACTUAL} AND realm<>'Marine' AND desig_eng<>'UNESCO-MAB Biosphere Reserve'`;

const query = (where: string, extra = '') => `${WDPA}/1/query?where=${encodeURIComponent(where)}${extra}`
  + `&outFields=${FIELDS}&orderByFields=${encodeURIComponent('gis_area DESC')}&returnGeometry=false&f=json`;

/** Beschermde gebieden met de zoektekst in hun naam (oorspronkelijk of Engels), grootste eerst. */
export function searchSites(text: string): Promise<ProtectedSite[]> {
  const q = likeText(text);
  if (q.length < 3) return Promise.resolve([]);
  return cached(`wdpa:zoek:${q}`, 30 * DAY, async () => {
    const where = `${ACTUAL} AND (UPPER(name_eng) LIKE '%${q}%' OR UPPER(name) LIKE '%${q}%')`;
    return parseSites((await getJson<{ features?: unknown[] }>('wdpa', query(where, '&resultRecordCount=20'))).features ?? []);
  });
}

/** [west, zuid, oost, noord] in graden. */
export type Box = [number, number, number, number];
const envelope = (box: Box) => `&geometry=${box.map((v) => v.toFixed(3)).join(',')}&geometryType=esriGeometryEnvelope&inSR=4326`
  + '&spatialRel=esriSpatialRelIntersects';
/** Afgerond op ±1% van de uitsnede: zo leveren kleine verschuivingen dezelfde vraag (en hetzelfde bewaarde antwoord). */
export function roundBox(box: Box): Box {
  const step = 10 ** Math.floor(Math.log10(Math.max(1e-4, Math.max(box[2] - box[0], box[3] - box[1]) / 100)));
  return [Math.floor(box[0] / step) * step, Math.floor(box[1] / step) * step, Math.ceil(box[2] / step) * step, Math.ceil(box[3] / step) * step]
    .map((v) => +v.toFixed(4)) as Box;
}

/**
 * De grootste natuurgebieden van een land (ISO3), desgewenst binnen een kader (een provincie of de kaart). Zonder land
 * alles in het kader.
 */
export function largestSites({ iso3, box, limit = 6 }: { iso3?: string | null; box?: Box; limit?: number }): Promise<ProtectedSite[]> {
  const country = iso3 && /^[A-Z]{3}$/.test(iso3) ? iso3 : null;
  if (!country && !box) return Promise.resolve([]);
  const rounded = box ? roundBox(box) : null;
  return cached(`wdpa:grootste:${country ?? ''}:${rounded?.join(',') ?? ''}:${limit}`, 7 * DAY, async () => {
    const where = `${NATURE}${country ? ` AND iso3 LIKE '%${country}%'` : ''}`;
    // Een gebied kan uit meer rijen bestaan: ruim vragen, daarna één per gebied.
    const json = await getJson<{ features?: unknown[] }>('wdpa', query(where, `${rounded ? envelope(rounded) : ''}&resultRecordCount=${limit * 3}`));
    return parseSites(json.features ?? []).slice(0, limit);
  });
}

/** Hoe grof de dienst de grens mag geven (graden): grote gebieden grover, ±20 m tot ±500 m. */
export const offsetFor = (km2: number | null) => Math.min(0.005, Math.max(0.0002, Math.sqrt(km2 ?? 1) * 0.00005));

/** Eén gebied met zijn grens. */
export function loadSite(id: number): Promise<{ site: ProtectedSite; polygons: Polygon[] } | null> {
  return cached(`wdpa:gebied:${id}`, 30 * DAY, async () => {
    const where = encodeURIComponent(`site_id=${id}`);
    const info = await getJson<{ features?: unknown[] }>('wdpa', `${WDPA}/1/query?where=${where}&outFields=${FIELDS}&returnGeometry=false&f=json`);
    const site = parseSites(info.features ?? [])[0];
    if (!site) return null;
    const shape = await getJson<{ features?: unknown[] }>('wdpa', `${WDPA}/1/query?where=${where}&outFields=site_id`
      + `&outSR=4326&maxAllowableOffset=${offsetFor(site.km2)}&f=geojson`, { timeout: 90_000 });
    return { site, polygons: toSitePolygons(shape.features ?? []) };
  });
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** Maand en jaar van de uitgave ("[December 2026]" → "2026-12"), voor de verplichte bronvermelding. */
export function releaseOf(copyright: unknown): string | null {
  const match = typeof copyright === 'string' ? /\[([A-Z][a-z]+) (\d{4})\]/.exec(copyright) : null;
  const month = match ? MONTHS.indexOf(match[1]) : -1;
  return match && month >= 0 ? `${match[2]}-${String(month + 1).padStart(2, '0')}` : null;
}

/** "2026-12" in de taal van de lezer: "december 2026". */
export const releaseText = (release: string | null, locale: string) => (release
  ? new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${release}-15T12:00:00Z`))
  : null);
export function wdpaRelease(): Promise<string | null> {
  return cached('wdpa:uitgave', 7 * DAY, async () => releaseOf((await getJson<{ copyrightText?: string }>('wdpa', `${WDPA}?f=json`)).copyrightText));
}
