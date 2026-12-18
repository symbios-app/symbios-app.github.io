import { describe, expect, it, vi } from 'vitest';
import { fileName, toCsv } from '../src/charts/export';
import { parseDate, parseNumber, readMeasurements, splitCsv } from '../shared/csv';
import { breached, recentValue } from '../shared/threshold';
import { freshness } from '../shared/fresh';
import { aggregate, choiceText, parseChoice, periodOf, previousPeriod, samePeriodEarlier, stepFor, usableStep } from '../shared/aggregate';
import { addDays, addYears, daysBetween, dayOfYear } from '../shared/dates';
import { AIR_LIMITS, INDICATORS, THEME_WEIGHTS, closeEnough, withReference, covered, health, isStale, judge, percents, referenceFor, samePeriodValues, sharesOf, trendOf, valueScore, yearlyValues } from '../shared/score';
import { distanceToArea, samplePoints, type Polygon } from '../shared/geo';
import { areaPath, circle, drawnRef, parsePlaces, pointRef, resolveArea, toPolygons, UnknownArea } from '../src/data/areas';
import { joinWells, parseSeriesCsv } from '../src/data/live/bro';
import { rankWells } from '../src/data/live/wells';
import { dutchName, geometryQuery, groupOf, parseRecords, withoutTame, yearMonths, yearTtl, yearsNewestFirst } from '../src/data/live/gbif';
import { parseSoil } from '../src/data/live/soil';
import { appendOutlook, archiveParts, averageSeries, dailyMean, droughtDeficit, fillRecent, joinDaily, parseArchive, parseClimate, placementOf, series as makeSeries } from '../src/data/live/weather';
import { matchAreas } from '../src/features/explore/PlaceSearch';
import { gridAround, gridForView, parseDay, parseNow } from '../src/data/live/grid';
import { cached, clearCacheFor, getJson, SourceError } from '../src/data/live/http';
import { recalculate, scorePrefixes, waitFor, RECALC_GAP_MS } from '../src/data/live/refresh';
import { zoomLimits } from '../src/features/map/zoom';
import { mapStyle, setMapStyle, DEFAULT_MAP_STYLE } from '../src/data/local';
import { rampColor } from '../src/features/dashboard/EnvironmentMap';

/** Dagpunten over een aantal jaren, met per jaar (oudste eerst) een vaste waarde. */
const years = (until: string, values: number[]) => values.flatMap((value, i) => {
  const end = addDays(until, -365 * (values.length - 1 - i));
  return Array.from({ length: 365 }, (_, d) => ({ observed_at: addDays(end, d - 364), value }));
});

describe('datums en periodes', () => {
  it('rekent in hele dagen', () => {
    expect(addDays('2026-03-28', 2)).toBe('2026-03-30');
    expect(daysBetween('2024-01-01', '2025-01-01')).toBe(366);
    expect(dayOfYear('2026-02-01')).toBe(31);
  });

  it('voegt samen en laat verdachte waarden buiten beschouwing', () => {
    const points = [
      { observed_at: '2026-01-01', value: 2 },
      { observed_at: '2026-01-02', value: 4 },
      { observed_at: '2026-01-03', value: 100, status: 'suspect' as const },
      { observed_at: '2026-02-01', value: 5 },
    ];
    expect(aggregate(points, 'month', 'mean').map((b) => [b.date, b.value, b.suspect])).toEqual([['2026-01-01', 3, 1], ['2026-02-01', 5, 0]]);
    expect(aggregate(points, 'year', 'sum')[0].value).toBe(11);
    expect(aggregate(points.slice(0, 2), 'week', 'sum')).toHaveLength(1);
  });

  it('begrenst de gekozen periode en kiest een leesbare stap', () => {
    expect(periodOf('month', '2016-01-01', '2026-03-31')).toEqual({ from: '2026-03-02', to: '2026-03-31' });
    expect(periodOf('custom', '2016-01-01', '2026-03-31', '2026-05-01', '2010-01-01')).toEqual({ from: '2016-01-01', to: '2026-03-31' });
    expect(previousPeriod({ from: '2026-03-02', to: '2026-03-31' })).toEqual({ from: '2026-01-31', to: '2026-03-01' });
    expect(stepFor({ from: '2016-01-01', to: '2026-01-01' })).toBe('month');
    expect(usableStep('day', { from: '2026-01-01', to: '2026-03-01' }, 'month')).toBe('month');
  });

  it('zet een eigen periode per grafiek in de URL en leest hem terug', () => {
    expect(choiceText({ range: '5year', from: '', to: '' })).toBe('5year');
    expect(choiceText({ range: 'custom', from: '2020-04-01', to: '2020-09-30' })).toBe('2020-04-01~2020-09-30');
    expect(parseChoice('2020-04-01~2020-09-30')).toEqual({ range: 'custom', from: '2020-04-01', to: '2020-09-30' });
    expect(parseChoice('month')).toEqual({ range: 'month', from: '', to: '' });
    for (const wrong of [null, '', 'custom', 'decennium', '2020-04-01', '2020-13-01~2020-09-30', 'a~b~c']) expect(parseChoice(wrong)).toBeNull();
  });
});

describe('toestandsscore', () => {
  it('toetst tegen een advieswaarde', () => {
    // Stikstofdioxide 13 µg/m³ bij een advies van 10 is niet meer 'goed'.
    expect(valueScore(13, { max: 10 })).toBeCloseTo(62.5);
    expect([0, 5, 10, 20, 30, 40, 60].map((v) => valueScore(v, { max: 10 }))).toEqual([100, 85, 70, 45, 22.5, 0, 0]);
    expect(trendOf(50, 51)).toBe('flat');
  });

  it('vergelijkt de laatste twaalf maanden met eerdere jaren van dezelfde plek', () => {
    const drought = INDICATORS.find((i) => i.id === 'soilMoisture')!;
    const same = judge(drought, years('2026-06-30', [30, 31, 29, 30, 30]), '2026-06-30')!;
    expect(same.score).toBe(100);
    const dry = judge(drought, years('2026-06-30', [30, 31, 29, 30, 24]), '2026-06-30')!;
    expect(dry.score).toBe(0);
    expect(dry.years).toBe(4);
    // Een 0 met de rang erbij: droger dan alle vier eerdere jaren.
    expect(dry.worseThan).toBe(4);
    expect(judge(drought, years('2026-06-30', [30, 31, 29, 30, 29.5]), '2026-06-30')!.worseThan).toBe(3);
    // Met te weinig jaren wordt er geen oordeel gegeven.
    expect(judge(drought, years('2026-06-30', [30, 24]), '2026-06-30')).toBeNull();
  });

  it('telt alleen volledige jaren', () => {
    expect(yearlyValues(years('2026-06-30', [1, 2, 3]), '2026-06-30', 'mean')).toEqual([3, 2, 1]);
    expect(yearlyValues([{ observed_at: '2026-06-01', value: 1 }], '2026-06-30', 'mean')).toEqual([]);
  });

  it('weegt de beschikbare thema’s en meldt wat ontbreekt', () => {
    const result = health({ ammonia: years('2026-06-30', [3, 4.5]) }, '2026-06-30');
    expect(result.score).toBeCloseTo(57.5);
    expect(result.previous).toBe(70);
    expect(result.trend).toBe('down');
    expect(result.missing).toEqual(['water', 'soil', 'climate']);
    expect(health({}, '2026-06-30').score).toBeNull();
  });

  it('laat een slecht thema niet wegvallen in het gemiddelde', () => {
    const steady = years('2026-06-30', [30, 31, 29, 30, 30]);
    const rest = { soilMoisture: steady, groundwater: years('2026-06-30', [1, 1, 1, 1, 1]), droughtDeficit: years('2026-06-30', [100, 100, 100, 100, 100]) };
    // Ammoniak 3× het advies → 22,5; gewogen (22,5·35 + 100·65) / 100 = 72,9 → begrensd tot 69.
    const one = health({ ...rest, ammonia: years('2026-06-30', [9, 9]) }, '2026-06-30');
    expect(one.themes.find((t) => t.theme === 'air')!.score).toBeCloseTo(22.5);
    expect(one.score).toBe(69);
    expect(one.limited).toBe(true);
    // Lucht net boven het advies is matig, niet slecht: dan geen begrenzing.
    const fine = health({ ...rest, ammonia: years('2026-06-30', [4, 4]) }, '2026-06-30');
    expect(fine.limited).toBe(false);
    expect(fine.score).toBeGreaterThan(69);
  });
});

