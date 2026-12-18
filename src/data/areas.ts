// Elk gebied is even bekijkbaar: een Natura 2000-gebied, een nationaal park, een beschermd gebied ergens op aarde
// (WDPA), een plek met een straal of een zelf getekend vlak. De verwijzing (ref) bevat alles om het opnieuw op te bouwen, dus links zijn deelbaar.
import { bboxOf, hectares, pointInside, simplify, type Point, type Polygon } from '../../shared/geo';
import { NETHERLANDS, insideBox } from '../../shared/region';
import type { Area, AreaKind } from './types';
import { DAY, cached, getJson } from './live/http';
import { iso3Of } from '../../shared/iso';
import { largestSites, loadSite, searchSites, sitesAt, type Box, type ProtectedSite } from './live/wdpa';
import natura from './natura-namen.json';

const N2000 = 'https://api.pdok.nl/rvo/natura2000/ogc/v1/collections/natura2000/items';
const PARKS = 'https://api.pdok.nl/rvo/nationale-parken/ogc/v1/collections/nationaleparken/items';

export const NATURA_NAMES: string[] = natura.items.map((i) => i.name);
export const PARK_NAMES = [
  'De Alde Feanen', 'De Biesbosch', 'De Groote Peel', 'De Hoge Veluwe', 'De Maasduinen', 'De Meinweg', 'Drentsche Aa',
  'Drents-Friese Wold', 'Duinen van Texel', 'Dwingelderveld', 'Grenspark De Zoom - Kalmthoutse Heide', 'Hollandse Duinen',
  'Lauwersmeer', 'Nieuw Land', 'Oosterschelde', 'Sallandse Heuvelrug', 'Schiermonnikoog', 'Utrechtse Heuvelrug', 'Van Gogh',
  'Veluwezoom', 'Weerribben-Wieden', 'Zuid-Kennemerland',
];

export const RADII = [250, 500, 1000, 2000, 5000] as const;

export const naturaRef = (name: string) => `n2000~${name}`;
export const parkRef = (name: string) => `park~${name}`;
export const wdpaRef = (id: number) => `wdpa~${id}`;
export const pointRef = (lat: number, lon: number, radius: number) => `punt~${lat.toFixed(5)},${lon.toFixed(5)},${Math.round(radius)}`;
/** De straal (m) van een plek uit zijn verwijzing; null voor iets anders. */
export function pointRadius(ref: string) {
  const match = /^punt~[-\d.]+,[-\d.]+,(\d+)$/.exec(ref);
  return match ? Number(match[1]) : null;
}
export const drawnRef = (ring: Point[]) => `vorm~${ring.map(([lon, lat]) => `${lat.toFixed(5)},${lon.toFixed(5)}`).join('_')}`;

/** Het adres van een gebiedspagina; de naam reist mee voor plekken en tekeningen. */
export function areaPath(ref: string, name?: string) {
  return `/gebieden/${encodeURIComponent(ref)}${name ? `?naam=${encodeURIComponent(name)}` : ''}`;
}

/** Een cirkel als veelhoek, in graden. */
export function circle(lat: number, lon: number, radius: number, points = 32): Polygon {
  const ring: Point[] = [];
  for (let i = 0; i <= points; i++) {
    const angle = ((i % points) / points) * 2 * Math.PI;
    ring.push([
      +(lon + (radius * Math.cos(angle)) / (111_320 * Math.cos((lat * Math.PI) / 180))).toFixed(6),
      +(lat + (radius * Math.sin(angle)) / 110_574).toFixed(6),
    ]);
  }
  return [ring];
}

function build(ref: string, kind: AreaKind, name: string, polygons: Polygon[], centre?: Area['centre']): Area {
  if (!polygons.length) throw new Error('Geen grens gevonden voor dit gebied.');
  return { ref, kind, name, polygons, bbox: bboxOf(polygons), ha: Math.round(hectares(polygons)), centre: centre ?? pointInside(polygons) };
}

type Geometry = { type: 'Polygon' | 'MultiPolygon'; coordinates: any }; // eslint-disable-line @typescript-eslint/no-explicit-any

/** GeoJSON van PDOK naar vereenvoudigde veelhoeken (±30 m). */
export function toPolygons(geometries: Geometry[]): Polygon[] {
  return geometries
    .flatMap((g) => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates) as Polygon[])
    .map((rings) => rings.map((r) => simplify(r, 0.0003)).filter((r) => r.length >= 4))
    .filter((rings) => rings.length && hectares([rings]) > 0.5);
}

