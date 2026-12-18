// Soortwaarnemingen uit GBIF voor een willekeurig vlak. Aantallen hangen af van hoeveel mensen er
// kijken: meer waarnemingen betekent niet vanzelf meer natuur. Alleen wilde waarnemingen tellen: niet wat in een
// dierentuin, botanische tuin of kinderboerderij gehouden of gekweekt wordt.
import { LICHEN_KEYS, MOSS_KEYS, VASCULAR_PHYLUM, isLichen, isMoss, type PlantBasis } from '../../../shared/ammonia';
import { toWkt } from '../../../shared/geo';
import { richness } from '../../../shared/richness';
import type { Area, Point, Series, SpeciesGroup, SpeciesRecord, SpeciesRow } from '../types';
import { DAY, HOUR, cached, getJson, type Priority } from './http';
import { HISTORY_START, series } from './weather';

const API = 'https://api.gbif.org/v1';
type Count = { name: string; count: number };
type Facet = { field: string; counts: Count[] };
type Search = { count: number; facets: Facet[]; results: any[] }; // eslint-disable-line @typescript-eslint/no-explicit-any

/** Meerdere vlakken worden als losse `geometry`-parameters meegegeven; GBIF telt ze samen. */
export const geometryQuery = (area: Pick<Area, 'polygons'>) =>
  toWkt(area.polygons, 120, 6).map((wkt) => `geometry=${encodeURIComponent(wkt)}`).join('&');

/** Wilde waarnemingen: zonder levende collecties (dierentuin, botanische tuin) en fossielen. */
export const WILD = ['HUMAN_OBSERVATION', 'MACHINE_OBSERVATION', 'OBSERVATION', 'OCCURRENCE', 'PRESERVED_SPECIMEN', 'MATERIAL_SAMPLE', 'MATERIAL_CITATION']
  .map((b) => `basisOfRecord=${b}`).join('&');
/**
 * Gehouden, gekweekt, beheerd of uitgezet. GBIF kan dat niet uitsluiten in een zoekopdracht; het wordt apart geteld en
 * afgetrokken, alleen op plekken waar zulke waarnemingen zijn (meestal niet).
 */
export const TAME = ['captive', 'cultivated', 'managed', 'released'].map((d) => `degreeOfEstablishment=${d}`).join('&');
/** GBIF geeft hoogstens 1000 waarden per facet; meer in pagina's (`facetOffset`). */
const PAGE = 1000;
const MAX_PAGES = 10;

/**
 * GBIF laat na een eerste golf ±1 aanvraag per 2 s toe: wat de score (planten voor ammoniak) en de tegels (jaren) nodig
 * hebben gaat voor (`high`), wat verderop staat (kaartpunten, Ellenberg, seizoenen) achteraan (`low`).
 */
const search = (area: Area, query: string, priority: Priority = 'normal') =>
  getJson<Search>('gbif', `${API}/occurrence/search?${geometryQuery(area)}&occurrenceStatus=PRESENT&${WILD}&${query}`, { timeout: 90_000, priority });

const facet = (result: Search | null | undefined, field: string) => result?.facets.find((f) => f.field === field)?.counts ?? [];

/**
 * In welke jaren zijn er op deze plek waarnemingen die niet in het wild zijn? Eén aanvraag per plek; alleen voor die jaren
 * wordt apart geteld (meestal geen enkel jaar, dus geen extra aanvragen).
 */
const tameYears = (area: Area, priority: Priority) => cached(`gbif-tamjaren:${area.ref}`, 14 * DAY, async () =>
  facet(await search(area, `${TAME}&limit=0&facet=year&facetLimit=200`, priority), 'YEAR').filter((c) => c.count > 0).map((c) => Number(c.name)));
/** `years`: de jaren die de vraag beslaat (van, tot). */
const tameFor = async (area: Area, query: string, facets: string, years: [number, number], priority: Priority = 'normal') =>
  ((await tameYears(area, priority)).some((y) => y >= years[0] && y <= years[1])
    ? search(area, `${query}&${TAME}&limit=0&${facets}&facetLimit=${PAGE}`, priority) : null);