describe('gebieden', () => {
  it('bouwt een plek met straal en een eigen vlak op uit de verwijzing', async () => {
    const spot = await resolveArea(pointRef(52.1, 5.2, 1000), 'Hier');
    expect(spot.name).toBe('Hier');
    expect(spot.kind).toBe('point');
    expect(spot.ha).toBeGreaterThan(300);
    expect(spot.ha).toBeLessThan(320);
    expect(spot.centre).toEqual({ lat: 52.1, lon: 5.2 });
    const drawn = await resolveArea(drawnRef([[5, 52], [5.02, 52], [5.02, 52.02]]));
    expect(drawn.kind).toBe('drawn');
    expect(drawn.polygons[0][0]).toHaveLength(4);
    expect(areaPath('n2000~De Wieden')).toBe('/gebieden/n2000~De%20Wieden');
    expect(circle(52, 5, 500)[0]).toHaveLength(33);
  });

  it('weigert onzin in de verwijzing', async () => {
    for (const ref of ['punt~999,5,100', 'punt~52,5,999999', 'vorm~52,5_52,6', 'n2000~Bestaat niet', 'iets']) {
      await expect(resolveArea(ref)).rejects.toBeInstanceOf(UnknownArea);
    }
  });

  it('vereenvoudigt grenzen en leest zoekresultaten', () => {
    const square = [[5, 52], [5.01, 52], [5.01, 52.01], [5, 52.01], [5, 52]];
    expect(toPolygons([{ type: 'MultiPolygon', coordinates: [[square], [[[1, 1], [1, 1], [1, 1], [1, 1]]]] }])).toHaveLength(1);
    expect(parsePlaces({ response: { docs: [{ weergavenaam: 'Boxtel', type: 'woonplaats', centroide_ll: 'POINT(5.3 51.58)' }, {}] } }))
      .toEqual([{ name: 'Boxtel', type: 'woonplaats', rank: 3, lon: 5.3, lat: 51.58 }]);
    expect(matchAreas('veluwe')[0].name).toBe('Veluwe');
    expect(matchAreas('v')).toEqual([]);
  });
});

