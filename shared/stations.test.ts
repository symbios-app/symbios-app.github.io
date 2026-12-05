import { describe, expect, it } from 'vitest';
import type { Polygon } from './geo';
import { dailyMeans, nearestStation, weekBlocks, type Station } from './stations';

// Een vierkant van ±1 km rond 52,30 N 5,11 O.
const area: Polygon[] = [[[[5.1, 52.295], [5.12, 52.295], [5.12, 52.305], [5.1, 52.305], [5.1, 52.295]]]];
const station = (number: string, lat: number, lon: number, type = 'Regional', components: Station['components'] = ['NO2', 'NH3']): Station =>
  ({ number, name: number, type, lat, lon, components });

describe('dichtstbijzijnde meetstation', () => {
  it('kiest het dichtstbijzijnde achtergrondstation dat de stof meet, met de afstand buiten het gebied', () => {
    const stations = [
      station('ver', 52.3, 5.5),
      station('verkeer', 52.3, 5.11, 'Traffic'),
      station('industrie', 52.301, 5.11, 'Industrial'),
      station('haven', 52.302, 5.11, 'Other'),
      station('stad', 52.303, 5.11, 'Municipal', ['NO2', 'NH3', 'PM25']),
      station('dichtbij', 52.3, 5.2),
      station('geen-ammoniak', 52.3, 5.13, 'Regional', ['NO2']),
    ];
    const no2 = nearestStation(stations, area, 'NO2')!;
    expect(no2.station.number).toBe('geen-ammoniak');
    expect(no2.km).toBeGreaterThan(0.5);
    expect(no2.km).toBeLessThan(1);
    expect(nearestStation(stations, area, 'NH3')!.station.number).toBe('dichtbij');
    // Geen landelijk station voor fijnstof: dan het stedelijke.
    expect(nearestStation(stations, area, 'PM25')!.station.number).toBe('stad');
    expect(nearestStation(stations.slice(0, 4), area, 'PM25')).toBeNull();
  });

  it('een station in het gebied ligt op 0 km; verder dan 25 km telt niet', () => {
    expect(nearestStation([station('erin', 52.3, 5.11)], area, 'NO2')!.km).toBe(0);
    expect(nearestStation([station('ver', 52.3, 5.5)], area, 'NO2')).toBeNull();
  });
});

describe('weken', () => {
  it('hele weken van maandag tot maandag tot en met vandaag; alleen de laatste loopt nog', () => {
    // 6 december 2026 is een zondag.
    const blocks = weekBlocks('2026-12-06');
    expect(blocks.every((b) => new Date(`${b.from}T00:00:00Z`).getUTCDay() === 1)).toBe(true);
    expect(blocks[0].from <= '2026-11-05').toBe(true);
    expect(blocks.at(-1)).toEqual({ from: '2026-11-30', to: '2026-12-07', current: true });
    expect(blocks.filter((b) => b.current)).toHaveLength(1);
    expect(blocks).toHaveLength(5);
    // Op maandag begint een nieuwe week.
    expect(weekBlocks('2026-12-07').at(-1)).toEqual({ from: '2026-12-07', to: '2026-12-14', current: true });
  });
});

describe('daggemiddelden', () => {
  const hour = (iso: string, value: number | null) => ({ timestamp_measured_start: iso, value });
  const day = (date: string, value: (h: number) => number | null, hours = 24) =>
    Array.from({ length: hours }, (_, h) => hour(new Date(Date.parse(`${date}T00:00:00Z`) - 3_600_000 + h * 3_600_000).toISOString(), value(h)));

  it('rekent per dag in Nederlandse tijd (in de winter begint de dag om 23 uur UTC)', () => {
    // 23:00 UTC op 30 november is 1 december 0:00 in Nederland.
    const means = dailyMeans(day('2026-12-01', (h) => h));
    expect(means).toEqual([{ observed_at: '2026-12-01', value: 11.5 }]);
  });

  it('telt dubbele uren één keer, slaat lege en negatieve waarden over, en laat dagen met te weinig uren weg', () => {
    const hours = [
      ...day('2026-12-01', () => 10),
      ...day('2026-12-01', () => 10).slice(0, 2),
      hour('2026-12-01T05:00:00Z', 10),
      ...day('2026-12-02', (h) => (h < 4 ? null : h < 6 ? -2 : 20)),
      ...day('2026-12-03', () => 5, 17),
    ];
    expect(dailyMeans(hours)).toEqual([
      { observed_at: '2026-12-01', value: 10 },
      { observed_at: '2026-12-02', value: 20 },
    ]);
  });
});