function boundaries(url: string, field: string, name: string) {
  return cached(`grens:${name}:${field}`, 30 * DAY, async () => {
    const json = await getJson<{ features: { properties: Record<string, string>; geometry: Geometry }[] }>(
      'pdok', `${url}?f=json&limit=50&${field}=${encodeURIComponent(name)}`);
    // Controleren dat het filter echt gewerkt heeft: anders krijg je ongemerkt een ander gebied.
    return toPolygons(json.features.filter((f) => f.properties[field] === name).map((f) => f.geometry));
  });
}

export class UnknownArea extends Error {}

export async function resolveArea(ref: string, name?: string | null): Promise<Area> {
  const split = ref.indexOf('~');
  const type = ref.slice(0, split);
  const value = ref.slice(split + 1);
  if (type === 'n2000' && NATURA_NAMES.includes(value)) return build(ref, 'natura2000', value, await boundaries(N2000, 'naam_n2k', value));
  if (type === 'park' && PARK_NAMES.includes(value)) return build(ref, 'park', value, await boundaries(PARKS, 'naam', value));
  if (type === 'wdpa' && /^\d{1,9}$/.test(value)) {
    const found = await loadSite(Number(value));
    if (found) return { ...build(ref, 'protected', found.site.name, found.polygons), designation: found.site.designation || undefined };
  }
  if (type === 'punt') {
    const [lat, lon, radius] = value.split(',').map(Number);
    if ([lat, lon, radius].every(Number.isFinite) && Math.abs(lat) <= 85 && Math.abs(lon) <= 180 && radius >= 50 && radius <= 25_000) {
      return build(ref, 'point', name?.slice(0, 120) || `${lat.toFixed(4)}, ${lon.toFixed(4)}`, [circle(lat, lon, radius)], { lat, lon });
    }
  }
  if (type === 'vorm') {
    const ring = value.split('_').map((pair) => {
      const [lat, lon] = pair.split(',').map(Number);
      return [lon, lat] as Point;
    });
    if (ring.length >= 3 && ring.length <= 100 && ring.every(([lon, lat]) => Math.abs(lat) <= 85 && Math.abs(lon) <= 180)) {
      const closed = [...ring, ring[0]];
      return build(ref, 'drawn', name?.slice(0, 120) || 'Eigen gebied', [[closed]]);
    }
  }
  throw new UnknownArea(ref);
}

/** `km2`: de oppervlakte volgens de WDPA, als die bekend is (voor de volgorde bij zoeken). */
export type FoundArea = { ref: string; name: string; kind: AreaKind; designation?: string; km2?: number | null };

/** In Nederland geeft PDOK deze al, met hun Nederlandse naam en grens. */
const DUTCH_FROM_PDOK = /Habitats Directive|Birds Directive|^National Park$/i;

/**
 * Gebieden uit de WDPA als verwijzing. Een Nederlands gebied met de naam van een Natura 2000-gebied of nationaal park (ook
 * onder een andere aanduiding, zoals Nature Conservation Act) opent als dat gebied van PDOK, met Nederlandse naam en grens;
 * een ander Nederlands Natura 2000-deel valt weg, want PDOK heeft het al.
 */
export function foundSites(sites: ProtectedSite[]): FoundArea[] {
  return sites.flatMap((s): FoundArea[] => {
    if (s.country?.includes('NLD')) {
      if (NATURA_NAMES.includes(s.name)) return [{ ref: naturaRef(s.name), name: s.name, kind: 'natura2000' as const, km2: s.km2 }];
      if (PARK_NAMES.includes(s.name)) return [{ ref: parkRef(s.name), name: s.name, kind: 'park' as const, km2: s.km2 }];
      if (DUTCH_FROM_PDOK.test(s.designation)) return [];
    }
    return [{ ref: wdpaRef(s.id), name: s.name, kind: 'protected' as const, designation: s.designation || undefined, km2: s.km2 }];
  }).filter((a, i, all) => all.findIndex((b) => b.ref === a.ref) === i);
}

/** Welke beschermde gebieden liggen op dit punt? Overal uit de WDPA; in Nederland eerst PDOK. */
export async function areasAt(lat: number, lon: number): Promise<FoundArea[]> {
  const dutch = insideBox(lat, lon, NETHERLANDS);
  const [own, world] = await Promise.all([dutch ? dutchAreasAt(lat, lon) : [], sitesAt(lat, lon).catch(() => [])]);
  return [
    ...own,
    ...world
      .filter((s) => !(dutch && s.country?.includes('NLD') && DUTCH_FROM_PDOK.test(s.designation)))
      .map((s) => ({ ref: wdpaRef(s.id), name: s.name, kind: 'protected' as const, designation: s.designation || undefined })),
  ];
}