describe('bronnen lezen', () => {
  it('leest weer en berekent het neerslagtekort', () => {
    const series = parseArchive({ daily: {
      time: ['2026-04-01', '2026-04-02'], temperature_2m_mean: [10, null], precipitation_sum: [0, 5], et0_fao_evapotranspiration: [3, 2],
      soil_temperature_0_to_7cm_mean: [9, 9], soil_moisture_0_to_7cm_mean: [0.25, 0.3],
    } });
    expect(series.find((s) => s.variable === 'temperature')!.points).toHaveLength(1);
    expect(series.find((s) => s.variable === 'soilMoisture')!.points[0].value).toBe(25);
    expect(droughtDeficit(['2026-03-31', '2026-04-01', '2026-04-02'], [0, 0, 5], [3, 3, 2]).map((p) => p.value)).toEqual([0, 3, 0]);
  });

  it('leest de extra weerreeksen en berekent neerslagoverschot en brandrisico', () => {
    const series = parseArchive({ daily: {
      time: ['2026-07-01', '2026-07-02'], temperature_2m_mean: [20, 22], precipitation_sum: [0, 12], et0_fao_evapotranspiration: [4, 1],
      soil_temperature_0_to_7cm_mean: [18, 19], soil_moisture_0_to_7cm_mean: [0.2, 0.3], soil_moisture_28_to_100cm_mean: [0.25, null],
      temperature_2m_max: [27, 24], relative_humidity_2m_min: [35, 70], relative_humidity_2m_mean: [55, 85], wind_speed_10m_max: [20, 15],
    } });
    const get = (id: string) => series.find((s) => s.variable === id)!.points;
    expect(get('waterBalance').map((p) => p.value)).toEqual([-4, 11]);
    expect(get('deepSoilMoisture')).toEqual([{ observed_at: '2026-07-01', value: 25 }]);
    expect(get('maxTemperature')[0].value).toBe(27);
    expect(get('humidity')[1].value).toBe(85);
    expect(get('wind')[0].value).toBe(20);
    expect(get('evaporation')[0].value).toBe(4);
    // Na een droge, warme dag hoger brandrisico dan na een natte dag.
    const fire = get('fireRisk');
    expect(fire).toHaveLength(2);
    expect(fire[0].value).toBeGreaterThan(fire[1].value);
    // Zonder de extra velden (oud antwoord) gaat er niets mis: die reeksen zijn dan leeg.
    const old = parseArchive({ daily: { time: ['2026-07-01'], temperature_2m_mean: [20], precipitation_sum: [0], et0_fao_evapotranspiration: [4],
      soil_temperature_0_to_7cm_mean: [18], soil_moisture_0_to_7cm_mean: [0.2] } });
    expect(old.find((s) => s.variable === 'fireRisk')!.points).toEqual([]);
  });

  it('maakt van uren alleen dagen met genoeg metingen', () => {
    const times = Array.from({ length: 30 }, (_, i) => `2026-01-0${i < 24 ? 1 : 2}T00:00`);
    expect(dailyMean(times, times.map(() => 2))).toEqual([{ observed_at: '2026-01-01', value: 2 }]);
  });

  it('leest GBIF', () => {
    const result = { count: 3, results: [], facets: [
      { field: 'MONTH', counts: [{ name: '2', count: 3 }] }, { field: 'SPECIES_KEY', counts: [{ name: '1', count: 2 }, { name: '2', count: 1 }] },
    ] };
    expect(yearMonths(2026, result, '2026-03').map((p) => p.value)).toEqual([0, 3, 0]);
    // Wat gehouden of gekweekt is gaat eraf.
    const tame = { count: 1, results: [], facets: [{ field: 'MONTH', counts: [{ name: '2', count: 1 }] }] };
    expect(yearMonths(2026, result, '2026-03', tame).map((p) => p.value)).toEqual([0, 2, 0]);
    // Nieuwste jaar eerst in de rij; het lopende jaar kort bewaard, vorig jaar een week, oudere twee maanden.
    expect(yearsNewestFirst('2026-12-12').slice(0, 3)).toEqual([2026, 2025, 2024]);
    expect(yearsNewestFirst('2026-12-12').at(-1)).toBe(2016);
    expect([2026, 2025, 2020].map((y) => yearTtl(y, 2026) / 3_600_000)).toEqual([6, 7 * 24, 60 * 24]);
    expect(withoutTame([{ name: '1', count: 2 }, { name: '2', count: 5 }], [{ name: '1', count: 2 }, { name: '2', count: 1 }])).toEqual([{ name: '2', count: 4 }]);
    expect(groupOf({ kingdom: 'Fungi', class: 'Lecanoromycetes' })).toBe('mosses');
    expect(groupOf({ kingdom: 'Plantae', phylum: 'Bryophyta' })).toBe('mosses');
    expect(parseRecords([{ speciesKey: 1, species: 'X', eventDate: '2026-01-02', decimalLatitude: 1, decimalLongitude: 2, degreeOfEstablishment: 'cultivated' }])).toHaveLength(0);
    expect([groupOf({ class: 'Aves' }), groupOf({ kingdom: 'Fungi' }), groupOf({})]).toEqual(['birds', 'fungi', 'other']);
    expect(dutchName([{ language: 'nld', vernacularName: 'ree' }, { language: 'eng', vernacularName: 'roe' }, { language: 'nld', vernacularName: 'Ree' }])).toBe('Ree');
    expect(parseRecords([{ speciesKey: 1, species: 'X', eventDate: '2026-01-02T10:00', decimalLatitude: 1, decimalLongitude: 2 }, {}])).toHaveLength(1);
    const query = geometryQuery({ polygons: [circle(52, 5, 1000), circle(52.1, 5, 1000)] });
    expect(query.match(/geometry=/g)).toHaveLength(2);
    expect(query.length).toBeLessThan(6000);
  });

  it('koppelt putten aan reeksen en leest de BRO-reeks als diepte onder maaiveld', () => {
    const wells = joinWells(
      [{ properties: { bro_id: 'GMW1', ground_level_position: 10 }, geometry: { coordinates: [5, 52] } }],
      [{ properties: { gm_gmw_monitoringtube_pk: 7, gmw_bro_id: 'GMW1' } }],
      [{ properties: { gm_gmw_monitoringtube_fk: 7, bro_id: 'GLD1', research_first_date: '2018-01-01', research_last_date: '2026-01-01' } }],
    );
    expect(wells).toEqual([{ id: 'GMW1', gld: 'GLD1', ground: 10, lon: 5, lat: 52, first: '2018-01-01', last: '2026-01-01', km: 0, source: 'bro' }]);
    const old = { ...wells[0], id: 'oud', first: '1990-01-01', last: '2000-01-01' };
    expect(rankWells([old, wells[0]], '2026-06-01')[0].id).toBe('GMW1');
    const csv = 'Tijdstip,Voorlopige Waarde [m],Beoordeelde Waarde [m]\n1767225600000,8.5,\n1767229200000,,8.7\n1767312000000,,';
    expect(parseSeriesCsv(csv, 10, '2016-01-01')).toEqual([{ observed_at: '2026-01-01', value: 1.4 }]);
  });

  it('rekent SoilGrids-waarden om, per diepte', () => {
    const profile = parseSoil({ properties: { layers: [
      { name: 'phh2o', unit_measure: { d_factor: 10 }, depths: [{ label: '0-5cm', values: { mean: 54 } }, { label: '30-60cm', values: { mean: 61 } }] },
      { name: 'clay', unit_measure: { d_factor: 10 }, depths: [{ label: '0-5cm', values: { mean: 125 } }] },
      { name: 'bdod', unit_measure: { d_factor: 100 }, depths: [{ label: '0-5cm', values: { mean: 118 } }] },
      { name: 'cfvo', unit_measure: { d_factor: 10 }, depths: [{ label: '5-15cm', values: { mean: null } }] },
    ] } });
    expect(profile.layers.map((l) => [l.top, l.bottom])).toEqual([[0, 5], [30, 60]]);
    expect(profile.layers[0]).toMatchObject({ ph: 5.4, clay: 12.5, density: 1.18, soc: null, gravel: null });
    expect(profile.layers[1].ph).toBe(6.1);
    expect(parseSoil({}).layers).toEqual([]);
  });
});

describe('export', () => {
  it('schrijft CSV met decimale komma, aanhalingstekens en zonder formules', () => {
    expect(toCsv([['a', 'b;c', null], [1.5, '=SOM(A1)', 'x "y"']], 'nl-NL')).toBe(['a;"b;c";', `1,5;'=SOM(A1);"x ""y"""`].join('\r\n'));
    expect(toCsv([[1.5]], 'en-GB')).toBe('1.5');
    expect(fileName('Voorspelling Groote Peel & Ré', 'csv')).toBe('symbios-voorspelling-groote-peel-re.csv');
  });
});

describe('CSV-upload en grenzen', () => {
  it('leest datums en getallen in Nederlandse en internationale schrijfwijze', () => {
    expect([parseDate('2026-02-28'), parseDate('28-2-2026'), parseDate('2026-02-30'), parseDate('gisteren')]).toEqual(['2026-02-28', '2026-02-28', null, null]);
    expect([parseNumber('6,4'), parseNumber('-1.5'), parseNumber('1.000,5'), parseNumber('')]).toEqual([6.4, -1.5, null, null]);
    expect(splitCsv('a,b\n"x,y","z ""q"""')).toEqual([['a', 'b'], ['x,y', 'z "q"']]);
  });

  it('controleert per regel en middelt meerdere metingen op een dag', () => {
    const result = readMeasurements('\uFEFFdatum;waarde\n2026-01-01;4\n2026-01-01;6\n2099-01-01;1\nx;1\n2026-01-02\n', '2026-06-01');
    expect(result.points).toEqual([{ observed_at: '2026-01-01', value: 5 }]);
    expect(result.errors.map((e) => [e.line, e.reason])).toEqual([[4, 'future'], [5, 'date'], [6, 'columns']]);
    expect(result.skipped).toBe(3);
  });

  it('toetst een grens op de afgelopen week met metingen, en alleen als die actueel is', () => {
    const points = [{ observed_at: '2026-02-20', value: 100 }, { observed_at: '2026-03-01', value: 2 }, { observed_at: '2026-03-02', value: 4 }];
    expect(recentValue(points, 'mean', '2026-03-05')).toEqual({ value: 3, until: '2026-03-02', fresh: true });
    expect(recentValue(points, 'sum', '2026-03-05')!.value).toBe(6);
    // Drie weken later: dezelfde waarde, maar niet meer actueel.
    expect(recentValue(points, 'mean', '2026-03-23')!.fresh).toBe(false);
    expect(recentValue([], 'mean', '2026-03-05')).toBeNull();
    expect([breached(3, 'above', 2), breached(3, 'below', 2)]).toEqual([true, false]);
  });
});

