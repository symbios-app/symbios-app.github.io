// @vitest-environment jsdom
// Zoeken: natuurgebieden eerst, dan het grote voor het kleine; Enter kiest het bovenste. Kaartkader, landcodes,
// landbedekking en habitattypen. Nagebootste bronnen.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { iso3Of } from '../shared/iso';
import { classOf, shares, tileRange, tileX, tileY, toPixels } from '../shared/landcover';
import { habitatName } from '../shared/habitats';
import { boxParam, boxText, foundSites, isLarge, matchOf, parsePlaces, parseWorld, rankPlaces, type Place } from '../src/data/areas';
import { likeText, roundBox } from '../src/data/live/wdpa';
import { parseHabitatTypes, sumHabitats } from '../src/data/live/naturetypes';
import { searchAll, topOf } from '../src/features/explore/PlaceSearch';
import { fakeFetch } from './fakeSources';

beforeAll(() => { vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => fakeFetch(String(url), init))); });
afterAll(() => vi.unstubAllGlobals());

const place = (name: string, rank: number, extra: Partial<Place> = {}): Place => ({ name, lat: 0, lon: 0, type: '', rank, ...extra });

describe('zoeken', () => {
  it('zet het grote voor het kleine, en bij gelijke soort de beste naam', () => {
    const ranked = rankPlaces([
      place('Costa Ricastraat, Almere', 7), place('Universidad de Costa Rica, San José', 8), place('Costa Rica', 0),
      place('Costa Rica, Mato Grosso do Sul', 3), place('Nova Costa Rica', 3),
    ], 'costa rica');
    expect(ranked.map((p) => p.name)).toEqual([
      'Costa Rica', 'Costa Rica, Mato Grosso do Sul', 'Nova Costa Rica', 'Costa Ricastraat, Almere', 'Universidad de Costa Rica, San José',
    ]);
    expect(matchOf('Veluwe', 'veluwe')).toBe(0);
    expect(matchOf('Veluwezoom', 'veluwe')).toBe(1);
    expect(matchOf('De Hoge Veluwe', 'veluwe')).toBe(2);
  });

  it('leest het soort plaats en het kader uit PDOK en Photon', () => {
    const [province, street] = parsePlaces({ response: { docs: [
      { weergavenaam: 'Gelderland', type: 'provincie', centroide_ll: 'POINT(5.87 52.06)' },
      { weergavenaam: 'Costa Ricastraat, Almere', type: 'weg', centroide_ll: 'POINT(5.21 52.38)' },
    ] } });
    expect(province.rank).toBe(1);
    expect(province.extent).toEqual([5.17, 51.61, 6.57, 52.51].map((v, i) => expect.closeTo(v, i % 2 ? 5 : 5)));
    expect(isLarge(province)).toBe(true);
    expect(street).toMatchObject({ rank: 7 });
    expect(isLarge(street)).toBe(false);
    const [country] = parseWorld({ features: [{ properties: { name: 'Costa Rica', osm_key: 'place', type: 'country', countrycode: 'CR', extent: [-85.95, 11.22, -82.55, 8.03] }, geometry: { coordinates: [-84.09, 10.27] } }] });
    // Photon: [west, noord, oost, zuid] → [west, zuid, oost, noord].
    expect(country).toMatchObject({ rank: 0, extent: [-85.95, 8.03, -82.55, 11.22], country: 'CR' });
  });

  it('geeft bij een land eerst de grootste natuurgebieden daar (zonder biosfeerreservaat), dan het land, straten achteraan', async () => {
    const found = await searchAll('costa rica');
    expect(found.areas).toEqual([]);
    expect(found.region?.place.name).toBe('Costa Rica');
    expect(found.region?.areas.map((a) => a.ref)).toEqual(['wdpa~2553', 'wdpa~164']);
    expect(found.places.map((p) => p.name)).toEqual(['Costa Rica', 'Costa Ricastraat, Almere', 'Universidad de Costa Rica, San José']);
    // Enter: het bovenste resultaat is het grootste natuurgebied in het land.
    expect(topOf(found)).toEqual({ area: expect.objectContaining({ ref: 'wdpa~2553' }) });
  });

  it('vindt natuurgebieden op naam over de hele wereld; in Nederland met hun PDOK-naam', async () => {
    const corcovado = await searchAll('corcovado');
    expect(corcovado.areas.map((a) => a.ref)).toEqual(['wdpa~555543713', 'wdpa~164']);
    const naarden = await searchAll('naardermeer');
    // Ook de Ramsar-aanwijzing met dezelfde naam opent het Natura 2000-gebied: één regel.
    expect(naarden.areas.map((a) => a.ref)).toEqual(['n2000~Naardermeer']);
    // Een gebied elders met de woorden in de naam staat achter de natuurgebieden van het land met precies die naam.
    const country = await searchAll('costa rica');
    expect(country.region?.first).toBe(true);
    expect(topOf({ ...country, areas: [{ ref: 'wdpa~1', name: 'Refúgio Rio Sucuriú-Costa Rica', kind: 'protected' }] }))
      .toEqual({ area: expect.objectContaining({ ref: 'wdpa~2553' }) });
    expect(topOf({ areas: [], region: null, places: [place('Boxtel', 3)] })).toEqual({ place: expect.objectContaining({ name: 'Boxtel' }) });
    expect(topOf({ areas: [], region: null, places: [] })).toBeNull();
  });

  it('opent een Nederlands Natura 2000-gebied uit de WDPA als dat gebied van PDOK en laat dubbelingen weg', () => {
    const site = (id: number, name: string, designation: string, country = 'NLD') => ({ id, name, designation, country, iucn: null, km2: 10 });
    expect(foundSites([
      site(1, 'Veluwe', 'Site of Community Importance (Habitats Directive)'),
      site(2, 'Veluwe', 'Special Protection Area (Birds Directive)'),
      site(3, 'Onbekend deel', 'Special Protection Area (Birds Directive)'),
      site(4, 'De Hoge Veluwe', 'National Park'),
      site(5, 'Corcovado', 'National Park', 'CRI'),
      site(6, 'Veluwe', 'Nature Conservation Act'),
      site(7, 'Strijper Aa', 'Nature Conservation Act'),
    ]).map((a) => a.ref)).toEqual(['n2000~Veluwe', 'park~De Hoge Veluwe', 'wdpa~5', 'wdpa~7']);
  });

  it('maakt zoektekst veilig voor de kaartdienst en rondt het kader af', () => {
    expect(likeText("Lac d'Annecy 100%_x")).toBe("LAC D''ANNECY 100X");
    // Op ±1% van de uitsnede, naar buiten afgerond.
    expect(roundBox([5.123456, 52.1, 5.6789, 52.4])).toEqual([5.123, 52.1, 5.679, 52.4]);
    expect(roundBox([-85.951, 8.033, -82.55, 11.22])).toEqual([-85.96, 8.03, -82.55, 11.22]);
  });

  it('leest een kader uit de URL en schrijft het terug', () => {
    expect(boxParam('-85.950,8.030,-82.550,11.220')).toEqual([-85.95, 8.03, -82.55, 11.22]);
    expect(boxParam('5,52,4,53')).toBeNull();
    expect(boxParam('a,b,c,d')).toBeNull();
    expect(boxParam(null)).toBeNull();
    expect(boxText([-85.95, 8.03, -82.55, 11.22])).toBe('-85.950,8.030,-82.550,11.220');
  });

  it('kent de landcodes van twee naar drie letters', () => {
    expect(iso3Of('CR')).toBe('CRI');
    expect(iso3Of('nl')).toBe('NLD');
    expect(iso3Of('XX')).toBeNull();
    expect(iso3Of(undefined)).toBeNull();
  });
});