async function dutchAreasAt(lat: number, lon: number): Promise<FoundArea[]> {
  const bbox = [lon - 0.0001, lat - 0.0001, lon + 0.0001, lat + 0.0001].map((v) => v.toFixed(5)).join(',');
  type Features = { features: { properties: Record<string, string> }[] };
  const [n2000, parks] = await Promise.all([
    getJson<Features>('pdok', `${N2000}?f=json&limit=10&bbox=${bbox}`).catch(() => ({ features: [] })),
    getJson<Features>('pdok', `${PARKS}?f=json&limit=10&bbox=${bbox}`).catch(() => ({ features: [] })),
  ]);
  const unique = (list: string[], known: string[]) => [...new Set(list)].filter((n) => known.includes(n));
  return [
    ...unique(n2000.features.map((f) => f.properties.naam_n2k), NATURA_NAMES).map((name) => ({ ref: naturaRef(name), name, kind: 'natura2000' as const })),
    ...unique(parks.features.map((f) => f.properties.naam), PARK_NAMES).map((name) => ({ ref: parkRef(name), name, kind: 'park' as const })),
  ];
}

/**
 * Een gevonden plaats. `country` (ISO-code) bij plaatsen buiten Nederland; `radius` past bij de grootte. `rank` zegt hoe
 * groot het soort plaats is (0 = land … 9 = perceel), `extent` is het kader [west, zuid, oost, noord] als dat bekend is.
 */
export type Place = { name: string; lat: number; lon: number; type: string; country?: string; radius?: number; rank: number; extent?: Box };

/** Van groot naar klein, voor PDOK (Nederlandse soorten) en Photon (OpenStreetMap-lagen). */
const RANKS: Record<string, number> = {
  country: 0, state: 1, provincie: 1, county: 2, gemeente: 2, city: 3, woonplaats: 3, district: 4, locality: 5,
  other: 6, street: 7, weg: 7, postcode: 7, house: 8, adres: 8,
};
export const rankOf = (type?: string) => RANKS[type ?? ''] ?? 9;

/** Ongeveer de omvang van een Nederlandse provincie en gemeente (graden): PDOK geeft geen kader. */
const DUTCH_SIZE: Record<number, [number, number]> = { 1: [0.7, 0.45], 2: [0.15, 0.1] };

export function parsePlaces(json: any): Place[] { // eslint-disable-line @typescript-eslint/no-explicit-any
  return (json.response?.docs ?? []).flatMap((d: any) => { // eslint-disable-line @typescript-eslint/no-explicit-any
    const match = /POINT\(([-\d.]+) ([-\d.]+)\)/.exec(d.centroide_ll ?? '');
    if (!match) return [];
    const [lon, lat] = [Number(match[1]), Number(match[2])];
    const rank = rankOf(d.type);
    const size = DUTCH_SIZE[rank];
    return [{ name: d.weergavenaam, type: d.type, lon, lat, rank, ...(size ? { extent: [lon - size[0], lat - size[1], lon + size[0], lat + size[1]] as Box } : {}) }];
  });
}

/** `kader=w,z,o,n` in de URL (van de startpagina: een land of provincie), of null. */
export function boxParam(value: string | null): Box | null {
  const parts = (value ?? '').split(',').map(Number);
  if (parts.length !== 4 || !parts.every(Number.isFinite)) return null;
  const [w, s, e, n] = parts;
  return w < e && s < n && w >= -180 && e <= 180 && s >= -85 && n <= 85 ? [w, s, e, n] : null;
}
/** Het kader als `kader`-waarde, afgerond. */
export const boxText = (box: Box) => box.map((v) => v.toFixed(3)).join(',');

/** Groot genoeg om eerst op de kaart te bekijken in plaats van er één plek van te maken: een land, provincie of meer dan ±50 km. */
export const isLarge = (place: Place) => place.rank <= 1 || (!!place.extent && Math.max(place.extent[2] - place.extent[0], place.extent[3] - place.extent[1]) > 0.5);

/** Zoeken zonder op hoofdletters of accenten te letten. */
export const plain = (text: string) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

/** Hoe goed een naam bij de zoekterm past: gelijk (0), begint ermee (1), bevat hem (2), anders (3). */
export function matchOf(name: string, query: string) {
  const n = plain(name.split(',')[0].trim());
  const q = plain(query.trim());
  return n === q ? 0 : n.startsWith(q) ? 1 : n.includes(q) ? 2 : 3;
}

