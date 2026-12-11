// Kaartlagen over het leefgebied: alleen waar ze bestaan, en wat een klik oplevert (src/features/map/overlays.ts).
import { describe, expect, it, vi } from 'vitest';
import { clickable, loadFeatureInfo } from '../src/data/live/featureInfo';
import { OVERLAYS, featureInfoUrl, habitatTypes, overlaysAt, readFeatures } from '../src/features/map/overlays';
import { layers as en } from '../src/i18n/layers.en';
import { layers as nl } from '../src/i18n/layers.nl';
import { YELLOWSTONE, fakeFetch } from './fakeSources';

const labels = { search: 'zoekgebied', locale: 'nl-NL', nitrogenUnit: 'mol N/ha per jaar' };
const overlay = (id: string) => OVERLAYS.find((o) => o.id === id)!;

describe('kaartlagen', () => {
  it('toont Nederlandse lagen alleen in Nederland, landbedekking, beschermde gebieden en kroonverlies overal', () => {
    expect(overlaysAt(51.57, 5.27).map((o) => o.id))
      .toEqual(['soilmap', 'habitat', 'natureNetwork', 'landcover', 'protected', 'treeLoss', 'farmland', 'nitrogen']);
    expect(overlaysAt(-1.29, 36.82).map((o) => o.id)).toEqual(['landcover', 'protected', 'treeLoss']);
  });

  it('geeft bij een klik op de beschermde gebieden hun namen', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => fakeFetch(url)));
    expect(clickable(overlay('protected'))).toBe(true);
    expect(clickable(overlay('treeLoss'))).toBe(false);
    expect(await loadFeatureInfo(overlay('protected'), YELLOWSTONE.lat, YELLOWSTONE.lon, 10, labels))
      .toBe(['Yellowstone National Park (World Heritage Site (natural or mixed))', 'Yellowstone (National Park)'].join('\n'));
    vi.unstubAllGlobals();
  });

  it('heeft voor elke kleur in de legenda een naam, in beide talen', () => {
    for (const o of OVERLAYS) {
      expect(nl[o.id].legend.length).toBe(o.legend?.length ?? 0);
      expect(en[o.id].legend.length).toBe(o.legend?.length ?? 0);
    }
  });

  it('vraagt bij een klik een klein vlak rond het punt op, als JSON', () => {
    const url = new URL(featureInfoUrl(overlay('soilmap').wms!, 51.565, 5.255, 14));
    const p = url.searchParams;
    expect(p.get('request')).toBe('GetFeatureInfo');
    expect(p.get('info_format')).toBe('application/json');
    expect([p.get('i'), p.get('j'), p.get('width')]).toEqual(['50', '50', '101']);
    const [x1, y1, x2, y2] = p.get('bbox')!.split(',').map(Number);
    // Het midden is het punt (EPSG:3857), en het vlak is 101 pixels op zoom 14 (± 9,55 m per pixel).
    expect((x1 + x2) / 2).toBeCloseTo((5.255 * 20037508.342789244) / 180, 0);
    expect(x2 - x1).toBeCloseTo(100 * ((2 * 20037508.342789244) / (256 * 2 ** 14)), 0);
    expect(y2).toBeGreaterThan(y1);
  });
});

describe('wat de bron over een punt zegt', () => {
  it('maakt van een habitatregel een korte tekst', () => {
    expect(habitatTypes('ZGH9190 [Zoekgebied] Oude eikenbossen, 100%, 13322.11m2, Onbekend;', 'zoekgebied'))
      .toBe('H9190 Oude eikenbossen (zoekgebied), 100%');
    expect(habitatTypes('H4010A Vochtige heiden, 60%, 100m2, Goed; H4030 Droge heiden, 40%, 70m2, Matig;', 'search area'))
      .toBe('H4010A Vochtige heiden, 60%; H4030 Droge heiden, 40%');
    expect(habitatTypes('', 'zoekgebied')).toBeNull();
  });

  it('leest de bodemnaam, het habitattype met jaar en de verordening van het natuurnetwerk', () => {
    expect(readFeatures(overlay('soilmap'), { features: [{ properties: { first_soilname: 'Vlakvaaggronden; leemarm fijn zand', soilcode: 'Zn21' } }] }, labels))
      .toBe('Vlakvaaggronden; leemarm fijn zand (Zn21)');
    expect(readFeatures(overlay('habitat'), { features: [{ properties: { habitat_types: 'H9190 Oude eikenbossen, 100%, 1m2, Goed;', veldsituatie_datum: '2012-12-31Z' } }] }, labels))
      .toBe('H9190 Oude eikenbossen, 100% · 2012');
    expect(readFeatures(overlay('natureNetwork'), { features: [{ properties: { beleid_type_desc: 'Beschermd natuurgebied', beleid_bron_naam: 'Omgevingsverordening Noord-Brabant' } }] }, labels))
      .toBe('Beschermd natuurgebied · Omgevingsverordening Noord-Brabant');
  });

  it('leest het gewas met jaar, en de stikstofdepositie in de taal van de lezer', () => {
    expect(readFeatures(overlay('farmland'), { features: [{ properties: { gewas: 'Grasland, blijvend', category: 'Grasland', jaar: '2025' } }] }, labels))
      .toBe('Grasland, blijvend · 2025');
    expect(readFeatures(overlay('nitrogen'), { features: [{ properties: { depo_NTOT_2025: 1082.4 } }] }, labels))
      .toBe('1.082 mol N/ha per jaar (2025)');
    expect(readFeatures(overlay('nitrogen'), { features: [{ properties: { depo_NTOT_2025: 1082.4 } }] }, { ...labels, locale: 'en-GB', nitrogenUnit: 'mol N/ha per year' }))
      .toBe('1,082 mol N/ha per year (2025)');
    // Buiten de kaart: geen waarde.
    expect(readFeatures(overlay('nitrogen'), { features: [{ properties: { depo_NTOT_2025: -999 } }] }, labels)).toBeNull();
  });

  it('zegt niets als het punt niets heeft, en noemt dubbele vlakken één keer', () => {
    expect(readFeatures(overlay('habitat'), { features: [] }, labels)).toBeNull();
    const same = { properties: { first_soilname: 'Veengronden' } };
    expect(readFeatures(overlay('soilmap'), { features: [same, same] }, labels)).toBe('Veengronden');
    // Landbedekking is een tegellaag zonder klikinformatie.
    expect(readFeatures(overlay('landcover'), { features: [same] }, labels)).toBeNull();
  });
});