describe('natuurtypen', () => {
  it('leest habitattypen achteraan (namen met komma), zonder "afwezig" of "mogelijk aanwezig", en telt ze op', () => {
    const entries = [
      ...parseHabitatTypes('H4030 Droge heiden, 70%, 7000m2, Goed; H2310 Stuifzandheiden met struikhei, 30%, 3000m2, Matig;'),
      ...parseHabitatTypes('H4030 Droge heiden, 100%, 5000m2, Onbekend;'),
      ...parseHabitatTypes('H0000 Afwezig, 100%, 9000m2, Niet van toepassing;'),
      ...parseHabitatTypes('H9999 Mogelijk aanwezig, 100%, 100m2, Onbekend;'),
      ...parseHabitatTypes('H6510A Glanshaver- en vossenstaarthooilanden (glanshaver), droog, 100%, 2000m2, Slecht;'),
    ];
    expect(entries.map((e) => e.code)).toEqual(['H4030', 'H2310', 'H4030', 'H6510A']);
    expect(entries[3].name).toBe('Glanshaver- en vossenstaarthooilanden (glanshaver), droog');
    const { rows, names } = sumHabitats(entries);
    expect(rows).toEqual([['H4030', 0.7, 0, 0, 0.5], ['H2310', 0, 0.3, 0, 0], ['H6510A', 0, 0, 0.2, 0]]);
    expect(names.H4030).toBe('Droge heiden');
  });

  it('noemt habitattypen in het Nederlands van de bron, in het Engels de Europese naam van het hoofdtype', () => {
    const dutch = { H2130A: 'Grijze duinen (kalkrijk)' };
    expect(habitatName('H2130A', dutch, 'nl-NL')).toBe('Grijze duinen (kalkrijk)');
    expect(habitatName('H2130A', dutch, 'en-GB')).toBe('Fixed coastal dunes with herbaceous vegetation (grey dunes)');
    expect(habitatName('H1234', {}, 'en-GB')).toBe('H1234');
  });

  it('kiest de tegels: zo fijn mogelijk, hoogstens negen', () => {
    const small = tileRange([[51.55, 5.25], [51.58, 5.3]]);
    expect(small.z).toBe(13);
    expect((small.x1 - small.x0 + 1) * (small.y1 - small.y0 + 1)).toBeLessThanOrEqual(9);
    const large = tileRange([[8.03, -85.95], [11.22, -82.55]]);
    expect(large.z).toBeLessThan(9);
    expect((large.x1 - large.x0 + 1) * (large.y1 - large.y0 + 1)).toBeLessThanOrEqual(9);
    expect(tileX(0, 1)).toBe(1);
    expect(tileY(0, 1)).toBeCloseTo(1);
    const [[[px, py]]] = toPixels([[[5.25, 51.58]]], small);
    expect(px).toBeGreaterThanOrEqual(0);
    expect(py).toBeGreaterThanOrEqual(0);
  });

  it('telt de pixels binnen de grens per klasse, ook bij een kleur die net afwijkt', () => {
    expect(classOf(0, 100, 0)).toBe(0); // bomen
    expect(classOf(2, 98, 3)).toBe(0);
    expect(classOf(0, 100, 200)).toBe(7); // open water
    expect(classOf(128, 0, 128)).toBe(-1);
    const pixel = (r: number, g: number, b: number, a = 255) => [r, g, b, a];
    const pixels = [pixel(0, 100, 0), pixel(0, 100, 0), pixel(0, 100, 200), pixel(250, 0, 0), pixel(0, 0, 0, 0)].flat();
    const mask = [pixel(0, 0, 0), pixel(0, 0, 0), pixel(0, 0, 0), pixel(0, 0, 0, 0), pixel(0, 0, 0)].flat();
    const counted = shares(pixels, mask, 1)!;
    expect(counted.counted).toBe(3);
    expect(counted.shares[0]).toBeCloseTo(2 / 3);
    expect(counted.shares[7]).toBeCloseTo(1 / 3);
    expect(counted.shares[4]).toBe(0); // bebouwing ligt buiten het masker
    expect(shares(pixels, mask)).toBeNull(); // te weinig pixels
  });
});