describe('dichtbij genoeg', () => {
  // Vierkant van ±2,2 × 2,2 km rond 52,0 / 5,0.
  const square: Polygon[] = [[[[5, 52], [5.032, 52], [5.032, 52.02], [5, 52.02], [5, 52]]]];

  it('meet de afstand tot de rand van een gebied', () => {
    expect(distanceToArea(square, 52.01, 5.01)).toBe(0);
    // 0,01° noordelijker dan de rand is ±1,1 km.
    expect(distanceToArea(square, 52.03, 5.01)).toBeCloseTo(1.1, 1);
    expect(distanceToArea(square, 52.01, 5.032 + 0.0147)).toBeCloseTo(1, 1);
  });

  it('neemt meer modelpunten in grote gebieden, op verschillende cellen', () => {
    expect(samplePoints(square, { lat: 52.01, lon: 5.016 }, 480)).toHaveLength(1);
    const big: Polygon[] = [[[[5, 52], [5.6, 52], [5.6, 52.4], [5, 52.4], [5, 52]]]];
    const points = samplePoints(big, { lat: 52.2, lon: 5.3 }, 160_000);
    expect(points).toHaveLength(4);
    expect(points[0]).toEqual({ lat: 52.2, lon: 5.3 });
    expect(new Set(points.map((p) => `${Math.round(p.lat * 10)}:${Math.round(p.lon * 10)}`)).size).toBe(4);
  });

  it('telt een peilbuis tot 500 m buiten het gebied en een modelcel tot één cel ervan af', () => {
    expect(closeEnough({ kind: 'station', km: 0.4 }, null)).toBe(true);
    expect(closeEnough({ kind: 'station', km: 2.1 }, null)).toBe(false);
    expect(closeEnough({ kind: 'grid', km: 6 }, 9000)).toBe(true);
    expect(closeEnough({ kind: 'grid', km: 12 }, 9000)).toBe(false);
    expect(closeEnough({ kind: 'grid', km: null }, 9000)).toBe(true);
    expect(closeEnough(undefined, null)).toBe(true);
  });

  it('laat een te verre bron buiten de score en meldt dat', () => {
    const steady = years('2026-06-30', [1, 1, 1, 1, 1]);
    const result = health({ groundwater: steady, soilMoisture: steady }, '2026-06-30', { far: { groundwater: 2.1 } });
    expect(result.indicators.map((i) => i.id)).toEqual(['soilMoisture']);
    expect(result.far).toEqual([{ variable: 'groundwater', km: 2.1 }]);
    expect(result.missing).toContain('water');
    expect(result.indicators[0].until).toBe('2026-06-30');
  });

  it('leest de gebruikte modelcellen en middelt meerdere punten', () => {
    const area = { polygons: square } as Parameters<typeof placementOf>[0];
    expect(placementOf(area, [{ latitude: 52.01, longitude: 5.01 }, { latitude: 52.03, longitude: 5.01 }])).toEqual({ kind: 'grid', km: 1.11, points: 2 });
    expect(placementOf(area, [{}]).km).toBeNull();
    const a = [makeSeries('temperature', [{ observed_at: '2026-01-01', value: 2 }, { observed_at: '2026-01-02', value: 4 }])];
    const b = [makeSeries('temperature', [{ observed_at: '2026-01-01', value: 4 }])];
    expect(averageSeries([a, b])[0].points).toEqual([{ observed_at: '2026-01-01', value: 3 }, { observed_at: '2026-01-02', value: 4 }]);
  });

  it('vult de laatste dagen van het archief aan uit de verwachting', () => {
    const daily = {
      time: ['2026-11-25', '2026-11-26', '2026-11-27'],
      temperature_2m_mean: [5, null, null], precipitation_sum: [1, null, null], et0_fao_evapotranspiration: [0.5, null, null],
      soil_temperature_0_to_7cm_mean: [6, null, null], soil_moisture_0_to_7cm_mean: [0.3, null, null],
    };
    const recent = {
      time: ['2026-11-25', '2026-11-26', '2026-11-27'],
      temperature_2m_mean: [9, 7, 8], precipitation_sum: [0, 2, 3], et0_fao_evapotranspiration: [0.4, 0.3, 0.2],
    };
    expect(fillRecent(daily, recent)).toBe('2026-11-26');
    // Het archief blijft leidend; alleen de ontbrekende dagen komen uit de verwachting, bodem blijft leeg.
    expect(daily.temperature_2m_mean).toEqual([5, 7, 8]);
    expect(daily.soil_moisture_0_to_7cm_mean).toEqual([0.3, null, null]);
    expect(fillRecent(daily, undefined)).toBeNull();
  });

  it('vraagt het archief in drie stukken (hele jaren, dit jaar, recent), zonder gaten of dubbele dagen', () => {
    const parts = archiveParts('2026-12-05');
    expect(parts).toHaveLength(3);
    expect(parts[0]).toEqual({ from: '2016-01-01', to: '2025-12-31', frozen: true });
    // Definitief tot het eind van de maand vóór die van 92 dagen terug (4 september → 31 augustus).
    expect(parts.at(-2)).toEqual({ from: '2026-01-01', to: '2026-08-31', frozen: true });
    expect(parts.at(-1)).toEqual({ from: '2026-09-01', to: '2026-12-04', frozen: false });
    for (let i = 1; i < parts.length; i++) expect(parts[i].from).toBe(addDays(parts[i - 1].to, 1));
    // Begin januari is het vorige jaar nog niet definitief.
    expect(archiveParts('2027-01-10').at(-1)).toEqual({ from: '2026-10-01', to: '2027-01-09', frozen: false });
    // Begin april is het hele vorige jaar definitief: dat is dan het middelste stuk.
    expect(archiveParts('2027-04-05').slice(1)).toEqual([
      { from: '2026-01-01', to: '2026-12-31', frozen: true }, { from: '2027-01-01', to: '2027-04-04', frozen: false },
    ]);
  });

  it('vorst en zon: eigen velden, aangevuld uit de verwachting, zon in uren', () => {
    const fields = ['temperature_2m_min', 'sunshine_duration'];
    const daily = { time: ['2026-12-01', '2026-12-02'], temperature_2m_min: [-1.5, null], sunshine_duration: [7200, null] };
    const recent = { time: ['2026-12-02', '2026-12-03'], temperature_2m_min: [0.4, -2], sunshine_duration: [0, 3600] };
    expect(fillRecent(daily, recent, fields)).toBe('2026-12-02');
    appendOutlook(daily, recent, '2026-12-03', fields, fields);
    expect(daily.temperature_2m_min).toEqual([-1.5, 0.4, -2]);
    const [min, sun] = parseClimate({ daily });
    expect(min.variable).toBe('minTemperature');
    expect(sun.points.map((p) => p.value)).toEqual([2, 0, 1]);
    expect(sun.unit).toBe('uur');
  });

  it('zet de stukken per punt achter elkaar, ook als een veld in een stuk ontbreekt', () => {
    const part = (time: string[], t: number[], extra = {}) => [{ latitude: 52.3, daily: { time, temperature_2m_mean: t, ...extra } }];
    const [joined] = joinDaily([
      part(['2025-12-30', '2025-12-31'], [1, 2]),
      part(['2026-01-01'], [3], { precipitation_sum: [4] }),
    ]);
    expect(joined.latitude).toBe(52.3);
    expect(joined.daily.time).toEqual(['2025-12-30', '2025-12-31', '2026-01-01']);
    expect(joined.daily.temperature_2m_mean).toEqual([1, 2, 3]);
    expect(joined.daily.precipitation_sum).toEqual([null, null, 4]);
  });
});

