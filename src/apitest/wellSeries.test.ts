import { describe, expect, it } from 'vitest';
import { joinSeries, latestFromCsv, measuredWithin } from './wellSeries';

const well = (id: string, ground: number | null) => ({ id, lat: 51.5, lon: 5.2, ground, tubes: '1', fields: [] });
const tube = (pk: number, gmw: string, nr = 1) => ({ properties: { gm_gmw_monitoringtube_pk: pk, gmw_bro_id: gmw, tube_number: nr } });
const series = (id: string, fk: number, last: string | null) => ({
  properties: { bro_id: id, gm_gmw_monitoringtube_fk: fk, research_first_date: '2000-01-01', research_last_date: last },
});

describe('meetreeksen koppelen', () => {
  it('kiest per put de laatst bijgewerkte reeks en slaat onbruikbare over', () => {
    const found = joinSeries(
      [well('A', 9), well('B', null)],
      [tube(1, 'A'), tube(2, 'A', 2), tube(3, 'B')],
      [series('oud', 1, '2010-01-01'), series('nieuw', 2, '2026-11-01'), series('zonder maaiveld', 3, '2026-11-01'), series('zonder datum', 1, null)],
    );
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ id: 'A', gld: 'nieuw', ground: 9 });
  });

  it('filtert op periode', () => {
    const c = joinSeries([well('A', 9)], [tube(1, 'A')], [series('x', 1, '2026-11-01')])[0];
    const now = Date.parse('2026-11-28');
    expect(measuredWithin(c, 7, now)).toBe(false);
    expect(measuredWithin(c, 31, now)).toBe(true);
    expect(measuredWithin(c, 0, now)).toBe(true);
  });

  it('leest de nieuwste waarde, ook als die in een andere kolom staat', () => {
    const csv = 'Tijdstip,Voorlopige Waarde [m],Voorlopige Opmerking,Beoordeelde Waarde [m]\n200,,,8.5\n100,7.0,,\n300,,,';
    expect(latestFromCsv(csv)).toEqual({ t: 200, nap: 8.5 });
    expect(latestFromCsv('Tijdstip,Voorlopige Waarde [m]\n')).toBeNull();
  });
});
