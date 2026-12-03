import { describe, expect, it } from 'vitest';
import { START, fireIndex } from '../shared/fwi';

const day = (date: string, temperature: number, humidity: number, wind: number, rain: number) => ({ date, temperature, humidity, wind, rain });

describe('brandrisico (FWI)', () => {
  it('geeft de waarden van de standaardtoets (Van Wagner & Pickett, 13 april)', () => {
    const [first] = fireIndex([day('2026-04-13', 17, 42, 25, 0)], START);
    expect(first.ffmc).toBeCloseTo(87.69, 1);
    expect(first.dmc).toBeCloseTo(8.545, 2);
    expect(first.dc).toBeCloseTo(19.01, 1);
    expect(first.isi).toBeCloseTo(10.85, 1);
    expect(first.bui).toBeCloseTo(8.49, 1);
    expect(first.fwi).toBeCloseTo(10.1, 1);
  });

  it('loopt op in een droge, warme periode en zakt na flinke regen', () => {
    const dry = Array.from({ length: 30 }, (_, i) => day(`2026-07-${String(i + 1).padStart(2, '0')}`, 28, 30, 20, 0));
    const run = fireIndex(dry);
    expect(run.at(-1)!.dc).toBeGreaterThan(run[0].dc + 100);
    expect(run.at(-1)!.fwi).toBeGreaterThan(run[0].fwi);
    const [wet] = fireIndex([day('2026-07-31', 18, 90, 10, 30)], run.at(-1)!);
    expect(wet.ffmc).toBeLessThan(run.at(-1)!.ffmc - 20);
    expect(wet.fwi).toBeLessThan(1);
    expect(wet.dc).toBeLessThan(run.at(-1)!.dc);
  });

  it('slaat dagen zonder volledige gegevens over en houdt de codes vast', () => {
    const run = fireIndex([day('2026-05-01', 15, 50, 10, 0), day('2026-05-02', Number.NaN, 50, 10, 0), day('2026-05-03', 15, 50, 10, 0)]);
    expect(run.map((d) => d.date)).toEqual(['2026-05-01', '2026-05-03']);
    expect(run[1].dc).toBeGreaterThan(run[0].dc);
  });
});
