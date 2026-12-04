// Soortwaarnemingen uit GBIF voor een willekeurig vlak. Aantallen hangen af van hoeveel mensen er
// kijken: meer waarnemingen betekent niet vanzelf meer natuur.
import { toWkt } from '../../../shared/geo';
import type { Area, Point, Series, SpeciesGroup, SpeciesRecord, SpeciesRow } from '../types';
import { DAY, HOUR, cached, getJson } from './http';
import { HISTORY_START, series } from './weather';

const API = 'https://api.gbif.org/v1';
type Facet = { field: string; counts: { name: string; count: number }[] };
type Search = { count: number; facets: Facet[]; results: any[] }; // eslint-disable-line @typescript-eslint/no-explicit-any

/** Meerdere vlakken worden als losse `geometry`-parameters meegegeven; GBIF telt ze samen. */
export const geometryQuery = (area: Pick<Area, 'polygons'>) =>
  toWkt(area.polygons, 120, 6).map((wkt) => `geometry=${encodeURIComponent(wkt)}`).join('&');

const search = (area: Area, query: string) =>
  getJson<Search>('gbif', `${API}/occurrence/search?${geometryQuery(area)}&occurrenceStatus=PRESENT&${query}`, { timeout: 90_000 });

const facet = (result: Search, field: string) => result.facets.find((f) => f.field === field)?.counts ?? [];