const ALL_YEARS: [number, number] = [0, 9999];
/** De jaren van een datumbereik (`2026-01-01`, `2026-12-31`). */
const yearsOf = (from: string, to: string): [number, number] => [Number(from.slice(0, 4)), Number(to.slice(0, 4))];

/** Tellingen min wat niet wild is; wat dan nul is, valt weg. */
export function withoutTame(all: Count[], tame: Count[]): Count[] {
  if (!tame.length) return all;
  const minus = new Map(tame.map((c) => [c.name, c.count]));
  return all.map((c) => ({ name: c.name, count: c.count - (minus.get(c.name) ?? 0) })).filter((c) => c.count > 0).sort((a, b) => b.count - a.count);
}

const FIELD = { speciesKey: 'SPECIES_KEY', scientificName: 'SCIENTIFIC_NAME' } as const;

/**
 * Alle waarden van een facet (soortsleutels of namen) met hun aantal wilde waarnemingen, over zoveel pagina's als
 * nodig. `first` is de eerste pagina al.
 */
async function allCounts(
  area: Area, query: string, by: keyof typeof FIELD, years: [number, number],
  { first, tame, priority = 'normal' }: { first?: Search; tame?: Search | null; priority?: Priority } = {},
): Promise<Count[]> {
  const page = (offset: number) => search(area, `${query}&limit=0&facet=${by}&facetLimit=${PAGE}&facetOffset=${offset}`, priority);
  const all = [...facet(first ?? await page(0), FIELD[by])];
  for (let offset = PAGE; all.length === offset && offset < MAX_PAGES * PAGE; offset += PAGE) all.push(...facet(await page(offset), FIELD[by]));
  const minus = tame !== undefined ? tame : await tameFor(area, query, `facet=${by}`, years, priority);
  return withoutTame(all, facet(minus, FIELD[by]));
}
const speciesCounts = (area: Area, query: string, years: [number, number], options?: Parameters<typeof allCounts>[4]) =>
  allCounts(area, query, 'speciesKey', years, options);

/** De namen van de wilde vaatplanten van de laatste tien jaar, voor de Ellenberg-waarden (shared/ellenberg.ts). */
export function loadPlantNames(area: Area, today: string): Promise<string[]> {
  const year = Number(today.slice(0, 4));
  return cached(`gbif-plantnamen:${area.ref}:${year}`, 30 * DAY, async () =>
    (await allCounts(area, `year=${year - 9},${year}&taxonKey=${VASCULAR_PHYLUM}`, 'scientificName', [year - 9, year], { priority: 'low' })).map((c) => c.name));
}