describe('score per dag, week, maand of jaar', () => {
  const indicator = (id: string) => INDICATORS.find((i) => i.id === id)!;

  it('gaat naar dezelfde kalenderdag in eerdere jaren', () => {
    expect(addYears('2026-11-29', -3)).toBe('2023-11-29');
    expect(addYears('2024-02-29', -1)).toBe('2023-02-28');
  });

  it('vergelijkt een week met dezelfde week in eerdere jaren', () => {
    // Elke dag de waarde van het jaar: 2022 t/m 2026 = 30, 31, 29, 30, 24.
    const points = years('2026-06-30', [30, 31, 29, 30, 24]);
    expect(samePeriodValues(points, '2026-06-30', 'week', 'mean')).toEqual([24, 30, 29, 31, 30]);
    const dry = judge(indicator('soilMoisture'), points, '2026-06-30', 'week')!;
    expect(dry.score).toBe(0);
    expect(dry.years).toBe(4);
    // Een week met maar drie meetdagen telt niet.
    expect(samePeriodValues(points.filter((p) => p.observed_at <= '2026-06-26' || p.observed_at > '2026-06-29'), '2026-06-30', 'week', 'mean')).toEqual([]);
  });

  it('toetst een dag lucht aan de WHO-daggrens, en ammoniak altijd aan het kritische niveau op jaarbasis', () => {
    const no2 = judge(indicator('nitrogenDioxide'), years('2026-06-30', [30, 30]), '2026-06-30', 'day')!;
    expect(no2.reference).toBe(25);
    expect(no2.score).toBeCloseTo(65); // 30 / 25 = 1,2 × advies → 70 − 0,2 × 25
    expect(judge(indicator('nitrogenDioxide'), years('2026-06-30', [30, 30]), '2026-06-30', 'year')!.reference).toBe(10);
    // Ammoniak schaadt door ophoping: ook voor een dag geldt 3 µg/m³.
    const nh3 = judge(indicator('ammonia'), years('2026-06-30', [3, 3, 3, 3, 3]), '2026-06-30', 'day')!;
    expect(nh3.method).toBe('norm');
    expect(nh3.reference).toBe(3);
    expect(nh3.score).toBe(70);
  });

  it('schaalt de grens van NO₂ en fijnstof naar de lengte van het venster, zodat dag en jaar niet botsen', () => {
    const at = (id: string) => (['day', 'week', 'month', 'year'] as const).map((w) => referenceFor(indicator(id), w).max);
    expect(at('nitrogenDioxide')).toEqual([25, 18.5, 14.7, 10]);
    expect(at('pm25')).toEqual([15, 10.4, 8, 5]);
    expect(at('ammonia')).toEqual([3, 3, 3, 3]);
    // Hetzelfde niveau scoort over een kort venster dus milder dan over een jaar, maar steeds in dezelfde volgorde.
    const scores = (['day', 'week', 'month', 'year'] as const).map((w) => judge(indicator('nitrogenDioxide'), years('2026-06-30', [16, 16]), '2026-06-30', w)!.score);
    expect([...scores].sort((a, b) => b - a)).toEqual(scores);
  });

  it('telt het neerslagtekort alleen in het groeiseizoen, behalve over een jaar', () => {
    // In december staat het tekort op 0, net als in alle eerdere jaren: dat zegt niets.
    const winter = years('2026-12-02', [0, 0, 0, 0, 0]);
    expect(judge(indicator('droughtDeficit'), winter, '2026-12-02', 'week')).toBeNull();
    const result = health({ droughtDeficit: winter }, '2026-12-02', { window: 'month' });
    expect(result.offSeason).toEqual(['droughtDeficit']);
    expect(result.short).toEqual([]);
    expect(result.missing).toContain('climate');
    expect(judge(indicator('droughtDeficit'), winter, '2026-12-02', 'year')).not.toBeNull();
  });

  it('rekent met een kleinste spreiding, zodat een paar millimeter tekort in april geen 0 geeft', () => {
    // Begin april: eerdere jaren 2, 0, 3 en 1 mm, nu 8 mm. Zonder ondergrens zou dat vier standaardafwijkingen zijn.
    const april = judge(indicator('droughtDeficit'), years('2026-04-10', [2, 0, 3, 1, 8]), '2026-04-10', 'day')!;
    expect(april.score).toBeGreaterThan(90);
    // Een echt grote afwijking blijft slecht: 80 mm tegen gewoonlijk 1,5.
    expect(judge(indicator('droughtDeficit'), years('2026-04-10', [2, 0, 3, 1, 80]), '2026-04-10', 'day')!.score).toBe(0);
  });

  it('vergelijkt voor de trend alleen maatstaven die er een jaar eerder ook waren', () => {
    // Lucht heeft een vorig jaar; bodemvocht heeft net genoeg jaren voor een oordeel, maar geen vorig oordeel.
    const result = health({ ammonia: years('2026-06-30', [3, 4.5]), soilMoisture: years('2026-06-30', [30, 31, 29, 24]) }, '2026-06-30');
    expect(result.indicators.map((i) => i.id).sort()).toEqual(['ammonia', 'soilMoisture']);
    expect(result.comparable).toBeCloseTo(57.5);
    expect(result.previous).toBe(70);
    expect(result.change).toBeCloseTo(-12.5);
    expect(result.trend).toBe('down');
  });

  it('telt een met de hand gemeten peilbuis met vier meetmaanden per jaar, en negeert verdachte metingen', () => {
    const quarterly = ['2026-01-15', '2026-04-15', '2026-07-15', '2026-10-15'].map((observed_at) => ({ observed_at, value: 1 }));
    expect(covered(quarterly, 'year', true)).toBe(true);
    expect(covered(quarterly, 'year')).toBe(false);
    // Een verdachte meting van gisteren maakt een oude reeks niet actueel.
    const old = [...years('2026-06-10', [1]), { observed_at: '2026-06-29', value: 9, status: 'suspect' as const }];
    expect(isStale(old, '2026-06-30', 'week')).toBe(true);
  });

  it('laat een bron weg die te ver achterloopt voor de gekozen periode', () => {
    const old = years('2026-06-10', [1, 1, 1, 1, 1]);
    expect(isStale(old, '2026-06-30', 'week')).toBe(true);
    // Ook voor een jaar: de nieuwste meting moet hoogstens een week oud zijn.
    expect(isStale(old, '2026-06-30', 'year')).toBe(true);
    expect(isStale(years('2026-06-24', [1]), '2026-06-30', 'year')).toBe(false);
    expect(isStale(years('2026-06-28', [1]), '2026-06-30', 'day')).toBe(true);
    expect(isStale(years('2026-06-29', [1]), '2026-06-30', 'day')).toBe(false);
    const week = health({ soilMoisture: old }, '2026-06-30', { window: 'week' });
    expect(week.indicators).toEqual([]);
    expect(week.stale).toEqual([{ variable: 'soilMoisture', until: '2026-06-10' }]);
    expect(week.short).toEqual([]);
    // Recent gemeten, maar pas twee jaar lang: te weinig om te vergelijken, en dat wordt gemeld.
    expect(health({ groundwater: years('2026-06-30', [1, 1]) }, '2026-06-30', { window: 'week' }).short).toEqual(['groundwater']);
    expect(health({ soilMoisture: old }, '2026-06-30', { window: 'year' }).indicators).toEqual([]);
    expect(health({ groundwater: years('2026-06-25', [1, 1, 1, 1, 1]) }, '2026-06-30', { window: 'year' }).indicators[0].until).toBe('2026-06-25');
    // Grondwater verandert traag: een meting tot drie maanden oud telt nog, met de datum erbij.
    const april = health({ groundwater: years('2026-04-15', [1, 1, 1, 1, 1]) }, '2026-06-30', { window: 'week' });
    expect(april.indicators[0].until).toBe('2026-04-15');
    expect(health({ groundwater: years('2026-03-15', [1, 1, 1, 1, 1]) }, '2026-06-30', { window: 'week' }).stale).toHaveLength(1);
  });
});