/** Het grote voor het kleine (land, provincie, plaats, straat, adres); bij gelijke soort de beste naam, dan de bron. */
export function rankPlaces(places: Place[], query: string): Place[] {
  return places.map((place, i) => ({ place, i, match: matchOf(place.name, query) }))
    .sort((a, b) => a.place.rank - b.place.rank || a.match - b.match || a.i - b.i)
    .map((x) => x.place);
}

/** Een straal (uit RADII) die past bij de omvang van een gevonden plaats: de helft van de kortste zijde. */
export function radiusFor(extent?: number[]) {
  if (!extent || extent.length !== 4) return undefined;
  const [west, north, east, south] = extent;
  const middle = ((north + south) / 2) * (Math.PI / 180);
  const half = (Math.min(Math.abs(east - west) * 111_320 * Math.cos(middle), Math.abs(north - south) * 110_574)) / 2;
  // Minstens 1 km, zoals bij een plaats in Nederland: kleiner levert te weinig waarnemingen op.
  return RADII.find((r) => r >= Math.max(half, 1000)) ?? RADII.at(-1)!;
}

/** Plaatsen in de rest van de wereld uit Photon (OpenStreetMap); die in Nederland komen van PDOK. */
export function parseWorld(json: any): Place[] { // eslint-disable-line @typescript-eslint/no-explicit-any
  return (json.features ?? []).flatMap((f: any) => { // eslint-disable-line @typescript-eslint/no-explicit-any
    const p = f.properties ?? {};
    const [lon, lat] = f.geometry?.coordinates ?? [];
    if (!p.name || p.countrycode === 'NL' || !Number.isFinite(lat) || !Number.isFinite(lon)) return [];
    const street = p.street ? `${p.street}${p.housenumber ? ` ${p.housenumber}` : ''}` : null;
    const parts = [p.osm_key === 'place' || !street ? p.name : street, p.city ?? p.county ?? p.state]
      .filter((x, i, all): x is string => !!x && all.indexOf(x) === i);
    // Photon geeft het kader als [west, noord, oost, zuid].
    const e = Array.isArray(p.extent) && p.extent.length === 4 && p.extent.every(Number.isFinite) ? p.extent as number[] : null;
    return [{
      name: parts.join(', '), lat, lon, type: p.osm_value ?? p.type ?? '', country: p.countrycode, radius: radiusFor(p.extent),
      rank: rankOf(p.type), ...(e ? { extent: [e[0], Math.min(e[1], e[3]), e[2], Math.max(e[1], e[3])] as Box } : {}),
    }];
  });
}

/**
 * Plaatsen, straten en adressen: in Nederland van PDOK (nauwkeurig tot op het adres), daarbuiten van Photon. Het grote
 * eerst (land, provincie, plaats), straten en adressen achteraan; samen hoogstens 8.
 */
export function searchPlaces(query: string): Promise<Place[]> {
  const q = query.trim().toLowerCase();
  return cached(`zoek3:${q}`, 7 * DAY, async () => {
    const [dutch, world] = await Promise.allSettled([
      getJson('locatie', `https://api.pdok.nl/bzk/locatieserver/search/v3_1/free?q=${encodeURIComponent(q)}&rows=6`).then(parsePlaces),
      getJson('photon', `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=8`).then(parseWorld),
    ]);
    if (dutch.status === 'rejected' && world.status === 'rejected') throw dutch.reason;
    const found = [...(dutch.status === 'fulfilled' ? dutch.value : []), ...(world.status === 'fulfilled' ? world.value : [])];
    return rankPlaces(found, q).slice(0, 8);
  });
}

/** Beschermde gebieden met de zoekterm in hun naam (wereldwijd): de beste naam eerst, dan de grootste. */
export async function searchNature(query: string): Promise<FoundArea[]> {
  const found = foundSites(await searchSites(query));
  return found.map((area, i) => ({ area, i, match: matchOf(area.name, query) }))
    .sort((a, b) => a.match - b.match || a.i - b.i)
    .map((x) => x.area);
}

/** De grootste natuurgebieden van een land of provincie (PDOK-plaatsen hebben geen land: dat is Nederland). */
export function natureIn(place: Place, limit = 5): Promise<FoundArea[]> {
  const iso3 = iso3Of(place.country ?? 'NL');
  if (!iso3) return Promise.resolve([]);
  return largestSites({ iso3, box: place.rank === 0 ? undefined : place.extent, limit }).then(foundSites);
}

/** De grootste natuurgebieden in een kader (de kaart). */
export const natureInView = (box: Box, limit = 6) => largestSites({ box, limit: limit + 2 }).then((sites) => foundSites(sites).slice(0, limit));