/** Wilde waarnemingen per maand van één jaar, tot en met de lopende maand. */
export function yearMonths(year: number, result: Search, currentMonth: string, tame: Search | null = null): Point[] {
  const counts = new Map(withoutTame(facet(result, 'MONTH'), facet(tame, 'MONTH')).map((c) => [Number(c.name), c.count]));
  return Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}-01`)
    .filter((date) => date.slice(0, 7) <= currentMonth)
    .map((observed_at) => ({ observed_at, value: counts.get(Number(observed_at.slice(5, 7))) ?? 0 }));
}

/** De jaren vanaf 2016, nieuwste eerst: die staan als eerste in de rij, zodat het begin van de grafiek er snel is. */
export function yearsNewestFirst(today: string): number[] {
  const first = Number(HISTORY_START.slice(0, 4));
  const now = Number(today.slice(0, 4));
  return Array.from({ length: now - first + 1 }, (_, i) => now - i);
}

/** Het lopende jaar verandert nog elke dag, vorig jaar door late meldingen nog wat; oudere jaren nauwelijks. */
export const yearTtl = (year: number, now: number) => (year === now ? 6 * HOUR : year === now - 1 ? 7 * DAY : 60 * DAY);

/**
 * Eén aanvraag per jaar geeft de waarnemingen per maand én de eerste 1000 soorten met hun aantal (genoeg voor Chao1).
 * GBIF weigert bij drukte (429), dus zo min mogelijk aanvragen: waarnemingen en soorten delen deze.
 */
type YearFacets = { months: Point[]; counts: number[]; more: boolean };
const yearFacets = (area: Area, year: number, today: string) =>
  cached(`gbif-jaar4:${area.ref}:${year}`, yearTtl(year, Number(today.slice(0, 4))), async (): Promise<YearFacets> => {
    const query = `year=${year}`;
    const facets = 'facet=month&facet=speciesKey';
    const result = await search(area, `${query}&limit=0&${facets}&facetLimit=${PAGE}`, 'high');
    const tame = await tameFor(area, query, facets, [year, year], 'high');
    const first = facet(result, 'SPECIES_KEY');
    return {
      months: yearMonths(year, result, today.slice(0, 7), tame),
      counts: withoutTame(first, facet(tame, 'SPECIES_KEY')).map((c) => c.count),
      more: first.length === PAGE,
    };
  });

/**
 * De soorten van één jaar vanaf de tweede pagina (1000 en verder), min wat niet wild is. De eerste pagina zit al in
 * yearFacets; die opnieuw vragen kostte per jaar een aanvraag.
 */
const laterSpecies = (area: Area, year: number, now: number) => cached(`gbif-soortrest1:${area.ref}:${year}`, yearTtl(year, now), async () => {
  const query = `year=${year}`;
  const all: Count[] = [];
  for (let offset = PAGE; offset < MAX_PAGES * PAGE; offset += PAGE) {
    const page = facet(await search(area, `${query}&limit=0&facet=speciesKey&facetLimit=${PAGE}&facetOffset=${offset}`, 'high'), 'SPECIES_KEY');
    all.push(...page);
    if (page.length < PAGE) break;
  }
  const tame = await tameFor(area, query, 'facet=speciesKey', [year, year], 'high');
  return withoutTame(all, facet(tame, 'SPECIES_KEY')).map((c) => c.count);
});

/** Waarnemingen per maand vanaf 2016, nieuwste jaar eerst in de rij. */
export async function loadObservations(area: Area, today: string): Promise<Series[]> {
  const parts = await Promise.all(yearsNewestFirst(today).map((year) => yearFacets(area, year, today)));
  return [series('observations', parts.reverse().flatMap((p) => p.months))];
}

/**
 * Soorten per jaar vanaf 2016, met de Chao1-schatting. Gebruikt dezelfde aanvragen als de waarnemingen; alleen een
 * jaar met 1000 soorten of meer vraagt de rest in pagina's.
 */
export async function loadSpeciesYears(area: Area, today: string): Promise<Series[]> {
  const now = Number(today.slice(0, 4));
  const parts = await Promise.all(yearsNewestFirst(today).map(async (year) => {
    const facets = await yearFacets(area, year, today);
    const counts = facets.more ? [...facets.counts, ...await laterSpecies(area, year, now)] : facets.counts;
    return { year, species: counts.length, estimate: richness(counts).estimate };
  }));
  const ordered = parts.reverse();
  return [{
    ...series('speciesCount', ordered.map((p) => ({ observed_at: `${p.year}-01-01`, value: p.species }))),
    // Hoeveel soorten er naar schatting minstens zijn: weinig gemelde soorten zegt vaak vooral dat er weinig wordt gekeken.
    estimate: ordered.flatMap((p) => (p.estimate === null ? [] : [{ observed_at: `${p.year}-01-01`, value: p.estimate }])),
  }];
}

/**
 * Hoeveel wilde soorten korstmossen, mossen en vaatplanten er de laatste tien jaar gezien zijn: daaruit volgt het
 * kritische niveau voor ammoniak (shared/ammonia.ts).
 */
export function loadPlantBasis(area: Area, today: string): Promise<PlantBasis> {
  const year = Number(today.slice(0, 4));
  const since = year - 9;
  return cached(`gbif-planten:${area.ref}:${year}`, 30 * DAY, async () => {
    const count = async (keys: number[]) =>
      (await speciesCounts(area, `year=${since},${year}&${keys.map((k) => `taxonKey=${k}`).join('&')}`, [since, year], { priority: 'high' })).length;
    const [lichens, mosses, vascular] = await Promise.all([count(LICHEN_KEYS), count(MOSS_KEYS), count([VASCULAR_PHYLUM])]);
    return { lichens, mosses, vascular, since: `${since}-01-01` };
  });
}

export function groupOf(taxon: { kingdom?: string; class?: string; phylum?: string; order?: string }): SpeciesGroup {
  if (isLichen(taxon) || isMoss(taxon)) return 'mosses';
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

const taxon = (key: number) => cached(`soort2:${key}`, 90 * DAY, async () => {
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

/** `estimate`: hoeveel soorten er naar schatting minstens zijn (Chao1), of null bij te weinig waarnemingen. */
export type SpeciesList = { total: number; speciesTotal: number; estimate?: number | null; rows: SpeciesRow[] };

/** Filter per soortgroep, met de vaste sleutels uit de GBIF-taxonomie. */
export const GROUP_QUERY: Record<Exclude<SpeciesGroup, 'other'>, string> = {
  birds: 'taxonKey=212',
  mammals: 'taxonKey=359',
  reptiles: 'taxonKey=131&taxonKey=11592253&taxonKey=11418114',
  insects: 'taxonKey=216',
  plants: 'taxonKey=6',
  mosses: [...LICHEN_KEYS, ...MOSS_KEYS].map((k) => `taxonKey=${k}`).join('&'),
  fungi: 'taxonKey=5',
};

/**
 * De meest waargenomen soorten in de periode, desgewenst binnen een of meer soortgroepen (GBIF combineert herhaalde
 * `taxonKey`s als "of"). Geen groepen = alle soorten.
 */
export function loadSpecies(area: Area, from: string, to: string, groups: (keyof typeof GROUP_QUERY)[] = []): Promise<SpeciesList> {
  const chosen = [...new Set(groups)].sort();
  return cached(`gbif-soorten2:${area.ref}:${from}:${to}:${chosen.join('+')}`, 12 * HOUR, async () => {
    const query = `${dates(from, to)}${chosen.map((g) => `&${GROUP_QUERY[g]}`).join('')}`;
    const result = await search(area, `${query}&limit=0&facet=speciesKey&facetLimit=${PAGE}`);
    const tame = await tameFor(area, query, 'facet=speciesKey', yearsOf(from, to));
    const counts = await speciesCounts(area, query, yearsOf(from, to), { first: result, tame });
    const tameRecords = facet(tame, 'SPECIES_KEY').reduce((a, c) => a + c.count, 0);
    const rows = await Promise.all(counts.slice(0, SPECIES_SHOWN).map(async (c) => ({
      key: Number(c.name), records: c.count, ...(await taxon(Number(c.name))),
    })));
    return { total: Math.max(0, result.count - tameRecords), speciesTotal: counts.length, estimate: richness(counts.map((c) => c.count)).estimate, rows };
  });
}

/** Aandeel per maand (index 0 = januari) over alle jaren, voor één soort. */
export function loadSeason(area: Area, key: number): Promise<number[]> {
  return cached(`gbif-seizoen:${area.ref}:${key}`, 14 * DAY, async () => {
    const query = `speciesKey=${key}`;
    const result = await search(area, `${query}&limit=0&facet=month&facetLimit=12`, 'low');
    const counts = new Map(withoutTame(facet(result, 'MONTH'), facet(await tameFor(area, query, 'facet=month', ALL_YEARS, 'low'), 'MONTH'))
      .map((c) => [Number(c.name), c.count]));
    const total = [...counts.values()].reduce((a, b) => a + b, 0) || 1;
    return Array.from({ length: 12 }, (_, i) => (counts.get(i + 1) ?? 0) / total);
  });
}

const capital = (name: string) => name.charAt(0).toUpperCase() + name.slice(1);

export function parseRecords(results: any[]): SpeciesRecord[] { // eslint-disable-line @typescript-eslint/no-explicit-any
  const tame = ['captive', 'cultivated', 'managed', 'released'];
  return results.flatMap((r) => (r.decimalLatitude == null || !r.eventDate || tame.includes(String(r.degreeOfEstablishment ?? '').toLowerCase()) ? [] : [{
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
    const result = await search(area, `${dates(from, to)}&limit=300&hasCoordinate=true`, 'low');
    return { total: result.count, records: parseRecords(result.results) };
  });
}

/** Een link naar dezelfde zoekopdracht op GBIF.org, om de bron zelf te kunnen nakijken. */
export const gbifLink = (area: Area) => `https://www.gbif.org/occurrence/search?${geometryQuery(area)}`;