describe('omgevingskaart', () => {
  it('legt een raster van 5 × 5 punten over het gebied en 20 km eromheen', () => {
    const grid = gridAround({ bbox: [[52, 5], [52.02, 5.032]] });
    expect(grid.points).toHaveLength(25);
    const lats = grid.points.map((p) => p.lat);
    // 20 km ≈ 0,18° breedte aan beide kanten; de buitenste middelpunten liggen een halve cel naar binnen.
    expect(Math.max(...lats) - Math.min(...lats)).toBeCloseTo(0.8 * (0.02 + 2 * 20 / 111), 2);
    expect(grid.points[0].lat).toBeGreaterThan(grid.points[24].lat); // eerst noord
    expect(grid.step.km).toBeGreaterThan(8);
  });

  it('leest nu-waarden, telt neerslag over 24 uur op en zet bodemvocht om naar procent', () => {
    const hourly = { time: Array.from({ length: 26 }, (_, h) => `2026-11-30T${String(h % 24).padStart(2, '0')}:00`), precipitation: Array.from({ length: 26 }, () => 1) };
    hourly.time = Array.from({ length: 26 }, (_, h) => new Date(Date.UTC(2026, 10, 29, 12 + h)).toISOString().slice(0, 16));
    const point = { current: { time: '2026-11-30T13:30', temperature_2m: 7.5, soil_moisture_0_to_1cm: 0.267, wind_direction_10m: 203 }, hourly };
    const now = parseNow([point, { current: { time: '2026-11-30T13:30' } }], 'weather');
    expect(now.values.temperature).toEqual([7.5, null]);
    expect(now.values.soilMoisture![0]).toBeCloseTo(26.7);
    expect(now.values.precipitation![0]).toBe(24); // 26 uren, waarvan 25 tot nu: de laatste 24
    expect(now.directions[0]).toBe(203);
    expect(now.time).toBe('2026-11-30T13:30');
  });

  it('middelt luchtwaarden over een dag en zoekt de dag in weerdagwaarden', () => {
    const times = Array.from({ length: 24 }, (_, h) => `2026-11-20T${String(h).padStart(2, '0')}:00`);
    const air = parseDay([{ hourly: { time: times, ammonia: times.map(() => 4), nitrogen_dioxide: times.map(() => 10), pm2_5: times.map(() => 6) } }], 'air', '2026-11-20');
    expect(air.values.ammonia).toEqual([4]);
    const weather = parseDay([{ daily: { time: ['2026-11-20'], temperature_2m_mean: [5.2], soil_moisture_0_to_7cm_mean: [0.314], wind_direction_10m_dominant: [357] } }], 'weather', '2026-11-20');
    expect(weather.values.temperature).toEqual([5.2]);
    expect(weather.values.soilMoisture![0]).toBeCloseTo(31.4);
    expect(weather.directions).toEqual([357]);
    expect(parseDay([{ daily: { time: [] } }], 'weather', '2026-11-20').values.temperature).toEqual([null]);
  });

  it('maakt bij inzoomen een fijner raster over de uitsnede, maar niet fijner dan het model', () => {
    // ±11 × 11 km zichtbaar.
    const view: [[number, number], [number, number]] = [[51.5, 5.2], [51.6, 5.36]];
    const fine = gridForView(view, 2);
    expect(fine.points).toHaveLength(25); // 5 × 5 cellen van ±2,2 km
    expect(fine.step.km).toBeCloseTo(2.2, 1);
    expect(gridForView(view, 10).points).toHaveLength(4); // CAMS: niet fijner dan nodig
    // Bijna dezelfde uitsnede geeft hetzelfde raster (en dus dezelfde bewaarde aanvraag).
    expect(gridForView([[51.5004, 5.2003], [51.5996, 5.3598]], 2)).toEqual(fine);
    expect(gridForView([[50, 3], [54, 8]], 2).points).toHaveLength(36);
  });

  it('kleurt van licht naar donker binnen één tint', () => {
    expect(rampColor('blue', 0)).toBe('#e3eef9');
    expect(rampColor('blue', 1)).toBe('#0d4a8f');
    expect(rampColor('blue', 2)).toBe('#0d4a8f');
  });
});

