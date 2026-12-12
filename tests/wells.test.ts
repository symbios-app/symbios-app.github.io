import { describe, expect, it } from 'vitest';
import { combine, health, type Dated } from '../shared/score';
import { parseHubeauSeries, parseHubeauStations, parseUsgsSeries, parseUsgsWells, scoreWells, seriesKey, seriesTtl } from '../src/data/live/wells';
import type { Well } from '../src/data/types';

describe('peilbuizen buiten Nederland', () => {
  it('leest Hub\'Eau-stations en -reeksen (diepte onder maaiveld)', () => {
    const wells = parseHubeauStations([
      { code_bss: '02945X0087/P2', x: 2.7, y: 48.4, date_debut_mesure: '2014-12-08', date_fin_mesure: '2026-12-08', nb_mesures_piezo: 4384 },
      { code_bss: '02942X0009/F2', x: 2.6, y: 48.3, date_debut_mesure: '1966-04-14', date_fin_mesure: '1966-04-14', nb_mesures_piezo: 1 },
      { code_bss: 'zonder-plek', date_debut_mesure: '2014-12-08', date_fin_mesure: '2026-12-08', nb_mesures_piezo: 9 },
    ]);
    expect(wells).toEqual([{ id: '02945X0087/P2', gld: '02945X0087/P2', lat: 48.4, lon: 2.7, km: 0, source: 'hubeau', first: '2014-12-08', last: '2026-12-08' }]);
    expect(parseHubeauSeries([
      { date_mesure: '2015-12-31', profondeur_nappe: 50, qualification: 'Correcte' },
      { date_mesure: '2026-11-25', profondeur_nappe: 53.05, qualification: 'Correcte' },
      { date_mesure: '2026-11-26', profondeur_nappe: 99, qualification: 'Incorrecte' },
      { date_mesure: '2026-11-26', profondeur_nappe: 53.02, qualification: 'Correcte' },
      { date_mesure: '2026-11-27', profondeur_nappe: null },
    ], '2016-01-01')).toEqual([{ observed_at: '2026-11-25', value: 53.05 }, { observed_at: '2026-11-26', value: 53.02 }]);
  });

  it('leest USGS-tijdreeksen en rekent voet om naar meter', () => {
    const point = (id: string, site: string, end: string) => ({
      properties: { id, monitoring_location_id: site, begin: '2001-07-11T04:00:00+00:00', end }, geometry: { type: 'Point', coordinates: [-75.67, 38.85] },
    });
    const wells = parseUsgsWells([point('a', 'USGS-385041075395602', '2020-01-01T00:00:00Z'), point('b', 'USGS-385041075395602', '2026-12-10T05:00:00+00:00'), { properties: { id: 'c' } }]);
    expect(wells).toEqual([{ id: '385041075395602', gld: 'b', lat: 38.85, lon: -75.67, km: 0, source: 'usgs', first: '2001-07-11', last: '2026-12-10' }]);
    expect(parseUsgsSeries([
      { properties: { time: '2026-11-25', value: '16.85' } },
      { properties: { time: '2026-11-26', value: '' } },
      { properties: { time: '2026-11-27', value: '10' } },
    ], '2016-01-01')).toEqual([{ observed_at: '2026-11-25', value: 5.136 }, { observed_at: '2026-11-27', value: 3.048 }]);
  });

  it('houdt de reekssleutel van de BRO en geeft andere bronnen een eigen sleutel', () => {
    expect(seriesKey({ gld: 'GLD1' })).toBe('reeks:GLD1');
    expect(seriesKey({ gld: 'GLD1', source: 'bro' })).toBe('reeks:GLD1');
    expect(seriesKey({ gld: '02945X0087/P2', source: 'hubeau' })).toBe('reeks:hubeau:02945X0087/P2');
  });

  it('bewaart de reeks van een put die al een tijd niets meldt langer', () => {
    const day = 24 * 3_600_000;
    expect(seriesTtl('2026-12-08', '2026-12-12')).toBe(day);
    expect(seriesTtl('2026-12-05', '2026-12-12')).toBe(day);
    expect(seriesTtl('2026-09-30', '2026-12-12')).toBe(30 * day);
  });

  it('laat voor de score hoogstens vijf putten tot 500 m buiten het gebied meetellen', () => {
    const well = (id: string, km: number): Well => ({ id, gld: id, lat: 0, lon: 0, first: '2016-01-01', last: '2026-12-01', km });
    const list = [well('a', 0), well('b', 0.4), well('c', 0.6), well('d', 0), well('e', 0), well('f', 0.1), well('g', 0)];
    expect(scoreWells(list).map((w) => w.id)).toEqual(['a', 'b', 'd', 'e', 'f']);
  });
});

/** Een jaar dagwaarden per jaar 2016–2026 tot 1 december; het laatste jaar anders. */
function years(normal: number, now: number): Dated[] {
  const out: Dated[] = [];
  for (let year = 2016; year <= 2026; year++) {
    for (let d = new Date(Date.UTC(year - 1, 11, 2)); d <= new Date(Date.UTC(year, 11, 1)); d.setUTCDate(d.getUTCDate() + 1)) {
      const date = d.toISOString().slice(0, 10);
      if (date < '2016-01-01') continue;
      out.push({ observed_at: date, value: (year === 2026 ? now : normal) + (year % 3) * 0.05 });
    }
  }
  return out;
}

describe('grondwater over alle putten', () => {
  it('zet elke put tegen zijn eigen eerdere jaren en middelt de uitkomst', () => {
    // Put 1 is gewoon, put 2 is veel dieper dan gewoonlijk: samen ertussenin.
    const normal = years(1, 1);
    const deep = years(5, 6);
    const one = health({ groundwater: normal }, '2026-12-01', { window: 'month' }).indicators.find((i) => i.id === 'groundwater')!;
    const two = health({ groundwater: deep }, '2026-12-01', { window: 'month' }).indicators.find((i) => i.id === 'groundwater')!;
    const both = health({ groundwater: normal }, '2026-12-01', { window: 'month', members: { groundwater: [normal, deep] } })
      .indicators.find((i) => i.id === 'groundwater')!;
    expect(one.score).toBeGreaterThan(two.score);
    expect(both.score).toBeCloseTo((one.score + two.score) / 2, 6);
    expect(both.stations).toBe(2);
    expect(both.value).toBeCloseTo((one.value + two.value) / 2, 6);
  });

  it('telt een put die te ver weg ligt niet mee als er putten dichtbij zijn', () => {
    const normal = years(1, 1);
    // De getoonde put ligt te ver weg; de putten dichtbij geven toch een oordeel.
    const result = health({ groundwater: years(5, 9) }, '2026-12-01', { window: 'month', far: {}, members: { groundwater: [normal] } });
    expect(result.indicators.find((i) => i.id === 'groundwater')?.score).toBe(100);
  });

  it('combineert niets tot niets en één uitkomst tot zichzelf', () => {
    expect(combine([])).toBeNull();
    const single = health({ groundwater: years(1, 1) }, '2026-12-01', { window: 'month' }).indicators.find((i) => i.id === 'groundwater')!;
    expect(combine([single])).toBe(single);
  });
});