export function yearPoints(year: number, result: Search, currentMonth: string): { months: Point[]; species: number } {
  const counts = new Map(facet(result, 'MONTH').map((c) => [Number(c.name), c.count]));
  const months = Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}-01`)
    .filter((date) => date.slice(0, 7) <= currentMonth)
    .map((observed_at) => ({ observed_at, value: counts.get(Number(observed_at.slice(5, 7))) ?? 0 }));
  return { months, species: facet(result, 'SPECIES_KEY').length };
}

/** Waarnemingen per maand en soorten per jaar, vanaf 2016. Eén aanvraag per jaar. */
export async function loadNature(area: Area, today: string): Promise<Series[]> {
  const first = Number(HISTORY_START.slice(0, 4));
  const now = Number(today.slice(0, 4));
  const years = Array.from({ length: now - first + 1 }, (_, i) => first + i);
  const parts = await Promise.all(years.map((year) =>
    cached(`gbif-jaar:${area.ref}:${year}`, year === now ? 6 * HOUR : 14 * DAY, async () => yearPoints(
      year,
      await search(area, `year=${year}&limit=0&facet=month&facet=speciesKey&month.facetLimit=12&speciesKey.facetLimit=30000`),
      today.slice(0, 7),
    ))));
  return [
    series('observations', parts.flatMap((p) => p.months)),
    series('speciesCount', parts.map((p, i) => ({ observed_at: `${years[i]}-01-01`, value: p.species }))),
  ];
}

export function groupOf(taxon: { kingdom?: string; class?: string; phylum?: string }): SpeciesGroup {
  if (taxon.class === 'Aves') return 'birds';
  if (taxon.class === 'Mammalia') return 'mammals';
  if (['Squamata', 'Testudines', 'Amphibia', 'Reptilia'].includes(taxon.class ?? '')) return 'reptiles';
  if (taxon.class === 'Insecta') return 'insects';
  if (taxon.kingdom === 'Plantae') return 'plants';
  if (taxon.kingdom === 'Fungi') return 'fungi';
  return 'other';
}

/** De meest gebruikte naam in een taal (ISO 639-2: nld, eng), met een hoofdletter. */
export function commonName(results: { language?: string; vernacularName: string }[], language: 'nld' | 'eng') {
  const counts = new Map<string, number>();
  for (const r of results) {
    if (r.language !== language) continue;
    const name = r.vernacularName.charAt(0).toUpperCase() + r.vernacularName.slice(1);
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}
export const dutchName = (results: { language?: string; vernacularName: string }[]) => commonName(results, 'nld');

const taxon = (key: number) => cached(`soort:${key}`, 90 * DAY, async () => {
  const [info, names] = await Promise.all([
    getJson<any>('gbif', `${API}/species/${key}`), // eslint-disable-line @typescript-eslint/no-explicit-any
    getJson<any>('gbif', `${API}/species/${key}/vernacularNames?limit=100`), // eslint-disable-line @typescript-eslint/no-explicit-any
  ]);
  return {
    latin: String(info.canonicalName ?? info.scientificName ?? key), dutch: dutchName(names.results ?? []),
    english: commonName(names.results ?? [], 'eng'), group: groupOf(info),
  };
});

const dates = (from: string, to: string) => `eventDate=${from},${to}`;
export const SPECIES_SHOWN = 25;

export type SpeciesList = { total: number; speciesTotal: number; rows: SpeciesRow[] };

/** Filter per soortgroep, met de vaste sleutels uit de GBIF-taxonomie. */
export const GROUP_QUERY: Record<Exclude<SpeciesGroup, 'other'>, string> = {
  birds: 'taxonKey=212',
  mammals: 'taxonKey=359',
  reptiles: 'taxonKey=131&taxonKey=11592253&taxonKey=11418114',
  insects: 'taxonKey=216',
  plants: 'taxonKey=6',
  fungi: 'taxonKey=5',
};

/** De meest waargenomen soorten in de periode, desgewenst binnen één soortgroep. */
export function loadSpecies(area: Area, from: string, to: string, group: keyof typeof GROUP_QUERY | '' = ''): Promise<SpeciesList> {
  return cached(`gbif-soorten:${area.ref}:${from}:${to}:${group}`, 12 * HOUR, async () => {
    const filter = group ? `&${GROUP_QUERY[group]}` : '';
    const result = await search(area, `${dates(from, to)}${filter}&limit=0&facet=speciesKey&speciesKey.facetLimit=30000`);
    const counts = facet(result, 'SPECIES_KEY');
    const rows = await Promise.all(counts.slice(0, SPECIES_SHOWN).map(async (c) => ({
      key: Number(c.name), records: c.count, ...(await taxon(Number(c.name))),
    })));
    return { total: result.count, speciesTotal: counts.length, rows };
  });
}

/** Aandeel per maand (index 0 = januari) over alle jaren, voor één soort. */
export function loadSeason(area: Area, key: number): Promise<number[]> {
  return cached(`gbif-seizoen:${area.ref}:${key}`, 14 * DAY, async () => {
    const result = await search(area, `speciesKey=${key}&limit=0&facet=month&month.facetLimit=12`);
    const counts = new Map(facet(result, 'MONTH').map((c) => [Number(c.name), c.count]));
    const total = [...counts.values()].reduce((a, b) => a + b, 0) || 1;
    return Array.from({ length: 12 }, (_, i) => (counts.get(i + 1) ?? 0) / total);
  });
}

const capital = (name: string) => name.charAt(0).toUpperCase() + name.slice(1);

export function parseRecords(results: any[]): SpeciesRecord[] { // eslint-disable-line @typescript-eslint/no-explicit-any
  return results.flatMap((r) => (r.decimalLatitude == null || !r.eventDate ? [] : [{
    key: r.speciesKey ?? r.taxonKey,
    name: capital(r.vernacularName || r.species || r.scientificName || '?'),
    group: groupOf(r),
    date: String(r.eventDate).slice(0, 10),
    lat: r.decimalLatitude,
    lon: r.decimalLongitude,
  }]));
}

/** Een steekproef van waarnemingen (hooguit 300) om op de kaart te zetten. */
export function loadRecords(area: Area, from: string, to: string) {
  return cached(`gbif-punten:${area.ref}:${from}:${to}`, 6 * HOUR, async () => {
    const result = await search(area, `${dates(from, to)}&limit=300&hasCoordinate=true`);
    return { total: result.count, records: parseRecords(result.results) };
  });
}

/** Een link naar dezelfde zoekopdracht op GBIF.org, om de bron zelf te kunnen nakijken. */
export const gbifLink = (area: Area) => `https://www.gbif.org/occurrence/search?${geometryQuery(area)}`;