describe('zelfde periode in eerdere jaren', () => {
  it('zet dezelfde week van elk jaar naast elkaar, met het verschil met nu', () => {
    const points = years('2026-06-30', [30, 31, 29, 30, 24]);
    const rows = samePeriodEarlier(points, '2026-06-30', 7, 'mean', points[0].observed_at);
    expect(rows.map((r) => [r.back, r.from, r.to, r.value, r.days])).toEqual([
      [0, '2026-06-24', '2026-06-30', 24, 7],
      [1, '2025-06-24', '2025-06-30', 30, 7],
      [2, '2024-06-24', '2024-06-30', 29, 7],
      [3, '2023-06-24', '2023-06-30', 31, 7],
      [4, '2022-06-24', '2022-06-30', 30, 7],
    ]);
    expect(rows.map((r) => r.diff)).toEqual([null, -6, -5, -7, -6]);
  });

  it('telt sommen op, meldt ontbrekende dagen en gaat netjes om met 29 februari', () => {
    const rain = [{ observed_at: '2024-02-28', value: 2 }, { observed_at: '2024-02-29', value: 3 }, { observed_at: '2025-02-28', value: 4 }];
    const rows = samePeriodEarlier(rain, '2025-02-28', 2, 'sum', '2024-01-01');
    expect(rows.map((r) => [r.from, r.to, r.value, r.days])).toEqual([['2025-02-27', '2025-02-28', 4, 1], ['2024-02-27', '2024-02-28', 2, 1]]);
    expect(samePeriodEarlier(rain, '2024-02-29', 1, 'sum', '2024-01-01')[0].value).toBe(3);
    expect(samePeriodEarlier([], '2026-01-01', 7, 'mean', '2026-01-01')[0].value).toBeNull();
  });
});

describe('opnieuw berekenen', () => {
  it('wist alleen de bewaarde antwoorden met de gekozen voorvoegsels', async () => {
    let loads = 0;
    const load = async () => ++loads;
    await cached('test-a:1', 60_000, load);
    await cached('test-b:1', 60_000, load);
    expect(await cached('test-a:1', 60_000, load)).toBe(1); // uit het geheugen
    await clearCacheFor(['test-a:']);
    expect(await cached('test-a:1', 60_000, load)).toBe(3); // opnieuw geladen
    expect(await cached('test-b:1', 60_000, load)).toBe(2); // ongemoeid
  });

  it('noemt de sleutels van de score-bronnen van een plek en remt tot 10 minuten', async () => {
    const area = { ref: 'punt~52.1,5.2,1000', centre: { lat: 52.1, lon: 5.2 }, ha: 314, polygons: [], bbox: [[52, 5], [52.2, 5.4]] } as unknown as Parameters<typeof scorePrefixes>[0];
    expect(scorePrefixes(area, [{ gld: 'GLD1' }])).toEqual([
      'weer4:latitude=52.10&longitude=5.20:', 'lucht3:latitude=52.10&longitude=5.20:', 'putten3:punt~52.1,5.2,1000', 'rivier1:punt~52.1,5.2,1000:',
      'openaq:punt~52.1,5.2,1000', 'branden:51.95,4.95,52.25,5.45', 'reeks:GLD1',
    ]);
    const now = Date.parse('2026-11-30T12:00:00Z');
    expect(await recalculate(area, [], now)).toBe(true);
    expect(waitFor(area.ref, now + 60_000)).toBe(RECALC_GAP_MS - 60_000);
    expect(await recalculate(area, [], now + 60_000)).toBe(false);
    expect(waitFor(area.ref, now + RECALC_GAP_MS)).toBe(0);
  });
});

describe('zoomgrenzen en kaartweergave', () => {
  it('laat niet verder inzoomen dan de resolutie van het model en niet verder uitzoomen dan 600 km', () => {
    const size = { x: 900, y: 448 };
    // Bij 52° N is een pixel op zoom 13 ±11,8 m: 448 px ≈ 5,3 km ≥ 2 cellen van 2 km; zoom 14 zou te fijn zijn.
    expect(zoomLimits(size, 52, 2).max).toBe(13);
    expect(zoomLimits(size, 52, 10).max).toBe(11);
    expect(zoomLimits(size, 52, 0.25).max).toBe(16);
    // Uitzoomen: 900 px mag hoogstens 600 km beslaan.
    const { min } = zoomLimits(size, 52, 2);
    expect(900 * (156543.03 * Math.cos((52 * Math.PI) / 180)) / 2 ** min).toBeLessThanOrEqual(600_000);
    expect(900 * (156543.03 * Math.cos((52 * Math.PI) / 180)) / 2 ** (min - 1)).toBeGreaterThan(600_000);
  });

  it('houdt breedte en lengte in een uitsnede altijd geldig', () => {
    const grid = gridForView([[80, 170], [95, 200]], 2);
    expect(Math.max(...grid.points.map((p) => p.lat))).toBeLessThan(85);
    expect(Math.max(...grid.points.map((p) => p.lon))).toBeLessThan(180);
    expect(gridForView([[52, 5], [52, 5]], 2).points.length).toBeGreaterThan(0);
  });

  it('bewaart de kaartweergave en zet nooit beide lagen uit', () => {
    // Zonder browseropslag (deze testomgeving) geldt de standaard; het bewaren test platform.test.tsx.
    mapStyle.reset();
    expect(mapStyle.get()).toEqual(DEFAULT_MAP_STYLE);
    setMapStyle({ points: true, fade: 140 });
    expect(mapStyle.get()).toEqual({ cells: true, points: true, fade: 100 });
    setMapStyle({ cells: false });
    setMapStyle({ points: false });
    expect(mapStyle.get()).toMatchObject({ cells: false, points: true });
    setMapStyle(DEFAULT_MAP_STYLE);
  });
});

describe('alleen actuele metingen', () => {
  it('noemt een meting actueel tot een week oud en slaat verdachte waarden over', () => {
    const points = [{ observed_at: '2026-11-20', value: 1 }, { observed_at: '2026-11-29', value: 9, status: 'suspect' as const }];
    expect(freshness(points, '2026-11-27')).toEqual({ latest: '2026-11-20', age: 7, fresh: true });
    expect(freshness(points, '2026-11-28')).toEqual({ latest: '2026-11-20', age: 8, fresh: false });
    expect(freshness([], '2026-11-28')).toEqual({ latest: null, age: null, fresh: false });
  });

  it('zet peilbuizen met een meting in de afgelopen week voorop', () => {
    const base = { lat: 52, lon: 5, ground: 10, gld: 'G', km: 0 };
    const wells = [
      { ...base, id: 'lang-maar-oud', first: '1990-01-01', last: '2026-10-01' },
      { ...base, id: 'actueel', first: '2015-01-01', last: '2026-11-28' },
    ];
    expect(rankWells(wells, '2026-11-30')[0].id).toBe('actueel');
  });
});

describe('afgebroken antwoorden', () => {
  // Een groot antwoord kan met 200 beginnen en daarna afbreken: dan één keer opnieuw, niet vaker.
  it('probeert een kapot antwoord één keer opnieuw', async () => {
    const broken = () => new Response('[{"latitude":52.3,"daily":{"time":["2026-', { status: 200 });
    const fetch = vi.fn().mockResolvedValueOnce(broken()).mockResolvedValueOnce(new Response('{"ok":true}', { status: 200 }));
    vi.stubGlobal('fetch', fetch);
    try {
      expect(await getJson('photon', 'https://voorbeeld.test/a')).toEqual({ ok: true });
      expect(fetch).toHaveBeenCalledTimes(2);
      fetch.mockReset().mockImplementation(async () => broken());
      const error = await getJson('photon', 'https://voorbeeld.test/b').catch((e) => e);
      expect(error).toBeInstanceOf(SourceError);
      expect(fetch).toHaveBeenCalledTimes(2);
    } finally {
      vi.unstubAllGlobals();
    }
  }, 20_000);
});

describe('wat elke maatstaf meeweegt', () => {
  it("verdeelt het themagewicht over de maatstaven en de thema's die er zijn, samen 1", () => {
    const shares = sharesOf([
      { id: 'a', theme: 'air' }, { id: 'b', theme: 'air' }, { id: 'w', theme: 'water' }, { id: 'c', theme: 'climate' },
    ]);
    // Zonder bodem: 0,35 + 0,35 + 0,15 = 0,85; lucht 0,35 / 0,85 over twee maatstaven.
    expect(shares.get('a')).toBeCloseTo(0.35 / 0.85 / 2, 10);
    expect(shares.get('w')).toBeCloseTo(0.35 / 0.85, 10);
    expect([...shares.values()].reduce((a, b) => a + b, 0)).toBeCloseTo(1, 10);
  });

  it('volgt eigen gewichten; een thema met gewicht 0 krijgt 0', () => {
    const shares = sharesOf([{ id: 'a', theme: 'air' }, { id: 'w', theme: 'water' }], { air: 0, water: 50, soil: 15, climate: 15 });
    expect(shares.get('a')).toBe(0);
    expect(shares.get('w')).toBe(1);
  });

  it('rondt af tot samen precies 100', () => {
    expect(percents([1 / 3, 1 / 3, 1 / 3])).toEqual([33.4, 33.3, 33.3]);
    expect(percents([0.35, 0.35, 0.15, 0.15], 1)).toEqual([35, 35, 15, 15]);
    const six = percents([...Array(6).fill(0.35 / 6), 0.35, 0.15, 0.15]);
    expect(six.reduce((a, b) => a + b, 0)).toBeCloseTo(100, 6);
    expect(percents([])).toEqual([]);
  });
});

describe('eigen score-instellingen', () => {
  const until = '2026-11-30';
  const flat = (value: number) => Array.from({ length: 400 }, (_, i) => ({ observed_at: addDays(until, -i), value }));

  it('rekent NO₂ en PM2,5 tegen WHO 2021, EU vanaf 2030 of EU nu', () => {
    const no2 = INDICATORS.find((i) => i.id === 'nitrogenDioxide')!;
    expect(withReference(no2).method === 'norm' && referenceFor(withReference(no2), 'year')).toEqual({ max: 10 });
    expect(referenceFor(withReference(no2, {}, 'eu2030'), 'year')).toEqual({ max: AIR_LIMITS.eu2030.nitrogenDioxide.year });
    expect(referenceFor(withReference(no2, {}, 'eu2030'), 'day')).toEqual({ max: 50 });
    // EU nu kent voor NO₂ geen 24-uursgrens: dan geldt de jaargrens voor elk venster.
    expect(referenceFor(withReference(no2, {}, 'eu'), 'day')).toEqual({ max: 40 });
    // Ammoniak blijft zoals het is.
    const nh3 = INDICATORS.find((i) => i.id === 'ammonia')!;
    expect(withReference(nh3, { ammonia: 1 }, 'eu')).toMatchObject({ reference: { max: 1 } });
    const who = health({ nitrogenDioxide: flat(15) }, until, { window: 'year' }).indicators[0];
    const eu = health({ nitrogenDioxide: flat(15) }, until, { window: 'year', air: 'eu' }).indicators[0];
    expect(who.score).toBeLessThan(70);
    expect(eu.score).toBeCloseTo(88.75, 6); // 15 / 40 van de grens: goed
    expect(eu.reference).toBe(40);
  });

  it('laat een thema met gewicht 0 niet meetellen, ook niet voor de grens bij een slecht thema', () => {
    // Lucht slecht (NO₂ 4× de WHO-grens), klimaat goed (geen brandrisico).
    const series = { nitrogenDioxide: flat(40), fireRisk: flat(0) };
    const standard = health(series, until, { window: 'year' });
    expect(standard.limited || standard.score! <= 69).toBe(true);
    const noAir = health(series, until, { window: 'year', weights: { ...THEME_WEIGHTS, air: 0 } });
    expect(noAir.score).toBe(100);
    expect(noAir.limited).toBe(false);
    // Een thema zonder gewicht dat ontbreekt, wordt niet als ontbrekend gemeld.
    expect(noAir.missing).not.toContain('air');
    expect(health({ fireRisk: flat(0) }, until, { window: 'year', weights: { ...THEME_WEIGHTS, air: 0 } }).missing).not.toContain('air');
  });

  it('meldt niets over een thema dat niet meetelt (te oud, te ver weg)', () => {
    // Water te ver weg gemeten, NO₂ te oud: met gewicht 0 voor water en lucht zegt de score daar niets over.
    const old = flat(10).map((p) => ({ ...p, observed_at: addDays(p.observed_at, -60) }));
    const series = { nitrogenDioxide: old, deepSoilMoisture: flat(30), fireRisk: flat(0) };
    const standard = health(series, until, { window: 'week', far: { deepSoilMoisture: 40 } });
    expect(standard.stale.map((s) => s.variable)).toContain('nitrogenDioxide');
    expect(standard.far.map((f) => f.variable)).toContain('deepSoilMoisture');
    const weights = { ...THEME_WEIGHTS, air: 0, water: 0 };
    const counted = health(series, until, { window: 'week', far: { deepSoilMoisture: 40 }, weights });
    expect(counted.stale).toEqual([]);
    expect(counted.far).toEqual([]);
    expect(counted.weights).toEqual(weights);
  });
});
